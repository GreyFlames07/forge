import { expect, test } from '@playwright/test';
// @forge:test_case
// id: verification_branch_viewport
// name: Verification branch viewport
// description: In Chromium, select a requirement and criterion in a large tree, keep unrelated branches
//   visible but muted, fit the entire selected branch, retain explicit whole-tree fitting, and restore
//   the overview on a canvas click.
// verifies: []
// @forge:end
test('highlights the outgoing branch without hiding the tree and clears focus on the canvas', async ({page}) => {
  const requirements = Array.from({length: 3}, (_, group) => ({
    id: `r${group}`, name: `Requirement ${group}`, acceptance_criteria: Array.from({length: 8}, (_, index) => ({id: `c${group}_${index}`, description: `Criterion ${group}.${index}`})),
  }));
  const snapshot = {
    schema_version: '1.1.0', model: {
      system: {id: 'demo', name: 'Demo'},
      specification: [{id: 'spec', name: 'Contract', applies_to: ['system:demo'], requirements}],
      test_case: requirements.flatMap(requirement => requirement.acceptance_criteria.map(criterion => ({id: `t${criterion.id}`, name: `Test ${criterion.id}`, verifies: [{criterion: `criterion:${criterion.id}`, description: 'Assert the contract.'}]}))),
    }, findings: [], links: [], locations: {}, sources: {}, source_errors: {}, freshness: {}, source: {},
  };
  await page.route('**/forge-model.json', route => route.fulfill({json: snapshot}));
  await page.goto('/?page=Testing+%26+validation&validationView=map&validationGraphAll=true&validation=requirement:r0');
  const canvas = page.getByRole('region', {name: 'Acceptance criteria verification', exact: true});
  await expect(canvas.getByRole('button', {name: 'Inspect Requirement 0', exact: true})).toBeVisible();
  await expect(canvas.getByRole('button', {name: 'Inspect Requirement 1', exact: true})).toHaveCount(1);
  await expect(canvas.locator('.verification-trace-card')).toHaveCount(51);
  await expect(canvas.locator('.verification-branch-highlight')).toHaveCount(17);
  await expect(canvas.locator('.verification-branch-muted')).toHaveCount(34);
  const fits = () => canvas.evaluate(element => {
    const pane = element.getBoundingClientRect();
    return [...element.querySelectorAll(element.querySelector('.verification-branch-highlight') ? '.verification-branch-highlight .verification-trace-card' : '.verification-trace-card')].every(card => {
      const rect = card.getBoundingClientRect();
      return rect.left >= pane.left && rect.top >= pane.top && rect.right <= pane.right && rect.bottom <= pane.bottom;
    });
  });
  // Fit the whole highlighted branch, including descendants, rather than just its root.
  await expect.poll(fits).toBe(true);
  // Every tree connector uses square horizontal/vertical segments, never diagonal or curved paths.
  const paths = await canvas.locator('.react-flow__edge-path').evaluateAll(edges => edges.map(edge => edge.getAttribute('d') ?? ''));
  expect(paths.length).toBeGreaterThan(0);
  for (const path of paths) {
    // React Flow emits zero-length Q commands even for square corners.
    const squarePath = path.replace(/Q\s*(-?[\d.]+)[ ,]+(-?[\d.]+)\s+(-?[\d.]+)[ ,]+(-?[\d.]+)/g, (_, x, y, endX, endY) => {
      expect([Number(x), Number(y)]).toEqual([Number(endX), Number(endY)]);
      return `L${endX} ${endY}`;
    });
    expect(squarePath).not.toMatch(/[CQAST]/i);
    const points = [...squarePath.matchAll(/[ML]\s*(-?[\d.]+)[ ,]+(-?[\d.]+)/g)].map(match => [Number(match[1]), Number(match[2])]);
    expect(points.length).toBeGreaterThanOrEqual(2);
    for (let index = 1; index < points.length; index++) {
      expect(points[index][0] === points[index - 1][0] || points[index][1] === points[index - 1][1]).toBe(true);
    }
  }

  await canvas.getByRole('button', {name: 'Inspect Criterion 0.3', exact: true}).click();
  await expect(canvas.locator('.verification-trace-card')).toHaveCount(51);
  await expect(canvas.locator('.verification-branch-highlight')).toHaveCount(2);
  await expect(canvas.getByRole('button', {name: 'Inspect Test c0 3', exact: true})).toBeVisible();
  await expect.poll(fits).toBe(true);
  const focusedTransform = await canvas.locator('.react-flow__viewport').getAttribute('style');
  const paneBounds = await canvas.locator('.react-flow__pane').boundingBox();
  await canvas.locator('.react-flow__pane').click({position: {x: paneBounds!.width - 5, y: 20}});
  await expect(canvas.locator('.verification-branch-highlight')).toHaveCount(0);
  await expect(canvas.locator('.verification-branch-muted')).toHaveCount(0);
  await expect.poll(() => canvas.locator('.react-flow__viewport').evaluate(element => new DOMMatrix(getComputedStyle(element).transform).a)).toBeCloseTo(.55, 2);
  // Let the overview restoration finish before issuing a new viewport command.
  await page.waitForTimeout(550);
  await canvas.getByRole('button', {name: 'Fit diagram', exact: true}).click();
  await expect.poll(fits).toBe(true);
  await expect(canvas.locator('.react-flow__viewport')).not.toHaveAttribute('style', focusedTransform!);
  await expect(canvas.locator('.verification-trace-card')).toHaveCount(51);
  await expect(canvas.getByRole('button', {name: 'Inspect Requirement 1', exact: true})).toHaveCount(1);
});

