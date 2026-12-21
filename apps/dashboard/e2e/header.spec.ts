import { expect, test } from '@playwright/test';
const snapshot = { schema_version: '1.1.0', model: { system: { id: 'test', name: 'Test', purpose: 'Inspect model records', boundary: 'Local test system' }, entity: [{ id: 'note', name: 'Note' }] }, findings: [{ severity: 'warning', code: 'example', ref: 'entity:note', message: 'Example finding', source: '' }], links: [], locations: {}, sources: {}, source_errors: {}, freshness: {}, source: { repository: 'example', revision: '1234567890', tree_state: 'dirty' } };
test('header holds model information and view controls without a duplicate body toolbar', async ({ page }) => {
  await page.route('**/forge-model.json', (route) => route.fulfill({ json: snapshot }));
  await page.goto('/?page=Data');
  const header = page.locator('.dashboard-header');
  await expect(header.getByRole('button', { name: 'Model information', exact: true })).toBeVisible();
  await expect(header.getByRole('tab', { name: 'Diagram', exact: true })).toBeVisible();
  await header.getByRole('tab', { name: 'Table', exact: true }).click();
  await expect(header.getByRole('combobox', { name: 'Data scope' })).toBeVisible();
  await header.getByRole('button', { name: 'Model information', exact: true }).click();
  await page.getByRole('menuitem', { name: /1 model findings/ }).click();
  await expect(page.getByRole('dialog')).toContainText('Example finding');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Supporting documents', exact: true }).click();
  await expect(page.getByRole('main', { name: 'Supporting documents page' }).getByRole('tablist')).toHaveCount(0);
  await page.getByRole('button', { name: 'Architecture', exact: true }).click();
  await expect(header.getByRole('button', { name: 'Model information', exact: true })).toBeVisible();
});
test('header tools have focus-ring clearance and resize across pages', async ({ page }) => {
  await page.route('**/forge-model.json', (route) => route.fulfill({ json: snapshot }));
  await page.goto('/?page=Data');
  const header = page.locator('.dashboard-header');
  await expect(header.getByRole('tab', { name: 'Diagram', exact: true })).toBeVisible();
  await header.getByRole('tab', { name: 'Diagram', exact: true }).focus();
  await expect.poll(() => header.locator('[data-header-tools]').evaluate(el => el.getAnimations({ subtree: true }).filter(animation => animation.playState === 'running').length)).toBe(0);
  const spacing = await header.locator('.header-actions-content').evaluate((host) => {
    const outer = host.parentElement!.getBoundingClientRect();
    const toggle = host.querySelector('[role="tablist"]')!.getBoundingClientRect();
    const css = getComputedStyle(host);
    return { top: toggle.top - outer.top, bottom: outer.bottom - toggle.bottom, padding: parseFloat(css.paddingLeft) };
  });
  expect(spacing.top).toBeGreaterThanOrEqual(4);
  expect(spacing.bottom).toBeGreaterThanOrEqual(4);
  expect(spacing.padding).toBeGreaterThanOrEqual(4);
  const before = (await header.locator('.header-actions').boundingBox())!.width;
  await page.getByRole('button', { name: 'Architecture', exact: true }).click();
  await expect(header.getByRole('tablist')).toHaveCount(0);
  await expect.poll(async () => (await header.locator('.header-actions').boundingBox())!.width).toBeLessThan(before);
  const transition = await header.locator('.header-actions').evaluate(el => getComputedStyle(el).transitionDuration);
  expect(transition).toBe('0s'); // Control motion owns layout; no competing width transition.
});
test('Data view switches keep header control positions stable', async ({ page }) => {
  await page.route('**/forge-model.json', (route) => route.fulfill({ json: snapshot }));
  await page.goto('/?page=Data');
  const header = page.locator('.dashboard-header');
  const scope = header.getByRole('combobox', { name: 'Data scope' });
  await expect(scope).toBeEnabled();
  await expect(scope).toContainText('Business entities');
  const toggle = header.getByRole('tablist');
  await expect(toggle).toBeVisible();
  // Let initial page entry settle; sample throughout both view transitions.
  await expect.poll(async () => (await header.locator('.header-actions').evaluate(el => el.getAnimations({ subtree: true }).filter(animation => animation.playState === 'running').length))).toBe(0);
  const before = (await toggle.boundingBox())!;
  for (const view of ['Table', 'Diagram', 'Table']) {
    await header.getByRole('tab', { name: view, exact: true }).click();
    for (let frame = 0; frame < 20; frame++) {
      const x = await toggle.evaluate(async el => {
        await new Promise(resolve => requestAnimationFrame(resolve));
        return el.getBoundingClientRect().x;
      });
      expect(Math.abs(x - before.x)).toBeLessThan(1);
    }
  }
  await expect(scope).toBeEnabled();
});
test('page navigation reuses the model and keeps refresh presentation stable', async ({ page }) => {
  let requests = 0;
  await page.route('**/forge-model.json', (route) => { requests++; return route.fulfill({ json: snapshot }); });
  await page.goto('/?page=Data');
  const header = page.locator('.dashboard-header');
  await expect(header.getByRole('tab', { name: 'Table', exact: true })).toBeVisible();
  const initialRequests = requests;
  await page.getByRole('button', { name: 'Decisions', exact: true }).click();
  await expect(header.getByRole('tab', { name: 'Matrix', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Supporting documents', exact: true }).click();
  await expect(header.getByRole('button', { name: 'Refresh model', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Data', exact: true }).click();
  await expect(header.getByRole('tab', { name: 'Diagram', exact: true })).toBeVisible();
  expect(requests).toBe(initialRequests);
  await expect(header.getByText('Loading model…', { exact: true })).toHaveCount(0);
  await header.getByRole('button', { name: 'Refresh model', exact: true }).click();
  await expect.poll(() => requests).toBe(initialRequests + 1);
  await expect(header.getByRole('button', { name: 'Refresh model', exact: true })).toBeEnabled();
});
test('rapid page changes settle together without leaving a faded header', async ({ page }) => {
  await page.route('**/forge-model.json', route => route.fulfill({ json: snapshot }));
  await page.goto('/?page=Data');
  await expect(page.getByRole('tab', { name: 'Table', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Decisions', exact: true }).click();
  await page.getByRole('button', { name: 'Supporting documents', exact: true }).click();
  await expect(page.getByRole('main', { name: 'Supporting documents page', exact: true })).toBeVisible();
  await expect(page.locator('.dashboard-header')).toHaveCSS('opacity', '1');
  await expect(page.locator('.header-actions-content')).toHaveCSS('opacity', '1');
  await page.goBack();
  await expect(page.getByRole('main', { name: 'Decisions page', exact: true })).toBeVisible();
});

test('shared page chrome remains opaque throughout navigation', async ({ page }) => {
  await page.route('**/forge-model.json', route => route.fulfill({ json: snapshot }));
  await page.goto('/?page=Data');
  await expect(page.getByRole('tab', { name: 'Table', exact: true })).toBeVisible();
  for (const destination of ['Decisions', 'Supporting documents', 'Data']) {
    await page.getByRole('button', { name: destination, exact: true }).click();
    const opacities = await page.locator('.dashboard-header').evaluate(async header => {
      const samples: string[] = [];
      for (let frame = 0; frame < 24; frame++) {
        await new Promise(resolve => requestAnimationFrame(resolve));
        for (const element of [header, header.querySelector('h1'), header.querySelector('.header-actions-content'), document.querySelector('main[aria-label]')]) {
          if (element) samples.push(getComputedStyle(element).opacity);
        }
      }
      return samples;
    });
    expect(opacities.every(value => value === '1')).toBe(true);
    await expect(page.getByRole('heading', { level: 1, name: destination, exact: true })).toBeVisible();
  }
});

test('page-specific controls compress laterally before replacement and settle back in', async ({ page }) => {
  await page.route('**/forge-model.json', route => route.fulfill({ json: snapshot }));
  await page.goto('/?page=Data');
  await expect(page.getByRole('tab', { name: 'Table', exact: true })).toBeVisible();
  const reduced = await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  // Observe the complete animation lifecycle, including short exit frames.
  await page.evaluate(() => {
    const names: string[] = [];
    document.addEventListener('animationstart', event => {
      if ((event.target as Element).matches('[data-header-control]')) names.push((event as AnimationEvent).animationName);
    });
    (window as unknown as { toolAnimations: string[] }).toolAnimations = names;
  });
  await page.getByRole('button', { name: 'Decisions', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'Matrix', exact: true })).toBeVisible();
  if (!reduced) {
    const transforms = await page.locator('[data-header-control]').first().evaluate(element => {
      const animation = element.getAnimations().find(item => (item as CSSAnimation).animationName === 'header-tools-enter');
      return (animation?.effect as KeyframeEffect)?.getKeyframes().map(frame => String(frame.transform)) ?? [];
    });
    expect(transforms).toEqual(expect.arrayContaining(['translateX(12px) scale(0.88, 0.96)', 'translateX(0px) scale(1)']));
    await expect.poll(() => page.evaluate(() => (window as unknown as { toolAnimations: string[] }).toolAnimations)).toEqual(expect.arrayContaining(['header-tools-exit', 'header-tools-enter']));
  }
  await expect(page.locator('.header-actions-content')).toHaveCSS('opacity', '1');
});

 test('shared architecture controls never squash when adding the container picker', async ({ page }) => {
  const architecture = structuredClone(snapshot) as any;
  Object.assign(architecture.model.system, { purpose: 'Test application', boundary: 'Application and its components' });
  architecture.model.container = [{ id: 'app', name: 'Application', system: 'system:test' }];
  architecture.model.component = [{ id: 'policy', name: 'Policy', container: 'container:app' }];
  await page.route('**/forge-model.json', route => route.fulfill({ json: architecture }));
  await page.goto('/?page=Containers');
  await expect(page.locator('[data-header-control="flow-details"]')).toBeVisible();
  await expect.poll(() => page.locator('[data-header-control="flow-picker"]').evaluate(el => el.getAnimations().filter(a => a.playState === 'running').length)).toBe(0);
  await page.evaluate(() => {
    (window as any).changedControls = [];
    document.addEventListener('animationstart', event => {
      const el = event.target as HTMLElement;
      if (el.dataset.headerControl) (window as any).changedControls.push(el.dataset.headerControl);
    });
  });
  await page.evaluate(() => {
    const selectors = ['[data-header-control="flow-picker"]', '[data-header-control="flow-details"]', 'button[aria-label="Model information"]'];
    (window as any).sharedHeaderNodes = selectors.map(selector => document.querySelector(selector));
    (window as any).sharedHeaderSelectors = selectors;
  });
  await page.getByRole('button', { name: 'Components', exact: true }).click();
  await expect(page.locator('[data-header-control="container-picker"]')).toBeVisible();
  const sameNodes = () => page.evaluate(() => (window as any).sharedHeaderSelectors.every((selector: string, index: number) => document.querySelector(selector) === (window as any).sharedHeaderNodes[index]));
  expect(await sameNodes()).toBe(true);
  if (!await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    await expect.poll(() => page.evaluate(() => (window as any).changedControls as string[])).toContain('container-picker');
  }
  const changed = await page.evaluate(() => (window as any).changedControls as string[]);
  expect(changed).not.toContain('flow-picker');
  expect(changed).not.toContain('flow-details');
  await page.getByRole('button', { name: 'Containers', exact: true }).click();
  await expect(page.locator('[data-header-control="container-picker"]')).toHaveCount(0);
  expect(await sameNodes()).toBe(true);
});

 test('shared controls move monotonically and fixed actions stay anchored', async ({ page }) => {
  test.skip(test.info().project.use.reducedMotion === 'reduce', 'Reduced motion commits layout immediately; narrow headers may scroll.');
  const architecture = structuredClone(snapshot) as any;
  Object.assign(architecture.model.system, { purpose: 'Test', boundary: 'Application' });
  architecture.model.container = [{ id: 'app', name: 'Application', system: 'system:test' }];
  architecture.model.component = [{ id: 'policy', name: 'Policy', container: 'container:app' }];
  await page.route('**/forge-model.json', route => route.fulfill({ json: architecture }));
  await page.goto('/?page=Containers');
  await expect(page.locator('[data-header-control="flow-picker"]')).toBeVisible();
  await expect.poll(() => page.locator('.header-actions').evaluate(el => el.getAnimations({subtree:true}).filter(a => a.playState === 'running').length)).toBe(0);
  for (const destination of ['Components', 'Containers']) {
    await page.evaluate(() => {
      const frames: number[][] = [];
      (window as any).headerFrames = frames;
      const start = performance.now();
      const sample = () => {
        const info = document.querySelector('button[aria-label="Model information"]')!;
        const details = document.querySelector('[data-header-control="flow-details"]')!;
        frames.push([info.getBoundingClientRect().x, details.getBoundingClientRect().x]);
        if (performance.now() - start < 800) requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    await page.getByRole('button', {name:destination,exact:true}).click();
    await page.waitForTimeout(850);
    const frames = await page.evaluate(() => (window as any).headerFrames as number[][]);
    const direction = destination === 'Components' ? -1 : 1;
    for (let i=1; i<frames.length; i++) expect((frames[i][0]-frames[i-1][0])*direction).toBeGreaterThanOrEqual(-1);
    expect(Math.max(...frames.map(f=>f[1]))-Math.min(...frames.map(f=>f[1]))).toBeLessThan(1);
  }
});
// @forge:test_case
// id: suite_apps_dashboard_e2e_header_spec_ts
// name: header.spec verification
// description: 'Drive Chromium against the dashboard with deterministic routed model/provider fixtures
//   and assert browser-visible behavior; external services are not live. Authored cases: header
//   holds model information and view controls without a duplicate body toolbar; header tools have
//   focus-ring clearance and resize across pages; Data view switches keep header control positions
//   stable; page navigation reuses the model and keeps refresh presentation stable; rapid page changes
//   settle together without leaving a faded header; shared page chrome remains opaque throughout
//   navigation; page-specific controls compress laterally before replacement and settle back in;
//   shared architecture controls never squash when adding the container picker; shared controls
//   move monotonically and fixed actions stay anchored.'
// component: component:dashboard_workbench
// verifies: []
// @forge:end
