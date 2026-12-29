import { BufferAttribute, BufferGeometry, Color, Euler, Group, Mesh, MeshBasicMaterial, CanvasTexture, LineBasicMaterial, LineSegments, Matrix4, PlaneGeometry, Vector3, Ray, Box3, type Points } from 'three';
import type { CallsView, ShipRow } from '@/engine/modules/calls';
import { SHIP_TYPES, type ShipKind } from '@/seed/ships';
import { BAYS, ROW_W } from '@/seed/terminal';
import { Builder } from '../builder';
import { MAT } from '../materials';

/** Models use x forward, y to port, z up from the keel. */
export type Hull = 'tug' | 'pilot' | ShipKind;
export const DIM: Record<Hull, { L: number; B: number; T: number; D: number; eye: [number, number] /** bridge: metres forward of the middle, above the keel */ }> = {
  ...(Object.fromEntries(Object.values(SHIP_TYPES).map((t) => [t.kind, { L: t.L, B: t.B, T: t.T, D: t.T + t.free, eye: [0, 0] }])) as unknown as Record<ShipKind, { L: number; B: number; T: number; D: number; eye: [number, number] }>),
  tug: { L: 30, B: 12, T: 5, D: 7.5, eye: [3, 14] }, pilot: { L: 16, B: 5, T: 1.4, D: 3.2, eye: [1, 5.6] },
};
Object.assign(DIM.large, { eye: [78, 63] }); Object.assign(DIM.medium, { eye: [-60.5, 50.2] }); Object.assign(DIM.feeder, { eye: [-48.7, 31.1] }); Object.assign(DIM.bulk, { eye: [-86, 36.6] }); Object.assign(DIM.tanker, { eye: [-65.5, 36.1] }); Object.assign(DIM.car, { eye: [87.5, 37.2] }); Object.assign(DIM.general, { eye: [-45.7, 26.7] }); Object.assign(DIM.cruise, { eye: [108, 43.6] });
const TRIM: Record<Hull, string> = { large: '#1f4467', medium: '#24584a', feeder: '#7a2f2a', bulk: '#3b3f45', tanker: '#5b2f3b', car: '#e8ebea', general: '#2f5f7a', cruise: '#f3f5f5', tug: '#1d2b38', pilot: '#e8731c' };

