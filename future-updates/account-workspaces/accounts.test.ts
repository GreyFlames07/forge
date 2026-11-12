import { spawn } from "node:child_process";
import { mkdtemp, rm, realpath } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { generateKeyPairSync, randomBytes, verify } from "node:crypto";
// @vitest-environment node
import {
  beforeAll,
  beforeEach,
  afterAll,
  describe,
  it,
  expect,
  vi,
} from "vitest";
import { Pool } from "pg";
import { readFile, readdir } from "node:fs/promises";
import request from "supertest";
import Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createApp } from "./app";
import { configFromEnv, assertPublishableKey, type Config } from "./config";
import { assertRuntimeDatabaseRole } from "./database-security";
import { drainEvents } from "./billing";
const owner = "11111111-1111-4111-8111-111111111111",
  other = "22222222-2222-4222-8222-222222222222",
  member = "33333333-3333-4333-8333-333333333333";
const org = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  project = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const config: Config = {
  origin: "http://localhost:4173",
  databaseUrl: "",
  supabaseUrl: "https://example.supabase.co",
  supabaseKey: "public",
  stripeKey: "sk_test_fake",
  stripePublishableKey: "pk_test_fake",
  webhookSecret: "test-secret",
  prices: { monthly: "price_month", annual: "price_year" },
  live: false,
};
const userFor = (token: string) => ({
  id: token,
  email: `${token}@example.com`,
  email_confirmed_at: "2026-01-01",
});
const auth = {
  auth: {
    getUser: vi.fn(async (token: string) =>
      token === "bad"
        ? { data: { user: null }, error: new Error("invalid") }
        : { data: { user: userFor(token) }, error: null },
    ),
  },
};
const subscription = (status = "active") => ({
  id: "sub_1",
  created: 1,
  customer: "cus_org",
  metadata: { forge_account: owner },
  status,
  cancel_at_period_end: false,
  items: {
    data: [
      {
        price: { id: "price_month" },
        quantity: 1,
        current_period_end: 1800000000,
      },
    ],
  },
});
const signatureVerifier = new Stripe("sk_test_local");
const signed = (event: unknown) =>
  signatureVerifier.webhooks.generateTestHeaderString({
    payload: JSON.stringify(event),
    secret: config.webhookSecret,
  });
