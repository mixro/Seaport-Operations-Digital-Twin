import { angleDiff, clamp, cos, DEG, hypot, sin } from '../core/math';
import { refuse, type Ctx, type Module } from '../core/module';
import type { SimTime, Upcoming } from '../core/types';
import { BERTHS, CHANNEL as C, ANCHORAGE, TURN } from '@/seed/site';
import { CRAFT, SHIP_TYPES, SHIPS, TRADE, TUGS, PILOT_BOATS } from '@/seed/ships';
import { PARAMS as P } from '@/seed/params';
import { advance, chase, cpa, hullGap, route, type Body, type Leg } from '../marine/motion';
import { canPass, SILT_N, under, type Under } from '../marine/depth';
import { tideAt } from './environment';
import { atBerth, check, DAY, ends, HOUR, makeDay, moreCalls, planned, replan, TRANSIT } from '../marine/plan';
import { energy, FENDER, lineLoad, LINES, tugsFor, windForce } from '../marine/mooring';
import type { DredgeState } from './dredge';
import type { DriveState } from './drive';
import type { TerminalState } from '../terminal/types';
import { jobOf } from '../terminal/job';
import type { Boat, Call, CallsState, Reason, Status } from '../marine/types';

const SEA = -21000, DECIDE = -15400, EAST = Math.PI / 2, WEST = -Math.PI / 2, SOUTH = Math.PI, L = P.limits;
const HOMES: [number, number][] = [[1965, -26], [1965, -42], [2015, -26], [2015, -42]], PHOMES: [number, number][] = [[2080, -22], [2115, -22]];
const still = (x: number, y: number, psi: number): Body => ({ x, y, psi, u: 0, r: 0, s: 0, vx: 0, vy: 0 });
const T = (c: Call) => SHIP_TYPES[c.kind];
export const quayY = (c: Call) => (c.berth === 'JETTY' ? -243.6 : -1.9) - T(c).B / 2;
const laneY = (c: Call) => (c.berth === 'JETTY' ? -385 : -170);
export const side = (c: Call) => (c.berth === 'BULK' || c.berth === 'JETTY' ? WEST : EAST);
const MOVING: Status[] = ['inbound', 'channel', 'turning', 'berthing', 'unberthing', 'outbound', 'emergency'];
export const underway = (c: Call) => !!c.body && MOVING.includes(c.status);

// Routes ---------------------------------------------------------------------------------------------------------------
const seaLeg = (): Leg => ({ way: [[0, SEA], [0, -12400, 1500], [400, -10600, 1500], [400, C.innerTo]], v: 6.2, end: 1.3, tag: 'channel' });
function anchorLeg(y: number, a: number): Leg { const p = ANCHORAGE[a]!, w = a < 3, side2 = w ? -1600 : 2400; return { way: [[0, y], [0, y + 500, 400], [side2, y + 2100, 500], [side2, p.y, 350], [p.x, p.y]], v: 4.1, end: 0, tag: 'anchor' }; }
function fromAnchor(a: number): Leg { const p = ANCHORAGE[a]!; return { way: [[p.x, p.y], [a % 3 === 2 ? 100 : a < 3 ? -150 : 950, a % 3 === 2 ? -12050 : -11350, 500], [400, -10550, 500], [400, C.innerTo]], v: 4.1, end: 1.3, tag: 'channel' }; }
const berthLegs = (c: Call): Leg[] => [
  { way: [[400, C.innerTo], [400, -640]], v: 1.3, end: 0.35, tag: 'turning' },
  { way: [[400, -640], [c.x, laneY(c)]], v: 1, end: 0.12, turn: side(c), tag: 'turning' },
  { way: [[c.x, laneY(c)], [c.x, quayY(c) - 14]], v: 0.32, end: 0.13, turn: side(c), tag: 'berthing' },
  { way: [[c.x, quayY(c) - 14], [c.x, quayY(c)]], v: 0.12, end: 0.05, turn: side(c), tag: 'berthing' },
];
const sailLegs = (c: Call): Leg[] => [
  { way: [[c.x, quayY(c)], [c.x, laneY(c)]], v: 0.35, end: 0.3, turn: side(c), tag: 'unberthing' },
  { way: [[c.x, laneY(c)], [TURN.x, -640]], v: 1.1, end: 0.2, turn: SOUTH, below: -(T(c).L / 2 + (c.berth === 'JETTY' ? 330 : 95)), tag: 'unberthing' },
  { way: [[400, -640], [400, -10250, 1400], [800, -11700, 1400], [800, SEA]], v: 6.4, end: 6, tag: 'outbound' },
];

const status = (ctx: Ctx, c: Call, s: Status, cause?: number) => { if (c.status === s) return; c.status = s; c.event = ctx.emit('ship.' + s, c.ship, { call: c.id, berth: c.berth }, cause ?? (c.event || undefined)); if (s !== 'waitSail' && s !== 'anchor' && s !== 'inbound') c.wait = null; };
function waiting(ctx: Ctx, c: Call, r: Reason, dt: number, cause?: number) { if (c.wait !== r) { c.wait = r; c.event = ctx.emit('ship.wait', c.ship, { reason: r, call: c.id }, cause ?? (c.event || undefined)); } c.waited[r] = (c.waited[r] ?? 0) + dt; }
const inHarbour = (c: Call) => ['channel', 'turning', 'berthing', 'unberthing', 'waitPilot'].includes(c.status) || (c.status === 'emergency' && !!c.body && c.body.y > -12500);

