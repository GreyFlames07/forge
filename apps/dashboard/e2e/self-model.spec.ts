import { expect, test } from "@playwright/test";

test("local preview exports the Forge self-model instead of the bundled example", async ({ request, page }) => {
  const response = await request.get("/forge-model.json");
  expect(response.ok()).toBe(true);
  const snapshot = await response.json();
  expect(snapshot.model.system.id).toBe("forge_model");
  expect(snapshot.model.container.map((record: { id: string }) => record.id)).toEqual(
    ["commercial_api", "commercial_browser", "dashboard_backend", "dashboard_browser", "workbench_cli"],
  );
  expect(snapshot.findings.filter((finding: { severity: string }) => finding.severity === "error")).toEqual([]);
  expect(snapshot.sources["packages/model/src/forge_model/engine.py"]).toContain("def crawl(");
  await page.goto("/?page=Architecture");
  await expect(page.getByText("Forge Workbench", { exact: true }).first()).toBeVisible();
});

// @forge:test_case
// id: local_self_model_preview
// name: Local self-model preview
// description: Request the real local exporter without routing fixtures, assert Forge identity,
//   required runtime containers and no validation errors, then render the self-model in Chromium.
// component: component:cli_dashboard
// verifies:
// - criterion: criterion:flow_inspect_system_context_03_behavior
//   description: Chromium requests the real local exporter, checks Forge identity and source
//     content, and renders the system.
// symbol: local preview exports the Forge self-model instead of the bundled example
// @forge:end

// @forge:test_case
// id: flow_inspect_system_context_04
// name: Real model inspection retains context through a failed refresh and recovers
// description: A failed HTTP refresh retains the rendered model and a later successful refresh
//   clears the error.
// verifies:
// - criterion: criterion:flow_inspect_system_context_04_behavior
//   description: A failed HTTP refresh retains the rendered model and a later successful refresh
//     clears the error.
// symbol: real model inspection retains context through a failed refresh and recovers
// @forge:end
test("real model inspection retains context through a failed refresh and recovers", async ({ page }) => {
  await page.goto("/?page=Architecture");
  await expect(page.getByText("Forge Workbench", { exact: true }).first()).toBeVisible();
  await page.route("**/forge-model.json", route => route.fulfill({ status: 503, body: "unavailable" }));
  await page.getByRole("button", { name: "Refresh model", exact: true }).click();
  await expect(page.getByText("Forge Workbench", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.unroute("**/forge-model.json");
  await page.getByRole("button", { name: "Refresh model", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.getByText("Forge Workbench", { exact: true }).first()).toBeVisible();
});
