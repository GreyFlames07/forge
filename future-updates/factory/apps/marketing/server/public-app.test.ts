import { describe, it, expect } from "vitest";
import request from "supertest";
import { createPublicApp, publicConfig } from "./public-app";

describe("open-source website", () => {
  it("starts with no account, database or billing configuration", async () => {
    const config = publicConfig({ APP_ORIGIN: "http://127.0.0.1:4175" });
    const app = createPublicApp(config);
    const ready = await request(app).get("/readyz");
    expect(ready.headers["content-security-policy"]).not.toMatch(
      /stripe|supabase/,
    );
    expect(ready.body).toEqual({
      status: "ready",
    });
    expect((await request(app).get("/api/distribution")).body.available).toBe(
      false,
    );
    expect((await request(app).get("/install.sh")).status).toBe(503);
    for (const path of [
      "/api/account",
      "/api/plans",
      "/api/cli/activate",
      "/api/stripe/webhook",
    ])
      expect((await request(app).post(path)).status).toBe(404);
  });
  it("requires a trusted public origin", () => {
    for (const origin of [
      "http://example.com",
      "ftp://localhost",
      "https://user:pass@example.com",
      "https://example.com/path",
    ])
      expect(() => publicConfig({ APP_ORIGIN: origin })).toThrow();
    expect(() =>
      publicConfig({ APP_ORIGIN: "https://example.com" }),
    ).not.toThrow();
  });
});

// @forge:test_case
// id: public_website_without_accounts
// name: Public Website Without Accounts
// description: Start the real public Express application with only its origin; check readiness,
//   unpublished installer state, denied account APIs and no identity/payment CSP destinations.
// verifies:
// - criterion: criterion:account_free_cli
//   description: Website startup and public distribution require no account services or provider keys.
// @forge:end
