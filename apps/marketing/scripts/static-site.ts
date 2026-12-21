import { browserSecurityHeaders } from "./browser-security";
import {
  existsSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  statSync,
  realpathSync,
  rmSync,
} from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { SITE_PATHS } from "../src/site-routes";

export const PLATFORMS = [
  "darwin-arm64",
  "darwin-x86_64",
  "linux-arm64",
  "linux-x86_64",
];
export type PublishedRelease = {
  platform: string;
  version: string;
  filename: string;
  sha256: string;
};

export function siteBase(value = "/"): string {
  if (
    !/^\/(?:[A-Za-z0-9_.-]+\/)*$/.test(value) ||
    value.split("/").some((part) => part === "." || part === "..")
  )
    throw new Error(
      "Site base must be an absolute directory path ending in /.",
    );
  return value;
}

export function releaseSource(value: string): string {
  const url = new URL(value);
  if (
    (url.protocol !== "https:" &&
      !(
        url.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(url.hostname)
      )) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw new Error(
      "Release source must use HTTPS (or explicit loopback for verification).",
    );
  return value.replace(/\/$/, "");
}

export function publishedReleases(
  directory?: string,
  requireArchives = true,
): PublishedRelease[] {
  if (!directory || !existsSync(directory)) return [];
  const root = realpathSync(directory);
  return PLATFORMS.flatMap((platform) => {
    const path = resolve(root, platform + ".txt");
    if (!existsSync(path)) return [];
    const manifest = realpathSync(path);
    if (
      dirname(manifest) !== root ||
      !statSync(manifest).isFile() ||
      statSync(manifest).size > 4096
    )
      throw new Error("Unsafe release manifest");
    const lines = readFileSync(manifest, "utf8").trimEnd().split("\n");
    if (
      lines.length !== 3 ||
      lines[0].length > 64 ||
      !/^\d+\.\d+\.\d+$/.test(lines[0]) ||
      !/^[a-f0-9]{64}$/.test(lines[2])
    )
      throw new Error("Invalid release manifest");
    const filename = `forge-${lines[0]}-${platform}.tar.gz`;
    if (lines[1] !== filename || basename(lines[1]) !== lines[1])
      throw new Error("Invalid release archive name");
    if (requireArchives) {
      const archive = realpathSync(resolve(root, filename));
      if (dirname(archive) !== root || !statSync(archive).isFile())
        throw new Error("Unsafe release archive");
    }
    return [{ platform, version: lines[0], filename, sha256: lines[2] }];
  });
}
// @forge:code
// id: generate_static_website
// name: Generate Static Website
// description: Emit Pages-compatible route entry files, a static installer and release metadata;
//   advertise only supplied published release manifests and require no production API server.
// component: component:commercial_site
// symbol: writeStaticSite
// verification:
//   required: []
// @forge:end
export function writeStaticSite(options: {
  directory: string;
  source?: string;
  releaseDirectory?: string;
  requireArchives?: boolean;
}) {
  const root = resolve(options.directory);
  const source = options.source ? releaseSource(options.source) : undefined;
  const published = options.releaseDirectory
    ? publishedReleases(
        options.releaseDirectory,
        options.requireArchives ?? false,
      )
    : [];
  if (published.length && !source)
    throw new Error("Published releases require an explicit source URL");
  let html = readFileSync(resolve(root, "index.html"), "utf8");
  // Pages cannot read custom _headers files. Enforce the supported CSP via HTML.
  const policy = browserSecurityHeaders()["Content-Security-Policy"].replace(
    "frame-ancestors 'none'; ",
    "",
  );
  if (!html.includes('http-equiv="Content-Security-Policy"')) {
    html = html.replace(
      /(<meta charset="UTF-8"\s*\/?>(?:\s*))/i,
      '$1<meta http-equiv="Content-Security-Policy" content="' +
        policy.replaceAll("&", "&amp;").replaceAll('"', "&quot;") +
        '">\n',
    );
  }
  writeFileSync(resolve(root, "index.html"), html);
  for (const path of Object.values(SITE_PATHS).filter((path) => path !== "/")) {
    const directory = resolve(root, path.slice(1));
    mkdirSync(directory, { recursive: true });
    writeFileSync(resolve(directory, "index.html"), html);
  }
  writeFileSync(resolve(root, "404.html"), html);
  writeFileSync(resolve(root, ".nojekyll"), "");
  writeFileSync(
    resolve(root, "distribution.json"),
    JSON.stringify({
      available: published.length > 0,
      platforms: published.map((item) => item.platform),
      versions: [...new Set(published.map((item) => item.version))],
    }) + "\n",
  );
  const installer = published.length
    ? readFileSync(
        resolve(import.meta.dirname, "../public/install.sh.in"),
        "utf8",
      ).replace(
        "@FORGE_RELEASE_SOURCE@",
        "'" + source!.replaceAll("'", "'\\''") + "'",
      )
    : "#!/bin/sh\nprintf '%s\\n' 'Forge installer is not published yet.' >&2\nexit 1\n";
  writeFileSync(resolve(root, "install.sh"), installer, { mode: 0o644 });
  rmSync(resolve(root, "install.sh.in"), { force: true });
}