/** Storm plan, tsunami, people in the water or an unknown boat close the port for every ship. */
const sealed = (ctx: Ctx): Reason | null => (ctx.flag('plan.ships') ? 'storm' : ctx.flag('safe.basin') || ctx.flag('sec.craft') ? 'safety' : null);
/** May this inbound ship use the channel now? Returns the reason that stops it, or null. */
function entry(ctx: Ctx, s: CallsState, c: Call, lead: number): Reason | null {
  if (c.hold) return 'hold'; if (ctx.flag('svc.barge')) return 'barge'; if (s.closed || !ctx.flag('pwr.ups', true)) return 'closed'; const no = sealed(ctx); if (no) return no;
  const fx = ctx.peek<DredgeState>('dredge')?.quay[c.berth]?.fx; if (fx !== undefined && Math.abs(c.x - fx) < T(c).L / 2 + 15) return 'berth'; // no ship on a broken fender
  const taken = s.calls.some((o) => o !== c && atBerth(o) && o.berth === c.berth && Math.abs(o.x - c.x) < (T(o).L + T(c).L) / 2 + 20); if (taken || c.start > ctx.time + lead + TRANSIT + 2700) return 'berth';
  if (ctx.num('env.vis') < L.fogStop) return 'fog'; if (ctx.num('env.hs') > L.pilotWave) return 'wave'; if (ctx.num('env.wind') > L.craneWarn) return 'wind';
  if (!canPass(c.T, ctx.time + lead, true, ctx.num('env.hs'), s.silt)) return 'tide';
  if (s.calls.some((o) => o !== c && (o.granted && o.status !== 'outbound' || inHarbour(o) || (o.status === 'outbound' && o.body && o.body.y > -12200)))) return 'channel';
  if (tugsFor(T(c).L, ctx.num('env.wind')) + c.extra > s.boats.filter((b) => b.type === 'tug' && !b.out).length) return 'tug';
  if (!s.pilots.some((p) => !p.call && p.free <= ctx.time) || !s.boats.some((b) => b.type === 'pilot' && !b.out)) return 'pilot'; return null;
}
function exit(ctx: Ctx, s: CallsState, c: Call): Reason | null {
  if (c.hold) return 'hold'; if (ctx.flag('svc.barge')) return 'barge'; if (s.closed || !ctx.flag('pwr.ups', true)) return 'closed'; const no = sealed(ctx); if (no) return no; if (ctx.num('env.vis') < L.fogStop) return 'fog'; if (ctx.num('env.wind') > L.craneWarn) return 'wind'; if (ctx.num('env.hs') > L.pilotWave) return 'wave';
  if (!canPass(c.T, ctx.time + 1800, false, ctx.num('env.hs'), s.silt, 4)) return 'tide';
  if (s.calls.some((o) => o !== c && (o.granted || inHarbour(o) || (o.status === 'outbound' && o.body && o.body.y > -4200)))) return 'channel';
  if (tugsFor(T(c).L, ctx.num('env.wind')) + c.extra > s.boats.filter((b) => b.type === 'tug' && !b.out && b.job.kind === 'home').length) return 'tug';
  if (!s.pilots.some((p) => !p.call && p.free <= ctx.time)) return 'pilot'; return null;
}
function takePilot(ctx: Ctx, s: CallsState, c: Call) { const p = s.pilots.find((q) => !q.call && q.free <= ctx.time); if (p) p.call = c.id; }
function freePilot(ctx: Ctx, s: CallsState, c: Call) { c.pilot = false; const p = s.pilots.find((q) => q.call === c.id); if (p) { p.call = null; p.free = ctx.time + 2400; } }
function callTugs(ctx: Ctx, s: CallsState, c: Call) { const n = Math.min(4, tugsFor(T(c).L, ctx.num('env.wind')) + c.extra); for (const b of s.boats) { if (c.tugs.length >= n) break; if (b.type === 'tug' && !b.out && b.job.kind === 'home') { b.job = { kind: 'ship', call: c.id, slot: c.tugs.length }; c.tugs.push(b.id); } } if (c.tugs.length) ctx.emit('tugs.ordered', c.ship, { n: c.tugs.length }, c.event); }
function freeTugs(s: CallsState, c: Call) { for (const b of s.boats) if (b.job.kind === 'ship' && b.job.call === c.id) { b.job = { kind: 'home' }; b.push = 0; } c.tugs = []; }
function sendBoat(s: CallsState, c: Call, kind: 'board' | 'fetch') { if (s.boats.some((b) => (b.job.kind === 'board' || b.job.kind === 'fetch') && b.job.call === c.id)) return; const b = s.boats.find((q) => q.type === 'pilot' && !q.out && q.job.kind === 'home'); if (b) b.job = { kind, call: c.id, since: 0 }; }

function grant(ctx: Ctx, s: CallsState, c: Call) { c.granted = true; c.wait = null; if (c.legs[c.leg]?.tag === 'channel') c.legs = [...c.legs, ...berthLegs(c)]; takePilot(ctx, s, c); sendBoat(s, c, 'board'); c.event = ctx.emit('vts.clear', c.ship, { call: c.id }, c.event || undefined); }

/** Moves the schedule of a ship to its arrival, less a delay in hours. */
function redate(c: Call, late: number) { const due = Math.round((c.eta - late * HOUR) / 900) * 900; c.due = due; c.times.pbp.e = c.times.pbp.r = due; c.times.berth.e = due + TRANSIT; c.times.depart.r = due + TRANSIT + c.dur; }
/** Puts ships in the port at the start of a run, so that it looks busy at once. */
function settle(ctx: Ctx, s: CallsState) {
  const now = ctx.time, r = ctx.rng('calls.start'); let anchored = 0, sea = false;
  const list = [...s.calls].sort((a, b) => a.start - b.start);
  for (const c of list) {
    if (c.start < now - 3 * HOUR && c.start + c.dur > now + 2 * HOUR && !s.calls.some((o) => o.body && atBerth(o) && o.berth === c.berth && Math.abs(o.x - c.x) < (T(o).L + T(c).L) / 2 + 20)) {
      c.body = still(c.x, quayY(c), side(c)); c.status = 'working'; c.done = c.work * clamp((now - c.start - HOUR) / (c.dur - 2 * HOUR), 0.02, 0.95); c.T = c.tin + (c.tout - c.tin) * (c.done / c.work); c.moor = { lines: lineCount(c), load: 0.15, surge: 0, tended: tideAt(now) - c.T, parted: 0, vb: r.range(0.03, 0.07) }; c.times.pbp.a = c.start - TRANSIT; c.times.berth.a = c.start; c.times.start.a = c.start + HOUR; c.eta = c.start - TRANSIT; c.ready = now; redate(c, r.range(-0.5, 1.4));
    } else if (c.start + c.dur < now + 2 * HOUR || c.eta < now - 3 * HOUR) { c.status = 'departed'; c.times.depart.a = c.start + c.dur; }
  }
  s.calls = s.calls.filter((c) => c.status !== 'departed');
  const free = (c: Call) => !s.calls.some((o) => atBerth(o) && o.berth === c.berth && Math.abs(o.x - c.x) < (T(o).L + T(c).L) / 2 + 20);
  for (const c of s.calls.filter((q) => q.status === 'announced').sort((a, b) => a.eta - b.eta)) {
    if (!sea && free(c) && c.eta > now - 5 * HOUR && c.eta < now + 26 * HOUR && canPass(c.T, now - 1500, true, 0.9, s.silt)) { // one ship is already in the channel
      sea = true; const leg = seaLeg(), len = route(leg.way).length, left = 4100; c.eta = now - 1700; c.start = now + 3300; c.legs = [leg, ...berthLegs(c)]; c.body = still(400, C.innerTo - left, 0); c.body.s = len - left; c.body.u = 4; c.body.vy = 4; c.granted = c.pilot = true; c.status = 'channel'; c.times.pbp.a = now - 1700; takePilot(ctx, s, c); redate(c, r.range(-0.4, 0.6));
    } else if (anchored < 2 && c.eta < now + 30 * HOUR) { const a = anchored++ * 3; c.anchor = a; c.eta = now - 2 * HOUR; const p = ANCHORAGE[a]!; c.body = still(p.x, p.y, 3.6); c.times.pbp.a = c.eta; c.status = 'anchor'; redate(c, r.range(-1, 0.5)); }
    if (sea && anchored >= 2) break;
  }
  // A grain ship half empty and a tanker that has just come, so that every terminal shows its work on the first day.
  for (const [kind, f] of [['bulk', 0.45], ['tanker', 0]] as const) { const c = s.calls.filter((q) => q.kind === kind && q.status === 'announced' && free(q) && !s.calls.some((o) => o.body && o.ship === q.ship)).sort((a, b) => a.eta - b.eta)[0] ?? s.calls.find((q) => q.kind === kind && q.status === 'anchor' && free(q)); if (!c) continue; c.anchor = -1; const age = f * (c.dur - 2.6 * HOUR) + HOUR; moorNow(ctx, c, Math.round((now - age) / 60) * 60, f, r.range(0.03, 0.06)); }
}
/** Lays a ship at its berth with a part of its work done. */
function moorNow(ctx: Ctx, c: Call, start: SimTime, f: number, vb: number) { const now = ctx.time; c.start = start; c.eta = start - TRANSIT; c.body = still(c.x, quayY(c), side(c)); c.status = 'working'; c.done = c.work * f; c.T = c.tin + (c.tout - c.tin) * f; c.moor = { lines: lineCount(c), load: 0.15, surge: 0, tended: tideAt(now) - c.T, parted: 0, vb }; c.times.pbp.a = c.eta; c.times.berth.a = start; c.times.start.a = start + HOUR; c.ready = now; redate(c, 0); }
const lineCount = (c: Call) => (T(c).L > 340 ? 16 : T(c).L > 250 ? 14 : T(c).L > 170 ? 12 : 10);

