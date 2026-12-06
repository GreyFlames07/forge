import { expect, test } from '@playwright/test';

// Uses the real local dashboard API and existing ticket files without modifying them.
test('AC1 clear search restores local tickets with mouse and keyboard', async ({ page }, info) => {
  await page.goto('/?page=Project%20management');
  await page.getByRole('button',{name:'Board',exact:true}).click();
  const list = page.getByRole('region', { name: 'Ticket list', exact: true });
  const search = page.getByRole('searchbox', { name: 'Search tickets' });
  const clear = page.getByRole('button', { name: 'Clear search', exact: true });
  await expect(list.locator('li button').first()).toBeVisible();
  await expect(clear).toHaveCount(0);
  for (const view of ['Board', 'List']) {
    await page.getByRole('button', { name: view, exact: true }).click();
    const count = await list.locator('li button').count();
    expect(count).toBeGreaterThan(0);
    await search.fill('no-matching-ticket-WORK-e5c24672');
    await expect(page.getByText('No tickets match these filters.')).toBeVisible();
    await expect(clear).toBeVisible();
    if (view === 'Board') {
      await clear.click();
    } else {
      await search.press('Tab');
      await expect(clear).toBeFocused();
      await clear.press('Enter');
    }
    await expect(search).toHaveValue('');
    await expect(clear).toHaveCount(0);
    await expect(list.locator('li button')).toHaveCount(count);
    await expect(list.locator('li button').first()).toBeVisible();
  }
  await page.screenshot({ path: info.outputPath('cleared-search.png'), fullPage: true });
});
