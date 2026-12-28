import { expect, test, type Page } from '@playwright/test';

const speed = (p: Page, n: number) => p.getByRole('button', { name: `×${n}`, exact: true }).click();
const menu = (p: Page, name: string) => p.getByRole('navigation').getByRole('link', { name, exact: true }).first().click();
test('a grid failure shows the same chain on every page and in 3D', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); await page.setViewportSize({ width: 1440, height: 900 }); await page.goto('/power'); await speed(page, 300); await page.waitForTimeout(12_000); await speed(page, 1);
  await page.locator('#faults li', { hasText: 'Whole grid fails' }).getByRole('button', { name: 'Start fault' }).click(); await speed(page, 10);
  await expect(page.locator('header')).toContainText('Generators', { timeout: 30_000 }); await expect(page.locator('#alarms')).toContainText('Port runs on generators'); await expect(page.locator('#rescue')).toContainText('Free STS crane'); await expect(page.locator('#line')).toContainText('Normal, off');
  await menu(page, 'Ship and crane work'); await expect(page.locator('main')).toContainText('No power'); await menu(page, 'Alarms and events'); await page.getByRole('button', { name: 'Why?' }).first().click(); await expect(page.getByRole('dialog')).toContainText('Whole grid fails'); await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await menu(page, '3D port'); await page.waitForFunction(() => window.__port3d?.ready, null, { timeout: 60_000 }); await page.evaluate(() => window.__port3d!.scene.getState().set({ selected: 'SS-3' })); await expect(page.getByRole('heading', { name: 'Substation 3' })).toBeVisible(); expect(errors).toEqual([]);
});
test('ring exercise: indicators, isolation and supply from the other side', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await page.goto('/power'); const ring = page.locator('#ring'), sw = (id: string) => page.locator('#line').getByRole('button', { name: new RegExp(`^Ring switch ${id}:`) });
  await page.locator('#faults li', { hasText: 'Ring cable 3' }).getByRole('button', { name: 'Start fault' }).click(); await expect(ring).toContainText('1, 2, 3', { timeout: 15_000 }); await expect(sw('1A')).toHaveAccessibleName(/tripped/);
  for (const id of ['3A', '3B']) { await sw(id).click(); await expect(sw(id)).toHaveAccessibleName(/open/); } for (const id of ['1A', '5B']) { await sw(id).click(); await expect(sw(id)).toHaveAccessibleName(/closed/); }
  await expect(ring.locator('li').nth(5)).toHaveClass(/bg-accent-soft/); await page.locator('#line').getByRole('button', { name: /^Bus coupler/ }).click(); await expect(page.getByText('Set the switchgear to manual first')).toBeVisible();
});
