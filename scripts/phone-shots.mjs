// node scripts/phone-shots.mjs out width height [path ...]   Whole pages and first screens as a phone shows them. DPR, DARK, WAIT and FIRST (first screen only) are read from the environment. Runs against vite preview on port 4173.
import { chromium } from '@playwright/test';
const [out, w, h, ...raw] = process.argv.slice(2);
const ALL = ['/', '/port3d', '/alarms', '/trends', '/weather', '/calls', '/vts', '/pilotage', '/channel', '/cranes', '/yard', '/gate', '/bulk', '/liquid', '/cruise', '/services', '/fire', '/security', '/it', '/energy', '/assets', '/reports', '/controls', '/power', '/water', '/learning', '/simulation', '/admin'];
const list = (raw.length ? raw : ALL).map((path) => ({ path, name: path.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '') || 'overview' }));
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const one = async ({ path, name }) => {
  const c = await b.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +(process.env.DPR ?? 1), isMobile: true, hasTouch: true, colorScheme: process.env.DARK ? 'dark' : 'light' }), p = await c.newPage();
  p.on('pageerror', (e) => console.log(path, 'ERROR', e.message));
  await p.goto('http://localhost:4173' + path); await p.waitForSelector('main h1', { timeout: 60000, state: 'attached' }); await p.waitForTimeout(+(process.env.WAIT ?? 1500));
  // What is wider than its place, too small to touch, or cut off.
  const bad = await p.evaluate(() => { const m = document.querySelector('main'), r = []; const W = innerWidth;
    if (m.scrollWidth > m.clientWidth) r.push(`main ${m.scrollWidth}>${m.clientWidth}`);
    for (const e of m.querySelectorAll('*')) { const s = getComputedStyle(e), q = e.getBoundingClientRect(); if (!q.width || e.closest('svg') && e.tagName !== 'svg') continue; const inScroll = e.closest('[class*=overflow-]') !== m;
      if (q.right > W + 1 && !inScroll) r.push(`out ${e.tagName} ${(e.textContent ?? '').slice(0, 30)}`);
      if (/(auto|scroll)/.test(s.overflowX) && e !== m && e.scrollWidth > e.clientWidth + 2) r.push(`slide ${e.scrollWidth}>${e.clientWidth} ${e.tagName}.${String(e.className).slice(0, 40)} "${(e.textContent ?? '').slice(0, 30)}"`);
      if (/^(BUTTON|A|SELECT|INPUT|SUMMARY)$/.test(e.tagName) && q.height < 32 && !e.closest('label') && !e.closest('.sr-only')) r.push(`small ${Math.round(q.width)}x${Math.round(q.height)} ${(e.textContent || e.getAttribute('aria-label') || e.tagName).slice(0, 25)}`); }
    return [...new Set(r)].slice(0, 14); });
  if (bad.length) console.log(name + '\n  ' + bad.join('\n  '));
  await p.screenshot({ path: `${out}/${name}.png` });
  if (!process.env.FIRST) { const tall = await p.evaluate(() => { const m = document.querySelector('main'); return m.scrollHeight - m.clientHeight; }); if (tall > 0) { await p.setViewportSize({ width: +w, height: Math.min(9000, +h + tall) }); await p.waitForTimeout(400); await p.screenshot({ path: `${out}/${name}_full.png` }); } }
  await c.close();
};
const q = [...list]; await Promise.all([1, 2, 3].map(async () => { for (let x; (x = q.shift());) await one(x).catch((e) => console.log(x.path, e.message.split('\n')[0])); }));
await b.close();
