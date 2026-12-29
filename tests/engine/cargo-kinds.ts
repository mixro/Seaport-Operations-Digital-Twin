import { heatError, type ClimateState } from '@/engine/modules/climate';
import { liftError, type LiftState } from '@/engine/modules/lifts';
import type { PowerState } from '@/engine/modules/power';
import { drainError, type DrainsState } from '@/engine/modules/drains';
import { spillError, type SpillState } from '@/engine/modules/spill';
import { expect } from 'vitest';
import { createSession } from '@/engine';
import type { Engine } from '@/engine/core/engine';
import type { Json } from '@/engine/core/types';
import type { CallsState } from '@/engine/marine/types';
import { bulkError, type BulkState } from '@/engine/modules/bulk';
import { cargoError, type CargoState } from '@/engine/modules/cargo';
import { cruiseError, type CruiseState } from '@/engine/modules/cruise';
import { liqError, type LiquidState } from '@/engine/modules/liquid';
import { roroError, type RoroState } from '@/engine/modules/roro';
import type { ServicesState } from '@/engine/modules/services';
import type { ShipKind } from '@/seed/ships';
import { berth } from './berth';

export const mod = <T>(e: Engine, id: string) => e.state.mod[id] as unknown as T;
export const B = (e: Engine) => mod<BulkState>(e, 'bulk'), G = (e: Engine) => mod<CargoState>(e, 'cargo'), L = (e: Engine) => mod<LiquidState>(e, 'liquid'), R = (e: Engine) => mod<RoroState>(e, 'roro'), C = (e: Engine) => mod<CruiseState>(e, 'cruise'), S = (e: Engine) => mod<ServicesState>(e, 'services');
export const start = (seed = 5) => { const e = createSession({ seed }).engine; e.step(); return e; };
export const act = (e: Engine, target: string, action: string, value?: Json) => e.command({ by: 'student', target, action, value });
export const fault = (e: Engine, type: string, target: string) => expect(act(e, target, 'fault.inject', { type }).ok).toBe(true);
export const go = (e: Engine, s: number) => e.runTo(e.state.time + s);
export const v = (e: Engine, id: string) => e.state.points[id]!.v;
export const alarms = (e: Engine) => Object.entries(e.state.alarms).filter(([, a]) => (a as { active?: boolean }).active).map(([id]) => id);
/** Why? leads from any effect back to its first cause. */
export const root = (e: Engine, id: number | undefined) => { let q = e.events.find((x) => x.id === id); while (q?.cause) { const c = q.cause, n = e.events.find((x) => x.id === c); if (!n || n.type === 'command') break; q = n; } return q; };
/** Cargo, vehicles and people that came must equal what is here and what left. */
export function balances(e: Engine, when = '') { expect(Math.abs(bulkError(B(e))), 'grain ' + when).toBeLessThan(0.001); expect(Math.abs(cargoError(G(e))), 'goods ' + when).toBeLessThan(0.001); expect(Math.abs(liqError(L(e))), 'product ' + when).toBeLessThan(0.01); expect(roroError(R(e)), 'vehicles ' + when).toBe(0); expect(cruiseError(C(e)), 'people ' + when).toBe(0); expect(Math.abs(spillError(mod<SpillState>(e, 'spill'))), 'oil ' + when).toBeLessThan(0.001); expect(Math.abs(drainError(mod<DrainsState>(e, 'drains'))), 'rain ' + when).toBeLessThan(0.01); services(e, when); }
/** Heat, lift passengers and electricity: every part adds up to the whole. */
function services(e: Engine, when: string) { expect(Math.abs(heatError(mod<ClimateState>(e, 'climate'))), 'heat ' + when).toBeLessThan(0.01); expect(liftError(mod<LiftState>(e, 'lifts')), 'lift passengers ' + when).toBe(0); const p = mod<PowerState>(e, 'power').now; expect(Math.abs(Object.values(p.by).reduce((a, x) => a + x, 0) - p.load), 'electricity by user ' + when).toBeLessThan(Math.max(1, p.load * 0.002)); }
/** Trucks, cars, cranes and the barge may only move as far in a second as they can drive. */
export function jumps(e: Engine, seen: Map<string, [number, number]>): string[] {
  const now = new Map<string, [number, number]>(), bad: string[] = []; for (const l of [...B(e).lorries, ...G(e).lorries, ...L(e).lorries, ...R(e).lorries, ...C(e).lorries]) now.set(l.id, [l.x, l.y]); B(e).unl.forEach((u, i) => now.set('u' + i, [u.x, 0])); G(e).cranes.forEach((c, i) => now.set('m' + i, [c.x, 0])); G(e).forks.forEach((f, i) => now.set('f' + i, [f.x, f.y])); now.set('barge', [S(e).barge.x, S(e).barge.y]);
  for (const [id, p] of now) { const o = seen.get(id); if (o && Math.hypot(p[0] - o[0], p[1] - o[1]) > (id.length < 3 ? 4 : 15)) bad.push(`${id} jumped ${Math.hypot(p[0] - o[0], p[1] - o[1]).toFixed(1)} m`); if (!o && p[1] !== 0 && id.length > 4 && id !== 'barge' && p[0] > -3000 && p[1] < 1100) bad.push(`${id} appeared inside the port`); } seen.clear(); for (const [k, p] of now) seen.set(k, p); return bad;
}
/** One ship of a kind does its full work and leaves. */
export function full(kind: ShipKind, from: number, hours: number, seed = 5) {
  const e = start(seed), c = berth(e, kind, from), seen = new Map<string, [number, number]>(), T0 = c.T; let mid = 0; for (let h = 0; h < hours && !['departed'].includes(c.status); h++) { for (let i = 0; i < 3600; i++) { e.step(); const bad = jumps(e, seen); if (bad.length) expect(bad).toEqual([]); } balances(e, `${kind} after ${h + 1} h`); if (c.done > c.work * 0.55 && !mid) mid = c.T; }
  expect(c.done, 'all cargo moved').toBeCloseTo(c.work, 0); expect(['sailing', 'departed', 'unberthing', 'waitSail', 'complete', 'outbound'], c.status).toContain(c.status); if (kind === 'bulk' || kind === 'tanker') { expect(c.T).toBeLessThan(T0 - 1); if (mid) expect(mid).toBeGreaterThan(c.T); } return { e, c };
}
/** Seven days of a normal week. */
export function week(seed: number) {
  const e = createSession({ seed }).engine, seen = new Map<string, [number, number]>(), kinds = new Set<string>(); for (let h = 0; h < 168; h++) { for (let i = 0; i < 3600; i++) { e.step(); if (i % 60 < 2) { const bad = i % 60 === 1 ? jumps(e, seen) : (seen.clear(), jumps(e, seen).filter(() => false)); if (bad.length) expect(bad, `hour ${h}`).toEqual([]); } } balances(e, `after ${h + 1} h`); for (const c of mod<CallsState>(e, 'calls').calls) if (c.status === 'departed' && c.done >= c.work - 1) kinds.add(c.kind); }
  for (const k of ['bulk', 'tanker', 'general', 'cruise'] as const) expect([...kinds], `a ${k} ship finished`).toContain(k); expect(B(e).sum.nTrucks).toBeGreaterThan(400); expect(B(e).sum.nTrains).toBeGreaterThan(8); expect(R(e).trucks).toBeGreaterThan(150); expect(S(e).sum.bunker).toBeGreaterThan(500); return e;
}
