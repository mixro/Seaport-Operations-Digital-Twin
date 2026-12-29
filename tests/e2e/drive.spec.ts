import { expect, test, type Page } from '@playwright/test';

const watch = (p: Page) => { const errors: string[] = []; p.on('pageerror', (e) => errors.push(e.message)); return errors; };
const open = async (p: Page, station: string, q = '?view=2d') => { await p.goto('/controls' + q); await p.getByRole('button', { name: 'Start: ' + station }).click({ timeout: 20_000 }); };
const KEYS: [string, string][] = [['Hoist up', 'ArrowUp'], ['Move the trolley forward', 'KeyW'], ['Move the trolley back', 'KeyS'], ['Travel left', 'KeyA'], ['Travel right', 'KeyD'], ['Lower to', 'ArrowDown']];
test('a student moves a container with the keyboard by following the hints, and the result is kept', async ({ page }) => {
  test.setTimeout(180_000); const errors = watch(page); await page.setViewportSize({ width: 1440, height: 900 }); await open(page, 'Quay crane'); const step = page.locator('[data-step]'), result = page.getByText('Accuracy (25%)'); await expect(step).toContainText('Hoist', { timeout: 30_000 }); let down = '';
  while (!(await result.isVisible())) { const s = (await step.count()) ? await step.textContent({ timeout: 2000 }).catch(() => '') : ''; const k = KEYS.find(([a]) => s?.startsWith(a))?.[1] ?? ''; if (k !== down) { if (down) await page.keyboard.up(down); if (k) await page.keyboard.down(k); down = k; } if (s && /the twist locks/.test(s)) { await page.keyboard.press('Space'); await page.waitForTimeout(400); } await page.waitForTimeout(60); }
  await expect(page.locator('#result')).toContainText('The container is where you put it'); await page.goto('/reports'); await page.getByLabel('Report').selectOption('exercises'); await expect(page.locator('#ex table')).toContainText('Quay crane'); expect(errors).toEqual([]);
});
test('the traffic desk answers a ship with a marker, and says whether it was right', async ({ page }) => {
  const errors = watch(page); await open(page, 'Traffic desk'); const send = page.getByRole('button', { name: 'Send message' }), check = page.getByRole('button', { name: 'Check my estimate' }); await expect(send.or(check)).toBeVisible({ timeout: 60_000 }); const tip = (await page.getByText('Advice:').locator('b').textContent())!; await page.getByRole('button', { name: tip, exact: true }).click(); if (await send.isVisible()) await page.getByRole('button', { name: 'Instruction', exact: true }).click(); await send.or(check).click(); await expect(page.getByText('Right', { exact: true }).first()).toBeVisible(); await expect(page.locator('main')).toContainText('Answered: 1 of 4'); expect(errors).toEqual([]);
});
test('a ship is steered to its berth with the tugs, and lies there afterwards', async ({ page }) => {
  test.setTimeout(180_000); const errors = watch(page); await page.setViewportSize({ width: 1440, height: 900 }); await open(page, 'Ship berthing'); await expect(page.locator('[data-step]')).toBeVisible({ timeout: 60_000 }); await page.getByRole('group', { name: 'Speed' }).getByRole('button', { name: '×10', exact: true }).click(); await page.keyboard.down('ArrowUp'); await expect(page.locator('#result')).toContainText('Accuracy', { timeout: 110_000 }); await page.keyboard.up('ArrowUp'); await page.getByRole('link', { name: 'See it in the twin' }).click(); await expect(page).toHaveURL(/calls/); expect(errors).toEqual([]);
});
test('a game controller hoists the load', async ({ page }) => {
  await page.addInitScript(() => { const g = { id: 'Test pad', connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 16 }, () => ({ value: 0, pressed: false })) }; Object.assign(window, { pad: g }); navigator.getGamepads = () => [g as unknown as Gamepad]; });
  const errors = watch(page); await open(page, 'Quay crane'); const height = page.getByText('Height above').locator('..').locator('b'), at = async () => parseFloat((await height.textContent())!); await expect(height).toContainText('m', { timeout: 40_000 }); const h = await at(); await page.evaluate(() => { (window as unknown as { pad: { axes: number[] } }).pad.axes[3] = -1; }); await expect.poll(at, { timeout: 15_000 }).toBeGreaterThan(h + 4); expect(errors).toEqual([]);
});
test.describe('phone', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } });
  test('two sticks move the load, and an upright phone is asked to turn', async ({ page }) => {
    const errors = watch(page); await open(page, 'Quay crane'); const stick = page.locator('[data-stick=r]'); await expect(stick).toBeVisible({ timeout: 40_000 }); const b = (await stick.boundingBox())!, height = page.getByText('Height above').locator('..').locator('b'), at = async () => parseFloat((await height.textContent())!); await expect(height).toContainText('m'); const h = await at();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x + b.width / 2, b.y + 14); await expect.poll(at, { timeout: 15_000 }).toBeGreaterThan(h + 4); await page.mouse.up(); await page.setViewportSize({ width: 390, height: 844 }); await expect(page.getByText('Please turn your phone')).toBeVisible(); await page.getByRole('button', { name: 'Continue this way' }).click(); await expect(stick).toBeVisible(); expect(errors).toEqual([]);
  });
  test('the 3D cabin opens on a phone', async ({ page }) => { test.setTimeout(150_000); const errors = watch(page); await open(page, 'Quay crane', ''); await page.waitForFunction(() => window.__port3d?.ready, null, { timeout: 100_000 }); await expect(page.locator('canvas')).toBeVisible(); expect(errors).toEqual([]); });
});
