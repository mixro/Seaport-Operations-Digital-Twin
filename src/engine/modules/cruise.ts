import { clamp } from '../core/math';
import { refuse, type Ctx, type Module } from '../core/module';
import type { SimTime } from '../core/types';
import { QUAY } from '@/seed/site';
import { CRUISE as C } from '@/seed/terminals';
import { PARAMS as P } from '@/seed/params';
import { alongsideNow, freshJob, shipAt, type ShipJob } from '../terminal/job';
import { clearStart, drive, lorryView, makeLorry, type Lorry } from '../terminal/lorries';

/** Places where passengers stand, in the order of their way. Out: from the ship to the city. In: from the city to the ship. */
export const OUT = ['ship', 'gangway', 'passport', 'luggage', 'kerb'] as const;
export const IN = ['hall', 'security', 'checkin', 'border', 'shops', 'walk'] as const;
export type Place = `o.${(typeof OUT)[number]}` | `i.${(typeof IN)[number]}`;
/** People who walk from one place to the next need time. Each entry is one group. */
interface Walk { n: number; to: Place | 'aboard'; at: SimTime; ways: number }
export interface CruiseState {
  job: ShipJob | null; n: Record<string, number>; walks: Walk[]; out: number; in: number; aboard: number; due: number; /** people who still come from the city */ left: number; came: number; credit: Record<string, number>;
  auto: boolean; counters: number; toOut: number; lanes: number; gates: number; crews: number; buses: number; apart: boolean; walked: [number, number]; near: number; bags: { ship: number; hall: number; back: number; loaded: number }; angle: number; gang: number; open: boolean; lorries: Lorry[]; seq: number; order: SimTime; waits: { out: number; in: number; max: number }; begun: SimTime; closing: boolean; sum: { out: number; in: number; ships: number; buses: number };
}
const zero = () => ({ 'o.ship': 0, 'o.gangway': 0, 'o.passport': 0, 'o.luggage': 0, 'o.kerb': 0, 'i.hall': 0, 'i.security': 0, 'i.checkin': 0, 'i.border': 0, 'i.shops': 0, 'i.walk': 0 }) as Record<string, number>;
const walking = (s: CruiseState, pre: string) => s.walks.reduce((a, w) => a + (w.to.startsWith(pre) || (pre === 'i.' && w.to === 'aboard') ? w.n : 0), 0);
const riding = (s: CruiseState, side: 'out' | 'in') => s.lorries.reduce((a, l) => a + (side === 'in' ? (l.note === 'in' ? l.load : 0) : l.note === 'out' ? l.load : 0), 0);
export const cruiseError = (s: CruiseState) => s.job ? s.out - (s.n['o.ship']! + s.n['o.gangway']! + s.n['o.passport']! + s.n['o.luggage']! + s.n['o.kerb']!) - walking(s, 'o.') - riding(s, 'out') - s.left + (s.in - s.due - s.came - riding(s, 'in')) + (s.came - (s.n['i.hall']! + s.n['i.security']! + s.n['i.checkin']! + s.n['i.border']! + s.n['i.shops']! + s.n['i.walk']!) - walking(s, 'i.') - s.aboard) : 0;