/** For the traffic desk: the reason that stops a ship now, or null. */
export const mayEnter = (ctx: Ctx, s: CallsState, c: Call) => entry(ctx, s, c, c.status === 'inbound' ? Math.max(0, (C.outerFrom - c.body!.y) / 5.6) : 2100);
export const mayLeave = (ctx: Ctx, s: CallsState, c: Call) => exit(ctx, s, c);

export const calls: Module<CallsState> = {
  id: 'calls', period: 1,
  create(ctx) {
    const today = Math.floor((ctx.time + P.localOffset) / DAY) * DAY - P.localOffset, slt = ctx.rng('silt');
    const s: CallsState = { calls: [], boats: [], pilots: [1, 2, 3, 4].map((n) => ({ id: `Pilot ${n}`, call: null, free: 0 })), next: 101, until: today - 4 * DAY, closed: false, region: 'A', silt: Array.from({ length: SILT_N }, (_, i) => 0.12 + 0.12 * sin(i * 0.9) + slt.range(0, 0.1)), mud: [], surveyed: [], surveyAt: ctx.time - 9 * DAY, log: { moves: 0, departed: 0, late: 0, waited: {}, minUkc: 99, minGap: 99999 }, seq: 0, stuck: null };
    s.surveyed = s.silt.map((v) => v - 0.03); s.mud = [...s.silt];
    TUGS.forEach((id, i) => { const [x, y] = HOMES[i]!; s.boats.push({ id, type: 'tug', home: [x, y], body: still(x, y, EAST), job: { kind: 'home' }, push: 0, out: false }); }); PILOT_BOATS.forEach((id, i) => { const [x, y] = PHOMES[i]!; s.boats.push({ id, type: 'pilot', home: [x, y], body: still(x, y, SOUTH), job: { kind: 'home' }, push: 0, out: false }); });
    extend(ctx, s, today + 14 * DAY); replanPast(s, ctx.time); settle(ctx, s); replan(s.calls, ctx.time, s.silt, 0.9); publish(ctx, s); return s;
  },
  step(ctx, s) {
    const now = ctx.time;
    if (now % 60 === 0) minute(ctx, s);
    for (const c of s.calls) if (underway(c) || c.status === 'anchor' || c.status === 'waitPilot') move(ctx, s, c); else if (c.moor && now % 5 === 0) alongside(ctx, s, c, 5);
    for (const b of s.boats) if (b.job.kind !== 'home' || b.body.u > 0.02 || hypot(b.body.x - b.home[0], b.body.y - b.home[1]) > 1) steer(ctx, s, b);
    if (now % 10 === 0) giveWay(s);
    if (now % 5 === 0) publish(ctx, s);
  },
  commands: {
    move(ctx, s, cmd, event) {
      const c = find(s, cmd.target); if (!c) return refuse('refuse.noShip'); if (!planned(c)) return refuse('refuse.inPort'); const v = cmd.value as { x?: number; start?: number }, x = v.x ?? c.x, start = Math.round((v.start ?? c.start) / 60) * 60;
      const bad = check(c, x, start, s.calls.filter((o) => !planned(o) || o.pin || o.start < start), now(ctx), s.silt, Math.min(1.4, ctx.num('env.hs'))); if (bad) return refuse('refuse.plan.' + bad.why, { ship: bad.other ? SHIPS.get(bad.other)!.name : '' }, bad.other ? [bad.other] : undefined);
      c.x = x; c.start = start; c.pin = true; c.event = ctx.emit('plan.moved', c.ship, { berth: c.berth }, event()); replan(s.calls, ctx.time, s.silt, ctx.num('env.hs'));
    },
    unpin(ctx, s, cmd, event) { const c = find(s, cmd.target); if (!c) return refuse('refuse.noShip'); c.pin = false; c.event = event(); replan(s.calls, ctx.time, s.silt, ctx.num('env.hs')); },
    hold(_ctx, s, cmd, event) { const c = find(s, cmd.target); if (!c) return refuse('refuse.noShip'); c.hold = cmd.value !== false; c.event = event(); },
    jit(ctx, s, cmd, event) { const c = find(s, cmd.target); if (!c) return refuse('refuse.noShip'); if (c.status !== 'announced') return refuse('refuse.tooLate'); c.jit = cmd.value !== false; c.event = event(); if (!c.jit) c.saved = 0; replan(s.calls, ctx.time, s.silt, ctx.num('env.hs')); },
    tug(ctx, s, cmd, event) { const c = find(s, cmd.target); if (!c) return refuse('refuse.noShip'); const e = clamp(Number(cmd.value) || 0, 0, 2); if (e > c.extra && c.tugs.length) { const b = s.boats.find((q) => q.type === 'tug' && !q.out && q.job.kind === 'home'); if (!b) return refuse('refuse.noTug'); b.job = { kind: 'ship', call: c.id, slot: c.tugs.length }; c.tugs.push(b.id); } c.extra = e; c.event = event(); void ctx; },
    tend(ctx, s, cmd, event) { const c = find(s, cmd.target); if (!c?.moor) return refuse('refuse.notMoored'); c.moor.tended = level(ctx, c); c.moor.lines = Math.min(lineCount(c), c.moor.lines + c.moor.parted); c.moor.parted = 0; c.event = event(); },
    work(_ctx, s, cmd, event) { // false stops the work, true starts it, a number sets the number of quay cranes
      const c = find(s, cmd.target); if (!c?.moor) return refuse('refuse.notMoored'); const n = typeof cmd.value === 'number' ? Math.round(cmd.value) : cmd.value === false ? 0 : TRADE[c.kind].cranes; if (typeof cmd.value === 'number') { const left = 6 - s.calls.reduce((a, o) => a + (o !== c && o.berth === 'CT' && o.status === 'working' ? o.cranes : 0), 0); if (n < 1 || n > left) return refuse('refuse.noCrane', { n: left }); } c.cranes = n; c.hold = false; c.wait = cmd.value === false ? 'hold' : null; c.event = event(); },
    channel(_ctx, s, cmd, event) { s.closed = cmd.value === 'closed' || cmd.value === false; s.shut = event(); },
    region(_ctx, s, cmd, event) { s.region = cmd.value === 'B' ? 'B' : 'A'; event(); },
    survey(ctx, s, _cmd, event) { s.surveyed = [...s.silt]; s.surveyAt = ctx.time; event(); },
  },
  upcoming(ctx, s): Upcoming[] {
    const out: Upcoming[] = [], nm = (c: Call) => SHIPS.get(c.ship)!.name; const nxt = (l: Call[], k: (c: Call) => number) => l.filter((c) => k(c) > ctx.time).sort((a, b) => k(a) - k(b))[0];
    const a = nxt(s.calls.filter((c) => c.status === 'announced'), (c) => c.eta); if (a) out.push({ at: Math.round(a.eta), kind: 'arrival', asset: a.ship, label: nm(a) });
    const b = nxt(s.calls.filter((c) => ['channel', 'turning', 'berthing', 'inbound', 'anchor', 'announced'].includes(c.status)), (c) => c.start); if (b) out.push({ at: Math.round(b.start), kind: 'firstLine', asset: b.ship, label: nm(b) });
    const d = nxt(s.calls.filter((c) => ['alongside', 'working'].includes(c.status)), (c) => ends(c, ctx.time)); if (d) out.push({ at: Math.round(ends(d, ctx.time)), kind: 'departure', asset: d.ship, label: nm(d) }); return out;
  },
  view: (ctx, s) => view(ctx, s),
};
const now = (c: Ctx) => c.time;
const find = (s: CallsState, id: string) => s.calls.find((c) => (c.ship === id || c.id === id) && c.status !== 'departed') ?? s.calls.find((c) => c.id === id);
const level = (ctx: Ctx, c: Call) => ctx.num('env.tide') - c.T;
function extend(ctx: Ctx, s: CallsState, to: SimTime) { const r = ctx.rng('calls'), k = ctx.scenario?.setup.traffic ?? 1, x = k === 1 ? null : ctx.rng('traffic'); while (s.until < to) { const busy = new Set(s.calls.filter((c) => c.status !== 'departed' && Math.abs(c.due - s.until) < 6 * DAY).map((c) => c.ship)); let day = makeDay(r, s.until, () => s.next++, busy); if (x && k < 1) day = day.filter((c) => c.kind === 'tanker' || c.kind === 'bulk' || x.chance(k)); s.calls.push(...day); if (x && k > 1) s.calls.push(...moreCalls(x, s.until, () => s.next++, busy, k - 1)); s.until += DAY; } }
/** Plans the days before the start as if the port had worked, so that the first picture is a normal day. */
function replanPast(s: CallsState, t: SimTime) { const t0 = t - 4 * DAY; for (const c of s.calls) if (c.eta < t0) c.eta = t0; replan(s.calls, t0 - TRANSIT, s.silt, 0.9); }

