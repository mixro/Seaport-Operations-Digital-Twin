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