export const cruise: Module<CruiseState> = {
  id: 'cruise', period: 1,
  create: (ctx) => ({ job: null, n: zero(), walks: [], out: 0, in: 0, aboard: 0, due: 0, left: 0, came: 0, credit: {}, auto: true, counters: 8, toOut: 8, lanes: 3, gates: 2, crews: 5, buses: 14, apart: true, walked: [1, 1], near: 0, bags: { ship: 0, hall: 0, back: 0, loaded: 0 }, angle: 0, gang: 0, open: false, lorries: [], seq: 0, order: ctx.time, waits: { out: 0, in: 0, max: 0 }, begun: 0, closing: false, sum: { out: 0, in: 0, ships: 0, buses: 0 } }),
  step(ctx, s) { ship(ctx, s); people(ctx, s); buses(ctx, s); if (ctx.time % 5 === 0) publish(ctx, s); },
  commands: {
    auto(_c, s, cmd, event) { s.auto = cmd.value === true; event(); },
    /** Opens or closes counters, lanes, gangways, luggage crews or buses an hour. */
    set(_c, s, cmd, event) { const k = cmd.target.toLowerCase() as 'counters', v = Math.round(Number(cmd.value)), lim: Record<string, [number, number]> = { counters: [0, C.counters], toout: [0, C.counters], lanes: [0, C.lanes], gates: [0, C.gates], crews: [0, 10], buses: [0, 40] }, m = lim[k]; if (!m) return refuse('refuse.noAsset', { asset: cmd.target }); if (!(v >= m[0] && v <= m[1])) return refuse('refuse.range', { min: m[0], max: m[1] }); if (s.auto) return refuse('refuse.auto'); if ((k as string) === 'toout') s.toOut = Math.min(v, s.counters); else (s as unknown as Record<string, number>)[k] = v; s.toOut = Math.min(s.toOut, s.counters); event(); },
    apart(_c, s, cmd, event) { s.apart = cmd.value === true; event(); },
  },
  view: (ctx, s) => view(ctx, s),
};
function ship(ctx: Ctx, s: CruiseState) {
  const c = shipAt(ctx, 'cruise'), now = ctx.time, r = ctx.rng('cruise');
  if (c && s.job?.call !== c.id) {
    s.job = freshJob(c, now); const f = c.done / c.work, out = r.int(C.pax[0], C.pax[1]), inn = r.int(C.pax[0], C.pax[1]), did = f * (out + inn); s.n = zero(); s.walks = []; s.out = out; s.in = inn; s.left = Math.round(Math.min(out, did)); s.n['o.ship'] = out - s.left; s.aboard = Math.round(Math.max(0, did - out)); s.due = inn - s.aboard; s.came = s.aboard; s.bags = { ship: Math.round(s.n['o.ship'] * 1.3), hall: 0, back: 0, loaded: Math.round(s.aboard * 1.3) }; s.gang = did > 0 && f > 0.015 ? 1 : 0; s.begun = now - Math.round(f * 9 * 3600); s.closing = false; for (const l of s.lorries) l.note = '';
  }
  const j = s.job, here = j ? alongsideNow(ctx, j.call) : undefined; if (j && !here) { s.sum.out += s.left; s.sum.in += s.aboard; s.sum.ships++; s.job = null; s.gang = 0; s.open = false; s.n = zero(); s.walks = []; return; } if (!j || !here) return;
  // The gangway stands on the quay and reaches a door that rises and falls with the tide.
  s.angle = ((ctx.num('env.tide') + 14.2 - here.T - QUAY + 1.4) / 45) * 100; const wind = ctx.num('env.gust') > P.limits.gangwayWind, steep = Math.abs(s.angle) > C.slope.stop, hold = here.wait === 'hold', clear = ctx.flag('safe.cruise') || ctx.flag('sec.hall') || ctx.flag('plan.people'), power = ctx.flag('pwr.SS-5.essential', true), bad = [1, 2].filter((n) => ctx.fault('gangway.out', `GW-${n}`)).length, out = s.aboard >= s.in && s.left >= s.out;
  s.gang = clamp(s.gang + (wind || (out && s.closing) ? -1 : 1) / 300, 0, 1); s.open = s.gang >= 1 && !steep && !hold && !wind && bad < 2 && power && !clear;
  j.done = Math.min(j.work, (j.work * (s.left + s.aboard)) / (s.out + s.in)); j.stop = hold ? 'hold' : wind ? 'wind' : steep || bad >= 2 || clear ? 'safety' : !power ? 'power' : s.auto || (s.counters && s.gates) ? null : 'people'; j.cause = wind ? ctx.causeOf('env.cause') : clear ? ctx.causeOf('safe.cruise') ?? ctx.causeOf('sec.hall') ?? ctx.causeOf('plan.people') : bad ? ctx.faultEvent('gangway.out', 'GW-1') : ctx.causeOf('pwr.SS-5.essential'); if (out && s.bags.back <= 0) { s.closing = true; if (s.gang <= 0) { j.stop = null; j.end = true; } }
}
const ready = (s: CruiseState, k: string, rate: number, have: number) => { s.credit[k] = Math.min(rate + 3, (s.credit[k] ?? 0) + rate); const n = Math.min(have, Math.floor(s.credit[k]!)); s.credit[k]! -= n; return n; };
function people(ctx: Ctx, s: CruiseState) {
  const now = ctx.time, j = s.job; if (!j) return; const n = s.n, send = (from: string, to: Walk['to'], k: number, t: number, ways = 0) => { if (k <= 0) return; n[from]! -= k; s.walks.push({ n: k, to, at: now + t, ways }); };
  for (const w of s.walks) if (now >= w.at) { if (w.to === 'aboard') s.aboard += w.n; else n[w.to]! += w.n; } s.walks = s.walks.filter((w) => now < w.at);
  const down = ctx.fault('passport.down', 'CRUISET') > 0, belt = ctx.fault('bag.belt', 'CRUISET') > 0, power = !ctx.flag('safe.cruise') && !ctx.flag('sec.hall') && !ctx.flag('plan.people') && ctx.flag('pwr.SS-5.essential', true) && (ctx.flag('pwr.SS-5.normal', true) || now % 2 === 0);
  if (s.auto && now % 60 === 0) { const o = n['o.passport']! + n['o.gangway']! + n['o.ship']! / 6, i = n['i.border']! + n['i.checkin']! + n['i.security']! / 2 + 60; s.counters = clamp(Math.ceil((n['o.passport']! + n['i.border']!) / 22) + 7, 4, C.counters); s.toOut = clamp(Math.round((s.counters * o) / (o + i)), 1, s.counters - 1); s.lanes = clamp(Math.ceil(n['i.security']! / 45) + 1, 1, C.lanes); s.gates = 2; s.crews = s.bags.ship > 0 || s.bags.back > 0 ? 7 : 2; s.buses = clamp(Math.round((n['o.kerb']! + n['o.luggage']! / 2) / 22 + (now > s.begun + 2.2 * 3600 ? 9 : 4)), 4, 26); }
  // Off the ship: the gangways are shared by both directions.
  const g = [1, 2].filter((k) => k <= s.gates && !ctx.fault('gangway.out', `GW-${k}`)).length, gate = s.open ? (g * C.gangway) / 3600 : 0; const phase = s.left + n['o.kerb']! + n['o.luggage']! + n['o.passport']! + walking(s, 'o.') > s.out * 0.985 || n['o.ship']! < 5; const share = n['o.ship']! > 0 && n['i.walk']! > 0 ? 0.5 : 1;
  if (now > s.begun + 1500 && power) send('o.ship', 'o.passport', ready(s, 'g1', gate * share, n['o.ship']!), 95, g); void phase;
  const cnt = (k: number) => (power && !down ? (k * C.passport) / 3600 : power ? (k * C.passport) / 4 / 3600 : 0);
  send('o.passport', 'o.luggage', ready(s, 'p1', cnt(s.toOut) * ctx.num('lift.flow', 1), n['o.passport']!), 45);
  const off = Math.min(s.bags.ship, power && !belt ? (s.crews * C.luggage) / 60 : 0); if (now > s.begun + 900) { s.bags.ship -= off; s.bags.hall += off; } const take = ready(s, 'l1', Math.min(n['o.luggage']! / 240, s.bags.hall / 1.3), n['o.luggage']!), got = Math.min(s.bags.hall, take * 1.3); s.bags.hall -= got; send('o.luggage', 'o.kerb', take, 60);
  if (n['o.luggage']! + n['o.passport']! + n['o.ship']! + walking(s, 'o.') === 0) s.bags.hall = s.bags.ship = 0;
  // Onto the ship: bag drop, security, check-in, passport, shops, gangway.
  const drop = ready(s, 'h1', 900 / 3600, n['i.hall']!); s.bags.back += drop * 1.3; send('i.hall', 'i.security', drop, 40); send('i.security', 'i.checkin', ready(s, 's1', power ? (s.lanes * C.security) / 3600 : 0, n['i.security']!), 35); send('i.checkin', 'i.border', ready(s, 'c1', power ? (12 * 60) / 3600 : 0, n['i.checkin']!), 30); send('i.border', 'i.shops', ready(s, 'b1', cnt(s.counters - s.toOut), n['i.border']!), 30);
  const call = n['o.ship']! === 0; send('i.shops', 'i.walk', ready(s, 'x1', call ? n['i.shops']! / (s.due > 0 ? 1500 : 400) + 0.02 : 0, n['i.shops']!), 60); if (call) send('i.walk', 'aboard', ready(s, 'g2', gate * share, n['i.walk']!), 95, g); const back = Math.min(s.bags.back, power && !belt ? (s.crews * C.luggage) / 60 : 0); s.bags.back -= back; s.bags.loaded += back; if (s.bags.back < 0.01) s.bags.back = 0;
  const wO = n['o.passport']! / Math.max(0.01, cnt(s.toOut)) / 60, wI = (n['i.security']! / Math.max(0.01, (s.lanes * C.security) / 3600) + n['i.border']! / Math.max(0.01, cnt(s.counters - s.toOut))) / 60; s.waits = { out: Math.min(999, wO), in: Math.min(999, wI), max: Math.max(s.waits.max, Math.min(999, Math.max(wO, wI))) };
}
/** Buses and taxis bring people to the terminal and take others to the city. */
function buses(ctx: Ctx, s: CruiseState) {
  const now = ctx.time, r = ctx.rng('cruise'), j = s.job, want = !!j && !j.end;
  if (now >= s.order) { s.order = now + (want ? clamp(3600 / Math.max(1, s.buses * 2.2), 45, 900) * r.range(0.8, 1.2) : 600); const bring = want && now > s.begun + 2.6 * 3600 && s.due > 0, fetch = want && (s.n['o.kerb']! > 0 || s.n['o.luggage']! + s.n['o.passport']! > 0); if ((bring || fetch) && s.buses > 0 && s.lorries.length < 18 && clearStart(s.lorries, 'bus')) { const taxi = r.chance(0.4), cap = taxi ? C.taxi : C.bus, l = makeLorry(`BUS-${++s.seq}`, taxi ? 'taxi' : 'bus', 'bus', cap, now); if (bring) { l.load = Math.min(s.due, taxi ? cap : r.int(30, cap)); s.due -= l.load; l.note = 'in'; } s.lorries.push(l); s.sum.buses++; } }
  for (const l of s.lorries) if (l.state === 'bay') {
    if (l.until <= 0 || l.until < l.since) l.until = now + (l.k === 'taxi' ? 50 : 420);
    if (l.note === 'in') { const k = Math.min(l.load, now % (l.k === 'taxi' ? 6 : 3) === 0 ? 1 : 0); l.load -= k; if (j) { s.came += k; s.n['i.hall']! += k; } if (l.load <= 0) { l.note = ''; } } else { const k = now % 3 === 0 && l.load < l.want ? Math.min(1, s.n['o.kerb']!) : 0; if (k) { l.note = 'out'; l.load += k; s.n['o.kerb']! -= k; } }
  }
  const crossing = s.lorries.filter((l) => l.x > 1386 && l.x < 1400 && l.v > 2).length; if (!s.apart && crossing && s.n['o.kerb']! > 20 && r.chance(0.004)) { s.near++; ctx.emit('cruise.near', 'CRUISET', { n: s.near }); }
  for (const l of drive(s.lorries, (q) => q.note !== 'in' && (q.load >= q.want || now >= q.until))) if (l.note === 'out') s.left += l.load;
}
function publish(ctx: Ctx, s: CruiseState) { const w = ctx.faultEvent('passport.down', 'CRUISET') ?? ctx.faultEvent('gangway.out', 'GW-1') ?? ctx.causeOf('env.cause'), pt = (id: string, v: number | boolean | string) => ctx.point(id, v, 'good', w); pt('CRU.WAIT', s.job ? Math.max(s.waits.out, s.waits.in) : 0); pt('CRU.QOUT', s.n['o.passport']!); pt('CRU.QIN', s.n['i.security']! + s.n['i.border']!); pt('CRU.OFF', s.job ? s.left : 0); pt('CRU.ON', s.job ? s.aboard : 0); pt('CRU.ANGLE', s.job ? s.angle : 0); pt('CRU.KERB', s.n['o.kerb']!); pt('CRU.BAGS', s.bags.ship + s.bags.hall); pt('CRU.OPEN', s.open ? 'gw.open' : s.job ? 'gw.closed' : 'gw.none'); pt('CRU.ERR', Math.abs(cruiseError(s))); ctx.set('load.CRUISE', s.job ? 700 + s.crews * 20 + s.lanes * 12 : 250); }
const r1 = (v: number) => Math.round(v * 10) / 10;
function view(ctx: Ctx, s: CruiseState) {
  const j = s.job; return { job: j ? { call: j.call, ship: j.ship, stop: j.stop, end: j.end, f: Math.round((j.done / j.work) * 1000) / 1000 } : null, n: { ...s.n }, walks: { out: walking(s, 'o.'), in: walking(s, 'i.'), gout: s.walks.reduce((a, w) => a + (w.to === 'o.passport' ? w.n : 0), 0), gin: s.walks.reduce((a, w) => a + (w.to === 'aboard' ? w.n : 0), 0) }, out: s.out, in: s.in, aboard: s.aboard, due: s.due, left: s.left, came: s.came, riding: { out: riding(s, 'out'), in: riding(s, 'in') }, auto: s.auto, counters: s.counters, toOut: s.toOut, lanes: s.lanes, gates: s.gates, crews: s.crews, buses: s.buses, apart: s.apart, near: s.near, bags: { ship: Math.round(s.bags.ship), hall: Math.round(s.bags.hall), back: Math.round(s.bags.back), loaded: Math.round(s.bags.loaded) }, angle: r1(s.angle), gang: Math.round(s.gang * 100) / 100, open: s.open, waits: { out: r1(s.waits.out), in: r1(s.waits.in), max: r1(s.waits.max) }, lorries: s.lorries.map(lorryView), error: cruiseError(s), sum: s.sum, gwBad: [1, 2].map((k) => ctx.fault('gangway.out', `GW-${k}`) > 0) };
}
export type CruiseView = ReturnType<typeof view>;
