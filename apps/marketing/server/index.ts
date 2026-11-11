import { assertAccountSchema } from "./readiness";
import { databaseOptions } from "./database";
import { assertRuntimeDatabaseRole } from "./database-security";
import "dotenv/config";
import express from "express";
import { resolve } from "node:path";
import { Pool } from "pg";
import Stripe from "stripe";
import { createClient } from "@supabase/supabase-js";
import { createApp } from "./app";
import { configFromEnv } from "./config";
import { drainEvents, reconcile, transaction } from "./billing";

const config = configFromEnv(process.env);
const pool = new Pool({
  ...databaseOptions(config.databaseUrl, process.env),
  max: 10,
});
await assertRuntimeDatabaseRole(pool);
await assertAccountSchema(pool);
pool.on("error", () =>
  console.error(
    "Database connection failed; subsequent requests will reconnect.",
  ),
);
const stripe = new Stripe(config.stripeKey, {
  maxNetworkRetries: 2,
  timeout: 15000,
});
const auth = createClient(config.supabaseUrl, config.supabaseKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const app = createApp({ pool, stripe, auth, config });
app.use(express.static(resolve("dist")));
app.get("/{*path}", (_req, res) => res.sendFile(resolve("dist/index.html")));
const port = Number(process.env.PORT || 4175);
const host = process.env.HOST || "127.0.0.1";
const server = app.listen(port, host, () => {
  console.log(`Forge account API listening on ${host}:${port}`);
});
let running = false;
let lastReconcile = 0;
const timer = setInterval(async () => {
  if (running) return;
  running = true;
  try {
    await drainEvents(pool, stripe, config);
    if (Date.now() - lastReconcile > 15 * 60_000) {
      await pool.query(
        "DELETE FROM commercial.cli_devices WHERE expires_at < now()-interval '1 day'",
      );
      await pool.query(
        "DELETE FROM commercial.cli_sessions WHERE expires_at < now()-interval '30 days'",
      );
      const customers = (
        await pool.query(
          "SELECT stripe_customer_id FROM commercial.accounts WHERE stripe_customer_id IS NOT NULL",
        )
      ).rows;
      for (const { stripe_customer_id } of customers) {
        try {
          await transaction(pool, (db) =>
            reconcile(db, stripe, stripe_customer_id, config),
          );
        } catch {
          console.error("Scheduled billing reconciliation failed; will retry.");
        }
      }
      lastReconcile = Date.now();
    }
  } catch {
    console.error("Billing worker failed; will retry.");
  } finally {
    running = false;
  }
}, 5000);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    clearInterval(timer);
    server.close(() => {
      void pool.end();
    });
  });

// @forge:code
// id: start_commercial_server
// name: Start Commercial Server
// description: Check database readiness, serve API and static assets, drain billing events every
//   five seconds and periodically reconcile accounts and expire CLI records.
// component: component:commercial_http_api
// @forge:end
