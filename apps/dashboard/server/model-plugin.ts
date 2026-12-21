import { localApi, projectHostname } from "./local-api";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";
const repository = fileURLToPath(new URL("../../../", import.meta.url));

/** Development uses the same live server as the installed CLI. Builds contain UI only. */
// @forge:code
// id: serve_dashboard_snapshot
// name: Serve Live Dashboard Model
// description: Proxy read-only model requests to the local loopback server.
// component: component:cli_dashboard
// verification:
//   required: []
// @forge:end
export function modelPlugin(): Plugin {
  return {
    name: "forge-local-api",
    configureServer(server) {
      const root = process.env.FORGE_MODEL_ROOT || repository;
      const printUrls = server.printUrls.bind(server);
      server.printUrls = () => {
        printUrls();
        const address = server.httpServer?.address();
        if (address && typeof address !== "string") {
          server.config.logger.info(`  Forge: http://${projectHostname(root)}:${address.port}/`);
        }
      };
      const api = localApi(process.env.FORGE_MODEL_PYTHON || `${repository}packages/cli/.venv/bin/python`,
        root,
        {...process.env, PYTHONPATH: `${repository}packages/model/src:${repository}packages/cli/src`});
      server.httpServer?.once("close", api.close);
      server.middlewares.use((request, response, next) => {
        if (request.url?.startsWith("/api/forge/") || request.url?.split("?")[0] === "/forge-model.json") api.handle(request, response);
        else if (request.url?.startsWith("/api/")) {
          response.writeHead(404, {"Content-Type": "application/json"});
          response.end(JSON.stringify({error: "Unknown endpoint."}));
        } else next();
      });
    },
  };
}