/** Decisions that need no more than one look a minute. */
function minute(ctx: Ctx, s: CallsState) {
  const now = ctx.time, hs = ctx.num('env.hs'), env = ctx.causeOf('env.cause');
  s.boats.forEach((b) => { b.out = (b.type === 'tug' ? ctx.fault('tug.out', b.id) : ctx.fault('boat.out', b.id)) > 0 && b.job.kind === 'home'; });
  const grow = (0.25 / 30 / DAY) * 60 * (1 + hs * hs * 0.8), storm = ctx.fault('silt.shoal', 'CHANNEL'); const cut = ctx.peek<DredgeState>('dredge')?.cut; s.mud.forEach((v, i) => { const goal = storm && (i === 6 || i === 7) ? 0.6 + 1.4 * storm : 0; s.mud[i] = v < goal ? Math.min(goal, v + 0.02) : v + grow; s.silt[i] = s.mud[i]! - (cut?.[i] ?? 0); });
  const today = Math.floor((now + P.localOffset) / DAY) * DAY - P.localOffset; if (s.until < today + 14 * DAY) extend(ctx, s, today + 14 * DAY); s.calls = s.calls.filter((c) => c.status !== 'departed' || now - (c.times.depart.a ?? now) < 12 * HOUR);
  if (now % 600 === 0 || s.seq) { replan(s.calls, now, s.silt, hs); s.seq = 0; }
  for (const c of s.calls) if (c.status === 'announced' && c.jit) { const gap = c.start - TRANSIT - c.eta; if (gap > 1800) { const old = c.eta; c.eta = Math.min(c.start - TRANSIT, c.eta + 1200); const t = T(c), left = Math.max(1, (old - now) / DAY), v = left / (left + (c.eta - old) / DAY); c.saved += Math.max(0, t.fuelDay * left * (1 - v * v)); } }
  // Ships come over the horizon.
  for (const c of s.calls) if (c.status === 'announced' && c.eta - now < 1700 && !s.calls.some((o) => o !== c && o.body && underway(o) && o.body.y < -17600 && Math.abs(o.body.x) < 300)) { c.legs = [seaLeg()]; c.leg = 0; c.body = still(0, SEA, 0); c.body.u = 6; c.body.vy = 6; status(ctx, c, 'inbound'); }
  // The harbour master gives the channel to one ship at a time: first those that leave, then the longest planned.
  for (const c of s.calls) if (c.status === 'complete' && now >= c.ready) { status(ctx, c, 'waitSail'); }
  let given = s.calls.some((c) => c.granted) || (!ctx.flag('it.vts', true) && now % 1800 >= 60), wants = false; // without the traffic system ships are cleared by voice, one each half hour
   const dig = (why: Reason | null): Reason | null => { if (why || !ctx.flag('dredge.channel')) return why; wants = true; return 'dredge'; }; // the dredger moves aside when a ship wants to pass
  const hand = ctx.peek<DriveState>('drive'), desk = hand?.phase === 'live' && hand.station === 'vts' ? hand.ok : null; // a person gives the channel
  for (const c of s.calls.filter((q) => q.status === 'waitSail' && !q.granted).sort((a, b) => a.start + a.dur - b.start - b.dur)) {
    const why = desk && !desk.includes(c.id) ? 'hold' : given ? 'channel' : dig(exit(ctx, s, c)); if (why) { waiting(ctx, c, why, 60, reasonOf(s, why, env)); continue; }
    given = true; c.granted = true; c.wait = null; takePilot(ctx, s, c); c.pilot = true; callTugs(ctx, s, c); c.event = ctx.emit('vts.clear', c.ship, { call: c.id }, c.event || undefined);
  }
  for (const c of s.calls.filter((q) => (q.status === 'anchor' || q.status === 'inbound') && !q.granted && !q.dead).sort((a, b) => a.start - b.start)) {
    const inb = c.status === 'inbound'; if (inb && (c.legs[c.leg]?.tag === 'anchor' || c.body!.y > DECIDE)) continue;
    const lead = inb ? Math.max(0, (C.outerFrom - c.body!.y) / 5.6) : 2100, why = desk && !desk.includes(c.id) ? 'hold' : given ? 'channel' : dig(entry(ctx, s, c, lead));
    if (!why) { given = true; grant(ctx, s, c); if (!inb) { c.ready = now + 600; status(ctx, c, 'waitPilot'); } continue; }
    if (inb) { if (c.body!.y > DECIDE - 700) toAnchor(ctx, s, c, why, env); } else waiting(ctx, c, why, 60, reasonOf(s, why, env));
  }
  ctx.set('mar.wants', wants); ctx.set('mar.snap', s.calls.find((c) => c.moor?.snap && c.moor.parted)?.id ?? '', s.broken); const fx = ctx.num('safe.fireX'); for (const b of s.boats) if (b.job.kind === 'fire' && !fx) b.job = { kind: 'home' };
  if (fx && !s.boats.some((b) => b.job.kind === 'fire')) { const b = [...s.boats].reverse().find((q) => q.type === 'tug' && !q.out && q.job.kind === 'home'); if (b) { b.job = { kind: 'fire', x: fx, y: ctx.num('safe.fireY') }; ctx.emit('tug.fire', b.id, {}, ctx.causeOf('safe.fireX')); } }
}
const reasonOf = (s: CallsState, why: Reason, env?: number) => (['fog', 'wind', 'wave'].includes(why) ? env : why === 'closed' ? s.shut : undefined);
function toAnchor(ctx: Ctx, s: CallsState, c: Call, why: Reason, env?: number) { const used = new Set(s.calls.filter((o) => o.anchor >= 0 && o.body).map((o) => o.anchor)), a = [0, 1, 2, 3, 4, 5].find((q) => !used.has(q)); if (a === undefined) return; const b = c.body!; c.anchor = a; c.legs = [anchorLeg(b.y, a)]; c.leg = 0; b.s = 0; b.x = 0; waiting(ctx, c, why, 0, reasonOf(s, why, env)); ctx.emit('vts.anchor', c.ship, { a: ANCHORAGE[a]!.id, reason: why }, c.event); }

