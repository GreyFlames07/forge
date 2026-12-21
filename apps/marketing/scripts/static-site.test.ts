// @vitest-environment node
import { describe, it, expect, afterEach } from "vitest";
import {
  mkdtempSync,
  readFileSync,
  writeFileSync,
  rmSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { siteBase, writeStaticSite } from "./static-site";
import { SITE_PATHS } from "../src/site-routes";
const folders: string[] = [];
afterEach(() => {
  for (const path of folders.splice(0))
    rmSync(path, { recursive: true, force: true });
});
function directory() {
  const path = mkdtempSync(join(tmpdir(), "forge-pages-"));
  folders.push(path);
  return path;
}
describe("GitHub Pages output", () => {
  it("emits public routes and an honest unpublished installer with no account pages", () => {
    const root = directory();
    writeFileSync(
      join(root, "index.html"),
      '<html><head><meta charset="UTF-8" /></head>static entry</html>',
    );
    writeStaticSite({ directory: root });
    for (const path of Object.values(SITE_PATHS))
      expect(existsSync(join(root, path, "index.html"))).toBe(true);
    for (const path of ["pricing", "sign-in", "sign-up", "account"])
      expect(existsSync(join(root, path))).toBe(false);
    expect(
      JSON.parse(readFileSync(join(root, "distribution.json"), "utf8")),
    ).toMatchObject({ available: false });
    expect(readFileSync(join(root, "install.sh"), "utf8")).toContain("exit 1");
    expect(existsSync(join(root, "404.html"))).toBe(true);
    expect(readFileSync(join(root, "index.html"), "utf8")).toContain(
      'http-equiv="Content-Security-Policy"',
    );
    expect(readFileSync(join(root, "index.html"), "utf8")).not.toContain(
      "stripe.com",
    );
  });
  it("generates a static installer pointed at GitHub Releases from validated manifests", () => {
    const root = directory(),
      releases = directory();
    writeFileSync(join(root, "index.html"), "entry");
    writeFileSync(
      join(releases, "darwin-arm64.txt"),
      `0.1.0\nforge-0.1.0-darwin-arm64.tar.gz\n${"a".repeat(64)}\n`,
    );
    writeStaticSite({
      directory: root,
      releaseDirectory: releases,
      source: "https://github.com/example/forge/releases/latest/download",
    });
    expect(
      JSON.parse(readFileSync(join(root, "distribution.json"), "utf8")),
    ).toMatchObject({ available: true, platforms: ["darwin-arm64"] });
    expect(readFileSync(join(root, "install.sh"), "utf8")).toContain(
      "source_url='https://github.com/example/forge/releases/latest/download'",
    );
    writeFileSync(
      join(releases, "darwin-arm64.txt"),
      `0.1.0\n../../escape\n${"a".repeat(64)}\n`,
    );
    expect(() =>
      writeStaticSite({
        directory: root,
        releaseDirectory: releases,
        source: "https://example.com",
      }),
    ).toThrow();
  });
  it("handles project and custom-domain bases while rejecting unsafe paths", () => {
    for (const base of ["/", "/forge/", "/tools/forge/"])
      expect(siteBase(base)).toBe(base);
    for (const base of ["forge/", "/../", "//", "/forge", "/a?x/"])
      expect(() => siteBase(base)).toThrow();
  });
});
// @forge:test_case
// description: Generate route files and installer metadata with and without released manifests;
//   reject path traversal and malformed base paths and emit no pricing or identity pages.
// id: github_pages_static_output
// name: GitHub Pages Static Output
// verifies:
// - criterion: criterion:github_pages_installation
//   description: The build emits refreshable static public pages without pricing or identity routes.
// - criterion: criterion:customer_install_lifecycle
//   description: Static Pages output supplies the bootstrap without a runtime distribution API.
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: marketing_unit
// covers:
// - subject: code:resolve_static_site_assets
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:generate_static_website
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// locator: file
// @forge:end
