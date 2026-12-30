import { expect, test, type Page } from '@playwright/test';

test.use({ reducedMotion: 'reduce' } as object);
const ready = async (p: Page, url = '/port3d') => { await p.goto(url); await p.waitForFunction(() => window.__port3d?.ready, null, { timeout: 60_000 }); };
const info = (p: Page) => p.evaluate(() => ({ calls: window.__port3d!.calls, geometries: window.__port3d!.geometries, textures: window.__port3d!.textures, frames: window.__port3d!.frames }));
const frames = async (p: Page, n: number) => { const f = (await info(p)).frames; await p.waitForFunction((x) => window.__port3d!.frames >= x, f + n, { timeout: 60_000 }); };

test('3D: a full yard stays under 300 draw calls in every view and mode', async ({ page }) => {
  test.setTimeout(150_000); const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.setViewportSize({ width: 800, height: 600 }); await ready(page);
  for (const v of ['port', 'quay', 'yard', 'bulk', 'liquid', 'cruise', 'entrance', 'channel', 'landside']) { await page.getByLabel('Go to…').selectOption(v); await frames(page, 3); expect((await info(page)).calls, v).toBeLessThan(300); }
  for (const m of ['Walk', 'Control tower', 'Crane cabin', 'Inside', 'Under water']) { await page.getByRole('button', { name: m, exact: true }).click(); await frames(page, 3); expect((await info(page)).calls, m).toBeLessThan(300); }
  expect(errors).toEqual([]);
});
test('3D: opening and leaving ten times leaves nothing behind', async ({ page }) => {
  test.setTimeout(170_000); await page.setViewportSize({ width: 700, height: 500 }); await page.addInitScript(() => localStorage.setItem('meridian-3d', JSON.stringify({ state: { quality: 'low', views: [], map: false }, version: 0 })));
  await ready(page); await frames(page, 2); const first = await info(page); const c = await page.context().newCDPSession(page);
  const heap = async () => { await c.send('HeapProfiler.collectGarbage'); return ((await c.send('Runtime.getHeapUsage')) as { usedSize: number }).usedSize / 1e6; };
  const go = async (to: string) => { await page.evaluate((x) => { (document.querySelector(`nav a[href="${x}"]`) as HTMLElement).click(); }, to); };
  let base = 0;
  for (let i = 0; i < 10; i++) { await go('/trends'); await expect(page.getByRole('heading', { name: 'Trends' }).first()).toBeVisible({ timeout: 30_000 }); if (i === 2) base = await heap(); await go('/port3d'); await page.waitForFunction(() => window.__port3d?.ready, null, { timeout: 60_000 }); await frames(page, 2); }
  const last = await info(page); expect(last.geometries).toBeLessThanOrEqual(first.geometries + 2); expect(last.textures).toBeLessThanOrEqual(first.textures + 1);
  await go('/trends'); await page.waitForTimeout(500); const end = await heap(); console.log(`heap after 3 visits ${base.toFixed(0)} MB, after 10 visits ${end.toFixed(0)} MB`); expect(end - base).toBeLessThan(40);
});
test('3D: find a crane by keyboard, read its panel, open its page and share the view', async ({ page }) => {
  await ready(page); await page.getByRole('button', { name: 'Find', exact: true }).last().click(); await page.getByRole('searchbox').fill('water tank'); await page.keyboard.press('Tab'); 
  await page.getByRole('searchbox').fill('WTR-B'); await page.locator('aside li button').first().press('Enter');
  await expect(page.locator('aside').getByRole('heading', { name: 'Water pump house' })).toBeVisible(); await expect(page.locator('aside')).toContainText('Network pressure');
  await page.locator('aside').getByRole('link', { name: 'Water and building services' }).click(); await expect(page).toHaveURL(/\/water$/);
  await ready(page, '/port3d?mode=inside&place=SS-M&select=STS-2'); await expect(page.getByRole('button', { name: 'Inside', exact: true })).toHaveAttribute('aria-pressed', 'true'); await expect(page.locator('aside').getByRole('heading', { name: 'STS crane 2' })).toBeVisible();
});
test('3D: a click on a crane selects it', async ({ page }) => {
  await ready(page, '/port3d?cam=322,-190,40,322,20,38'); await frames(page, 3); const b = (await page.locator('canvas').boundingBox())!;
  await page.locator('canvas').click({ position: { x: b.width / 2, y: b.height / 2 } }); await expect(page.locator('aside').getByRole('heading', { name: 'STS crane 4' })).toBeVisible();
});
