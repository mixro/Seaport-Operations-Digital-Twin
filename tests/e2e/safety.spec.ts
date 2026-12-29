import { expect, test, type Page } from '@playwright/test';

const speed = (p: Page, n: number) => p.getByRole('button', { name: `×${n}`, exact: true }).click();
const begin = (p: Page, text: string) => p.locator('#faults li', { hasText: text }).first().getByRole('button', { name: 'Start fault' }).click();
test('a tank fire: the table fills, teams leave, the alarm names its cause', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); await page.setViewportSize({ width: 1440, height: 900 }); await page.goto('/fire'); await expect(page.locator('#now')).toBeVisible({ timeout: 20_000 }); await begin(page, 'Fire on the roof of tank 3'); await speed(page, 10); await expect(page.locator('#now')).toContainText('Tank fire', { timeout: 20_000 }); for (const li of await page.locator('#alarms li').all()) await expect(li).toContainText('simulated'); await expect(page.locator('#alarms')).toContainText('Fire reported', { timeout: 20_000 }); await expect(page.locator('#teams')).toContainText(/drives|works|at work|on the way/i, { timeout: 30_000 });
  await page.locator('#alarms').getByRole('button', { name: 'Why?' }).first().click(); await expect(page.getByRole('dialog')).toContainText(/tank/i); expect(errors).toEqual([]);
});
test('oil, storm and nature have their own tabs, and each opens by its link', async ({ page }) => { for (const [tab, text] of [['oil', /boom/i], ['storm', /wind/i], ['nature', /oxygen/i]] as const) { await page.goto('/fire?tab=' + tab); await expect(page.locator('main')).toContainText(text, { timeout: 20_000 }); } for (const [tab, text] of [['drain', /outfall/i], ['sewage', /oxygen/i]] as const) { await page.goto('/water?tab=' + tab); await expect(page.locator('main')).toContainText(text, { timeout: 20_000 }); } });
test('security steps go in order by hand', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await page.goto('/security'); await page.getByRole('button', { name: 'Manual' }).first().click(); await begin(page, 'Door forced open'); await speed(page, 5); const go = page.locator('#events').getByRole('button', { name: /^Next step/ }); await expect(go).toContainText('Look at the camera', { timeout: 20_000 }); await go.click(); await expect(go).toContainText('Send a team', { timeout: 20_000 }); await go.click(); await expect(go).toContainText('Check on the spot', { timeout: 60_000 });
});
test('3D shows the new equipment, and a fire can be watched there', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); await page.goto('/port3d'); await page.waitForFunction(() => window.__port3d?.ready, null, { timeout: 60_000 });
  for (const [id, name] of [['FIRE-1', 'Fire engine 1'], ['DRG-1', 'Dredger'], ['REEDS', 'Reed bed'], ['SEP', 'Oil separator'], ['DR-1', 'Yard, west part']] as const) { await page.evaluate((v) => window.__port3d!.scene.getState().set({ selected: v }), id); await expect(page.getByRole('heading', { name, exact: true })).toBeVisible(); } expect(errors).toEqual([]);
});
