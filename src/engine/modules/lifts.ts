import { clamp } from '../core/math';
import { refuse, type Ctx, type Module } from '../core/module';
import type { SimTime } from '../core/types';
import type { TerminalState } from '../terminal/types';
import { ESCALATORS, LIFT as L, LIFTS } from '@/seed/control';
import type { CruiseState } from './cruise';

/** Lifts and escalators. Each cabin has a height, a speed and a door, and people who wait and ride. Nobody disappears: called = waiting + riding + done. */
export interface Cabin { id: string; y: number; v: number; door: number; at: SimTime; to: number; dir: 1 | -1; ride: { n: number; to: number }[]; wait: { n: number; from: number; to: number; at: SimTime }[]; state: 'idle' | 'move' | 'open' | 'stuck' | 'slow' | 'off' | 'service'; trips: number; until: SimTime; first: SimTime }
export interface LiftState { cabins: Cabin[]; esc: Record<string, { run: boolean; dir: 1 | -1 }>; called: number; done: number; waits: number[]; freed: number }
const DEF = new Map(LIFTS.map((l) => [l.id as string, l]));
const floors = (id: string) => DEF.get(id)!.floors as readonly number[];
const inside = (c: Cabin) => c.ride.reduce((a, r) => a + r.n, 0);
export const liftError = (s: LiftState) => s.called - s.done - s.cabins.reduce((a, c) => a + inside(c) + c.wait.reduce((b, w) => b + w.n, 0), 0);
const feed = (id: string) => (id === 'LIFT-T' ? 'pwr.SS-6.essential' : id.startsWith('LIFT-S') ? (Number(id.slice(6)) <= 3 ? 'pwr.SS-3.normal' : 'pwr.SS-4.normal') : 'pwr.SS-5.essential');

