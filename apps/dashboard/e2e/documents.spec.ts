import { expect, test } from '@playwright/test';
const snapshot = {
  schema_version: '1.1.0', model: { container: [{ id: 'db', name: 'Database' }], document: [
    { id: 'backup', name: 'Backup guide', kind: 'runbook', relates_to: ['container:db'], content: '# Recovery\n\nUse an **isolated** environment.\n\n- Verify counts\n- Check revisions\n\n<script>alert(1)</script>\n\n[Unsafe](javascript:alert(1))\n\n![Remote](https://example.com/tracker.png)' },
    { id: 'terms', name: 'Domain terms', kind: 'glossary', relates_to: [], content: '# Terms\n\nDocumentReview is a versioned note.' },
  ] }, links: [], findings: [], locations: { 'document:backup': { file: '.forge/knowledge/backup.md' }, 'document:terms': { file: '.forge/knowledge/terms.md' } }, sources: {}, source_errors: {}, freshness: {}, source: {},
};
test('supporting document tree searches, reads, collapses and restores history', async ({ page }) => {
  await page.route('**/forge-model.json', (route) => route.fulfill({ json: snapshot }));
  await page.goto('/?page=Supporting+documents');
  const files = page.getByRole('navigation', { name: 'Document files' });
  await expect(files.getByRole('button', { name: '.forge', exact: true })).toHaveCount(0);
  const knowledge = files.getByRole('button', { name: 'knowledge', exact: true });
  await expect(knowledge).toBeVisible();
  await expect(files.locator('ul').first().locator(':scope > li').first()).toContainText('knowledge');
  await knowledge.click();
  await expect(files.getByRole('button', { name: 'backup.md' })).toBeHidden();
  await knowledge.click();
  await expect(files.getByRole('button', { name: 'backup.md' })).toBeVisible();
  await expect(files.getByRole('button', { name: 'backup.md' })).toHaveAttribute('title', 'Backup guide\n.forge/knowledge/backup.md');
  await expect(page.getByRole('heading', { name: 'Recovery', exact: true })).toBeVisible();
  await expect(page.getByRole('article')).toContainText('Verify counts');
  await expect(page.getByRole('article').getByRole('button', { name: 'View source', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Database Container', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('container:db');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('article').locator('script, img, a[href^="javascript:"]')).toHaveCount(0);
  await files.getByRole('textbox', { name: 'Search documents' }).fill('versioned');
  await expect(files.getByRole('button', { name: 'backup.md' })).toHaveCount(0);
  await files.getByRole('button', { name: 'terms.md' }).click();
  await expect(page.getByRole('heading', { name: 'Domain terms' })).toBeVisible();
  await page.getByRole('button', { name: 'Hide document files' }).click();
  await expect(files).toHaveCount(0);
  await page.getByRole('button', { name: 'Show document files' }).click();
  await files.getByRole('textbox', { name: 'Search documents' }).fill('');
  await files.getByRole('button', { name: 'backup.md' }).click();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Domain terms' })).toBeVisible();
  await files.getByRole('textbox', { name: 'Search documents' }).fill('missing');
  await expect(page.getByRole('status')).toHaveText('No documents match these filters.');
});
test('supporting document refresh retains content and recovers', async ({ page }) => {
  let fail = false;
  await page.route('**/forge-model.json', (route) => fail ? route.fulfill({ status: 503 }) : route.fulfill({ json: snapshot }));
  await page.goto('/?page=Supporting+documents&document=document%3Abackup');
  await expect(page.getByRole('heading', { name: 'Recovery', exact: true })).toBeVisible();
  fail = true;
  await page.getByRole('button', { name: 'Refresh model' }).click();
  await expect(page.getByRole('alert')).toContainText('Showing the last loaded snapshot');
  await expect(page.getByRole('heading', { name: 'Recovery', exact: true })).toBeVisible();
  fail = false;
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
});
test('supporting documents handles empty models and unavailable selections', async ({ page }) => {
  await page.route('**/forge-model.json', (route) => route.fulfill({ json: { ...snapshot, model: { document: [] } } }));
  await page.goto('/?page=Supporting+documents&document=document%3Aremoved');
  await expect(page.getByText('This document is not in the current model. Choose a document from the file tree.')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Document files' })).toContainText('No supporting documents documented.');
});

// @forge:test_case
// id: suite_apps_dashboard_e2e_documents_spec_ts
// name: documents.spec verification
// description: 'Drive Chromium against the dashboard with deterministic routed model/provider fixtures
//   and assert browser-visible behavior; external services are not live. Authored cases: supporting
//   document tree searches, reads, collapses and restores history; supporting document refresh retains
//   content and recovers; supporting documents handles empty models and unavailable selections.'
// component: component:dashboard_workbench
// verifies: []
// @forge:end

test('long document filenames wrap and the reading header retains the document title', async({page})=>{
  const file='customer-onboarding-installation-and-evidence-verification-runbook.md';
  await page.route('**/forge-model.json',route=>route.fulfill({json:{...snapshot,locations:{...snapshot.locations,'document:backup':{file:`.forge/knowledge/${file}`}}}}));
  await page.goto('/?page=Supporting+documents&document=document%3Abackup');
  const button=page.getByRole('navigation',{name:'Document files'}).getByRole('button',{name:file,exact:true});
  await expect(button).toBeVisible();
  const bounds=await button.evaluate(el=>({height:el.getBoundingClientRect().height,overflow:el.scrollWidth>el.clientWidth}));
  expect(bounds.height).toBeGreaterThan(36);
  expect(bounds.overflow).toBe(false);
  await expect(page.getByText('Backup guide',{exact:true}).first()).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
