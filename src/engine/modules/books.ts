import { powi } from '../core/math';
import type { Ctx, Module } from '../core/module';
import type { SimTime } from '../core/types';
import type { CallsState } from '../marine/types';
import type { TerminalState } from '../terminal/types';
import { COLS, HISTORY } from '@/seed/reports';
import { BERTHS } from '@/seed/site';
import type { BulkState } from './bulk';
import type { CargoState } from './cargo';
import type { CruiseState } from './cruise';
import type { DredgeState } from './dredge';
import { co2Of, kwhOf, litresOf, type EnergyState } from './energy';
import { localHour } from './environment';
import type { ItState } from './it';
import type { LiquidState } from './liquid';
import type { PowerState } from './power';
import type { RoroState } from './roro';
import type { SafetyState } from './safety';
import type { SecurityState } from './security';
import type { UpkeepState } from './upkeep';

/** One line for each day, counted from the other models. Days before the start of a run are invented and marked `syn`. */
export interface Day { at: SimTime; syn: boolean; part: boolean; v: Record<string, number> }
export interface BooksState { days: Day[]; at: SimTime; part: boolean; base: Record<string, number>; mean: Record<string, [number, number]>; max: Record<string, number> }
const HOW = new Map(COLS.map((c) => [c.id, c.how]));

