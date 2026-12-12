/** Static Pages files plus a local Release-asset redirect fixture; no application API. */
import express from "express";
import { resolve, join } from "node:path";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { writeStaticSite } from "../../scripts/static-site";
const site = mkdtempSync(join(tmpdir(), "forge-static-site-"));
cpSync(resolve(import.meta.dirname, "../../dist"), site, { recursive: true });
const app = express();
const server = app.listen(0, "127.0.0.1", () => {
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("No static listener");
  const origin = `http://127.0.0.1:${address.port}`;
  writeStaticSite({
    directory: site,
    source: origin + "/releases/latest/download",
    releaseDirectory: process.argv[2],
    requireArchives: true,
  });
  app.use("/forge", express.static(site));
  // GitHub asset downloads redirect to signed URLs. This exercises that HTTP handoff locally.
  app.get("/releases/latest/download/:file", (req, res) =>
    res.redirect(
      302,
      "/release-assets/" +
        encodeURIComponent(req.params.file) +
        "?signature=local-fixture",
    ),
  );
  app.use("/release-assets", express.static(process.argv[2]));
  app.use((_req, res) => res.status(404).sendFile(resolve(site, "404.html")));
  console.log(JSON.stringify({ origin }));
});
process.on("SIGTERM", () =>
  server.close(() => {
    rmSync(site, { recursive: true, force: true });
    process.exit(0);
  }),
);
