// node scripts/shots.mjs out width height scale path[=name][@dark] ...   Runs against vite preview on port 4173.
import { chromium } from '@playwright/test';
const [out, w, h, k, ...paths] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
await Promise.all(paths.map(async (raw) => {
  const dark = raw.endsWith('@dark'), [, path, name] = /^(\S*?(?:\?tab=\w+)?)(?:=(\w+))?$/.exec(raw.replace('@dark', ''));
  const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +k, colorScheme: dark ? 'dark' : 'light' });
  p.on('pageerror', (e) => console.log(path, 'ERROR', e.message)); p.on('console', (m) => m.type() === 'error' && console.log(path, m.text()));
  await p.goto('http://localhost:4173' + path); await p.waitForSelector('main h1', { timeout: 30000 });
  // FAULT: text of a fault on the page, started before the time runs.
  if (process.env.FAULT) await p.locator('li', { hasText: process.env.FAULT }).last().getByRole('button').click();
  if (process.env.WARM) { await p.getByRole('button', { name: '×300' }).click(); await p.waitForTimeout(+process.env.WARM); await p.getByRole('button', { name: '×1', exact: true }).click(); }
  await p.waitForTimeout(+(process.env.WAIT ?? 700));
  await p.locator('main h1').scrollIntoViewIfNeeded(); await p.waitForTimeout(100);
  await p.screenshot({ path: `${out}/${name ?? (path.slice(1).replace(/\W/g, '_') || 'home')}.png` });
}));
await b.close();
