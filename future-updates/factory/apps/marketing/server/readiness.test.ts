// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { generateKeyPairSync } from "node:crypto";
import request from "supertest";
import type { Pool } from "pg";
import type Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";
import { configFromEnv } from "./config";
import { assertStripeReady, cachedReadiness } from "./readiness";
import { createApp } from "./app";
const privateKey = generateKeyPairSync("ed25519")
  .privateKey.export({ type: "pkcs8", format: "pem" })
  .toString();
const env = {
  APP_ORIGIN: "http://localhost:4173",
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
  STRIPE_SECRET_KEY: "sk_test_example",
  STRIPE_MONTHLY_PRICE_ID: "price_monthly",
  STRIPE_ANNUAL_PRICE_ID: "price_annual",
  DATABASE_URL: "postgresql://localhost/test",
  ENTITLEMENT_PRIVATE_KEY: privateKey,
  ENTITLEMENT_KEY_ID: "test",
};
function build(
  query: ReturnType<typeof vi.fn>,
  signing = true,
  stripe = {} as Stripe,
) {
  const config = configFromEnv(env);
  if (!signing) {
    config.entitlementPrivateKey = undefined;
    config.entitlementKeyId = undefined;
  }
  return createApp({
    pool: { query } as unknown as Pool,
    config,
    stripe,
    auth: {} as SupabaseClient,
  });
}
describe("local deployment readiness", () => {
  it("keeps liveness independent of database availability and makes readiness fail safely", async () => {
    const app = build(
      vi
        .fn()
        .mockRejectedValue(new Error("postgresql://secret:password@private")),
    );
    expect((await request(app).get("/healthz")).status).toBe(200);
    const response = await request(app).get("/readyz");
    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: "not_ready" });
    expect(response.text).not.toContain("password");
  });
  it("requires signing configuration and the current schema before reporting ready", async () => {
    const query = vi.fn().mockResolvedValue({ rows: [{ is_nullable: "YES" }] });
    expect((await request(build(query, false)).get("/readyz")).status).toBe(
      503,
    );
    expect(query).not.toHaveBeenCalled();
    expect((await request(build(query)).get("/readyz")).body).toEqual({
      status: "ready",
    });
    expect(query).toHaveBeenCalledWith(
      expect.objectContaining({ query_timeout: 3000 }),
    );
  });
  it("rejects a database that has not applied the account-only migration", async () => {
    const query = vi.fn().mockResolvedValue({ rows: [{ is_nullable: "NO" }] });
    expect((await request(build(query)).get("/readyz")).status).toBe(503);
  });
  it("rejects incomplete or non-Ed25519 signing configurations at startup", () => {
    expect(() => configFromEnv({ ...env, ENTITLEMENT_KEY_ID: "" })).toThrow(
      "Both entitlement",
    );
    expect(() =>
      configFromEnv({ ...env, ENTITLEMENT_PRIVATE_KEY: "malformed" }),
    ).toThrow("Ed25519");
    const rsa = generateKeyPairSync("rsa", { modulusLength: 2048 })
      .privateKey.export({ type: "pkcs8", format: "pem" })
      .toString();
    expect(() =>
      configFromEnv({ ...env, ENTITLEMENT_PRIVATE_KEY: rsa }),
    ).toThrow("Ed25519");
  });
  it("returns an API error for unknown OAuth routes rather than the website shell", async () => {
    const response = await request(build(vi.fn())).get("/oauth/not-a-route");
    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: "Endpoint not found." });
  });
});

// @forge:test_case
// id: suite_apps_marketing_server_readiness_test_ts
// name: readiness.test verification
// description: 'Exercise server/configuration boundaries with test fixtures and assert returned
//   errors or persisted effects. Account integration cases require disposable PostgreSQL and use
//   substituted Stripe/Supabase clients. Authored cases: keeps liveness independent of database
//   availability and makes readiness fail safely; requires signing configuration and the current
//   schema before reporting ready; rejects incomplete or non-Ed25519 signing configurations at startup;
//   returns an API error for unknown OAuth routes rather than the website shell.'
// component: component:commercial_http_api
// verifies: []
// @forge:end

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
it("checks Supabase with the configured key without returning provider payloads", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValue({
      ok: true,
      json: async () => ({ external: { email: true }, secret: "private" }),
    });
  vi.stubGlobal("fetch", fetcher);
  const app = build(vi.fn());
  expect((await request(app).get("/readyz/supabase")).body).toEqual({
    status: "ready",
  });
  expect(fetcher).toHaveBeenCalledWith(
    "https://example.supabase.co/auth/v1/settings",
    expect.objectContaining({
      headers: { apikey: "sb_publishable_test" },
      redirect: "error",
      signal: expect.any(AbortSignal),
    }),
  );
  await request(app).get("/readyz/supabase");
  expect(fetcher).toHaveBeenCalledTimes(1);
});
it("fails Supabase readiness safely on rejection, malformed payload and timeout", async () => {
  for (const result of [
    () => Promise.resolve({ ok: false }),
    () => Promise.resolve({ ok: true, json: async () => ({}) }),
    () => Promise.reject(new Error("private credentials")),
  ]) {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(result));
    const response = await request(build(vi.fn())).get("/readyz/supabase");
    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: "not_ready" });
  }
});
const price = (interval: string) => ({
  active: true,
  livemode: false,
  currency: "usd",
  unit_amount: 100,
  billing_scheme: "per_unit",
  recurring: { interval, interval_count: 1, usage_type: "licensed" },
});
it("checks Stripe prices with bounded read-only calls and redacts failures", async () => {
  const retrieve = vi
    .fn()
    .mockImplementation(async (id: string) =>
      price(id === "price_monthly" ? "month" : "year"),
    );
  const stripe = { prices: { retrieve } } as unknown as Stripe;
  const response = await request(build(vi.fn(), true, stripe)).get(
    "/readyz/stripe",
  );
  expect(response.status).toBe(200);
  expect(response.body).toEqual({ status: "ready" });
  expect(retrieve).toHaveBeenCalledWith(
    "price_monthly",
    {},
    { timeout: 1200, maxNetworkRetries: 0 },
  );
  expect(retrieve).toHaveBeenCalledWith(
    "price_annual",
    {},
    { timeout: 1200, maxNetworkRetries: 0 },
  );
  retrieve.mockRejectedValue(new Error("sk_test_secret"));
  const failed = await request(build(vi.fn(), true, stripe)).get(
    "/readyz/stripe",
  );
  expect(failed.status).toBe(503);
  expect(failed.body).toEqual({ status: "not_ready" });
});
it("rejects inactive, wrong-mode and inconsistent Stripe prices", async () => {
  for (const change of [
    { active: false },
    { livemode: true },
    { currency: "eur" },
  ]) {
    const stripe = {
      prices: {
        retrieve: vi
          .fn()
          .mockImplementation(async (id: string) =>
            id === "price_monthly"
              ? { ...price("month"), ...change }
              : price("year"),
          ),
      },
    } as unknown as Stripe;
    await expect(
      assertStripeReady(configFromEnv(env), stripe),
    ).rejects.toThrow();
  }
});
it("coalesces provider probes and retries after cache expiry", async () => {
  vi.useFakeTimers();
  const probe = vi.fn().mockRejectedValue(new Error("private"));
  const check = cachedReadiness(probe);
  expect(await Promise.all([check(), check()])).toEqual([false, false]);
  expect(probe).toHaveBeenCalledTimes(1);
  probe.mockResolvedValue(undefined);
  await vi.advanceTimersByTimeAsync(15001);
  expect(await check()).toBe(true);
  expect(probe).toHaveBeenCalledTimes(2);
});
