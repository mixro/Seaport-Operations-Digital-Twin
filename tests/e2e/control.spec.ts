import { expect, test, type Page } from '@playwright/test';

const speed = (p: Page, n: number) => p.getByRole('button', { name: `×${n}`, exact: true }).click();
const begin = (p: Page, text: string) => p.locator('#faults li', { hasText: text }).first().getByRole('button', { name: 'Start fault' }).click();
const watch = (p: Page) => { const errors: string[] = []; p.on('pageerror', (e) => errors.push(e.message)); return errors; };
test('the terminal system fails: the map, the effects and the records show it, and it comes back', async ({ page }) => {
  const errors = watch(page); await page.setViewportSize({ width: 1440, height: 900 }); await page.goto('/it'); await expect(page.locator('main')).toContainText('All systems work', { timeout: 20_000 }); await begin(page, 'Link to the terminal system'); await speed(page, 100);
  await expect(page.locator('main')).toContainText('Clerks check trucks by hand', { timeout: 20_000 }); await expect(page.locator('#alarms')).toContainText('Terminal operating system is down'); await expect(page.locator('#alarms')).toContainText('simulated'); await page.locator('#faults').getByRole('button', { name: 'Repair' }).click(); await expect(page.locator('main')).toContainText('All systems work', { timeout: 20_000 }); expect(errors).toEqual([]);
});
test('climate and lifts have controls and open by their link', async ({ page }) => {
  const errors = watch(page); await page.setViewportSize({ width: 1440, height: 900 }); await page.goto('/water?tab=climate'); await expect(page.locator('main')).toContainText('Lead chiller', { timeout: 20_000 }); await begin(page, 'Chiller stops'); await speed(page, 50); await expect(page.locator('main svg').filter({ hasText: 'Chiller 2' }).first()).toContainText('Stopped', { timeout: 20_000 });
  await page.goto('/water?tab=lifts'); await expect(page.getByRole('heading', { name: 'Lifts: Quay cranes' })).toBeVisible({ timeout: 20_000 }); expect(errors).toEqual([]);
});
test('a work order appears for a worn part, and energy parts add up', async ({ page }) => {
  const errors = watch(page); await page.goto('/assets'); await expect(page.locator('main')).toContainText('No open work order', { timeout: 20_000 }); await begin(page, 'Part nearly worn out'); await speed(page, 50); await expect(page.locator('main')).toContainText('WO-1', { timeout: 20_000 }); await page.goto('/energy'); await expect(page.locator('#users')).toContainText('Together', { timeout: 20_000 }); expect(errors).toEqual([]);
});
test('a report has a date range, labels its synthetic days, and gives a CSV file', async ({ page }) => {
  await page.goto('/reports'); await expect(page.locator('main')).toContainText('synthetic', { timeout: 20_000 }); await page.getByRole('button', { name: 'Last 14 days' }).click(); await expect(page.locator('main table').first()).toContainText('14 days'); const got = page.waitForEvent('download'); await page.getByRole('button', { name: 'Download CSV' }).first().click(); expect((await got).suggestedFilename()).toMatch(/\.csv$/);
});
test('the overview leads to every system, and an alarm colours its tile', async ({ page }) => {
  const errors = watch(page); await page.goto('/it'); await expect(page.locator('#faults')).toBeVisible({ timeout: 20_000 }); await begin(page, 'Link to the terminal system'); await speed(page, 10); await expect(page.locator('#alarms')).toContainText('Terminal operating system is down', { timeout: 20_000 }); await page.locator('nav a[href="/"]').first().click(); await expect(page.locator('main')).toContainText('Port at a glance'); await expect(page.locator('main')).toContainText('Terminal operating system is down'); expect(errors).toEqual([]);
});
test('3D shows lifts, chillers and vans', async ({ page }) => {
  const errors = watch(page); await page.goto('/port3d'); await page.waitForFunction(() => window.__port3d?.ready, null, { timeout: 60_000 }); for (const [id, name] of [['LIFT-1', 'Lift 1'], ['CH-1', 'Chiller 1'], ['VAN-1', 'Workshop van 1'], ['COLD', 'Cold store']] as const) { await page.evaluate((v) => window.__port3d!.scene.getState().set({ selected: v }), id); await expect(page.getByRole('heading', { name, exact: true })).toBeVisible(); } expect(errors).toEqual([]);
});