function giveWay(s: CallsState) {
  const list = s.calls.filter((c) => c.body && c.body.y < -10700 && underway(c)); const rank = (c: Call) => (c.status === 'outbound' ? 0 : c.granted ? 1 : c.legs[c.leg]?.tag === 'anchor' ? 3 : 2);
  for (const c of list) { let slow = false; for (const o of list) if (o !== c && (rank(o) < rank(c) || (rank(o) === rank(c) && o.body!.y > c.body!.y))) { const q = cpa(c.body!, o.body!); const d = hypot(c.body!.x - o.body!.x, c.body!.y - o.body!.y); if ((q.t < 700 && q.d < 520) || d < 700) slow = true; } c.slow = slow; }
}
function move(ctx: Ctx, s: CallsState, c: Call) {
  const b = c.body!, t = T(c), wind = ctx.num('env.wind'), from = ctx.num('env.wdir') * DEG, now = ctx.time;
  if (c.status === 'anchor') { const e = from + 0.1 * sin(now / 700 + c.x) - b.psi, d = angleDiff(e, 0); b.r += clamp(d * 0.0002 - b.r, -0.00002, 0.00002); b.psi += b.r; b.u = b.vx = b.vy = 0; c.hours.anchor += 1 / 3600; c.fuel += (t.fuelDay * 0.06) / DAY; return; }
  if (c.status === 'waitPilot') { if (now >= c.ready) { c.legs = [{ way: [[b.x, b.y], [b.x, b.y + 0.2]], v: 0.05, end: 0, turn: route(fromAnchor(c.anchor).way).segs[0]!.h, tag: 'inbound' }, fromAnchor(c.anchor), ...berthLegs(c)]; c.leg = 0; b.s = 0; c.legs[1]!.way[0] = [b.x, b.y + 0.2]; status(ctx, c, 'inbound', c.event); } return; }
  const hand = ctx.peek<DriveState>('drive'); if (hand?.phase === 'live' && hand.call === c.id && hand.ship) return helm(ctx, s, c, hand); if (c.hand) { c.hand = false; c.legs = [...c.legs.slice(0, -3), { way: [[b.x, b.y], [c.x, laneY(c)]], v: 0.6, end: 0.12, turn: side(c), tag: 'turning' }, ...berthLegs(c).slice(2)]; if (Math.abs(b.x - c.x) < 25 && b.y > laneY(c)) c.legs.splice(-3, 2, { way: [[b.x, b.y], [c.x, quayY(c) - 14]], v: 0.25, end: 0.13, turn: side(c), tag: 'berthing' }); c.leg = c.legs.length - (Math.abs(b.x - c.x) < 25 && b.y > laneY(c) ? 2 : 3); b.s = 0; b.u = Math.min(b.u, 0.3); }
  const leg = c.legs[c.leg]; if (!leg) return; let cap = 99;
  // Loss of the engine: the ship drifts to a stop. Tugs then tow it.
  const lost = ctx.fault('ship.engine', 'CHANNEL') > 0; if (lost && !s.stuck && leg.tag !== 'anchor' && b.y > -9500 && b.y < -1900 && (c.status === 'channel' || c.status === 'outbound')) { s.stuck = c.id; c.dead = true; const f = ctx.faultEvent('ship.engine', 'CHANNEL'); if (!c.tugs.length) callTugs(ctx, s, c); status(ctx, c, 'emergency', f); }
  const shoal = ctx.fault('ship.ground', 'CHANNEL') > 0; if (shoal && !s.stuck && !c.dead && leg.tag === 'channel' && c.status === 'channel' && b.y > -8600 && b.y < -2600 && ctx.faultEvent('ship.ground', 'CHANNEL') !== s.grounded) { s.grounded = ctx.faultEvent('ship.ground', 'CHANNEL')!; s.stuck = c.id; c.dead = true; c.ground = { at: now, tide: ctx.num('env.tide') }; if (!c.tugs.length) callTugs(ctx, s, c); status(ctx, c, 'emergency', ctx.emit('ship.aground', c.ship, { call: c.id }, s.grounded)); }
  if (c.ground) { // it lies still until the water has risen, or until ballast is pumped out
    const t0 = c.ground; b.u = Math.max(0, b.u - 0.05); if (b.u > 0.05) { b.y += b.u; b.s += b.u; b.vy = b.u; return; } b.u = b.vx = b.vy = 0; const help = s.boats.filter((x) => x.job.kind === 'ship' && x.job.call === c.id && hypot(x.body.x - b.x, x.body.y - b.y) < t.L * 0.9).length;
    if (now - t0.at > 3000 && help >= Math.min(2, c.tugs.length) && c.tugs.length && (ctx.num('env.tide') > t0.tide + 0.3 || now - t0.at > 5 * HOUR)) { delete c.ground; c.dead = false; s.stuck = null; ctx.emit('ship.afloat', c.ship, { call: c.id }, c.event); status(ctx, c, 'channel', c.event); } return;
  }
  if (c.dead) { const fast = c.tugs.length && s.boats.some((x) => x.job.kind === 'ship' && x.job.call === c.id && hypot(x.body.x - b.x, x.body.y - b.y) < t.L * 0.9); cap = fast ? 1.8 : 0; if (!lost) { c.dead = false; s.stuck = null; status(ctx, c, leg.tag === 'outbound' ? 'outbound' : 'channel'); } }
  if (leg.tag === 'channel') {
    if (b.y > -10600 && c.status === 'inbound') { if (!c.pilot && !c.dead) cap = 0; else { status(ctx, c, 'channel'); } }
    if (!c.pilot && c.granted) cap = Math.min(cap, b.y > -11900 ? (b.y > -10900 ? 0.6 : 3) : b.y > -12800 ? 4 : 6.2);
    if (b.y > -10600) cap = Math.min(cap, b.y > -2700 ? 3 : 4.2); if (b.y > -5200 && !c.tugs.length) callTugs(ctx, s, c); if (ctx.num('env.vis') < L.fogSlow) cap = Math.min(cap, 3.1);
  } else if (leg.tag === 'outbound') { cap = Math.min(cap, b.y > -2600 ? 3 : b.y > -10300 ? 4.2 : 6.4); if (b.y < -2300 && c.tugs.length && !c.dead) freeTugs(s, c); if (b.y < -6500 && c.pilot) sendBoat(s, c, 'fetch'); if (b.y < -10600 && c.pilot) cap = Math.min(cap, 3); if (b.y < -13500 && c.pilot) { freePilot(ctx, s, c); } if (c.granted && b.y < -1300) c.granted = false; }
  if (hand?.fast === c.id && leg.tag === 'channel') cap *= 1.32; // this master goes too fast until somebody says so
  if (c.slow) cap = Math.min(cap, 0.4);
  if (c.status === 'unberthing' && c.leg === 0 && b.s < 1 && !tugsReady(s, c)) cap = 0;
  if (leg.tag === 'turning' && c.leg === c.legs.length - 4 && !tugsReady(s, c)) cap = Math.min(cap, 0.3);
  const cur = b.y < -1700 ? ctx.num('env.current') : 0, slip = 0.0035 * wind * Math.min(2.2, t.windage / (t.L * c.T)) ; const drift = { x: cur + slip * sin(from + Math.PI) * wind * 0.1, y: slip * cos(from + Math.PI) * wind * 0.1 };
  const landed = leg.tag === 'berthing' && c.leg === c.legs.length - 1; if (landed) { const f = windForce(t, wind, from, b.psi), hold = Math.max(1, c.tugs.length) * CRAFT.tug.pull * 9.8 + t.thruster, push = Math.max(0, cos(from) < 0 ? Math.abs(f.side) : 0) / hold; leg.end = clamp(0.04 + 0.11 * push + (ctx.fault('berth.fast', c.berth) ? 0.21 : 0), 0.04, 0.3); leg.v = Math.max(0.1, leg.end); }
  const done = advance(b, leg, t.accel, t.brake, t.L, drift, cap); c.fuel += (t.fuelDay * (0.08 + 0.92 * (b.u / t.seaSpeed) * (b.u / t.seaSpeed) * (b.u / t.seaSpeed))) / DAY;
  if (!done) return; const vEnd = b.u;
  if (c.leg < c.legs.length - 1) { c.leg++; b.s = 0; const tag = c.legs[c.leg]!.tag as Status; if (!c.dead && tag !== ('inbound' as Status) && tag !== 'channel') status(ctx, c, tag); return; }
  if (leg.tag === 'anchor') { b.u = b.vx = b.vy = 0; b.s = 0; if (!c.times.pbp.a) c.times.pbp.a = now; status(ctx, c, 'anchor'); }
  else if (leg.tag === 'berthing') fast(ctx, s, c, Math.max(leg.end, vEnd));
  else if (leg.tag === 'outbound') { c.body = null; c.times.depart.a ??= now; freePilot(ctx, s, c); freeTugs(s, c); status(ctx, c, 'departed'); s.log.departed++; for (const [k, v] of Object.entries(c.waited)) s.log.waited[k as Reason] = (s.log.waited[k as Reason] ?? 0) + v; }
}
/** The ship touches the fenders and the first line goes ashore. */
function fast(ctx: Ctx, s: CallsState, c: Call, vb: number) {
  const b = c.body!, t = T(c), now = ctx.time; b.u = b.vx = b.vy = b.r = 0; if (s.stuck === c.id) { s.stuck = null; c.dead = false; } c.legs = []; c.leg = 0; c.moor = { lines: 0, load: 0.1, surge: 0, tended: level(ctx, c), parted: 0, vb, first: now }; c.times.berth.a = now; c.anchor = -1; status(ctx, c, 'alongside'); const E = energy(t, c.T, c.moor.vb); if (E > FENDER.energy) ctx.emit('berth.hard', c.ship, { v: Math.round(c.moor.vb * 100), berth: c.berth }, ctx.faultEvent('berth.fast', c.berth) ?? ctx.causeOf('env.cause')); s.log.moves++; s.seq = 1; }
