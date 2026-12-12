import { expect, test, type Page } from '@playwright/test';
async function chooseEnvironment(page: Page, name: string) {
  await page.getByRole('combobox', {name:'Environment',exact:true}).click();
  await page.getByRole('option', {name,exact:true}).click();
}
const snapshot = {
  schema_version: '1.1.0', model: {system:{id:'demo',name:'Demo project'}, container:[
    {id:'api',name:'Account API',system:'system:demo',technology:'Node.js',deployment:[
      {environment:'production',platform:'Worker',location:'Europe',endpoint:'https://example.test'},
      {environment:'staging',platform:'Worker',endpoint:'javascript:alert(1)'},
    ]},
    {id:'db',name:'Database',system:'system:demo',deployment:[{environment:'production',platform:'PostgreSQL'}]},
    {id:'cli',name:'Local CLI',system:'system:demo'},
  ]}, findings:[],links:[],locations:{},sources:{},source_errors:{},freshness:{},source:{revision:'model-revision'},
};
test('filters targets by environment, preserves unknown health and opens architecture', async ({page}) => {
  await page.route('**/forge-model.json', route => route.fulfill({json:snapshot}));
  await page.goto('/?page=Deployments');
  await expect(page.getByRole('region',{name:'Deployment environments'})).toBeVisible();
  await expect(page.getByRole('button',{name:/^Inspect /})).toHaveCount(2);
  await expect(page.getByRole('button',{name:'All environments',exact:true})).toHaveCount(0);
  await expect(page.locator('.react-flow__node-boundary')).toHaveCount(1);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const sidebar = page.getByRole('complementary',{name:'Deployment details'});
  await expect(sidebar).toBeVisible();
  await expect(sidebar).toContainText('Select a container to inspect its deployment.');
  await expect(page.getByRole('button',{name:'Toggle environment bar'})).toHaveCount(0);
  await expect(page.getByRole('combobox',{name:'Environment',exact:true})).toBeVisible();
  await chooseEnvironment(page, 'staging');
  await expect(page.getByRole('button',{name:/^Inspect /})).toHaveCount(1);
  await page.getByRole('button',{name:'Inspect Account API in staging'}).click();
  const details=page.getByRole('complementary',{name:'Deployment details'});
  await expect(details.getByText('Not observed',{exact:true}).first()).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(details.getByRole('link')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await chooseEnvironment(page, 'production');
  await page.getByRole('button',{name:'Inspect Account API in production'}).click();
  await expect(details.getByRole('link',{name:'https://example.test'})).toHaveAttribute('href','https://example.test/');
  await details.getByText('Deployment history (0)', {exact:true}).click();
  await expect(details.getByText('No runtime evidence recorded.',{exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button',{name:'View container',exact:true}).click();
  await expect(page).toHaveURL(/page=Containers/);
  await expect(page).toHaveURL(/record=container%3Aapi/);
});
test('retains deployment data after a refresh failure and recovers', async ({page}) => {
  // This snapshot fixture controls manual refresh; isolate the unrelated live observer.
  await page.route('**/api/forge/monitoring', route => route.fulfill({
    json: { running: false, completed_at: 0, error: '' },
  }));
  let fail=false;
  await page.route('**/forge-model.json', route => fail ? route.fulfill({status:503,body:'Unavailable'}) : route.fulfill({json:snapshot}));
  await page.goto('/?page=Deployments');
  await expect(page.getByRole('region',{name:'Deployment environments'})).toBeVisible();
  fail=true;
  await page.getByRole('button',{name:'Refresh model'}).click();
  await expect(page.getByRole('alert')).toContainText('Showing the last loaded snapshot');
  await expect(page.getByRole('button',{name:/^Inspect /})).toHaveCount(2);
  fail=false;
  await page.getByRole('button',{name:'Retry'}).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('shows dated runtime evidence without claiming an observed deployed revision', async ({page}) => {
  await page.route('**/forge-model.json', route => route.fulfill({json:{...snapshot,
    deployment_evidence:{unavailable:false,rejected:0,records:[{
      id:'observation',environment:'production',target:'api',containers:['container:api'],
      action:'observe',state:'observed',started_at:'2026-11-07T10:00:00Z',completed_at:'2026-11-07T10:00:01Z',
      checks:[{url:'https://example.test/readyz',health:'healthy',checked_at:'2026-11-07T10:00:01Z'}],
    }]},
  }}));
  await page.goto('/?page=Deployments');
  await page.getByRole('button',{name:'Inspect Account API in production'}).click();
  const details = page.getByRole('complementary',{name:'Deployment details'});
  await expect(details.getByText('Ready at last check',{exact:true})).toBeVisible();
  await expect(details).toContainText('No tracked successful deployment.');
  await expect(details).toContainText('https://example.test/readyz');
  await details.getByText('Deployment history (1)',{exact:true}).click();
  await expect(details.getByText('observe · observed',{exact:true})).toBeVisible();
});

// @forge:test_case
// id: deployment_dashboard_evidence_tests
// name: Deployment Dashboard Evidence Verification
// description: Exercise environment filtering, dated observations with unknown revision, navigation and manual refresh recovery with an idle monitor fixture in Chromium.
// component: component:dashboard_deployments_view
// verifies:
// - criterion: criterion:deployment_dashboard_evidence
//   description: Browser fixtures prove environment-scoped details, observation-only readiness, history and retention after a failed refresh.
// @forge:end


test('renders the intended Forge environments without requiring runtime evidence', async ({page},info) => {
  // Wait for the real self-model crawl before checking the rendered controls.
  const modelReady=page.waitForResponse(response=>response.url().endsWith('/forge-model.json')&&response.ok());
  await page.goto('/?page=Deployments');
  await modelReady;
  await expect(page.getByRole('combobox',{name:'Environment',exact:true})).toHaveText('local');
  await expect(page.getByRole('button',{name:'Inspect Dashboard Browser in local'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Inspect Forge CLI and Local Server in local'})).toBeVisible();
  await page.screenshot({path:info.outputPath('deployment-graph.png'),fullPage:true});
  await page.getByRole('combobox',{name:'Environment',exact:true}).click();
  await expect(page.getByRole('option',{name:'ci',exact:true})).toHaveCount(0);
});


test('legacy all-environment links resolve to a single environment and preserve switching on reload', async ({page}) => {
  await page.route('**/forge-model.json', route => route.fulfill({json:snapshot}));
  await page.goto('/?page=Deployments&deploymentEnvironment=all');
  await expect(page.locator('.react-flow__node-boundary')).toHaveCount(1);
  await expect(page.getByRole('combobox',{name:'Environment',exact:true})).toHaveText('production');
  await chooseEnvironment(page, 'staging');
  await page.reload();
  await expect(page.getByRole('combobox',{name:'Environment',exact:true})).toHaveText('staging');
  await expect(page.getByRole('button',{name:/^Inspect /})).toHaveCount(1);
  await expect(page.locator('.react-flow__node-boundary')).toHaveCount(1);
});

test('fits a short viewport and keeps the entire details sidebar reachable', async ({page}) => {
  await page.setViewportSize({width:1200,height:650});
  await page.route('**/forge-model.json', route => route.fulfill({json:snapshot}));
  await page.goto('/?page=Deployments');
  await page.getByRole('button',{name:'Inspect Account API in production'}).click();
  const details = page.getByRole('complementary',{name:'Deployment details'});
  const lastAction = details.getByRole('button',{name:'View container',exact:true});
  await lastAction.scrollIntoViewIfNeeded();
  await expect(lastAction).toBeInViewport();
  await expect(page.getByLabel('Deployment status legend')).toBeInViewport();
  const graph = page.getByLabel('Deployment graph',{exact:true});
  await expect.poll(async ()=>{
    const bounds=await graph.boundingBox();
    const nodes=await graph.locator('.react-flow__node-deployment').all();
    if (!bounds || !nodes.length) return false;
    for (const node of nodes) {
      const box=await node.boundingBox();
      if (!box || box.x<bounds.x-1 || box.y<bounds.y-1 || box.x+box.width>bounds.x+bounds.width+1 || box.y+box.height>bounds.y+bounds.height+1) return false;
    }
    return true;
  }).toBe(true);
  await page.setViewportSize({width:1050,height:600});
  await expect.poll(async ()=>{
    const bounds=await graph.boundingBox();
    const boxes=await graph.locator('.react-flow__node-deployment').evaluateAll(nodes=>nodes.map(node=>{const b=node.getBoundingClientRect();return {x:b.x,y:b.y,right:b.right,bottom:b.bottom};}));
    return !!bounds && boxes.every(box=>box.x>=bounds.x-1 && box.y>=bounds.y-1 && box.right<=bounds.x+bounds.width+1 && box.bottom<=bounds.y+bounds.height+1);
  }).toBe(true);
});

test('the service list stays readable beside the diagram and opens the same target details', async({page})=>{
  await page.route('**/forge-model.json',route=>route.fulfill({json:snapshot}));
  await page.goto('/?page=Deployments');
  const services=page.getByRole('navigation',{name:'Services in selected environment'});
  await expect(services).toContainText('Account API');
  await expect(services).toContainText('Database');
  await services.getByRole('button',{name:'Select Account API',exact:true}).click();
  await expect(services.getByRole('button',{name:'Select Account API',exact:true})).toBeFocused();
  await expect(page.getByRole('complementary',{name:'Deployment details'}).getByRole('heading',{name:'Account API',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Inspect Account API in production'})).toHaveAttribute('aria-pressed','true');
  await chooseEnvironment(page,'staging');
  await expect(services.getByRole('button',{name:'Select Database',exact:true})).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