export const lifts: Module<LiftState> = {
  id: 'lifts', period: 1,
  create: (ctx) => ({ cabins: LIFTS.map((l) => ({ id: l.id, y: 0, v: 0, door: 0, at: ctx.time, to: 0, dir: 1, ride: [], wait: [], state: 'idle', trips: 0, until: 0, first: 0 })), esc: Object.fromEntries(ESCALATORS.map((id, i) => [id, { run: true, dir: i % 2 ? -1 : 1 }])), called: 0, done: 0, waits: [], freed: 0 }),
  step(ctx, s) {
    const now = ctx.time, power = ctx.flag('pwr.SS-5.essential', true); for (const id of ESCALATORS) s.esc[id]!.run = ctx.flag('pwr.SS-5.normal', true) && !ctx.fault('esc.stop', id); if (now % 5 === 0) people(ctx, s, ESCALATORS.filter((id) => s.esc[id]!.run).length); void power;
    for (const c of s.cabins) if (c.state !== 'idle' || c.wait.length || c.ride.length || now % 30 === 0) move(ctx, s, c); if (now % 5 === 0) publish(ctx, s);
  },
  commands: {
    rescue(ctx, s, cmd, event) { const c = s.cabins.find((q) => q.id === cmd.target); if (!c) return refuse('refuse.noAsset', { asset: cmd.target }); if (c.state !== 'stuck') return refuse('refuse.notStuck'); if (c.until) return refuse('refuse.doneAlready'); c.until = ctx.time + L.rescue; event(); },
    call(ctx, s, cmd, event) { const c = s.cabins.find((q) => q.id === cmd.target), f = Number(cmd.value); if (!c) return refuse('refuse.noAsset', { asset: cmd.target }); if (!(f >= 0 && f < floors(c.id).length)) return refuse('refuse.range', { min: 0, max: floors(c.id).length - 1 }); if (c.state === 'stuck' || c.state === 'off' || c.state === 'service') return refuse('refuse.fault'); const from = nearest(c); if (from === f) return refuse('refuse.doneAlready'); c.wait.push({ n: 1, from, to: f, at: ctx.time }); s.called++; event(); },
    turn(_c, s, cmd, event) { const e = s.esc[cmd.target]; if (!e) return refuse('refuse.noAsset', { asset: cmd.target }); e.dir = e.dir === 1 ? -1 : 1; event(); },
  },
  view: (_c, s) => ({ cabins: s.cabins.map((c) => ({ id: c.id, y: Math.round(c.y * 100) / 100, door: Math.round(c.door * 100) / 100, state: c.state, n: inside(c), wait: c.wait.reduce((a, w) => a + w.n, 0), trips: c.trips, until: c.until, to: c.to })), esc: s.esc, wait: mean(s.waits), done: s.done, freed: s.freed, error: liftError(s) }),
};
const mean = (l: number[]) => (l.length ? Math.round(l.reduce((a, v) => a + v, 0) / l.length) : 0);
const nearest = (c: Cabin) => { let k = 0; floors(c.id).forEach((h, i) => { if (Math.abs(h - c.y) < Math.abs(floors(c.id)[k]! - c.y)) k = i; }); return k; };
/** Most people use the escalators. When one stops, more of them wait for a lift. */
function people(ctx: Ctx, s: LiftState, esc: number) {
  const r = ctx.rng('lifts'), cr = ctx.peek<CruiseState>('cruise'), y = ctx.peek<TerminalState>('yard'), add = (id: string, from: number, to: number, n: number) => { const c = s.cabins.find((q) => q.id === id)!; if (c.wait.reduce((a, w) => a + w.n, 0) > 60) return; c.wait.push({ n, from, to, at: ctx.time }); s.called += n; };
  const flow = cr?.job ? cr.walks.reduce((a, w) => a + w.n, 0) : 0, share = 0.06 + (4 - esc) * 0.09, p = clamp(flow * share * 0.012, 0, 0.9); if (flow && r.chance(p)) { const out = r.chance(0.5), id = `LIFT-${r.int(1, 4)}`; add(id, out ? 1 : 0, out ? 0 : r.chance(0.8) ? 1 : 2, r.int(1, 4)); }
  if (r.chance(0.004)) { const up = r.chance(0.5); add('LIFT-T', up ? 0 : 1, up ? 1 : 0, r.int(1, 2)); } if (ctx.time % (4 * 3600) < 5 && y) y.cranes.forEach((c) => { if (c.kind === 'sts') { add(`LIFT-S${c.row + 1}`, 0, 1, 1); add(`LIFT-S${c.row + 1}`, 1, 0, 1); } });
}
function move(ctx: Ctx, s: LiftState, c: Cabin) {
  const now = ctx.time, fl = floors(c.id), def = DEF.get(c.id)!, power = ctx.flag(feed(c.id), true), stuck = ctx.fault('lift.stuck', c.id) > 0;
  if (ctx.flag('work.' + c.id) && !inside(c) && c.v === 0) { c.state = 'service'; c.door = 0; c.wait = leave(s, c); return; }
  if (stuck && c.state !== 'stuck') { if (c.state === 'move' || c.state === 'idle' || c.state === 'open' || c.state === 'service') { if (c.v !== 0 || inside(c) === 0) { c.state = 'stuck'; c.v = 0; c.until = 0; ctx.emit('lift.stuck', c.id, { n: inside(c) }, ctx.faultEvent('lift.stuck', c.id)); return; } } }
  if (c.state === 'stuck') { c.wait = leave(s, c); if (c.until && now >= c.until && inside(c)) { const n = inside(c); s.done += n; s.freed += n; c.ride = []; ctx.emit('lift.free', c.id, { n }, ctx.faultEvent('lift.stuck', c.id)); } if (!stuck) { c.state = 'slow'; c.until = 0; } return; }
  // Without power a battery brings the cabin slowly to the nearest floor and opens the door.
  if (!power && c.state !== 'off') c.state = c.y === fl[nearest(c)] && c.door >= 1 ? 'off' : 'slow'; if (c.state === 'off') { if (!power) { s.done += inside(c); c.ride = []; c.wait = leave(s, c); return; } c.state = 'open'; c.at = now; }
  if (c.state === 'slow') { const h = fl[nearest(c)]!; if (Math.abs(h - c.y) > L.slow) { c.door = 0; c.v = Math.sign(h - c.y) * L.slow; c.y += c.v; } else { c.y = h; c.v = 0; c.to = nearest(c); c.door = Math.min(1, c.door + 1 / L.door); if (c.door >= 1) { c.state = power ? 'open' : 'off'; c.at = now; } } return; }
  if (c.state === 'idle' || c.state === 'service') { c.state = 'idle'; const goal = next(c); if (goal === null) return; if (Math.abs(fl[goal]! - c.y) < 0.01) { c.state = 'open'; c.to = goal; c.at = now; } else { c.to = goal; c.state = 'move'; c.trips++; } }
  if (c.state === 'move') { if (c.door > 0) { c.door = Math.max(0, c.door - 1 / L.door); return; } const d = fl[c.to]! - c.y, m = Math.abs(d), v = Math.min(def.v, Math.abs(c.v) + L.acc, Math.sqrt(2 * L.acc * m), m); c.dir = d >= 0 ? 1 : -1; c.v = c.dir * v; c.y += c.v; if (Math.abs(fl[c.to]! - c.y) < 0.06) { c.y = fl[c.to]!; c.v = 0; c.state = 'open'; c.at = now; } return; }
  if (c.state === 'open') {
    if (c.door < 1) { c.door = Math.min(1, c.door + 1 / L.door); c.at = now; return; } const here = nearest(c); for (const r of c.ride) if (r.to === here) s.done += r.n; c.ride = c.ride.filter((r) => r.to !== here);
    for (const w of c.wait) if (w.from === here && inside(c) < def.cap) { const n = Math.min(w.n, def.cap - inside(c)); c.ride.push({ n, to: w.to }); w.n -= n; c.at = Math.max(c.at, now - L.dwell + n * L.person); s.waits.push(now - w.at); if (s.waits.length > 40) s.waits.shift(); } c.wait = c.wait.filter((w) => w.n > 0); if (now - c.at < L.dwell) return; const g = next(c); if (g === null || g === here) { if (g === null) { c.door = Math.max(0, c.door - 1); c.state = 'idle'; } return; } c.to = g; c.state = 'move'; c.trips++;
  }
}
/** People who wait at a lift that stands still take the stairs or another lift. */
function leave(s: LiftState, c: Cabin) { s.done += c.wait.reduce((a, w) => a + w.n, 0); return []; }
/** Goes on in one direction as long as somebody wants to, then turns. */
function next(c: Cabin): number | null { const at = nearest(c), want = new Set([...c.ride.map((r) => r.to), ...c.wait.map((w) => w.from)]); if (!want.size) return null; const l = [...want].sort((a, b) => a - b), on = c.dir > 0 ? l.find((f) => f > at) : [...l].reverse().find((f) => f < at); return on ?? (c.dir > 0 ? [...l].reverse().find((f) => f < at) : l.find((f) => f > at)) ?? at; }
function publish(ctx: Ctx, s: LiftState) { const bad = s.cabins.find((c) => c.state === 'stuck'), e = bad ? ctx.faultEvent('lift.stuck', bad.id) : ctx.causeOf('pwr.SS-5.essential'); ctx.point('LFT.WAIT', mean(s.waits)); ctx.point('LFT.STUCK', s.cabins.filter((c) => c.state === 'stuck').reduce((a, c) => a + inside(c), 0), 'good', e); ctx.point('LFT.OUT', s.cabins.filter((c) => ['stuck', 'off', 'service'].includes(c.state)).length, 'good', e); const off = ESCALATORS.filter((id) => !s.esc[id]!.run); ctx.point('LFT.ESC', ESCALATORS.length - off.length, 'good', off[0] ? ctx.faultEvent('esc.stop', off[0]) ?? ctx.causeOf('pwr.SS-5.normal') : undefined); ctx.set('lift.flow', 1 - off.length * 0.18); ctx.set('load.LIFTS', s.cabins.filter((c) => c.state === 'move').length * 12 + (4 - off.length) * 6); }
