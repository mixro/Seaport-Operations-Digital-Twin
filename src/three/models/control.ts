import { Box3, Group, Mesh, Ray, Vector3, type Points } from 'three';
import type { Snapshot } from '@/engine/core/types';
import { BUILDINGS, MASTS, QUAY as Q } from '@/seed/site';
import { CHILL, COLD, LIFTS, ROOMS } from '@/seed/control';
import { Builder } from '../builder';
import { MAT } from '../materials';
import { lampWriter } from './ships';
import { cube, Glide, Many, person, van, type Spot } from './terminals';

interface Climate { rooms: Record<string, { run: boolean; air: number }>; cold: { run: boolean }; ch: Record<'CH-1' | 'CH-2', { run: boolean; q: number }> }
interface Lifts { cabins: { id: string; y: number; door: number; state: string; n: number }[] }
interface Upkeep { vans: { id: string; x: number; y: number; h: number; order: string }[]; orders: { id: string; asset: string; crew: string; step: string }[] }
const roof = (id: string) => Q + (BUILDINGS.find((b) => b.id === id)?.h ?? 0) + 0.5, TOP: Record<string, number> = { 'AHU-CR': roof('CRUISET'), 'AHU-POC': roof('POC'), 'AHU-SRV': roof('POC'), 'AHU-SS': roof('SS-M'), COLD: roof('WAREHOUSE') };
const PLANT = [...ROOMS.map((r) => ({ id: r.id as string, at: r.at })), { id: COLD.id as string, at: COLD.at }];
const RADIO = [2, 9, 16, 23, 30, 37].filter((i) => i < MASTS.length);
/** Chillers, air plants, shafts and antennas. Only what does not move. */
function still(): Group {
  const g = new Group(), b = new Builder(), glass = new Builder(); g.name = 'services';
  for (const [x, y] of Object.values(CHILL.at)) { b.box('#8d9598', x, y, Q, 11, 5.4, 0.3).box('#dfe4e4', x, y, Q + 0.3, 9.6, 3.6, 2.5).box('#6f7a7e', x, y, Q + 1, 9.7, 3.7, 1.1, false).box('#c4cbcc', x, y, Q + 2.8, 9.8, 3.9, 0.25); for (const o of [-3, 0, 3]) b.cyl('#4c565a', x + o, y, Q + 3.05, 1.25, 0.35, 18, 1.25); b.box('#3f82a6', x - 4, y - 5, Q + 0.5, 0.5, 7, 0.5).box('#b5643a', x - 3, y - 5, Q + 0.5, 0.5, 7, 0.5); }
  for (const p of PLANT) { const [x, y] = p.at, z = TOP[p.id]!; b.box('#cfd6d6', x, y, z, 6.4, 2.8, 2.2).box('#8f999c', x - 1.4, y, z + 0.5, 1.2, 2.84, 1.2, false).box('#5e696d', x + 3.3, y, z + 0.4, 0.2, 2, 1.4).cyl('#4c565a', x + 1.2, y, z + 2.2, 1, 0.3, 16, 1).box('#aeb7b8', x - 5, y, z + 0.6, 3.6, 1.1, 1.1); }
  for (const l of LIFTS) { if (l.kind === 'crane') continue; const [x, y] = l.at, h = l.floors.at(-1)! + 3.4; for (const [a, c] of [[-1.15, -1], [1.15, -1], [-1.15, 1], [1.15, 1]] as const) b.box('#7f8a8e', x + a, y + c, Q, 0.12, 0.12, h); for (const f of [...l.floors.slice(1), h]) b.box('#7f8a8e', x, y, Q + f - 0.12, 2.42, 2.12, 0.12); for (let z = 1.2; z < h; z += 1.8) b.beam('#a8b2b5', [x - 1.15, y - 1, Q + z], [x + 1.15, y - 1, Q + z], 0.05); glass.box('#9fc6d2', x, y - 1.05, Q, 2.3, 0.05, 1.2); }
  // Radio: a mast on the operations centre, a dish, and panels of the mobile network on some light masts.
  { const z = roof('POC'); b.cyl('#aab1b3', 846, 126, z, 0.22, 12, 8, 0.12).beam('#aab1b3', [846, 126, z + 7], [849, 126, z], 0.06).beam('#aab1b3', [846, 126, z + 7], [844, 128.4, z], 0.06); for (const [dx, h] of [[-0.7, 8.5], [0.7, 8.5], [0, 12]] as const) b.beam('#e9ecec', [846 + dx, 126, z + h - 1], [846 + dx, 126, z + h + 2.6], 0.07); b.box('#aab1b3', 846, 126, z + 7.8, 1.6, 0.1, 0.1).cyl('#e9ecec', 866, 126, z, 0.16, 1.4, 8).cyl('#e9ecec', 866, 126, z + 1.4, 0.2, 0.7, 20, 1.3); }
  for (const i of RADIO) { const [x, y] = MASTS[i]!; for (const a of [0, 2.094, 4.189]) b.at(x, y, Q + 28, a).box('#eef1f1', 0.75, 0, 0, 0.18, 0.42, 1.9).box('#7f888b', 0.45, 0, 0.8, 0.6, 0.08, 0.08); b.at(0, 0); }
  for (const [q, m] of [[b, MAT.paint], [glass, MAT.glass]] as const) { const x = new Mesh(q.build(), m); x.castShadow = q === b; x.receiveShadow = true; g.add(x); } return g;
}
const rotor = () => { const b = new Builder(); for (let k = 0; k < 4; k++) b.at(0, 0, 0, (k * Math.PI) / 2).box('#e4e9e9', 0.5, 0, 0, 0.9, 0.26, 0.05); b.at(0, 0); return b.cyl('#33393d', 0, 0, 0, 0.18, 0.12, 8).build(); };
const cone = () => new Builder().cyl('#e8641c', 0, 0, 0.05, 0.26, 0.8, 8, 0.05).cyl('#f4f6f5', 0, 0, 0.35, 0.2, 0.18, 8, 0.15, false).box('#e8641c', 0, 0, 0, 0.6, 0.6, 0.06).build();
const FANS: [string, number, number, number, number][] = [...Object.entries(CHILL.at).flatMap(([id, [x, y]]) => [-3, 0, 3].map((o): [string, number, number, number, number] => [id, x + o, y, Q + 3.42, 1.1])), ...PLANT.map((p): [string, number, number, number, number] => [p.id, p.at[0] + 1.2, p.at[1], TOP[p.id]! + 2.52, 0.86])];
const B = new Box3(), V = new Vector3(), L = new Vector3(), R = new Ray(), UP = new Vector3(0, 1, 0);
/** Fans turn, cabins move and teams work only when the engine says so. */
export class Control {
  group = new Group(); moved = false; private g = new Glide(); private at = -1; private wall = 0; private step = 1000; private turn = 0; private v: { c: Climate; l: Lifts; u: Upkeep; x: number[] } | null = null; private fans; private cubes; private people; private vans; private cones;
  constructor() { const g = this.group; g.name = 'control'; g.add(still()); this.fans = new Many('fans', rotor(), FANS.length, g, MAT.paint, false); this.cubes = new Many('cabins', cube(), 90, g); this.people = new Many('workers', person(), 30, g); this.vans = new Many('workshop-vans', van(), 3, g); this.cones = new Many('work-cones', cone(), 60, g); }
  reset() { this.at = -1; }
  read(s: Snapshot, wall: number) {
    if (s.time === this.at || !s.views.lifts) return; const jump = this.at < 0 || s.time < this.at || s.time - this.at > 130, dt = jump ? 1 : s.time - this.at; this.step = jump ? 1 : Math.min(1500, Math.max(120, wall - this.wall)); this.wall = wall; this.at = s.time;
    const yard = s.views.yard as { cranes: { id: string; x: number }[] }, v = (this.v = { c: s.views.climate as Climate, l: s.views.lifts as Lifts, u: s.views.upkeep as Upkeep, x: Array.from({ length: 6 }, (_, i) => yard.cranes.find((c) => c.id === `STS-${i + 1}`)?.x ?? 0) });
    this.g.begin(jump); for (const c of v.l.cabins) this.g.set(c.id, [c.y, c.door], 60); for (const q of v.u.vans) this.g.set(q.id, [q.x, q.y, Math.PI / 2 - q.h], 60 + dt * 18, [2]); this.g.end();
  }
  update(wall: number, dt: number, lights: Points, n: number): number {
    const v = this.v; if (!v) return n; if (this.g.step(Math.min(1, (wall - this.wall) / this.step))) this.moved = true; this.turn += dt * 9; const lamp = lampWriter(lights), max = lights.geometry.getAttribute('position').count - 4; for (const m of [this.fans, this.cubes, this.people, this.vans, this.cones]) m.start();
    FANS.forEach(([id, x, y, z, r], i) => { const on = id.startsWith('CH-') ? v.c.ch[id as 'CH-1'].run : id === 'COLD' ? v.c.cold.run : v.c.rooms[id]!.run; this.fans.add(x, y, z, on ? this.turn + i : i, undefined, r, r, 1); if (n < max) lamp(n++, [x, z + 0.4, -(y - 1.3)], on ? '#37e07a' : '#ff2f22', 0.8); });
    for (const c of v.l.cabins) { const p = this.g.now.get(c.id), d = LIFTS.find((l) => l.id === c.id)!; if (!p) continue; const crane = d.kind === 'crane', x = crane ? v.x[Number(c.id.slice(6)) - 1]! + 11.4 : d.at[0], y = d.at[1], z = Q + p[0]! + (crane ? 1.2 : 0.05), bad = c.state === 'stuck' || c.state === 'off'; if (crane) { this.cubes.add(x, y, z + 1.15, 0, bad ? '#d8402f' : '#e2b23a', 1.5, 1.5, 2.3); this.cubes.add(x - 0.95, y, Q + 22, 0, '#8c9496', 0.16, 0.5, 42); } else { this.cubes.add(x, y, z + 0.1, 0, '#4a5257', 2, 1.8, 0.2); this.cubes.add(x, y, z + 2.35, 0, bad ? '#d8402f' : '#e9ecec', 2, 1.8, 0.2); this.cubes.add(x, y - 0.9, z + 0.8, 0, '#c4cbcc', 2, 0.06, 0.12); for (const s of [-1, 1]) this.cubes.add(x + s * (0.45 + p[1]! * 0.45), y + 0.88, z + 1.2, 0, '#9fb0b6', 0.9, 0.06, 2.1); for (let i = 0; i < Math.min(5, c.n); i++) this.people.add(x - 0.6 + (i % 3) * 0.6, y - 0.4 + Math.floor(i / 3) * 0.7, z + 0.2, i * 2, ['#c23a2e', '#2f6fa8', '#e9ecec', '#3d8a5a', '#e2b23a'][i]!); } if (n < max) lamp(n++, [x, z + 2.2, -(y - 0.6)], bad ? '#ff3a24' : '#fff2d2', 1.6); }
    for (const q of v.u.vans) { const p = this.g.now.get(q.id); if (!p) continue; const [x, y, a] = p as [number, number, number], o = v.u.orders.find((r) => r.id === q.order); this.vans.add(x, y, Q + 0.08, a, '#3f82a6'); if (o && ['permit', 'isolate', 'work', 'test'].includes(o.step)) { const N = 14; for (let i = 0; i < N; i++) { const b = (i / N) * 6.2832; if (y + Math.sin(b) * 9 > 3) this.cones.add(x + Math.cos(b) * 9, y + Math.sin(b) * 9, Q + 0.06); } for (let i = 0; i < 3; i++) this.people.add(x + 4 + i * 1.3, y - 3 + (i % 2) * 1.4, Q + 0.08, i * 2.1, '#f08a24'); if (n < max && Math.floor(this.turn / 4) % 2) lamp(n++, [x, Q + 2.7, -y], '#ffae2a', 6); } }
    for (const m of [this.fans, this.cubes, this.people, this.vans, this.cones]) m.done(); return n;
  }
  private keys() { return [...(this.v?.u.vans.map((q) => q.id) ?? []), ...LIFTS.map((l) => l.id)]; }
  where(id: string): Spot | null {
    const p = this.g.now.get(id), d = LIFTS.find((l) => l.id === id); if (!p) return null; if (d) { const crane = d.kind === 'crane'; return { x: crane ? this.v!.x[Number(id.slice(6)) - 1]! + 11.4 : d.at[0], y: d.at[1], z: Q + p[0]! + (crane ? 1.2 : 0), size: crane ? [1.6, 1.6, 2.4] : [2.2, 2, 2.6], turn: 0 }; } return id.startsWith('VAN') ? { x: p[0]!, y: p[1]!, z: Q, size: [5.6, 2, 2.4], turn: p[2]! } : null;
  }
  pick(ray: Ray): { id: string; d: number } | null { let best: { id: string; d: number } | null = null; for (const id of this.keys()) { const w = this.where(id); if (!w) continue; const o = L.set(ray.origin.x - w.x, ray.origin.y - w.z, ray.origin.z + w.y).applyAxisAngle(UP, -w.turn); R.origin.copy(o); R.direction.copy(ray.direction).applyAxisAngle(UP, -w.turn); B.min.set(-w.size[0] / 2, 0, -w.size[1] / 2); B.max.set(w.size[0] / 2, w.size[2], w.size[1] / 2); const h = R.intersectBox(B, V); if (h) { const d = h.distanceTo(o); if (!best || d < best.d) best = { id, d }; } } return best; }
}
