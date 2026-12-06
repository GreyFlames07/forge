import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';

// Real local Vite/Python services and persisted ticket files; no intercepted requests.
test('AC1 surrounding whitespace preserves ticket results, input, status and both views', async ({ page }, info) => {
  const revision = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const dirty = execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim();
  await info.attach('local-source', { body: JSON.stringify({ revision, dirty, environment: 'isolated-local', dependencies: 'Vite, Python Forge API, repository ticket files', substitutes: [] }), contentType: 'application/json' });
  await page.goto('/?page=Project%20management');
  await page.getByRole('button',{name:'Board',exact:true}).click();
  const list = page.getByRole('region', { name: 'Ticket list', exact: true });
  const search = page.getByRole('searchbox', { name: 'Search tickets' });
  await expect(list.locator('li button').first()).toBeVisible();
  await page.getByRole('combobox', { name: 'Status', exact: true }).click();
  await page.getByRole('option', { name: 'ready', exact: true }).click();
  for (const view of ['Board', 'List']) {
    await page.getByRole('button', { name: view, exact: true }).click();
    for (const query of ['WORK-ee64733e', 'Ignore surrounding whitespace', '']) {
      await search.fill(query);
      await expect(list.getByText('Ignore surrounding whitespace in ticket search', { exact: true })).toBeVisible();
      const expected = await list.locator('li button').allTextContents();
      expect(expected.length).toBeGreaterThan(0);
      for (const padded of [`  ${query}`, `${query}  `, `  ${query}  `]) {
        await search.fill(padded);
        await expect(search).toHaveValue(padded);
        await expect(list.locator('li button')).toHaveText(expected);
        await expect(page.getByRole('combobox', { name: 'Status', exact: true })).toHaveText('ready');
        await expect(page.getByRole('button', { name: view, exact: true })).toHaveAttribute('aria-pressed', 'true');
      }
    }
  }
  await page.screenshot({ path: info.outputPath('whitespace-search.png'), fullPage: true });
});
