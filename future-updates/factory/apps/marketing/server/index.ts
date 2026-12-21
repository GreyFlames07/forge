import "dotenv/config";
import { createPublicApp, publicConfig } from "./public-app";

const config = publicConfig(process.env);
const port = Number(process.env.PORT || 4175);
const host = process.env.HOST || "127.0.0.1";
const server = createPublicApp(config).listen(port, host, () => {
  console.log(`Forge public website listening on ${host}:${port}`);
});
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => server.close());

// @forge:code
// id: start_commercial_server
// name: Start Public Website Server
// description: Serve the open-source website and installer with no account database,
//   Supabase, payment provider, signing keys or billing background jobs.
// component: component:commercial_http_api
// @forge:end
