import { atan2, clamp, hypot } from '../core/math';
import { refuse, type Ctx, type Module } from '../core/module';
import type { SimTime } from '../core/types';
import { QUAY } from '@/seed/site';
import { RORO as R } from '@/seed/terminals';
import { PARAMS as P } from '@/seed/params';
import { alongsideNow, freshJob, shipAt, type ShipJob } from '../terminal/job';
import { clearStart, drive, lorryView, makeLorry, type Lorry } from '../terminal/lorries';

type P2 = readonly [number, number];
/** 0 empty, 1 car, 2 electric car, 3 damaged car. */
export type CarKind = 0 | 1 | 2 | 3;
export interface Mover { k: 'car' | 'van' | 'tow'; way: 'yard' | 'back' | 'load' | 'bay'; s: number; len: number; slot: number; lorry: string; car: CarKind; x: number; y: number; h: number; gang: number }
export interface Gang { state: 'board' | 'drive' | 'back' | 'off'; at: SimTime; sent: number; want: number; home: number }
export interface RoroState {
  job: ShipJob | null; slots: CarKind[]; n: number; gangs: Gang[]; gangsOn: number; lash: number; /** cars already free of their lashings */ lashers: number; movers: Mover[]; lorries: Lorry[]; seq: number; order: SimTime; slope: number; ramp: number; /** 0 up, 1 down */ checked: number; damaged: number; gone: number; landed: number; start: number; trucks: number;
  hot: { slot: number; temp: number; since: SimTime; safe: boolean } | null; rate: number[]; cause: Record<string, number>; next: number; chargers: number;
}
const N = R.yard.rows * R.yard.cols * R.yard.deep, GATE: P2 = [945, 157.6], SPEED = { car: 6.5, van: 8, tow: 2.5 };
/** Middle of a parking place. Places fill row by row. */
export const slotAt = (i: number): P2 => { const Y = R.yard, row = Math.floor(i / (Y.cols * Y.deep)), q = i % (Y.cols * Y.deep), col = Math.floor(q / Y.deep), d = Y.deep - 1 - (q % Y.deep); return [Y.x0 + col * Y.dx, Y.y0 + row * Y.dy + 2.5 + d * 5]; };
const usable = (i: number) => { const [x, y] = slotAt(i); return !([920, 1100, 1290].some((mx) => Math.abs(mx - x) < 2.4 && y > 294 && y < 306)); };
const aisle = (i: number) => slotAt(i)[1] - ((slotAt(i)[1] - R.yard.y0) % R.yard.dy) - 3;
/** Way from the ramp to a parking place, and from there to a car carrier. */
export function wayOf(m: Pick<Mover, 'way' | 'slot'> & { from?: P2; bay?: number }, shipX: number): P2[] {
  const [x, y] = slotAt(Math.max(0, m.slot)), a = aisle(Math.max(0, m.slot)), sx = shipX - 100; const ramp: P2[] = [[sx + 14, -12], [sx - 2, -10], [sx - 32, 8], [945, 14]];
  if (m.way === 'yard') return [...ramp, GATE, [899.5, 157.6], [899.5, a], [x, a], [x, y]]; if (m.way === 'back') return [[Math.min(x + 6, 1286), a - 1.4], [896, a - 1.4], [896, 161], [948.5, 161], [948.5, 14], [sx - 34, 5], [sx - 2, -14], [sx + 14, -14]];
  const bx = 1190 - (m.bay ?? 0) * 80; return m.way === 'load' ? [[x, y], [x, a], [1296, a], [1296, 157.6], [bx + 14, 157.6], [bx + 9, 153]] : [[x, y], [x, a], [1296, a], [1296, 420], [1240, 428]];
}
export const lengthOf = (l: P2[]) => l.reduce((s, p, i) => (i ? s + hypot(p[0] - l[i - 1]![0], p[1] - l[i - 1]![1]) : 0), 0);
export function along(l: P2[], s: number): [number, number, number] { let i = 1; for (; i < l.length - 1; i++) { const d = hypot(l[i]![0] - l[i - 1]![0], l[i]![1] - l[i - 1]![1]); if (s <= d) break; s -= d; } const a = l[i - 1]!, b = l[i]!, d = Math.max(0.01, hypot(b[0] - a[0], b[1] - a[1])), f = clamp(s / d, 0, 1); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, atan2(b[0] - a[0], b[1] - a[1])]; }
const count = (s: RoroState) => s.slots.reduce<number>((a, v) => a + (v ? 1 : 0), 0);
export const roroError = (s: RoroState) => s.start + s.landed - count(s) - s.movers.filter((m) => m.k !== 'van').length - s.lorries.reduce((a, l) => a + l.load, 0) - s.gone;