export const books: Module<BooksState> = {
  id: 'books', period: 60,
  create(ctx) {
    const r = ctx.rng('books'), midnight = ctx.time - localHour(ctx.time) * 3600; const days = Array.from({ length: HISTORY }, (_, i): Day => ({ at: midnight - (HISTORY - i) * 86400, syn: true, part: false, v: Object.fromEntries(COLS.map((c) => { const p = powi(10, c.digits), x = Math.max(0, c.typical * (1 + (r.next() + r.next() - 1) * c.spread)); return [c.id, Math.round((c.unit === '%' ? Math.min(98, x) : x) * p) / p]; })) }));
    for (const d of days) d.v.late = Math.min(d.v.late!, d.v.calls!);
    return { days, at: midnight, part: true, base: {}, mean: {}, max: {} };
  },
  step(ctx, s) {
    const n = counters(ctx); for (const k in n) if (s.base[k] === undefined) s.base[k] = n[k]!;
    if (localHour(ctx.time) * 3600 < 60) { s.days.push({ at: s.at, syn: false, part: s.part, v: row(ctx, s, n, true) }); if (s.days.length > 60) s.days.shift(); s.at = ctx.time; s.part = false; s.base = n; s.mean = {}; s.max = {}; }
    if (ctx.time % 600 === 0) { const m = samples(ctx); for (const k in m) { const x = m[k]; if (x === undefined) continue; if (HOW.get(k) === 'max') s.max[k] = Math.max(s.max[k] ?? 0, x); else { const q = (s.mean[k] ??= [0, 0]); q[0] += x; q[1]++; } } }
  },
  view: (ctx, s) => ({ days: s.days, today: { at: s.at, syn: false, part: true, v: row(ctx, s, counters(ctx), false) } satisfies Day }),
};
export type BooksView = { days: Day[]; today: Day };
/** Numbers that only grow. The day is the difference. */
function counters(ctx: Ctx): Record<string, number> {
  const c = ctx.peek<CallsState>('calls'), y = ctx.peek<TerminalState>('yard'), b = ctx.peek<BulkState>('bulk'), q = ctx.peek<LiquidState>('liquid'), g = ctx.peek<CargoState>('cargo'), o = ctx.peek<RoroState>('roro'), p = ctx.peek<CruiseState>('cruise'), d = ctx.peek<DredgeState>('dredge'), w = ctx.peek<PowerState>('power'), f = ctx.peek<SafetyState>('safety'), e = ctx.peek<SecurityState>('security'), u = ctx.peek<UpkeepState>('upkeep'), i = ctx.peek<ItState>('it');
  return { calls: c?.log.departed ?? 0, late: c?.log.late ?? 0, waited: Object.values(c?.log.waited ?? {}).reduce((a, x) => a + (x ?? 0), 0) / 3600, moves: y?.log.quay ?? 0, shifts: y?.log.shifts ?? 0, trucks: y ? y.log.inTruck + y.log.outTruck : 0, railIn: y?.log.inTrain ?? 0, railOut: y?.log.outTrain ?? 0, grainIn: b?.sum.landed ?? 0, grainOut: b ? b.sum.trucks + b.sum.rail : 0, cars: o?.gone ?? 0, pieces: g?.sum.landed ?? 0, liqIn: q?.sum.landed ?? 0, liqOut: q ? q.sum.pipe + q.sum.trucks : 0, guests: p ? p.sum.out + p.sum.in : 0, saved: (w?.air.saved ?? 0) / 1000, dredged: d?.sum.m3 ?? 0, incidents: f?.seq ?? 0, secEvents: e?.seq ?? 0, orders: u?.finished ?? 0, upkeepCost: u?.cost ?? 0, itDown: Object.values(i?.down ?? {}).reduce((a, x) => a + x, 0) / 60 };
}
const val = (ctx: Ctx, id: string) => { const v = ctx.reading(id); return typeof v === 'number' ? v : undefined; };
function samples(ctx: Ctx): Record<string, number | undefined> {
  const calls = ctx.peek<CallsState>('calls')?.calls ?? [], use = Object.fromEntries(BERTHS.map((b) => { const l = calls.filter((c) => c.berth === b.id && c.moor); return ['use' + b.id, b.id === 'CT' ? Math.min(100, l.reduce((a, c) => a + ({ large: 48, medium: 30, feeder: 20 } as Record<string, number>)[c.kind]!, 0)) : l.length ? 100 : 0]; }));
  const rate = val(ctx, 'CT.RATE');
  return { ...use, rate: rate ? rate : undefined, dens: val(ctx, 'YRD.DENS'), visit: val(ctx, 'GATE.VISIT') || undefined, queue: val(ctx, 'GATE.QUEUE'), plugs: val(ctx, 'YRD.PLUGS'), noPower: val(ctx, 'YRD.RFOFF'), hot: val(ctx, 'YRD.RFHOT'), gust: val(ctx, 'ENV.GUST'), no2: val(ctx, 'AIR.NO2'), noise: val(ctx, 'AIR.NOISE') };
}
function row(ctx: Ctx, s: BooksState, n: Record<string, number>, over: boolean): Record<string, number> {
  const e = ctx.peek<EnergyState>('energy'), last = e?.days.at(-1), u = over ? last?.s : e?.now, y = ctx.peek<TerminalState>('yard'), v: Record<string, number> = {}; for (const k in n) v[k] = Math.max(0, n[k]! - (s.base[k] ?? 0)); for (const k in s.mean) v[k] = s.mean[k]![0] / s.mean[k]![1]; Object.assign(v, s.max);
  if (u) Object.assign(v, { mwh: kwhOf(u) / 1000, cost: u.cost, diesel: litresOf(u), co2: co2Of(u) / 1000, co2ship: Object.values(u.ship).reduce((a, x) => a + x, 0) / 1000, shoreMwh: u.kwh.shore / 1000, peak: over ? last!.peak : e!.peak });
  // Stay time from stock and flow: boxes in the yard, divided by boxes that leave it in a day.
  const hours = Math.max(1, (ctx.time - s.at) / 3600 - (s.part ? 6 : 0)), left = v.trucks! / 2 + v.railOut! + v.moves! / 2; if (y && left > 50) v.stay = Object.keys(y.boxes).length / ((left / hours) * 24);
  const o: Record<string, number> = {}; for (const c of COLS) if (v[c.id] !== undefined) { const p = powi(10, c.digits); o[c.id] = Math.round(v[c.id]! * p) / p; } return o;
}
