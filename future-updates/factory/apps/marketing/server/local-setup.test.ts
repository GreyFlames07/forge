// @vitest-environment node
import { describe, it, expect } from "vitest";
import {
  mkdtempSync,
  mkdirSync,
  copyFileSync,
  symlinkSync,
  writeFileSync,
  readFileSync,
  statSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { createPrivateKey } from "node:crypto";
import { parse } from "dotenv";

function withSetup(
  source: string,
  check: (file: string, run: () => ReturnType<typeof spawnSync>) => void,
) {
  const dir = mkdtempSync(join(tmpdir(), "forge-local-setup-"));
  try {
    mkdirSync(join(dir, "scripts"));
    symlinkSync(resolve("node_modules"), join(dir, "node_modules"), "dir");
    const script = join(dir, "scripts/prepare-local.mjs");
    copyFileSync(resolve("scripts/prepare-local.mjs"), script);
    const file = join(dir, ".env");
    writeFileSync(file, source);
    check(file, () =>
      spawnSync(process.execPath, [script], { encoding: "utf8" }),
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
describe("local signing preparation", () => {
  it("writes an Ed25519 key privately, preserves settings and never rotates on repeat", () => {
    withSetup(
      "APP_ORIGIN=http://localhost:4173\nEXISTING=value\n",
      (file, run) => {
        const first = run();
        expect(first.status).toBe(0);
        expect(String(first.stdout)).not.toContain("BEGIN PRIVATE KEY");
        const saved = readFileSync(file, "utf8");
        const env = parse(saved);
        expect(env.EXISTING).toBe("value");
        expect(
          createPrivateKey(env.ENTITLEMENT_PRIVATE_KEY).asymmetricKeyType,
        ).toBe("ed25519");
        expect(statSync(file).mode & 0o777).toBe(0o600);
        expect(run().status).toBe(0);
        expect(readFileSync(file, "utf8")).toBe(saved);
      },
    );
  });
  it.each([
    "APP_ORIGIN=https://forge.example\n",
    "APP_ORIGIN=http://localhost:4173\nENTITLEMENT_KEY_ID=keep-me\n",
    "APP_ORIGIN=http://localhost:4173\nENTITLEMENT_KEY_ID=keep-me\nENTITLEMENT_PRIVATE_KEY=malformed\n",
  ])(
    "rejects unsafe or incomplete settings without replacing them [%#]",
    (source) => {
      withSetup(source, (file, run) => {
        expect(run().status).not.toBe(0);
        expect(readFileSync(file, "utf8")).toBe(source);
      });
    },
  );
});

// @forge:test_case
// id: suite_apps_marketing_server_local_setup_test_ts
// name: local-setup.test verification
// description: 'Exercise server/configuration boundaries with test fixtures and assert returned
//   errors or persisted effects. Account integration cases require disposable PostgreSQL and use
//   substituted Stripe/Supabase clients. Authored cases: writes an Ed25519 key privately, preserves
//   settings and never rotates on repeat.'
// component: component:commercial_http_api
// verifies: []
// @forge:end
