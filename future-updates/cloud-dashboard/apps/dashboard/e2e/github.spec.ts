import { expect, test } from '@playwright/test';

test('loads source branch records and reports private access failures', async ({ page }) => {
  const snapshot = {schema_version:'1.1.0',model:{system:{id:'demo',name:'Branch Example',purpose:'Read source branch',boundary:'Generic fixture'}},findings:[],links:[],locations:{},freshness:{},source:{revision:'a'.repeat(40),repository:'example/demo',branch:'main'}};
  await page.route('**/api/model?**', route => route.fulfill({json:snapshot}));
  await page.goto('/?page=Architecture&provider=github&repository=example/demo');
  await expect(page.getByText('Branch Example',{exact:true}).first()).toBeVisible();
  await expect(page.getByText(/Source aaaaaaaaaaaa/)).toBeVisible();
  await expect(page.getByLabel('Source Branch')).toHaveValue('main');
  await page.unroute('**/api/model?**');
  await page.route('**/api/model?**',route=>route.fulfill({status:502,json:{}}));
  await page.reload();
  await expect(page.getByText(/Check GitHub access and the source branch/)).toBeVisible();
  await expect(page.getByRole('button',{name:'Sign In With GitHub'})).toBeVisible();
});

// @forge:test_case
// id: suite_apps_dashboard_e2e_github_spec_ts
// name: github.spec verification
// description: 'Drive Chromium against the dashboard with deterministic routed model/provider fixtures
//   and assert browser-visible behavior; external services are not live. Authored cases: loads verified
//   GitHub records and reports private access failures.'
// component: component:dashboard_workbench
// verifies: []
// @forge:end
