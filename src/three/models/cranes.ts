import { Group, InstancedMesh, Matrix4, type BufferGeometry, type Material } from 'three';
import { STS } from '@/seed/site';
import { RMG } from '@/seed/terminal';
import { Builder } from '../builder';
import { MAT } from '../materials';

/** Crane local axes: x along the rail, y towards the land, z up from the rail. Origin is at the sea-side rail. */
const RED = '#c8502a', DARK = '#8d3519', GREY = '#8a9397', GLASS = '#6d99a8';
export const STS_BEAM = 45; // height of the trolley girder above the rail
function stsFrame() {
  const b = new Builder(), g = STS.landRail - STS.seaRail, w = STS.base / 2 - 2, H = STS_BEAM;
  for (const y of [0, g]) { for (const x of [-w, w]) { b.box(RED, x, y, 3.2, 1.7, 1.7, H - 2).box(DARK, x, y, 0.4, 3.7, 1.3, 1.4); for (const o of [-1.35, -0.45, 0.45, 1.35]) b.box('#33383b', x + o, y, 0.1, 0.7, 0.5, 0.75); } b.box(RED, 0, y, 2.2, 2 * w + 2, 1.4, 1.6).box(RED, 0, y, 16, 2 * w, 1.3, 1.5).box(RED, 0, y, H, 2 * w + 2, 1.6, 2); }
  for (const x of [-w, w]) { b.beam(RED, [x, 0, 17], [x, g, 17], 1.2, 1.4).beam(RED, [x, 0, 18], [x, g, H], 0.7).beam(RED, [x, 0, H + 1], [x, g, H + 1], 1.3, 1.6); }
  for (const x of [-3.2, 3.2]) { b.beam(RED, [x, -3, H + 3], [x, g + STS.backreach, H + 3], 1.1, 2); b.beam(RED, [x * 1.6, 0, H + 2], [x * 0.7, 3, H + 30], 0.9).beam(RED, [x * 1.6, g, H + 2], [x * 0.7, 3, H + 30], 0.7).beam(GREY, [x * 0.7, 3, H + 29], [x, g + STS.backreach - 2, H + 4], 0.35); }
  b.box(RED, 0, 3, H + 29, 6, 1.4, 1.4).box('#e3e6e4', 0, g + 6, H + 4.2, 9, 15, 5).box('#6f787b', 0, g + 6, H + 9.2, 9.6, 15.6, 0.3).box(GREY, w + 1.4, g - 1.5, 3.4, 1.4, 1.6, H - 3).box('#e3e6e4', -w, g + 2.2, 3.4, 5, 2.4, 2.8);
  for (let k = 0; k < 6; k++) b.beam('#c9b037', [w + 0.9, k % 2 ? 1.5 : g - 4, 5 + k * 7], [w + 0.9, k % 2 ? g - 4 : 1.5, 12 + k * 7 > H ? H : 12 + k * 7], 0.6, 0.12);
  return b.build();
}
function stsBoom() { // hinged at y = -3; the local origin is the hinge
  const b = new Builder(), L = STS.outreach + 1;
  for (const x of [-3.2, 3.2]) { b.beam(RED, [x, 0, 0], [x, -L, 0], 1.1, 2).beam(GREY, [x, -28, 1], [x * 0.8, -20, 4], 0.3); for (let y = 4; y < L; y += 8) b.beam(RED, [x, -y, 1], [x, -y - 4, 3.2], 0.25).beam(RED, [x, -y - 4, 3.2], [x, -y - 8, 1], 0.25); b.beam(RED, [x, -4, 3.2], [x, -L + 2, 3.2], 0.35); }
  for (const y of [2, 20, 40, L]) b.beam(RED, [-3.2, -y, 0], [3.2, -y, 0], 0.8);
  b.box('#c0392b', 0, -L, 1, 0.8, 0.8, 1); return b.build();
}
function stay() { return new Builder().beam(GREY, [0, 0, 0], [0, 0, 1], 0.32).build(); } // scaled between two points
function trolley() { const b = new Builder(); b.box('#d9a93a', 0, 0, 1.6, 7.6, 6, 0.8).box(GREY, 0, 0, 2.4, 4, 4, 1.4).box('#e7eaea', 5.2, 4.2, -1.8, 2.4, 2.6, 2.6).box(GLASS, 5.2, 2.85, -1.7, 2.2, 0.1, 2).box(GLASS, 5.2, 3.7, -1.86, 1.8, 1.4, 0.05).box(RED, 5.2, 4.2, 0.8, 0.5, 2, 0.9); return b.build(); }
export function spreaderGeometry() { const b = new Builder(); b.box('#e0b52e', 0, 0, 0.55, 4.4, 1.7, 0.7).box('#c79a1e', 0, -0.7, 0.3, 12, 0.35, 0.4).box('#c79a1e', 0, 0.7, 0.3, 12, 0.35, 0.4).box('#e0b52e', -5.95, 0, 0.15, 0.4, 2.44, 0.45).box('#e0b52e', 5.95, 0, 0.15, 0.4, 2.44, 0.45); for (const x of [-5.9, 5.9]) for (const y of [-1.1, 1.1]) b.box('#33383b', x, y, -0.02, 0.18, 0.18, 0.2); return b.build(); }
function rope() { return new Builder().box('#2b3033', 0, 0, 0, 0.09, 0.09, 1, false).build(); }
function reel() { const b = new Builder(); for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283, c = ((i + 1) / 16) * 6.283; b.beam('#d9a93a', [Math.cos(a) * 2.4, 0, Math.sin(a) * 2.4], [Math.cos(c) * 2.4, 0, Math.sin(c) * 2.4], 0.5, 0.5); if (i % 4 === 0) b.beam('#22282b', [0, 0, 0], [Math.cos(a) * 2.4, 0, Math.sin(a) * 2.4], 0.3); } return b.build(); }
function rtgFrame() { // origin in the middle of the runway on the south wheel line, span towards +y
  const b = new Builder(), Y = '#d9a02b', s = 23.5, H = 21;
  for (const y of [0, s]) { for (const x of [-3.6, 3.6]) { b.box(Y, x, y, 1.6, 0.8, 0.9, H - 1.6); for (const o of [-1.1, 1.1]) b.cyl('#24282a', x + o, y - 0.3, 0.05, 0, 0.01, 3).box('#24282a', x + o, y, 0, 1.45, 0.55, 1.45); } b.box(Y, 0, y, 1.5, 9.6, 0.9, 1).box('#e7eaea', 0, y + (y ? 1.4 : -1.4), 1.7, 4.4, 1.8, 2.3); }
  for (const x of [-3.6, 3.6]) b.beam(Y, [x, -0.6, H], [x, s + 0.6, H], 0.9, 1.5); b.box(Y, 0, -0.4, H - 0.5, 8, 0.7, 1).box(Y, 0, s + 0.4, H - 0.5, 8, 0.7, 1); return b.build();
}
function rmgFrame() { // origin in the middle on the south rail, span towards +y, over four tracks and one truck lane
  const b = new Builder(), Y = '#3f7d9c', s = RMG.north - RMG.south, H = RMG.height;
  for (const y of [0, s]) { for (const x of [-5, 5]) b.box(Y, x, y, 1.3, 1, 1.1, H - 1.3).box('#2f6079', x, y, 0.25, 3.4, 1.1, 1.1); b.box(Y, 0, y, 1.4, 11, 1, 1.1); for (const x of [-6, -4, 4, 6]) b.box('#33383b', x, y, 0.1, 0.8, 0.45, 0.6); }
  for (const x of [-4.6, 4.6]) b.beam(Y, [x, -1, H + 0.6], [x, s + 1, H + 0.6], 1.2, 2.2); for (const y of [-0.8, s + 0.8]) b.box(Y, 0, y, H - 0.3, 10, 0.8, 1.4); b.box('#e7eaea', -7, 4, H - 1, 2.4, 6, 2.6); return b.build();
}
function rtgTrolley() { const b = new Builder(); b.box('#5b6b74', 0, 0, 0.9, 7.6, 3.4, 1.5).box('#e7eaea', 2.8, 2.6, -2.2, 1.8, 1.9, 2.3).box(GLASS, 2.8, 1.6, -2, 1.7, 0.1, 1.9); return b.build(); }

