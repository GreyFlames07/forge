import { expect, test } from "@playwright/test";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";

// @forge:test_case
// id: connected_inspection_boundaries
// name: Connected inspection combinations and boundary failures
// description: Boot the real local viewer, assert four viewport/theme combinations, correct
//   authored data, accepted reads, forbidden writes/hosts, repeated outage failures and recovery
//   through actual browser requests.
// symbol: real inspection covers viewport/theme pairs and preserves data through denied requests
//   and retries
// verifies: []
// environment:
//   mode: live
//   profile: local_browser
// execution:
//   target: flow_browser
// covers:
// - subject: flow:inspect_system_context
//   types:
//   - system.happy
//   - system.negative
//   - system.persisted_outcome
//   - system.critical_path
//   - system.pairwise
//   - data.correctness
//   - security.allowed
//   - security.denied
//   - resilience.retry
//   - resilience.recovery
//   description: Chromium reads the real model across all viewport/theme pairs, checks its source
//     identity, rejects write/host boundaries and retries a stopped service before real recovery
//     and reload.
// - subject: flow:inspect_system_context/step:request
//   types:
//   - system.happy
//   - system.negative
//   description: Actual model HTTP requests succeed and repeated requests fail while the real
//     server is stopped.
// - subject: flow:inspect_system_context/step:inspect
//   types:
//   - system.happy
//   - system.negative
//   description: The real browser renders the authored system and retains it with an explicit
//     error during service failure, then clears the error on recovery.
// - subject: flow:inspect_system_context/step:export
//   types:
//   - system.happy
//   - system.negative
//   description: Read the actual exported authored model, reject malformed authored input with
//     error findings, then repair before exercising outage recovery.
// @forge:end
test("real inspection covers viewport/theme pairs and preserves data through denied requests and retries", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const python = resolve(
    import.meta.dirname,
    "../../../packages/cli/.venv/bin/python",
  );
  const root = mkdtempSync(join(tmpdir(), "forge-inspection-"));
  const initialized = spawnSync(
    python,
    ["-m", "forge_cli", "--project", root, "init", "--agent", "codex"],
    { encoding: "utf8" },
  );
  expect(initialized.status, initialized.stdout + initialized.stderr).toBe(0);
  const system = join(root, ".forge/system.yaml");
  writeFileSync(
    system,
    readFileSync(system, "utf8").replace(
      /name: .*/,
      "name: Connected inspection fixture",
    ),
  );
  const original = readFileSync(system, "utf8");
  let worker: ChildProcess | undefined;
  const start = async (port: number) => {
    worker = spawn(
      python,
      ["-m", "forge_cli.dashboard", root, String(port), "--parent-stdin"],
      { stdio: ["pipe", "pipe", "pipe"] },
    );
    const lines = createInterface({ input: worker.stdout! });
    const timer = setTimeout(() => worker?.kill(), 15_000);
    try {
      const [line] = await Promise.race([
        once(lines, "line"),
        once(worker, "exit").then(() => {
          throw Error("Viewer failed readiness");
        }),
      ]);
      return JSON.parse(String(line)).port as number;
    } finally {
      clearTimeout(timer);
      lines.close();
    }
  };
  try {
    const port = await start(0);
    const origin = `http://127.0.0.1:${port}`;
    await page.goto(origin + "/?page=Architecture");
    for (const width of [390, 1440])
      for (const theme of ["light", "dark"]) {
        await page.setViewportSize({ width, height: 950 });
        await page.evaluate(
          (value) => localStorage.setItem("forge-dashboard-theme", value),
          theme,
        );
        const response = await page.reload();
        expect(response?.status()).toBe(200);
        await expect(
          page
            .getByText("Connected inspection fixture", { exact: true })
            .first(),
        ).toBeVisible();
        expect(
          await page
            .locator("html")
            .evaluate(
              (element, value) =>
                element.classList.contains("dark") === (value === "dark"),
              theme,
            ),
        ).toBe(true);
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
        const model = await (
          await page.request.get(origin + "/forge-model.json")
        ).json();
        expect(model.model.system.name).toBe("Connected inspection fixture");
        expect(
          model.findings.filter(
            (finding: { severity: string }) => finding.severity === "error",
          ),
        ).toEqual([]);
      }
    expect(
      (
        await page.request.get(origin + "/forge-model.json", {
          headers: { Host: "foreign.invalid" },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await page.request.post(origin + "/api/forge/work", { data: "{}" })
      ).status(),
    ).toBe(405);
    expect((await page.request.get(origin + "/api/forge/work")).status()).toBe(
      404,
    );
    // Direct export failures are observable diagnostics, never a fabricated successful model.
    writeFileSync(system, "system: [malformed");
    const invalid = await (
      await page.request.get(origin + "/forge-model.json")
    ).json();
    expect(
      invalid.findings.some(
        (finding: { severity: string }) => finding.severity === "error",
      ),
    ).toBe(true);
    writeFileSync(system, original);
    const stop = once(worker!, "exit");
    worker!.kill();
    await stop;
    for (let retry = 0; retry < 2; retry++) {
      await page
        .getByRole("button", { name: "Refresh model", exact: true })
        .click();
      await expect(page.getByRole("alert")).toBeVisible();
      await expect(
        page.getByText("Connected inspection fixture", { exact: true }).first(),
      ).toBeVisible();
    }
    await start(port);
    await page
      .getByRole("button", { name: "Refresh model", exact: true })
      .click();
    await expect(page.getByRole("alert")).toHaveCount(0);
    await page.reload();
    await expect(
      page.getByText("Connected inspection fixture", { exact: true }).first(),
    ).toBeVisible();
    expect(readFileSync(system, "utf8")).toBe(original);
  } finally {
    if (worker && worker.exitCode === null && worker.signalCode === null) {
      const stop = once(worker, "exit");
      worker.kill();
      await stop;
    }
    rmSync(root, { recursive: true, force: true });
  }
});
