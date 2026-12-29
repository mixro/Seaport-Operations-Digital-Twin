import type { Rng } from '../core/rng';
import type { SimTime } from '../core/types';
import { BERTHS } from '@/seed/site';
import { FLEET, SHIP_TYPES, TRADE, type ShipKind } from '@/seed/ships';
import { nextWindow } from './depth';
import type { Call } from './types';

export const DAY = 86400, HOUR = 3600;
export const TRANSIT = 5400; // pilot boarding place to all fast
const GAP = 25, TURNROUND = 4500, CRANES = 6;
export const atBerth = (c: Call) => ['berthing', 'alongside', 'working', 'complete', 'waitSail', 'unberthing'].includes(c.status);
export const planned = (c: Call) => !atBerth(c) && !['outbound', 'departed', 'refused', 'channel', 'turning', 'waitPilot'].includes(c.status) && !c.dead;
export const ends = (c: Call, now: SimTime) => (c.times.depart.a ? c.times.depart.a : Math.max(now + 1200, (c.times.berth.a ?? c.start) + c.dur));

/** Makes the calls of one day. Each trade has its own rhythm over the week, and ships are early or late. */
function maker(rng: Rng, day: SimTime, n: () => number, busy: Set<string>, out: Call[]) {
  return (kind: ShipKind, hour: number) => {
    const free = FLEET.filter((s) => s.kind === kind && !busy.has(s.id)); if (!free.length) return; const ship = rng.pick(free); busy.add(ship.id); const t = SHIP_TYPES[kind], tr = TRADE[kind], b = BERTHS.find((q) => q.id === tr.berth)!;
    const due = Math.round((day + hour * HOUR) / 900) * 900, late = rng.chance(0.12) ? rng.range(4, 14) * HOUR : rng.normal(0, 1.6) * HOUR; const work = Math.round(tr.work * rng.range(0.8, 1.2)), dur = Math.round((work / tr.rate) * HOUR + 2.6 * HOUR);
    const x = b.id === 'CT' ? (kind === 'feeder' ? 660 : kind === 'large' ? 210 : 190) : (b.x0 + b.x1) / 2, tin = Math.round(t.T * rng.range(...tr.tin) * 10) / 10, tout = Math.round(t.T * rng.range(...tr.tout) * 10) / 10;
    out.push({ id: `CALL-${n()}`, ship: ship.id, kind, berth: b.id, x, status: 'announced', due, eta: Math.round(due + late), start: due + TRANSIT, dur, pin: false, work, done: 0, cranes: tr.cranes, tin, tout, T: tin, times: { pbp: { e: due, r: due }, berth: { e: due + TRANSIT }, start: {}, end: {}, depart: { r: due + TRANSIT + dur } }, wait: null, waited: {}, hold: false, jit: false, saved: 0, extra: 0, anchor: -1, prio: kind === 'cruise' ? 2 : kind === 'large' ? 1 : 0, body: null, legs: [], leg: 0, granted: false, pilot: false, tugs: [], dead: false, slow: false, moor: null, event: 0, ready: 0, hours: { anchor: 0, berth: 0 }, fuel: 0 });
  };
}
export function makeDay(rng: Rng, day: SimTime, n: () => number, busy: Set<string>): Call[] {
  const out: Call[] = [], wd = Math.floor(day / DAY) % 7, add = maker(rng, day, n, busy, out);
  if (wd === 2) add('large', rng.range(3, 9)); if (wd === 0 || wd === 1 || wd === 4 || wd === 5) add('medium', rng.range(4, 20)); if (wd !== 3 || rng.chance(0.5)) add('feeder', rng.range(0, 24)); if (rng.chance(0.09)) add('feeder', rng.range(0, 24));
  if (wd === 6) add('bulk', rng.range(0, 24)); if (wd === 3 && rng.chance(0.83)) add('tanker', rng.range(0, 24)); if (wd === 1) add('car', rng.range(5, 15)); if (wd === 4 && rng.chance(0.44)) add('car', rng.range(5, 15)); if (rng.chance(0.58)) add('general', rng.range(0, 24)); if (wd === 6 || (wd === 3 && rng.chance(0.73))) add('cruise', rng.range(4.5, 6.5));
  return out;
}
/** Extra ships of a busy season. `k` is the part that comes on top of the usual traffic. */
export function moreCalls(rng: Rng, day: SimTime, n: () => number, busy: Set<string>, k: number): Call[] { const out: Call[] = [], add = maker(rng, day, n, busy, out); if (rng.chance(k * 0.9)) add('medium', rng.range(0, 24)); if (rng.chance(k * 1.2)) add('feeder', rng.range(0, 24)); if (rng.chance(k * 0.8)) add('general', rng.range(0, 24)); return out; }
export const span = (c: Call, x = c.x) => { const h = SHIP_TYPES[c.kind].L / 2; return [x - h, x + h] as const; };
const clash = (a: Call, ax: number, as: number, ae: number, b: Call, bs: number, be: number) => a.berth === b.berth && as < be + TURNROUND && bs < ae + TURNROUND && (() => { const [p, q] = span(a, ax), [r, s] = span(b); return p < s + GAP && r < q + GAP; })();
export type Fault = 'length' | 'depth' | 'taken' | 'cranes' | 'past' | 'tide' | 'type';
/** Checks a place and time for a ship. The planner and the student use the same check. */
export function check(c: Call, x: number, start: SimTime, list: Call[], now: SimTime, silt: number[], hs: number): { why: Fault; other?: string } | null {
  const b = BERTHS.find((q) => q.id === c.berth)!, [lo, hi] = span(c, x), end = start + c.dur; if (lo < b.x0 - 8 || hi > b.x1 + 8) if (hi - lo <= b.x1 - b.x0 + 16 || Math.abs(x - (b.x0 + b.x1) / 2) > 1) return { why: 'length' };
  if (Math.max(c.tin, c.tout) + 0.3 > b.depth + 0.35) return { why: 'depth' }; if (start < Math.max(now, c.eta) + TRANSIT - 60) return { why: 'past' };
  let cranes = c.cranes; for (const o of list) { if (o === c || o.status === 'departed' || o.status === 'refused' || o.berth !== c.berth || o.status === 'outbound') continue; const os = o.times.berth.a ?? o.start, oe = ends(o, now); if (clash(c, x, start, end, o, os, oe)) return { why: 'taken', other: o.ship }; if (start < oe && os < end) cranes += o.cranes; }
  if (cranes > CRANES) return { why: 'cranes' }; const w = nextWindow(c.tin, start - TRANSIT, true, hs, silt); if (w !== null && w > start - TRANSIT + 900) return { why: 'tide' }; return null;
}
/** Gives every ship that is not yet in the port a place and a time: first the fixed ones, then by priority and arrival. */
export function replan(list: Call[], now: SimTime, silt: number[], hs: number) {
  const todo = list.filter(planned), fixed = list.filter((c) => !planned(c) && c.status !== 'departed' && c.status !== 'refused' && c.status !== 'outbound'), done: Call[] = [...fixed];
  todo.sort((a, b) => Number(b.pin) - Number(a.pin) || a.eta - a.prio * 5 * HOUR - (b.eta - b.prio * 5 * HOUR) || (a.id < b.id ? -1 : 1)); const swell = Math.min(hs, 1.4);
  for (const c of todo) {
    const early = Math.max(c.eta, now) + TRANSIT; if (c.pin && c.start >= early && !check(c, c.x, c.start, done, now, silt, swell)) { done.push(c); continue; }
    const b = BERTHS.find((q) => q.id === c.berth)!, half = SHIP_TYPES[c.kind].L / 2; const xs = c.berth !== 'CT' ? [(b.x0 + b.x1) / 2] : [c.pin ? c.x : c.kind === 'feeder' ? b.x1 - half - 5 : b.x0 + half + 5, b.x0 + half + 5, b.x1 - half - 5];
    if (c.berth === 'CT') for (const o of done) if (o.berth === 'CT') { const [lo, hi] = span(o); xs.push(hi + GAP + half, lo - GAP - half); }
    const ts = [early, ...done.filter((o) => o.berth === c.berth).map((o) => ends(o, now) + TURNROUND)].filter((t) => t >= early).sort((p, q) => p - q); let best: { x: number; t: number } | null = null;
    for (const t0 of ts) { let t = t0; for (let k = 0; k < 3 && !best; k++) { const w = nextWindow(c.tin, t - TRANSIT, true, swell, silt); if (w !== null) t = Math.max(t, w + TRANSIT); const x = xs.find((q) => !check(c, q, t, done, now, silt, swell)); if (x !== undefined) best = { x, t }; else t += 1800; } if (best) break; }
    if (best) { c.x = best.x; c.start = best.t; } else c.start = ts.at(-1)! + DAY; done.push(c);
  }
}
