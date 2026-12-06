import { test, expect } from "@playwright/test";
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";

// @forge:test_case
// id: maintenance_dashboard_infrastructure_journey
// name: Maintenance dashboard infrastructure journey
// description: Start the actual packaged local API on a disposable project, change its
//   verification deployment mode through the real browser and read back persisted JSON
//   after reload without intercepting application responses.
// verifies:
// - criterion: criterion:maintenance_environment_mode
//   description: The browser toggle persists through the actual loopback API and reload.
// - criterion: criterion:maintenance_diagnostic_identity
//   description: The actual dashboard reads runner and incident state with explicit stopped status.
// @forge:end
test("deployment mode persists through the real CLI API", async ({ page }) => {
  const root = mkdtempSync(join(tmpdir(), "forge-maintenance-browser-"));
  const python = resolve("../../packages/cli/.venv/bin/python");
  execFileSync(
    python,
    ["-m", "forge_cli", "--project", root, "init", "--offline"],
    { stdio: "pipe" },
  );
  writeFileSync(
    join(root, ".forge/operations.yaml"),
    JSON.stringify({
      schema_version: "1.0.0",
      operations: {
        "observe/prod": { environment: "production" },
        "deploy/dev": { environment: "dev" },
        "test/dev": { environment: "dev" },
      },
    }),
  );
  writeFileSync(
    join(root, ".forge/maintenance.yaml"),
    JSON.stringify({
      version: 1,
      enabled: false,
      targets: {
        app: {
          observe: "observe/prod",
          environment: "production",
          component: "container:app",
          verification: "dev",
        },
      },
      verification: {
        dev: {
          environment: "dev",
          mode: "isolated",
          checks: ["native"],
          differences: [],
          operations: {
            deploy: "deploy/dev",
            regression: "test/dev",
            verify: "test/dev",
          },
          journeys: [
            {
              id: "save",
              flow: "flow:create_forge_ticket",
              steps: ["request", "persist"],
              services: ["app"],
              readbacks: ["record"],
            },
          ],
        },
      },
    }),
  );
  const child = spawn(python, ["-m", "forge_cli.dashboard", root, "0"], {
    stdio: ["pipe", "pipe", "pipe"],
  });
  child.stderr.resume();
  try {
    const port = await new Promise<number>((resolvePort, reject) => {
      const lines = createInterface({ input: child.stdout });
      const timeout = setTimeout(
        () => reject(new Error("Local API did not start")),
        10000,
      );
      lines.once("line", (line) => {
        clearTimeout(timeout);
        lines.close();
        try {
          resolvePort(JSON.parse(line).port);
        } catch (error) {
          reject(error);
        }
      });
      child.once("error", reject);
    });
    await page.goto(`http://127.0.0.1:${port}/?page=Deployments`);
    await page.getByRole("button", { name: "Work", exact: true }).click();
    await page.getByRole("button", { name: "Maintenance settings", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Work", level: 1 })).toBeVisible();
    await expect(page.getByRole("tab", { name: "Maintenance", exact: true })).toHaveCount(0);
    const panel = page.getByRole("region", { name: "Work", exact: true });
    await expect(panel).toContainText("Runner: stopped");
    const toggle = panel.getByRole("combobox", { name: "dev deployment" });
    await expect(toggle).toContainText("Isolated candidate");
    await toggle.click();
    await page
      .getByRole("option", { name: "Shared environment", exact: true })
      .click();
    await expect(toggle).toContainText("Shared environment");
    expect(
      JSON.parse(readFileSync(join(root, ".forge/maintenance.yaml"), "utf8"))
        .verification.dev.mode,
    ).toBe("shared");
    await page.reload();
    await page.getByRole("button", { name: "Maintenance settings", exact: true }).click();
    await expect(
      page.getByRole("combobox", { name: "dev deployment" }),
    ).toContainText("Shared environment");
    await expect(panel).toContainText("maintainer review");
  } finally {
    child.stdin.end();
    child.kill();
    await new Promise<void>((resolveExit) => {
      if (child.exitCode !== null) resolveExit();
      else child.once("exit", () => resolveExit());
    });
    rmSync(root, { recursive: true, force: true });
  }
});
