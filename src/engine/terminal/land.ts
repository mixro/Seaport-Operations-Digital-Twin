import { clamp } from '../core/math';
import type { Ctx } from '../core/module';
import type { Rng } from '../core/rng';
import type { Call, CallsState } from '../marine/types';
import { SHIPPING_LINES } from '@/seed/lines';
import { PARAMS } from '@/seed/params';
import { CUSTOMS_BAYS, DG_CLASSES, GATE, HOURS, NIGHT, PARK, PORTS, RAIL_STRIP, slotX, STRIPS, TRADE_MIX as MIX, TRAIN, VEHICLE, wagonX } from '@/seed/terminal';
import { bays, uncell, wants40 } from './stow';
import { onLane } from './cranes';
import { drop, planOf, send } from './roads';
import { boxAt, anywhere, choose, grid, release, reserve, yardAt } from './slots';
import type { Book, Box, Crane, ShipWork, Stop, TerminalState, Train, Vehicle } from './types';

const HOUR = 3600, DAY = 86400;
export const hourOf = (t: number) => Math.floor((((t + PARAMS.localOffset) % DAY) + DAY) % DAY / HOUR);
export const busyHour = (t: number, extended: boolean) => HOURS[hourOf(t)]! || (extended ? NIGHT : 0);
export const calls = (ctx: Ctx) => ctx.peek<CallsState>('calls')!.calls.filter((c) => c.berth === 'CT');
/** Hour inside gate hours, near a wished time. */
export function openHour(r: Rng, t: number): number { const d = Math.floor((t + PARAMS.localOffset) / DAY) * DAY - PARAMS.localOffset, h = r.weighted(HOURS.map((w, i) => ({ item: i, w }))); return d + h * HOUR + r.int(0, 3599); }

// Containers -----------------------------------------------------------------------------------------------------------
export function makeBox(ctx: Ctx, s: TerminalState, r: Rng, o: Partial<Box> & { size: 20 | 40; flow: Box['flow'] }): Box {
  const type = o.type ?? (r.chance(MIX.empty) ? 'empty' : r.chance(MIX.dg) ? 'dg' : 'dry'); s.next += r.int(1, 5);
  const weight = type === 'empty' ? (o.size === 40 ? 3.9 : 2.3) : Math.round(r.range(o.size === 40 ? 9 : 6, o.size === 40 ? 30 : 25) * 10) / 10;
  const b: Box = { id: s.next, line: r.int(0, SHIPPING_LINES.length - 1), weight, arrived: ctx.time, at: ['vehicle', ''], by: 'truck', out: ctx.time + 5 * DAY, port: r.pick(PORTS), cus: 'ok', vgm: true, ...o, type }; if (type === 'dg') b.cls = r.pick(DG_CLASSES); if (type === 'reefer') { b.set = r.pick([-20, -18, 2, 5, 13]); b.temp = b.set + r.range(-0.3, 0.6); b.off = 0; } s.boxes[b.id] = b; return b;
}
const stay = (r: Rng) => Math.min(13, Math.max(0.8, 4 * (0.45 + 0.35 * r.exp(1) + 0.35 * r.exp(1) - 0.1)));
/** Gives an import container its way out and the customs decision. */
export function importPlan(ctx: Ctx, s: TerminalState, r: Rng, b: Box, from: number) {
  b.by = r.chance(MIX.rail) ? 'rail' : 'truck'; b.flow = 'import'; delete b.call; b.out = b.by === 'truck' ? openHour(r, from + stay(r) * DAY) : from + stay(r) * 0.7 * DAY; if (b.type === 'empty') { b.cus = 'ok'; return; } b.cus = 'wait';
  if (r.chance(0.02)) { b.cus = 'hold'; ctx.after(r.range(24, 80) * HOUR + Math.max(0, from - ctx.time), 'yard', 'customs', b.id); } else ctx.after(r.range(2, 26) * HOUR + Math.max(0, from - ctx.time), 'yard', 'customs', b.id);
  if (r.chance(MIX.select) && b.by === 'truck') b.port = b.port + '*'; void s;
}
export const selected = (b: Box) => b.port.endsWith('*');
export function tranship(ctx: Ctx, s: TerminalState, r: Rng, self: string, from: number): string | null {
  const list = calls(ctx).filter((c) => c.id !== self && c.eta > from + 1.2 * DAY && c.eta < from + 8 * DAY && s.books[c.id] && s.books[c.id]!.tranship < s.books[c.id]!.load - s.books[c.id]!.land); return list.length ? r.pick(list).id : null;
}
/** Every ship call has a loading plan: a third comes from other ships, the rest from the land side. */
export function books(ctx: Ctx, s: TerminalState) { for (const c of calls(ctx)) if (!s.books[c.id] && c.status !== 'departed' && c.status !== 'outbound') { const load = Math.round(c.work / 2); s.books[c.id] = { load, land: Math.round(load * (1 - MIX.tranship)), booked: 0, tranship: 0, got: 0, empties: 0 }; } for (const id in s.books) if (!calls(ctx).some((c) => c.id === id)) delete s.books[id]; }
/** The next ship for a container that missed its own. */
export function rebook(ctx: Ctx, s: TerminalState, b: Box) { const c = calls(ctx).filter((q) => q.id !== b.call && s.books[q.id] && !s.ships[q.id] && q.eta > ctx.time + 0.5 * DAY).sort((a, z) => a.eta - z.eta)[0]; if (c) { b.call = c.id; b.out = c.eta; const k = s.books[c.id]!; if (b.flow === 'tranship') k.tranship++; else k.booked++; } delete b.due; }

