import { createHash } from "node:crypto";
import type { Pool } from "pg";
import { transaction } from "./billing";

// @forge:code
// id: apply_recorded_commercial_migrations
// name: Apply recorded commercial migrations
// description: Apply immutable ordered SQL under a transaction/advisory lock, retaining
//   content digests and denying runtime roles access to the administrative ledger.
// component: component:commercial_database
// symbol: applyMigrations
// @forge:end
/** Apply reviewed migrations once, rejecting edits to already-applied SQL. */
export async function applyMigrations(
  pool: Pool,
  migrations: { name: string; sql: string }[],
): Promise<void> {
  const names = migrations.map((item) => item.name);
  if (
    new Set(names).size !== names.length ||
    names.some((name) => !/^\d+_[a-z0-9_]+\.sql$/.test(name))
  )
    throw new Error("Migration names must be unique ordered SQL files.");
  await transaction(pool, async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(497415)");
    await db.query("CREATE SCHEMA IF NOT EXISTS commercial");
    await db.query(`CREATE TABLE IF NOT EXISTS commercial.schema_migrations (
      name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())`);
    await db.query("REVOKE ALL ON commercial.schema_migrations FROM PUBLIC");
    const applied = (
      await db.query("SELECT name,checksum FROM commercial.schema_migrations")
    ).rows;
    const current = new Map(
      migrations.map((item) => [
        item.name,
        createHash("sha256").update(item.sql).digest("hex"),
      ]),
    );
    if (applied.some((row) => current.get(row.name) !== row.checksum))
      throw new Error(
        "An applied migration was changed or removed; add a forward migration.",
      );
    for (const item of [...migrations].sort((a, b) =>
      a.name.localeCompare(b.name),
    )) {
      if (applied.some((row) => row.name === item.name)) continue;
      await db.query(item.sql);
      await db.query(
        "INSERT INTO commercial.schema_migrations(name,checksum) VALUES($1,$2)",
        [item.name, current.get(item.name)],
      );
    }
    for (const role of [
      "anon",
      "authenticated",
      "commercial_runtime",
      "service_role",
    ]) {
      const found = await db.query("SELECT 1 FROM pg_roles WHERE rolname=$1", [
        role,
      ]);
      if (found.rowCount)
        await db.query(
          `REVOKE ALL ON commercial.schema_migrations FROM ${role}`,
        );
    }
  });
}
