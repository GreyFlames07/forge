import { databaseOptions } from "./database";
import "dotenv/config";
import { readFile, readdir } from "node:fs/promises";
import { Pool } from "pg";
import { applyMigrations } from "./migration-ledger";
if (!process.env.MIGRATION_DATABASE_URL)
  throw new Error("MIGRATION_DATABASE_URL is required.");
const pool = new Pool(
  databaseOptions(process.env.MIGRATION_DATABASE_URL, process.env),
);
try {
  const directory = new URL("./migrations/", import.meta.url);
  const migrations = (await readdir(directory))
    .filter((file) => /^\d+_.*\.sql$/.test(file))
    .sort();
  await applyMigrations(
    pool,
    await Promise.all(
      migrations.map(async (name) => ({
        name,
        sql: await readFile(new URL(name, directory), "utf8"),
      })),
    ),
  );
  console.log("Commercial schema migration complete.");
} finally {
  await pool.end();
}

// @forge:code
// id: migrate_commercial_schema
// name: Migrate Commercial Schema
// description: Use the separate migration credential and an advisory transaction lock to apply ordered
//   SQL files.
// component: component:commercial_database
// @forge:end