// Trucks ---------------------------------------------------------------------------------------------------------------
const cutoff = (c: Call) => c.eta - MIX.cutoff;
function newExport(ctx: Ctx, s: TerminalState, r: Rng, c: Call, by: 'truck' | 'rail', book: Book): Partial<Box> & { size: 20 | 40; flow: Box['flow'] } {
  const size = r.chance(MIX.forty) ? 40 : 20, reefer = size === 40 && r.chance(MIX.reefer * 1.6); book.booked++; void s; const o: Partial<Box> & { size: 20 | 40; flow: Box['flow'] } = { size, flow: 'export', by: 'ship', call: c.id, out: c.eta }; if (reefer) o.type = 'reefer'; else o.type = r.chance(MIX.empty) ? 'empty' : r.chance(MIX.dg) ? 'dg' : 'dry';
  if (o.type !== 'empty') { if (r.chance(MIX.noVgm)) o.vgm = false; else if (by === 'truck' && r.chance(0.01)) o.said = -1; } if (by === 'rail') o.arrived = ctx.time; return o;
}
/** Plans the trucks of the next hour. Some trucks bring one container and take another, so fewer of them run empty. */
export function planTrucks(ctx: Ctx, s: TerminalState) {
  const now = ctx.time, r = ctx.rng('gate'), t1 = now + HOUR, ext = s.gate.extended, w = busyHour(now, ext), g = s.gate; if (!w) return; const drops: ReturnType<typeof newExport>[] = [];
  for (const c of calls(ctx)) {
    const k = s.books[c.id]; if (!k || s.ships[c.id]?.ready || c.eta > now + MIX.early) continue; const land = Math.round(k.land * (1 - MIX.rail)), left = land - truckBooked(k); if (left <= 0) continue; let sum = 0; for (let t = now; t < Math.max(now + 1, cutoff(c)); t += HOUR) sum += busyHour(t, ext); const want = Math.min(left, (left * w) / Math.max(w, sum)), n = Math.floor(want + r.next());
    for (let i = 0; i < n && drops.length < g.quota; i++) drops.push(newExport(ctx, s, r, c, 'truck', k));
  }
  const picks: Box[] = []; for (const id in s.boxes) { const b = s.boxes[id]!; if (b.flow === 'import' && b.by === 'truck' && b.at[0] === 'yard' && !b.due && b.cus === 'ok' && b.out <= t1) picks.push(b); } picks.sort((a, b) => a.out - b.out || a.id - b.id);
  let i = 0, j = 0, n = 0; while (n < g.quota && (i < drops.length || j < picks.length)) { const both = i < drops.length && j < picks.length && r.chance(0.35), first = both || (i < drops.length && (j >= picks.length || r.chance(0.5))); const d = first ? drops[i++]! : null, p = both || !first ? picks[j++]! : null; if (p) p.due = true; g.plan.push({ at: now + r.int(0, 3599), pick: p?.id ?? 0, drop: d }); n++; }
  g.carry = picks.length - j; g.plan.sort((a, b) => a.at - b.at);
}
const truckBooked = (k: Book) => k.booked - k.got; // `got` counts what is booked on trains
export function spawnTruck(ctx: Ctx, s: TerminalState, e: TerminalState['gate']['plan'][number]) {
  const r = ctx.rng('gate'), east = r.chance(0.72), used = new Set(s.veh.map((v) => (v.stop.k === 'wait' ? v.stop.lane : -1))); let lane = GATE.wait.n - 1; while (used.has(lane)) lane--; const v = vehicle(`TRK-${s.nextVeh++}`, 'truck', east ? 4200 : -3200, east ? GATE.road + 3.2 : GATE.road - 3.2); v.job = 'gate'; v.booked = e.at; v.pick = e.pick; v.turn = r.next(); v.v = VEHICLE.road; s.veh.push(v);
  if (e.drop) { const o = e.drop as Partial<Box> & { size: 20 | 40; flow: Box['flow'] }, b = makeBox(ctx, s, ctx.rng('boxes'), o); b.at = ['vehicle', v.id]; if (b.said === -1) b.said = Math.round(b.weight * 0.55 * 10) / 10; v.drop = b.id; v.load = b.size === 40 ? [b.id, b.id] : [0, b.id]; s.log.inTruck++; } send(v, { k: 'wait', lane });
}
export const vehicle = (id: string, k: Vehicle['k'], x: number, y: number): Vehicle => ({ id, k, way: [[x, y], [x, y - 1]], s: 0, v: 0, x, y, h: Math.PI, seg: 0, ni: 0, held: [], hx: null, hs: -1, wants: null, stop: { k: 'leave' }, here: false, since: 0, wait: 0, load: [0, 0], job: 'idle', crane: -1, todo: [], ship: '', booked: 0, inAt: 0, pick: 0, drop: 0, served: false, until: 0, why: '', passed: 0, turn: 0 });

