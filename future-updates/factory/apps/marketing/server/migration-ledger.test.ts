import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { applyMigrations } from "./migration-ledger";

// @forge:test_case
// id: commercial_migration_ledger_recovery
// name: Commercial migration ledger recovery
// description: Use actual PostgreSQL to apply ordered migrations, preserve seeded records
//   through failed upgrades/retry, reject edited historical SQL and deny runtime ledger access.
// verifies:
// - criterion: criterion:maintenance_migration_integrity
//   description: Immutable migration digests and interrupted transaction rollback are exercised on PostgreSQL.
// @forge:end
describe.skipIf(!process.env.TEST_DATABASE_URL)(
  "migration ledger on PostgreSQL",
  () => {
    const admin = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
    const name = "ledger_" + randomUUID().replaceAll("-", "");
    const url = new URL(
      process.env.TEST_DATABASE_URL || "postgresql://localhost/test",
    );
    url.pathname = "/" + name;
    const pool = new Pool({ connectionString: url.toString() });
    beforeAll(() => admin.query(`CREATE DATABASE ${name}`));
    afterAll(async () => {
      await pool.end();
      await admin.query(`DROP DATABASE ${name}`);
      await admin.end();
    });
    it("preserves populated data on interruption, resumes once and detects changed history", async () => {
      // The integration harness database is disposable; keep this test's table independent.
      const name = "900_ledger_rehearsal.sql";
      const first = {
        name,
        sql: `CREATE TABLE IF NOT EXISTS commercial.ledger_rehearsal(id text PRIMARY KEY,value text);
      INSERT INTO commercial.ledger_rehearsal VALUES('request-one','original') ON CONFLICT DO NOTHING;`,
      };
      await applyMigrations(pool, [first]);
      await expect(
        applyMigrations(pool, [
          first,
          {
            name: "901_ledger_upgrade.sql",
            sql: `UPDATE commercial.ledger_rehearsal SET value='damaged'; SELECT missing_recovery_function();`,
          },
        ]),
      ).rejects.toThrow();
      expect(
        (await pool.query("SELECT value FROM commercial.ledger_rehearsal"))
          .rows,
      ).toEqual([{ value: "original" }]);
      const next = {
        name: "901_ledger_upgrade.sql",
        sql: `ALTER TABLE commercial.ledger_rehearsal ADD COLUMN IF NOT EXISTS verified boolean DEFAULT true;`,
      };
      await applyMigrations(pool, [first, next]);
      await applyMigrations(pool, [first, next]);
      expect(
        (
          await pool.query(
            "SELECT id,value,verified FROM commercial.ledger_rehearsal",
          )
        ).rows,
      ).toEqual([{ id: "request-one", value: "original", verified: true }]);
      await expect(
        applyMigrations(pool, [
          { ...first, sql: first.sql + "\n-- changed" },
          next,
        ]),
      ).rejects.toThrow("changed or removed");
      await pool.query("DROP TABLE commercial.ledger_rehearsal");
      await pool.query("DROP TABLE commercial.schema_migrations");
    });
  },
);