/** The ship follows the orders of a person. */
function helm(ctx: Ctx, s: CallsState, c: Call, d: DriveState) {
  const b = c.body!, q = d.ship!; b.vx = q.x - b.x; b.vy = q.y - b.y; b.x = q.x; b.y = q.y; b.psi = q.psi; b.u = Math.max(0, q.u); b.r = q.r; c.hand = true; for (const t of s.boats) if (t.job.kind === 'ship' && t.job.call === c.id) t.push = Math.abs(q.tugs[t.job.slot] ?? 0);
  if (d.hit && Math.abs(q.x - c.x) < 0.02 && Math.abs(q.y - quayY(c)) < 0.02) { c.hand = false; b.x = c.x; b.y = quayY(c); b.psi = side(c); fast(ctx, s, c, d.hit); return; } const near = b.y > laneY(c) - 30 && Math.abs(angleDiff(side(c), b.psi)) < 0.3; if (near && c.status === 'turning') { c.leg = c.legs.length - 2; status(ctx, c, 'berthing'); }
}
const tugsReady = (s: CallsState, c: Call) => s.boats.every((b) => b.job.kind !== 'ship' || b.job.call !== c.id || hypot(b.body.x - c.body!.x, b.body.y - c.body!.y) < T(c).L * 0.62 + 70);

