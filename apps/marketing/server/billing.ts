import type Stripe from "stripe";
import type { Pool, PoolClient } from "pg";
import type { Config } from "./config";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function transaction<T>(
  pool: Pool,
  run: (db: PoolClient) => Promise<T>,
): Promise<T> {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const result = await run(db);
    await db.query("COMMIT");
    return result;
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
}
export function subscriptionState(
  subscription: Stripe.Subscription,
  prices: Config["prices"],
) {
  const item = subscription.items.data[0];
  if (
    subscription.items.data.length !== 1 ||
    !Object.values(prices).includes(item.price.id) ||
    !Number.isInteger(item.quantity) ||
    (item.quantity ?? 0) < 1 ||
    (item.quantity ?? 0) > 1000
  )
    throw new Error("Unexpected subscription price or quantity.");
  return {
    id: subscription.id,
    quantity: item.quantity!,
    status: subscription.status,
    price: item.price.id,
    cancel: subscription.cancel_at_period_end,
    end: item.current_period_end
      ? new Date(item.current_period_end * 1000)
      : null,
  };
}

/** Refresh from Stripe under a customer lock. Event payload order never controls state. */
export async function reconcile(
  db: PoolClient,
  stripe: Stripe,
  customer: string,
  config: Config,
) {
  await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [
    customer,
  ]);
  const account = (
    await db.query(
      "SELECT * FROM commercial.accounts WHERE stripe_customer_id=$1",
      [customer],
    )
  ).rows[0];
  if (!account) throw new Error("Customer mapping not yet available.");
  const subscriptions = await stripe.subscriptions
    .list({ customer, status: "all", limit: 100 })
    .autoPagingToArray({ limit: 10000 });
  let selected: Stripe.Subscription | undefined;
  for (const subscription of subscriptions) {
    // Legacy metadata is accepted only for the exact billing record migrated to this owner.
    const matches =
      subscription.metadata.forge_account === account.user_id ||
      (!subscription.metadata.forge_account &&
        account.legacy_project_id &&
        subscription.metadata.forge_project === account.legacy_project_id);
    if (!matches) {
      if (!["canceled", "incomplete_expired"].includes(subscription.status))
        throw new Error(
          "Unmapped current subscription requires operator reconciliation.",
        );
      continue;
    }
    const current = !["canceled", "incomplete_expired"].includes(
      subscription.status,
    );
    const priorCurrent =
      selected && !["canceled", "incomplete_expired"].includes(selected.status);
    if (current && priorCurrent)
      throw new Error(
        "Multiple current subscriptions require operator reconciliation.",
      );
    if (
      !selected ||
      (current && !priorCurrent) ||
      (!current && !priorCurrent && subscription.created > selected.created)
    )
      selected = subscription;
  }
  if (!selected) {
    // Fail closed if a previously recorded subscription unexpectedly disappears.
    if (account.subscription_id)
      throw new Error("Recorded subscription missing from provider response.");
    return;
  }
  const state = subscriptionState(selected, config.prices);
  await db.query(
    `UPDATE commercial.accounts SET subscription_id=$1,subscription_status=$2,price_id=$3,
    cancel_at_period_end=$4,current_period_end=$5,reconciled_at=now(),seat_quantity=$7 WHERE user_id=$6`,
    [
      state.id,
      state.status,
      state.price,
      state.cancel,
      state.end,
      account.user_id,
      state.quantity,
    ],
  );
}

/** Durable inbox retries and periodic reconciliation recover missed provider events. */
export async function drainEvents(pool: Pool, stripe: Stripe, config: Config) {
  for (let i = 0; i < 20; i++) {
    const processed = await transaction(pool, async (db) => {
      const event = (
        await db.query(`SELECT * FROM commercial.stripe_events WHERE processed_at IS NULL
        AND next_attempt_at <= now() ORDER BY received_at FOR UPDATE SKIP LOCKED LIMIT 1`)
      ).rows[0];
      if (!event) return false;
      await db.query("SAVEPOINT processing");
      try {
        await reconcile(db, stripe, event.customer_id, config);
        await db.query(
          "UPDATE commercial.stripe_events SET processed_at=now() WHERE id=$1",
          [event.id],
        );
      } catch {
        await db.query("ROLLBACK TO SAVEPOINT processing");
        await db.query(
          `UPDATE commercial.stripe_events SET attempts=attempts+1,
          next_attempt_at=now()+ make_interval(secs => LEAST(3600, power(2, LEAST(attempts+1, 12)))::int) WHERE id=$1`,
          [event.id],
        );
      }
      return true;
    });
    if (!processed) break;
  }
}

// @forge:component
// id: commercial_billing
// name: Commercial Billing
// description: Reconcile provider subscription state under customer locks and retry
//   durable webhook inbox entries.
// container: container:commercial_api
// responsibilities:
// - Reconcile provider subscription state under customer locks and retry durable webhook
//   inbox entries.
// interfaces:
// - name: Inbox Drain
//   kind: scheduled_callback
//   entrypoint: drainEvents
//   description: Claim due events and retry failed reconciliation under database locks.
//   inputs: []
//   outputs: []
// @forge:end

// @forge:code
// id: reconcile_commercial_billing
// name: Reconcile Commercial Billing
// description: Fetch authoritative Stripe subscription state under a customer lock and retry inbox
//   failures using savepoints and exponential delay.
// component: component:commercial_billing
// @forge:end

// @forge:entity_shape
// entity: entity:billing_event
// definition:
//   fields:
//   - name: id
//     type: string
//     required: true
//   - name: customer_id
//     type: string
//     required: true
//   - name: processed_at
//     type: datetime
//     required: false
//   - name: attempts
//     type: integer
//     required: true
//   - name: next_attempt_at
//     type: datetime
//     required: true
//   - name: received_at
//     type: datetime
//     required: true
// @forge:end

// @forge:storage
// id: stripe_event_store
// name: Stripe Event Store
// description: Observed persistence used by billing event.
// entity: entity:billing_event
// owner: component:commercial_billing
// store: external_system:supabase
// kind: postgresql
// location:
//   table: commercial.stripe_events
// access_patterns:
// - Deduplicate signed webhook event IDs.
// - Claim due events with FOR UPDATE SKIP LOCKED and retry with bounded exponential delay.
// @forge:end
