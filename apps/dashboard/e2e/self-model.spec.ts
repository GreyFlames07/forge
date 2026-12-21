import { expect, test } from "@playwright/test";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";

test("local preview exports the Forge self-model instead of the bundled example", async ({ request, page }) => {
  const response = await request.get("/forge-model.json");
  expect(response.ok()).toBe(true);
  const snapshot = await response.json();
  expect(snapshot.model.system.id).toBe("forge_model");
  expect(snapshot.model.container.map((record: { id: string }) => record.id)).toEqual(
    ["commercial_browser", "dashboard_browser", "repository_tools", "workbench_cli"],
  );
  expect(snapshot.findings.filter((finding: { severity: string }) => finding.severity === "error")).toEqual([]);
  expect(snapshot.sources["packages/model/src/forge_model/engine.py"]).toContain("def crawl(");
  await page.goto("/?page=Architecture");
  await expect(page.getByText("Forge", { exact: true }).first()).toBeVisible();
});
// @forge:test_case
// component: component:cli_dashboard
// description: Request the real local exporter without routing fixtures, assert Forge
//   identity, required runtime containers and no validation errors, then render the
//   self-model in Chromium.
// id: local_self_model_preview
// name: Local self-model preview
// symbol: local preview exports the Forge self-model instead of the bundled example
// verifies:
// - criterion: criterion:flow_inspect_system_context_03_behavior
//   description: Chromium requests the real local exporter, checks Forge identity
//     and source content, and renders the system.
// environment:
//   mode: live
//   profile: local_browser
// execution:
//   target: viewer_system
// covers:
// - subject: code:dashboard_workbench_main
//   types:
//   - system.happy
//   description: The suite exercises this implementation with expected outcomes and
//     the indicated rejected, absent or failure conditions.
// - subject: flow:inspect_system_context
//   types:
//   - system.happy
//   description: The suite exercises this implementation with expected outcomes and
//     the indicated rejected, absent or failure conditions.
// - subject: criterion:flow_inspect_system_context_03_behavior
//   types:
//   - system.happy
//   description: The suite exercises this implementation with expected outcomes and
//     the indicated rejected, absent or failure conditions.
// @forge:end
// @forge:test_case
// description: A failed HTTP refresh retains the rendered model and a later successful
//   refresh clears the error.
// id: flow_inspect_system_context_04
// name: Real model inspection retains context through a failed refresh and recovers
// symbol: real model inspection retains context through a failed refresh and recovers
// verifies:
// - criterion: criterion:flow_inspect_system_context_04_behavior
//   description: A failed HTTP refresh retains the rendered model and a later successful
//     refresh clears the error.
// environment:
//   mode: live
//   profile: local_browser
// execution:
//   target: viewer_system
// covers:
// - subject: flow:inspect_system_context
//   types:
//   - resilience.recovery
//   - system.negative
//   - system.persisted_outcome
//   description: The suite exercises this implementation with expected outcomes and
//     the indicated rejected, absent or failure conditions.
// - subject: criterion:flow_inspect_system_context_04_behavior
//   types:
//   - system.negative
//   - resilience.recovery
//   description: The suite exercises this implementation with expected outcomes and
//     the indicated rejected, absent or failure conditions.
// @forge:end
test("real model inspection retains context through a failed refresh and recovers", async ({ page }) => {
  test.setTimeout(60_000);
  const root = mkdtempSync(join(tmpdir(), "forge-browser-live-"));
  const python = resolve(import.meta.dirname, "../../../packages/cli/.venv/bin/python");
  const initialized = spawnSync(python, ["-m", "forge_cli", "--project", root, "init", "--agent", "codex"], { encoding: "utf8" });
  expect(initialized.status, initialized.stdout + initialized.stderr).toBe(0);
  const system = join(root, ".forge/system.yaml");
  writeFileSync(system, readFileSync(system, "utf8").replace(/name: .*/, "name: Live Forge architecture"));
  const original = readFileSync(system, "utf8");
  let worker: ChildProcess | undefined;
  const start = async (port: number): Promise<number> => {
    worker = spawn(python, ["-m", "forge_cli.dashboard", root, String(port), "--parent-stdin"], { stdio: ["pipe", "pipe", "pipe"] });
    const lines = createInterface({ input: worker.stdout! });
    const timer = setTimeout(() => worker?.kill(), 15_000);
    try {
      const [line] = await Promise.race([once(lines, "line"), once(worker, "exit").then(() => { throw new Error("Viewer exited before readiness"); })]);
      return JSON.parse(String(line)).port;
    } finally { clearTimeout(timer); lines.close(); }
  };
  try {
    const port = await start(0);
    await page.goto(`http://127.0.0.1:${port}/?page=Architecture`);
    await expect(page.getByText("Live Forge architecture", { exact: true }).first()).toBeVisible();
    const stopped = once(worker!, "exit"); worker!.kill(); await stopped;
    await page.getByRole("button", { name: "Refresh model", exact: true }).click();
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(page.getByText("Live Forge architecture", { exact: true }).first()).toBeVisible();
    await start(port);
    await page.getByRole("button", { name: "Refresh model", exact: true }).click();
    await expect(page.getByRole("alert")).toHaveCount(0);
    await page.reload();
    await expect(page.getByText("Live Forge architecture", { exact: true }).first()).toBeVisible();
    expect(readFileSync(system, "utf8")).toBe(original);
  } finally {
    if (worker && worker.exitCode === null && worker.signalCode === null) { const stopped = once(worker, "exit"); worker.kill(); await stopped; }
    rmSync(root, { recursive: true, force: true });
  }
});