const stripe = {
  prices: {
    retrieve: vi.fn(async (id: string) => ({
      id,
      active: true,
      type: "recurring",
      unit_amount: 4900,
      currency: "usd",
      billing_scheme: "per_unit",
      recurring: {
        interval: id === "price_month" ? "month" : "year",
        interval_count: 1,
      },
      livemode: false,
    })),
  },
  customers: {
    create: vi.fn(async () => ({ id: "cus_org" })),
    retrieve: vi.fn(async () => ({
      id: "cus_org",
      invoice_settings: { default_payment_method: "pm_1" },
    })),
    update: vi.fn(async () => ({ id: "cus_org" })),
  },
  paymentMethods: {
    retrieve: vi.fn(async () => ({
      id: "pm_1",
      customer: "cus_org",
      card: { brand: "visa", last4: "4242", exp_month: 12, exp_year: 2030 },
    })),
  },
  setupIntents: {
    retrieve: vi.fn(async () => ({
      id: "seti_1",
      customer: "cus_org",
      status: "succeeded",
      payment_method: "pm_1",
    })),
  },
  invoices: {
    list: vi.fn(async () => ({
      data: [
        {
          id: "in_1",
          number: "INV-1",
          created: 1800000000,
          total: 500,
          currency: "aud",
          status: "paid",
          invoice_pdf: "https://pay.stripe.com/invoice/test/pdf",
        },
      ],
    })),
  },
  subscriptions: {
    retrieve: vi.fn(async () => ({
      ...subscription(),
      default_payment_method: "pm_1",
    })),
    update: vi.fn(async () => subscription()),
    list: vi.fn(() => ({
      autoPagingToArray: vi.fn(async () => [] as unknown[]),
    })),
  },
  checkout: {
    sessions: {
      list: vi.fn(() => ({
        autoPagingToArray: vi.fn(async () => [] as unknown[]),
      })),
      create: vi.fn(async (): Promise<Record<string, unknown>> => ({
        id: "cs_1",
        client_secret: "cs_secret",
        ui_mode: "embedded_page",
        status: "open",
        expires_at: Math.floor(Date.now() / 1000) + 3600,
      })),
      retrieve: vi.fn(async (): Promise<Record<string, unknown>> => ({
        id: "cs_1",
        status: "open",
        client_secret: "cs_secret",
        ui_mode: "embedded_page",
        expires_at: Math.floor(Date.now() / 1000) + 3600,
      })),
      expire: vi.fn(async () => ({})),
    },
  },
  billingPortal: {
    sessions: {
      create: vi.fn(async () => ({
        url: "https://billing.stripe.com/p/session/test",
      })),
    },
  },
  webhooks: signatureVerifier.webhooks,
};
describe("commercial configuration", () => {
  it("fails closed without required settings or with unapproved live keys", () => {
    expect(() => configFromEnv({})).toThrow("APP_ORIGIN");
    expect(() =>
      configFromEnv({
        APP_ORIGIN: "https://forge.example",
        STRIPE_SECRET_KEY: "sk_live_test",
      }),
    ).toThrow("Live billing");
  });
});
describe("public key safety", () => {
  it("rejects secret and legacy service-role keys before a browser build", () => {
    expect(() => assertPublishableKey("sb_secret_example")).toThrow(
      "never a secret",
    );
    const jwt =
      "eyJhbGciOiJIUzI1NiJ9." +
      Buffer.from(JSON.stringify({ role: "service_role" })).toString(
        "base64url",
      ) +
      ".signature";
    expect(() => assertPublishableKey(jwt)).toThrow("never a secret");
    expect(() => assertPublishableKey("sb_publishable_example")).not.toThrow();
  });
});
describe.skipIf(!process.env.TEST_DATABASE_URL)(
  "account subscriptions with isolated PostgreSQL",
  () => {
    const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
    const runtimeUrl = new URL(
      process.env.TEST_DATABASE_URL || "postgresql://localhost/test",
    );
    runtimeUrl.username = "commercial_test_login";
    runtimeUrl.password = "isolated-test-only";
    const runtimePool = new Pool({ connectionString: runtimeUrl.toString() });
    const build = () =>
      createApp({
        pool: runtimePool,
        stripe: stripe as unknown as Stripe,
        auth: auth as unknown as SupabaseClient,
        config,
      });
    let app = build();
    const api = (
      method: "get" | "post" | "delete",
      path: string,
      token = owner,
    ) =>
      request(app)
        [method](`/api${path}`)
        .set("Authorization", `Bearer ${token}`)
        .set("Origin", config.origin);
    const migrations = new URL("./migrations/", import.meta.url);
    const migration = async (file: string) =>
      pool.query(await readFile(new URL(file, migrations), "utf8"));
    const seedLegacy = async () => {
      await pool.query(
        "INSERT INTO commercial.organizations(id,name,stripe_customer_id) VALUES($1,'Old org','cus_org')",
        [org],
      );
      await pool.query(
        "INSERT INTO commercial.memberships(organization_id,user_id,email,role) VALUES($1,$2,'owner@example.com','owner'),($1,$3,'member@example.com','member')",
        [org, owner, member],
      );
      await pool.query(
        "INSERT INTO commercial.projects(id,organization_id,name,subscription_id,subscription_status,repository_id) VALUES($1,$2,'Old project','sub_1','active','repo_old')",
        [project, org],
      );
    };
    beforeAll(async () => {
      await pool.query(
        "CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE commercial_test_login LOGIN PASSWORD 'isolated-test-only' NOSUPERUSER NOBYPASSRLS;",
      );
      await pool.query(
        "CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY)",
      );
      await pool.query("INSERT INTO auth.users VALUES($1),($2),($3)", [
        owner,
        other,
        member,
      ]);
      for (const file of (await readdir(migrations))
        .filter((f) => f.endsWith(".sql"))
        .sort())
        await migration(file);
      await pool.query("GRANT commercial_runtime TO commercial_test_login");
      await assertRuntimeDatabaseRole(runtimePool);
    });
    beforeEach(async () => {
      vi.restoreAllMocks();
      vi.clearAllMocks();
      await pool.query(
        "INSERT INTO auth.users VALUES($1),($2),($3) ON CONFLICT DO NOTHING",
        [owner, other, member],
      );
      app = build();
      stripe.subscriptions.list.mockImplementation(() => ({
        autoPagingToArray: vi.fn(async () => [] as unknown[]),
      }));
      await pool.query(
        "TRUNCATE commercial.workspaces,commercial.cli_devices,commercial.cli_sessions,commercial.accounts,commercial.account_migration,commercial.audit,commercial.stripe_events,commercial.organizations CASCADE",
      );
      await pool.query(
        "INSERT INTO commercial.accounts(user_id,stripe_customer_id,legacy_project_id) VALUES($1,'cus_org',$2)",
        [owner, project],
      );
    });
    afterAll(async () => {
      await runtimePool.end();
      await pool.end();
    });
    it("migrates payment identity and status to the sole owner, never collaborators, and is repeatable", async () => {
      await pool.query("TRUNCATE commercial.accounts");
      await seedLegacy();
      await migration("005_account_subscriptions.sql");
      const row = (await pool.query("SELECT * FROM commercial.accounts"))
        .rows[0];
      expect(row).toMatchObject({
        user_id: owner,
        stripe_customer_id: "cus_org",
        legacy_project_id: project,
        subscription_id: "sub_1",
        subscription_status: "active",
      });
      expect((await api("get", "/account", member)).body).toMatchObject({
        subscription: null,
      });
      await pool.query(
        "UPDATE commercial.accounts SET subscription_status='past_due' WHERE user_id=$1",
        [owner],
      );
      for (const file of (await readdir(migrations))
        .filter((f) => f.endsWith(".sql"))
        .sort())
        await migration(file);
      expect(
        (await api("get", "/account")).body.subscription.subscription_status,
      ).toBe("past_due");
      await expect(
        runtimePool.query("SELECT * FROM commercial.projects"),
      ).rejects.toThrow();
    });
    it("refuses ambiguous legacy billing instead of losing subscriptions", async () => {
      await pool.query("TRUNCATE commercial.accounts");
      await seedLegacy();
      await pool.query(
        "INSERT INTO commercial.projects(organization_id,name) VALUES($1,'Second')",
        [org],
      );
      await expect(migration("005_account_subscriptions.sql")).rejects.toThrow(
        "multiple billing records",
      );
      expect(
        (await pool.query("SELECT * FROM commercial.accounts")).rowCount,
      ).toBe(0);
      await pool.query("DELETE FROM commercial.projects WHERE name='Second'");
      await pool.query(
        "INSERT INTO commercial.memberships(organization_id,user_id,email,role) VALUES($1,$2,'other@example.com','owner')",
        [org, other],
      );
      await expect(migration("005_account_subscriptions.sql")).rejects.toThrow(
        "exactly one owner",
      );
    });
    it("verifies identity and isolates account reads including old members", async () => {
      await request(app).get("/api/account").expect(401);
      await api("get", "/account", "bad").expect(401);
      expect(
        (await api("get", "/account")).body.subscription.subscription_status,
      ).toBe("none");
      for (const id of [other, member])
        expect((await api("get", "/account", id)).body).toMatchObject({
          subscription: null,
        });
      expect(Object.keys((await api("get", "/account")).body)).toEqual([
        "subscription",
        "organization",
      ]);
    });
    it("keeps retired repository-bound routes unavailable", async () => {
      for (const path of [
        "/organizations",
        "/onboarding/prepare",
        `/onboarding/${org}/complete`,
        `/organizations/${org}/projects`,
        `/projects/${project}/checkout`,
        `/projects/${project}/bind`,
        "/github/connect",
        "/github/callback",
        `/invitations/${project}/accept`,
        `/repositories/${project}/invitations`,
      ])
        await api("post", path).send({}).expect(404);
      await api("get", "/repositories").expect(404);
    });
    it("cannot target another account with injected identifiers or roles", async () => {
      await api("post", "/account/renewal", other)
        .send({
          user_id: owner,
          organizationId: org,
          role: "owner",
          cancelAtPeriodEnd: true,
        })
        .expect(409);
      await api("post", "/account/refresh", member)
        .send({ user_id: owner })
        .expect(200);
      expect(stripe.billingPortal.sessions.create).not.toHaveBeenCalled();
      expect(stripe.subscriptions.list).not.toHaveBeenCalled();
    });
    it("removes the hosted portal and scopes billing data to the signed-in customer", async () => {
      await api("post", "/account/portal").send({}).expect(404);
      const result = await api("get", "/account/billing").expect(200);
      expect(result.body.paymentMethod.last4).toBe("4242");
      expect(stripe.invoices.list).toHaveBeenCalledWith({
        customer: "cus_org",
        limit: 12,
      });
      await api("get", "/account/billing", other).expect(409);
    });
    it("only changes renewal for the authenticated active subscription", async () => {
      stripe.subscriptions.list.mockImplementation(() => ({
        autoPagingToArray: vi.fn(async () => [subscription()]),
      }));
      await api("post", "/account/renewal")
        .send({ cancelAtPeriodEnd: "yes" })
        .expect(400);
      await api("post", "/account/renewal", other)
        .send({ cancelAtPeriodEnd: true, subscription: "sub_1" })
        .expect(409);
      expect(stripe.subscriptions.update).not.toHaveBeenCalled();
      await api("post", "/account/renewal")
        .send({ cancelAtPeriodEnd: true, subscription: "sub_foreign" })
        .expect(200);
      expect(stripe.subscriptions.update).toHaveBeenCalledWith("sub_1", {
        cancel_at_period_end: true,
      });
      await api("post", "/account/renewal")
        .send({ cancelAtPeriodEnd: false })
        .expect(200);
      expect(stripe.subscriptions.update).toHaveBeenCalledWith("sub_1", {
        cancel_at_period_end: false,
      });
    });
    it("rejects incomplete or foreign payment updates without changing a card", async () => {
      const rid = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
      await pool.query(
        "UPDATE commercial.accounts SET payment_setup_request_id=$1,payment_setup_session_id='cs_setup' WHERE user_id=$2",
        [rid, owner],
      );
      const completed = {
        id: "cs_setup",
        mode: "setup",
        metadata: { forge_account: owner, forge_payment_setup: rid },
        customer: "cus_org",
        setup_intent: "seti_1",
        status: "complete",
        client_secret: "",
        ui_mode: "embedded_page",
        expires_at: 1900000000,
      };
      stripe.checkout.sessions.retrieve.mockResolvedValueOnce({
        ...completed,
        status: "open",
      });
      await api("post", "/account/payment-method/complete")
        .send({})
        .expect(409);
      stripe.checkout.sessions.retrieve.mockResolvedValueOnce({
        ...completed,
        customer: "cus_foreign",
      });
      await api("post", "/account/payment-method/complete")
        .send({})
        .expect(409);
      stripe.checkout.sessions.retrieve.mockResolvedValueOnce(completed);
      stripe.setupIntents.retrieve.mockResolvedValueOnce({
        id: "seti_1",
        customer: "cus_foreign",
        status: "succeeded",
        payment_method: "pm_1",
      });
      await api("post", "/account/payment-method/complete")
        .send({})
        .expect(409);
      expect(stripe.customers.update).not.toHaveBeenCalled();
      stripe.checkout.sessions.retrieve.mockResolvedValueOnce(completed);
      stripe.subscriptions.list.mockImplementation(() => ({
        autoPagingToArray: vi.fn(async () => [subscription()]),
      }));
      await api("post", "/account/payment-method/complete")
        .send({ paymentMethod: "pm_foreign" })
        .expect(200);
      expect(stripe.customers.update).toHaveBeenCalledWith(
        "cus_org",
        { invoice_settings: { default_payment_method: "pm_1" } },
        expect.anything(),
      );
      expect(stripe.subscriptions.update).toHaveBeenCalledWith(
        "sub_1",
        { default_payment_method: "pm_1" },
        expect.anything(),
      );
      expect(
        (
          await pool.query(
            "SELECT payment_setup_session_id FROM commercial.accounts WHERE user_id=$1",
            [owner],
          )
        ).rows[0].payment_setup_session_id,
      ).toBeNull();
      await api("post", "/account/payment-method/complete")
        .send({})
        .expect(409);
    });
    it("recovers a pending card setup without buying another subscription", async () => {
      const rid = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
      await pool.query(
        "UPDATE commercial.accounts SET payment_setup_request_id=$1 WHERE user_id=$2",
        [rid, owner],
      );
      stripe.checkout.sessions.list.mockImplementationOnce(() => ({
        autoPagingToArray: vi.fn(async () => [
          {
            id: "cs_setup",
            mode: "setup",
            customer: "cus_org",
            metadata: { forge_account: owner, forge_payment_setup: rid },
            status: "open",
            expires_at: 1900000000,
            client_secret: "setup_secret",
          },
        ]),
      }));
      const response = await api("post", "/account/payment-method")
        .send({})
        .expect(200);
      expect(response.body.clientSecret).toBe("setup_secret");
      expect(stripe.checkout.sessions.create).not.toHaveBeenCalled();
      await api("post", "/account/payment-method", other)
        .send({ customer: "cus_org" })
        .expect(409);
    });
// @forge:test_case
// id: flow_checkout_subscription_11
// name: Serializes repeated checkout, has account metadata and never trusts a return url
// description: Real API and Postgres serialize checkout and send account-owned metadata to
//   the substituted Stripe provider.
// verifies:
// - criterion: criterion:flow_checkout_subscription_11_behavior
//   description: Real API and Postgres serialize checkout and send account-owned metadata
//     to the substituted Stripe provider.
// symbol: serializes repeated checkout, has account metadata and never trusts a return URL
// @forge:end
    it("serializes repeated checkout, has account metadata and never trusts a return URL", async () => {
      const results = await Promise.all([
        api("post", "/account/checkout").send({ cycle: "monthly" }),
        api("post", "/account/checkout").send({ cycle: "monthly" }),
      ]);
      expect(results.map((r) => r.status)).toEqual([200, 200]);
      expect(stripe.checkout.sessions.create).toHaveBeenCalledTimes(1);
      expect(stripe.checkout.sessions.create).toHaveBeenCalledWith(
        expect.objectContaining({
          ui_mode: "embedded_page",
          client_reference_id: owner,
          subscription_data: { metadata: { forge_account: owner } },
          managed_payments: { enabled: false },
        }),
        expect.anything(),
      );
      expect(results[0].body).toEqual({
        clientSecret: "cs_secret",
        publishableKey: "pk_test_fake",
      });
      expect(results[0].headers["cache-control"]).toBe("no-store");
      expect(
        (await api("get", "/account?checkout=returned")).body.subscription
          .subscription_status,
      ).toBe("none");
    });
    it("creates one customer and one account on concurrent first purchase without GitHub", async () => {
      await pool.query("TRUNCATE commercial.accounts");
      const results = await Promise.all([
        api("post", "/account/checkout").send({ cycle: "monthly" }),
        api("post", "/account/checkout").send({ cycle: "monthly" }),
      ]);
      expect(results.map((r) => r.status)).toEqual([200, 200]);
      expect(stripe.customers.create).toHaveBeenCalledTimes(1);
      expect(
        (await pool.query("SELECT * FROM commercial.accounts")).rowCount,
      ).toBe(1);
    });
    it("recovers an interrupted embedded session without another payable session", async () => {
      const id = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
      await pool.query(
        "UPDATE commercial.accounts SET checkout_request_id=$1,checkout_cycle='monthly' WHERE user_id=$2",
        [id, owner],
      );
      stripe.checkout.sessions.list.mockImplementationOnce(() => ({
        autoPagingToArray: vi.fn(async () => [
          {
            id: "cs_recovered",
            metadata: { forge_checkout_request: id },
            client_secret: "recovered",
            status: "open",
            ui_mode: "embedded_page",
            expires_at: Math.floor(Date.now() / 1000) + 3600,
          },
        ]),
      }));
      const result = await api("post", "/account/checkout")
        .send({ cycle: "monthly" })
        .expect(200);
      expect(result.body.clientSecret).toBe("recovered");
      expect(stripe.checkout.sessions.create).not.toHaveBeenCalled();
    });
    it("expires a legacy hosted session before replacing it", async () => {
      await pool.query(
        "UPDATE commercial.accounts SET checkout_id='cs_old' WHERE user_id=$1",
        [owner],
      );
      stripe.checkout.sessions.retrieve.mockResolvedValueOnce({
        id: "cs_old",
        status: "open",
        client_secret: "",
        ui_mode: "hosted",
        expires_at: Math.floor(Date.now() / 1000) + 3600,
      });
      await api("post", "/account/checkout")
        .send({ cycle: "monthly" })
        .expect(200);
      expect(stripe.checkout.sessions.expire).toHaveBeenCalledWith("cs_old");
    });
    it("clears an expired session and permits a different billing cycle", async () => {
      await pool.query(
        "UPDATE commercial.accounts SET checkout_id='cs_old' WHERE user_id=$1",
        [owner],
      );
      stripe.checkout.sessions.retrieve.mockResolvedValueOnce({
        id: "cs_old",
        status: "expired",
        client_secret: "",
        ui_mode: "embedded_page",
        expires_at: 1,
      });
      await api("post", "/account/checkout")
        .send({ cycle: "monthly" })
        .expect(409);
      await api("post", "/account/checkout")
        .send({ cycle: "annual" })
        .expect(200);
    });
    it("requires cancelling an open checkout before changing cycle and refuses completed cancellation", async () => {
      await api("post", "/account/checkout")
        .send({ cycle: "monthly" })
        .expect(200);
      await api("post", "/account/checkout")
        .send({ cycle: "annual" })
        .expect(409);
      await api("post", "/account/cancel-checkout").send({}).expect(200);
      expect(stripe.checkout.sessions.expire).toHaveBeenCalled();
      await api("post", "/account/checkout")
        .send({ cycle: "annual" })
        .expect(200);
      stripe.checkout.sessions.retrieve.mockResolvedValueOnce({
        id: "cs_1",
        status: "complete",
        client_secret: "",
        ui_mode: "embedded_page",
        expires_at: Math.floor(Date.now() / 1000) + 3600,
      });
      await api("post", "/account/cancel-checkout").send({}).expect(409);
    });
    it("allows repurchase after cancellation without reusing the completed checkout", async () => {
      await pool.query(
        "UPDATE commercial.accounts SET subscription_id='sub_1',subscription_status='canceled',checkout_id='cs_finished',checkout_cycle='monthly',checkout_request_id=$1 WHERE user_id=$2",
        ["dddddddd-dddd-4ddd-8ddd-dddddddddddd", owner],
      );
      stripe.checkout.sessions.retrieve.mockResolvedValueOnce({
        id: "cs_finished",
        status: "complete",
        client_secret: "",
        ui_mode: "embedded_page",
        expires_at: 1,
      });
      stripe.subscriptions.list.mockImplementation(() => ({
        autoPagingToArray: vi.fn(async () => [subscription("canceled")]),
      }));
      await api("post", "/account/checkout")
        .send({ cycle: "annual" })
        .expect(200);
      expect(stripe.checkout.sessions.create).toHaveBeenCalledTimes(1);
    });
// @forge:test_case
// id: flow_checkout_subscription_14
// name: Blocks a second subscription before webhook delivery
// description: Reconciliation discovers an existing subscription through substituted Stripe
//   before allowing a duplicate purchase.
// verifies:
// - criterion: criterion:flow_checkout_subscription_14_behavior
//   description: Reconciliation discovers an existing subscription through substituted Stripe
//     before allowing a duplicate purchase.
// symbol: blocks a second subscription before webhook delivery
// @forge:end
    it("blocks a second subscription before webhook delivery", async () => {
      stripe.subscriptions.list.mockImplementation(() => ({
        autoPagingToArray: vi.fn(async () => [subscription()]),
      }));
      await api("post", "/account/checkout")
        .send({ cycle: "monthly" })
        .expect(409);
      expect(stripe.checkout.sessions.create).not.toHaveBeenCalled();
    });
    it("reconciles migrated metadata without requiring repository identity", async () => {
      stripe.subscriptions.list.mockImplementation(() => ({
        autoPagingToArray: vi.fn(async () => [
          { ...subscription(), metadata: { forge_project: project } },
        ]),
      }));
      await api("post", "/account/refresh").send({}).expect(200);
      expect(
        (await api("get", "/account")).body.subscription.subscription_status,
      ).toBe("active");
    });
    it("fails closed for wrong account metadata and duplicate current subscriptions", async () => {
      stripe.subscriptions.list.mockImplementation(() => ({
        autoPagingToArray: vi.fn(async () => [
          { ...subscription(), metadata: { forge_account: other } },
        ]),
      }));
      await api("post", "/account/checkout")
        .send({ cycle: "monthly" })
        .expect(503);
      stripe.subscriptions.list.mockImplementation(() => ({
        autoPagingToArray: vi.fn(async () => [
          subscription(),
          { ...subscription(), id: "sub_duplicate" },
        ]),
      }));
      await api("post", "/account/checkout")
        .send({ cycle: "monthly" })
        .expect(503);
      expect(stripe.checkout.sessions.create).not.toHaveBeenCalled();
    });
    it("does not let an expired newer subscription mask an active subscription", async () => {
      stripe.subscriptions.list.mockImplementation(() => ({
        autoPagingToArray: vi.fn(async () => [
          subscription(),
          {
            ...subscription("incomplete_expired"),
            id: "sub_expired",
            created: 2,
          },
        ]),
      }));
      await api("post", "/account/refresh").send({}).expect(200);
      expect(
        (await api("get", "/account")).body.subscription.subscription_status,
      ).toBe("active");
    });
    it("rejects unsupported prices and quantities and missing existing provider records", async () => {
      stripe.subscriptions.list.mockImplementation(() => ({
        autoPagingToArray: vi.fn(async () => [
          {
            ...subscription(),
            items: { data: [{ price: { id: "foreign" }, quantity: 1 }] },
          },
        ]),
      }));
      await api("post", "/account/refresh").send({}).expect(503);
      stripe.subscriptions.list.mockImplementation(() => ({
        autoPagingToArray: vi.fn(async () => []),
      }));
      await pool.query(
        "UPDATE commercial.accounts SET subscription_id='sub_missing' WHERE user_id=$1",
        [owner],
      );
      await api("post", "/account/checkout")
        .send({ cycle: "monthly" })
        .expect(503);
    });
// @forge:test_case
// id: flow_reconcile_billing_events_15
// name: Deduplicates signed webhook events and retries current-state reconciliation
// description: Signed fixture events reach the real API and Postgres; duplicate delivery is
//   idempotent, substituted provider outage records a retry, and recovery persists current
//   billing state.
// verifies:
// - criterion: criterion:flow_reconcile_billing_events_15_behavior
//   description: Signed fixture events reach the real API and Postgres; duplicate delivery
//     is idempotent, substituted provider outage records a retry, and recovery persists current
//     billing state.
// symbol: deduplicates signed webhook events and retries current-state reconciliation
// @forge:end
    it("deduplicates signed webhook events and retries current-state reconciliation", async () => {
      const event = {
        id: "evt_1",
        type: "customer.subscription.updated",
        livemode: false,
        data: { object: { customer: "cus_org", status: "active" } },
      };
      await request(app)
        .post("/api/stripe/webhook")
        .set("stripe-signature", "invalid")
        .send(event)
        .expect(400);
      for (let i = 0; i < 2; i++)
        await request(app)
          .post("/api/stripe/webhook")
          .set("stripe-signature", signed(event))
          .set("Content-Type", "application/json")
          .send(JSON.stringify(event))
          .expect(200);
      expect(
        (await pool.query("SELECT * FROM commercial.stripe_events")).rowCount,
      ).toBe(1);
      stripe.subscriptions.list.mockImplementationOnce(() => ({
        autoPagingToArray: vi.fn(async () => {
          throw Error("provider down");
        }),
      }));
      await drainEvents(runtimePool, stripe as unknown as Stripe, config);
      expect(
        (await pool.query("SELECT attempts FROM commercial.stripe_events"))
          .rows[0].attempts,
      ).toBe(1);
      await pool.query(
        "UPDATE commercial.stripe_events SET next_attempt_at=now()",
      );
      stripe.subscriptions.list.mockImplementation(() => ({
        autoPagingToArray: vi.fn(async () => [subscription("past_due")]),
      }));
      await drainEvents(runtimePool, stripe as unknown as Stripe, config);
      expect(
        (await api("get", "/account")).body.subscription.subscription_status,
      ).toBe("past_due");
      expect(
        (await pool.query("SELECT processed_at FROM commercial.stripe_events"))
          .rows[0].processed_at,
      ).not.toBeNull();
    });
    it("revokes runtime access to all retired tables and keeps audit append-only", async () => {
      for (const table of [
        "projects",
        "organizations",
        "memberships",
        "invitations",
        "repository_memberships",
        "repository_invitations",
        "github_states",
        "github_connections",
        "account_migration",
      ]) {
        await expect(
          runtimePool.query(`SELECT * FROM commercial.${table}`),
        ).rejects.toThrow();
      }
      await expect(assertRuntimeDatabaseRole(pool)).rejects.toThrow();
      await runtimePool.query(
        "INSERT INTO commercial.audit(action) VALUES('test')",
      );
      for (const command of ["SELECT * FROM", "DELETE FROM", "UPDATE"])
        await expect(
          runtimePool.query(
            command === "UPDATE"
              ? "UPDATE commercial.audit SET action='bad'"
              : `${command} commercial.audit`,
          ),
        ).rejects.toThrow();
    });
    it("forces RLS and denies browser access even with accidental table grants", async () => {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        await client.query("GRANT USAGE ON SCHEMA commercial TO authenticated");
        await client.query(
          "GRANT SELECT,INSERT ON commercial.accounts TO authenticated",
        );
        await client.query("SET LOCAL ROLE authenticated");
        expect(
          (await client.query("SELECT * FROM commercial.accounts")).rowCount,
        ).toBe(0);
        await expect(
          client.query("INSERT INTO commercial.accounts(user_id) VALUES($1)", [
            other,
          ]),
        ).rejects.toThrow();
      } finally {
        await client.query("ROLLBACK");
        client.release();
      }
      const rows = (
        await pool.query(
          "SELECT relrowsecurity,relforcerowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='commercial' AND c.relkind='r'",
        )
      ).rows;
      expect(rows.every((r) => r.relrowsecurity && r.relforcerowsecurity)).toBe(
        true,
      );
    });

    async function workspaceFor(token = owner) {
      const r = await api("get", "/workspaces", token).expect(200);
      return r.body.workspaces.find(
        (w: { personal_user_id: string }) => w.personal_user_id === token,
      ).id as string;
    }
    async function makeProject(w: string, title = "Example") {
      return (
        await api("post", `/workspaces/${w}/projects`)
          .send({ name: title, requestId: crypto.randomUUID() })
          .expect(200)
      ).body.id as string;
    }
    it("creates a stable personal workspace and preserves existing billing identity", async () => {
      const a = await workspaceFor(),
        b = await workspaceFor();
      expect(a).toBe(b);
      expect(
        (
          await pool.query(
            "SELECT billing_account_id FROM commercial.workspaces WHERE id=$1",
            [a],
          )
        ).rows[0].billing_account_id,
      ).toBe(owner);
      expect(
        (
          await pool.query(
            "SELECT stripe_customer_id FROM commercial.accounts WHERE user_id=$1",
            [owner],
          )
        ).rows[0].stripe_customer_id,
      ).toBe("cus_org");
    });
// @forge:test_case
// id: flow_bind_registered_project_10
// name: Creates exactly one project for concurrent identical requests and rejects changed
//   input
// description: Real API and Postgres enforce idempotency, reject changed input and deny foreign
//   workspace access.
// verifies:
// - criterion: criterion:flow_bind_registered_project_10_behavior
//   description: Real API and Postgres enforce idempotency, reject changed input and deny
//     foreign workspace access.
// symbol: creates exactly one project for concurrent identical requests and rejects changed
//   input
// @forge:end
    it("creates exactly one project for concurrent identical requests and rejects changed input", async () => {
      const w = await workspaceFor(),
        body = { name: "Example", requestId: crypto.randomUUID() };
      const results = await Promise.all(
        Array.from({ length: 5 }, () =>
          api("post", `/workspaces/${w}/projects`).send(body),
        ),
      );
      expect(results.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
      expect(new Set(results.map((r) => r.body.id)).size).toBe(1);
      await api("post", `/workspaces/${w}/projects`)
        .send({ ...body, name: "Different" })
        .expect(409);
      await api("get", `/projects/${results[0].body.id}`, other).expect(403);
      await api("post", `/workspaces/${w}/projects`, other)
        .send({ name: "Attack", requestId: crypto.randomUUID() })
        .expect(403);
    });
    it("rejects malformed project inputs without creating records", async () => {
      const w = await workspaceFor();
      for (const body of [
        { name: "", requestId: crypto.randomUUID() },
        { name: [], requestId: crypto.randomUUID() },
        { name: "Valid", requestId: "bad" },
        { name: "x".repeat(121), requestId: crypto.randomUUID() },
      ])
        await api("post", `/workspaces/${w}/projects`).send(body).expect(400);
      expect(
        (
          await pool.query(
            "SELECT count(*)::int AS n FROM commercial.workspace_projects",
          )
        ).rows[0].n,
      ).toBe(0);
    });
// @forge:test_case
// id: flow_manage_organization_access_17
// name: Accepts project invitations as a scoped guest without revealing other projects
// description: Real API and Postgres enforce guest membership, project isolation and
//   loss of access after removal.
// verifies:
// - criterion: criterion:flow_manage_organization_access_17_behavior
//   description: Real API and Postgres enforce guest membership, project isolation and
//     loss of access after removal.
// symbol: accepts project invitations as a scoped guest without revealing other projects
// @forge:end
    it("accepts project invitations as a scoped guest without revealing other projects", async () => {
      const w = await workspaceFor(),
        a = await makeProject(w),
        b = await makeProject(w, "Private");
      await pool.query(
        "UPDATE commercial.accounts SET seat_quantity=2,subscription_status='active' WHERE user_id=$1",
        [owner],
      );
      const invite = (
        await api("post", `/workspaces/${w}/invitations`)
          .send({
            email: userFor(other).email,
            projectId: a,
            role: "viewer",
            requestId: crypto.randomUUID(),
          })
          .expect(200)
      ).body.id;
      await api("post", `/invitations/${invite}/accept`, member).expect(403);
      await api("post", `/invitations/${invite}/accept`, other).expect(200);
      await api("post", `/invitations/${invite}/accept`, other).expect(200);
      expect(
        (
          await api("get", `/workspaces/${w}/projects`, other).expect(200)
        ).body.projects.map((p: { id: string }) => p.id),
      ).toEqual([a]);
      await api("get", `/projects/${b}`, other).expect(403);
      await api("get", "/account", other)
        .set("X-Forge-Organization", w)
        .expect(403);
      await api("delete", `/workspaces/${w}/members/${other}`).expect(200);
      await api("get", `/projects/${a}`, other).expect(403);
      await api("delete", `/workspaces/${w}/members/${owner}`).expect(403);
    });
    it("accepts collaborators without purchasing capacity", async () => {
      const w = await workspaceFor();
      const invite = (
        await api("post", `/workspaces/${w}/invitations`)
          .send({
            email: userFor(other).email,
            role: "member",
            requestId: crypto.randomUUID(),
          })
          .expect(200)
      ).body.id;
      await api("post", `/invitations/${invite}/accept`, other).expect(200);
      expect(stripe.subscriptions.update).not.toHaveBeenCalled();
      await pool.query(
        "UPDATE commercial.accounts SET seat_quantity=2,subscription_status='active' WHERE user_id=$1",
        [owner],
      );
      await api("delete", `/workspaces/${w}/invitations/${invite}`).expect(200);
      await api("post", `/invitations/${invite}/accept`, other).expect(403);
    });
// @forge:test_case
// id: flow_manage_organization_access_18
// name: Enforces invitation expiry and current issuer authority
// description: Expired invitations or revoked issuer authority cannot grant membership in
//   real Postgres.
// verifies:
// - criterion: criterion:flow_manage_organization_access_18_behavior
//   description: Expired invitations or revoked issuer authority cannot grant membership in
//     real Postgres.
// symbol: enforces invitation expiry and current issuer authority
// @forge:end
    it("enforces invitation expiry and current issuer authority", async () => {
      const w = await workspaceFor();
      const invite = (
        await api("post", `/workspaces/${w}/invitations`)
          .send({
            email: userFor(other).email,
            role: "member",
            requestId: crypto.randomUUID(),
          })
          .expect(200)
      ).body.id;
      await pool.query(
        "UPDATE commercial.workspace_invitations SET expires_at=now()-interval '1 second' WHERE id=$1",
        [invite],
      );
      await api("post", `/invitations/${invite}/accept`, other).expect(410);
    });
    it("rejects retired seat purchases without contacting billing", async () => {
      const w = await workspaceFor();
      for (const user of [owner, other]) {
        await api("post", `/workspaces/${w}/seats`, user)
          .send({ quantity: 2, requestId: crypto.randomUUID(), confirm: true }).expect(410);
      }
      expect(stripe.subscriptions.update).not.toHaveBeenCalled();
    });
// @forge:test_case
// id: flow_authorize_cli_07
// name: Pairs the website identity, rotates refresh credentials, blocks replay and revokes
//   sessions
// description: The real API and Postgres issue and rotate credentials, reject replay and enforce
//   revocation with a substituted identity provider.
// verifies:
// - criterion: criterion:flow_authorize_cli_07_behavior
//   description: The real API and Postgres issue and rotate credentials, reject replay and
//     enforce revocation with a substituted identity provider.
// symbol: pairs the website identity, rotates refresh credentials, blocks replay and revokes
//   sessions
// @forge:end
    it("pairs the website identity, rotates refresh credentials, blocks replay and revokes sessions", async () => {
      const device = (
        await request(app)
          .post("/oauth/device/code")
          .type("form")
          .send({ client_id: "forge-cli" })
          .expect(200)
      ).body;
      const poll = () =>
        request(app).post("/oauth/token").type("form").send({
          client_id: "forge-cli",
          grant_type: "urn:ietf:params:oauth:grant-type:device_code",
          device_code: device.device_code,
        });
      expect((await poll().expect(400)).body.error).toBe(
        "authorization_pending",
      );
      expect((await poll().expect(400)).body.error).toBe("slow_down");
      await api("post", "/cli/approve")
        .send({ userCode: device.user_code, decision: "approve" })
        .expect(200);
      await api("post", "/cli/approve")
        .send({ userCode: device.user_code, decision: "approve" })
        .expect(409);
      await pool.query("UPDATE commercial.cli_devices SET polled_at=NULL");
      const t = (await poll().expect(200)).body;
      expect(
        (await api("get", "/cli/me", t.access_token).expect(200)).body.id,
      ).toBe(owner);
      const w = await workspaceFor();
      const invite = (await api("post", `/workspaces/${w}/invitations`).send({
        email: userFor(owner).email, role: "member", requestId: crypto.randomUUID(),
      }).expect(200)).body.id;
      // Even a valid native token cannot use its cached email for invitation access.
      await api("get", "/invitations", t.access_token).expect(403);
      await api("post", `/invitations/${invite}/accept`, t.access_token).expect(403);
      expect((await pool.query("SELECT accepted_by FROM commercial.workspace_invitations WHERE id=$1", [invite])).rows[0].accepted_by).toBeNull();
      await api("get", "/invitations").expect(200);
      await api("post", "/cli/approve", t.access_token)
        .send({ userCode: device.user_code, decision: "approve" })
        .expect(403);
      await poll().expect(400);
      const refresh = (token: string) =>
        request(app).post("/oauth/token").type("form").send({
          client_id: "forge-cli",
          grant_type: "refresh_token",
          refresh_token: token,
        });
      const newer = (await refresh(t.refresh_token).expect(200)).body;
      await api("get", "/cli/me", t.access_token).expect(401);
      await api("get", "/cli/me", newer.access_token).expect(200);
      await refresh(t.refresh_token).expect(400);
      await api("get", "/cli/me", newer.access_token).expect(401);
      expect(
        (
          await pool.query(
            "SELECT access_hash,refresh_hash FROM commercial.cli_sessions",
          )
        ).rows[0].access_hash,
      ).not.toContain("forge_access_");
    });
    it("supports explicit device denial and expiry without issuing credentials", async () => {
      const device = (
        await request(app)
          .post("/oauth/device/code")
          .type("form")
          .send({ client_id: "forge-cli" })
      ).body;
      await api("post", "/cli/approve")
        .send({ userCode: device.user_code, decision: "deny" })
        .expect(200);
      const poll = () =>
        request(app).post("/oauth/token").type("form").send({
          client_id: "forge-cli",
          grant_type: "urn:ietf:params:oauth:grant-type:device_code",
          device_code: device.device_code,
        });
      expect((await poll().expect(400)).body.error).toBe("access_denied");
      await pool.query(
        "UPDATE commercial.cli_devices SET expires_at=now()-interval '1 second'",
      );
      expect((await poll().expect(400)).body.error).toBe("expired_token");
      expect(
        (
          await pool.query(
            "SELECT count(*)::int AS n FROM commercial.cli_sessions",
          )
        ).rows[0].n,
      ).toBe(0);
    });

// @forge:test_case
// id: flow_refresh_installation_access_29
// name: Issues signed organisation leases, isolates installations and rechecks revoked membership
// description: Real API and Postgres sign leases, isolate installation credentials and reject
//   refreshed access after membership revocation.
// verifies:
// - criterion: criterion:flow_refresh_installation_access_29_behavior
//   description: Real API and Postgres sign leases, isolate installation credentials and reject
//     refreshed access after membership revocation.
// symbol: issues signed organisation leases, isolates installations and rechecks revoked membership
// @forge:end
    it("issues signed organisation leases, isolates installations and rechecks revoked membership", async () => {
      const { privateKey, publicKey } = generateKeyPairSync("ed25519");
      app = createApp({
        pool: runtimePool,
        stripe: stripe as unknown as Stripe,
        auth: auth as unknown as SupabaseClient,
        config: {
          ...config,
          entitlementPrivateKey: privateKey
            .export({ type: "pkcs8", format: "pem" })
            .toString(),
          entitlementKeyId: "test",
        },
      });
      const w = await workspaceFor();
      await pool.query(
        "UPDATE commercial.accounts SET subscription_status='active',reconciled_at=now(),current_period_end=now()+interval '30 days',seat_quantity=1 WHERE user_id=$1",
        [owner],
      );
      await pool.query(
        "INSERT INTO commercial.workspace_members VALUES($1,$2,'member')",
        [w, other],
      );
      const registration = {
        organization: w,
        request_id: crypto.randomUUID(),
        installation_token:
          "forge_install_" + randomBytes(32).toString("base64url"),
      };
      const first = (
        await api("post", "/installations/activate", other)
          .send(registration)
          .expect(200)
      ).body;
      const retry = (
        await api("post", "/installations/activate", other)
          .send(registration)
          .expect(200)
      ).body;
      expect(retry.installation_id).toBe(first.installation_id);
      const [header, claims, signature] = first.lease.split(".");
      expect(
        verify(
          null,
          Buffer.from(header + "." + claims),
          publicKey,
          Buffer.from(signature, "base64url"),
        ),
      ).toBe(true);
      expect(
        JSON.parse(Buffer.from(claims, "base64url").toString()),
      ).toMatchObject({
        organization: w,
        sub: other,
        installation_id: first.installation_id,
      });
      await api("get", "/workspaces", registration.installation_token).expect(
        403,
      );
      await api(
        "post",
        "/installations/refresh",
        registration.installation_token,
      )
        .send({ organization: w, installation_id: first.installation_id })
        .expect(200);
      await api(
        "post",
        "/installations/refresh",
        registration.installation_token,
      )
        .send({ organization: w, installation_id: crypto.randomUUID() })
        .expect(401);
      await api("delete", `/workspaces/${w}/members/${other}`).expect(200);
      await api(
        "post",
        "/installations/refresh",
        registration.installation_token,
      )
        .send({ organization: w, installation_id: first.installation_id })
        .expect(403);
      await api(
        "post",
        "/installations/deactivate",
        registration.installation_token,
      )
        .send({ installation_id: first.installation_id })
        .expect(200);
      await api(
        "post",
        "/installations/refresh",
        registration.installation_token,
      )
        .send({ organization: w, installation_id: first.installation_id })
        .expect(401);
      expect(
        (await request(app).get("/api/cli/config")).body.public_keys.test,
      ).toContain("PUBLIC KEY");
    });
    it("returns actionable malformed-device errors and requires membership for billing selection", async () => {
      await request(app).post("/oauth/device/code").expect(400);
      await request(app)
        .post("/oauth/token")
        .type("form")
        .send({ client_id: "forge-cli", grant_type: "unknown" })
        .expect(400);
      await api("get", "/account")
        .set("X-Forge-Organization", "not-a-uuid")
        .expect(400);
      await api("get", "/account")
        .set("X-Forge-Organization", crypto.randomUUID())
        .expect(403);
    });

    it.skipIf(!existsSync(resolve("../../packages/cli/.venv/bin/python")))(
      "runs the actual Python account client against the marketing API and Postgres",
      async () => {
        const { privateKey } = generateKeyPairSync("ed25519");
        const liveConfig = {
          ...config,
          entitlementPrivateKey: privateKey
            .export({ type: "pkcs8", format: "pem" })
            .toString(),
          entitlementKeyId: "smoke",
        };
        const liveApp = createApp({
          pool: runtimePool,
          stripe: stripe as unknown as Stripe,
          auth: auth as unknown as SupabaseClient,
          config: liveConfig,
        });
        const server = liveApp.listen(0, "127.0.0.1");
        await new Promise<void>((resolve) => server.once("listening", resolve));
        liveConfig.origin =
          "http://127.0.0.1:" + (server.address() as { port: number }).port;
        const folder = await realpath(
          await mkdtemp(join(tmpdir(), "forge-account-client-")),
        );
        try {
          await pool.query(
            "UPDATE commercial.accounts SET subscription_status='active',reconciled_at=now(),current_period_end=now()+interval '30 days' WHERE user_id=$1",
            [owner],
          );
          const device = (
            await request(liveApp)
              .post("/oauth/device/code")
              .type("form")
              .send({ client_id: "forge-cli" })
              .expect(200)
          ).body;
          await request(liveApp)
            .post("/api/cli/approve")
            .set("Authorization", `Bearer ${owner}`)
            .set("Origin", liveConfig.origin)
            .send({ userCode: device.user_code, decision: "approve" })
            .expect(200);
          const t = (
            await request(liveApp)
              .post("/oauth/token")
              .type("form")
              .send({
                client_id: "forge-cli",
                grant_type: "urn:ietf:params:oauth:grant-type:device_code",
                device_code: device.device_code,
              })
              .expect(200)
          ).body;
          const output = await new Promise<string>((resolvePromise, reject) => {
            const child = spawn(
              resolve("../../packages/cli/.venv/bin/python"),
              [
                resolve("../../packages/cli/tests/smoke/account_client.py"),
                liveConfig.origin,
                join(folder, "project"),
              ],
              {
                env: { ...process.env, FORGE_HOME: join(folder, "identity") },
                stdio: ["pipe", "pipe", "pipe"],
              },
            );
            let out = "",
              err = "";
            child.stdout.on("data", (d) => (out += d));
            child.stderr.on("data", (d) => (err += d));
            child.on("error", reject);
            child.on("close", (code) =>
              code === 0 ? resolvePromise(out) : reject(new Error(err)),
            );
            child.stdin.end(JSON.stringify(t));
          });
          expect(JSON.parse(output)).toMatchObject({
            verified: true,
            userId: owner,
          });
          expect(
            (
              await pool.query(
                "SELECT count(*)::int AS n FROM commercial.workspace_projects",
              )
            ).rows[0].n,
          ).toBe(1);
        } finally {
          await new Promise<void>((resolve, reject) =>
            server.close((e) => (e ? reject(e) : resolve())),
          );
          await rm(folder, { recursive: true, force: true });
        }
      },
      30000,
    );

    it("cascades a deleted Supabase user into revocation of CLI sessions", async () => {
      const d = (
        await request(app)
          .post("/oauth/device/code")
          .type("form")
          .send({ client_id: "forge-cli" })
      ).body;
      await api("post", "/cli/approve")
        .send({ userCode: d.user_code, decision: "approve" })
        .expect(200);
      const t = (
        await request(app)
          .post("/oauth/token")
          .type("form")
          .send({
            client_id: "forge-cli",
            grant_type: "urn:ietf:params:oauth:grant-type:device_code",
            device_code: d.device_code,
          })
          .expect(200)
      ).body;
      await pool.query("DELETE FROM auth.users WHERE id=$1", [owner]);
      await api("get", "/cli/me", t.access_token).expect(401);
      expect(
        (
          await pool.query(
            "SELECT count(*)::int AS n FROM commercial.cli_sessions",
          )
        ).rows[0].n,
      ).toBe(0);
    });
    it("rejects invalid bodies, origins and modes and sends security headers", async () => {
      await request(app)
        .post("/api/account/checkout")
        .set("Authorization", `Bearer ${owner}`)
        .set("Origin", "https://evil.example")
        .send({ cycle: "monthly" })
        .expect(403);
      await api("post", "/account/checkout")
        .send({ cycle: "forever" })
        .expect(400);
      await api("post", "/account/checkout")
        .send({ cycle: "monthly", uiMode: "hosted" })
        .expect(400);
      await api("post", "/account/checkout").send([]).expect(400);
      const result = await api("get", "/account");
      expect(result.headers["x-frame-options"]).toBe("DENY");
      expect(result.headers["cache-control"]).toBe("no-store");
    });
    it("blocks checkout without configuration and caches server-owned public prices", async () => {
      app = createApp({
        pool: runtimePool,
        stripe: stripe as unknown as Stripe,
        auth: auth as unknown as SupabaseClient,
        config: { ...config, webhookSecret: "" },
      });
      await api("post", "/account/checkout")
        .send({ cycle: "monthly" })
        .expect(503);
      await request(app).get("/api/plans").expect(200);
      await request(app).get("/api/plans").expect(200);
      expect(stripe.prices.retrieve).toHaveBeenCalledTimes(2);
    });
  },
);

