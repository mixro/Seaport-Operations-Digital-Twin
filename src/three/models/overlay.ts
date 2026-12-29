import { CircleGeometry, Color, DynamicDrawUsage, Group, InstancedMesh, Matrix4, MeshBasicMaterial, OctahedronGeometry, Quaternion, SphereGeometry, Vector3, BoxGeometry, type BufferGeometry, type PerspectiveCamera } from 'three';
import type { Snapshot } from '@/engine/core/types';
import type { CallsView } from '@/engine/modules/calls';
import type { NatureView } from '@/engine/modules/nature';
import type { SafetyView } from '@/engine/modules/safety';
import type { YardView } from '@/engine/modules/yard';
import { STATION } from '@/engine/modules/nature';
import { STATIC_ASSETS } from '@/seed/assets';
import { pathOfAsset, placeOf, type Edge } from '@/seed/links';
import { FENCE, ZONES } from '@/seed/safety';
import { BERTHS, QUAY, YARD, type P2 } from '@/seed/site';
import { TRAIL, trails, trailState } from '@/store/trails';
import { alarmRows } from '@/store/status';
import type { LayerId } from '@/store/scene';
import type { Containers } from './containers';
import type { Fleet } from './ships';
import { DIM } from './ships';

export const TONE = { ok: '#35c46f', p1: '#ff3b30', p2: '#ff9f1c', p3: '#ffd84d', p4: '#6bb8ff', up: '#ffb000', down: '#38c6ff', sea: '#ff5ea8', land: '#ff7a59', trail: '#ffffff', noise: '#c58bff', dust: '#d9a441' } as const;
export const heat = (k: number) => (k < 0.5 ? '#35c46f' : k < 0.65 ? '#a8d04a' : k < 0.8 ? '#ffd84d' : k < 0.9 ? '#ff9f1c' : '#ff3b30');
/** Colour and shape together: a waiting time is also shown by the height of its column. */
export const waitTone = (min: number, slow: boolean) => (min < (slow ? 60 : 5) ? '#a8d04a' : min < (slow ? 240 : 15) ? '#ffd84d' : min < (slow ? 720 : 30) ? '#ff9f1c' : '#ff3b30');

const M = new Matrix4(), Q = new Quaternion(), P = new Vector3(), S = new Vector3(), C = new Color(), A = new Vector3(), D = new Vector3(), X = new Vector3(1, 0, 0), ID = new Quaternion(), ZERO = new Matrix4().makeScale(0, 0, 0);
/** A pool of equal bodies. Only the first `n` are drawn. */
class Pool {
  mesh: InstancedMesh; n = 0;
  constructor(g: BufferGeometry, readonly most: number, opacity: number, name: string, order = 11) { this.mesh = new InstancedMesh(g, new MeshBasicMaterial({ transparent: true, opacity, depthTest: false, depthWrite: false, toneMapped: false, fog: false }), most); this.mesh.name = name; this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.instanceMatrix.setUsage(DynamicDrawUsage); this.mesh.setMatrixAt(0, ZERO); this.mesh.setColorAt(0, C.set('#fff')); this.mesh.count = 0; }
  begin() { this.n = 0; }
  put(color: string) { if (this.n >= this.most) return; this.mesh.setMatrixAt(this.n, M); this.mesh.setColorAt(this.n, C.set(color)); this.n++; }
  end() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true; }
}
const flat = () => { const g = new CircleGeometry(1, 40); g.rotateX(-Math.PI / 2); return g; };
const SHOWN = new Set(['building', 'sts', 'tank', 'silo', 'berth', 'waterTank', 'pump', 'solar', 'sub', 'shore', 'unl', 'belt', 'mhc', 'vru', 'ramp', 'rail', 'rmg', 'chiller', 'separator', 'lighthouse', 'firepump']);
const LAND: P2[] = [...FENCE.flatMap((f) => f.line), [-1450, 0]];