export class Parts {
  mesh: InstancedMesh;
  constructor(name: string, geo: BufferGeometry, mat: Material, n: number, parent: Group) { this.mesh = new InstancedMesh(geo, mat, n); this.mesh.name = name; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; parent.add(this.mesh); }
  set(i: number, m: Matrix4) { this.mesh.setMatrixAt(i, m); this.mesh.instanceMatrix.needsUpdate = true; }
}
/** Where every moving part of a crane is. The engine writes it, the scene only draws it. */
export interface StsPose { x: number; boom: number /* 0 down, 1 up */; trolley: number /* metres from the sea rail, positive to sea */; hoist: number /* spreader height above the quay */; sway: number; length: 20 | 40 }
export interface RtgPose { x: number; y: number; trolley: number; hoist: number; /** the load hangs this far to the south of the trolley */ sway?: number; length: 20 | 40 }
const M = new Matrix4(), T = new Matrix4(), SC = new Matrix4(), R = new Matrix4();
export class Cranes {
  group = new Group();
  private s: Record<'frame' | 'boom' | 'stay' | 'trolley' | 'spreader' | 'rope' | 'reel', Parts>; private r: Record<'frame' | 'trolley' | 'spreader' | 'rope', Parts>;
  private m: Parts;
  constructor(readonly nSts: number, readonly nRtg: number, readonly nRmg: number) {
    const g = this.group; g.name = 'cranes'; const p = MAT.paint, sp = spreaderGeometry(), rp = rope();
    this.s = { frame: new Parts('sts-frame', stsFrame(), p, nSts, g), boom: new Parts('sts-boom', stsBoom(), p, nSts, g), stay: new Parts('sts-stay', stay(), MAT.steel, nSts * 4, g), trolley: new Parts('sts-trolley', trolley(), p, nSts, g), spreader: new Parts('sts-spreader', sp, p, nSts, g), rope: new Parts('sts-rope', rp, MAT.steel, nSts * 4, g), reel: new Parts('sts-reel', reel(), p, nSts, g) };
    const n = nRtg + nRmg; this.m = new Parts('rmg-frame', rmgFrame(), p, nRmg, g);
    this.r = { frame: new Parts('rtg-frame', rtgFrame(), p, nRtg, g), trolley: new Parts('rtg-trolley', rtgTrolley(), p, n, g), spreader: new Parts('rtg-spreader', sp, p, n, g), rope: new Parts('rtg-rope', rp, MAT.steel, n * 4, g) };
  }
  setSts(i: number, q: StsPose, base: number) {
    const X = q.x, Z = -STS.seaRail, H = base + STS_BEAM;
    this.s.frame.set(i, M.makeTranslation(X, base, Z));
    const a = q.boom * 1.38, hy = H + 3, hz = Z + 3; // hinge
    this.s.boom.set(i, M.makeTranslation(X, hy, hz).multiply(R.makeRotationX(-a)));
    [[-3, 28], [3, 28], [-3, 56], [3, 56]].forEach(([dx, l], k) => { const py = hy + Math.sin(a) * l! + 2 * Math.cos(a), pz = hz + Math.cos(a) * l!; this.line(this.s.stay, i * 4 + k, X + dx! * 0.7, H + 30, Z - 3, X + dx!, py, pz); });
    const tz = Z + q.trolley, ty = H + 0.4;
    this.s.trolley.set(i, M.makeTranslation(X, ty, tz));
    this.s.spreader.set(i, M.makeTranslation(X, base + q.hoist, tz + q.sway).multiply(SC.makeScale(q.length === 40 ? 1 : 0.5, 1, 1)));
    this.ropes(this.s.rope, i, X, ty + 1.6, tz, base + q.hoist + 1.2, tz + q.sway, 1.9);
    this.s.reel.set(i, M.makeTranslation(X - 11.5, base + 4.6, Z - 31.5).multiply(R.makeRotationZ(-q.x / 2.4)));
  }
  setRtg(i: number, q: RtgPose, base: number) { this.r.frame.set(i, M.makeTranslation(q.x, base, -q.y)); this.hang(i, q, base, 21); }
  setRmg(i: number, q: RtgPose, base: number) { this.m.set(i, M.makeTranslation(q.x, base, -q.y)); this.hang(this.nRtg + i, q, base, RMG.height + 1.2); }
  private hang(i: number, q: RtgPose, base: number, top: number) { const lz = -(q.y + q.trolley) + (q.sway ?? 0);
    const ty = base + top, tz = -(q.y + q.trolley); this.r.trolley.set(i, M.makeTranslation(q.x, ty, tz)); this.r.spreader.set(i, M.makeTranslation(q.x, base + q.hoist, lz).multiply(SC.makeScale(q.length === 40 ? 1 : 0.5, 1, 1))); this.ropes(this.r.rope, i, q.x, ty + 0.9, tz, base + q.hoist + 1.2, lz, 1.9);
  }
  private ropes(p: Parts, i: number, x: number, y1: number, z1: number, y0: number, z0: number, w: number) { [[-w, -0.7], [w, -0.7], [-w, 0.7], [w, 0.7]].forEach(([dx, dz], k) => this.line(p, i * 4 + k, x + dx!, y0, z0 + dz!, x + dx! * 1.15, y1, z1 + dz! * 1.6)); }
  private line(p: Parts, i: number, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, l = Math.hypot(dx, dy, dz) || 0.01, yaw = Math.atan2(dx, dz), pitch = Math.acos(dy / l);
    p.set(i, M.makeTranslation(x0, y0, z0).multiply(T.makeRotationY(yaw)).multiply(R.makeRotationX(pitch)).multiply(SC.makeScale(1, l, 1)));
  }
}
