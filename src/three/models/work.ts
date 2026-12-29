import { Color, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Ray, Vector3, Box3, type BufferGeometry, type Points } from 'three';
import type { CraneRow, VehRow, YardView } from '@/engine/modules/yard';
import type { ShipKind } from '@/seed/ships';
import { bays } from '@/engine/terminal/stow';
import { CONTAINER, QUAY, RAIL, STS, YARD, type P2 } from '@/seed/site';
import { DRIVE, RMG, TRAIN, slotX, wagonX } from '@/seed/terminal';
import { Builder } from '../builder';
import { MAT } from '../materials';
import type { Containers } from './containers';
import type { Cranes } from './cranes';
import { Covers, panelSize, ShipCargo } from './cargo';
import { lampWriter, type Fleet } from './ships';

/** Vehicles use x forward and z up. The cab turns around the coupling, the trailer runs behind it. */
export function wheel(b: Builder, x: number, y: number, r = 0.5) {
  const N = 10, p = (k: number, q: number, yy: number) => [x + Math.cos((k / N) * 6.2832) * q, yy, r + Math.sin((k / N) * 6.2832) * q];
  for (const s of [-1, 1]) for (let k = 0; k < N; k++) { const a = s * (y + 0.22), c = s * (y - 0.22), q = s > 0 ? [k + 1, k] as const : [k, k + 1] as const; b.quad(p(q[0], r, a), p(q[1], r, a), p(q[1], r, c), p(q[0], r, c), '#1f2224').quad(p(q[1], r, a), p(q[0], r, a), p(q[0], r * 0.5, a), p(q[1], r * 0.5, a), '#26292b').quad(p(q[1], r * 0.5, a), p(q[0], r * 0.5, a), [x, a, r], [x, a, r], '#9aa1a4'); }
}
function tractorCab() { const b = new Builder(); b.box('#3a4145', 1.9, 0, 0.55, 5.8, 1, 0.35).box('#ffffff', 3.9, 0.55, 0.75, 1.7, 1.3, 2.3).box('#27333a', 3.98, 0.55, 1.75, 1.66, 1.34, 0.85, false).box('#ffffff', 3.8, -0.65, 0.75, 1.9, 1, 1.1).box('#2c3236', 3, -0.75, 0.9, 0.35, 0.35, 2.3).box('#f0a52a', 3.6, 0.55, 3.05, 0.3, 0.3, 0.22); wheel(b, 3.9, 1.05); wheel(b, 0.2, 1.05); return b.build(); }
export function truckCab() { const b = new Builder(); b.box('#33393d', 1.8, 0, 0.6, 5.6, 1, 0.35).box('#ffffff', 3.75, 0, 0.6, 2.2, 2.45, 2.55).box('#ffffff', 3.4, 0, 3.15, 1.4, 2.3, 0.45).box('#22303a', 4.82, 0, 1.95, 0.1, 2.2, 0.95, false).box('#22303a', 4.1, 0, 2, 0.9, 2.5, 0.8, false).box('#2a2f33', 4.85, 0, 0.5, 0.14, 2.4, 0.5).box('#b9bec0', 2.4, -1.05, 0.55, 1.1, 0.45, 0.6); wheel(b, 4, 1.05); wheel(b, 0.6, 1.05); wheel(b, -0.6, 1.05); return b.build(); }
/** Origin at the coupling, the load bed runs to the back. */
function trailer(yard: boolean) { const b = new Builder(), c = yard ? '#c9a227' : '#4a5257'; for (const y of [-0.55, 0.55]) b.beam(c, [2, y, 1.15], [-10.2, y, 1.15], 0.22, 0.42); for (const x of [2, -1.9, -4, -6.1, -10.1]) b.box(c, x, 0, 1.18, 0.3, 2.44, 0.24); b.box('#c0392b', -10.3, 0, 0.75, 0.1, 2.3, 0.35); for (const x of yard ? [-8.6, -9.8] : [-7.2, -8.5, -9.8]) wheel(b, x, 1); if (yard) for (const y of [-1.25, 1.25]) for (const x of [1.9, -10]) b.box(c, x, y, 1.3, 0.3, 0.12, 0.7); else b.box('#33393d', -2.4, 0, 0.4, 0.2, 1.6, 0.8); return b.build(); }
function wagon() { const b = new Builder(); for (const y of [-0.9, 0.9]) b.beam('#6b4f3a', [-9.3, y, 1.18], [9.3, y, 1.18], 0.28, 0.5); for (const x of [-9.2, -6.2, -3.1, 0, 3.1, 6.2, 9.2]) b.box('#6b4f3a', x, 0, 1.05, 0.35, 2.4, 0.38); for (const x of [-7, 7]) { b.box('#33302c', x, 0, 0.55, 2.8, 2, 0.45); for (const o of [-0.9, 0.9]) wheel(b, x + o, 0.75, 0.45); } for (const x of [-9.7, 9.7]) b.box('#26282a', x, 0, 0.95, 0.5, 0.5, 0.4); return b.build(); }
export function loco() { const b = new Builder(), c = '#2c6e58'; b.box('#33302c', 0, 0, 0.9, 19, 2.7, 0.6).box(c, 1.5, 0, 1.5, 13, 2.1, 2.2).box(c, -6.6, 0, 1.5, 3, 2.9, 2.9).box('#22303a', -6.6, 0, 3.1, 3.1, 2.95, 0.8, false).box('#e7d13a', 9.3, 0, 0.9, 0.2, 2.7, 0.9).box('#e7d13a', -9.4, 0, 0.9, 0.2, 2.7, 0.9).box('#4a5257', 2.5, 0, 3.7, 3, 1.4, 0.35); for (const x of [-5.6, 5.6]) for (const o of [-1.5, 0, 1.5]) wheel(b, x + o, 0.75, 0.55); return b.build(); }