/** Open cargo spaces: middle and half length along the ship, width, floor above the keel, and how far the rim rises above the deck. */
interface Wells { a: readonly number[]; l: number; w: number; floor: number; rim: number }
export const HOLDS = { bulk: { a: [-70, -44.5, -19, 6.5, 32, 57.5, 83], l: 8, w: 15, floor: 2.4, rim: 1.7 }, general: { a: [-26, 22], l: 15, w: 14, floor: 1.6, rim: 1.2 } } as const;
/** Drawn after the cargo and before the sea: it writes only depth, so that no sea shows inside an open hold. */
const DRY = new MeshBasicMaterial({ colorWrite: false, transparent: true });
const wellsOf = (k: Hull): Wells | undefined => { const b = BAYS[k as ShipKind]; return b ? { a: b.a, l: 6.4, w: b.rows * ROW_W, floor: b.floor, rim: 0 } : k === 'bulk' || k === 'general' ? HOLDS[k] : undefined; };
/** Hull lofted from cross-sections: a full middle body, a fine or full bow by block coefficient, and a flat stern. */
function hull(b: Builder, L: number, B: number, T: number, D: number, cb: number, color: string, deck: string, wells?: Wells, inner = b) {
  const N = 26, hs = [0, 0.05 * T, 0.18 * T, 0.6 * T, T, T + 0.02 * D, D * 0.96, D], fore = 0.12 + (0.86 - Math.min(0.86, cb)) * 0.55, aft = 0.16 + (0.86 - Math.min(0.86, cb)) * 0.4;
  const half = (s: number, h: number) => { const up = h / D; let w = 1; if (s > 1 - fore) { const q = (s - 1 + fore) / fore, p = 2.1 + (1 - up) * -0.6; w = Math.pow(Math.max(0, 1 - Math.pow(q, p)), 0.75 - 0.2 * up); } else if (s < aft) { const q = (aft - s) / aft, low = Math.max(0, 1 - h / (T * 1.05)); w = 1 - Math.pow(q, 1.7) * (0.16 + 0.84 * low); } const bilge = h < 0.18 * T ? 0.86 + 0.14 * Math.sqrt(Math.min(1, h / (0.18 * T))) : 1; return Math.max(0.02, (B / 2) * w * bilge); };
  const X = (s: number, h: number) => { const rake = s > 0.9 ? ((s - 0.9) / 0.1) * (h / D - 0.55) * Math.min(12, L * 0.045) : 0; return (s - 0.5) * L * 0.985 + rake; };
  for (let i = 0; i < N; i++) for (let j = 0; j < hs.length - 1; j++) {
    const e = (k: number) => { const q = k / N; return q < 0.5 ? 0.5 * Math.pow(q * 2, 1.25) : 1 - 0.5 * Math.pow((1 - q) * 2, 1.35); }, a = e(i), c = e(i + 1), h0 = hs[j]!, h1 = hs[j + 1]!, k = h1 <= T + 0.001 ? '#8e2f22' : j === 4 ? '#e9ece9' : color;
    for (const sd of [1, -1]) { const p = [[X(a, h0), sd * half(a, h0), h0], [X(c, h0), sd * half(c, h0), h0], [X(c, h1), sd * half(c, h1), h1], [X(a, h1), sd * half(a, h1), h1]] as const; if (sd < 0) b.quad([...p[0]], [...p[1]], [...p[2]], [...p[3]], k); else b.quad([...p[1]], [...p[0]], [...p[3]], [...p[2]], k); }
    if (j === hs.length - 2 && !wells) b.quad([X(a, D), -half(a, D), D - 0.9], [X(c, D), -half(c, D), D - 0.9], [X(c, D), half(c, D), D - 0.9], [X(a, D), half(a, D), D - 0.9], deck);
    if (j === 0) b.quad([X(a, 0), half(a, 0), 0], [X(c, 0), half(c, 0), 0], [X(c, 0), -half(c, 0), 0], [X(a, 0), -half(a, 0), 0], '#7a291e');
  }
  if (wells) { // the deck of a container ship is open: a well for each bay, and narrow strips of steel around them
    const edge = (x: number) => { let s = x / (L * 0.985) + 0.5; for (let i = 0; i < 6; i++) s += (x - X(s, D)) / (L * 0.985); return half(Math.min(1, Math.max(0, s)), D); }, z = D - 0.9, w = wells.w / 2, xs: number[] = [X(0, D)];
    for (const a of wells.a) xs.push(a - wells.l, a + wells.l); xs.push(X(1, D) - 0.3);
    for (let i = 0; i < xs.length - 1; i++) { const x0 = xs[i]!, x1 = xs[i + 1]!, open = i % 2 === 1, n = Math.max(1, Math.ceil((x1 - x0) / 7)); for (let k = 0; k < n; k++) { const p = x0 + ((x1 - x0) * k) / n, q = x0 + ((x1 - x0) * (k + 1)) / n, a = edge(p), c = edge(q); if (!open) b.quad([p, -a, z], [q, -c, z], [q, c, z], [p, a, z], deck); else for (const sd of [1, -1]) { const e = Math.min(w, a), f = Math.min(w, c); if (sd < 0) b.quad([p, -a, z], [q, -c, z], [q, -f, z], [p, -e, z], deck); else b.quad([p, e, z], [q, f, z], [q, c, z], [p, a, z], deck); } } }
    for (const a of wells.a) { const e = Math.min(w, edge(a) - 0.2), x0 = a - wells.l, x1 = a + wells.l, f = wells.floor - 0.1, t = D + 0.3 + wells.rim, S = '#6b4a3f'; inner.quad([x0, -e, f], [x1, -e, f], [x1, e, f], [x0, e, f], '#4e3a33').quad([x1, -e, f], [x0, -e, f], [x0, -e, t], [x1, -e, t], S).quad([x0, e, f], [x1, e, f], [x1, e, t], [x0, e, t], S).quad([x0, -e, f], [x0, e, f], [x0, e, t], [x0, -e, t], S).quad([x1, e, f], [x1, -e, f], [x1, -e, t], [x1, e, t], S); for (const sd of [-1, 1]) b.box(deck, a, sd * (e + 0.25), z, 2 * wells.l + 0.4, 0.4, 1.2 + wells.rim); for (const x of [x0 - 0.2, x1 + 0.2]) b.box(deck, x, 0, z, 0.4, 2 * e + 0.6, 1.2 + wells.rim); }
  }
  for (let j = 0; j < hs.length - 1; j++) b.quad([X(0, hs[j]!), half(0, hs[j]!), hs[j]!], [X(0, hs[j]!), -half(0, hs[j]!), hs[j]!], [X(0, hs[j + 1]!), -half(0, hs[j + 1]!), hs[j + 1]!], [X(0, hs[j + 1]!), half(0, hs[j + 1]!), hs[j + 1]!], hs[j + 1]! <= T ? '#8e2f22' : color);
}
function house(b: Builder, g: Builder, x: number, D: number, w: number, d: number, decks: number, wing: number) {
  const h = 2.9; b.box('#f1f3f2', x, 0, D - 1, d, w, decks * h + 1); for (let i = 0; i < decks; i++) g.box('#33505c', x, 0, D + i * h + 1.1, d + 0.16, w * 0.94, 0.9, false).box('#33505c', x, 0, D + i * h + 1.1, d * 0.8, w + 0.16, 0.9, false);
  const z = D + decks * h; b.box('#e6e9e8', x + d * 0.12, 0, z, d * 0.75, wing, 0.4).box('#f1f3f2', x + d * 0.1, 0, z + 0.4, d * 0.6, w * 0.86, 2.8).box('#d8dcdb', x + d * 0.1, 0, z + 3.2, d * 0.66, w * 0.9, 0.35); g.box('#29424d', x + d * 0.1, 0, z + 1.5, d * 0.62, w * 0.88, 1.2, false);
  b.beam('#d8dcdb', [x, 0, z + 3.5], [x, 0, z + 11], 0.6).box('#e9ecea', x, 0, z + 9, 0.5, 5, 0.6).box('#d8dcdb', x, 0, z + 7, 1.6, 1.6, 0.3); return z;
}
const funnel = (b: Builder, x: number, y: number, z: number, h: number, c: string, w = 7) => b.box(c, x, y, z, w, w * 0.75, h).box('#17191a', x, y, z + h, w * 0.9, w * 0.65, 1.4);
function model(k: Hull): Group {
  const { L, B, T, D } = DIM[k], b = new Builder(), w = new Builder(), g = new Builder(), cb = k in SHIP_TYPES ? SHIP_TYPES[k as ShipKind].cb : 0.6, deck = k === 'tanker' ? '#7b3a30' : k === 'bulk' ? '#7d4336' : k === 'cruise' ? '#b98e5a' : '#5a6a63';
  hull(b, L, B, T, D, cb, TRIM[k], deck, wellsOf(k), w);
  if (k === 'large') { house(b, g, 72, D, B * 0.66, 13, 11, B); funnel(b, -95, 0, D, 28, '#1f4467', 11); b.box('#e4e7e6', -95, 0, D - 1, 15, 24, 14); }
  if (k === 'medium') { house(b, g, -66, D, B * 0.8, 13, 9, B); funnel(b, -84, 0, D, 24, '#24584a', 9); }
  if (k === 'feeder') { house(b, g, -53, D, B * 0.76, 10, 5, B * 0.98); funnel(b, -63, 0, D, 13, '#7a2f2a', 5); for (const x of [-20, 24]) b.box('#d9b13b', x, -B / 2 + 1.6, D, 2, 2, 14).beam('#d9b13b', [x, -B / 2 + 1.6, D + 14], [x + 20, -B / 2 + 3, D + 16], 0.9); }
  if (k === 'bulk') { house(b, g, -92, D, B * 0.76, 14, 5, B); funnel(b, -104, 0, D, 16, '#3b3f45', 6); b.beam('#d8dcdb', [102, 0, D], [102, 0, D + 14], 0.7); }
  if (k === 'tanker') { house(b, g, -71, D, B * 0.76, 13, 5, B); funnel(b, -83, 0, D, 15, '#5b2f3b', 6); for (const y of [-3, -1.5, 0, 1.5, 3]) b.beam(y === 0 ? '#c9cdc8' : '#a9685a', [-60, y, D + 0.8], [70, y, D + 0.8], 0.55); for (const x of [-4, -1.4, 1.4, 4]) b.beam('#c9cdc8', [x, -B / 2 + 2, D + 1.4], [x, B / 2 - 2, D + 1.4], 0.6); b.box('#a9685a', 0, 0, D - 0.9, 40, 1.2, 2.2); for (const y of [-6, 6]) b.box('#d9dcda', 8, y, D, 1.4, 1.4, 9).beam('#d9dcda', [8, y, D + 9], [-6, y * 0.6, D + 11], 0.7); for (let i = 0; i < 6; i++) for (const y of [-8, 8]) b.cyl('#c9cdc8', -48 + i * 20, y, D - 0.9, 1.2, 1.9, 10); }
  if (k === 'car') { b.box('#eef1f0', -4, 0, D - 1, L * 0.86, B * 0.985, 3).box('#dfe3e2', -8, 0, D + 2, L * 0.7, B * 0.7, 2.4).box('#f1f3f2', 80, 0, D + 1.5, 14, B, 3.6); g.box('#29424d', 80.2, 0, D + 3, 14.2, B * 0.98, 1.4, false); funnel(b, -70, 9, D + 2, 9, '#c0562c', 6); b.box('#c0562c', 0, B / 2 + 0.02, T + 9, 60, 0.1, 3).box('#c0562c', 0, -B / 2 - 0.02, T + 9, 60, 0.1, 3).beam('#d8dcdb', [78, 0, D + 5], [78, 0, D + 14], 0.6); }
  if (k === 'general') { house(b, g, -50, D, B * 0.76, 10, 4, B * 0.98); funnel(b, -60, 0, D, 11, '#2f5f7a', 4.5); for (const x of [-2, 42]) b.box('#d9b13b', x, -B / 2 + 1.8, D, 2.4, 2.4, 13).beam('#d9b13b', [x, -B / 2 + 1.8, D + 13], [x + 24, -B / 2 + 4, D + 10], 1); }
  if (k === 'cruise') { for (let i = 0; i < 11; i++) { const l = L * (0.86 - Math.max(0, i - 4) * 0.045), x = -6 - Math.max(0, i - 4) * 4; b.box('#f6f8f8', x, 0, D - 20 + i * 2.9 + 1.7, l, i < 7 ? B * 1.0 : B * 0.84, 1.2); g.box('#4a7181', x, 0, D - 20 + i * 2.9 + 0.2, l - 1, (i < 7 ? B * 0.985 : B * 0.82), 1.6, false); } const z = D + 12; b.box('#f6f8f8', 100, 0, z - 9, 14, B * 1.05, 3.4); g.box('#29424d', 100.4, 0, z - 7.6, 14.2, B * 1.03, 1.6, false); funnel(b, -70, 0, z, 13, '#1f6f86', 13); g.box('#3fa7c9', 0, 0, z + 0.2, 30, 9, 0.2, false); for (const sd of [-1, 1]) for (let i = 0; i < 9; i++) b.box('#e8731c', -75 + i * 17, sd * (B / 2 + 1.2), D - 13, 11, 2.6, 2.6); b.beam('#e6e9e8', [70, 0, z], [70, 0, z + 12], 0.7); }
  if (k === 'tug') { b.box('#f1f3f2', 2, 0, D - 0.6, 11, 7.4, 3).box('#f1f3f2', 3, 0, D + 2.4, 6, 6, 3).box('#d9a02b', 3, 0, D + 5.4, 6.4, 6.4, 0.4); g.box('#29424d', 3, 0, D + 3.4, 6.2, 6.2, 1.3, false); b.beam('#d8dcdb', [2, 0, D + 5.5], [2, 0, D + 12], 0.35); for (const y of [-2.4, 2.4]) funnel(b, -3.4, y, D + 2, 3.4, '#d9a02b', 1.7); b.box('#33383b', 10, 0, D - 0.4, 3, 3, 1.6).box('#1a1c1d', 14.6, 0, D - 2.8, 1.8, 7, 3); for (const sd of [-1, 1]) b.box('#1a1c1d', 0, sd * 6.1, D - 1.2, 22, 0.7, 0.9); }
  if (k === 'pilot') { b.box('#f4f6f5', 0.5, 0, D - 0.4, 6.4, 3.6, 2.3).box('#e8731c', 0.5, 0, D + 1.9, 6.6, 3.8, 0.25); g.box('#29424d', 0.5, 0, D + 0.7, 6.5, 3.7, 0.95, false); b.beam('#d8dcdb', [-1, 0, D + 2], [-1, 0, D + 5.4], 0.18).box('#1a1c1d', 0, 0, 1.9, 15.4, 5.3, 0.45); }
  const out = new Group(), wells = wellsOf(k); if (wells) { const q = new Builder(); for (const a of wells.a) q.rect('#000000', a - wells.l, -wells.w / 2, a + wells.l, wells.w / 2, D + 0.2 + wells.rim); const x = new Mesh(q.build(), DRY); x.renderOrder = 1; x.name = 'dry'; out.add(x); }
  for (const [q, m] of [[b, MAT.paint], [g, MAT.glass], [w, MAT.dry]] as const) if (!q.empty) { const x = new Mesh(q.build(), m); x.castShadow = x.receiveShadow = true; out.add(x); } return out;
}
interface Pose { x: number; y: number; psi: number; T: number; u: number }
interface Item { id: string; kind: Hull; node: Group; wake: Mesh; a: Pose; b: Pose; now: Pose; seen: number; row: ShipRow | null; push: number }
const turn = (a: number, b: number) => { let d = (b - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };
function wakeTexture() { const c = document.createElement('canvas'); c.width = 64; c.height = 256; const x = c.getContext('2d')!, im = x.createImageData(64, 256); let s = 9; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let j = 0; j < 256; j++) for (let i = 0; i < 64; i++) { const v = j / 255, w = 0.2 + 0.3 * v, d = Math.abs(i / 63 - 0.5) * 2, e = Math.exp(-Math.pow((d - w) / 0.1, 2)) * 0.7 + (d < w ? 0.5 * (1 - v) : 0), k = (j * 64 + i) * 4; im.data[k] = im.data[k + 1] = im.data[k + 2] = 255; im.data[k + 3] = 255 * Math.min(1, e * (1 - v) * (0.55 + 0.45 * r()) * 1.1); } x.putImageData(im, 0, 0); return new CanvasTexture(c); }

