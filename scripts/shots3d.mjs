// node scripts/shots3d.mjs out width height scale "name|what|hour|weather|layers" ...   Pictures of the 3D view.
// A sixth part type:target:seconds starts a fault and waits, for example grid.fail:GRID:15.
// what: view=quay, cam=x,y,z,tx,ty,tz, mode=inside:POC, select=STS-3, mode=follow:@large or @working (a ship by kind or status). hour can be until:turning: it runs until a ship has that status. FULL=1 hides the frame of the app. Q sets the quality. N pages work side by side.
import { chromium } from '@playwright/test';
const [out, w, h, k, ...jobs] = process.argv.slice(2); const E = process.env;
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
await Promise.all(Array.from({ length: Math.min(+(E.N ?? 3), jobs.length) }, async () => {
  const c = await b.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +k, reducedMotion: 'reduce' }), p = await c.newPage(); let name = 'start';
  await p.addInitScript((v) => localStorage.setItem('meridian-3d', JSON.stringify({ state: { quality: v, views: [], map: true }, version: 0 })), E.Q ?? 'medium');
  p.on('pageerror', (e) => console.log(name, 'ERROR', e.message)); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver|THREE.Clock/.test(m.text()) && console.log(name, m.text().slice(0, 500)));
  await p.goto('http://localhost:4173/port3d'); await p.waitForFunction(() => window.__port3d?.ready, null, { timeout: 60000 }); const phone = +w < 1024;
  while (jobs.length) {
    let what, hour, weather, layers, fault; [name, what = '', hour, weather, layers = '', fault] = jobs.shift().split('|');
    if (hour?.startsWith('until:')) { const s = hour.slice(6); hour = ''; await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => x.textContent === '×100').click()); await p.waitForFunction((x) => window.__port3d.ships.some((q) => q.status === x), s, { timeout: 90000, polling: 50 }); await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => x.textContent === (window.shotSpeed ?? '×1')).click()); await p.waitForTimeout(1500); }
    if (hour || weather) { if (E.FULL && !(await p.getByRole('button', { name: 'Full view' }).isVisible())) await p.locator('div[role=application]').getByLabel('Close').click(); await p.locator('button:visible', { hasText: /^Layers$/ }).first().click(); if (weather) { await p.getByLabel('Change the weather').selectOption(weather); await p.getByRole('button', { name: '×300' }).click(); await p.waitForTimeout(5000); } if (hour) { await p.getByRole('button', { name: hour + ':00', exact: true }).click(); await p.waitForFunction((x) => document.querySelector('header b')?.textContent?.startsWith(x), hour, { timeout: 60000 }); } await p.getByRole('button', { name: '×1', exact: true }).click(); await p.waitForTimeout(2500); }
    if (fault) { const [type, target, secs = '20'] = fault.split(':'); await p.evaluate(([type, target]) => window.__port3d.run(target, 'fault.inject', { type }), [type, target]); await p.waitForTimeout(+secs * 1000); }
    if (E.FULL || phone) { const f = p.getByRole('button', { name: 'Full view' }); if (E.FULL && await f.isVisible()) await f.click(); const x = p.getByLabel('Panel', { exact: true }).getByLabel('Close'); if (await x.isVisible()) await x.click(); }
    await p.evaluate(([what, layers]) => { const s = window.__port3d.scene.getState(); let [k, v = ''] = what.split('='); v = v.replace(/@(\w+)/, (_, q) => window.__port3d.ships.find((x) => x.kind === q || x.status === q)?.id ?? (window.__port3d.ships.find((x) => !x.moor) ?? {}).id); s.set({ selected: null, layers: Object.fromEntries(Object.keys(s.layers).map((l) => [l, l === 'labels' ? !layers.includes('nolabels') : layers.split(',').includes(l)])) }); if (k === 'cam') s.fly({ cam: v.split(',').map(Number) }); else if (k === 'mode') s.set({ mode: v.split(':')[0], place: v.split(':')[1] ?? '' }); else if (k === 'select') { s.fly({ asset: v }); s.set({ selected: v }); } }, [what, layers]);
    if (what.startsWith('view=')) await p.evaluate(() => window.__port3d.scene.getState().set({ mode: 'orbit' })); if (what.startsWith('view=')) await p.getByLabel('Go to…').selectOption(what.slice(5));
    const n = await p.evaluate(() => window.__port3d.frames); await p.waitForFunction((n) => window.__port3d.frames > n + 7, n, { timeout: 60000 });
    await p.screenshot({ path: `${out}/${name}.png` }); const q = await p.evaluate(() => window.__port3d); console.log(name, q.calls, 'draw calls', q.geometries, 'geometries', q.textures, 'textures');
  }
}));
await b.close();