/** Lines, cargo and draught while the ship is at the quay. */
function alongside(ctx: Ctx, s: CallsState, c: Call, dt: number) {
  const m = c.moor!, t = T(c), now = ctx.time, max = lineCount(c), wind = ctx.num('env.gust'); c.hours.berth += dt / 3600; const surge = level(ctx, c) - m.tended;
  if (c.status === 'alongside' && m.lines < max && now % 90 < dt) { m.lines++; if (m.lines === 1) ctx.emit('line.first', c.ship, { berth: c.berth }, c.event); if (m.lines === max) { ctx.emit('line.all', c.ship, { n: max }, c.event); freeTugs(s, c); freePilot(ctx, s, c); c.granted = false; c.ready = now + 1800; } }
  if (Math.abs(surge) > 0.6 && !ctx.fault('mooring.untended', c.berth)) m.tended += Math.sign(surge) * 0.0015 * dt; // the crew follows the tide
  m.load = lineLoad(t, m.lines, wind, ctx.num('env.wdir') * DEG, side(c), surge, ctx.num('env.hsin')) * (ctx.flag('plan.lines') ? 0.72 : 1); /* extra lines share the load */ m.surge = m.load > LINES.brake ? (m.load - LINES.brake) * 6 : 0;
  if (m.load > 1 && m.lines > max - 6) { m.lines--; m.parted++; ctx.emit('line.parted', c.ship, { berth: c.berth }, ctx.causeOf('env.cause')); }
  const weak = ctx.faultEvent('line.break', c.berth); if (weak !== undefined && s.broken !== weak && m.lines >= max && (c.kind === 'large' || !s.calls.some((o) => o.kind === 'large' && o.moor))) { s.broken = weak; m.lines -= 2; m.parted += 2; m.snap = now; ctx.emit('line.parted', c.ship, { berth: c.berth }, weak); }
  if (m.parted && (m.snap ? now - m.snap > 2700 : now % 2700 < dt) && wind < 16 && c.status !== 'waitSail') { m.lines += m.parted; m.parted = 0; delete m.snap; ctx.emit('line.new', c.ship, { berth: c.berth }, c.event || undefined); } // the crew puts out new lines when the wind allows it
  if (c.status === 'alongside' && m.lines >= max && now >= c.ready) { c.times.start.a = now; status(ctx, c, 'working'); }
  const w = c.berth === 'CT' ? ctx.peek<TerminalState>('yard')?.ships[c.id] : undefined;
  if (c.status === 'working' && c.berth === 'CT') { // the terminal does the work, container by container
    if (!w?.ready) return; c.work = w.nDis + w.nLoad; c.done = w.did + w.loaded; c.T = c.tout = w.T; const windy = ctx.num('env.gust') > L.craneStop; if (windy && c.wait !== 'hold') waiting(ctx, c, 'wind', dt, ctx.causeOf('env.cause')); else if (ctx.get('safe.ship') === c.id) waiting(ctx, c, 'safety', dt, ctx.causeOf('safe.ship')); else if (c.wait === 'wind' || c.wait === 'safety') c.wait = null;
    if (now % 300 < dt && c.cranes) c.dur = Math.max(c.dur * 0.2, now - (c.times.berth.a ?? c.start) + ((c.work - c.done) / (c.cranes * 25)) * HOUR + 0.8 * HOUR); if (c.done >= c.work) { c.times.end.a = now; c.ready = now + 1500; status(ctx, c, 'complete'); }
  } else if (c.status === 'working') {
    const j = jobOf(ctx, c); if (!j) return; // the terminal does the work and says why it stands still
    c.done = Math.min(c.work, j.done); if (c.wait === 'hold') waiting(ctx, c, 'hold', dt); else if (j.stop && j.stop !== 'hold') waiting(ctx, c, j.stop, dt, j.cause); else c.wait = null;
    if (now % 300 < dt) { const f = c.done / c.work, gone = now - (c.times.start.a ?? now); if (f > 0.15 && f < 1 && gone > 3 * HOUR) { const rate = (c.done - j.from) / gone; if (rate > 0) c.dur = clamp(now - (c.times.berth.a ?? c.start) + (c.work - c.done) / rate + 0.8 * HOUR, c.dur * 0.6, c.dur * 1.02 + 900); } }
    c.T = c.tin + (c.tout - c.tin) * (c.done / c.work); if (j.end) { if (ctx.flag('svc.busy.' + c.id)) { waiting(ctx, c, 'service', dt); return; } c.times.end.a = now; c.ready = now + 1500; status(ctx, c, 'complete'); }
  }
  if (c.status === 'waitSail' && c.granted && tugsReady(s, c)) { m.lines -= now % 45 < dt ? 1 : 0; if (m.lines <= 0) { c.moor = null; c.legs = sailLegs(c); c.leg = 0; c.body!.s = 0; c.times.depart.a = now; const late = (now - (c.due + TRANSIT + c.dur)) / HOUR; if (late > 1) s.log.late++; status(ctx, c, 'unberthing'); } }
}
/** Tugs and pilot boats. */
function steer(ctx: Ctx, s: CallsState, b: Boat) {
  const j = b.job, v = CRAFT[b.type].speed, go = (x: number, y: number, h: number | null, vx = 0, vy = 0) => chase(b.body, x, y, h, vx, vy, v, 1);
  if (j.kind === 'home') { const [x, y] = b.home, q = b.body; if (q.y < -1700) return void go(520, -1450, null); if (q.y < -1300 && q.x < 700) return void go(700, -900, null); if (q.x < 1800 || q.y < -330) { if (hypot(q.x - 1930, q.y + 260) > 60) return void go(1930, -260, null); } go(x, y, b.type === 'tug' ? EAST : SOUTH); return; }
  if (j.kind === 'fire') { const q = b.body; if (q.x > 1900 && q.y > -240) return void go(1880, -270, null); if (Math.abs(q.x - j.x) > 60 && q.y > -200) return void go(q.x, -260, null); go(j.x, Math.abs(q.x - j.x) > 60 ? Math.min(-260, j.y) : j.y, null); return; }
  const c = s.calls.find((q) => q.id === j.call); if (!c?.body) { b.job = { kind: 'home' }; return; } const t = T(c), g = c.body, f = [sin(g.psi), cos(g.psi)] as const, st = [cos(g.psi), -sin(g.psi)] as const; const at = (a: number, r: number) => [g.x + f[0] * a + st[0] * r, g.y + f[1] * a + st[1] * r] as const;
  if (j.kind === 'ship') {
    if (b.body.x > 1900 && b.body.y > -240 && g.x < 1850) return void go(1880, -270, null);
    const early = c.legs[c.leg]?.tag === 'channel' && !c.dead && g.y < -2100; if (early) { go(j.slot % 2 ? 520 : 300, -1130 + j.slot * 45, SOUTH); return; } if (c.dead && b.body.y > -1500 && g.y < -1900) { if (Math.abs(b.body.x - 480) > 70) return void go(480, -1250, null); }
    const work = c.legs[c.leg]; const quay = !work || work.turn !== undefined; const seaSide = side(c) === EAST ? 1 : -1; const n = c.tugs.length, spread = n === 1 ? [0.0] : n === 2 ? [0.34, -0.34] : n === 3 ? [0.36, -0.36, 0] : [0.38, -0.38, 0.13, -0.13];
    const off = quay ? at((spread[j.slot] ?? 0) * t.L, seaSide * (t.B / 2 + 17)) : j.slot === 0 ? at(-t.L / 2 - 42, 0) : j.slot === 1 ? at(t.L / 2 + 48, 0) : at(-t.L * 0.2, (j.slot === 2 ? 1 : -1) * (t.B / 2 + 26));
    const hd = quay ? g.psi - (seaSide * Math.PI) / 2 : g.psi; const d = go(off[0], off[1], hd, g.vx, g.vy); b.push = d < 12 && quay && (c.status === 'berthing' || c.status === 'turning') ? clamp(0.25 + ctx.num('env.wind') / 25, 0, 1) : d < 12 ? 0.15 : 0; return;
  }
  // Pilot boats: out along the edge of the channel, then beside the ship.
  const far = b.body.y > -10300, ship = at(-t.L * 0.05, t.B / 2 + 5), d = hypot(ship[0] - b.body.x, ship[1] - b.body.y);
  if (ctx.num('env.hs') > L.pilotWave && j.kind === 'board' && !c.pilot && d > 300) { go(700, -10900, null); return; }
  if (far && d > 500) { if (b.body.x > 1800 && b.body.y > -240) return void go(1880, -270, null); if (b.body.y > -1300) return void go(505, -1350, null); if (b.body.y > -1800) return void go(505, -1850, null); go(640, -10800, null); return; }
  if (j.kind === 'board' && g.y < -12500 || (j.kind === 'fetch' && g.y > -10300)) { go(j.kind === 'board' ? 700 : 760, -11000, null); return; }
  if (d > 9) { go(ship[0], ship[1], g.psi, g.vx, g.vy); j.since = 0; return; } go(ship[0], ship[1], g.psi, g.vx, g.vy); j.since++;
  if (j.since >= 180) { if (j.kind === 'board') { c.pilot = true; c.times.pbp.a ??= ctx.time; ctx.emit('pilot.on', c.ship, { boat: b.id }, c.event); } else { freePilot(ctx, s, c); ctx.emit('pilot.off', c.ship, { boat: b.id }, c.event); } b.job = { kind: 'home' }; }
}

