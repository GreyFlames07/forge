import { browserSecurityHeaders } from "./browser-security";
import {
  assertAccountSchema,
  assertSigningConfigured,
  assertStripeReady,
  assertSupabaseReady,
  cachedReadiness,
} from "./readiness";
import {
  deviceRoutes,
  identityRoutes,
  cliUser,
  tokenHash,
  publicIdentityConfig,
} from "./cli-identity";
import { subscriptionRoutes } from "./seats";
import {
  personalWorkspace,
  workspaceAccess,
  workspaceRoutes,
} from "./workspaces";
import { accountManagement } from "./account-management";
import express from "express";
import rateLimit from "express-rate-limit";
import type { Pool } from "pg";
import type Stripe from "stripe";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { HttpError, reconcile, transaction } from "./billing";
import type { Config } from "./config";

type Dependencies = {
  pool: Pool;
  stripe: Stripe;
  auth: SupabaseClient;
  config: Config;
};
export function createApp({ pool, stripe, auth, config }: Dependencies) {
  const app = express();
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    res.locals.requestId = randomUUID();
    res.on("finish", () => {
      if ([401, 403, 429].includes(res.statusCode))
        console.warn(
          JSON.stringify({
            event: "commercial_access_rejected",
            requestId: res.locals.requestId,
            method: req.method,
            status: res.statusCode,
          }),
        );
    });
    res.set({
      "Cache-Control": "no-store",
      ...browserSecurityHeaders(config.supabaseUrl),
      "X-Request-ID": res.locals.requestId,
      ...(config.origin.startsWith("https:")
        ? { "Strict-Transport-Security": "max-age=31536000" }
        : {}),
    });
    next();
  });
  const dependencies = {
    supabase: cachedReadiness(() => assertSupabaseReady(config)),
    stripe: cachedReadiness(() => assertStripeReady(config, stripe)),
  };
  for (const [name, check] of Object.entries(dependencies)) {
    app.get(`/readyz/${name}`, async (_req, res) => {
      const ready = await check();
      res
        .status(ready ? 200 : 503)
        .json({ status: ready ? "ready" : "not_ready" });
    });
  }
  app.get("/healthz", (_req, res) => res.json({ status: "ok" }));
  app.get("/readyz", async (_req, res) => {
    try {
      assertSigningConfigured(config);
      await assertAccountSchema(pool);
      res.json({ status: "ready" });
    } catch {
      res.status(503).json({ status: "not_ready" });
    }
  });
  app.post(
    "/api/stripe/webhook",
    express.raw({ type: "application/json", limit: "1mb" }),
    async (req, res) => {
      if (!config.webhookSecret) {
        res.status(503).json({ error: "Billing is not configured yet." });
        return;
      }
      let event: Stripe.Event;
      try {
        event = stripe.webhooks.constructEvent(
          req.body,
          req.headers["stripe-signature"] as string,
          config.webhookSecret,
        );
      } catch {
        res.status(400).json({ error: "Invalid webhook signature." });
        return;
      }
      if (event.livemode !== config.live) {
        res.status(400).json({ error: "Incorrect billing mode." });
        return;
      }
      const object = event.data.object as unknown as {
        customer?: string | { id: string };
      };
      const customer =
        typeof object.customer === "string"
          ? object.customer
          : object.customer?.id;
      if (
        customer &&
        /^(customer\.subscription\.|invoice\.|checkout\.session\.)/.test(
          event.type,
        )
      ) {
        await pool.query(
          "INSERT INTO commercial.stripe_events(id,customer_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
          [event.id, customer],
        );
      }
      res.json({ received: true });
    },
  );
  app.use(
    "/api",
    rateLimit({
      windowMs: 60_000,
      limit: 120,
      standardHeaders: "draft-8",
      legacyHeaders: false,
    }),
  );
  app.use("/oauth", deviceRoutes(pool, config));
  app.use(express.json({ limit: "16kb" }));
  app.use("/api", (req, _res, next) => {
    if (
      req.body !== undefined &&
      (req.body === null ||
        typeof req.body !== "object" ||
        Array.isArray(req.body))
    )
      throw new HttpError(400, "Expected a JSON object.");
    req.body ??= {};
    next();
  });
  app.use("/api", (req, res, next) => {
    if (
      req.method !== "GET" &&
      req.headers.origin &&
      req.headers.origin !== config.origin
    ) {
      res.status(403).json({ error: "Invalid request origin." });
      return;
    }
    next();
  });
  app.get("/api/cli/config", (_req, res) =>
    res.json(publicIdentityConfig(config)),
  );
  let pricesUntil = 0;
  let pendingPrices:
    Promise<{ cycle: string; amount: number; currency: string }[]> | undefined;
  app.get("/api/plans", async (_req, res) => {
    if (!pendingPrices || Date.now() >= pricesUntil) {
      pricesUntil = Date.now() + 60_000;
      pendingPrices = Promise.all(
        Object.entries(config.prices).map(async ([cycle, id]) => {
          const price = await stripe.prices.retrieve(id);
          if (
            !price.active ||
            price.type !== "recurring" ||
            price.recurring?.interval !==
              (cycle === "monthly" ? "month" : "year") ||
            price.recurring.interval_count !== 1 ||
            price.unit_amount === null ||
            !["usd", "aud"].includes(price.currency) ||
            price.billing_scheme !== "per_unit" ||
            price.livemode !== config.live
          )
            throw new Error("Invalid configured price.");
          return { cycle, amount: price.unit_amount, currency: price.currency };
        }),
      );
      pendingPrices.catch(() => {
        pendingPrices = undefined;
      });
    }
    res.json({ plans: await pendingPrices });
  });
  app.use("/api", async (req, res, next) => {
    const token = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
    if (!token) {
      res.status(401).json({ error: "Sign in to continue." });
      return;
    }
    if (token.startsWith("forge_access_")) {
      const identity = await cliUser(pool, token);
      if (!identity)
        throw new HttpError(401, "CLI session expired. Sign in again.");
      res.locals.user = identity;
      res.locals.cliSession = identity.sessionId;
      next();
      return;
    }
    if (token.startsWith("forge_install_")) {
      if (!/^\/installations\/(refresh|deactivate)$/.test(req.path))
        throw new HttpError(
          403,
          "Installation credentials cannot access account APIs.",
        );
      const row = (
        await pool.query(
          "SELECT * FROM commercial.installations WHERE token_hash=$1 AND revoked_at IS NULL",
          [tokenHash(token)],
        )
      ).rows[0];
      if (
        !row ||
        req.body.installation_id !== row.id ||
        (req.body.organization && req.body.organization !== row.workspace_id)
      )
        throw new HttpError(401, "Installation credential invalid.");
      res.locals.user = { id: row.user_id };
      next();
      return;
    }
    const { data, error } = await auth.auth.getUser(token);
    if (error || !data.user?.email || !data.user.email_confirmed_at) {
      res
        .status(401)
        .json({ error: "Your session has expired. Sign in again." });
      return;
    }
    res.locals.user = data.user;
    next();
  });
  app.use(
    "/api",
    rateLimit({
      windowMs: 60_000,
      limit: 30,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      keyGenerator: (_req, res) => res.locals.user.id,
      skip: (req) => req.method === "GET",
    }),
  );
  app.use("/api", identityRoutes(pool, config));
  app.use("/api", workspaceRoutes(pool));
  app.use("/api", subscriptionRoutes(pool));
  app.use("/api/account", async (req, res, next) => {
    const selected = req.headers["x-forge-organization"];
    const w = selected
      ? await workspaceAccess(pool, String(selected), res.locals.user.id, [
          "owner",
        ])
      : await personalWorkspace(pool, res.locals.user.id);
    res.locals.billingAccountId = w.billing_account_id;
    res.locals.workspaceId = w.id;
    res.locals.workspaceName = w.name;
    next();
  });
  const user = (res: express.Response) =>
    res.locals.user as User & { email: string };
  // Account ownership comes only from the verified Supabase subject. No client IDs.
  const audit = async (
    db: { query: Pool["query"] },
    actor: string,
    action: string,
    target: string,
  ) => {
    await db.query(
      "INSERT INTO commercial.audit(actor_id,account_id,action,target_id) VALUES($1,$1,$2,$3)",
      [actor, action, target],
    );
  };
  app.get("/api/account", async (_req, res) => {
    const result = await pool.query(
      `SELECT subscription_status,checkout_cycle,cancel_at_period_end,current_period_end,reconciled_at
      FROM commercial.accounts WHERE user_id=$1`,
      [res.locals.billingAccountId],
    );
    res.json({
      subscription: result.rows[0] ?? null,
      organization: {
        id: res.locals.workspaceId,
        name: res.locals.workspaceName,
      },
    });
  });
  app.post("/api/account/checkout", async (req, res) => {
    if (req.body.uiMode && req.body.uiMode !== "embedded")
      throw new HttpError(400, "Invalid checkout mode.");
    if (
      !config.stripePublishableKey?.startsWith(
        config.live ? "pk_live_" : "pk_test_",
      )
    )
      throw new HttpError(503, "Checkout is not configured yet.");
    if (!config.webhookSecret)
      throw new HttpError(
        503,
        "Billing is not configured yet. Please try again later.",
      );
    const actor = user(res);
    const accountId = res.locals.billingAccountId as string;
    if (!["monthly", "annual"].includes(req.body.cycle))
      throw new HttpError(400, "Choose monthly or annual billing.");
    const cycle = req.body.cycle as "monthly" | "annual";
    // Persist the request ID before external calls, so crash/retry uses the same Stripe key.
    const requestId = await transaction(pool, async (db) => {
      await db.query(
        "INSERT INTO commercial.accounts(user_id) VALUES($1) ON CONFLICT DO NOTHING",
        [accountId],
      );
      const account = (
        await db.query(
          "SELECT * FROM commercial.accounts WHERE user_id=$1 FOR UPDATE",
          [accountId],
        )
      ).rows[0];
      // A cancelled subscription can be purchased again; its completed checkout
      // must not be reused. Current provider state is still checked below.
      if (
        account.subscription_id &&
        ["canceled", "incomplete_expired"].includes(
          account.subscription_status,
        ) &&
        account.checkout_id
      ) {
        const previous = await stripe.checkout.sessions.retrieve(
          account.checkout_id,
        );
        if (previous.status === "complete") {
          account.checkout_id = null;
          account.checkout_request_id = null;
          account.checkout_cycle = null;
          await db.query(
            "UPDATE commercial.accounts SET checkout_id=NULL,checkout_request_id=NULL,checkout_cycle=NULL WHERE user_id=$1",
            [accountId],
          );
        }
      }
      const id = account.checkout_request_id || randomUUID();
      if (account.checkout_request_id && account.checkout_cycle !== cycle)
        throw new HttpError(
          409,
          "Finish or cancel the existing checkout before changing the billing cycle.",
        );
      await db.query(
        "UPDATE commercial.accounts SET checkout_request_id=$1,checkout_cycle=$2 WHERE user_id=$3",
        [id, cycle, accountId],
      );
      return id;
    });
    // Commit the customer mapping before any checkout can be created. A crash cannot
    // leave a paid checkout attached to an unrecorded customer.
    await transaction(pool, async (db) => {
      const billingAccount = (
        await db.query(
          "SELECT * FROM commercial.accounts WHERE user_id=$1 FOR UPDATE",
          [accountId],
        )
      ).rows[0];
      if (!billingAccount.stripe_customer_id) {
        const created = await stripe.customers.create(
          {
            email: actor.email,
            metadata: { forge_account: accountId },
          },
          { idempotencyKey: `account-${accountId}` },
        );
        await db.query(
          "UPDATE commercial.accounts SET stripe_customer_id=$1 WHERE user_id=$2",
          [created.id, accountId],
        );
      }
    });
    const url = await transaction(pool, async (db) => {
      const billingAccount = (
        await db.query("SELECT * FROM commercial.accounts WHERE user_id=$1", [
          accountId,
        ])
      ).rows[0];
      const customer = billingAccount.stripe_customer_id as string;
      // Match the worker's lock order: customer before account.
      await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
        customer,
      ]);
      const account = (
        await db.query(
          "SELECT * FROM commercial.accounts WHERE user_id=$1 FOR UPDATE",
          [accountId],
        )
      ).rows[0];
      if (account.checkout_request_id !== requestId)
        throw new HttpError(409, "Checkout changed. Please try again.");
      // Check current provider state, including a checkout whose webhook has not arrived.
      await reconcile(db, stripe, customer, config);
      const state = (
        await db.query(
          "SELECT subscription_status FROM commercial.accounts WHERE user_id=$1",
          [accountId],
        )
      ).rows[0];
      if (
        !["none", "canceled", "incomplete_expired"].includes(
          state.subscription_status,
        )
      )
        throw new HttpError(
          409,
          "This account already has a subscription. Manage it in billing.",
        );
      const price = await stripe.prices.retrieve(config.prices[cycle]);
      if (
        !price.active ||
        price.livemode !== config.live ||
        price.recurring?.interval !==
          (cycle === "monthly" ? "month" : "year") ||
        price.recurring.interval_count !== 1 ||
        price.unit_amount === null ||
        !["usd", "aud"].includes(price.currency) ||
        price.billing_scheme !== "per_unit"
      )
        throw new HttpError(503, "This billing plan is unavailable.");
      // Recover the prior checkout even after Stripe's 24-hour idempotency retention.
      // A committed ID is preferred; otherwise discover an interrupted create by metadata.
      let session: Stripe.Checkout.Session | undefined;
      if (account.checkout_id)
        session = await stripe.checkout.sessions.retrieve(account.checkout_id);
      else {
        const sessions = await stripe.checkout.sessions
          .list({ customer, limit: 100 })
          .autoPagingToArray({ limit: 10000 });
        const matching = sessions.filter(
          (existing) => existing.metadata?.forge_checkout_request === requestId,
        );
        session =
          matching.find((existing) =>
            ["embedded", "embedded_page"].includes(existing.ui_mode || ""),
          ) || matching[0];
      }
      // Replace a previous hosted session without leaving two payable sessions open.
      if (
        session &&
        !["embedded", "embedded_page"].includes(session.ui_mode || "")
      ) {
        if (session.status === "complete")
          throw new HttpError(
            409,
            "Checkout has finished. Refresh subscription status.",
          );
        if (session.status === "open")
          await stripe.checkout.sessions.expire(session.id);
        session = undefined;
      }
      if (!session)
        session = await stripe.checkout.sessions.create(
          {
            mode: "subscription",
            managed_payments: { enabled: false },
            customer,
            client_reference_id: accountId,
            metadata: { forge_checkout_request: requestId },
            line_items: [{ price: price.id, quantity: 1 }],
            subscription_data: { metadata: { forge_account: accountId } },
            ui_mode: "embedded_page",
            return_url: `${config.origin}/account?checkout=returned`,
          },
          {
            idempotencyKey: `checkout-embedded-${requestId}`,
          },
        );
      if (
        session.status === "expired" ||
        session.expires_at * 1000 <= Date.now()
      ) {
        await db.query(
          "UPDATE commercial.accounts SET checkout_id=NULL,checkout_request_id=NULL,checkout_cycle=NULL WHERE user_id=$1",
          [accountId],
        );
        return null;
      }
      if (session.status === "complete" || !session.client_secret)
        throw new HttpError(
          409,
          "Checkout has finished. Refresh subscription status.",
        );
      await db.query(
        "UPDATE commercial.accounts SET checkout_id=$1 WHERE user_id=$2",
        [session.id, accountId],
      );
      await audit(db, actor.id, "checkout.created", session.id);
      return {
        clientSecret: session.client_secret,
        publishableKey: config.stripePublishableKey,
      };
    });
    if (!url)
      throw new HttpError(409, "The checkout expired. Please try again.");
    res.json(url);
  });
  app.post("/api/account/cancel-checkout", async (_req, res) => {
    const id = res.locals.billingAccountId as string;
    await transaction(pool, async (db) => {
      // Use the same customer-before-account lock order as checkout and reconciliation.
      const reference = (
        await db.query(
          "SELECT stripe_customer_id FROM commercial.accounts WHERE user_id=$1",
          [id],
        )
      ).rows[0];
      if (reference?.stripe_customer_id)
        await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
          reference.stripe_customer_id,
        ]);
      const account = (
        await db.query(
          "SELECT * FROM commercial.accounts WHERE user_id=$1 FOR UPDATE",
          [id],
        )
      ).rows[0];
      if (!account) return;
      if (account.checkout_id) {
        const session = await stripe.checkout.sessions.retrieve(
          account.checkout_id,
        );
        if (session.status === "complete")
          throw new HttpError(
            409,
            "Checkout has finished. Refresh payment status.",
          );
        if (session.status === "open")
          await stripe.checkout.sessions.expire(session.id);
      } else if (account.checkout_request_id)
        throw new HttpError(409, "Retry checkout first to recover its status.");
      await db.query(
        "UPDATE commercial.accounts SET checkout_id=NULL,checkout_request_id=NULL,checkout_cycle=NULL WHERE user_id=$1",
        [id],
      );
      await audit(db, id, "checkout.cancelled", id);
    });
    res.json({ ok: true });
  });
  app.use("/api", accountManagement(pool, stripe, config));
  app.post("/api/account/refresh", async (_req, res) => {
    const customer = (
      await pool.query(
        "SELECT stripe_customer_id FROM commercial.accounts WHERE user_id=$1",
        [res.locals.billingAccountId],
      )
    ).rows[0]?.stripe_customer_id;
    if (customer)
      await transaction(pool, (db) => reconcile(db, stripe, customer, config));
    res.json({ ok: true });
  });
  app.use(["/api", "/oauth"], (_req, res) => {
    res.status(404).json({ error: "Endpoint not found." });
  });
  app.use(
    (
      error: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      if (!(error instanceof HttpError)) {
        const diagnostic = error as {
          type?: string;
          code?: string;
          param?: string;
        };
        console.error(
          JSON.stringify({
            event: "commercial_request_failed",
            requestId: res.locals.requestId,
            type: diagnostic.type,
            code: diagnostic.code,
            param: diagnostic.param,
          }),
        );
      }
      const bodyError = error as { type?: string };
      const status =
        error instanceof HttpError
          ? error.status
          : bodyError?.type === "entity.parse.failed"
            ? 400
            : bodyError?.type === "entity.too.large"
              ? 413
              : 503;
      res.status(status).json({
        error:
          error instanceof HttpError
            ? error.message
            : "The service is temporarily unavailable. Please try again.",
      });
    },
  );
  return app;
}

