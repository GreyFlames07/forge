import { expect, test } from "@playwright/test";
const snapshot = {
  schema_version: "1.1.0", model: {
    container: [{ id: "api", name: "API" }, { id: "db", name: "Database" }, { id: "archive", name: "Archive" }],
    decision: [
      { id: "durability", from: "container:api", to: "container:db", description: "Persist changes atomically." },
      { id: "replication", from: "container:db", to: "container:archive", description: "Retain an archive." },
      { id: "isolation", from: "container:api", to: "container:db", description: "Scope reads to the project." },
    ],
  }, links: [], findings: [], locations: {}, sources: {}, source_errors: {}, freshness: {}, source: {},
};
test("decisions chart and matrix share selection, endpoint inspection and filtering", async ({ page }) => {
  await page.route('**/forge-model.json', (route) => route.fulfill({ json: snapshot }));
  await page.goto('/?page=Decisions&decisionView=diagram');
  await expect(page.locator('.react-flow__edge-path')).toHaveCount(1);
  await page.getByRole('button', {name:'Show all',exact:true}).click();
  await expect(page.locator('.react-flow__node')).toHaveCount(3);
  await expect(page.locator('.react-flow__edge-path')).toHaveCount(3);
  await page.getByRole('button', { name: 'Inspect isolation', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'isolation', exact: true })).toBeVisible();
  const details = page.getByRole('region', { name: 'Decision details' });
  await expect(details.getByLabel('Influences')).toHaveClass(/lucide-arrow-down/);
  await expect(details).toContainText('design influence, not a runtime call');
  const inactiveLabel = page.getByRole('button', { name: 'Inspect replication', exact: true });
  expect(await inactiveLabel.evaluate((button) => {
    const backing = getComputedStyle(button.parentElement!);
    return backing.opacity === '1' && backing.backgroundColor !== 'rgba(0, 0, 0, 0)' && backing.backgroundColor !== 'transparent';
  })).toBe(true);
  await page.getByRole('tab', { name: 'Matrix', exact: true }).click();
  const matrix = page.getByRole('table', { name: 'Decision influence matrix' });
  await expect(matrix.getByRole('button', { name: 'isolation', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await matrix.getByRole('button', { name: 'durability', exact: true }).click();
  await expect(page.getByText('Persist changes atomically.')).toBeVisible();
  await page.getByRole('region', { name: 'Decision details' }).getByRole('button', { name: 'API Container' }).click();
  await expect(page.getByRole('heading', { name: 'API', exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Chart', exact: true }).click();
  await expect(page.locator('.react-flow__node')).toHaveCount(3);
  await expect(page.getByRole('button', { name: 'Inspect Database', exact: true })).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Inspect isolation', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Inspect durability', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Focus record', exact: true }).click();
  await expect(page.locator('.react-flow__node')).toHaveCount(2);
  await expect(page.locator('.react-flow__edge-path')).toHaveCount(2);
  await page.getByRole('button', { name: 'Show all', exact: true }).click();
  await expect(page.locator('.react-flow__node')).toHaveCount(3);
  const labels = page.locator('.react-flow__edgelabel-renderer button');
  expect(await labels.evaluateAll((buttons) => {
    const boxes = buttons.map((button) => button.getBoundingClientRect());
    return boxes.every((a, i) => boxes.slice(i + 1).every((b) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top));
  })).toBe(true);
  await page.getByRole('textbox', { name: 'Search decisions' }).fill('no match');
  await expect(page.getByRole('status')).toHaveText('No decisions match these filters.');
});
test("failed refresh keeps decision context and permits retry", async ({ page }) => {
  let failed = false;
  await page.route('**/forge-model.json', (route) => failed ? route.fulfill({ status: 503 }) : route.fulfill({ json: snapshot }));
  await page.goto('/?page=Decisions&decisionView=diagram');
  await expect(page.getByRole('heading', { name: 'durability', exact: true })).toBeVisible();
  failed = true;
  await page.getByRole('button', { name: 'Refresh model', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Showing the last loaded snapshot');
  await expect(page.getByRole('heading', { name: 'durability', exact: true })).toBeVisible();
  failed = false;
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
});
// @forge:test_case
// id: suite_apps_dashboard_e2e_decisions_spec_ts
// locator: file
// name: decisions.spec verification
// description: 'Drive Chromium against the dashboard with deterministic routed model/provider fixtures
//   and assert browser-visible behavior; external services are not live. Authored cases: decisions
//   chart and matrix share selection, endpoint inspection and filtering; failed refresh keeps decision
//   context and permits retry.'
// component: component:dashboard_workbench
// verifies: []
// @forge:end

test('decisions start with the selected relationship and can expand to the complete chart', async ({page})=>{
  await page.route('**/forge-model.json',route=>route.fulfill({json:snapshot}));
  await page.goto('/?page=Decisions&decisionView=diagram&decision=decision%3Areplication');
  await expect(page.getByRole('heading',{name:'replication',exact:true})).toBeVisible();
  await expect(page.locator('.react-flow__edge-path')).toHaveCount(1);
  await expect(page.locator('.react-flow__node')).toHaveCount(2);
  await page.getByRole('button',{name:'Show all',exact:true}).click();
  await expect(page.locator('.react-flow__edge-path')).toHaveCount(3);
  await page.reload();
  await expect(page.locator('.react-flow__edge-path')).toHaveCount(3);
});

// @forge:test_case
// id: live_decision_ledger_navigation
// name: Live decision ledger and separate testing navigation
// description: Browse the real repository model in Chromium, navigate between independent Requirements and Testing pages, and expand decision context inline without a right-hand inspector.
// component: component:dashboard_decisions_view
// symbol: reads the real decision ledger and navigates independent testing and requirements pages
// verifies: []
// environment:
//   mode: live
//   profile: local_browser
// execution:
//   target: viewer_system
// covers:
// - subject: code:render_decisions_explorer
//   types: [system.happy]
//   description: The live local exporter supplies authored decisions to the full-width ledger; Chromium opens and closes inline context and navigates separate Testing and Requirements entries.
// @forge:end
test('reads the real decision ledger and navigates independent testing and requirements pages', async ({page}) => {
  await page.goto('/?page=Testing');
  await expect(page.getByRole('tablist', {name:'Mapping levels'})).toBeVisible({timeout:15000});
  await expect(page.getByRole('tab', {name: 'Mappings', exact: true})).toHaveAttribute('aria-selected','true');
  await page.getByRole('button', {name:'Requirements',exact:true}).click();
  await expect(page.getByRole('heading', {level:1,name:'Requirements',exact:true})).toBeVisible();
  await expect(page.getByRole('tablist', {name:'Validation view'})).toHaveCount(0);
  await page.getByRole('button', {name:'Testing',exact:true}).click();
  await expect(page.getByRole('tab', {name:'Mappings',exact:true})).toHaveAttribute('aria-selected','true');
  await page.getByRole('button', {name:'Decisions',exact:true}).click();
  await expect(page.getByRole('tab', {name:'Ledger',exact:true})).toHaveAttribute('aria-selected','true');
  const ledger=page.getByLabel('Decision trace ledger');
  await expect(ledger.locator('.decision-ledger-choice').first()).toBeVisible();
  await expect(page.getByRole('complementary', {name:'Decision details'})).toHaveCount(0);
  const toggle=ledger.locator('.decision-ledger-chain button[aria-expanded]').first();
  await expect(page.getByRole('region', {name:'Decision details'})).toHaveCount(0);
  await toggle.click();
  await expect(page.getByRole('region', {name:'Decision details'})).toBeVisible();
  await toggle.click();
  await expect(page.getByRole('region', {name:'Decision details'})).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth && document.documentElement.scrollHeight<=innerHeight+1)).toBe(true);
});
