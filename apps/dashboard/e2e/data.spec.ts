import { expect, test, type Page } from "@playwright/test";
import type { Snapshot } from "../src/data";

test.beforeEach(async ({ page }, testInfo) => {
  await page.addInitScript((theme) => localStorage.setItem("forge-dashboard-theme", theme), testInfo.project.name.includes("dark") ? "dark" : "light");
});

function model(count = 2): Snapshot {
  return {
    schema_version: "1.1.0",
    model: {
      entity: Array.from({ length: count }, (_, i) => ({ id: `note_${i}`, name: `Note ${i}`, canonical_structure: `data_structure:note_${i}` })),
      data_structure: [
        ...Array.from({ length: count }, (_, i) => ({ id: `note_${i}`, name: `Note ${i} record`, definition: { fields: [
          { name: "title", type: "string", required: true },
          ...(i === 0 ? [
            { name: "parent", type: { ref: "data_structure:note_0" }, required: false },
            { name: "children", type: { array: { ref: "data_structure:note_0" } }, required: true },
          ] : []),
        ] } })),
        { id: "detached", name: "Detached structure", definition: { fields: [{ name: "value", type: "string", required: true }] } },
      ],
    },
    links: [{ from: "data_structure:note_0", to: "data_structure:note_0", relation: "uses_type" }],
    findings: [], locations: {}, sources: {}, source_errors: {}, freshness: {}, source: {},
  };
}

async function open(page: Page, snapshot: Snapshot, query = "") {
  await page.route("**/forge-model.json", (route) => route.fulfill({ json: snapshot }));
  await page.goto(`/?page=Data&dataScope=all${query}`);
  await expect(page.getByRole("button", { name: "Inspect Note 0", exact: true })).toBeVisible();
}

// Inspect actual rendered SVG/DOM geometry, not the mocked React Flow unit adapter.
async function expectDiagramFits(page: Page) {
  await expect.poll(() => page.locator('[aria-label="Entity diagram"]').evaluate((canvas) => {
    const frame = canvas.getBoundingClientRect();
    const elements = [...canvas.querySelectorAll(".react-flow__node, .react-flow__edge-path, .react-flow__edge-textbg")];
    return elements.length > 0 && elements.every((element) => {
      const rect = element.getBoundingClientRect();
      return rect.left >= frame.left - 1 && rect.right <= frame.right + 1 && rect.top >= frame.top - 1 && rect.bottom <= frame.bottom + 1;
    });
  })).toBe(true);
}

