import { expect } from 'vitest';
import { createSession } from '@/engine';
import type { Box, YardState } from '@/engine/modules/yard';
import { bays, cell } from '@/engine/terminal/stow';
import type { Engine } from '@/engine/core/engine';
import { LIMITS } from '@/seed/terminal';
import { YARD } from '@/seed/site';

export const yardOf = (e: Engine) => e.state.mod.yard as unknown as YardState;
export const HOUR = 3600;
/** What came in and went out must explain every container that is in the port now. */
export function balance(s: YardState) { const l = s.log; return l.start + l.inShip + l.inTruck + l.inTrain - l.outShip - l.outTruck - l.outTrain - Object.keys(s.boxes).length; }
/** Every container is in one place, and the place knows it too. Returns what is wrong. */
export function audit(s: YardState): string[] {
  const bad: string[] = [], at = new Map<string, Box>(); let teu = 0;
  for (const b of Object.values(s.boxes)) {
    const p = b.at, keys: string[] = [];
    if (p[0] === 'yard') { teu += b.size / 20; for (const q of b.size === 40 ? [p[2], p[2] + 1] : [p[2]]) { if (q >= YARD.bays || p[3] >= YARD.wide || p[4] >= YARD.tiers) bad.push(`${b.id} is outside the yard`); keys.push(`y${p[1]}.${q}.${p[3]}.${p[4]}`); } }
    else if (p[0] === 'ship') { const w = s.ships[p[1]]; if (!w) { bad.push(`${b.id} is on a ship that is gone`); continue; } const i = cell(bays(w.kind), p[2], p[3], p[4], p[5]); if (w.cells[i] !== b.id || (b.size === 40 && w.cells[i + 1] !== b.id)) bad.push(`${b.id} is not in its cell`); }
    else if (p[0] === 'vehicle' || p[0] === 'inspection') { const v = s.veh.find((o) => o.id === p[1]); if (!v || !v.load.includes(b.id)) bad.push(`${b.id} is not on ${p[1]}`); }
    else if (p[0] === 'crane') { const c = s.cranes.find((o) => o.id === p[1]); if (!c?.boxes.includes(b.id)) bad.push(`${b.id} is not on ${p[1]}`); }
    else { const t = s.trains.find((o) => o.id === p[1]); if (t?.cells[p[2]]?.[p[3]] !== b.id) bad.push(`${b.id} is not on ${p[1]}`); }
    for (const k of keys) { if (at.has(k)) bad.push(`${b.id} and ${at.get(k)!.id} share ${k}`); at.set(k, b); }
  }
  for (const b of at.values()) if (b.at[0] === 'yard' && b.at[4] > 0) for (const q of b.size === 40 ? [b.at[2], b.at[2] + 1] : [b.at[2]]) if (!at.has(`y${b.at[1]}.${q}.${b.at[3]}.${b.at[4] - 1}`)) bad.push(`${b.id} floats`);
  for (const w of Object.values(s.ships)) for (const v of w.cells) if (v > 1 && s.boxes[v]?.at[0] !== 'ship') bad.push(`ship cell holds ${v}, which is elsewhere`);
  for (const v of s.veh) for (const id of v.load) if (id && !s.boxes[id]) bad.push(`${v.id} carries nothing real`);
  if (teu !== s.teu) bad.push(`teu ${s.teu} but counted ${teu}`); return bad;
}
/** Seven days of a normal week. */
export function week(seed: number) {
  const e = createSession({ seed }).engine; const s0 = yardOf(e); expect(balance(s0)).toBe(0); const x = new Map<string, number>(); let visits = 0, nv = 0, lowGm = 9, full = 0, far = 0;
  for (let h = 0; h < 168; h++) {
    for (let i = 0; i < HOUR; i++) {
      e.step(); if (i % 5) continue; const s = yardOf(e);
      for (const c of s.cranes) { const o = x.get(c.id); if (o !== undefined && Math.abs(c.x - o) > 11.5) far++; x.set(c.id, c.x); }
      for (let k = 1; k < 6; k++) if (s.cranes[k]!.x - s.cranes[k - 1]!.x < 21.8) far++; // a crane is almost 22 m wide
    }
    const s = yardOf(e); expect(balance(s), `balance after ${h + 1} h`).toBe(0); expect(audit(s), `after ${h + 1} h`).toEqual([]);
    for (const w of Object.values(s.ships)) if (w.ready) lowGm = Math.min(lowGm, w.gm); for (const v of s.gate.visits) if (v[0] > e.state.time - HOUR) { visits += v[1]; nv++; } full = Math.max(full, e.state.points['YRD.DENS']!.v as number);
    expect(s.veh.filter((v) => v.wait > 3 * HOUR && v.stop.k !== 'park' && v.stop.k !== 'wait').map((v) => v.id), `stuck after ${h + 1} h`).toEqual([]);
  }
  expect(far, 'cranes jump or come too near').toBe(0); const s = yardOf(e), l = s.log; expect(l.outTruck).toBeGreaterThan(1500); expect(l.outTrain).toBeGreaterThan(400); expect(l.outShip).toBeGreaterThan(2500); expect(lowGm).toBeGreaterThan(LIMITS.gm);
  expect(full).toBeLessThan(80); const min = visits / nv / 60; expect(min).toBeGreaterThan(15); expect(min).toBeLessThan(50); console.log(seed, 'visit', Math.round(min), 'min, fullest', Math.round(full), '%, lowest GM', lowGm.toFixed(2), JSON.stringify(l));
}
