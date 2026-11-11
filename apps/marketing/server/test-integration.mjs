import { execFileSync, spawnSync } from "node:child_process";
const name = `forge-commercial-test-${process.pid}`;
try {
  execFileSync(
    "docker",
    [
      "run",
      "-d",
      "--rm",
      "--name",
      name,
      "-e",
      "POSTGRES_PASSWORD=forge-test-only",
      "-p",
      "127.0.0.1::5432",
      "postgres:17-alpine",
    ],
    { stdio: "pipe" },
  );
  let ready = false;
  for (let i = 0; i < 40; i++) {
    if (
      spawnSync("docker", ["exec", name, "pg_isready", "-U", "postgres"], {
        stdio: "ignore",
      }).status === 0
    ) {
      ready = true;
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  if (!ready) throw new Error("Test Postgres did not start.");
  const port = execFileSync("docker", ["port", name, "5432/tcp"], {
    encoding: "utf8",
  })
    .trim()
    .split(":")
    .pop();
  const result = spawnSync("npm", ["test", "--", "--run", ...process.argv.slice(2)], {
    stdio: "inherit",
    env: {
      ...process.env,
      TEST_DATABASE_URL: `postgresql://postgres:forge-test-only@127.0.0.1:${port}/postgres`,
    },
  });
  process.exitCode = result.status ?? 1;
} finally {
  spawnSync("docker", ["stop", name], { stdio: "ignore" });
}

// @forge:test_case
// id: commercial_postgres_harness
// name: Disposable account integration harness
// description: Start disposable PostgreSQL in Docker, wait for readiness, pass its connection URL
//   to the account test suite and remove the container in cleanup. Stripe and Supabase remain substitutes.
// verifies: []
// @forge:end
