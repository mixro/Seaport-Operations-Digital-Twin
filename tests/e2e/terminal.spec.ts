import { expect, test, type Page } from '@playwright/test';

const speed = (p: Page, n: number) => p.getByRole('button', { name: `×${n}`, exact: true }).click();
test('one container is followed from the ship into the yard, and shown in 3D', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); await page.goto('/yard'); const box = page.locator('#follow'); await box.getByRole('button', { name: 'Take the next one off the ship' }).click(); await expect(box).toContainText('On board'); await speed(page, 300);
  for (const text of ['On the hook of STS crane', 'On Terminal tractor', 'In block']) await expect(box.locator('ol')).toContainText(text, { timeout: 60_000 });
  await speed(page, 1); await box.getByRole('button', { name: 'See it in 3D' }).click(); await page.waitForFunction(() => window.__port3d?.ready, null, { timeout: 60_000 }); await expect(page.getByRole('complementary', { name: 'Panel' }).or(page.locator('h2').filter({ hasText: /^[A-Z]{4} \d{6}/ })).first()).toBeVisible(); expect(errors).toEqual([]);
});
test('a stuck spreader is freed in five steps', async ({ page }) => {
  await page.goto('/cranes'); await page.locator('#crane, section').getByRole('button', { name: '4', exact: true }).first().click(); await page.locator('#faults li', { hasText: 'stuck' }).filter({ hasText: 'STS crane 4' }).getByRole('button', { name: 'Start fault' }).click(); await speed(page, 20);
  const help = page.getByRole('heading', { name: 'Recovery of a stuck spreader' }); await expect(help).toBeVisible({ timeout: 60_000 }); await speed(page, 1); await page.getByRole('button', { name: '4. Release by hand' }).click(); await expect(page.getByText('Stop the crane first.').first()).toBeVisible();
  for (const s of ['1. Stop', '2. Clear', '3. Hold', '4. Release']) await page.getByRole('button', { name: s }).click(); await page.locator('#faults').getByRole('button', { name: /Repair/ }).first().click(); await page.getByRole('button', { name: '5. Test' }).click(); await expect(help).toBeHidden();
});
test('the gate takes orders and every container is counted', async ({ page }) => {
  await page.goto('/gate'); const lanes = page.getByLabel(/Entry lanes open/); await lanes.focus(); await page.keyboard.press('ArrowRight'); await expect(page.locator('#ctrl')).toContainText('7'); await speed(page, 300); await page.waitForTimeout(8000); await expect(page.locator('#flows')).toContainText('The count is right.'); await expect(page.locator('#rail')).toContainText('Train', { timeout: 60_000 });
});
