import { test, expect } from "@playwright/test";
import {
  execFileSync,
  spawn,
  spawnSync,
  type ChildProcess,
} from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createServer } from "node:net";

async function stop(child: ChildProcess) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exited = new Promise<void>((done) => child.once("exit", () => done()));
  child.kill("SIGTERM");
  await exited;
}

// @forge:test_case
// id: maintenance_public_command_journey
// name: Maintenance public command journey
// description: Through public Forge commands, observe an owned HTTP service, activate its
//   failure, dispatch a coding CLI that authors the test script, reproduce and repair via
//   real deployments and Forge JSON storage, inspect browser evidence and restart without duplicate work.
// verifies:
// - criterion: criterion:maintenance_connected_journey
//   description: One connected execution proves public command, script, service and browser handoffs.
// - criterion: criterion:maintenance_runner_lifecycle
//   description: Closing the dashboard does not stop observations and restart does not redispatch.
// - criterion: criterion:maintenance_incident_single_dispatch
//   description: The same unhealthy episode retains one candidate and one agent dispatch.
// - criterion: criterion:maintenance_agent_cli_execution
//   description: A native executable authors a regression and Forge test script; default mode is controlled.
// @forge:end
test("public Forge commands resolve an incident with an authored test script", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(360_000);
  const root = mkdtempSync(join(tmpdir(), "forge-maintenance-loop-"));
  const python = resolve("../../packages/cli/.venv/bin/python");
  const setup = JSON.parse(
    execFileSync(
      python,
      [
        resolve("../../packages/cli/tests/fixtures/maintenance/project.py"),
        root,
      ],
      { encoding: "utf8" },
    ),
  );
  const env = {
    ...process.env,
    PATH: process.env.FORGE_REAL_AGENT
      ? process.env.PATH
      : `${setup.bin}:${process.env.PATH}`,
  };
  // A nested command must receive its own Forge request, never the outer test's identity.
  for (const key of [
    "FORGE_INPUT",
    "FORGE_OUTPUT_DIR",
    "FORGE_RESULT",
    "FORGE_RUN_ID",
    "FORGE_ENVIRONMENT",
  ])
    delete env[key];
  const cli = (project: string, ...args: string[]) =>
    JSON.parse(
      execFileSync(setup.forge, ["--project", project, ...args, "--json"], {
        encoding: "utf8",
        env,
        timeout: 30_000,
      }),
    );
  const server = createServer();
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const port = (server.address() as { port: number }).port;
  await new Promise<void>((done, reject) =>
    server.close((error) => (error ? reject(error) : done())),
  );
  let dashboard: { url: string; pid: number } | undefined;
  let runner: ChildProcess | undefined;
  let logs = "";
  let latest: any;
  let completed = false;
  const startRunner = () => {
    const child = spawn(
      setup.forge,
      ["--project", root, "maintenance", "run"],
      { env },
    );
    child.stdout?.on("data", (data) => {
      logs += data;
    });
    child.stderr?.on("data", (data) => {
      logs += data;
    });
    return child;
  };
  try {
    dashboard = cli(root, "launch", "--no-browser", "--port", String(port));
    runner = startRunner();
    await expect
      .poll(
        () =>
          cli(root, "runs", "list").filter(
            (row: any) =>
              row.operation === "observe" && row.state === "succeeded",
          ).length,
        { timeout: 20_000 },
      )
      .toBeGreaterThan(0);
    await page.goto(`${dashboard!.url}/?page=Deployments`);
    await page.getByRole("button", { name: "Work", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Work", level: 1 })).toBeVisible();
    const panel = page.getByRole("region", { name: "Work", exact: true });
    await page.getByRole("button", { name: "Maintenance settings", exact: true }).click();
    await expect(page.getByRole("region", { name: "Maintenance settings", exact: true })).toContainText("Runner: running");
    await page.getByRole("button", { name: "Maintenance settings", exact: true }).click();
    await expect(panel).toContainText("No work yet");
    expect(
      (await request.post(`http://127.0.0.1:${setup.port}/fault`)).ok(),
    ).toBe(true);
    await expect
      .poll(
        () => {
          latest = cli(root, "maintenance", "status");
          return latest.incidents[0]?.state;
        },
        { timeout: 300_000, intervals: [1_000] },
      )
      .toBe("awaiting_review");
    expect(latest.incidents).toHaveLength(1);
    const incident = latest.incidents[0];
    expect(incident.attempts).toBe(1);
    expect(incident.review.production_recovery).toBe("unverified");
    expect(incident.review.recovery).toBe("verified_nonproduction");
    expect(incident.review.context.origin).toBe("incident");
    expect(incident.review.context.blockers.length).toBeGreaterThan(0);
    expect(incident.review.context.blockers.every(
      (blocker: { code: string }) => blocker.code === "architecture_review_required",
    )).toBe(true);
    const candidate = join(
      root,
      ".forge/local/maintenance/candidates",
      incident.id,
      "candidate",
    );
    expect(
      readFileSync(join(candidate, ".forge/scripts/test/incident.sh"), "utf8"),
    ).toContain("--authored-journey");
    expect(
      readFileSync(join(candidate, "tests/incident_test.py"), "utf8"),
    ).toContain("ready");
    await testInfo.attach("authored-test-script.sh", {
      body: readFileSync(join(candidate, ".forge/scripts/test/incident.sh")),
      contentType: "text/plain",
    });
    await testInfo.attach("authored-journey.py", {
      body: readFileSync(join(candidate, "tests/incident_test.py")),
      contentType: "text/plain",
    });
    expect(cli(candidate, "test", "--list").scripts).toHaveProperty("incident");
    const planned = cli(candidate, "test", "--dev", "--dry-run");
    expect(planned.script).toBe(".forge/scripts/test/dev.sh");
    expect(planned.environment).toBe("dev");
    const testRuns = cli(candidate, "runs", "list").filter(
      (row: any) =>
        row.operation === "test" && row.maintenance?.incident === incident.id,
    );
    expect(testRuns.filter((row: any) => row.state === "failed")).toHaveLength(
      1,
    );
    expect(
      testRuns.filter((row: any) => row.state === "succeeded"),
    ).toHaveLength(3);
    for (const run of testRuns) {
      const inspectedResult = spawnSync(
        setup.forge,
        ["--project", candidate, "runs", "inspect", run.id, "--json"],
        { env, encoding: "utf8" },
      );
      expect(inspectedResult.status).toBe(run.state === "failed" ? 1 : 0);
      const inspected = JSON.parse(inspectedResult.stdout);
      expect(inspected.result.tests).toHaveLength(1);
      expect(inspected.result.artifact_sha256).toHaveProperty(["journey.json"]);
    }
    await page.reload();
    await panel.getByRole("tab", { name: "Evidence", exact: true }).click();
    await expect(panel).toContainText(incident.review.candidate);
    await expect(panel).toContainText(
      "awaiting_maintainer_and_architecture_review",
    );
    // Retained review must remain usable after the original candidate is removed.
    rmSync(candidate, { recursive: true, force: true });
    await panel
      .getByRole("button", { name: "Review proposal", exact: true })
      .click();
    const review = page.getByRole("dialog", { name: "Proposal review" });
    await expect(review.getByRole("tab", { name: "Tests & evidence" })).toHaveAttribute("aria-selected", "true");
    await review.getByRole("tab", { name: /^Changes/ }).click();
    await expect(review.getByLabel("Candidate code diff")).toContainText(
      "-DEFAULT_STATUS = 'draft'",
    );
    await expect(review.getByLabel("Candidate code diff")).toContainText(
      "+DEFAULT_STATUS = 'ready'",
    );
    await review
      .getByRole("button", { name: "tests/incident_test.py", exact: true })
      .click();
    await expect(
      review.getByRole("region", { name: "Candidate file" }),
    ).toContainText("ready");
    await review.getByRole("tab", { name: "Architecture" }).click();
    const context = review.getByRole("region", { name: "Agent context obligations" });
    await expect(context).toContainText("Acceptance remains blocked");
    await context.getByText("Review context blockers", { exact: true }).click();
    await expect(context).toContainText("criterion:ready_ticket_persistence");
    await review.getByRole("tab", { name: "Tests & evidence" }).click();
    await review
      .getByRole("region", { name: "baseline-regression", exact: true })
      .getByRole("button", { name: "View junit.xml", exact: true })
      .click();
    await expect(
      review.getByRole("region", { name: "Evidence preview" }),
    ).toContainText("failure");
    await review
      .getByRole("region", { name: "baseline-regression", exact: true })
      .getByRole("button", { name: "View journey.json", exact: true })
      .click();
    await expect(
      review.getByRole("region", { name: "Evidence preview" }),
    ).toContainText("draft");
    await page.keyboard.press("Escape");
    await expect(review).not.toBeVisible();
    await expect(
      panel.getByRole("button", { name: "Review proposal", exact: true }),
    ).toBeFocused();
    await panel
      .locator("summary")
      .filter({ hasText: "baseline-regression" })
      .click();
    const evidence = panel
      .locator("a")
      .filter({ hasText: "journey.json" })
      .first();
    // Chromium resolves *.localhost itself; Node HTTP clients use OS DNS.
    // Preserve the authorized Host while reaching the same loopback server.
    const artifact = new URL((await evidence.getAttribute("href"))!, dashboard!.url);
    const authority = artifact.host;
    artifact.hostname = "127.0.0.1";
    const trace = await request.get(artifact.href, {headers: {Host: authority}});
    expect(trace.ok()).toBe(true);
    expect(JSON.stringify(await trace.json())).toContain("draft");
    // Stop the actual dashboard, not just its page, and prove observations continue.
    process.kill(dashboard!.pid, "SIGTERM");
    dashboard = undefined;
    await page.close();
    const before = cli(root, "runs", "list", "--limit", "100").length;
    await expect
      .poll(() => cli(root, "runs", "list", "--limit", "100").length, {
        timeout: 20_000,
        intervals: [1_000],
      })
      .toBeGreaterThan(before);
    await stop(runner);
    expect(cli(root, "maintenance", "status").runner.state).toBe("stopped");
    runner = startRunner();
    const count = cli(root, "runs", "list", "--limit", "100").length;
    await expect
      .poll(() => cli(root, "runs", "list", "--limit", "100").length, {
        timeout: 20_000,
        intervals: [1_000],
      })
      .toBeGreaterThan(count);
    latest = cli(root, "maintenance", "status");
    expect(latest.incidents).toHaveLength(1);
    expect(latest.incidents[0].id).toBe(incident.id);
    expect(latest.incidents[0].attempts).toBe(1);
    expect(latest.incidents[0].review.candidate).toBe(
      incident.review.candidate,
    );
    expect(
      execFileSync("git", ["-C", root, "status", "--porcelain"], {
        encoding: "utf8",
      }),
    ).toBe("");
    expect(readFileSync(join(root, "app/ticket_defaults.py"), "utf8")).toContain(
      "draft",
    );
    completed = true;
  } finally {
    if (runner) await stop(runner);
    if (dashboard) process.kill(dashboard.pid, "SIGTERM");
    process.kill(setup.pid, "SIGTERM");
    await testInfo.attach("maintenance-status.json", {
      body: JSON.stringify(latest ?? {}, null, 2),
      contentType: "application/json",
    });
    await testInfo.attach("runner.log", {
      body: logs,
      contentType: "text/plain",
    });
    if (completed) rmSync(root, { recursive: true, force: true });
    else
      await testInfo.attach("retained-project.txt", {
        body: root,
        contentType: "text/plain",
      });
  }
});
