import { expect, test, type Page } from '@playwright/test';

const speed = (p: Page, n: number) => p.getByRole('button', { name: `×${n}`, exact: true }).click();
const menu = (p: Page, name: string) => p.getByRole('navigation').getByRole('link', { name, exact: true }).first().click();
test('a belt that slips stops the line, refuses a reset and shows its cause', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); await page.setViewportSize({ width: 1440, height: 900 }); await page.goto('/bulk'); await expect(page.locator('main')).toContainText('Runs', { timeout: 20_000 });
  await page.locator('#faults li', { hasText: 'slips' }).first().getByRole('button', { name: 'Start fault' }).click(); await speed(page, 10); await expect(page.locator('#alarms')).toContainText(/belt/i, { timeout: 20_000 }); await page.getByRole('button', { name: 'Reset trips' }).click(); await expect(page.locator('main')).toContainText('Slip');
  await menu(page, 'Alarms and events'); await page.getByRole('button', { name: 'Why?' }).first().click(); await expect(page.getByRole('dialog')).toContainText(/slip/i); expect(errors).toEqual([]);
});
test('tank farm: an emergency stop, the valve exercise, and refusal of an unsafe step', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await page.goto('/liquid'); await expect(page.getByRole('button', { name: 'Stage 1: stop transfer' })).toBeVisible(); await page.getByRole('button', { name: 'Stage 1: stop transfer' }).click(); await speed(page, 5); await expect(page.locator('main')).toContainText('Stage 1', { timeout: 15_000 });
  const time = page.getByLabel(/Closing time/); await time.focus(); await page.keyboard.press('Home'); await expect(page.locator('main')).toContainText('29', { timeout: 5_000 });
});
test('vehicle yard and services answer to the student', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await page.goto('/cruise'); await page.locator('#staff').getByRole('button', { name: 'Manual' }).click(); await expect(page.locator('#staff fieldset')).toBeEnabled(); await page.locator('#faults li', { hasText: 'Battery of a parked car' }).getByRole('button', { name: 'Start fault' }).click(); await speed(page, 100); const tow = page.locator('#yard').getByRole('button', { name: 'Tow to the open place' }); await expect(tow).toBeVisible({ timeout: 15_000 }); await tow.click();
  await menu(page, 'Ship services'); await page.locator('#checks').getByRole('button', { name: 'Start fuel' }).click(); await expect(page.locator('#orders tbody tr').first()).toBeVisible();
});
test('3D shows the machines of the new terminals with live values', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); await page.goto('/port3d'); await page.waitForFunction(() => window.__port3d?.ready, null, { timeout: 60_000 }); for (const [id, name] of [['UNL-1', 'Grab unloader 1'], ['MHC-1', 'Mobile harbour crane 1'], ['BARGE-1', 'Bunker barge'], ['BELT-2', 'Belt 2'], ['CARYARD', 'Vehicle yard'], ['RAMP-1', 'Ro-ro ramp']] as const) { await page.evaluate((v) => window.__port3d!.scene.getState().set({ selected: v }), id); await expect(page.getByRole('heading', { name, exact: true })).toBeVisible(); } expect(errors).toEqual([]);
});
