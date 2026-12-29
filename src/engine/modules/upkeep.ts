import { hypot } from '../core/math';
import { refuse, type Ctx, type Module } from '../core/module';
import type { SimTime } from '../core/types';
import type { CallsState } from '../marine/types';
import { follow, streetWay } from '../terminal/streets';
import type { TerminalState } from '../terminal/types';
import { CHECKS, CREWS, PARTS, partId, STOCK, WORK as W, type PartDef, type Permit, type Trade } from '@/seed/control';
import { BERTHS, STS, type P2 } from '@/seed/site';
import { ASSETS } from '@/seed/assets';
import { localHour } from './environment';
import type { DredgeState } from './dredge';
import type { LiftState } from './lifts';

/** Parts wear with the work they really do. A part that comes near its limit stops its machine first. Repairs need people, a part, access, weather, a permit and safe isolation. */
export type Step = 'new' | 'travel' | 'permit' | 'isolate' | 'work' | 'test' | 'done' | 'cancelled';
export interface Order { id: string; key: string; asset: string; part: string; kind: 'planned' | 'repair'; at: SimTime; since: SimTime; step: Step; wait: string; crew: string; done: SimTime; event: number; checks: Partial<Record<string, boolean>>; cond: number }
export interface Van { id: string; x: number; y: number; h: number; k: number; way: P2[]; order: string }
export interface UpkeepState { cond: Record<string, number>; count: Record<string, number>; orders: Order[]; seq: number; stock: Record<string, { have: number; due: SimTime[] }>; auto: boolean; vans: Van[]; busy: Record<Trade, number>; cost: number; finished: number; late: number; used: number[]; stopped: string[]; moor: string[]; near: number }
const DEF = new Map(PARTS.map((p) => [partId(p), p]));
export const partDef = (k: string): PartDef => DEF.get(k)!;
const HOME: P2 = [700, 498], marine = (o: Pick<Order, 'key'>) => partDef(o.key).trade === 'marine';
const spot = (ctx: Ctx, id: string): P2 => { if (id.startsWith('STS')) { const c = ctx.peek<TerminalState>('yard')?.cranes.find((q) => q.id === id); return [c?.x ?? STS.x(0), 40]; } if (id.startsWith('RTG')) { const c = ctx.peek<TerminalState>('yard')?.cranes.find((q) => q.id === id); return c ? [c.x, c.y - 13] : HOME; } const b = BERTHS.find((q) => q.id === id); if (b) return [(b.x0 + b.x1) / 2, 40]; const a = ASSETS.get(id); return a ? [a.at[0], a.at[1]] : HOME; };
const active = (o: Order) => o.step !== 'done' && o.step !== 'cancelled';

