import { atan2, clamp, hypot } from '../core/math';
import { refuse, type Ctx, type Module } from '../core/module';
import type { SimTime } from '../core/types';
import { SILT_N } from '../marine/depth';
import { energy, FENDER } from '../marine/mooring';
import { SHIP_TYPES } from '@/seed/ships';
import type { CallsState } from '../marine/types';
import { DREDGE as D, WORKS as W } from '@/seed/safety';
import { BERTHS, CHANNEL as C, type P2 } from '@/seed/site';

/** A trailing suction dredger loads in the channel, sails to the disposal ground and comes back. It also keeps the condition of quays and walls. */
export interface DredgeState {
  ship: { x: number; y: number; h: number; v: number; state: 'home' | 'sail' | 'load' | 'clear' | 'away' | 'dump' | 'return'; load: number; at: SimTime; way: P2[]; k: number }; jobs: { from: number; to: number; deep: number; done: boolean }[]; overflow: boolean; auto: boolean; turbid: number; held: boolean; sum: { m3: number; loads: number; cost: number; hours: number }; cut: number[]; n: number; i: number; dir: 1 | -1;
  quay: Record<string, { scour: number; cp: number; settle: number; rail: number; fender: number; /** where a fender is broken */ fx?: number; repair: SimTime; what: string }>; wall: Record<'BW-W' | 'BW-E', { cond: number; over: number }>; calls: number;
}
const LEN = (C.innerTo - C.outerFrom) / SILT_N; export const midOf = (i: number) => C.outerFrom + (i + 0.5) * LEN;
export const dredge: Module<DredgeState> = {
  id: 'dredge', period: 1,
  create(ctx) { const r = ctx.rng('dredge'); return { ship: { x: D.home[0], y: D.home[1], h: -Math.PI / 2, v: 0, state: 'home', load: 0, at: 0, way: [], k: 0 }, jobs: [], overflow: true, auto: true, turbid: 4, held: false, sum: { m3: 0, loads: 0, cost: 0, hours: 0 }, cut: Array.from({ length: SILT_N }, () => 0), n: 0, i: 0, dir: 1, quay: Object.fromEntries(BERTHS.map((b) => [b.id, { scour: r.range(0.1, 0.5), cp: r.range(-0.98, -0.9), settle: r.range(2, 9), rail: r.range(1, 5), fender: r.range(88, 98), repair: 0, what: '' }])), wall: { 'BW-W': { cond: 96, over: 0 }, 'BW-E': { cond: 94, over: 0 } }, calls: 0 }; },
  step(ctx, s) { if (s.ship.state !== 'home' || s.jobs.some((j) => !j.done)) work(ctx, s); s.turbid += ((s.ship.state === 'load' && !s.held ? (s.overflow ? 150 : 38) : 0) + 4 + ctx.num('env.hs') * 3 - s.turbid) / (s.ship.state === 'load' ? 900 : 2400); if (ctx.time % 60 === 0) structures(ctx, s); if (ctx.time % 10 === 0) publish(ctx, s); },
  commands: {
    plan(_c, s, cmd, event) { const v = cmd.value as { from?: number; to?: number; deep?: number }, a = Math.round(Number(v?.from)), b = Math.round(Number(v?.to)), d = Number(v?.deep ?? 0); if (!(a >= 0 && b < SILT_N && a <= b)) return refuse('refuse.range', { min: 1, max: SILT_N }); if (!(d >= 0 && d <= 0.5)) return refuse('refuse.range', { min: 0, max: 0.5 }); if (s.jobs.filter((j) => !j.done).length > 3) return refuse('refuse.dredgeMany'); s.jobs.push({ from: a, to: b, deep: d, done: false }); if (s.jobs.length > 8) s.jobs.shift(); event(); },
    cancel(_c, s, _cmd, event) { if (!s.jobs.some((j) => !j.done)) return refuse('refuse.doneAlready'); for (const j of s.jobs) j.done = true; event(); },
    overflow(_c, s, cmd, event) { s.overflow = cmd.value === true; event(); },
    repair(ctx, s, cmd, event) { const q = s.quay[cmd.target], v = String(cmd.value); if (!q) return refuse('refuse.noAsset', { asset: cmd.target }); if (q.repair) return refuse('refuse.busyStep'); const here = over(ctx, cmd.target, v === 'fender' ? q.fx : undefined); if ((v === 'scour' || v === 'fender') && here) return refuse('refuse.quayShip'); if (!['scour', 'rail', 'fender'].includes(v)) return refuse('refuse.unknown', { action: v }); q.repair = ctx.time + (v === 'rail' ? W.rail.repair : W.scour.repair); q.what = v; event(); },
  },
  view: (ctx, s) => ({ ship: { x: r1(s.ship.x), y: r1(s.ship.y), h: Math.round(s.ship.h * 1000) / 1000, v: r1(s.ship.v), state: s.ship.state, load: Math.round(s.ship.load), part: s.ship.load / D.hopper }, jobs: s.jobs.map((j) => ({ ...j })), overflow: s.overflow, turbid: r1(s.turbid), held: s.held, sum: { ...s.sum, m3: Math.round(s.sum.m3), cost: Math.round(s.sum.cost) }, at: s.ship.state === 'load' ? s.i : -1, quay: s.quay, wall: s.wall, busy: ctx.flag('dredge.channel') }),
};
const r1 = (n: number) => Math.round(n * 10) / 10;
function sail(s: DredgeState, state: DredgeState['ship']['state'], way: P2[]) { s.ship.state = state; s.ship.way = way; s.ship.k = 0; }
function step(b: DredgeState['ship'], v: number) { const p = b.way[b.k]; if (!p) return true; const dx = p[0] - b.x, dy = p[1] - b.y, d = hypot(dx, dy), last = b.k === b.way.length - 1, lim = last ? Math.min(v, 0.4 + d / 60) : v; b.v = Math.min(lim, b.v + 0.03); let e = atan2(dx, dy) - b.h; while (e > Math.PI) e -= 2 * Math.PI; while (e < -Math.PI) e += 2 * Math.PI; b.h += clamp(e, -0.012, 0.012); if (d <= b.v + 0.5) { b.k++; if (last) { b.v = 0; return true; } } else { b.x += (dx / d) * b.v; b.y += (dy / d) * b.v; } return false; }
const OUT: P2[] = [[2170, -330], [1300, -700], [620, -1300], [470, -1700]];
function work(ctx: Ctx, s: DredgeState) {
  const b = s.ship, now = ctx.time, silt = ctx.peek<CallsState>('calls')!.mud, rough = ctx.num('env.hs') > 2.2 || ctx.num('env.vis') < 1000, job = s.jobs.find((j) => !j.done), ship = ctx.flag('mar.channel') || ctx.flag('mar.wants'); s.sum.hours += 1 / 3600;
  const next = () => { let best = -1, v = 0.03; for (let i = job?.from ?? 0; i <= (job?.to ?? -1); i++) { const q = (silt[i] ?? 0) - s.cut[i]! + job!.deep; if (q > v) { v = q; best = i; } } return best; };
  if (b.state === 'home') { if (!job || rough || ctx.flag('mar.basin')) return; if (next() < 0) { job.done = true; return; } if (ship) return; s.i = next(); sail(s, 'sail', [...OUT, [480, Math.min(-1800, midOf(s.i))]]); ctx.emit('dredge.start', 'DRG-1', { n: s.i + 1 }); return; }
  const stop = (b.y < -1950 && b.y > -2500 && b.state === 'return' && (ctx.flag('mar.basin') || ctx.flag('mar.channel'))) || (b.state === 'sail' && b.y > -1500 && b.y < -1100 && b.k > 2 && ctx.flag('mar.basin'));
  if (stop) { b.v = 0; return; } if (b.state === 'sail') { if (step(b, D.v)) { b.state = ship ? 'clear' : 'load'; b.at = now; } return; }
  if (b.state === 'clear') { if (!b.way[b.k] && ship && Math.abs(b.x - 400) < 190) { b.way = [[b.x < 400 ? 200 : 600, b.y]]; b.k = 0; } /* never wait inside the lane that a ship wants */ if (b.way[b.k]) step(b, 2.5); else b.v = 0; if (!ship && !rough) { b.state = 'load'; b.at = now; } else if (!job) sail(s, 'return', [...OUT].reverse().concat([D.home])); return; }
  if (b.state === 'load') {
    if (ship) { b.state = 'clear'; ctx.emit('dredge.aside', 'DRG-1', {}); const x = b.x < 400 ? 200 : 600; b.way = [[x, b.y]]; b.k = 0; return; } if (rough) { b.state = 'clear'; return; }
    if (s.held ? s.turbid < D.turbid.limit * 0.6 : s.turbid > D.turbid.limit) { s.held = !s.held; ctx.emit(s.held ? 'dredge.held' : 'dredge.again', 'DRG-1', { v: Math.round(s.turbid) }); if (s.held && s.auto) s.overflow = false; } const y0 = midOf(s.i) - LEN * 0.4, y1 = midOf(s.i) + LEN * 0.4; b.v = 1.2; b.y += s.dir * b.v; b.x += Math.abs(b.x - 400) > 100 ? Math.sign(400 - b.x) * 0.4 : (s.dir > 0 ? 0.03 : -0.03); const goal = s.dir > 0 ? 0 : Math.PI; let e = goal - b.h; while (e > Math.PI) e -= 2 * Math.PI; while (e < -Math.PI) e += 2 * Math.PI; b.h += clamp(e, -0.02, 0.02); if (b.y > y1) s.dir = -1; else if (b.y < y0) s.dir = 1;
    if (s.held) return; const rate = (D.hopper / D.load) * (s.overflow ? 1 : b.load > D.hopper * 0.55 ? 0 : 1); const real = silt[s.i]! - s.cut[s.i]! + (job?.deep ?? 0); const q = Math.min(rate / D.bulk, Math.max(0, real) * D.area); b.load += q * D.bulk; s.cut[s.i]! += q / D.area; s.sum.m3 += q;
    if (q <= 1e-6 && rate > 0) { const n = next(); if (n >= 0) { s.i = n; sail(s, 'sail', [[480, midOf(n)]]); return; } if (job) { job.done = true; ctx.emit('dredge.done', 'DRG-1', { m3: Math.round(s.sum.m3) }); } }
    if (b.load >= D.hopper || rate === 0 || !s.jobs.some((j) => !j.done)) { s.held = false; sail(s, 'away', [[180, b.y - 150], D.ground]); } return;
  }
  if (b.state === 'away') { if (step(b, D.v)) { b.state = 'dump'; b.at = now; } return; }
  if (b.state === 'dump') { b.v = 0; b.load = Math.max(0, b.load - D.hopper / D.dump); if (b.load > 0) return; s.sum.loads++; s.sum.cost += (D.hopper / D.bulk) * D.cost; const n = job ? next() : -1; if (job && n < 0) job.done = true; if (s.auto && job) s.overflow = true; if (n >= 0 && !rough) { s.i = n; sail(s, 'sail', [[180, midOf(n) - 200], [320, midOf(n)]]); } else sail(s, 'return', [[680, -8600], [680, -2600], ...[...OUT].reverse(), D.home]); return; }
  if (step(b, D.v)) { b.state = 'home'; b.h = -Math.PI / 2; b.x = D.home[0]; b.y = D.home[1]; s.sum.hours = Math.round(s.sum.hours * 10) / 10; }
}
/** Is a ship at this berth, or over the broken fender? */
const over = (ctx: Ctx, berth: string, x?: number) => !!ctx.peek<CallsState>('calls')?.calls.some((c) => c.berth === berth && (c.moor || c.status === 'berthing') && (x === undefined || Math.abs(c.x - x) < SHIP_TYPES[c.kind].L / 2 + 15));
/** Quays, crane rails and breakwaters change slowly. Storms, propellers and heavy loads do most of it. */
function structures(ctx: Ctx, s: DredgeState) {
  for (const c of ctx.peek<CallsState>('calls')?.calls ?? []) if (c.moor?.first !== undefined && ctx.time - c.moor.first < 60 && c.moor.vb > 0.13) { const q = s.quay[c.berth], hit = energy(SHIP_TYPES[c.kind], c.T, c.moor.vb) / FENDER.energy; if (q && hit > 1) { q.fender = Math.max(20, q.fender - 26 * Math.min(2.4, hit)); q.fx = c.x; ctx.emit('fender.broken', c.berth, { v: Math.round(q.fender) }, ctx.faultEvent('berth.fast', c.berth) ?? ctx.causeOf('env.cause')); } }
  if (s.auto) for (const id in s.quay) { const q = s.quay[id]!; if (q.fender < 70 && !q.repair && !over(ctx, id, q.fx)) { q.repair = ctx.time + W.scour.repair; q.what = 'fender'; } }
  const hs = ctx.num('env.hs'), tide = ctx.num('env.tide'), list = ctx.peek<CallsState>('calls')?.calls ?? [], cp = ctx.fault('cp.out', 'QUAY') > 0, dep = list.filter((c) => c.status === 'unberthing' || c.status === 'berthing');
  for (const id in s.quay) { const q = s.quay[id]!; if (dep.some((c) => c.berth === id)) { q.scour += 0.0004; q.fender = Math.max(40, q.fender - 0.002); } q.cp += ((cp ? W.cp.off : -0.95) - q.cp) / 2400; q.settle += 0.0000005 + (q.scour > W.scour.warn ? 0.00002 : 0); if (id === 'CT') q.rail += 0.000004 + (ctx.fault('rail.move', 'CT') ? 0.09 * (q.rail < 14 ? 1 : 0) : 0); if (ctx.fault('scour.deep', id) && q.scour < 1.8) q.scour += 0.03; if (q.repair && ctx.time >= q.repair) { q.repair = 0; if (q.what === 'scour') q.scour = 0.1; else if (q.what === 'rail') q.rail = 1; else { q.fender = 100; delete q.fx; } ctx.emit('quay.done', id, { what: q.what }); } }
  for (const k of ['BW-W', 'BW-E'] as const) { const w = s.wall[k], free = 8.2 - tide; w.over = Math.max(0, hs * 1.75 - free) * 12; if (hs > 3) w.cond = Math.max(20, w.cond - (hs - 3) * 0.004); }
}
function publish(ctx: Ctx, s: DredgeState) {
  const b = s.ship, inCh = b.state !== 'home' && b.y > -11000 && b.x > -100, e = ctx.causeOf('env.cause'); ctx.point('DRG.STATE', 'drg.' + (s.held ? 'held' : b.state)); ctx.point('DRG.LOAD', b.load); ctx.point('DRG.TURB', s.turbid); ctx.set('dredge.channel', b.state !== 'home' && b.state !== 'dump' && (b.state === 'load' || (b.y > -1950 && b.x < 1900) || (Math.abs(b.x - 400) < 170 && b.y > -11000))); ctx.set('dredge.y', inCh ? b.y : 0); ctx.set('dredge.turbid', s.turbid);
  const q = Object.values(s.quay); ctx.point('QUAY.SCOUR', Math.max(...q.map((x) => x.scour))); ctx.point('QUAY.CP', Math.max(...q.map((x) => x.cp)) * 1000, 'good', ctx.faultEvent('cp.out', 'QUAY')); ctx.point('QUAY.RAIL', s.quay.CT!.rail, 'good', ctx.faultEvent('rail.move', 'CT')); ctx.point('BW.OVER', Math.max(s.wall['BW-W'].over, s.wall['BW-E'].over), 'good', e); ctx.point('BW.COND', Math.min(s.wall['BW-W'].cond, s.wall['BW-E'].cond)); ctx.set('quay.rail', s.quay.CT!.rail); if (s.quay.CT!.repair && s.quay.CT!.what === 'rail') ctx.set('quay.railWork', true); else if (ctx.flag('quay.railWork')) ctx.set('quay.railWork', false);
}