/**
 * Tickets for the strips. A vehicle sets off for a strip only when everybody who is sent there fits inside it, so nobody waits
 * on the main roads, where one queue would stop all the others. Gives the extra cost of a place, or Infinity without a ticket.
 */
const TICKETS = 4;
const tickets = (s: TerminalState, self?: Vehicle) => {
  const xs: number[][] = Array.from({ length: 26 }, () => []); for (const v of s.veh) if (v !== self) for (const q of [v.stop, ...v.todo]) if (q.k === 'strip') xs[q.strip]!.push(q.x);
  return (k: number, x: number) => { const a = xs[k]!; let near = 0; for (const q of a) if (Math.abs(q - x) < 36) near++; return a.length >= (k === RAIL_STRIP ? 8 : TICKETS) || near > clamp(Math.floor((x - STRIPS[k]!.from - 38) / 20), 0, 2) ? Infinity : near * 14 + a.length * 3; };
};
const stripOf = (b: Box): [number, number] => { const [, k, bay, row, tier] = b.at as ['yard', number, number, number, number]; return [k, yardAt(k, bay, row, tier, b.size).x]; };
/** Finds yard slots for what is on a vehicle, and the stops that go with them. */
export function toYard(s: TerminalState, v: Vehicle, late = false): Stop[] | null {
  const jam = late ? undefined : tickets(s, v), out: Extract<Stop, { k: 'strip' }>[] = []; let at: [number, number] | null = null;
  for (const id of new Set(v.load.filter(Boolean))) {
    const b = s.boxes[id]!, got: [number, number, number] | null = (at ? choose(s, b, () => 0, at[0], at[1]) : null) ?? choose(s, b, () => 0, undefined, undefined, undefined, undefined, jam) ?? anywhere(s, b);
    if (!got) { for (const q of out) for (const i of q.put) release(s, s.boxes[i]!); return null; }
    reserve(s, b, got); const x: number = yardAt(got[0], got[1], got[2], 0, b.size).x, last = out.at(-1); if (last && last.strip === got[0]) last.put.push(id); else out.push({ k: 'strip', strip: got[0], x, put: [id], get: [] }); at = [got[0], x];
  } return out;
}
/** The way of a truck through the yard, or null while there is no room for it. */
function visit(s: TerminalState, v: Vehicle): Stop[] | null {
  const p = v.pick ? s.boxes[v.pick] : undefined, pick = p?.at[0] === 'yard' ? stripOf(p) : null; if (pick && tickets(s, v)(pick[0], pick[1]) === Infinity) return null; if (v.pick && p && !pick) return null;
  const todo = v.drop ? toYard(s, v) : []; if (!todo) return null; if (pick) todo.push({ k: 'strip', strip: pick[0], x: pick[1], put: [], get: [p!.id] }); return todo.length ? todo : [outLane(s)];
}
/** Work at the gate: number recognition, weight, papers and lanes. */
export function gate(ctx: Ctx, s: TerminalState) {
  const now = ctx.time, g = s.gate, r = ctx.rng('gate'), n = GATE.entry.n;
  let near = s.veh.filter((v) => v.stop.k === 'wait').length; // when the waiting park is full, drivers wait at the truck stop outside the port
  while (g.plan.length && g.plan[0]!.at - 420 <= now && near < GATE.wait.n) { spawnTruck(ctx, s, g.plan.shift()!); near++; }
  for (const v of s.veh) if (v.k === 'truck') {
    if (!v.inAt && v.y < GATE.road - 5) v.inAt = now; if (!v.here || v.served) continue; const st = v.stop;
    if (st.k === 'booth' && !ctx.flag('pwr.SS-6.short', true)) continue; // barriers, cameras and scales need power
    if (st.k === 'wait') {
      if (ctx.flag('plan.people') || ctx.flag('safe.gate')) continue; // nobody comes in while the port is cleared
      const i = g.lanes.findIndex((l, q) => q < g.open && !l.veh); if (i < 0 || (v.why && (now + st.lane) % 12)) continue; const todo = visit(s, v); if (!todo) { v.why = 'busy'; continue; }
      v.why = ''; g.lanes[i] = { veh: v.id, done: 0 }; send(v, { k: 'booth', lane: i, dir: 'in' }); v.todo = todo;
    }
    else if (st.k === 'booth') {
      const l = g.lanes[st.dir === 'in' ? st.lane : n + st.lane]!; if (!l.done) { const slow = (ctx.fault('gate.ocr', 'GATEHOUSE') ? 2.6 : 1) * (ctx.fault('customs.system', 'CUSTOMS') ? 1.6 : 1) * (st.dir === 'in' ? ctx.num('sec.lane', 1) : 1) * ctx.num('it.gate', 1) * (1 + 0.7 * ctx.fault('staff.short', 'PORT')); l.done = now + Math.max(40, st.dir === 'in' ? r.normal(140, 35) : r.normal(55, 12)) * slow; continue; } if (now < l.done) continue;
      if (st.dir === 'out') { g.visits.push([now, now - v.inAt]); v.todo = [{ k: 'leave' }]; v.served = true; continue; }
      if (v.drop) { const b = s.boxes[v.drop]!; if (b.said !== undefined) { ctx.emit('gate.weight', 'BOX-' + b.id, { said: b.said, real: b.weight }); delete b.said; } }
      v.served = true;
    } else if (st.k === 'inspect') { const b = s.boxes[v.load[0] || v.load[1]]; if (!v.passed) { v.passed = now + (r.chance(0.1) ? r.range(2400, 5400) : r.range(480, 1100)); if (b) b.at = ['inspection', v.id]; } else if (now >= v.passed) { v.passed = 0; s.customs.seen++; if (b) { b.at = ['vehicle', v.id]; b.cus = 'seen'; } v.todo = [outLane(s)]; v.served = true; } }
  }
}
const outLane = (s: TerminalState): Stop => { const n = Array.from({ length: s.gate.out }, (_, i) => ({ i, n: s.veh.filter((v) => [v.stop, ...v.todo].some((q) => q.k === 'booth' && q.dir === 'out' && q.lane === i)).length })).sort((a, b) => a.n - b.n || a.i - b.i)[0]!; return { k: 'booth', lane: n.i, dir: 'out' }; };
/** Next stop for a truck whose work at a stop is done. */
export function truckNext(s: TerminalState, v: Vehicle) {
  const st = v.stop, next = v.todo.shift(); if (st.k === 'booth') s.gate.lanes[st.dir === 'in' ? st.lane : GATE.entry.n + st.lane] = { veh: null, done: 0 };
  if (next) { if (next.k === 'booth' && next.dir === 'out') return void claimOut(s, v, next); return void send(v, next); }
  const b = s.boxes[v.load[0] || v.load[1]]; if (b && b.flow === 'import' && selected(b) && b.cus !== 'seen' && st.k === 'strip') { const n = CUSTOMS_BAYS.map((x) => ({ x, n: s.veh.filter((o) => o.stop.k === 'inspect' && o.stop.x === x).length })).sort((a, z) => a.n - z.n || z.x - a.x)[0]!; b.cus = 'select'; return void send(v, { k: 'inspect', x: n.x }); }
  claimOut(s, v, outLane(s) as Extract<Stop, { k: 'booth' }>);
}
function claimOut(s: TerminalState, v: Vehicle, st: Extract<Stop, { k: 'booth' }>) { void s; send(v, st); }
export function leave(s: TerminalState, v: Vehicle) { for (const id of new Set(v.load.filter(Boolean))) { delete s.boxes[id]; s.log.outTruck++; } drop(s, v); }