/** The information layers of the 3D port. Everything here is drawn from the snapshot; no value is made here. */
export class Overlay {
  group = new Group(); on: Partial<Record<LayerId, boolean>> = {}; private f = 0; private edges: Edge[] = []; private from: string | null = null; private ways: { a: Vector3; b: Vector3; top: number; color: string }[] = []; private trailN = -1; private dirty = true;
  private disc = new Pool(flat(), 420, 0.34, 'layer-ground', 6); private bar = new Pool(new BoxGeometry(1, 1, 1), 700, 0.78, 'layer-bars'); private seg = new Pool(new BoxGeometry(1, 1, 1), 1400, 0.85, 'layer-lines', 10); private arc = new Pool(new BoxGeometry(1, 1, 1), 1500, 0.9, 'layer-path', 12); private bead = new Pool(new SphereGeometry(1, 10, 8), 160, 1, 'layer-beads', 13); private pin = new Pool(new OctahedronGeometry(1), 220, 0.95, 'layer-status', 12); private wake = new Pool(new BoxGeometry(1, 1, 1), 7000, 0.6, 'layer-trails', 8);
  constructor() { for (const p of [this.disc, this.bar, this.seg, this.arc, this.bead, this.pin, this.wake]) this.group.add(p.mesh); this.group.name = 'layers'; }
  layer(id: LayerId, on: boolean) { this.on[id] = on; this.dirty = true; }
  /** The chosen asset. Its suppliers get amber lines, what depends on it gets blue lines. */
  select(id: string | null) { if (this.from === id) return; this.from = id; this.edges = id ? pathOfAsset(id) : []; this.ways = []; const seen = new Set<string>(); for (const e of this.edges) { const k = e.from + '>' + e.to, a = placeOf(e.from), b = placeOf(e.to); if (!a || !b || seen.has(k)) continue; seen.add(k); const l = Math.hypot(a[0] - b[0], a[1] - b[1]); if (l < 1) continue; this.ways.push({ a: new Vector3(a[0], a[2], -a[1]), b: new Vector3(b[0], b[2], -b[1]), top: 10 + l * 0.16, color: e.way === 'up' ? TONE.up : TONE.down }); } this.dirty = true; }
  private line(p: Pool, a: Vector3, b: Vector3, w: number, h: number, color: string) { D.copy(b).sub(a); const l = D.length(); if (l < 0.01) return; Q.setFromUnitVectors(X, D.divideScalar(l)); M.compose(P.copy(a).addScaledVector(D, l / 2), Q, S.set(l, h, w)); p.put(color); }
  private ring(x: number, y: number, r: number, color: string, w = 2.4) { const n = Math.min(48, 12 + Math.round(r / 8)); for (let i = 0; i < n; i += 2) { const a = (i / n) * 2 * Math.PI, b = ((i + 1.25) / n) * 2 * Math.PI; this.line(this.seg, new Vector3(x + Math.cos(a) * r, QUAY + 1, -(y + Math.sin(a) * r)), new Vector3(x + Math.cos(b) * r, QUAY + 1, -(y + Math.sin(b) * r)), w, 1, color); } }
  private spot(x: number, y: number, z: number, r: number, color: string) { M.compose(P.set(x, z, -y), ID, S.set(r, 1, r)); this.disc.put(color); }
  private slab(x: number, y: number, z: number, w: number, d: number, h: number, color: string) { M.compose(P.set(x, z + h / 2, -y), ID, S.set(w, h, d)); this.bar.put(color); }
  update(s: Snapshot, t: number, camera: PerspectiveCamera, fleet: Fleet, box: Containers, tide: number, still: boolean) {
    const on = this.on, path = on.path && this.ways.length > 0;
    if (path || this.arc.n) this.path(path ? this.ways : [], camera, still ? 0.5 : t);
    if (on.trails) this.trail(camera, tide); else if (this.wake.n) { this.wake.begin(); this.wake.end(); this.trailN = -1; }
    if (!this.dirty && this.f++ % 12) return; if (!this.dirty && !(on.status || on.density || on.wait || on.danger || on.zones || on.air) && !this.disc.n && !this.bar.n && !this.seg.n && !this.pin.n) return;
    this.dirty = false; for (const p of [this.disc, this.bar, this.seg, this.pin]) p.begin(); const y = s.views.yard as YardView, c = s.views.calls as CallsView, safe = s.views.safety as SafetyView, live = safe.list.filter((q) => !q.end && q.known);
    if (on.density) y.fill.forEach((n, i) => { const b = YARD.block(i), k = n / (YARD.bays * YARD.wide * YARD.tiers), shut = y.shut.includes(i); this.slab(b.x + YARD.length / 2, b.y + 7.8, QUAY + 14.5, YARD.length, 15.6, 0.5 + k * 9, shut ? '#6b7780' : heat(k)); });
    if (on.wait) { for (const q of c.calls) { if (q.status !== 'anchor') continue; const m = Object.values(q.waited).reduce((a, n) => a + n, 0); const i = fleet.items.get(q.ship); if (i) this.slab(i.now.x, i.now.y, 30, 34, 34, 30 + Math.min(260, m / 60 / 4), waitTone(m / 60, true)); } for (const v of y.veh) if (v.wait > 45) this.slab(v.x, v.y, QUAY + 5, 2.6, 2.6, 3 + Math.min(60, v.wait / 40), waitTone(v.wait / 60, false)); }
    if (on.danger) { for (const b of box.boxes.values()) if (b.type === 'dg') { const p = box.spot(b.id); if (p) this.slab(p.x, p.y, p.z - 0.15, p.l + 0.5, 2.9, 3, TONE.p1); } for (const a of STATIC_ASSETS) if (a.kind === 'tank') this.ring(a.at[0], a.at[1], 19, TONE.p2, 1.6); const d = ZONES.find((z) => z.id === 'Z-DG')!; this.ring(d.at[0], d.at[1], 62, TONE.p1); for (const v of c.ships) if (v.kind === 'tanker' && fleet.items.has(v.id)) this.ring(v.x, v.y, 150, TONE.p2, 4); if (y.leak && !y.leak.done) this.spot(130, 356, QUAY + 0.5, 110, TONE.p1); }
    if (on.zones) { for (let i = 1; i < LAND.length; i++) { const a = LAND[i - 1]!, b = LAND[i]!; if (a[1] === 725 && b[1] === 725 && a[0] === 395) continue; this.line(this.seg, new Vector3(a[0], QUAY + 4, -a[1]), new Vector3(b[0], QUAY + 4, -b[1]), 1.4, 2.4, TONE.land); } for (const b of BERTHS) if (b.kind !== 'multi') { this.slab((b.x0 + b.x1) / 2, b.y + (b.id === 'JETTY' ? 0 : 19), QUAY + 0.4, b.x1 - b.x0, b.id === 'JETTY' ? 26 : 38, 0.3, TONE.land); this.ring((b.x0 + b.x1) / 2, b.y - 30, b.kind === 'tanker' ? 200 : 0.1, TONE.sea, 5); } this.ring(-1105, 345, 330, TONE.land, 4); for (const q of live) this.spot(q.x, q.y, QUAY + 0.6, q.r, TONE.p1); for (const i of y.shut) { const b = YARD.block(i); this.slab(b.x + YARD.length / 2, b.y + 7.8, QUAY + 14.5, YARD.length, 15.6, 0.6, TONE.p1); } }
    if (on.air) { const n = s.views.nature as NatureView, wd = ((Number(s.points['ENV.WDIR']?.v ?? 215) + 180) * Math.PI) / 180; for (const q of n.src) { this.spot(q.x, q.y, QUAY + 0.5, 50 * 10 ** ((q.db - 60) / 20), TONE.noise); if (q.dust > 0.04) for (let i = 1; i <= 5; i++) { const d = i * i * 14 * (0.5 + q.dust); this.spot(q.x + Math.sin(wd) * d, q.y + Math.cos(wd) * d, QUAY + 2 + i, (12 + i * 13) * Math.sqrt(q.dust), TONE.dust); } } M.compose(P.set(STATION[0], QUAY + 20 + n.noise / 2, -STATION[1]), ID, S.set(10, n.noise, 10)); this.bar.put(n.noise > 55 ? TONE.p2 : TONE.ok); M.compose(P.set(STATION[0] + 24, QUAY + 20 + n.dust / 2, -STATION[1]), ID, S.set(10, n.dust, 10)); this.bar.put(n.dust > 50 ? TONE.p2 : TONE.ok); }
    if (on.status) { const bad = new Map<string, number>(); for (const r of alarmRows(s)) if (!r.shelved) bad.set(r.def.asset, Math.min(bad.get(r.def.asset) ?? 9, r.def.priority)); const mark = (id: string, p: number) => { const m = fleet.items.get(id), w = m ? ([m.now.x, m.now.y, DIM[m.kind].eye[1]] as const) : placeOf(id); if (!w) return; const d = P.set(w[0], w[2], -w[1]).distanceTo(camera.position), k = Math.min(60, Math.max(p ? 0.5 : 0.2, d * (p ? 0.012 : 0.0055))); M.compose(P.set(w[0], w[2] + k * 1.7 + 2, -w[1]), ID, S.set(k, k * (p ? 1.5 : 0.9), k)); this.pin.put(p ? [TONE.p1, TONE.p2, TONE.p3, TONE.p4][p - 1]! : TONE.ok); }; for (const a of STATIC_ASSETS) if (SHOWN.has(a.kind) && !bad.has(a.id)) mark(a.id, 0); for (const [id, p] of bad) mark(id, p); }
    for (const p of [this.disc, this.bar, this.seg, this.pin]) p.end();
  }
  private path(ways: Overlay['ways'], camera: PerspectiveCamera, t: number) {
    this.arc.begin(); this.bead.begin(); const N = 14, at = (w: Overlay['ways'][number], k: number, o: Vector3) => { o.copy(w.a).lerp(w.b, k); o.y += 4 * k * (1 - k) * w.top; return o; };
    const a = new Vector3(), b = new Vector3(); for (const w of ways) { at(w, 0, a); for (let i = 1; i <= N; i++) { at(w, i / N, b); const k = Math.max(0.05, A.copy(a).lerp(b, 0.5).distanceTo(camera.position) * 0.0016); this.line(this.arc, a, b, k, k, w.color); a.copy(b); } const l = w.a.distanceTo(w.b), k = (t * Math.max(0.12, Math.min(0.6, 90 / l))) % 1; at(w, k, b); const r = Math.max(0.12, b.distanceTo(camera.position) * 0.0045); M.compose(b, ID, S.set(r, r, r)); this.bead.put('#ffffff'); }
    this.arc.end(); this.bead.end();
  }
  private trail(camera: PerspectiveCamera, tide: number) {
    if (this.trailN === trailState.n && this.f++ % 60) return; this.trailN = trailState.n; this.wake.begin(); const a = new Vector3(), b = new Vector3();
    for (const [id, l] of trails) { const boat = /^(TUG|PILOT)-/.test(id); for (let i = 1; i < l.length; i++) { const p = l[i - 1]!, q = l[i]!; if (q.t - p.t > 900 && Math.hypot(q.x - p.x, q.y - p.y) > 2500) continue; a.set(p.x, tide + 1.2, -p.y); b.set(q.x, tide + 1.2, -q.y); const age = Math.min(1, (l.at(-1)!.t - q.t) / TRAIL.keep), w = Math.max(boat ? 1.2 : 3, a.distanceTo(camera.position) * (boat ? 0.0011 : 0.0024)) * (1 - age * 0.6); this.line(this.wake, a, b, w, 0.3, boat ? '#9ee7ff' : '#ffffff'); } }
    this.wake.end();
  }
}