export const roro: Module<RoroState> = {
  id: 'roro', period: 1,
  create(ctx) {
    const r = ctx.rng('roro'), slots: CarKind[] = Array.from({ length: N }, (_, i) => (i < 2350 && usable(i) && r.next() < 0.88 ? kind(r.next()) : 0)); const n = slots.filter(Boolean).length;
    return { job: null, slots, n, gangs: Array.from({ length: 4 }, (_, i) => ({ state: 'off', at: 0, sent: 0, want: 0, home: i })), gangsOn: R.gangs, lash: 0, lashers: 2, movers: [], lorries: [], seq: 0, order: ctx.time, slope: 0, ramp: 0, checked: n, damaged: slots.filter((v) => v === 3).length, gone: 0, landed: 0, start: n, trucks: 0, hot: null, rate: [], cause: {}, next: 2351, chargers: 24 };
  },
  step(ctx, s) { ship(ctx, s); traffic(ctx, s); carriers(ctx, s); heat(ctx, s); if (ctx.time % 60 === 0) { s.rate.push(s.landed); if (s.rate.length > 61) s.rate.shift(); } if (ctx.time % 5 === 0) publish(ctx, s); },
  commands: {
    gangs(_c, s, cmd, event) { const v = Number(cmd.value); if (!(v >= 1 && v <= 4)) return refuse('refuse.range', { min: 1, max: 4 }); s.gangsOn = Math.round(v); event(); },
    lashers(_c, s, cmd, event) { const v = Number(cmd.value); if (!(v >= 0 && v <= 4)) return refuse('refuse.range', { min: 0, max: 4 }); s.lashers = Math.round(v); event(); },
    /** Tows a hot electric car to the open place beside the yard, away from the others. */
    isolate(_c, s, _cmd, event) { const h = s.hot; if (!h || h.safe || s.movers.some((m) => m.k === 'tow')) return refuse('refuse.roroCool'); if (h.temp > 110) return refuse('refuse.roroFire'); const e = event(); s.cause.hot = e; const car = s.slots[h.slot]!; s.slots[h.slot] = 0; s.movers.push(mover('tow', 'bay', h.slot, car, s, 0)); },
  },
  view: (ctx, s) => view(ctx, s),
};
const kind = (q: number): CarKind => (q < R.damage ? 3 : q < R.ev + R.damage ? 2 : 1);
function mover(k: Mover['k'], way: Mover['way'], slot: number, car: CarKind, s: RoroState, gang: number, lorry = '', bay = 0): Mover { const l = wayOf({ way, slot, bay }, SHIPX), [x, y, h] = along(l, 0); void s; return { k, way, s: 0, len: lengthOf(l), slot, lorry, car, x, y, h, gang }; }
const SHIPX = 1100;
function freeSlot(s: RoroState): number { for (let q = 0; q < N; q++) { const i = (s.next + q) % N; if (!s.slots[i] && usable(i) && (q > 40 || true) && !s.movers.some((m) => m.k !== 'van' && m.way === 'yard' && m.slot === i)) { const col = i - (i % R.yard.deep); let blocked = false; for (let d = i + 1; d < col + R.yard.deep; d++) if (s.slots[d]) blocked = true; if (blocked) continue; s.next = i + 1; return i; } } return -1; }
function ship(ctx: Ctx, s: RoroState) {
  const c = shipAt(ctx, 'car'), now = ctx.time, r = ctx.rng('roro'); if (c && s.job?.call !== c.id) { s.job = freshJob(c, now); s.lash = 60; s.ramp = c.done > c.work * 0.015 ? 1 : 0; }
  const j = s.job, here = j ? alongsideNow(ctx, j.call) : undefined; if (j && !here) { s.job = null; s.ramp = 0; for (const g of s.gangs) g.state = 'off'; return; } if (!j || !here) return;
  s.slope = ((ctx.num('env.tide') + R.ramp.sill - here.T - QUAY) / R.ramp.L) * 100; const steep = Math.abs(s.slope) > R.ramp.stop, bad = ctx.fault('ramp.fail', 'RAMP-1') > 0, wind = ctx.num('env.gust') > P.limits.craneStop, hold = here.wait === 'hold', full = s.n > R.cap - 10, onway = s.movers.filter((m) => m.way === 'yard' || m.way === 'back').length;
  const done = j.done >= j.work, fire = ctx.flag('safe.cars') || ctx.flag('plan.people'), stop = hold || fire || steep || bad || wind || full || done; if (!(done && !onway) && !bad) s.ramp = Math.min(1, s.ramp + 1 / 600); if (done && !onway) s.ramp = Math.max(0, s.ramp - 1 / 600);
  s.lash = Math.min(j.work - j.done, s.lash + (s.lashers * 100) / 3600);
  s.gangs.forEach((g, i) => {
    if (g.state === 'off') { if (i < s.gangsOn && !stop && s.ramp >= 1) { g.state = 'board'; g.at = now + i * 170; } return; }
    if (g.state === 'board') { if (i >= s.gangsOn || (stop && now > g.at)) { g.state = 'off'; return; } if (now >= g.at) { g.want = Math.min(R.drivers, j.work - j.done, Math.floor(s.lash)); g.sent = 0; if (g.want >= 1) g.state = 'drive'; } return; }
    if (g.state === 'drive') { if (j.done >= j.work) g.want = g.sent; if (g.sent < g.want && now >= g.at && !steep && !bad) { const slot = freeSlot(s); if (slot < 0) { g.want = g.sent; return; } g.sent++; g.at = now + 9; s.lash--; j.done++; s.landed++; const m = mover('car', 'yard', slot, kind(r.next()), s, i); s.movers.push(m); g.home = slot; } if (g.sent >= g.want && !s.movers.some((m) => m.gang === i && m.way === 'yard')) { if (g.want === 0) { g.state = 'board'; g.at = now + 60; } else { g.state = 'back'; s.movers.push(mover('van', 'back', g.home, 0, s, i)); } } return; }
    if (!s.movers.some((m) => m.gang === i && m.k === 'van')) { g.state = 'board'; g.at = now + 45; }
  });
  j.stop = hold ? 'hold' : bad || steep || fire ? 'safety' : wind ? 'wind' : full ? 'store' : s.lash < 1 && s.lashers === 0 ? 'people' : null; j.cause = fire ? ctx.causeOf('safe.cars') ?? ctx.causeOf('plan.people') : bad ? ctx.faultEvent('ramp.fail', 'RAMP-1') : ctx.causeOf('env.cause'); if (done && !onway && s.ramp <= 0) { j.stop = null; j.end = true; }
}
function traffic(ctx: Ctx, s: RoroState) {
  const far = (m: Mover) => m.len - m.s;
  for (const m of [...s.movers]) {
    const l = wayOf({ way: m.way, slot: m.slot, bay: bayOf(s, m) }, SHIPX); let v = SPEED[m.k]; const end = far(m); if (end < 30) v = Math.min(v, 2.5); if (m.s < 60 && m.way === 'yard') v = Math.min(v, 4);
    for (const o of s.movers) if (o !== m && o.way === m.way) { const d = hypot(o.x - m.x, o.y - m.y); if (d < 14 && o.s > m.s && !(o.way === 'yard' && far(o) < 6)) v = Math.min(v, d < 8 ? 0 : 2); }
    m.s += v; [m.x, m.y, m.h] = along(l, m.s); if (m.s < m.len) continue; s.movers.splice(s.movers.indexOf(m), 1);
    if (m.way === 'yard') { s.slots[m.slot] = m.car; s.n++; s.checked++; if (m.car === 3) { s.damaged++; ctx.emit('car.damage', 'CARYARD', { n: m.slot + 1 }); } }
    else if (m.way === 'load') { const q = s.lorries.find((x) => x.id === m.lorry); if (q) q.load++; } else if (m.way === 'bay') { s.gone++; s.n--; if (s.hot) s.hot.safe = true; ctx.emit('ev.safe', 'CARYARD', {}, s.cause.hot); }
  }
}
const bayOf = (s: RoroState, m: Mover) => { const l = s.lorries.find((q) => q.id === m.lorry); return l ? 1 - Math.max(0, l.bay) : 0; };
function carriers(ctx: Ctx, s: RoroState) {
  const now = ctx.time, r = ctx.rng('roro'), h = ((now + P.localOffset) % 86400) / 3600;
  if (now >= s.order) { s.order = now + clamp(r.exp(86400 / R.perDay) / (h > 5 && h < 21 ? 1.35 : 0.3) / clamp(s.n / 1900, 0.05, 2), 120, 9000); if (s.n > 60 && s.lorries.length < 8 && clearStart(s.lorries, 'cars')) s.lorries.push(makeLorry(`CC-${++s.seq}`, 'cars', 'cars', R.transporter, now)); }
  for (const l of s.lorries) if (l.state === 'bay') { const on = s.movers.filter((m) => m.lorry === l.id).length; if (l.load + on < l.want && now >= l.until && on < 2) { let i = -1; for (let q = 0; q < N && i < 0; q++) { const k = (s.next + 60 + q) % N; if (s.slots[k] && s.slots[k] !== 3 && s.hot?.slot !== k && !front(s, k)) i = k; } if (i < 0) { l.want = l.load; continue; } l.until = now + R.load / R.transporter; const car = s.slots[i]!; s.slots[i] = 0; s.n--; s.movers.push(mover('car', 'load', i, car, s, -1, l.id, 1 - l.bay)); } }
  for (const l of drive(s.lorries, (q) => q.load >= q.want && now >= q.until)) { s.gone += l.load; s.trucks++; }
}
/** True when another car stands between this one and the aisle. */
function front(s: RoroState, i: number) { const col = i - (i % R.yard.deep); for (let d = i + 1; d < col + R.yard.deep; d++) if (s.slots[d]) return true; return false; }
/** An electric car whose battery heats up by itself. */
function heat(ctx: Ctx, s: RoroState) {
  const f = ctx.fault('ev.hot', 'CARYARD'); if (f && !s.hot) { const list = s.slots.map((v, i) => (v === 2 && !front(s, i) ? i : -1)).filter((i) => i >= 0); if (list.length) { const slot = list[Math.floor(list.length / 2)]!; s.hot = { slot, temp: 31, since: ctx.time, safe: false }; s.cause.hot = ctx.emit('ev.heat', 'CARYARD', { n: slot + 1 }, ctx.faultEvent('ev.hot', 'CARYARD')); } }
  const h = s.hot; if (!h) return; if (!f && (h.safe || h.temp < 45)) { s.hot = null; return; } h.temp += ctx.flag('safe.carCool') && h.temp > 32 ? -0.12 : h.safe || !f ? -0.02 : h.temp < 60 ? 0.03 : 0.06; h.temp = clamp(h.temp, 25, 420); ctx.set('fire.CARYARD', h.temp > 130 && !h.safe, s.cause.hot);
}
const rateOf = (s: RoroState) => (s.rate.length > 1 ? ((s.rate.at(-1)! - s.rate[0]!) / (s.rate.length - 1)) * 60 : 0);
function publish(ctx: Ctx, s: RoroState) { const e = ctx.faultEvent('ramp.fail', 'RAMP-1') ?? ctx.causeOf('env.cause'), pt = (id: string, v: number | boolean | string, c = e) => ctx.point(id, v, 'good', c); pt('RO.CARS', s.n); pt('RO.SLOPE', s.job ? s.slope : 0); pt('RO.RATE', rateOf(s)); pt('RO.LEFT', s.job ? s.job.work - s.job.done : 0); pt('RO.LASH', s.job ? s.lash : 0); pt('RO.HOT', s.hot && !s.hot.safe ? s.hot.temp : 30, s.cause.hot); pt('RO.DAMAGE', s.damaged); pt('RO.ERR', roroError(s)); pt('RO.RAMP', ctx.fault('ramp.fail', 'RAMP-1') ? 'ramp.fault' : s.ramp >= 1 ? 'ramp.down' : s.ramp > 0 ? 'ramp.moving' : 'ramp.up'); ctx.set('load.EV', s.chargers * 7); }
const r2 = (v: number) => Math.round(v * 100) / 100;
function view(ctx: Ctx, s: RoroState) {
  const j = s.job; return {
    job: j ? { call: j.call, ship: j.ship, work: j.work, done: j.done, stop: j.stop, end: j.end } : null, slots: s.slots.join(''), n: s.n, gangs: s.gangs.map((g) => ({ state: g.state, sent: g.sent, want: g.want })), gangsOn: s.gangsOn, lashers: s.lashers, lash: Math.floor(s.lash), slope: r2(s.slope), ramp: r2(s.ramp), movers: s.movers.map((m, i) => ({ id: `${m.k}${m.gang}-${m.slot}-${m.way}`, k: m.k, x: r2(m.x), y: r2(m.y), h: Math.round(m.h * 1000) / 1000, s: r2(m.s), car: m.car, way: m.way, i })),
    lorries: s.lorries.map(lorryView), damaged: s.damaged, landed: s.landed, gone: s.gone, start: s.start, trucks: s.trucks, hot: s.hot ? { ...s.hot, temp: Math.round(s.hot.temp) } : null, rate: Math.round(rateOf(s)), error: roroError(s), evs: s.slots.reduce<number>((a, v) => a + (v === 2 ? 1 : 0), 0), fire: ctx.flag('fire.CARYARD'),
  };
}
export type RoroView = ReturnType<typeof view>;