export const upkeep: Module<UpkeepState> = {
  id: 'upkeep', period: 10,
  create: (ctx) => { const r = ctx.rng('upkeep'), cond = Object.fromEntries(PARTS.map((p) => [partId(p), r.range(p.warn + 12, 97)])); cond['STS-5:rope'] = 33; cond['RTG-9:tyre'] = 27; cond['WTR-P2:seal'] = 31; return { cond, count: {}, orders: [], seq: 0, stock: Object.fromEntries(Object.entries(STOCK).map(([k, v]) => [k, { have: v.have, due: [] }])), auto: true, vans: [1, 2, 3].map((n) => ({ id: `VAN-${n}`, x: HOME[0] + (n - 2) * 9, y: HOME[1], h: 0, k: 0, way: [], order: '' })), busy: { mech: 0, elec: 0, marine: 0 }, cost: 0, finished: 0, late: 0, used: [], stopped: [], moor: [], near: 0 }; },
  step(ctx, s, dt) { if (ctx.time % 60 === 0) { wear(ctx, s); plan(ctx, s); } for (const o of s.orders) if (active(o)) advance(ctx, s, o); for (const v of s.vans) if (v.way.length && v.k < v.way.length) for (let i = 0; i < dt; i++) if (follow(v, 9)) break; if (ctx.time % 30 === 0) publish(ctx, s); },
  commands: {
    auto(_c, s, cmd, event) { s.auto = cmd.value === true; event(); },
    order(ctx, s, cmd, event) { const d = DEF.get(cmd.target); if (!d) return refuse('refuse.noAsset', { asset: cmd.target }); if (s.orders.some((o) => active(o) && o.key === cmd.target)) return refuse('refuse.doneAlready'); create(ctx, s, cmd.target, 'planned', event()); },
    check(_c, s, cmd, event) { const o = s.orders.find((q) => q.id === cmd.target && active(q)); if (!o) return refuse('refuse.noOrder'); const id = String(cmd.value), all = partDef(o.key).permits.flatMap((p) => CHECKS[p]); if (!all.includes(id)) return refuse('refuse.unknown', { action: id }); o.checks[id] = !o.checks[id]; event(); },
    /** Gives the permit. In manual mode the student goes through the checks first. */
    permit(ctx, s, cmd, event) { const o = s.orders.find((q) => q.id === cmd.target && active(q)); if (!o) return refuse('refuse.noOrder'); if (o.step !== 'permit') return refuse('refuse.notYet'); const miss = missing(ctx, o); if (miss.length) return refuse('refuse.permit', {}, miss.map((m) => 'chk.' + m)); to(ctx, o, 'isolate'); event(); },
    cancel(ctx, s, cmd, event) { const o = s.orders.find((q) => q.id === cmd.target && active(q)); if (!o) return refuse('refuse.noOrder'); if (o.step === 'work' || o.step === 'test') return refuse('refuse.busyStep'); o.step = 'cancelled'; o.done = ctx.time; release(s, o); event(); },
    buy(ctx, s, cmd, event) { const q = STOCK[cmd.target]; if (!q) return refuse('refuse.noAsset', { asset: cmd.target }); if (s.stock[cmd.target]!.due.length >= 3) return refuse('refuse.already'); s.stock[cmd.target]!.due.push(ctx.time + q.days * 86400); s.cost += q.cost; event(); },
  },
  view: (ctx, s) => ({ cond: Object.fromEntries(Object.entries(s.cond).map(([k, v]) => [k, Math.round(v * 10) / 10])), count: Object.fromEntries(Object.entries(s.count).map(([k, v]) => [k, Math.round(v)])), orders: s.orders.map((o) => ({ ...o, checks: { ...o.checks }, miss: o.step === 'permit' ? missing(ctx, o) : [] })), stock: s.stock, auto: s.auto, vans: s.vans.map((v) => ({ id: v.id, x: Math.round(v.x * 10) / 10, y: Math.round(v.y * 10) / 10, h: Math.round(v.h * 100) / 100, order: v.order })), busy: { ...s.busy }, crews: crews(ctx.time), cost: Math.round(s.cost), finished: s.finished, late: s.late, stopped: s.stopped }),
};
const day = (t: number) => { const h = localHour(t); return h >= 6 && h < 18; };
const crews = (t: number) => Object.fromEntries(Object.entries(CREWS).map(([k, v]) => [k, day(t) ? v.day : v.night])) as Record<Trade, number>;
/** Work done since the last look, from the machines themselves. */
function wear(ctx: Ctx, s: UpkeepState) {
  const y = ctx.peek<TerminalState>('yard'), m = ctx.peek<CallsState>('calls'), l = ctx.peek<LiftState>('lifts'), dr = ctx.peek<DredgeState>('dredge'), berthed: string[] = []; if (m) for (const c of m.calls) if (c.moor) { if (!s.moor.includes(c.id)) berthed.push(c.berth); } if (m) s.moor = m.calls.filter((c) => c.moor).map((c) => c.id);
  for (const p of PARTS) { const k = partId(p); let n = 0; if (p.per === 'moves') { const now = p.asset.startsWith('LIFT') ? l?.cabins.find((c) => c.id === p.asset)?.trips : y?.cranes.find((c) => c.id === p.asset)?.total; if (now !== undefined) { n = s.count[k] === undefined ? 0 : now - s.count[k]!; s.count[k] = now; } } else if (p.per === 'hours') { const on = p.asset.startsWith('CH-') ? ctx.flag('run.' + p.asset) : p.asset.startsWith('BELT') ? ctx.reading(`${p.asset}.STATE`) === 'belt.run' : ctx.reading(`${p.asset}.RUN`) === true; n = on ? 1 / 60 : 0; s.count[k] = (s.count[k] ?? 0) + n; } else if (p.per === 'berth') { n = berthed.filter((b) => b === p.asset).length; s.count[k] = (s.count[k] ?? 0) + n; if (dr && n) void dr; } else { n = 1 / 1440; s.count[k] = (s.count[k] ?? 0) + n; } s.cond[k] = Math.max(0, s.cond[k]! - (n * 100) / p.life); }
  for (const p of PARTS) { const e = ctx.faultEvent('part.worn', p.asset); if (e !== undefined && !s.used.includes(e) && PARTS.find((q) => q.asset === p.asset) === p) { s.used.push(e); s.cond[partId(p)] = Math.min(s.cond[partId(p)]!, p.stop + 3); } }
  for (const [k, v] of Object.entries(s.stock)) { const n = v.due.filter((t) => t <= ctx.time).length; if (n) { v.have += n; v.due = v.due.filter((t) => t > ctx.time); } if (ctx.fault('spare.missing', k)) continue; if (s.auto && v.have + v.due.length < STOCK[k]!.min) { v.due.push(ctx.time + STOCK[k]!.days * 86400); s.cost += STOCK[k]!.cost; } }
}
function create(ctx: Ctx, s: UpkeepState, key: string, kind: Order['kind'], cause?: number) { const d = partDef(key), o: Order = { id: `WO-${++s.seq}`, key, asset: d.asset, part: d.part, kind, at: ctx.time, since: ctx.time, step: 'new', wait: '', crew: '', done: 0, event: 0, checks: {}, cond: Math.round(s.cond[key]!) }; o.event = ctx.emit('work.new', d.asset, { part: d.part, kind }, cause); s.orders.push(o); const old = s.orders.filter((q) => !active(q)); if (old.length > 30) s.orders.splice(s.orders.indexOf(old[0]!), 1); }
function plan(ctx: Ctx, s: UpkeepState) {
  s.stopped = []; for (const p of PARTS) { const k = partId(p), c = s.cond[k]!, open = s.orders.some((o) => active(o) && o.key === k), e = ctx.faultEvent('part.worn', p.asset); if (c <= p.stop && p.stop > 0) { s.stopped.push(p.asset); if (!ctx.flag('stop.' + p.asset)) { ctx.emit('part.stop', p.asset, { part: p.part }, e); } } if (!open && c < p.warn && (s.auto || c <= p.stop)) create(ctx, s, k, c <= p.stop + 4 ? 'repair' : 'planned', e); }
  for (const a of new Set(PARTS.map((p) => p.asset))) ctx.set('stop.' + a, s.stopped.includes(a), ctx.faultEvent('part.worn', a));
}
const to = (ctx: Ctx, o: Order, step: Step) => { o.step = step; o.since = ctx.time; o.wait = ''; };
/** Is the machine free, and may people go there now? */
function access(ctx: Ctx, o: Order): string {
  const d = partDef(o.key), y = ctx.peek<TerminalState>('yard'); if (d.permits.includes('height') && ctx.num('env.gust') > W.windMax) return 'wind'; if (d.permits.includes('water') && (!day(ctx.time) || ctx.num('env.hs') > 1.5)) return day(ctx.time) ? 'waves' : 'daylight'; if (ctx.get('plan.port') || ctx.flag('plan.people')) return 'closed';
  if (/^(STS|RTG)/.test(o.asset)) { const c = y?.cranes.find((q) => q.id === o.asset), stop = ctx.flag('stop.' + o.asset); if (!c || c.lift || (c.kind === 'sts' && c.call && !stop)) return 'inuse'; const mates = y!.cranes.filter((q) => q.state === 'service' && q !== c && (c.kind === 'sts' ? q.kind === 'sts' : q.row === c.row)); if (mates.length) return 'other'; } if (o.asset.startsWith('BELT') && ctx.reading('BLK.STATE') === 'line.run') return 'inuse'; if (d.part === 'fender' && ctx.peek<CallsState>('calls')?.calls.some((c) => c.berth === o.asset && c.moor)) return 'inuse'; if (o.asset === 'WTR-P1' && ctx.flag('stop.WTR-P2')) return 'other'; return '';
}
/** Checks of the permits that are not yet done. In automatic mode the foreman does them. */
const missing = (ctx: Ctx, o: Order): string[] => { const d = partDef(o.key), l = [...new Set(d.permits.flatMap((p: Permit) => CHECKS[p]))]; return l.filter((c) => !o.checks[c] || (c === 'wind' && ctx.num('env.gust') > W.windMax) || (c === 'daylight' && !day(ctx.time))); };
const release = (s: UpkeepState, o: Order) => { const v = s.vans.find((q) => q.order === o.id); if (v) { v.order = ''; v.way = streetWay([v.x, v.y], [HOME[0] + (Number(v.id.slice(4)) - 2) * 9, HOME[1]]); v.k = 1; } if (o.crew) { s.busy[partDef(o.key).trade] -= partDef(o.key).men; o.crew = ''; } };
function advance(ctx: Ctx, s: UpkeepState, o: Order) {
  const d = partDef(o.key), now = ctx.time, age = now - o.since;
  if (o.step === 'new') {
    if (now % 60) return; const st = s.stock[d.spare]!; if (st.have < 1 || ctx.fault('spare.missing', d.spare)) { o.wait = 'spare'; return; } if (s.busy[d.trade] + d.men > crews(now)[d.trade] - (ctx.fault('staff.short', 'PORT') > 0.4 ? 2 : 0)) { o.wait = 'people'; return; } const a = access(ctx, o); if (a) { o.wait = a; return; } if (o.kind === 'planned' && !day(now) && d.trade !== 'elec') { o.wait = 'shift'; return; } const v = marine(o) ? null : s.vans.find((q) => !q.order && hypot(q.x - HOME[0], q.y - HOME[1]) < 30); if (!marine(o) && !v) { o.wait = 'van'; return; }
    st.have--; s.busy[d.trade] += d.men; o.crew = v?.id ?? 'boat'; if (v) { v.order = o.id; v.way = streetWay([v.x, v.y], spot(ctx, o.asset)); v.k = 1; } to(ctx, o, 'travel'); return;
  }
  if (o.step === 'travel') { const v = s.vans.find((q) => q.order === o.id); if (v ? v.k >= v.way.length : age > W.travel) to(ctx, o, 'permit'); return; }
  if (o.step === 'permit') { if (s.auto && age > W.permit) { for (const p of d.permits) for (const c of CHECKS[p]) o.checks[c] = true; if (!missing(ctx, o).length) to(ctx, o, 'isolate'); else o.wait = 'wind'; } else if (!s.auto) o.wait = 'permit'; return; }
  if (o.step === 'isolate') { const a = access(ctx, o); if (a && a !== 'other') { o.wait = a; return; } if (age < W.isolate) return; to(ctx, o, 'work'); ctx.set('work.' + o.asset, true, o.event); ctx.emit('work.start', o.asset, { part: o.part }, o.event); return; }
  if (o.step === 'work') { ctx.set('work.' + o.asset, true, o.event); const bad = d.permits.includes('height') && ctx.num('env.gust') > W.windMax + 3 ? 'wind' : ''; o.wait = bad; if (bad) { o.since += 10; return; } if (age >= d.hours * 3600) { to(ctx, o, 'test'); s.cond[o.key] = 100; } return; }
  if (o.step === 'test' && age >= W.test) { s.cost += d.men * d.hours * W.rate; s.finished++; o.step = 'done'; o.done = now; ctx.set('work.' + o.asset, false); ctx.set('stop.' + o.asset, false); ctx.emit('work.done', o.asset, { part: o.part }, o.event); release(s, o); }
}
function publish(ctx: Ctx, s: UpkeepState) { const open = s.orders.filter(active), low = PARTS.reduce((a, p) => Math.min(a, s.cond[partId(p)]!), 100), e = PARTS.map((p) => ctx.faultEvent('part.worn', p.asset)).find((x) => x !== undefined); s.late = open.filter((o) => ctx.time - o.at > 3 * 86400).length; ctx.point('UPK.OPEN', open.length, 'good', e); ctx.point('UPK.WORK', open.filter((o) => o.step === 'work').length); ctx.point('UPK.LOW', low, 'good', e); ctx.point('UPK.STOP', s.stopped.length, 'good', e); ctx.point('UPK.SPARES', Object.values(s.stock).filter((q) => q.have < 1).length, 'good', Object.keys(s.stock).map((k) => ctx.faultEvent('spare.missing', k)).find((x) => x !== undefined)); ctx.point('UPK.COST', s.cost); }
