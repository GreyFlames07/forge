import express from "express";
import { resolve } from "node:path";
import { browserSecurityHeaders } from "./browser-security";
import { distributionRoutes } from "./distribution";

export type PublicConfig = { origin: string; releaseDirectory?: string };

export function publicConfig(env: NodeJS.ProcessEnv): PublicConfig {
  const value = env.APP_ORIGIN?.trim();
  if (!value) throw new Error("Missing server configuration: APP_ORIGIN");
  const url = new URL(value);
  if (
    (url.protocol !== "https:" &&
      !(
        url.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(url.hostname)
      )) ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    url.username ||
    url.password
  )
    throw new Error(
      "APP_ORIGIN must be an HTTPS origin (HTTP is allowed only on loopback).",
    );
  return {
    origin: url.origin,
    releaseDirectory: env.FORGE_RELEASE_DIRECTORY?.trim() || undefined,
  };
}

// @forge:code
// id: serve_open_source_website
// name: Serve Open Source Website
// description: Serve the public website and native downloads without database, billing,
//   identity providers or installation activation. Retired account APIs return 404.
// component: component:commercial_http_api
// symbol: createPublicApp
// @forge:end
export function createPublicApp(
  config: PublicConfig,
  staticDirectory = resolve("dist"),
) {
  const app = express();
  app.disable("x-powered-by");
  app.use((_req, res, next) => {
    res.set(browserSecurityHeaders());
    if (config.origin.startsWith("https:"))
      res.set("Strict-Transport-Security", "max-age=31536000");
    next();
  });
  app.get(["/healthz", "/readyz"], (_req, res) =>
    res.json({ status: "ready" }),
  );
  app.use(distributionRoutes(config));
  app.use("/api", (_req, res) => res.status(404).json({ error: "Not found" }));
  app.use(express.static(staticDirectory));
  app.get("/{*path}", (_req, res) =>
    res.sendFile(resolve(staticDirectory, "index.html")),
  );
  return app;
}
