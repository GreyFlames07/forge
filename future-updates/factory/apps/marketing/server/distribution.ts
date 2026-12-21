import express from "express";
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, resolve, basename } from "node:path";
import type { PublicConfig } from "./public-app";

const platforms = [
  "darwin-arm64",
  "darwin-x86_64",
  "linux-arm64",
  "linux-x86_64",
];
const template = resolve(import.meta.dirname, "../public/install.sh.in");
type Published = {
  platform: string;
  version: string;
  filename: string;
  sha256: string;
};

function releases(directory?: string): Published[] {
  if (!directory || !existsSync(directory)) return [];
  const root = realpathSync(directory);
  return platforms.flatMap((platform) => {
    try {
      const manifest = realpathSync(resolve(root, platform + ".txt"));
      if (dirname(manifest) !== root || statSync(manifest).size > 4096)
        return [];
      const lines = readFileSync(manifest, "utf8").trimEnd().split("\n");
      if (
        lines.length !== 3 ||
        lines[0].length > 64 ||
        !/^\d+\.\d+\.\d+$/.test(lines[0]) ||
        !/^[a-f0-9]{64}$/.test(lines[2])
      )
        return [];
      const filename = `forge-${lines[0]}-${platform}.tar.gz`;
      if (filename !== lines[1]) return [];
      const artifact = realpathSync(resolve(root, filename));
      if (dirname(artifact) !== root || !statSync(artifact).isFile()) return [];
      return [{ platform, version: lines[0], filename, sha256: lines[2] }];
    } catch {
      return [];
    }
  });
}

// @forge:code
// id: serve_customer_distribution
// name: Serve Customer Distribution
// description: Advertise only configured published platform bundles and render the one-command
//   bootstrap against the configured website origin without requiring account authentication.
// component: component:commercial_http_api
// symbol: distributionRoutes
// @forge:end
export function distributionRoutes(config: PublicConfig) {
  const router = express.Router();
  router.get("/api/distribution", (_req, res) => {
    const published = releases(config.releaseDirectory);
    res
      .set("Cache-Control", "no-store")
      .json({
        available: published.length > 0,
        platforms: published.map((item) => item.platform),
        versions: [...new Set(published.map((item) => item.version))],
      });
  });
  router.get("/install.sh", (_req, res) => {
    if (!releases(config.releaseDirectory).length) {
      res
        .status(503)
        .type("text/plain")
        .send("Forge installer is not published yet.\n");
      return;
    }
    const source = config.origin + "/downloads";
    const quoted = "'" + source.replaceAll("'", "'\\''") + "'";
    res
      .set("Cache-Control", "no-store")
      .type("text/plain")
      .send(
        readFileSync(template, "utf8").replace(
          "@FORGE_RELEASE_SOURCE@",
          quoted,
        ),
      );
  });
  router.get("/downloads/:file", (req, res) => {
    const file = req.params.file;
    if (file !== basename(file)) {
      res.sendStatus(404);
      return;
    }
    const published = releases(config.releaseDirectory);
    const manifest = published.find((item) => file === item.platform + ".txt");
    if (manifest) {
      res
        .set("Cache-Control", "no-store")
        .type("text/plain")
        .send(
          `${manifest.version}\n${manifest.filename}\n${manifest.sha256}\n`,
        );
      return;
    }
    if (!published.some((item) => item.filename === file)) {
      res.sendStatus(404);
      return;
    }
    res
      .set("Cache-Control", "public, max-age=31536000, immutable")
      .sendFile(realpathSync(resolve(config.releaseDirectory!, file)));
  });
  return router;
}
