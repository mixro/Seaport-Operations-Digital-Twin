import { expect, test, type Page } from '@playwright/test';
import { SHIPS } from '../../src/seed/ships';

const shipName = (id: string) => SHIPS.get(id)!.name;

const speed = (p: Page, n: number) => p.getByRole('button', { name: `×${n}`, exact: true }).click();
test('a ship is followed from the channel to the berth', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/vts'); const log = page.locator('#log');
  await speed(page, 300); // one ship is in the channel when the run starts
  for (const text of ['turns in the basin', 'moves to the berth', 'touches the berth', 'Cargo work starts']) await expect(log).toContainText(text, { timeout: 40_000 });
  await speed(page, 1); expect(errors).toEqual([]);
});
test('the berth plan refuses a time before the ship arrives, and accepts a later one', async ({ page }) => {
  await page.goto('/calls'); const row = page.locator('#ships tbody tr', { hasText: 'Announced' }).first(); await row.getByRole('button').click();
  await page.getByRole('button', { name: '6 h earlier' }).click(); await expect(page.locator('[role=alert], [role=status]').filter({ hasText: /cannot be there so early|taken|tide/ }).first()).toBeVisible();
  await page.getByRole('button', { name: '6 h later' }).click(); await expect(page.getByRole('button', { name: /Fixed by hand/ })).toBeVisible();
});
test('a lost engine blocks the channel and Why? names it', async ({ page }) => {
  await page.goto('/vts'); await page.locator('#faults').getByRole('button', { name: 'Start fault' }).first().click(); await speed(page, 300);
  const alarm = page.locator('#alarms li', { hasText: 'Ship stuck' }); await expect(alarm).toBeVisible({ timeout: 30_000 }); await expect(page.locator('header')).toContainText('Closed');
  await alarm.getByRole('button', { name: 'Why?' }).click(); await expect(page.getByRole('dialog')).toContainText('Next ship in the channel loses its engine');
});
test('one full port call: a feeder ship comes from sea, works at its berth and leaves', async ({ page }) => {
  test.setTimeout(240_000); const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); await page.goto('/vts'); await expect(page.locator('#log')).toBeVisible();
  const name = shipName('SHIP-23'), steps = ['comes in from sea', 'enters the channel', 'turns in the basin', 'moves to the berth', 'touches the berth', `Cargo work starts on ${name}`, `Cargo work ends on ${name}`, 'is ready to sail', 'leaves the berth', 'goes out to sea', 'has left the port area'], seen: string[] = [];
  // The log keeps only its newest lines, so it is read after each hour of the port.
  const skip = page.getByRole('combobox', { name: 'Skip to' }), clock = page.locator('header b').first(); await page.getByRole('button', { name: 'Pause' }).click();
  for (let h = 0; h < 72 && !seen.includes(steps.at(-1)!); h++) { const was = await clock.textContent(); await skip.selectOption({ label: '+1 h' }); await expect(clock).not.toHaveText(was!); await expect(skip).toBeVisible({ timeout: 30_000 }); for (const l of (await page.locator('#log').innerText()).split('\n')) if (l.includes(name)) for (const x of steps) if (l.includes(x) && !seen.includes(x)) seen.push(x); }
  expect(steps.filter((s) => !seen.includes(s))).toEqual([]); expect(errors).toEqual([]);
});
