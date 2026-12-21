import { Router } from "express";
import type { Pool, PoolClient } from "pg";
import type Stripe from "stripe";
import { randomUUID } from "node:crypto";
import { HttpError, reconcile, transaction } from "./billing";
import type { Config } from "./config";

type BillingRecord = {
  user_id: string;
  stripe_customer_id: string;
  subscription_id: string | null;
  subscription_status: string;
  cancel_at_period_end: boolean;
  current_period_end: Date | null;
  payment_setup_request_id: string | null;
  payment_setup_session_id: string | null;
};
const identifier = (value: string | { id: string } | null) =>
  typeof value === "string" ? value : value?.id;
/** Authenticated account billing. The mounted parent verifies Supabase identity/origin. */
export function accountManagement(pool: Pool, stripe: Stripe, config: Config) {
  const router = Router();
  async function account(db: Pool | PoolClient, id: string) {
    const row = (
      await db.query<BillingRecord>(
        "SELECT * FROM commercial.accounts WHERE user_id=$1",
        [id],
      )
    ).rows[0];
    if (!row?.stripe_customer_id)
      throw new HttpError(
        409,
        "Create a subscription before managing billing.",
      );
    return row;
  }
  async function locked<T>(
    id: string,
    work: (db: PoolClient, row: BillingRecord) => Promise<T>,
  ) {
    return transaction(pool, async (db) => {
      const ref = await account(db, id);
      await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
        ref.stripe_customer_id,
      ]);
      await db.query(
        "SELECT user_id FROM commercial.accounts WHERE user_id=$1 FOR UPDATE",
        [id],
      );
      await reconcile(db, stripe, ref.stripe_customer_id, config);
      return work(db, await account(db, id));
    });
  }
  async function audit(
    db: PoolClient,
    id: string,
    action: string,
    target: string,
  ) {
    await db.query(
      "INSERT INTO commercial.audit(actor_id,account_id,action,target_id) VALUES($1,$1,$2,$3)",
      [id, action, target],
    );
  }
  router.get("/account/billing", async (_req, res) => {
    const row = await locked(
      res.locals.billingAccountId,
      async (_db, row) => row,
    );
    const customer = await stripe.customers.retrieve(row.stripe_customer_id);
    if (customer.deleted)
      throw new HttpError(
        409,
        "Billing account is unavailable. Contact support.",
      );
    const subscription = row.subscription_id
      ? await stripe.subscriptions.retrieve(row.subscription_id)
      : null;
    if (
      subscription &&
      identifier(subscription.customer) !== row.stripe_customer_id
    )
      throw new HttpError(409, "Billing account mismatch.");
    const methodId = identifier(
      subscription?.default_payment_method ??
        customer.invoice_settings.default_payment_method,
    );
    const method = methodId
      ? await stripe.paymentMethods.retrieve(methodId)
      : null;
    if (method && identifier(method.customer) !== row.stripe_customer_id)
      throw new HttpError(409, "Payment method is unavailable.");
    const invoices = await stripe.invoices.list({
      customer: row.stripe_customer_id,
      limit: 12,
    });
    const price = subscription?.items.data[0]?.price;
    res.json({
      status: row.subscription_status,
      cancelAtPeriodEnd: row.cancel_at_period_end,
      periodEnd: row.current_period_end,
      price: price
        ? {
            amount: price.unit_amount,
            currency: price.currency,
            interval: price.recurring?.interval,
          }
        : null,
      paymentMethod: method?.card
        ? {
            brand: method.card.brand,
            last4: method.card.last4,
            expMonth: method.card.exp_month,
            expYear: method.card.exp_year,
          }
        : null,
      invoices: invoices.data
        .filter((i) => i.status !== "draft")
        .map((i) => ({
          id: i.id,
          number: i.number,
          created: i.created,
          status: i.status,
          amount: i.total,
          currency: i.currency,
          pdf: i.invoice_pdf,
        })),
    });
  });
  router.post("/account/renewal", async (req, res) => {
    if (typeof req.body.cancelAtPeriodEnd !== "boolean")
      throw new HttpError(400, "Choose whether to renew your subscription.");
    await locked(res.locals.billingAccountId, async (db, row) => {
      if (
        !row.subscription_id ||
        !["active", "trialing", "past_due"].includes(row.subscription_status)
      )
        throw new HttpError(
          409,
          "This subscription cannot be changed. Refresh billing status.",
        );
      await stripe.subscriptions.update(row.subscription_id, {
        cancel_at_period_end: req.body.cancelAtPeriodEnd,
      });
      await reconcile(db, stripe, row.stripe_customer_id, config);
      await audit(
        db,
        res.locals.user.id,
        req.body.cancelAtPeriodEnd
          ? "subscription.renewal_cancelled"
          : "subscription.renewal_enabled",
        row.subscription_id,
      );
    });
    res.json({ ok: true });
  });
  router.post("/account/payment-method", async (_req, res) => {
    if (
      !config.stripePublishableKey?.startsWith(
        config.live ? "pk_live_" : "pk_test_",
      )
    )
      throw new HttpError(503, "Payment updates are not configured.");
    const id = res.locals.billingAccountId;
    // Commit the request identity before provider calls so a lost response is recoverable.
    await transaction(pool, async (db) => {
      await account(db, id);
      await db.query(
        "UPDATE commercial.accounts SET payment_setup_request_id=coalesce(payment_setup_request_id,$1) WHERE user_id=$2",
        [randomUUID(), id],
      );
    });
    const result = await locked(id, async (db, row) => {
      let session: Stripe.Checkout.Session | undefined;
      if (row.payment_setup_session_id)
        session = await stripe.checkout.sessions.retrieve(
          row.payment_setup_session_id,
        );
      else
        session = (
          await stripe.checkout.sessions
            .list({ customer: row.stripe_customer_id, limit: 100 })
            .autoPagingToArray({ limit: 10000 })
        ).find(
          (s) =>
            s.metadata?.forge_payment_setup === row.payment_setup_request_id,
        );
      if (!session)
        session = await stripe.checkout.sessions.create(
          {
            mode: "setup",
            managed_payments: { enabled: false },
            currency: "aud",
            allowed_payment_method_types: ["card"],
            customer: row.stripe_customer_id,
            ui_mode: "embedded_page",
            return_url: `${config.origin}/account?billing=1&payment=returned`,
            metadata: {
              forge_account: id,
              forge_payment_setup: row.payment_setup_request_id,
            },
            setup_intent_data: { metadata: { forge_account: id } },
          },
          { idempotencyKey: `payment-setup-${row.payment_setup_request_id}` },
        );
      if (
        identifier(session.customer) !== row.stripe_customer_id ||
        session.mode !== "setup" ||
        session.metadata?.forge_account !== id
      )
        throw new HttpError(
          409,
          "Payment update does not belong to this account.",
        );
      if (
        session.status === "expired" ||
        (session.status === "open" && session.expires_at * 1000 <= Date.now())
      ) {
        await db.query(
          "UPDATE commercial.accounts SET payment_setup_session_id=NULL,payment_setup_request_id=NULL WHERE user_id=$1",
          [id],
        );
        return null;
      }
      await db.query(
        "UPDATE commercial.accounts SET payment_setup_session_id=$1 WHERE user_id=$2",
        [session.id, id],
      );
      if (session.status === "complete") return { complete: true };
      if (!session.client_secret)
        throw new HttpError(409, "Payment update is unavailable.");
      return {
        clientSecret: session.client_secret,
        publishableKey: config.stripePublishableKey,
      };
    });
    if (!result)
      throw new HttpError(409, "The payment update expired. Please try again.");
    res.json(result);
  });
  router.post("/account/payment-method/complete", async (_req, res) => {
    await locked(res.locals.billingAccountId, async (db, row) => {
      if (!row.payment_setup_session_id)
        throw new HttpError(409, "No payment update is pending.");
      const session = await stripe.checkout.sessions.retrieve(
        row.payment_setup_session_id,
      );
      if (
        session.status !== "complete" ||
        session.mode !== "setup" ||
        identifier(session.customer) !== row.stripe_customer_id ||
        session.metadata?.forge_account !== row.user_id ||
        session.metadata?.forge_payment_setup !== row.payment_setup_request_id
      )
        throw new HttpError(409, "Payment update is not confirmed yet.");
      const intentId = identifier(session.setup_intent);
      if (!intentId)
        throw new HttpError(409, "Payment update is not confirmed yet.");
      const intent = await stripe.setupIntents.retrieve(intentId);
      if (
        intent.status !== "succeeded" ||
        identifier(intent.customer) !== row.stripe_customer_id
      )
        throw new HttpError(409, "Payment update is not confirmed yet.");
      const methodId = identifier(intent.payment_method);
      if (!methodId) throw new HttpError(409, "Payment method is unavailable.");
      const method = await stripe.paymentMethods.retrieve(methodId);
      if (identifier(method.customer) !== row.stripe_customer_id)
        throw new HttpError(
          409,
          "Payment method does not belong to this account.",
        );
      await stripe.customers.update(
        row.stripe_customer_id,
        { invoice_settings: { default_payment_method: methodId } },
        { idempotencyKey: `payment-customer-${session.id}` },
      );
      if (
        row.subscription_id &&
        !["canceled", "incomplete_expired"].includes(row.subscription_status)
      )
        await stripe.subscriptions.update(
          row.subscription_id,
          { default_payment_method: methodId },
          { idempotencyKey: `payment-subscription-${session.id}` },
        );
      await audit(
        db,
        res.locals.user.id,
        "billing.payment_method_updated",
        session.id,
      );
      await db.query(
        "UPDATE commercial.accounts SET payment_setup_session_id=NULL,payment_setup_request_id=NULL WHERE user_id=$1",
        [row.user_id],
      );
    });
    res.json({ ok: true });
  });
  return router;
}

// @forge:code
// id: manage_commercial_billing
// name: Manage Commercial Billing
// description: Read billing and invoices, change renewal and create/complete provider payment-method
//   setup for the verified account.
// component: component:commercial_billing
// @forge:end
