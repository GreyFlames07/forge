// @vitest-environment node
import { describe, expect, it } from "vitest";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { databaseOptions } from "./database";

describe("database TLS", () => {
  it("keeps CA verification when a URL specifies verify-full", () => {
    const dir = mkdtempSync(join(tmpdir(), "forge-ca-"));
    try {
      const path = join(dir, "ca.crt");
      writeFileSync(path, "test certificate");
      const options = databaseOptions(
        "postgresql://user:password@db.example/postgres?sslmode=verify-full",
        { DATABASE_SSL_CA_FILE: path },
      );
      expect(options.ssl).toEqual({
        rejectUnauthorized: true,
        ca: "test certificate",
      });
      expect(
        new URL(options.connectionString!).searchParams.has("sslmode"),
      ).toBe(false);
    } finally {
      rmSync(dir, { recursive: true });
    }
  });
  it("refuses insecure remote configuration and URL overrides", () => {
    expect(() =>
      databaseOptions("postgresql://db.example/postgres", {
        DATABASE_SSL: "false",
      }),
    ).toThrow();
    for (const query of [
      "sslmode=require",
      "sslmode=no-verify",
      "ssl=false",
      "sslrootcert=other.pem",
      "sslcert=other.pem",
      "sslkey=other.pem",
    ])
      expect(() =>
        databaseOptions(`postgresql://db.example/postgres?${query}`, {}),
      ).toThrow();
  });
  it("allows plaintext only for local development and fails on a missing CA", () => {
    expect(
      databaseOptions("postgresql://localhost/postgres", {
        DATABASE_SSL: "false",
      }).ssl,
    ).toBe(false);
    expect(() =>
      databaseOptions("postgresql://db.example/postgres", {
        DATABASE_SSL_CA_FILE: "/nonexistent/forge-cert",
      }),
    ).toThrow();
  });
});

// @forge:test_case
// id: suite_apps_marketing_server_database_test_ts
// name: database.test verification
// description: 'Exercise server/configuration boundaries with test fixtures and assert returned
//   errors or persisted effects. Account integration cases require disposable PostgreSQL and use
//   substituted Stripe/Supabase clients. Authored cases: keeps CA verification when a URL specifies
//   verify-full; refuses insecure remote configuration and URL overrides; allows plaintext only
//   for local development and fails on a missing CA.'
// component: component:commercial_http_api
// verifies: []
// @forge:end