/** All ships and boats. Between two snapshots they glide from the last known place to the new one, so motion is smooth at every speed. */
export class Fleet {
  group = new Group(); items = new Map<string, Item>(); private models = new Map<Hull, Group>(); private wall = 0; private step = 1000; private simAt = -1; private wakeTex = wakeTexture(); private wakeMat: MeshBasicMaterial; private wakeGeo = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2); private ropes: LineSegments; view: CallsView | null = null; moved = false; /** a tanker that slides along the jetty on slack lines */ drift = { id: '', m: 0 }; /** the ship whose bridge we stand on: its own lights would blind us */ own: string | null = null;
  constructor() { this.group.name = 'fleet'; this.wakeMat = new MeshBasicMaterial({ map: this.wakeTex, transparent: true, depthWrite: false, opacity: 0.6, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 }); const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(3 * 2 * 160), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(3 * 2 * 160), 3)); this.ropes = new LineSegments(g, new LineBasicMaterial({ vertexColors: true })); this.ropes.frustumCulled = false; this.group.add(this.ropes); }
  /** Takes a new snapshot. */
  read(v: CallsView, time: number, wall: number) {
    if (time === this.simAt) return; const jump = this.simAt < 0 || time < this.simAt || time - this.simAt > 130; this.step = jump ? 1 : Math.min(1500, Math.max(120, wall - this.wall)); this.wall = wall; this.simAt = time; this.view = v; const live = new Set<string>();
    const put = (id: string, kind: Hull, p: Pose, row: ShipRow | null, push: number) => {
      live.add(id); let it = this.items.get(id);
      if (!it) { let m = this.models.get(kind); if (!m) { m = model(kind); this.models.set(kind, m); } const node = m.clone(), wake = new Mesh(this.wakeGeo, this.wakeMat); wake.renderOrder = 4; wake.name = 'wake'; this.group.add(node, wake); it = { id, kind, node, wake, a: p, b: p, now: { ...p }, seen: time, row, push }; this.items.set(id, it); this.moved = true; }
      it.a = jump || Math.hypot(p.x - it.b.x, p.y - it.b.y) > 1600 ? p : { ...it.now }; it.b = p; it.row = row; it.push = push;
    };
    for (const s of v.ships) put(s.id, s.kind, { x: s.x, y: s.y, psi: s.psi, T: s.T, u: s.u }, s, 0); for (const b of v.boats) put(b.id, b.type, { x: b.x, y: b.y, psi: b.psi, T: DIM[b.type].T, u: b.u }, null, b.push);
    for (const [id, it] of this.items) if (!live.has(id)) { this.group.remove(it.node, it.wake); this.items.delete(id); this.moved = true; }
  }
  update(wall: number, tide: number, hs: number, t: number, wave: (x: number, y: number, t: number, hs: number, shelter: number) => number, lights: Points, base: number) {
    const f = Math.min(1, (wall - this.wall) / this.step), pos = lights.geometry.getAttribute('position') as BufferAttribute; let n = base; const lamp = lampWriter(lights);
    for (const it of this.items.values()) {
      const p = it.now, d = DIM[it.kind]; const x = it.a.x + (it.b.x - it.a.x) * f, y = it.a.y + (it.b.y - it.a.y) * f; if (Math.abs(x - p.x) + Math.abs(y - p.y) > 0.02) this.moved = true; p.x = x; p.y = y; p.psi = it.a.psi + turn(it.a.psi, it.b.psi) * f; p.T = it.a.T + (it.b.T - it.a.T) * f; p.u = it.b.u;
      const sh = y > -1700 && x > -1450 && x < 2300 ? 0.78 : 0, k = Math.min(1, 70 / d.L), fx = Math.sin(p.psi), fy = Math.cos(p.psi), l = d.L * 0.4, h0 = wave(x + fx * l, y + fy * l, t, hs, sh) * k, h1 = wave(x - fx * l, y - fy * l, t, hs, sh) * k, r0 = wave(x + fy * d.B, y - fx * d.B, t, hs, sh) * k, r1 = wave(x - fy * d.B, y + fx * d.B, t, hs, sh) * k;
      E.set((r1 - r0) / (2 * d.B) * -0.5, Math.PI / 2 - p.psi, (h0 - h1) / (2 * l), 'YXZ'); it.node.position.set(x + (it.id === this.drift.id ? this.drift.m : 0), tide - p.T + (h0 + h1) / 2, -y); it.node.quaternion.setFromEuler(E);
      const w = Math.min(1, p.u / 5); it.wake.visible = p.u > 0.7; if (it.wake.visible) { const wl = d.L * (0.4 + 1.6 * w) + 20; it.wake.position.set(x - fx * (d.L * 0.42 + wl / 2), tide + 0.12, -(y - fy * (d.L * 0.42 + wl / 2))); it.wake.rotation.y = -p.psi + Math.PI; it.wake.scale.set(d.B * (1.5 + w * 1.6), 1, wl); it.wake.rotation.set(0, Math.PI - p.psi, 0); }
      // Navigation lights: two white masthead lights, green to starboard, red to port, white at the stern. At anchor only white.
      const at = (a: number, s: number, z: number) => [x + fx * a + fy * s, tide - p.T + z, -(y + fy * a - fx * s)] as const, big = d.L > 50, under = p.u > 0.15 || it.kind === 'tug' || it.kind === 'pilot';
      if (n + 9 < pos.count && it.id !== this.own) { if (under) { lamp(n++, at(d.L * 0.3, 0, big ? d.eye[1] + 6 : d.eye[1] + 2), '#fff4dc', big ? 6 : 3); lamp(n++, at(d.eye[0], d.B / 2, d.eye[1] - 1), '#19ff6a', big ? 5 : 2.5); lamp(n++, at(d.eye[0], -d.B / 2, d.eye[1] - 1), '#ff2a1a', big ? 5 : 2.5); lamp(n++, at(-d.L / 2, 0, d.D + 2), '#fff4dc', big ? 4 : 2.5); if (it.row?.dead) { lamp(n++, at(0, 0, d.eye[1] + 8), '#ff2a1a', 9); lamp(n++, at(0, 0, d.eye[1] + 5), '#ff2a1a', 9); } } else { lamp(n++, at(d.L * 0.42, 0, d.D + 8), '#fff4dc', 6); lamp(n++, at(-d.L * 0.45, 0, d.D + 5), '#fff4dc', 5); if (big) for (let i = 0; i < 4; i++) lamp(n++, at(-d.L * 0.3 + i * d.L * 0.2, 0, d.D + 16), '#ffe6b8', 5); } }
    }
    this.lines(tide); return n;
  }
  private lines(tide: number) {
    const p = this.ropes.geometry.getAttribute('position') as BufferAttribute, c = this.ropes.geometry.getAttribute('color') as BufferAttribute; let n = 0; const add = (a: readonly number[], b: readonly number[], load: number) => { if (n + 2 > p.count) return; C.set(load > 0.6 ? '#ff5a3c' : load > 0.45 ? '#f0ad4a' : '#e9e2c8'); p.setXYZ(n, a[0]!, a[1]!, a[2]!); c.setXYZ(n++, C.r, C.g, C.b); p.setXYZ(n, b[0]!, b[1]!, b[2]!); c.setXYZ(n++, C.r, C.g, C.b); };
    for (const it of this.items.values()) {
      const m = it.row?.moor, q = it.now, d = DIM[it.kind]; if (!m) continue; const fx = Math.sin(q.psi), fy = Math.cos(q.psi), jetty = q.y < -200, qy = jetty ? -206 : 1.3, z = tide - q.T + d.D - 0.6;
      // Head, breast and spring lines at each end, in the order in which a crew sends them ashore.
      const set = [[0.47, 0.6], [-0.47, -0.6], [0.36, 0.22], [-0.36, -0.22], [0.47, 0.56], [-0.47, -0.56], [0.42, 0.46], [-0.42, -0.46], [0.34, 0.2], [-0.34, -0.2], [0.46, 0.53], [-0.46, -0.53], [0.4, 0.43], [-0.4, -0.43], [0.44, 0.5], [-0.44, -0.5]] as const;
      for (let i = 0; i < Math.min(m.lines, set.length); i++) { const [a, b] = set[i]!, sd = Math.abs(a) > 0.45 ? 0.3 : 0.49; add([q.x + fx * a * d.L, z, -(q.y + fy * a * d.L + d.B * sd)], [q.x + fx * b * d.L, jetty ? 8 : 5.8, -qy], m.load); }
    }
    for (const it of this.items.values()) if (it.kind === 'tug' && it.push > 0.05 && it.push < 0.2) { const near = [...this.items.values()].filter((o) => o.row).sort((a, b) => Math.hypot(a.now.x - it.now.x, a.now.y - it.now.y) - Math.hypot(b.now.x - it.now.x, b.now.y - it.now.y))[0]; if (near && near.now.u > 0.3) { const o = near.now, dx = it.now.x - o.x, dy = it.now.y - o.y, along = dx * Math.sin(o.psi) + dy * Math.cos(o.psi), e = Math.sign(along) * DIM[near.kind].L * 0.485; if (Math.abs(along) > DIM[near.kind].L * 0.45) add([it.now.x, tide + 3.2, -it.now.y], [o.x + Math.sin(o.psi) * e, tide - o.T + DIM[near.kind].D, -(o.y + Math.cos(o.psi) * e)], 0.2); } }
    this.ropes.geometry.setDrawRange(0, n); p.needsUpdate = c.needsUpdate = true;
  }
  pick(ray: Ray): { id: string; d: number } | null { let best: { id: string; d: number } | null = null; for (const it of this.items.values()) { const d = DIM[it.kind]; it.node.updateMatrixWorld(); R.copy(ray).applyMatrix4(M.copy(it.node.matrixWorld).invert()); B.min.set(-d.L / 2, 0, -d.B / 2 - 1); B.max.set(d.L / 2, Math.min(d.eye[1], d.D + 9), d.B / 2 + 1); let h = R.intersectBox(B, V); if (!h) { B.min.x = d.eye[0] - 16; B.max.x = d.eye[0] + 2; B.max.y = d.eye[1] + 2; h = R.intersectBox(B, V); } if (h) { const q = h.distanceTo(R.origin); if (!best || q < best.d) best = { id: it.id, d: q }; } } return best; }
  dispose() { for (const m of this.models.values()) m.traverse((o) => (o as Mesh).geometry?.dispose()); this.wakeTex.dispose(); this.wakeGeo.dispose(); this.wakeMat.dispose(); }
}
export function lampWriter(l: Points) { const g = l.geometry, p = g.getAttribute('position') as BufferAttribute, c = g.getAttribute('tint') as BufferAttribute, b = g.getAttribute('beat') as BufferAttribute, z = g.getAttribute('size') as BufferAttribute; return (i: number, at: readonly [number, number, number], color: string, size: number) => { p.setXYZ(i, ...at); C.set(color); c.setXYZ(i, C.r, C.g, C.b); b.setXYZW(i, 1, 0, 0, 0); z.setX(i, size); }; }
const E = new Euler(), C = new Color(), M = new Matrix4(), B = new Box3(), V = new Vector3(), R = new Ray();