test("recursive associations have separate paths, readable labels and visible bounds", async ({ page }) => {
  await open(page, model());
  await expect(page.locator(".react-flow__edge-path")).toHaveCount(2);
  await expect(page.locator(".react-flow__edge-text")).toHaveText(["parent", "0..1", "children", "0..*"]);
  await expectDiagramFits(page);
  const geometry = await page.locator(".react-flow__edges").evaluate((edges) => {
    const paths = [...edges.querySelectorAll(".react-flow__edge-path")].map((path) => path.getAttribute("d"));
    const labels = [...edges.querySelectorAll(".react-flow__edge-textbg")].map((label) => label.getBoundingClientRect());
    const overlap = labels.some((a, i) => labels.slice(i + 1).some((b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top));
    return { uniquePaths: new Set(paths).size, overlap };
  });
  expect(geometry).toEqual({ uniquePaths: 2, overlap: false });
});

test("view switching preserves standalone selection and keyboard access", async ({ page }) => {
  await open(page, model());
  const standalone = page.getByRole("button", { name: "Inspect Detached structure", exact: true });
  await standalone.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Detached structure", exact: true })).toBeVisible();
  const table = page.getByRole("tab", { name: "Table", exact: true });
  await table.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("table", { name: "All records" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Detached structure", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("tab", { name: "Diagram", exact: true }).click();
  await expect(standalone).toHaveAttribute("aria-pressed", "true");
  const structure = page.getByRole("button", { name: "Structure", exact: true });
  await expect(structure).toHaveAttribute("aria-expanded", "false");
  await structure.focus();
  await page.keyboard.press("Enter");
  await expect(structure).toHaveAttribute("aria-expanded", "true");
});

test("large models open at readable zoom; explicit fit shows every record", async ({ page }) => {
  await open(page, model(40));
  await expect(page.locator(".react-flow__node")).toHaveCount(41);
  const viewport = page.locator(".react-flow__viewport");
  const zoom = () => viewport.evaluate((element) => new DOMMatrix(getComputedStyle(element).transform).a);
  await expect.poll(zoom).toBeGreaterThanOrEqual(.55);
  await page.setViewportSize({ width: 1100, height: 760 });
  await expect.poll(zoom).toBeGreaterThanOrEqual(.55);
  // Let the debounced resize framing finish before exercising manual controls.
  await page.waitForTimeout(600);
  const before = await viewport.getAttribute("style");
  await page.getByRole("button", { name: "Zoom in", exact: true }).click();
  await expect.poll(() => viewport.getAttribute("style")).not.toBe(before);
  await page.getByRole("button", { name: "Fit diagram", exact: true }).click();
  await expectDiagramFits(page);
});

test("failed refresh keeps the last diagram and recovers on retry", async ({ page }) => {
  let fail = false;
  await page.route("**/forge-model.json", (route) => fail ? route.fulfill({ status: 503, body: "Unavailable" }) : route.fulfill({ json: model() }));
  await page.goto("/?page=Data&dataScope=all");
  await expect(page.getByRole("button", { name: "Inspect Note 0", exact: true })).toBeVisible();
  fail = true;
  await page.getByRole("button", { name: "Refresh model", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Showing the last loaded snapshot");
  await expect(page.locator(".react-flow__node")).toHaveCount(3);
  fail = false;
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expectDiagramFits(page);
});

test("view transitions settle on the latest choice and preserve diagram fitting", async ({ page }) => {
  await open(page, model());
  const panel = page.locator('.data-view-panel');
  await page.getByRole('tab', { name: 'Table', exact: true }).click();
  await expect(page.getByRole('table', { name: 'All records', exact: true })).toBeVisible();
  await expect(panel).toHaveCSS('opacity', '1');
  await expect.poll(() => page.locator('.data-view-toggle').evaluate((toggle) => getComputedStyle(toggle, '::before').transform)).toBe('matrix(1, 0, 0, 1, 77, 0)');
  await page.getByRole('tab', { name: 'Diagram', exact: true }).click();
  await page.getByRole('tab', { name: 'Table', exact: true }).click();
  await page.getByRole('tab', { name: 'Diagram', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Inspect Note 0', exact: true })).toBeVisible();
  await expect(panel).toHaveCSS('opacity', '1');
  await expectDiagramFits(page);
  if (await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    await expect(panel).toHaveCSS('transition-duration', '0s');
    expect(await page.locator('.data-view-toggle').evaluate((toggle) => getComputedStyle(toggle, '::before').transitionDuration)).toBe('0s');
  }
});

// @forge:test_case
// id: suite_apps_dashboard_e2e_data_spec_ts
// name: data.spec verification
// description: 'Drive Chromium against the dashboard with deterministic routed model/provider fixtures
//   and assert browser-visible behavior; external services are not live. Authored cases: recursive
//   associations have separate paths, readable labels and visible bounds; view switching preserves
//   standalone selection and keyboard access; large models and viewport resize fit every record;
//   zoom remains reversible; failed refresh keeps the last diagram and recovers on retry; view transitions
//   settle on the latest choice and preserve diagram fitting.'
// component: component:dashboard_workbench
// verifies: []
// @forge:end

test("renders contract-derived fields in the diagram and structure inspector", async ({page}) => {
  const snapshot = model(1);
  (snapshot.model.data_structure as {definition: unknown}[])[0].definition = {document: "contracts/result.schema.json"};
  snapshot.structure_previews = {"data_structure:note_0": {
    fields: [{name: "run_id", type: "string", required: true}, {name: "reports", type: {array: {object: [{name: "path", type: "string", required: true}]}}, required: false}],
    notices: [],
  }};
  await open(page, snapshot);
  await expect(page.getByRole("button", {name: "Inspect Note 0", exact: true})).toContainText("run_id");
  await page.getByRole("button", {name: "Structure", exact: true}).click();
  const details = page.locator("aside");
  await expect(details).toContainText("run_id");
  await expect(details.getByText("Required", {exact: true})).toBeVisible();
  await expect(details.getByText("Optional", {exact: true})).toBeVisible();
  await expect(details.getByText("List of Object { path: string }", {exact: true})).toBeVisible();
  await expect(details.getByText("Definition available in source.")).toHaveCount(0);
});