// Trains ---------------------------------------------------------------------------------------------------------------
export function planTrains(ctx: Ctx, s: TerminalState) {
  const now = ctx.time, day = Math.floor((now + PARAMS.localOffset) / DAY) * DAY - PARAMS.localOffset; const last = Math.max(0, ...s.trains.map((t) => t.due));
  for (let d = 0; d < 2; d++) for (const h of TRAIN.perDay) { const due = day + d * DAY + h * HOUR; if (due <= last || due < now + 900) continue; s.trains.push({ id: `TRN-${s.nextTrain++}`, track: 0, due, leave: due + TRAIN.stay, x: TRAIN.far, v: 0, phase: 'due', until: 0, cells: [], bring: [], take: [], late: 0, loco: 0, event: 0, put: 0, taken: 0 }); }
  s.trains = s.trains.filter((t) => t.phase !== 'gone' || now - t.leave < DAY);
}
/** Puts containers on wagons: each wagon has three 20 ft places, and a 40 ft container uses two of them. */
function wagonFor(cells: number[][], size: number, from = 0): [number, number] | null { for (let w = from; w < cells.length; w++) { const c = cells[w]!; if (size === 40) { if (!c[0] && !c[1]) return [w, 0]; } else for (const k of [2, 1, 0]) if (!c[k] && (k === 2 || c[2])) return [w, k]; } return null; }
export function train(ctx: Ctx, s: TerminalState, t: Train) {
  const now = ctx.time, r = ctx.rng('rail'), rail = s.rail, lateBy = ctx.fault('rail.late', 'RAIL') * 3 * HOUR, shut = ctx.fault('rail.closed', 'RAIL') > 0; const cross = s.crossing, near = () => s.veh.some((v) => Math.abs(v.x - TRAIN.crossing) < 8 && v.y > 395 && v.y < 520 && v.v > 0.3);
  const go = (to: number, max: number) => { const d = to - t.x, a = 0.12, w = Math.sign(d) * Math.min(max, Math.sqrt(1.6 * a * Math.abs(d)), Math.abs(d)); t.v = Math.max(t.v - 0.2, Math.min(t.v + a, w)); t.x += t.v; if (Math.abs(to - t.x) < 0.05) { t.x = to; t.v = 0; return true; } return false; };
  switch (t.phase) {
    case 'due': {
      if (now < t.due - 420 + lateBy) return; if (shut) { if (now > t.due + 7200) { t.phase = 'gone'; ctx.emit('train.off', t.id, {}, ctx.faultEvent('rail.closed', 'RAIL')); } return; } const used = new Set(s.trains.filter((o) => o !== t && !['due', 'gone'].includes(o.phase)).map((o) => o.track)); const k = [0, 1, 2, 3].find((q) => !used.has(q)); if (k === undefined || s.trains.some((o) => o !== t && ['in', 'out'].includes(o.phase))) return;
      t.track = k; t.phase = 'in'; t.x = TRAIN.far; t.v = TRAIN.speed; t.cells = Array.from({ length: TRAIN.wagons }, () => [0, 0, 0]); let n = 0;
      for (const c of calls(ctx).sort((a, b) => a.eta - b.eta)) { const b = s.books[c.id]; if (!b || s.ships[c.id]?.ready || c.eta > now + MIX.early || cutoff(c) < now) continue; const land = Math.round(b.land * MIX.rail), left = land - b.got; if (left <= 0) continue; const trains = Math.max(1, ((cutoff(c) - now) / DAY) * TRAIN.perDay.length), m = Math.min(left, Math.ceil(left / trains)); for (let i = 0; i < m && n < 60; i++) { const o = newExport(ctx, s, r, c, 'rail', b); b.got++; const w = wagonFor(t.cells, o.size); if (!w) { b.got--; b.booked--; break; } const x = makeBox(ctx, s, ctx.rng('boxes'), o); x.at = ['train', t.id, w[0], w[1]]; t.cells[w[0]]![w[1]] = x.id; if (x.size === 40) t.cells[w[0]]![w[1] + 1] = x.id; t.bring.push(x.id); s.log.inTrain++; n++; } }
      t.taken = n; t.event = ctx.emit('train.in', t.id, { n, track: k + 1 }, ctx.faultEvent('rail.late', 'RAIL')); return; }
    case 'in': if (go(TRAIN.front, t.x > -500 ? 2.8 : TRAIN.speed)) { t.phase = 'brake'; t.until = now + 420; t.late = Math.max(0, now - t.due - 300); } return;
    case 'brake': // the engine uncouples and drives over the level crossing
      if (now < t.until) return; if (!cross.closed && t.loco === 0) { if (!rail.priority && near() && now < t.until + 900) return; close(ctx, s); return; } if (!cross.closed || now < cross.until) return; t.loco = Math.min(44, t.loco + 1.2); if (t.loco >= 44) { cross.closed = false; t.phase = 'work'; plan(ctx, s, t); } return;
    case 'work': { const idle = !t.bring.length && t.take.every(([id]) => s.boxes[id]?.at[0] === 'train') && !s.cranes.some((c) => c.kind === 'rmg' && c.lift && c.veh && s.veh.find((v) => v.id === c.veh)?.job === 'rail'); if ((idle && now > t.leave - 5400) || (now > t.leave - 1800 && !t.bring.length)) { t.take = t.take.filter(([id]) => { const b = s.boxes[id]; if (b?.at[0] === 'train') return true; if (b?.at[0] === 'yard' && !b.due) { return false; } return !!b; }); if (t.take.every(([id]) => s.boxes[id]!.at[0] === 'train')) { t.phase = 'test'; t.until = now + 1200; } } return; }
    case 'test': if (shut || now < t.until - 600) return; if (t.loco > 0) { if (!cross.closed) { if (!rail.priority && near() && now < t.until + 300) return; close(ctx, s); return; } if (now < cross.until) return; t.loco = Math.max(0, t.loco - 1.2); if (t.loco === 0) cross.closed = false; return; } if (now >= t.until && now >= t.leave - 900 && !s.trains.some((o) => o !== t && (o.phase === 'in' || o.phase === 'out'))) { t.phase = 'out'; t.late = Math.max(0, now - t.leave); ctx.emit('train.out', t.id, { n: t.put, late: Math.round(t.late / 60) }, t.event); } return;
    case 'out': if (go(TRAIN.far, t.x > -500 ? 2.8 : TRAIN.speed)) { t.phase = 'gone'; for (const c of t.cells) for (const id of new Set(c)) if (id > 0) { delete s.boxes[id]; s.log.outTrain++; } t.cells = []; } return;
  }
}
function close(ctx: Ctx, s: TerminalState) { const zone = s.veh.some((v) => Math.abs(v.x - TRAIN.crossing) < 8 && v.y > 418 && v.y < 487); s.crossing.closed = true; s.crossing.closes++; s.crossing.until = ctx.time + (zone ? 25 : 15); }
/** Loading list of a train: the released containers that have waited longest. */
function plan(ctx: Ctx, s: TerminalState, t: Train) {
  const list = Object.values(s.boxes).filter((b) => b.by === 'rail' && b.at[0] === 'yard' && b.cus === 'ok' && !b.due && b.out < ctx.time + 1.5 * DAY && !s.trains.some((o) => o !== t && o.take.some(([id]) => id === b.id))).sort((a, b) => a.out - b.out || a.id - b.id), cells = Array.from({ length: TRAIN.wagons }, () => [0, 0, 0]);
  for (const b of list) { if (t.take.length >= 60) break; const w = wagonFor(cells, b.size); if (!w) continue; cells[w[0]]![w[1]] = 1; if (b.size === 40) cells[w[0]]![w[1] + 1] = 1; t.take.push([b.id, w[0], w[1]]); } t.put = 0;
}

