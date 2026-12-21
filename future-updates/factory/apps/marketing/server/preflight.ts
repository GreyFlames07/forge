import "dotenv/config";
import { Pool } from "pg";
import Stripe from "stripe";
import { configFromEnv } from "./config";
import { databaseOptions } from "./database";
import { assertRuntimeDatabaseRole } from "./database-security";
import {
  assertAccountSchema,
  assertSigningConfigured,
  assertStripeReady,
  assertSupabaseReady,
} from "./readiness";

// Read-only checks: no users, subscriptions, projects or charges are created.
async function main() {
  const config = configFromEnv(process.env);
  assertSigningConfigured(config);
  if (
    process.env.VITE_SUPABASE_URL !== config.supabaseUrl ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY !== config.supabaseKey
  )
    throw new Error("Browser and API Supabase configuration must match.");
  const mode = config.live ? "live" : "test";
  if (!config.stripePublishableKey.startsWith(`pk_${mode}_`))
    throw new Error("Stripe browser and server key modes must match.");
  if (!config.webhookSecret.startsWith("whsec_"))
    throw new Error("Configure a Stripe webhook signature secret.");
  const pool = new Pool(databaseOptions(config.databaseUrl, process.env));
  try {
    await assertRuntimeDatabaseRole(pool);
    await assertAccountSchema(pool);
    console.log(
      "PASS database connectivity, runtime privileges and account/CLI schema",
    );
  } finally {
    await pool.end();
  }
  console.log("PASS signing identity and browser/API configuration agreement");
  const stripe = new Stripe(config.stripeKey, {
    timeout: 10000,
    maxNetworkRetries: 1,
  });
  await assertStripeReady(config, stripe);
  console.log(
    `PASS Stripe ${mode} credentials and active subscription prices (read-only)`,
  );
  await assertSupabaseReady(config);
  console.log("PASS Supabase identity endpoint and configured application key");
  console.log(
    "Webhook signing is configured; end-to-end webhook delivery requires a running local Stripe listener.",
  );
}
main().catch((error: unknown) => {
  const message =
    error instanceof Error && error.constructor === Error
      ? error.message
      : "Provider check failed; inspect configured credentials/connectivity.";
  console.error("Readiness failed: " + message);
  process.exitCode = 1;
});

// @forge:code
// id: check_commercial_readiness
// name: Check Commercial Readiness
// description: Read provider and database readiness without creating accounts, subscriptions or
//   charges.
// component: component:commercial_readiness
// @forge:end