const live = new WeakMap<object, Under>();
const clearance = (ctx: Ctx, s: CallsState, c: Call) => under(T(c), c.T, c.body!.x, c.body!.y, c.body!.psi, c.body!.u, ctx.num('env.tide'), ctx.num('env.hs'), ctx.num('env.hsin'), s.silt);
function publish(ctx: Ctx, s: CallsState) {
  const moving = s.calls.filter(underway); let ukc = 99, gap = 99999, worst: Call | null = null;
  for (const c of moving) { const q = clearance(ctx, s, c); live.set(c, q); if (q.ukc < ukc) { ukc = q.ukc; worst = c; } }
  for (let i = 0; i < moving.length; i++) for (const o of s.calls) if (o.body && o !== moving[i] && (!underway(o) || s.calls.indexOf(o) > s.calls.indexOf(moving[i]!))) { const a = moving[i]!; if (Math.abs(a.body!.y - o.body.y) > 4000) continue; const q = hullGap(a.body!, T(a).L, T(a).B, o.body, T(o).L, T(o).B); s.log.minGap = Math.min(s.log.minGap, q); if (a.body!.y < -1800 && o.body.y < -1800) gap = Math.min(gap, q); }
  if (moving.length) s.log.minUkc = Math.min(s.log.minUkc, ukc);
  const vis = ctx.num('env.vis', 9999), hs = ctx.num('env.hs'), hard = s.closed || !ctx.flag('pwr.ups', true) || vis < L.fogStop || hs > L.pilotWave || s.stuck !== null, soft = vis < L.fogSlow || ctx.num('env.wind') > L.craneWarn;
  const tugsFree = s.boats.filter((b) => b.type === 'tug' && !b.out && b.job.kind === 'home').length, state = hard ? 'closed' : soft ? 'restricted' : 'open';
  ctx.set('channel.state', state); ctx.set('mar.busy', s.calls.some((c) => c.granted || inHarbour(c))); ctx.set('mar.channel', s.calls.some((c) => (c.granted && c.body && !c.moor) || (c.body && ['channel', 'outbound', 'emergency'].includes(c.status) && c.body.y > -12200 && c.body.y < -1700))); ctx.set('mar.basin', s.calls.some((c) => c.body && !c.moor && c.body.y > -2600));
  const jet = s.boats.find((b) => b.job.kind === 'fire'); ctx.set('mar.fireTug', !!jet && jet.job.kind === 'fire' && hypot(jet.body.x - jet.job.x, jet.body.y - jet.job.y) < 25); ctx.set('mar.stuck', s.stuck !== null);
  ctx.point('VTS.MOVING', moving.length); ctx.point('VTS.ANCHOR', s.calls.filter((c) => c.status === 'anchor').length); ctx.point('VTS.GAP', Math.min(9999, Math.round(gap))); ctx.point('VTS.STATE', state, 'good', ctx.faultEvent('ship.engine', 'CHANNEL') ?? ctx.causeOf('env.cause')); ctx.point('VTS.STUCK', s.stuck !== null, 'good', ctx.faultEvent('ship.engine', 'CHANNEL'));
  ctx.point('CHN.UKC', worst ? ukc : 9.9, 'good', worst?.event); ctx.point('CHN.SILT', Math.max(...s.silt)); ctx.point('CHN.OUTER', C.outerDepth - Math.max(...s.silt.slice(0, 14)) + ctx.num('env.tide')); ctx.point('CHN.INNER', C.innerDepth - Math.max(...s.silt.slice(14)) + ctx.num('env.tide'));
  ctx.point('TUG.FREE', tugsFree); ctx.point('PIL.FREE', s.pilots.filter((p) => !p.call && p.free <= ctx.time).length);
  for (const b of BERTHS) { const l = s.calls.filter((c) => c.berth === b.id && c.moor && c.moor.lines > 0); ctx.point(`MOOR.${b.id}`, l.length ? Math.max(...l.map((c) => c.moor!.load)) * 100 : 0, 'good', ctx.faultEvent('mooring.untended', b.id) ?? ctx.causeOf('env.cause')); ctx.set(`berth.${b.id}`, s.calls.filter((c) => c.berth === b.id && atBerth(c)).length); }
}
const r1 = (n: number) => Math.round(n * 10) / 10, r2 = (n: number) => Math.round(n * 100) / 100, r4 = (n: number) => Math.round(n * 10000) / 10000;
function view(ctx: Ctx, s: CallsState) {
  return {
    ships: s.calls.filter((c) => c.body).map((c) => { const b = c.body!, q = underway(c) ? (live.get(c) ?? clearance(ctx, s, c)) : null; return { call: c.id, id: c.ship, kind: c.kind, x: r2(b.x), y: r2(b.y), psi: r4(b.psi), u: r2(b.u), vx: r2(b.vx), vy: r2(b.vy), T: r2(c.T), status: c.status, pilot: c.pilot, tugs: c.tugs, dead: c.dead, moor: c.moor ? { lines: c.moor.lines, load: r2(c.moor.load), surge: r2(c.moor.surge), vb: r2(c.moor.vb), parted: c.moor.parted } : null, load: r2(c.done / c.work), under: q }; }),
    boats: s.boats.map((b) => ({ id: b.id, type: b.type, x: r2(b.body.x), y: r2(b.body.y), psi: r4(b.body.psi), u: r2(b.body.u), job: b.job.kind, call: 'call' in b.job ? b.job.call : null, push: r2(b.push), out: b.out })),
    calls: s.calls.map((c) => ({ id: c.id, ship: c.ship, kind: c.kind, berth: c.berth, x: r1(c.x), status: c.status, due: c.due, eta: Math.round(c.eta), start: Math.round(c.times.berth.a ?? c.start), end: Math.round(ends(c, ctx.time)), dur: c.dur, pin: c.pin, wait: c.wait, waited: c.waited, hold: c.hold, jit: c.jit, saved: r1(c.saved), extra: c.extra, progress: r2(c.done / c.work), work: c.work, tin: c.tin, tout: c.tout, T: r2(c.T), times: { ...c.times, pbp: { ...c.times.pbp, p: Math.round(c.times.pbp.a ?? c.start - TRANSIT) }, berth: { ...c.times.berth, r: c.due + TRANSIT, p: Math.round(c.start) }, start: { e: c.due + TRANSIT + 3600, p: Math.round(c.start + 3600), ...c.times.start }, end: { e: c.due + TRANSIT + c.dur - 3000, p: Math.round(c.start + c.dur - 3000), ...c.times.end }, depart: { e: Math.round(ends(c, ctx.time)), p: Math.round(c.start + c.dur), ...c.times.depart } }, event: c.event, planned: planned(c), fuel: r1(c.fuel), cranes: c.cranes, anchorH: r1(c.hours.anchor) })),
    pilots: s.pilots.map((p) => ({ id: p.id, call: p.call, rest: p.free > ctx.time })), closed: s.closed, region: s.region, silt: s.silt.map(r2), surveyed: s.surveyed.map(r2), surveyAt: s.surveyAt, log: s.log, stuck: s.stuck,
  };
}
export type CallsView = ReturnType<typeof view>;
export type CallRow = CallsView['calls'][number];
export type ShipRow = CallsView['ships'][number];