// Terminal tractors ----------------------------------------------------------------------------------------------------
interface Need { c: Crane; w: ShipWork; kind: 'dis' | 'load'; size: 20 | 40; deck: boolean; score: number }
const TARGET = 6;
/** The queue for a quay crane must fit in the lane between the road and the crane. Those that are still far away count for a half. */
function laneFree(s: TerminalState, c: Crane): boolean { let n = 0; for (const v of s.veh) if (v.stop.k === 'quay' && v.stop.crane === c.row) n += v.here || planOf(v.way).len - v.s < 350 ? 1 : 0.5; return n < Math.max(2, Math.floor((800 - c.goal) / 20)); }
function needs(s: TerminalState): Need[] {
  const out: Need[] = []; for (const c of s.cranes) {
    if (c.kind !== 'sts' || !c.call || ['fault', 'power', 'pinned', 'stuck', 'stopped', 'wind', 'blocked'].includes(c.state)) continue; const w = s.ships[c.call]; if (!w?.ready || w.stopped) continue; const q = c.bay >= 0 ? w.bays.find((z) => z.b === c.bay) : undefined, mine = s.veh.filter((v) => v.crane === c.row && (v.job === 'load' || (v.job === 'dis' && !onLane(v)))), n = mine.length; if (n >= TARGET || !laneFree(s, c)) continue;
    const b = bays(w.kind); let lifts = c.lift?.kind === 'dis' && c.boxes.length && !c.lift.veh ? 1 : 0; if (q) for (let i = 0; i < q.dis.length; i++) { lifts++; if (q.dis[i + 1] === q.dis[i]! + 1) i++; }
    const empt = mine.filter((v) => v.job === 'dis').length, base = { c, w, score: n / TARGET + (w.nLoad + w.nDis > 2000 ? -0.05 : 0) }; if (lifts > empt) { out.push({ ...base, kind: 'dis', size: 40, deck: false }); continue; } if (!q) continue;
    let h40 = 0, h20 = 0, d40 = 0, d20 = 0; for (const x of q.load) { const hold = uncell(b, x % 100000).tier < b.hold; if (wants40(x)) { if (hold) h40++; else d40++; } else if (hold) h20++; else d20++; } if (c.lift?.kind === 'load') { /* its slot has already left the list */ }
    for (const v of mine) if (v.job === 'load') { const ids = v.load[0] || v.load[1] ? [...new Set(v.load.filter(Boolean))] : v.todo.concat(v.stop).flatMap((z) => (z.k === 'strip' ? z.get : [])); for (const id of ids) if (s.boxes[id]!.size === 40) { if (h40 > 0) h40--; else d40--; } else if (h20 > 0) h20--; else d20--; }
    const pick: [20 | 40, boolean] | null = h40 > 0 ? [40, false] : h20 > 0 ? [20, false] : d40 > 0 ? [40, true] : d20 > 0 ? [20, true] : null; if (pick && w.list.length) out.push({ ...base, kind: 'load', size: pick[0], deck: pick[1] }); else if (!pick && w.bays.some((z) => !z.done && z.crane < 0) && empt < 2) out.push({ ...base, kind: 'dis', size: 40, deck: false, score: base.score + 0.3 });
  } return out.sort((a, b) => a.score - b.score || a.c.row - b.c.row);
}
/** Chooses the next container for a ship: the right size, with few others on top, heavy ones for the hold and light ones for the deck. */
function pickLoad(s: TerminalState, n: Need, near?: number): Box | null {
  const g = grid(s), jam = tickets(s); let best: Box | null = null, low = Infinity; const dir = (n.w.order === 'heavyLow' ? 1 : -1) * (n.deck ? 1 : -1);
  for (const id of n.w.list) { const b = s.boxes[id]!; if (b.size !== n.size || b.at[0] !== 'yard') continue; const [, k, bay, row, tier] = b.at; const load = jam(k, stripOf(b)[1]); if (load === Infinity || (near !== undefined && k !== near)) continue; let over = 0; for (let t = tier + 1; t < 5 && (boxAt(g, k, bay, row, t) || (b.size === 40 && boxAt(g, k, bay + 1, row, t))); t++) over++; const c = over * 5 + load + dir * b.weight * 0.35 + (b.type === 'reefer' || b.type === 'dg' ? (n.deck ? -8 : 14) : 0); if (c < low) { low = c; best = b; } } return best;
}
/** Work for a free tractor: the quay crane with the fewest tractors first, then the trains. */
export function tractorWork(ctx: Ctx, s: TerminalState, v: Vehicle): boolean {
  const list = needs(s), first = list[0]; if (first && first.score < 0.45 && take(s, v, first)) return true; if (railWork(ctx, s, v)) return true; for (const n of list) if (take(s, v, n)) return true; return false;
}
function take(s: TerminalState, v: Vehicle, n: Need): boolean {
  if (n.kind === 'dis') { v.job = 'dis'; v.crane = n.c.row; v.ship = n.w.call; v.todo = []; send(v, { k: 'quay', crane: n.c.row }); return true; }
  const a = pickLoad(s, n); if (!a) return false; const [strip, x] = stripOf(a), get = [a.id]; claim(n.w, a); if (n.size === 20) { const b = pickLoad(s, n, strip); if (b && b.at[0] === 'yard' && b.at[1] === strip && Math.abs(stripOf(b)[1] - x) < 90 && n.w.bays.some((q) => q.b === n.c.bay && q.load.filter((z) => !wants40(z)).length > 1)) { get.push(b.id); claim(n.w, b); } }
  v.job = 'load'; v.crane = n.c.row; v.ship = n.w.call; v.todo = [{ k: 'quay', crane: n.c.row }]; send(v, { k: 'strip', strip, x, put: [], get }); return true;
}
const claim = (w: ShipWork, b: Box) => { w.list.splice(w.list.indexOf(b.id), 1); w.sent.push(b.id); b.due = true; };
function railWork(ctx: Ctx, s: TerminalState, v: Vehicle): boolean {
  if (s.veh.filter((o) => o.job === 'rail').length >= 7) return false; const free = tickets(s, v);
  for (const t of s.trains.filter((o) => o.phase === 'work').sort((a, b) => a.leave - b.leave)) {
    const id = t.bring.find((i) => !s.boxes[i]!.due); if (id !== undefined && free(RAIL_STRIP, wagonX(s.boxes[id]!.at[2] as number)) < Infinity) { const b = s.boxes[id]!, x = wagonX(b.at[2] as number) + slotX(b.at[3] as number, b.size); b.due = true; v.job = 'rail'; v.todo = []; send(v, { k: 'strip', strip: RAIL_STRIP, x, put: [], get: [id] }); return true; }
    if (ctx.time > t.leave - 2700) continue; const e = t.take.find(([i, w, k]) => { const b = s.boxes[i]; return b && !b.due && b.at[0] === 'yard' && b.cus === 'ok' && !t.cells[w]![k] && (b.size === 20 || !t.cells[w]![k + 1]) && free(...stripOf(b)) < Infinity && free(RAIL_STRIP, wagonX(w)) < Infinity; }); if (!e) continue; const [i, w, k] = e, b = s.boxes[i]!, [strip, x] = stripOf(b); b.due = true; t.cells[w]![k] = -i; if (b.size === 40) t.cells[w]![k + 1] = -i; v.job = 'rail'; v.todo = [{ k: 'strip', strip: RAIL_STRIP, x: wagonX(w) + slotX(k, b.size), put: [i], get: [] }]; send(v, { k: 'strip', strip, x, put: [], get: [i] }); return true;
  } return false;
}
/** Next stop for a tractor. False means that it must wait where it is. */
export function tractorNext(ctx: Ctx, s: TerminalState, v: Vehicle): boolean {
  if (v.todo[0]?.k === 'quay' && !laneFree(s, s.cranes[v.todo[0].crane]!)) return false; const next = v.todo.shift(); if (next) { send(v, next); return true; }
  if (onLane(v)) { const t = toYard(s, v, ctx.time - v.since > 400); if (!t) { if (v.why !== 'noslot') v.why = 'full'; return false; } if (v.job === 'load') { for (const id of new Set(v.load.filter(Boolean))) { const w = s.ships[v.ship]; if (!w) continue; w.sent.splice(w.sent.indexOf(id), 1); const b = s.boxes[id]!, big = b.size === 40, slots = w.bays.reduce((a, q) => a + q.load.filter((x) => wants40(x) === big).length, 0), rest = [...w.list, ...w.sent].filter((i) => (s.boxes[i]!.size === 40) === big).length; if (slots > rest) { w.list.push(id); delete b.due; } else { w.left.push(id); rebook(ctx, s, b); s.log.shut++; } } } v.why = ''; v.job = v.job === 'load' ? 'dis' : v.job; send(v, t[0]!); v.todo = t.slice(1); return true; }
  v.job = 'idle'; v.crane = -1; v.ship = ''; v.why = ''; if (tractorWork(ctx, s, v)) return true; if (v.stop.k === 'park') return true;
  const l = [0, 1, 2, 3].map((k) => ({ k, n: s.veh.filter((o) => o.stop.k === 'park' && o.stop.lane === k).length })).sort((a, b) => a.n - b.n || a.k - b.k)[0]!; send(v, { k: 'park', lane: l.k }); return true;
}
export const parkY = (n: number) => PARK.head + n * 20;
