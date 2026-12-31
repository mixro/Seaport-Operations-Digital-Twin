// CHROMIUM=/opt/pw-browsers/chromium node scripts/icons.mjs   Draws the PNG icons from public/icon.svg.
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
const svg = readFileSync('public/icon.svg', 'utf8');
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
// Android cuts maskable icons to a circle or another shape, so the drawing is smaller there.
for (const [name, s, zoom] of [['icon-192', 192, 1], ['icon-512', 512, 1], ['apple-touch-icon', 180, 1], ['icon-maskable-192', 192, 0.8], ['icon-maskable-512', 512, 0.8]]) {
  const p = await b.newPage({ viewport: { width: s, height: s } });
  await p.setContent(`<body style="margin:0;background:#14222d"><div style="width:${s}px;height:${s}px;transform:scale(${zoom})">${svg.replace('<svg ', '<svg style="display:block" ')}</div>`);
  await p.screenshot({ path: `public/${name}.png` });
}
await b.close();
