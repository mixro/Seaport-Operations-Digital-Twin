import { Color, Group, Mesh, type MeshStandardMaterial } from 'three';
import { BUILDINGS, LEADING, LIGHTHOUSE, LINES, MASTS, QUAY as Q, SILOS, TANKS, type Building } from '@/seed/site';
import { GATE } from '@/seed/terminal';
import { groundLevel } from '@/seed/seabed';
import { SPOUT, WAYS } from '@/seed/terminals';
import { Builder } from '../builder';
import { MAT, portMaterial } from '../materials';

type Set3 = { matte: Builder; paint: Builder; glass: Builder; steel: Builder; clear: Builder; screen: Builder };
const set3 = (): Set3 => ({ matte: new Builder(), paint: new Builder(), glass: new Builder(), steel: new Builder(), clear: new Builder(), screen: new Builder() });
function mount(s: Set3, name: string): Group {
  const g = new Group(); g.name = name;
  for (const k of ['matte', 'paint', 'glass', 'steel', 'clear', 'screen'] as const) if (!s[k].empty) { const m = new Mesh(s[k].build(), MAT[k]); m.castShadow = k !== 'clear'; m.receiveShadow = true; g.add(m); }
  return g;
}
/** A building in two parts, so that the roof and the south wall can be opened. */
function shell(b: Building, body: Set3, lid: Set3) {
  const { w, d, h } = b, t = 0.35;
  if (b.style === 'tower') {
    body.matte.cyl(b.color, b.x, b.y, Q, 3.4, h - 9, 20, 3).box('#c4cac9', b.x, b.y, Q + h - 9, w, d, 0.8).box('#3a4a52', b.x, b.y, Q, 9, 9, 4);
    for (const [x, y, ww, dd] of [[0, -d / 2, w, t], [0, d / 2, w, t], [-w / 2, 0, t, d], [w / 2, 0, t, d]] as const) body.matte.box(b.color, b.x + x, b.y + y, Q + h - 8.2, ww, dd, 1.1);
    for (const [x, y, ww, dd] of [[0, d / 2, w, 0.12], [-w / 2, 0, 0.12, d], [w / 2, 0, 0.12, d], [0, -d / 2, w, 0.12]] as const) lid.clear.box('#8fc0cf', b.x + x, b.y + y, Q + h - 7.1, ww, dd, 3);
    lid.matte.box('#dfe3e3', b.x, b.y, Q + h - 4.1, w + 2, d + 2, 0.7); body.steel.beam('#8c9496', [b.x, b.y, Q + h - 3.4], [b.x, b.y, Q + h + 12], 0.4); lid.paint.box('#d5dadb', b.x, b.y, Q + h + 3, 7, 0.5, 0.9); // radar scanner
    return;
  }
  const y0 = b.y - d / 2, y1 = b.y + d / 2, x0 = b.x - w / 2, x1 = b.x + w / 2;
  const wall = (s: Set3, x: number, y: number, ww: number, dd: number) => {
    s.matte.box(b.color, x, y, Q, ww, dd, h, false);
    if (b.style === 'office' || b.style === 'hall') for (let f = 0; f * 3.9 + 3.4 < h; f++) s.glass.box('#5f8896', x, y, Q + 1.1 + f * 3.9, ww > dd ? ww - 1.6 : dd + 0.14, ww > dd ? dd + 0.14 : dd - 1.6, b.style === 'hall' ? 2.7 : 1.7, false);
  };
  wall(body, b.x, y1, w, t); wall(body, x0, b.y, t, d); wall(body, x1, b.y, t, d); wall(lid, b.x, y0, w, t);
  body.matte.rect('#8f9694', x0, y0, x1, y1, Q + 0.12);
  if (b.style === 'shed') {
    const rc = b.roof ?? '#8f9a9f', r = Math.min(6, d * 0.14); lid.paint.quad([x0 - 1, y0 - 1, Q + h], [x1 + 1, y0 - 1, Q + h], [x1 + 1, b.y, Q + h + r], [x0 - 1, b.y, Q + h + r], rc).quad([x1 + 1, y1 + 1, Q + h], [x0 - 1, y1 + 1, Q + h], [x0 - 1, b.y, Q + h + r], [x1 + 1, b.y, Q + h + r], rc);
    for (const [x, s] of [[x0, -1], [x1, 1]] as const) for (const o of [1, -1]) { void s; lid.matte.quad([x, y0, Q + h], [x, y1, Q + h], [x, b.y, Q + h + r], [x, b.y, Q + h + r], b.color); if (o < 0) lid.matte.quad([x, y1, Q + h], [x, y0, Q + h], [x, b.y, Q + h + r], [x, b.y, Q + h + r], b.color); }
    for (let x = x0 + 9; x < x1 - 6; x += 18) lid.paint.box('#5b6b74', x, y0 - 0.1, Q, 6, 0.3, Math.min(6, h - 2));
  } else {
    lid.matte.box('#aeb3b1', b.x, b.y, Q + h, w + 0.8, d + 0.8, 0.5); for (let i = 0; i < w / 22; i++) lid.matte.box('#c9cecd', x0 + 10 + i * 20, b.y + (i % 2 ? 4 : -3), Q + h + 0.5, 5, 3.4, 1.9);
    if (b.style === 'hall') lid.paint.quad([x0, y0 - 5, Q + 5], [x1, y0 - 5, Q + 5], [x1, y0, Q + 5.6], [x0, y0, Q + 5.6], '#7b9aa5');
  }
}
function furnish(b: Building, s: Set3) {
  const { x, y, w, d, h } = b, F = Q + 0.13;
  const desk = (dx: number, dy: number, z = F, dir = 1) => { s.matte.box('#6f5a48', dx, dy, z + 0.72, 2.6, 0.9, 0.06).box('#3a3f42', dx - 1.2, dy, z, 0.08, 0.8, 0.72).box('#3a3f42', dx + 1.2, dy, z, 0.08, 0.8, 0.72); for (const o of [-0.75, 0, 0.75]) s.screen.box('#1c4a5c', dx + o, dy + 0.25 * dir, z + 0.95, 0.64, 0.05, 0.4); s.matte.box('#22313a', dx, dy - 0.9 * dir, z + 0.45, 0.5, 0.5, 0.08).box('#22313a', dx, dy - 1.12 * dir, z + 0.55, 0.5, 0.07, 0.6).cyl('#555d61', dx, dy - 0.9 * dir, z, 0.05, 0.45, 6); };
  if (b.inside === 'control') { s.screen.box('#123645', x, y + d / 2 - 0.5, F + 2.2, 24, 0.12, 4.2); for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) desk(x - 15 + i * 6, y - 6 + j * 5); s.matte.box('#9aa6a8', x + 19, y, F, 0.15, d - 4, 3.2); }
  if (b.inside === 'vts') { const z = Q + h - 8.2; for (const [a, c] of [[-3, -3.6], [0.5, -3.6]] as const) desk(x + a, y + c, z, -1); s.matte.box('#22313a', x + 4, y - 3.4, z + 0.75, 0.9, 0.9, 0.5); s.screen.box('#123c2a', x + 4, y - 3.3, z + 1.25, 0.8, 0.8, 0.04); s.matte.box('#3b474c', x - 1, y + 3.4, z, 5, 0.8, 1.9); }
  if (b.inside === 'substation') { for (let i = 0; i < 14; i++) { s.paint.box('#b9c0bb', x - 44 + i * 3.2, y + 14, F, 2.9, 2.2, 2.5).box('#2f6f4d', x - 44 + i * 3.2, y + 12.85, F + 1.8, 0.3, 0.08, 0.3).box('#20292d', x - 44 + i * 3.2, y + 12.85, F + 1.3, 1.6, 0.06, 0.35); } for (let i = 0; i < 12; i++) s.paint.box('#c9cdbf', x - 44 + i * 2.2, y - 14, F, 2, 1.2, 2.2); for (const o of [22, 42]) { s.paint.box('#7f8f86', x + o, y, F, 9, 6, 4.4).box('#6d7d74', x + o, y + 4, F + 0.4, 8, 1.4, 3.6).box('#6d7d74', x + o, y - 4, F + 0.4, 8, 1.4, 3.6); for (const q of [-2.5, 0, 2.5]) s.steel.cyl('#8a4f3b', x + o + q, y, F + 4.4, 0.25, 1.6, 8); } }
  if (b.inside === 'workshop') { for (let i = 0; i < 6; i++) s.paint.box('#c58b2a', x - 32 + i * 12, y + 10, F, 4, 2, 1.1); s.paint.box('#d8b13b', x - 10, y - 4, F, 12.2, 2.4, 0.7).box('#54636b', x + 24, y - 2, F, 7, 2.6, 2.8); s.steel.box('#d8b13b', x, y, Q + h - 2, 1, d - 2, 1); }
  if (b.inside === 'cruise') { for (let i = 0; i < 12; i++) { s.matte.box('#dfe3e2', x - 60 + i * 8, y + 8, F, 5, 1.1, 1.1); s.screen.box('#1c4a5c', x - 60 + i * 8, y + 8, F + 1.15, 0.8, 0.06, 0.5); } for (let i = 0; i < 4; i++) { s.steel.box('#8a9397', x + 62 + i * 16, y + 10, F + 0.3, 11, 4, 0.5).box('#3a4348', x + 62 + i * 16, y + 10, F + 0.8, 10, 3, 0.05); } for (let i = 0; i < 5; i++) s.paint.box('#5a6d75', x - 120 + i * 9, y - 6, F, 3.6, 2, 1.5); for (let r = 0; r < 4; r++) for (let i = 0; i < 24; i++) s.matte.box('#2f6f86', x - 50 + i * 2.4, y - 14 + r * 3.4, F + 0.4, 0.6, 0.6, 0.1).box('#2f6f86', x - 50 + i * 2.4, y - 13.7 + r * 3.4, F + 0.5, 0.6, 0.08, 0.6); for (const o of [-90, 40]) s.steel.beam('#8a9397', [x + o, y - 18, F], [x + o + 14, y - 18, F + 7], 1.4, 0.8); s.matte.box('#c9cecd', x, y - 22, F + 7, w - 20, 9, 0.35); }
}
export interface Opened { id: string; lid: Group }
export function buildings() {
  const all = new Group(), rest = set3(), lids: Opened[] = [];
  for (const b of BUILDINGS) {
    if (!b.inside) { shell(b, rest, rest); continue; }
    const body = set3(), lid = set3(); shell(b, body, lid); furnish(b, body);
    const l = mount(lid, 'lid-' + b.id); lids.push({ id: b.id, lid: l }); all.add(mount(body, b.id), l);
  }
  // City beyond the port
  let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 1100; i++) { const near = r() * r(), x = 1500 + (r() + r() + r() - 1.5) * 3400, y = 960 + near * 1500, core = Math.exp(-(((x - 1900) / 900) ** 2)), h = 6 + r() * r() * (14 + core * 95), w = 13 + r() * 24; if (Math.abs(x - 400) < 60 || (Math.abs(x - 1375) < 42 && y < 1190)) continue; (r() > 0.5 ? rest.matte : rest.glass).box(['#c9c4b8', '#b8b3a6', '#d6d1c6', '#a9aeb0', '#bfb09c'][Math.floor(r() * 5)]!, x, y, groundLevel(x, y) - 3, w, w * (0.6 + r() * 0.8), h + 3, false); }
  all.add(mount(rest, 'other-buildings')); all.name = 'buildings';
  return { group: all, lids };
}
type P3 = [number, number, number];
/** The three belts, from the quay to the head house. */
export const BELTS: [P3, P3][] = [[[-430, 40, 13], [-150, 40, 13]], [[-150, 40, 18], [-150, 160, 24]], [[-150, 160, 27], [-285, 160, 56]]];
/** Where the passenger bridges stand. Each reaches 45 m to the east. */
export const GANGWAYS = [1530, 1610];
export function bulkAndLiquid() {
  const s = set3();
  for (const t of TANKS) {
    s.paint.cyl('#e4e6e1', t.x, t.y, Q, t.r, t.h, 36, t.r, false); if (!t.floating) s.paint.cyl('#d5d8d2', t.x, t.y, Q + t.h, t.r, 2, 36, 0);
    s.steel.cyl('#8c9496', t.x, t.y, Q + t.h - 0.7, t.r + 0.35, 0.25, 36); for (let k = 0; k < 18; k++) { const a = (k / 18) * 2.6; s.steel.box('#8c9496', t.x + Math.cos(a) * (t.r + 0.6), t.y + Math.sin(a) * (t.r + 0.6), Q + (k / 18) * t.h, 1, 1, 0.1); }
    if (!t.floating) s.paint.box('#1d2529', t.x, t.y - t.r - 0.12, Q + 0.4, 1.5, 0.25, t.h - 0.8);
  }
  for (const [x0, y0, x1, y1] of [[-1390, 345, -820, 445], [-1390, 245, -820, 345]] as const) for (const [a, b, w, d] of [[(x0 + x1) / 2, y0, x1 - x0, 0.6], [(x0 + x1) / 2, y1, x1 - x0, 0.6], [x0, (y0 + y1) / 2, 0.6, y1 - y0], [x1, (y0 + y1) / 2, 0.6, y1 - y0], [(x0 + x1) / 2, (y0 + y1) / 2, 0.6, y1 - y0]] as const) s.matte.box('#b5b0a4', a, b, Q, w, d, 1.9);
  for (let x = -1330; x < -780; x += 30) { s.steel.box('#7c8588', x, 222, Q, 0.4, 0.4, 5).box('#7c8588', x, 230, Q, 0.4, 0.4, 5).box('#7c8588', x, 226, Q + 5, 0.5, 9, 0.4); } for (let k = 0; k < 6; k++) s.steel.beam(['#b9bdb8', '#a8744f', '#8fa3a8', '#b9bdb8', '#c9b98b', '#8fa3a8'][k]!, [-1340, 223 + k * 1.2, Q + 5.7], [-780, 223 + k * 1.2, Q + 5.7], 0.55);
  // Jetty: trestle, platform, loading arms, breasting and mooring dolphins with walkways
  s.matte.box('#a5a69f', -950, -107, 6, 9, 226, 0.8); for (let y = -10; y > -215; y -= 18) for (const o of [-3, 3]) s.steel.cyl('#6f6a5e', -950 + o, y, -14, 0.5, 20, 10);
  s.matte.box('#b0b1aa', -950, -228, 6, 60, 22, 1); for (const x of [-976, -960, -940, -924]) for (const y of [-222, -234]) s.steel.cyl('#6f6a5e', x, y, -16, 0.7, 22, 10); for (let k = 0; k < 4; k++) s.steel.beam(['#b9bdb8', '#a8744f', '#8fa3a8', '#c9b98b'][k]!, [-943.5 + k * 0.9, -220, 7.3], [-943.5 + k * 0.9, 220, 7.3], 0.6);
  for (const x of [-1010, -890]) { s.matte.cyl('#9b9c95', x, -238, -16, 3.4, 23.5, 16); s.matte.box('#1d2022', x, -242, 1.5, 4, 1.2, 4.5); } for (const x of [-1075, -1045, -855, -825]) { s.matte.cyl('#9b9c95', x, -205, -16, 2.8, 23.5, 14); s.steel.box('#c0392b', x, -206, 7.6, 2, 1.2, 0.7); }
  for (const [a, b] of [[-1075, -1045], [-1045, -1010], [-1010, -980], [-920, -890], [-890, -855], [-855, -825]] as const) { const ya = Math.abs(a + 950) > 90 ? -205 : -230, yb = Math.abs(b + 950) > 90 ? -205 : -230; s.steel.beam('#a9b0b2', [a, ya, 7.8], [b, yb, 7.8], 1.2, 0.2); }
  for (let i = 0; i < 4; i++) { const x = -956 + i * 4; s.steel.cyl('#d9dcd6', x, -234, 7, 0.5, 9, 12); s.matte.box('#8f918c', x, -234, 7, 1.8, 1.8, 0.7); }
  s.matte.box('#dfe3e2', -930, -224, 7, 6, 5, 4); for (const x of [-978, -922]) { s.steel.cyl('#b3261e', x, -236, 7, 0.4, 12, 8); s.paint.box('#b3261e', x, -236, 19, 2, 1.2, 1); }
  // Silos, head house, covered conveyors and two grab unloaders
  for (const t of SILOS) s.matte.cyl('#dcd6c4', t.x, t.y, Q, t.r, t.h, 26).cyl('#c9c2ad', t.x, t.y, Q + t.h, t.r, 2, 26, 3).box('#1d2529', t.x, t.y - t.r - 0.1, Q + 1, 1.6, 0.4, t.h - 2); s.matte.box('#cfc8b4', -285, 160, Q, 14, 22, 58); s.paint.box('#a89a72', -352, 160, Q + 42, 126, 5, 4);
  const gallery = (a: [number, number, number], b: [number, number, number]) => { s.paint.beam('#b7a878', a, b, 3.6, 3); const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 24); for (let i = 0; i <= n; i++) { const f = i / n, x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f, z = a[2] + (b[2] - a[2]) * f; s.steel.box('#8a8364', x, y, Q, 0.5, 0.5, z - Q - 1.5); } };
  // The belts to the store run under a roof with open sides, so that the grain can be seen.
  for (const [a, b] of BELTS) { const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.ceil(L / 12), at = (f: number): [number, number, number] => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f], up = (p: [number, number, number], h: number): [number, number, number] => [p[0], p[1], p[2] + h], along = Math.abs(b[0] - a[0]) > 1, off = (p: [number, number, number], d: number): [number, number, number] => (along ? [p[0], p[1] + d, p[2]] : [p[0] + d, p[1], p[2]]);
    s.paint.beam('#b7a878', up(a, 2.9), up(b, 2.9), 4.2, 0.25); s.steel.beam('#5c6165', up(a, -0.9), up(b, -0.9), 3.8, 0.3); s.matte.beam('#26292b', up(a, 0), up(b, 0), 1.9, 0.16); for (const d of [-1.9, 1.9]) s.steel.beam('#8a8364', off(up(a, 0.2), d), off(up(b, 0.2), d), 0.12); for (let i = 0; i <= n; i++) { const p = at(i / n); for (const d of [-1.9, 1.9]) s.steel.beam('#8a8364', off(up(p, -0.9), d), off(up(p, 2.8), d), 0.2); if (i % 2 === 0) s.steel.box('#8a8364', p[0], p[1], Q, 0.7, 0.7, p[2] - Q - 1); } }
  s.paint.box('#a89a72', -150, 40, Q, 9, 9, 16); s.paint.box('#a89a72', -150, 160, Q, 9, 9, 28); gallery([-200, 172, 34], [-200, 262, 32]); s.paint.box('#8f9da0', -164, 176, Q, 8, 6, 7).cyl('#a9b3b5', -164, 176, Q + 7, 0.7, 9, 10);
  // Loading of trucks and trains
  gallery([-400, 181, 40], [-550, 178, 16]); gallery([-549, 184, 14], [-529.8, 416, 14]); for (const [x, y, w, d] of [[-556.8, 174, 7.4, 40], [-525, SPOUT, 7.4, 12]] as const) { for (const o of [-w / 2, w / 2]) for (const q of [-d / 2 + 0.5, d / 2 - 0.5]) s.steel.box('#8a8364', x + o, y + q, Q, 0.6, 0.6, 7); s.paint.box('#cfc8b4', x, y, Q + 7, w + 1, d, 5.5); } for (const y of WAYS.grain.bays.map((b) => b[1])) s.steel.cyl('#6f6a5e', -556.8, y, Q + 5.4, 0.4, 1.7, 10, 0.8); s.steel.cyl('#6f6a5e', -525, SPOUT, Q + 5, 0.4, 2, 10, 0.9);
  for (const [, y] of WAYS.fuel.bays) { for (const o of [-5.4, 5.4]) for (const q of [-8, 8]) s.steel.box('#d9dcd6', -801.2 + o, y + q, Q, 0.4, 0.4, 6.4); s.paint.box('#c9d3d2', -801.2, y, Q + 6.4, 13, 19, 0.4); s.steel.box('#8c9496', -804.6, y, Q, 1.2, 12, 3.2); s.paint.box('#b3261e', -804.6, y - 7, Q, 0.7, 0.7, 1.3); }
  s.paint.box('#dfe3e2', -768, 250, Q, 9, 5, 3.4); for (const x of [-771, -766]) s.steel.cyl('#c9d3d2', x, 255, Q, 1.3, 7, 14); s.steel.beam('#8fa3a8', [-796, 262, Q + 6], [-771, 255, Q + 6], 0.4);
  // Passenger bridge: the fixed part, and vehicle ramps of the car quay
  for (const x of GANGWAYS) { s.paint.box('#e9ecec', x, 32, Q + 1.1, 3.4, 40, 0.3).box('#7b9aa5', x, 32, Q + 4, 3.6, 40, 0.25); for (const o of [-1.6, 1.6]) { s.clear.box('#8fc0cf', x + o, 32, Q + 1.4, 0.08, 40, 2.6, false); for (let y = 13; y < 52; y += 5) s.steel.box('#b9bfc1', x + o, y, Q, 0.15, 0.15, 4); } s.paint.box('#d9dee0', x, 10, Q, 5, 5, 1.4).box('#7b9aa5', x, 10, Q + 4.4, 5.2, 5.2, 0.3); for (const a of [-2.3, 2.3]) for (const c of [-2.3, 2.3]) s.steel.box('#b9bfc1', x + a, 10 + c, Q + 1.4, 0.25, 0.25, 3); }
  // Weather mast, water tank, treatment basins, lighthouse, leading marks, masts and trees
  s.steel.beam('#b9bfc1', [838, 40, Q], [838, 40, Q + 13], 0.35).beam('#b9bfc1', [836.6, 40, Q + 12], [839.4, 40, Q + 12], 0.12); s.paint.cyl('#cfe0df', 1165, 545, Q, 14, 9, 36).cyl('#bdd0ce', 1165, 545, Q + 9, 14, 2, 36, 0); for (const x of [1075, 1100]) s.paint.box('#2f7f97', x, 540, Q + 0.2, 3.4, 1.2, 1.4);
  for (const x of [1198, 1226]) { s.matte.cyl('#a8aca4', x, 545, Q, 12, 2.6, 30, 12, false).cyl('#4a6a5e', x, 545, Q, 11.4, 2, 30); }
  { const L = LIGHTHOUSE; for (let i = 0; i < 5; i++) s.matte.cyl(i % 2 ? '#c0392b' : '#f1f0ea', L.x, L.y, Q + i * (L.h / 5) - 2, 4.6 - i * 0.45, L.h / 5 + 0.02, 22, 4.6 - (i + 1) * 0.45); s.matte.cyl('#3a4448', L.x, L.y, Q + L.h - 2, 3.8, 0.6, 22); s.glass.cyl('#9cc3cf', L.x, L.y, Q + L.h - 1.4, 1.8, 3.2, 16); s.matte.cyl('#c0392b', L.x, L.y, Q + L.h + 1.8, 2.2, 2, 18, 0); }
  for (const l of LEADING) { const z = groundLevel(l.x, l.y); for (const [a, b] of [[-3, -3], [3, -3], [3, 3], [-3, 3]] as const) s.steel.beam('#c9cdcb', [l.x + a, l.y + b, z], [l.x + a * 0.4, l.y + b * 0.4, z + l.h], 0.4); s.paint.box('#f2efe6', l.x, l.y - 2, z + l.h - 14, 7, 0.3, 13).box('#c0392b', l.x, l.y - 2.2, z + l.h - 14, 1.8, 0.3, 13); }
  for (const [x, y] of MASTS) { s.steel.cyl('#aab1b3', x, y, Q, 0.45, 32, 8, 0.22); s.steel.cyl('#6f787b', x, y, Q + 32, 1.6, 0.7, 10); }
  for (let i = 0; i < 29; i++) for (let j = 0; j < 14; j++) { const x = 1502 + i * 25, y = 345 + j * 18; s.paint.quad([x - 11, y - 4, Q + 0.9], [x + 11, y - 4, Q + 0.9], [x + 11, y + 4, Q + 3.4], [x - 11, y + 4, Q + 3.4], '#17304f'); }
  // Gate canopies and booths: eight entry and six exit lanes
  s.paint.box('#d9dddc', GATE.x, GATE.booth, Q + 6.6, 70, 16, 1); for (const lane of [GATE.entry, GATE.exit]) for (let i = 0; i <= lane.n; i++) { const x = lane.x0 + (i - 0.5) * GATE.w; s.matte.box('#c9b037', x, GATE.booth, Q, 0.7, 15, 0.25); s.steel.box('#8a9397', x, GATE.booth, Q, 0.3, 0.3, 6.6); if (i < lane.n) s.glass.box('#5f8896', x, GATE.booth - 4, Q + 0.3, 0.7, 2, 2.3); }
  let q = 5; const r = () => (q = (q * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 900; i++) { const strip = r() < 0.4; const x = strip ? -1500 + r() * 3800 : -3500 + r() * 9000, y = strip ? 765 + r() * 60 : 900 + r() * 2200; const z = groundLevel(x, y), h = 5 + r() * 6; s.matte.cyl('#5b4a38', x, y, z, 0.25, h * 0.4, 5, 0.2, false).cyl(['#4f6b3c', '#5d7a45', '#46603a'][i % 3]!, x, y, z + h * 0.3, h * 0.33, h * 0.35, 7, h * 0.42, false).cyl(['#4f6b3c', '#5d7a45', '#46603a'][i % 3]!, x, y, z + h * 0.65, h * 0.42, h * 0.35, 7, 0.3, false); }
  return mount(s, 'plant');
}
/** Buried and overhead lines as tubes, one group for each system. The pulse runs with the real flow; grey means the system is not connected yet. */
export interface Net { group: Group; live: { value: number }; flow: { value: number }; /** The power net: each line has its own state. */ lines?: Map<string, Wire> }
export interface Wire { live: { value: number }; flow: { value: number }; kind: { value: number }; color: { value: Color } }
export function lines() {
  const out = new Map<string, Net>();
  const C: Record<string, string> = { power: '#e0a52e', water: '#2f9fd0', drain: '#5faf72', product: '#c07a45', conveyor: '#a89a72', data: '#9a70c8' };
  for (const l of LINES) {
    const b = new Builder(); for (let i = 1; i < l.line.length; i++) b.beam('#ffffff', [...l.line[i - 1]!, l.z], [...l.line[i]!, l.z], Math.max(3, l.r * 5));
    const geo = b.build(), pos = geo.getAttribute('position'), col = geo.getAttribute('color'); let run = 0;
    for (let i = 1; i < l.line.length; i++) { const [ax, ay] = l.line[i - 1]!, [bx, by] = l.line[i]!, len = Math.hypot(bx - ax, by - ay); for (let v = (i - 1) * 36; v < i * 36; v++) col.setX(v, (run + ((pos.getX(v) - ax) * (bx - ax) + (-pos.getZ(v) - ay) * (by - ay)) / len) / 1000); run += len; }
    let n = out.get(l.system);
    if (!n) { const live = { value: 0 }, flow = { value: 0 }, c = new Color(C[l.system]!); n = { group: new Group(), live, flow }; n.group.name = 'net-' + l.system; n.group.visible = false; n.group.userData.mat = netMaterial(c, live, flow); out.set(l.system, n); }
    let mat = n.group.userData.mat as MeshStandardMaterial; if (l.system === 'power') { const w: Wire = { live: { value: 1 }, flow: { value: 0 }, kind: { value: 0 }, color: { value: new Color(C.power) } }; (n.lines ??= new Map()).set(l.id, w); mat = netMaterial(w.color.value, w.live, w.flow, w.kind); }
    const m = new Mesh(geo, mat); m.name = 'line-' + l.id; m.renderOrder = 5; n.group.add(m);
  }
  return out;
}
const netMaterial = (c: Color, live: { value: number }, flow: { value: number }, kind = { value: 0 }) => portMaterial({ roughness: 0.6, noXray: true, depthTest: false, transparent: true, opacity: 0.92, key: 'net', uniforms: { uLive: live, uFlow: flow, uC: { value: c }, uKind: kind }, pre: 'uniform float uLive,uFlow,uKind; uniform vec3 uC;', colorCode: 'float run=vColor.r*1000.0; diffuseColor.rgb=mix(vec3(0.42),uC,uLive); /* 0 grid: long dashes, 1 generators: short dashes, 2 fault: blinks, 3 dead: dotted and still */ float ln=uKind>0.5&&uKind<1.5?0.05:0.02; diffuseColor.rgb*=uKind>2.5?0.55+0.45*step(0.5,fract(run*0.08)):uKind>1.5?0.55+0.75*step(0.5,fract(uTime*1.2)):abs(uFlow)>0.001?0.72+0.55*step(0.62,fract(run*ln-uTime*uFlow)):0.8;' });