// @forge:test_case
// id: suite_apps_marketing_server_accounts_test_ts
// name: accounts.test verification
// description: 'Exercise server/configuration boundaries with test fixtures and assert returned
//   errors or persisted effects. Account integration cases require disposable PostgreSQL and
//   use substituted Stripe/Supabase clients. Authored cases: fails closed without required
//   settings or with unapproved live keys; rejects secret and legacy service-role keys before
//   a browser build; migrates payment identity and status to the sole owner, never collaborators,
//   and is repeatable; refuses ambiguous legacy billing instead of losing subscriptions; verifies
//   identity and isolates account reads including old members; keeps retired repository-bound
//   routes unavailable; cannot target another account with injected identifiers or roles;
//   removes the hosted portal and scopes billing data to the signed-in customer; only changes
//   renewal for the authenticated active subscription; rejects incomplete or foreign payment
//   updates without changing a card; recovers a pending card setup without buying another
//   subscription; serializes repeated checkout, has account metadata and never trusts a return
//   URL; creates one customer and one account on concurrent first purchase without GitHub;
//   recovers an interrupted embedded session without another payable session; expires a legacy
//   hosted session before replacing it; clears an expired session and permits a different
//   billing cycle; requires cancelling an open checkout before changing cycle and refuses
//   completed cancellation; allows repurchase after cancellation without reusing the completed
//   checkout; blocks a second subscription before webhook delivery; reconciles migrated metadata
//   without requiring repository identity; fails closed for wrong account metadata and duplicate
//   current subscriptions; does not let an expired newer subscription mask an active subscription;
//   rejects unsupported prices and quantities and missing existing provider records; deduplicates
//   signed webhook events and retries current-state reconciliation; revokes runtime access
//   to all retired tables and keeps audit append-only; forces RLS and denies browser access
//   even with accidental table grants; creates a stable personal workspace and preserves existing
//   billing identity; creates exactly one project for concurrent identical requests and rejects
//   changed input; rejects malformed project inputs without creating records; accepts project
//   invitations as a scoped guest without revealing other projects; accepts collaborators without purchasing capacity; enforces invitation expiry and current
//   issuer authority; rejects retired seat purchases;
//   pairs the website identity, rotates refresh credentials, blocks replay and revokes sessions;
//   supports explicit device denial and expiry without issuing credentials; issues signed organisation leases, isolates
//   installations and rechecks revoked membership; returns actionable malformed-device errors
//   and requires membership for billing selection; cascades a deleted Supabase user into revocation
//   of CLI sessions; rejects invalid bodies, origins and modes and sends security headers;
//   blocks checkout without configuration and caches server-owned public prices.'
// component: component:commercial_http_api
// verifies:
// - criterion: criterion:tenant_isolation
//   description: With disposable PostgreSQL and substituted identity/provider clients, assert
//     unauthorized account access is denied and guests only see assigned projects.
// - criterion: criterion:shared_login
//   description: Exercise explicit approval, denial, expiry, refresh rotation, replay rejection
//     and revocation against the account API.
// - criterion: criterion:invitation_capacity
//   description: Accept authorised collaborators without purchasing capacity and reject CLI email snapshots.
// - criterion: criterion:retired_seat_purchase
//   description: Retired seat endpoints return 410 without provider mutations.
// - criterion: criterion:bounded_installation_access
//   description: Verify locally signed installation leases, reject unrelated installation
//     access and recheck revoked membership; provider rollout remains unverified.
// symbol: public key safety
// @forge:end
