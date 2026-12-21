import { expect, test, type Page } from '@playwright/test';
async function tableView(page: Page, name: string) {
  await page.getByRole('tab', {name: 'Table', exact: true}).click();
  await page.getByRole('combobox', {name: 'Table view', exact: true}).click();
  await page.getByRole('option', {name, exact: true}).click();
}
const snapshot = {
  schema_version: '1.1.0', model: {
    specification: [{ id: 'access', name: 'Access', requirements: [
      { id: 'isolation', name: 'Tenant isolation', statement: 'Protect tenant records.', acceptance_criteria: [{ id: 'deny', description: 'Deny foreign records.' }] },
      { id: 'missing', name: 'Missing coverage', acceptance_criteria: [{ id: 'gap', description: 'An unmapped criterion.' }] },
    ] }],
    test_case: [{ id: 'denial', name: 'Reject foreign reads', description: 'Create a foreign note, request it as another project, and assert denial without note content.', symbol: 'test_foreign_read', file: 'tests/access.py', verifies: [{ criterion: 'criterion:deny', description: 'Checks a known foreign ID.' }] }],
  }, findings: [], links: [], locations: {}, sources: {}, source_errors: {}, freshness: {}, source: {},
};
test('traces requirements to authored tests and keeps controls inside the viewport', async ({ page }) => {
  await page.route('**/forge-model.json', route => route.fulfill({ json: snapshot }));
  await page.goto('/?page=Testing+%26+validation&validationView=requirements');
  await page.getByRole('button', { name: 'Tenant isolation Access' }).click();
  await page.getByRole('button', {name: 'Deny foreign records.', exact: true}).click();
  await page.getByRole('button', { name: 'Reject foreign reads', exact: true }).click();
  await expect(page.getByRole('heading', {name: 'What this test does'})).toBeVisible();
  await expect(page.getByText('No execution result linked to this test case.')).toHaveCount(0);
  await tableView(page, 'Test cases');
  await expect(page.getByRole('columnheader', { name: 'Criteria linked' })).toBeVisible();
  await expect(page.getByRole('tablist', {name: 'Validation view'}).getByRole('tab')).toHaveCount(3);
  await page.reload();
  await expect(page.getByRole('tab', {name: 'Table', exact: true})).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('combobox', {name: 'Table view', exact: true})).toContainText('Test cases');
  await tableView(page, 'Requirements');
  await page.getByRole('combobox', { name: 'Mapping filter' }).click();
  await page.getByRole('option', { name: 'Mapping gaps' }).click();
  await expect(page.getByRole('button', { name: 'Missing coverage Access' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tenant isolation Access' })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.getByRole('tab', { name: /^Findings/ })).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'Graph', exact: true })).toBeVisible();
});

test('slides through verification levels while retaining flow context', async ({ page }) => {
  const model = structuredClone(snapshot) as any;
  Object.assign(model.model, {
    system: { id: 'demo', name: 'Demo' },
    container: [{ id: 'app', name: 'Application', system: 'system:demo' }, { id: 'db', name: 'Database', kind: 'database', system: 'system:demo' }, {id:'unused', name:'Unrelated service', system:'system:demo'}],
    component: [{ id: 'policy', name: 'Policy', container: 'container:app' }, {id: 'storage', name: 'Storage adapter', container: 'container:db'}],
    code: [{ id: 'check', name: 'Check access', component: 'component:policy', symbol: 'check_access' }],
    flow: [
      { id: 'read', name: 'Read note', level: 'container', scope: 'system:demo', steps: [{ id: 'request', name: 'Request', performs: 'container:app', next: [{ step: 'deny', condition: 'Access denied' }] }, { id: 'deny', name: 'Deny', performs: 'container:db' }] },
      { id: 'check', name: 'Check permission', level: 'component', scope: 'container:app', expands: { flow: 'flow:read', step: 'request' }, steps: [{ id: 'check', name: 'Check', performs: 'component:policy', code: ['code:check'] }] },
    ],
  });
  model.model.specification[0].applies_to = ['system:demo'];
  model.model.specification[0].requirements[0].applies_to = ['flow:read/step:request'];
  await page.route('**/forge-model.json', route => route.fulfill({ json: model }));
  await page.goto('/?page=Testing+%26+validation&validationView=map&validationRequirement=requirement:isolation');
  const levels = page.getByRole('navigation', { name: 'Verification levels' });
  const inspector = page.getByRole('complementary', { name: 'Verification details' });
  await expect(levels.getByRole('button', { name: 'Acceptance criteria', exact: true })).toHaveAttribute('aria-current', 'step');
  await expect(page.getByRole('combobox', { name: 'Requirement', exact: true })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Acceptance criteria verification', exact: true }).getByRole('button', { name: 'Inspect Missing coverage', exact: true })).toHaveCount(1);
  await page.getByRole('region', { name: 'Acceptance criteria verification', exact: true }).getByRole('button', { name: 'Inspect Tenant isolation', exact: true }).click();
  await inspector.getByRole('button', {name: 'Deny foreign records.', exact: true}).click();
  await expect(inspector.getByRole('button', { name: 'Reject foreign reads', exact: true }).first()).toBeVisible();
  await levels.getByRole('button', { name: 'E2E flows', exact: true }).press('Enter');
  await expect(levels.getByRole('button', { name: 'E2E flows', exact: true })).toHaveAttribute('aria-current', 'step');
  const flowCanvas = page.getByRole('region', {name:'E2E flows verification', exact:true});
  await expect(page.getByRole('button', {name:'Component view', exact:true})).toHaveCount(0);
  await flowCanvas.getByRole('button', {name:'Inspect Application', exact:true}).click();
  await expect(page.getByRole('button', {name:'Component view', exact:true})).toBeVisible();
  await page.getByRole('button', {name:'Component view', exact:true}).click();
  await expect(page.getByRole('combobox', {name:'Component flow', exact:true})).toContainText('Check permission');
  await expect(page.getByRole('region', {name:'Component flows verification', exact:true}).getByRole('button', {name:'Inspect Policy', exact:true})).toBeVisible();
  await page.getByRole('button', {name:'Back to E2E flow', exact:true}).click();
  await expect(page.getByRole('button', {name:'Component view', exact:true})).toHaveCount(0);
  // Containers without a nested flow still expose their documented components.
  await flowCanvas.getByRole('button', {name:'Inspect Database', exact:true}).click();
  await page.getByRole('button', {name:'Component view', exact:true}).click();
  await expect(page.getByRole('combobox', {name:'Component flow', exact:true})).toHaveCount(0);
  await expect(page.getByRole('region', {name:'Component flows verification', exact:true}).getByRole('button', {name:'Inspect Storage adapter', exact:true})).toBeVisible();
  await page.reload();
  await expect(page.getByRole('region', {name:'Component flows verification', exact:true}).getByRole('button', {name:'Inspect Storage adapter', exact:true})).toBeVisible();
  await page.getByRole('button', {name:'Back to E2E flow', exact:true}).click();
  await page.getByRole('region', { name: 'E2E flows verification', exact: true }).getByRole('button', { name: /^View flow:/ }).first().click();
  await expect(inspector.getByText('Access denied', { exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'E2E flows verification', exact: true }).getByRole('button', { name: 'Inspect Reject foreign reads', exact: true })).toHaveCount(1);
  await expect(levels.getByRole('button', { name: 'Component flows', exact: true })).toHaveCount(0);
  await page.getByRole('button', {name: 'Explore component flows in Application', exact: true}).click();
  await expect(page.getByRole('combobox', { name: 'Component flow', exact: true })).toContainText('Check permission');
  await page.getByRole('button', {name: 'Back to E2E flow', exact: true}).click();
  await expect(page.getByRole('combobox', {name: 'E2E flow', exact: true})).toContainText('Read note');
  await levels.getByRole('button', { name: 'Unit testing', exact: true }).click();
  const units = page.getByRole('region', {name:'Unit testing verification', exact:true});
  await units.getByRole('button', {name:'Inspect Application', exact:true}).click();
  await units.getByRole('button', {name:'Inspect Policy', exact:true}).click();
  await units.getByRole('button', {name:'Inspect Check access', exact:true}).click();
  await expect(inspector.getByRole('heading', { name: 'Check access', exact: true })).toBeVisible();
  await expect(inspector.getByText(/No explicit test mapping/)).toBeVisible();
  await tableView(page, 'Flows');
  await expect(page.getByRole('columnheader', {name: 'Flow / step'})).toBeVisible();
  await page.getByRole('button', {name: 'Expand Read note', exact: true}).click();
  await expect(page.getByRole('cell').getByRole('button', {name: '1. Request', exact: true})).toBeVisible();
  await page.getByRole('button', {name: 'Expand Request', exact: true}).click();
  await expect(page.getByRole('button', {name: 'Check permission', exact: true})).toBeVisible();
  await page.locator('td details summary').filter({hasText:'1 mapped test'}).first().click();
  await page.getByRole('cell').getByRole('button', {name: 'Reject foreign reads', exact: true}).first().click();
  await expect(inspector.getByRole('heading', {name: 'What this test does'})).toBeVisible();
  await tableView(page, 'Unit tests');
  await page.getByRole('button', {name: 'Expand Application', exact: true}).click();
  await page.getByRole('button', {name: 'Expand Policy', exact: true}).click();
  await expect(page.getByRole('row').filter({hasText: 'Check access'})).toContainText('No mapped tests');
  await page.getByRole('textbox', {name: 'Search implementation and tests'}).fill('Check access');
  await expect(page.getByRole('cell').getByRole('button', {name: 'Check access', exact: true})).toBeVisible();
  await page.getByRole('cell').getByRole('button', {name:'Check access', exact:true}).click();
  await page.getByRole('tab', {name:'Graph', exact:true}).click();
  await expect(inspector.getByRole('heading', {name:'Check access', exact:true})).toBeVisible();
  await expect(units.getByRole('button', {name:'Inspect Check access', exact:true})).toHaveAttribute('aria-pressed', 'true');
  await tableView(page, 'Flows');
  await expect(page.getByRole('button', {name:'Collapse Read note', exact:true})).toBeVisible();
  await expect(page.getByRole('button', {name:'Collapse Request', exact:true})).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('navigates complete requirement, criterion and test details', async ({page}) => {
  await page.route('**/forge-model.json', route => route.fulfill({json: snapshot}));
  await page.goto('/?page=Testing+%26+validation&validationView=map&validation=requirement:isolation');
  const details = page.getByRole('complementary', {name: 'Verification details'});
  await expect(details.getByText('Protect tenant records.', {exact:true})).toBeVisible();
  await details.getByRole('button', {name: 'Deny foreign records.', exact:true}).click();
  await expect(details.getByRole('heading', {name: 'Deny foreign records.', exact:true})).toBeVisible();
  await details.getByRole('button', {name: 'Reject foreign reads', exact:true}).click();
  await expect(details.getByRole('heading', {name: 'What this test does'})).toBeVisible();
  await expect(details.getByText(snapshot.model.test_case[0].description, {exact:true})).toBeVisible();
  await expect(details.getByText('test_foreign_read', {exact:true})).toBeVisible();
  await expect(details.getByText('Checks a known foreign ID.', {exact:true})).not.toBeVisible();
  await expect(details.getByRole('button', {name: 'Tenant isolation', exact:true})).toHaveCount(1);
  await details.getByRole('button', {name: 'Tenant isolation', exact:true}).click();
  await expect(details.getByText('Protect tenant records.', {exact:true})).toBeVisible();
});

test('refits the complete flow after switching from a manually zoomed viewport', async ({page}) => {
  const model = structuredClone(snapshot) as any;
  Object.assign(model.model, {
    system: {id: 'demo', name: 'Demo'},
    container: Array.from({length: 8}, (_, i) => ({id: `c${i}`, name: `Container ${i}`, system: 'system:demo'})),
    flow: ['short', 'long'].map((id, index) => ({
      id, name: index ? 'Long flow' : 'Short flow', level: 'container', scope: 'system:demo',
      steps: Array.from({length: index ? 8 : 2}, (_, i) => ({
        id: `s${i}`, name: `Step ${i}`, performs: `container:c${i}`,
        ...(i < (index ? 7 : 1) ? {next: [{step: `s${i + 1}`}]} : {}),
      })),
    })),
  });
  await page.route('**/forge-model.json', route => route.fulfill({json: model}));
  await page.goto('/?page=Testing+%26+validation&validationView=map&validationLevel=1&validationFlow=flow:short');
  const canvas = page.getByRole('region', {name: 'E2E flows verification', exact: true});
  await canvas.getByRole('button', {name: 'Zoom in', exact: true}).click();
  await page.getByRole('combobox', {name: 'E2E flow', exact: true}).click();
  await page.getByRole('option', {name: 'Long flow', exact: true}).click();
  await canvas.getByRole('button', {name:'Fit diagram', exact:true}).click();
  await expect.poll(async () => canvas.locator('.react-flow').evaluate(root => {
    const viewport = root.getBoundingClientRect();
    return [...root.querySelectorAll('.react-flow__node')].every(node => {
      const rect = node.getBoundingClientRect();
      return rect.left >= viewport.left && rect.right <= viewport.right && rect.top >= viewport.top && rect.bottom <= viewport.bottom;
    });
  })).toBe(true);
});
// @forge:test_case
// id: suite_apps_dashboard_e2e_testing_spec_ts
// name: testing.spec verification
// description: 'Drive Chromium against the dashboard with deterministic routed model/provider fixtures
//   and assert browser-visible behavior; external services are not live. Authored cases: traces
//   requirements to authored tests and keeps controls inside the viewport; slides through verification
//   levels while retaining flow context; navigates complete requirement, criterion and test details;
//   refits the complete flow after switching from a manually zoomed viewport.'
// component: component:dashboard_workbench
// verifies: []
// @forge:end

test('keeps table headings visible when records scroll', async ({page}) => {
  const model = structuredClone(snapshot) as any;
  model.model.test_case = Array.from({length: 60}, (_, index) => ({
    ...snapshot.model.test_case[0], id: `test_${index}`, name: `Test ${index} with a long descriptive name that must wrap within the table and keep criteria counts visible`,
  }));
  await page.route('**/forge-model.json', route => route.fulfill({json: model}));
  await page.goto('/?page=Testing+%26+validation&validationView=tests');
  const scroller = page.getByTestId('verification-table-scroll');
  const header = page.getByRole('columnheader', {name: 'Test case', exact: true});
  await expect(header).toBeVisible();
  expect(await page.locator('table').evaluate(table => table.scrollWidth <= table.parentElement!.clientWidth + 1)).toBe(true);
  const initial = await header.boundingBox();
  await scroller.evaluate(element => {element.scrollTop = 700;});
  await expect.poll(async () => (await header.boundingBox())?.y).toBe(initial!.y);
  expect(await scroller.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
});
