import { existsSync, readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { NAV, pathOf } from '../../src/ui/nav';

/** Its own small server, because "without internet" here means that the server is really gone. */
test.use({ serviceWorkers: 'allow' });
const TYPE: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
let server: Server, url = '', version = '';
test.beforeEach(async () => {
  version = '';
  server = createServer((q, r) => {
    const path = new URL(q.url!, 'http://x').pathname; if (path === '/index.html') { r.writeHead(301, { location: '/' }).end(); return; } // as some hosts do
    const f = path !== '/' && existsSync('dist' + path) ? 'dist' + path : 'dist/index.html'; r.writeHead(200, { 'content-type': TYPE[extname(f)] ?? 'text/plain' }); r.end(path === '/sw.js' ? readFileSync(f, 'utf8').replace("'seaport-", `'seaport-${version}`) : readFileSync(f));
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok)); url = `http://localhost:${(server.address() as AddressInfo).port}`;
});
const stop = () => new Promise<void>((ok) => { if (!server.listening) return ok(); server.close(() => ok()); server.closeAllConnections(); });
test.afterEach(stop);
const saved = async (p: Page) => { await p.goto(url); await expect(p.getByText('now works without internet')).toBeVisible({ timeout: 30_000 }); };

test('after one visit every page opens without internet, and the port runs', async ({ page }) => {
  test.setTimeout(180_000); const errors: string[] = []; await page.setViewportSize({ width: 390, height: 844 });
  await saved(page); await stop(); page.on('pageerror', (e) => errors.push(e.message)); page.on('requestfailed', (q) => errors.push(q.url()));
  for (const id of NAV.flatMap((g) => g.pages)) { await page.goto(url + pathOf(id)); await expect(page.locator('main h1, main h2').first(), id).toBeAttached({ timeout: 30_000 }); if (id === 'port3d') await expect(page.locator('main canvas').first()).toBeVisible({ timeout: 40_000 }); }
  await page.goto(url + '/simulation'); await page.locator('#pick li').getByRole('button', { name: /^Fog in the entrance/ }).click(); await page.getByRole('button', { name: 'Start this scenario' }).click(); await expect(page).toHaveURL(/tab=run/, { timeout: 20_000 });
  await page.goto(url + '/admin'); await expect(page.locator('#install')).toContainText('The whole app is saved'); expect(errors).toEqual([]);
});
test('a new version waits until the user agrees', async ({ page }) => {
  await saved(page); const names = () => page.evaluate(() => caches.keys()); const ask = page.getByText('A new version is ready.');
  for (const v of ['b', 'c']) { version = v; await page.evaluate(() => { (window as { old?: boolean }).old = true; return navigator.serviceWorker.getRegistration().then((r) => r!.update()).then(() => undefined); }); await expect(ask).toBeVisible({ timeout: 20_000 }); expect(await page.evaluate(() => (window as { old?: boolean }).old)).toBe(true);
    await page.getByRole('button', { name: 'Update now' }).click(); await expect.poll(() => page.evaluate(() => (window as { old?: boolean }).old).catch(() => true), { timeout: 20_000 }).toBeUndefined(); await expect(page.locator('main h1')).toBeVisible({ timeout: 20_000 }); await expect(ask).toBeHidden(); }
  await expect.poll(async () => (await names()).length).toBe(2);
});
test('a browser with the first script of the app moves to the new one', async ({ page }) => {
  await page.goto(url); await page.evaluate(async () => { for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); for (const n of await caches.keys()) await caches.delete(n); await (await caches.open('meridian-v1')).put('/index.html', new Response('old', { headers: { 'content-type': 'text/html' } })); });
  await page.goto(url + '/alarms'); await expect.poll(() => page.evaluate(() => caches.keys().then((k) => k.some((n) => n.startsWith('seaport-')))), { timeout: 20_000 }).toBe(true); await stop(); await page.goto(url + '/alarms'); await expect(page.locator('main h1')).toBeVisible({ timeout: 20_000 });
});
test('the browser accepts the app as installable', async ({ page }) => {
  await saved(page); const c = await page.context().newCDPSession(page); const m = await c.send('Page.getAppManifest'); expect(m.errors).toEqual([]);
  const own = (await c.send('Page.getInstallabilityErrors')).installabilityErrors.map((e) => e.errorId).filter((e) => e !== 'in-incognito'); expect(own).toEqual([]);
  for (const i of [...(JSON.parse(m.data!) as { icons: { src: string }[] }).icons.map((x) => x.src), '/apple-touch-icon.png']) expect((await page.request.get(url + i)).headers()['content-type'], i).toBe('image/png');
});
test.describe('on an iPhone', () => {
  test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('the first page shows how to install, until it is closed', async ({ page }) => {
    await page.goto(url); await page.getByText('Show me how').click(); await expect(page.getByText('Choose Add to Home Screen')).toBeVisible(); await page.screenshot({ path: 'test-results/iphone-hint.png' });
    await page.getByRole('region', { name: 'Install SeaPort' }).getByRole('button', { name: 'Close' }).click(); await page.reload(); await expect(page.locator('main h1')).toBeVisible(); await expect(page.getByText('Show me how')).toBeHidden();
  });
});
