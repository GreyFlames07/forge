import type Stripe from "stripe";
import type { Pool } from "pg";
import { publicIdentityConfig } from "./cli-identity";
import type { Config } from "./config";

// @forge:component
// id: commercial_readiness
// name: Account Service Readiness
// container: container:commercial_api
// description: Verify account schema, signing configuration, Supabase Auth and configured Stripe prices through bounded read-only checks.
// responsibilities:
// - Fail readiness without exposing provider credentials or database errors.
// @forge:end

/** Verify the schema required by account billing and account-owned CLI access. */
export async function assertAccountSchema(pool: Pool): Promise<void> {
  const query = {
    text: `SELECT a.user_id, a.subscription_status, a.reconciled_at,
      d.device_hash, s.access_hash, n.user_id, n.token_hash, n.request_id
      FROM commercial.accounts a, commercial.cli_devices d,
      commercial.cli_sessions s, commercial.installations n LIMIT 0`,
    query_timeout: 3000,
  };
  await pool.query(query);
  const migrationQuery = {
    text: `SELECT is_nullable FROM information_schema.columns
      WHERE table_schema='commercial' AND table_name='installations'
        AND column_name='workspace_id'`,
    query_timeout: 3000,
  };
  const migration = await pool.query(migrationQuery);
  if (migration.rows[0]?.is_nullable !== "YES")
    throw new Error("Apply the account-only installation migration.");
}

/** A full account deployment must be able to issue installation entitlements. */
export function assertSigningConfigured(config: Config): void {
  if (!Object.keys(publicIdentityConfig(config).public_keys).length)
    throw new Error("Configure the server-only entitlement signing key.");
}

// @forge:code
// id: verify_commercial_schema
// symbol: assertAccountSchema
// name: Verify Commercial Schema
// description: Check required tables and columns and signing configuration before declaring account
//   service readiness.
// component: component:commercial_readiness
// @forge:end

// @forge:code
// id: check_stripe_dependency
// name: Check Stripe Dependency
// description: Read configured monthly and annual prices with bounded requests and validate mode, activity and billing shape without creating payments.
// component: component:commercial_readiness
// symbol: assertStripeReady
// @forge:end
/** Verify configured Stripe credentials and active recurring subscription prices without writes. */
export async function assertStripeReady(
  config: Config,
  stripe: Stripe,
): Promise<void> {
  const [monthly, annual] = await Promise.all([
    stripe.prices.retrieve(
      config.prices.monthly,
      {},
      {
        timeout: 1200,
        maxNetworkRetries: 0,
      },
    ),
    stripe.prices.retrieve(
      config.prices.annual,
      {},
      {
        timeout: 1200,
        maxNetworkRetries: 0,
      },
    ),
  ]);
  for (const [price, interval] of [
    [monthly, "month"],
    [annual, "year"],
  ] as const) {
    if (
      !price.active ||
      price.livemode !== config.live ||
      price.recurring?.interval !== interval ||
      price.recurring.interval_count !== 1 ||
      price.recurring.usage_type !== "licensed" ||
      price.billing_scheme !== "per_unit" ||
      !price.unit_amount ||
      price.unit_amount < 1
    )
      throw new Error(
        "Stripe prices must be active subscription monthly/annual prices in the configured mode.",
      );
  }
  if (monthly.currency !== annual.currency)
    throw new Error("Monthly and annual prices must use the same currency.");
}

// @forge:code
// id: check_supabase_dependency
// name: Check Supabase Dependency
// description: Read Auth settings using the configured application key with a deadline and no redirects; never export provider responses or keys.
// component: component:commercial_readiness
// symbol: assertSupabaseReady
// @forge:end
/** Verify the configured Supabase Auth endpoint accepts the application key. */
export async function assertSupabaseReady(config: Config): Promise<void> {
  const response = await fetch(config.supabaseUrl + "/auth/v1/settings", {
    redirect: "error",
    headers: { apikey: config.supabaseKey },
    signal: AbortSignal.timeout(1200),
  });
  if (!response.ok)
    throw new Error(
      "Supabase rejected the configured public identity settings.",
    );
  const settings = (await response.json()) as {
    external?: Record<string, boolean>;
  };
  if (!settings.external || typeof settings.external !== "object")
    throw new Error("Invalid Supabase identity settings response.");
}

/** Bound provider traffic and share simultaneous checks; responses never expose errors. */
export function cachedReadiness(
  check: () => Promise<void>,
): () => Promise<boolean> {
  let cached: { ready: boolean; expires: number } | undefined;
  let pending: Promise<boolean> | undefined;
  return () => {
    if (cached && cached.expires > Date.now())
      return Promise.resolve(cached.ready);
    if (pending) return pending;
    pending = Promise.resolve()
      .then(check)
      .then(
        () => true,
        () => false,
      )
      .then((ready) => {
        cached = { ready, expires: Date.now() + 15_000 };
        pending = undefined;
        return ready;
      });
    return pending;
  };
}
