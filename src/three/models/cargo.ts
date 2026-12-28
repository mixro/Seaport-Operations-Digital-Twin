import { DynamicDrawUsage, Group, InstancedMesh, Matrix4 } from 'three';
import { bays, cell, depthOf, slotZ, uncell } from '@/engine/terminal/stow';
import type { Box } from '@/engine/modules/yard';
import type { ShipKind } from '@/seed/ships';
import { COVER, ROW_W } from '@/seed/terminal';
import { Builder } from '../builder';
import { MAT } from '../materials';
import { Pool, type BoxMats } from './containers';

const M = new Matrix4(), S = new Matrix4();
const plate = () => new Builder().box('#8a4f3c', 0, 0, 0, 1, 1, 1).box('#6d3d2e', 0, 0, 1, 0.96, 0.04, 0.12, false).box('#6d3d2e', 0, 0.3, 1, 0.96, 0.03, 0.12, false).box('#6d3d2e', 0, -0.3, 1, 0.96, 0.03, 0.12, false).build();
/** Hatch covers, drawn as stretched plates of 0.8 m. */
export class Covers {
  mesh: InstancedMesh; private n = 0;
  constructor(max: number, parent: Group) { this.mesh = new InstancedMesh(plate(), MAT.paint, max); this.mesh.instanceMatrix.setUsage(DynamicDrawUsage); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.name = 'covers'; this.mesh.count = 0; parent.add(this.mesh); }
  start() { this.n = 0; }
  add(x: number, y: number, z: number, w: number, d: number) { if (this.n >= this.mesh.instanceMatrix.count) return; this.mesh.setMatrixAt(this.n++, M.makeTranslation(x, z, -y).multiply(S.makeScale(w, 0.8, d))); }
  done() { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.dispose(); }
}
export const panelSize = (kind: ShipKind) => { const b = bays(kind); return { w: 12.9, d: (b.rows / b.panels) * ROW_W - 0.12, y: (p: number) => ((b.panels - 1) / 2 - p) * (b.rows / b.panels) * ROW_W }; };

/** Containers and hatch covers of one ship, in the axes of the ship, so that they move with it. In closed bays only the deck cargo is drawn. */
export class ShipCargo {
  group = new Group(); private pools: Record<20 | 40, Pool>; private covers: Covers; private hold = new Map<number, number[]>(); private open = new Set<number>(); private mine = new Map<number, Box>(); private key = '';
  constructor(readonly kind: ShipKind, cells: Int32Array | null, boxes: Iterable<Box>, call: string, mats: BoxMats) {
    const b = bays(kind), slots = b.a.length * b.rows * (b.deck + 2); this.group.name = 'cargo'; this.pools = { 20: new Pool(20, Math.min(3000, slots), this.group, mats), 40: new Pool(40, slots, this.group, mats) }; this.covers = new Covers(b.a.length * b.panels, this.group);
    if (cells) for (let i = 0; i < cells.length; i += 2) { const v = cells[i]!; if (v >= 0) continue; const u = uncell(b, i); if (u.tier >= b.hold) this.stay(i, v); else { const l = this.hold.get(u.bay) ?? []; l.push(i, v); this.hold.set(u.bay, l); } }
    else this.usual(call.length * 31 + call.charCodeAt(call.length - 1)); for (const x of boxes) if (x.at[0] === 'ship' && x.at[1] === call) this.put(x, true); this.plates([], []);
  }
  /** A full deck for a ship whose plan is not known yet, far out at sea. */
  private usual(seed: number) { const b = bays(this.kind); let s = 41 + seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; b.a.forEach((a, bay) => { const top = Math.max(1, Math.round(b.deck - 1 - r() * 2)), e = Math.abs(a) > b.a.at(-1)! - 25 ? 2 : 0; for (let row = e; row < b.rows - e; row++) for (let k = 0; k < top - (r() < 0.2 ? 1 : 0); k++) this.stay(cell(b, bay, row, b.hold + k, 0), -(100 + Math.floor(r() * 8))); }); }
  private stay(i: number, v: number) { const p = this.pools[40], id = -(i + 1); p.add({ id, line: -v % 10, type: 'dry' }); const q = this.at(i, 40); p.place(id, q.x, q.y, q.z); }
  private at(i: number, size: number) { const b = bays(this.kind), u = uncell(b, i); return { x: b.a[u.bay]! + (size === 40 ? 0 : u.half ? -3.08 : 3.08), y: ((b.rows - 1) / 2 - u.row) * ROW_W, z: slotZ(b, depthOf(this.kind), u.tier) }; }
  put(x: Box, on: boolean) {
    if (x.at[0] !== 'ship') return; const b = bays(this.kind); if (!on) { this.mine.delete(x.id); this.pools[x.size].remove(x.id); return; } this.mine.set(x.id, x); if (x.at[4] < b.hold && !this.open.has(x.at[2])) return;
    this.pools[x.size].add(x); const q = this.at(cell(b, x.at[2], x.at[3], x.at[4], x.at[5]), x.size); this.pools[x.size].place(x.id, q.x, q.y, q.z);
  }
  /** `off` lists the covers that are not on the ship: they stand on the quay or hang on a crane. */
  plates(off: [number, number][], bay: number[]) {
    const key = off.join() + '|' + bay.join(); if (key === this.key) return false; this.key = key; const b = bays(this.kind), z = depthOf(this.kind) + COVER - 0.8, s = panelSize(this.kind); this.covers.start(); b.a.forEach((a, q) => { for (let p = 0; p < b.panels; p++) if (!off.some((o) => o[0] === q && o[1] === p)) this.covers.add(a, s.y(p), z, s.w, s.d); }); this.covers.done();
    const now = new Set([...bay, ...off.map((o) => o[0])]); for (const q of now) if (!this.open.has(q)) { this.open.add(q); const l = this.hold.get(q) ?? []; for (let i = 0; i < l.length; i += 2) this.stay(l[i]!, l[i + 1]!); for (const x of this.mine.values()) if (x.at[2] === q) this.put(x, true); }
    for (const q of this.open) if (!now.has(q)) { this.open.delete(q); const l = this.hold.get(q) ?? []; for (let i = 0; i < l.length; i += 2) this.pools[40].remove(-(l[i]! + 1)); for (const x of this.mine.values()) if (x.at[2] === q && (x.at[4] as number) < b.hold) this.pools[x.size].remove(x.id); }
    return true;
  }
  dispose() { this.group.removeFromParent(); this.pools[20].dispose(); this.pools[40].dispose(); this.covers.dispose(); }
}
