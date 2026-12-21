import { readFileSync } from "node:fs";
import type { PoolConfig } from "pg";

/** Build a verified TLS connection for both migrations and the runtime. */
export function databaseOptions(
  url: string,
  env: NodeJS.ProcessEnv,
): PoolConfig {
  const connection = new URL(url);
  if (!["postgres:", "postgresql:"].includes(connection.protocol))
    throw new Error("Database URL must use PostgreSQL.");
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(
    connection.hostname,
  );
  const mode = connection.searchParams.get("sslmode");
  if (
    !local &&
    (env.DATABASE_SSL === "false" || (mode && mode !== "verify-full"))
  )
    throw new Error("Remote database connections require verified TLS.");
  // pg connection-string SSL parameters override the explicit TLS options.
  for (const key of ["ssl", "sslcert", "sslkey", "sslrootcert"])
    if (connection.searchParams.has(key))
      throw new Error(
        "Use DATABASE_SSL_CA_FILE for database TLS configuration.",
      );
  connection.searchParams.delete("sslmode");
  return {
    connectionString: connection.toString(),
    connectionTimeoutMillis: 10000,
    ssl:
      local && env.DATABASE_SSL === "false"
        ? false
        : {
            rejectUnauthorized: true,
            ...(env.DATABASE_SSL_CA_FILE
              ? { ca: readFileSync(env.DATABASE_SSL_CA_FILE, "utf8") }
              : {}),
          },
  };
}

// @forge:component
// id: commercial_database
// name: Commercial Database
// description: Connect with verified TLS, reject privileged runtime roles and apply ordered private-schema
//   migrations with a separate migration credential.
// container: container:commercial_api
// responsibilities:
// - Connect with verified TLS, reject privileged runtime roles and apply ordered private-schema
//   migrations with a separate migration credential.
// @forge:end

// @forge:code
// id: connect_commercial_database
// name: Connect Commercial Database
// description: Construct PostgreSQL options with certificate validation and explicit loopback development
//   handling.
// component: component:commercial_database
// @forge:end