// @forge:component
// id: commercial_http_api
// name: Commercial Http Api
// description: Enforce request limits, origins and verified identity before account
//   routes; accept signed Stripe webhooks into a durable inbox.
// container: container:commercial_api
// responsibilities:
// - Enforce request limits, origins and verified identity before account routes; accept
//   signed Stripe webhooks into a durable inbox.
// interfaces:
// - name: Account API
//   kind: HTTP
//   entrypoint: /api
//   description: Verified identity and origin-gated account/project/billing operations.
//   inputs: []
//   outputs: []
// - name: Stripe Webhook
//   kind: HTTP
//   entrypoint: POST /api/stripe/webhook
//   description: Verify raw signature and billing mode before durable inbox insertion.
//   inputs: []
//   outputs: []
// @forge:end

// @forge:code
// id: serve_commercial_requests
// name: Serve Commercial Requests
// description: Validate identity/origin/body limits, route tenant operations and checkout, and reject
//   invalid webhook signatures before queuing billing events.
// component: component:commercial_http_api
// @forge:end

// @forge:entity_shape
// entity: entity:commercial_audit_entry
// definition:
//   fields:
//   - name: id
//     type: integer
//     required: true
//   - name: actor_id
//     type: string
//     required: false
//   - name: account_id
//     type: string
//     required: false
//   - name: organization_id
//     type: string
//     required: false
//   - name: action
//     type: string
//     required: true
//   - name: target_id
//     type: string
//     required: false
//   - name: created_at
//     type: datetime
//     required: true
// @forge:end

// @forge:storage
// id: commercial_audit_store
// name: Commercial Audit Store
// description: Observed persistence used by commercial audit entry.
// entity: entity:commercial_audit_entry
// owner: component:commercial_http_api
// store: external_system:supabase
// kind: postgresql
// location:
//   table: commercial.audit
// access_patterns:
// - Insert mutation action and actor/account/target identities. No retention schedule is asserted.
// @forge:end