test('spreads a large code group across columns while retaining all code records', async ({page}) => {
  const snapshot = {
    schema_version: '1.1.0', model: {
      system: {id: 'demo', name: 'Demo'},
      container: [{id: 'api', name: 'API', system: 'system:demo'}],
      component: [{id: 'service', name: 'Service', container: 'container:api'}],
      code: Array.from({length: 14}, (_, index) => ({id: `c${index}`, name: `Operation ${index}`, component: 'component:service'})),
    }, findings: [], links: [], locations: {}, sources: {}, source_errors: {}, freshness: {}, source: {},
  };
  await page.route('**/forge-model.json', route => route.fulfill({json: snapshot}));
  await page.goto('/?page=Testing+%26+validation&validationView=map&validationLevel=3');
  const canvas = page.getByRole('region', {name: 'Unit testing verification', exact: true});
  const cards = canvas.locator('.react-flow__node:has([data-record-ref^="code:"])');
  await expect(canvas.getByRole('button', {name: 'Inspect Service', exact: true})).toBeVisible();
  await expect(cards).toHaveCount(0);
  await canvas.getByRole('button', {name: 'Inspect Service', exact: true}).click();
  await expect(cards).toHaveCount(14);
  const columns = await cards.evaluateAll(nodes => new Set(nodes.map(node => new DOMMatrix(getComputedStyle(node).transform).e)).size);
  expect(columns).toBe(3);
  await expect(canvas.locator('.verification-branch-highlight')).toHaveCount(15);
  await expect(canvas.locator('.react-flow__edge-treeRoute')).toHaveCount(15);
  await page.locator('.verification-explorer').getByRole('button', {name: 'Overview', exact: true}).click();
  await expect(cards).toHaveCount(0);
  await expect(canvas.getByRole('button', {name: 'Inspect Service', exact: true})).toBeVisible();
});

test('fits the real system with containers inside one core and components orbiting outside', async ({page, request}) => {
  test.setTimeout(60_000);
  const response = await request.get('/forge-model.json');
  expect(response.ok()).toBe(true);
  const snapshot = await response.json();
  await page.goto('/?page=Testing+%26+validation&validationView=map&validationLevel=3');
  const canvas = page.getByRole('region', {name: 'Unit testing verification', exact: true});
  // The real self-model can take longer to load and lay out on shared CI runners.
  await expect(canvas.locator('.verification-trace-card')).toHaveCount(snapshot.model.container.length + snapshot.model.component.length, {timeout: 30_000});
  await expect(canvas.locator('.react-flow__node:has([data-record-ref^="code:"])')).toHaveCount(0);
  await expect.poll(() => canvas.evaluate(element => {
    const pane = element.getBoundingClientRect();
    return [...element.querySelectorAll('.verification-trace-card')].every(card => {
      const rect = card.getBoundingClientRect();
      return rect.left >= pane.left && rect.right <= pane.right && rect.top >= pane.top && rect.bottom <= pane.bottom;
    });
  })).toBe(true);
  const columns = await canvas.locator('.react-flow__node:has([data-record-ref^="container:"])').evaluateAll(nodes => new Set(nodes.map(node => new DOMMatrix(getComputedStyle(node).transform).e)).size);
  expect(columns).toBeGreaterThan(1);
  await expect(canvas.getByRole('group', {name: `System: ${snapshot.model.system.name}`})).toBeVisible();
  await canvas.locator('[data-record-ref="container:dashboard_browser"]').click();
  await expect(canvas.locator('.verification-branch-highlight')).not.toHaveCount(0);
  const fitsBranch = () => canvas.evaluate(element => {
    const pane = element.querySelector('.c1-canvas')!.getBoundingClientRect();
    return [...element.querySelectorAll('.verification-branch-highlight .verification-trace-card')].every(card => {
      const rect = card.getBoundingClientRect();
      return rect.left >= pane.left && rect.right <= pane.right && rect.top >= pane.top && rect.bottom <= pane.bottom;
    });
  });
  await expect.poll(fitsBranch).toBe(true);
  // The old delayed single-card reveal used to override the branch fit after 520ms.
  await page.waitForTimeout(800);
  expect(await fitsBranch()).toBe(true);
  await page.screenshot({path: test.info().outputPath('system-orbit.png')});
});