const M = new Matrix4(), B = new Box3(), V = new Vector3(), R = new Ray(), C = new Color(), UP = new Vector3(0, 1, 0);
class Row {
  mesh: InstancedMesh; private n = 0;
  constructor(name: string, geo: BufferGeometry, max: number, parent: Group, paint = MAT.paint) { this.mesh = new InstancedMesh(geo, paint, max); this.mesh.name = name; this.mesh.instanceMatrix.setUsage(DynamicDrawUsage); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.count = 0; parent.add(this.mesh); }
  start() { this.n = 0; }
  add(x: number, y: number, z: number, turn: number, color?: string) { if (this.n >= this.mesh.instanceMatrix.count) return; this.mesh.setMatrixAt(this.n, M.makeRotationY(turn).setPosition(x, z, -y)); if (color) this.mesh.setColorAt(this.n, C.set(color)); this.n++; }
  done() { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true; }
}
const CABS = ['#e9ecec', '#c23a2e', '#2f6fa8', '#e2b23a', '#3d8a5a', '#8b4fa0', '#e9ecec', '#d8762b'];
const LAND = QUAY + DRIVE.land, G = QUAY + 0.08;

/** The line to the city, measured from the west end of the tracks. */
const LEAD = RAIL.lead, LEN = LEAD.map((p, i) => (i ? Math.hypot(p[0] - LEAD[i - 1]![0], p[1] - LEAD[i - 1]![1]) : 0));
export function railPoint(track: number, x: number): P2 {
  if (x >= RAIL.x0) return [x, RAIL.y[track]!]; let d = RAIL.x0 - x; const k = Math.min(1, d / 150), off = (RAIL.y[track]! - LEAD[0]![1]) * (1 - k * k * (3 - 2 * k)); let i = 1; while (i < LEAD.length - 1 && d > LEN[i]!) d -= LEN[i++]!; const a = LEAD[i - 1]!, b = LEAD[i]!, f = d / LEN[i]!; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f + off];
}
interface Glide { a: number[]; b: number[]; now: number[] }
/** Everything that moves in the container terminal. Like the ships it glides between the last two known places. */
export class Work {
  group = new Group(); view: YardView | null = null; moved = false; /** asks the app for the cargo plan of a ship */ want: ((call: string) => void) | null = null;
  /** A crane that a person drives now. Its place comes from the levers, not from the last two known places. */ hand: { id: string; x: number; t: number; y: number; h: number; len: number } | null = null;
  private things = new Map<string, Glide>(); private wall = 0; private step = 1000; private at = -1; private cab: Row; private cab2: Row; private bed: Row; private bed2: Row; private wagons: Row; private locos: Row; private covers: Covers; private cargo = new Map<string, { c: ShipCargo; call: string; ship: string; real: boolean }>(); private asked = new Set<string>(); private sway = new Float32Array(16); private rows = new Map<string, CraneRow | VehRow>();
  constructor(private cranes: Cranes, private boxes: Containers, private fleet: Fleet) {
    const g = this.group; g.name = 'work'; this.cab = new Row('tractors', tractorCab(), 60, g); this.cab2 = new Row('trucks', truckCab(), 200, g); this.bed = new Row('trailers', trailer(true), 60, g); this.bed2 = new Row('trailers-road', trailer(false), 200, g); this.wagons = new Row('wagons', wagon(), TRAIN.wagons * 4, g); this.locos = new Row('locos', loco(), 4, g); this.covers = new Covers(160, g);
    boxes.onShip = (b, on) => { const w = b.at[0] === 'ship' ? this.cargo.get(b.at[1]) : undefined; if (w?.real) { w.c.put(b, on); this.moved = true; } };
  }
  reset() { for (const w of this.cargo.values()) w.c.dispose(); this.cargo.clear(); this.asked.clear(); this.at = -1; }
  /** The answer to `want`. */
  plan(call: string, cells: Int32Array) { const w = this.view?.ships.find((q) => q.call === call); this.asked.delete(call); if (w) this.dress(call, w.ship, w.kind, cells); }
  private dress(call: string, ship: string, kind: ShipKind, cells: Int32Array | null) { this.cargo.get(call)?.c.dispose(); this.cargo.set(call, { c: new ShipCargo(kind, cells, cells ? this.boxes.boxes.values() : [], call, this.boxes.mats), call, ship, real: !!cells }); this.moved = true; }
  read(v: YardView, time: number, wall: number) {
    if (time === this.at) return; const jump = this.at < 0 || time < this.at || time - this.at > 130; this.step = jump ? 1 : Math.min(1500, Math.max(120, wall - this.wall)); this.wall = wall; const dt = time - this.at; this.at = time; this.view = v; this.rows.clear(); const live = new Set<string>();
    const put = (id: string, b: number[], far: number) => { live.add(id); const o = this.things.get(id); if (!o) { this.things.set(id, { a: b, b, now: [...b] }); return; } o.a = jump || Math.hypot(b[0]! - o.b[0]!, b[1]! - o.b[1]!) > far ? b : [...o.now]; o.b = b; };
    v.cranes.forEach((c, i) => { this.rows.set(c.id, c); if (c.kind === 'sts') { const old = this.things.get(c.id)?.b[4] ?? 0; this.sway[i] = Math.max(-0.9, Math.min(0.9, ((c.vy - old) / Math.max(1, dt)) * 1.1)); } put(c.id, [c.x, c.y, c.h, c.boom, c.vy, c.len, this.sway[i] ?? 0], 900); });
    for (const c of v.veh) { this.rows.set(c.id, c); put(c.id, c.body, 30 + dt * 30); } for (const t of v.trains) if (t.phase !== 'due') put(t.id, [t.x, t.track, t.loco], 900);
    for (const id of this.things.keys()) if (!live.has(id)) { this.things.delete(id); this.moved = true; }
    // Cargo on ships. Until the plan is known, a ship carries a usual deck load.
    for (const w of v.ships) { const o = this.cargo.get(w.call); if (!o?.real && !this.asked.has(w.call) && this.want) { this.asked.add(w.call); this.want(w.call); } if (o?.real) { const off: [number, number][] = [...w.covers]; for (const c of v.cranes) if (c.call === w.call && c.cover >= 0) off.push([c.bay, c.cover]); if (o.c.plates(off, w.open)) this.moved = true; } }
    for (const it of this.fleet.items.values()) if (it.row?.call && (it.kind === 'large' || it.kind === 'medium' || it.kind === 'feeder') && ![...this.cargo.values()].some((c) => c.ship === it.id)) this.dress('~' + it.id, it.id, it.kind, null);
    for (const [k, w] of this.cargo) { const it = this.fleet.items.get(w.ship); if (!it || (!w.real && v.ships.some((q) => q.ship === w.ship && this.cargo.get(q.call)?.real))) { w.c.dispose(); this.cargo.delete(k); continue; } if (w.c.group.parent !== it.node) it.node.add(w.c.group); }
  }
  update(wall: number, lights: Points, n: number): number {
    const v = this.view; if (!v) return n; const f = Math.min(1, (wall - this.wall) / this.step); for (const g of this.things.values()) for (let i = 0; i < g.b.length; i++) { const q = g.a[i]! + (g.b[i]! - g.a[i]!) * f; if (Math.abs(q - g.now[i]!) > 0.004) this.moved = true; g.now[i] = q; }
    const lamp = lampWriter(lights), max = lights.geometry.getAttribute('position').count - 3; this.covers.start(); let ns = 0, nr = 0, nm = 0;
    const me = this.hand; v.cranes.forEach((c) => {
      const own = me?.id === c.id ? me : null; if (own) { const o = this.things.get(c.id)!.now; o[0] = own.x; o[1] = own.t; o[2] = own.h; o[5] = own.len; this.moved = true; }
      const p = this.things.get(c.id)!.now, [x, y, h, boom, , len, sw] = p as [number, number, number, number, number, number, number], size = len > 30 ? 40 : 20, sway = own ? own.t - own.y : sw * Math.min(1, Math.max(0, (42 - h) / 20)); if (c.kind === 'sts') this.cranes.setSts(ns++, { x, boom, trolley: STS.seaRail - y, hoist: h, sway, length: size }, QUAY); else if (c.kind === 'rtg') { const b = YARD.block(c.row * 3).y - 2.2; this.cranes.setRtg(nr++, { x, y: b, trolley: y - b, hoist: h, sway: own ? sway : 0, length: size }, QUAY + 0.1); } else this.cranes.setRmg(nm++, { x, y: RMG.south, trolley: y - RMG.south, hoist: h, length: size }, QUAY);
      const z = QUAY + h - CONTAINER.h, yy = y - (c.kind === 'sts' || own ? sway : 0); if (c.cover >= 0) { const w = v.ships.find((q) => q.call === c.call); if (w) this.covers.add(x, yy, QUAY + h - 0.8, panelSize(w.kind).w, panelSize(w.kind).d); }
      c.boxes.forEach((id, k) => this.boxes.ride(id, x + (c.boxes.length > 1 ? (k ? -3.08 : 3.08) : 0), yy, z, 0));
    });
    for (const w of v.ships) { const seen = new Map<number, number>(), b = bays(w.kind), s = panelSize(w.kind); for (const [bay] of w.covers) { const k = seen.get(bay) ?? 0; seen.set(bay, k + 1); this.covers.add(w.x + b.a[bay]!, 43, QUAY + 0.1 + k * 0.9, s.w, s.d); } } this.covers.done();
    for (const r of [this.cab, this.cab2, this.bed, this.bed2, this.wagons, this.locos]) r.start();
    for (const c of v.veh) { // front of the cab, coupling, rear axles
      const [fx, fy, hx, hy, rx, ry] = this.things.get(c.id)!.now as [number, number, number, number, number, number], a = Math.atan2(fy - hy, fx - hx), t = Math.atan2(hy - ry, hx - rx), tr = c.k === 'tractor', num = Number(c.id.split('-')[1]); (tr ? this.cab : this.cab2).add(hx, hy, G, a, tr ? '#e8ecec' : CABS[num % CABS.length]); (tr ? this.bed : this.bed2).add(hx, hy, G, t);
      const one = c.load[0] === c.load[1]; c.load.forEach((id, k) => { if (!id || (one && k)) return; const d = -4 + (one ? 0 : k ? -3.08 : 3.08); this.boxes.ride(id, hx + Math.cos(t) * d, hy + Math.sin(t) * d, LAND, t); });
      if (n + 2 < max) { const cx = Math.cos(a), sx = Math.sin(a); for (const o of [-0.8, 0.8]) lamp(n++, [hx + cx * 5.1 - sx * o, G + 1, -(hy + sx * 5.1 + cx * o)], '#fff2d2', 1.5); lamp(n++, [hx - Math.cos(t) * 10.5, G + 1, -(hy - Math.sin(t) * 10.5)], '#ff2a1a', 0.9); }
    }
    for (const t of v.trains) { const g = this.things.get(t.id); if (!g) continue; const [x, , l] = g.now as [number, number, number], off = x - TRAIN.front; for (let w = 0; w < t.n; w++) { const q = wagonX(w) + off, p0 = railPoint(t.track, q - 7), p1 = railPoint(t.track, q + 7), a = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]), cx = (p0[0] + p1[0]) / 2, cy = (p0[1] + p1[1]) / 2; this.wagons.add(cx, cy, QUAY + 0.15, a); TRAINS.set(t.id + '.' + w, [cx, cy, a]); } const q = x + 10.6 + l, p0 = railPoint(t.track, q - 6), p1 = railPoint(t.track, q + 6), a = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]); this.locos.add((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, QUAY + 0.15, a); if (n + 2 < max) for (const o of [-0.8, 0.8]) lamp(n++, [(p0[0] + p1[0]) / 2 + Math.cos(a) * 9.6, QUAY + 2, -((p0[1] + p1[1]) / 2 + Math.sin(a) * 9.6 + o)], '#fff2d2', 3); }
    for (const r of [this.cab, this.cab2, this.bed, this.bed2, this.wagons, this.locos]) r.done();
    for (const id of this.boxes.riding) { const b = this.boxes.boxes.get(id)!; if (b.at[0] !== 'train') continue; const w = TRAINS.get(b.at[1] + '.' + b.at[2]); if (!w) continue; const d = slotX(b.at[3], b.size); this.boxes.ride(id, w[0] + Math.cos(w[2]) * d, w[1] + Math.sin(w[2]) * d, LAND + 0.05, w[2]); }
    return n;
  }
  /** Where a crane, vehicle or train is now, and how big it is. */
  where(id: string): { x: number; y: number; z: number; size: [number, number, number]; turn: number } | null {
    const p = this.things.get(id)?.now; if (!p) return null; const x = p[0]!; if (id.startsWith('STS')) return { x, y: 5, z: QUAY, size: [24, 110, 78], turn: 0 }; if (id.startsWith('RTG')) return { x, y: YARD.block((this.rows.get(id) as CraneRow).row * 3).y + 9.5, z: QUAY, size: [10, 25, 24], turn: 0 }; if (id.startsWith('RMG')) return { x, y: (RMG.south + RMG.north) / 2, z: QUAY, size: [15, 62, 19], turn: 0 };
    if (id.startsWith('TRN')) { const q = railPoint(p[1]!, x - 40); return { x: q[0], y: q[1], z: QUAY, size: [90, 3.4, 5], turn: 0 }; } return { x: (p[2]! + p[4]!) / 2 + (p[0]! - p[2]!) * 0.3, y: (p[3]! + p[5]!) / 2 + (p[1]! - p[3]!) * 0.3, z: QUAY, size: [17, 3, 4.3], turn: Math.atan2(p[3]! - p[5]!, p[2]! - p[4]!) };
  }
  pick(ray: Ray): { id: string; d: number } | null {
    let best: { id: string; d: number } | null = null; for (const id of this.things.keys()) { const w = this.where(id)!, [l, b, h] = w.size; R.origin.copy(ray.origin).sub(V.set(w.x, w.z, -w.y)).applyAxisAngle(UP, -w.turn); R.direction.copy(ray.direction).applyAxisAngle(UP, -w.turn); B.min.set(-l / 2, 0, -b / 2); B.max.set(l / 2, h, b / 2); if (id.startsWith('STS')) { B.min.set(-l / 2 + 1, 0, -29); B.max.set(l / 2 - 1, h, 3); } if (id.startsWith('RTG') || id.startsWith('RMG')) B.min.y = h * 0.6; const at = R.intersectBox(B, V); if (at) { const d = at.distanceTo(R.origin); if (!best || d < best.d) best = { id, d }; } } return best;
  }
  /** Eye and trolley of a quay crane, for the view from the cabin. */
  cabin(id: string) { const p = this.things.get(id)?.now; return p ? { x: p[0]!, y: p[1]! } : null; }
  dispose() { for (const w of this.cargo.values()) w.c.dispose(); this.cargo.clear(); }
}
const TRAINS = new Map<string, [number, number, number]>();
