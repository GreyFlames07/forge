import { expect, test } from "@playwright/test";
const snapshot = {
  schema_version: "1.1.0",
  model: {
    system: { id: "sample", name: "Hidden project title", purpose: "Workspace", boundary: "System" },
    container: [{ id: "web", name: "Website", system: "system:sample" }, { id: "api", name: "API", system: "system:sample" }],
    component: [{ id: "editor", name: "Editor", container: "container:web" }, { id: "handler", name: "Request handler", container: "container:api" }],
    flow: [{ id: "publish", name: "Publish", level: "container", scope: "system:sample", steps: [{ id: "send", name: "Send", performs: "container:web", next: [{ step: "receive" }] }, { id: "receive", name: "Receive", performs: "container:api" }] }],
  },
  findings: [], links: [], locations: {}, source: { revision: "1234567890abcdef" },
  freshness: {}, sources: {}, source_errors: {},
};
// These are snapshot-fixture UI cases. Keep the live repository observer from
// completing a background refresh between selecting failure and clicking Refresh.
test.beforeEach(async ({ page }) => {
  await page.route("**/api/forge/monitoring", route => route.fulfill({
    json: { running: false, completed_at: 0, error: "" },
  }));
});
test("overview shows condensed model, deployment and testing panels", async ({ page }, info) => {
  await page.route("**/forge-model.json", route => route.fulfill({ json: snapshot }));
  await page.goto("/?page=Overview");
  const model = page.getByRole("region", { name: "Model overview", exact: true });
  await expect(model.locator('.react-flow__node-context')).toHaveCount(2);
  await expect(model.locator('.react-flow__edge')).toHaveCount(0);
  await expect(model.getByText("Workspace", {exact:true})).toBeVisible();
  await expect(page.getByRole("region", {name:"Deployments overview"})).toBeVisible();
  await expect(page.getByRole("region", {name:"Testing overview"})).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("overview.png"), fullPage: true });
  await page.getByRole("button", { name: "Open Model" }).click();
  await expect(page).toHaveURL(/page=Containers/);
});
test("overview keeps the model on refresh failure and recovers", async ({ page }) => {
  let fail = false;
  await page.route("**/forge-model.json", route => fail ? route.fulfill({ status: 503 }) : route.fulfill({ json: snapshot }));
  await page.goto("/?page=Overview");
  await expect(page.getByRole("region",{name:"Model overview"}).getByText("Website",{exact:true})).toBeVisible();
  fail = true;
  await page.getByRole("button", { name: "Refresh model" }).click();
  await expect(page.getByRole("alert")).toContainText("Showing the last loaded snapshot.");
  await expect(page.getByRole("region",{name:"Model overview"}).getByText("Website",{exact:true})).toBeVisible();
  fail = false;
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
});
test("overview handles unavailable and empty models", async ({ page }) => {
  await page.route("**/forge-model.json", route => route.fulfill({ status: 503 }));
  await page.goto("/?page=Overview");
  await expect(page.getByRole("status")).toHaveText("No model loaded.");
  await page.route("**/forge-model.json", route => route.fulfill({ json: { ...snapshot, model: {} } }));
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(page.getByText("No containers documented.")).toBeVisible();
});

// @forge:test_case
// id: dashboard_overview_browser
// name: Overview browser verification
// description: With explicit snapshot/monitor fixtures, verify condensed overview panels,
//   navigation, manual refresh failure/recovery and empty models.
// component: component:dashboard_overview
// verifies: []
// @forge:end
