import { expect, test } from '@playwright/test';
import { PAGES, pathOf } from '../../src/ui/nav';

for (const width of [390, 768, 1440]) for (const id of PAGES) {
  test(`${id} at ${width} px`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.setViewportSize({ width, height: width < 500 ? 844 : 900 });
    await page.goto(pathOf(id));
    await expect(page.locator('main h1').first()).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(400);
    const m = await page.evaluate(() => {
      const main = document.querySelector('main')!, d = document.documentElement;
      const wide = [...main.querySelectorAll('*')].filter((e) => { const r = e.getBoundingClientRect(); if (r.width === 0 || r.right <= innerWidth + 1) return false; for (let p = e.parentElement; p && p !== main; p = p.parentElement) if (['auto', 'scroll', 'hidden'].includes(getComputedStyle(p).overflowX)) return false; return true; }).length;
      return { side: d.scrollWidth - innerWidth, tall: d.scrollHeight - innerHeight, wide };
    });
    expect(m).toEqual({ side: 0, tall: 0, wide: 0 }); expect(errors).toEqual([]);
  });
}
test('a fault, its alarm and the Why chain', async ({ page }) => {
  await page.goto('/water');
  await page.getByRole('button', { name: '×20', exact: true }).click();
  for (const pump of ['Water pump 1', 'Water pump 2']) await page.locator('#faults li', { hasText: pump }).getByRole('button', { name: 'Start fault' }).click();
  const why = page.locator('#alarms').getByRole('button', { name: 'Why?' }).first();
  await why.click({ timeout: 30_000 });
  await expect(page.getByRole('dialog')).toContainText('Pump motor trip');
});
test('the clock reaches ×300 and skips to high water', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '×300' }).click();
  const read = () => page.locator('header b').first().innerText();
  const min = (s: string) => { const [h, m] = s.split(':').map(Number); return h! * 60 + m!; };
  await page.waitForTimeout(500); const a = min(await read()); await page.waitForTimeout(4000); const b = min(await read());
  expect(b - a).toBeGreaterThan(16); expect(b - a).toBeLessThan(26);
});
test.describe('phone', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test('the bars fit, the state of the port opens, and the contents lead to a section', async ({ page }) => {
    await page.goto('/power'); const bar = page.getByRole('toolbar', { name: 'Speed' }); await expect(bar).toBeVisible({ timeout: 20_000 });
    for (const w of [360, 390, 430]) { await page.setViewportSize({ width: w, height: 844 }); expect(await bar.evaluate((e) => e.scrollWidth - e.clientWidth), `bar at ${w}`).toBeLessThanOrEqual(1); }
    await bar.getByLabel('Speed').selectOption('20'); await expect(bar.getByLabel('Speed')).toHaveValue('20');
    await page.getByRole('button', { name: /Mon 15 Mar/ }).click(); await expect(page.getByRole('region', { name: 'The port now' })).toContainText('Visibility'); await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Collapse all' }).waitFor({ state: 'hidden' }); await page.getByRole('button', { name: 'On this page' }).click(); await page.getByRole('dialog').getByRole('button', { name: /Faults to try/ }).click();
    await expect(page.locator('#faults h2')).toBeInViewport(); const all = page.locator('#faults').getByRole('button', { name: /^Show all/ }), rows = page.locator('#faults li'), n = await rows.count(); await all.click(); expect(await rows.count()).toBeGreaterThan(n);
  });
  test('a wide drawing in full view is turned, and a finger moves it the right way', async ({ page }) => {
    await page.goto('/power'); await page.getByRole('button', { name: 'Full view' }).first().click({ timeout: 20_000 }); const box = page.getByRole('dialog'), svg = box.locator('svg[role=group]'), r = (await svg.boundingBox())!; expect(r.height).toBeGreaterThan(r.width);
    await box.getByRole('button', { name: 'Zoom in' }).click(); await box.getByRole('button', { name: 'Zoom in' }).click(); const at = async () => (await svg.getAttribute('viewBox'))!.split(' ').map(Number), a = await at();
    await page.mouse.move(200, 500); await page.mouse.down(); await page.mouse.move(200, 400, { steps: 4 }); await page.mouse.up(); const b = await at(); expect(b[0]!).toBeGreaterThan(a[0]! + 20); expect(Math.abs(b[1]! - a[1]!)).toBeLessThan(2); // up on the screen is left in the drawing
    await box.getByRole('button', { name: 'Close', exact: true }).click(); await expect(box).toBeHidden();
  });
});
