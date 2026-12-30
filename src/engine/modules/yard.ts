import { clamp, cos, sin } from '../core/math';
import { refuse, type Ctx, type Module } from '../core/module';
import type { Upcoming } from '../core/types';
import type { Call, CallsState } from '../marine/types';
import { ends } from '../marine/plan';
import { PARAMS } from '@/seed/params';
import { subOfCrane, subOfReefer } from '@/seed/power';
import { RAIN } from '@/seed/safety';
import { GATE, LIMITS, PARK, TRADE_MIX as MIX, VEHICLE } from '@/seed/terminal';
import { makeCranes, matchCranes, onLane, onRoad, stepGantry, stepSts, workAt } from '../terminal/cranes';
import { books, calls, gate, hourOf, importPlan, leave, makeBox, openHour, parkY, planTrains, planTrucks, rebook, tractorNext, tractorWork, train, tranship, truckNext, vehicle } from '../terminal/land';
import { mayPull, onWay, planOf, traffic } from '../terminal/roads';
import { CAPACITY, anywhere, choose, place } from '../terminal/slots';
import { bays, buildShip, cell, forecast, planLoad, tiersOf, unsafe, wants40, weigh } from '../terminal/stow';
import type { Box, Crane, ShipWork, TerminalState, Vehicle } from '../terminal/types';

export type { Box, BoxType, Flow, Place } from '../terminal/types';
export type YardState = TerminalState;
export { AREA } from '../terminal/slots';
const HOUR = 3600, DAY = 86400;
const callsOf = (ctx: Ctx) => ctx.peek<CallsState>('calls')!;
const at = (b: Box, ctx: Ctx, days: number) => { b.arrived = Math.round(ctx.time - days * DAY); };

/** The yard on a normal day: what the last days brought and what the next ships will take. */
function firstYard(ctx: Ctx, s: TerminalState) {
  const r = ctx.rng('yard'), now = ctx.time, list: Box[] = [], add = (o: Parameters<typeof makeBox>[3], days: number) => { const b = makeBox(ctx, s, r, o); at(b, ctx, days); list.push(b); return b; };
  for (const c of calls(ctx)) {
    const k = s.books[c.id]; if (!k || c.moor) continue; const left = (c.eta - now) / DAY; if (left > 6) continue; const f = clamp((6 - left) / 5.5, 0, 1), size = () => (r.chance(MIX.forty) ? 40 : 20) as 20 | 40;
    const n = Math.round(k.land * f); for (let i = 0; i < n; i++) { const z = size(), rail = i < n * MIX.rail; k.booked++; if (rail) k.got++; add({ size: z, flow: 'export', by: 'ship', call: c.id, out: c.eta, ...(z === 40 && r.chance(MIX.reefer * 1.6) ? { type: 'reefer' } : {}), ...(r.chance(0.004) ? { vgm: false } : {}) }, r.range(0.05, Math.max(0.1, 6 - Math.max(0.5, left)))); }
    const m = Math.round((k.load - k.land) * clamp((7 - left) / 6, 0, 1)); for (let i = 0; i < m; i++) { const z = size(); k.tranship++; add({ size: z, flow: 'tranship', by: 'ship', call: c.id, out: c.eta, ...(z === 40 && r.chance(MIX.reefer * 1.4) ? { type: 'reefer' } : {}) }, r.range(0.2, 6)); }
  }
  const perHour = (690 * 1.02) / 24; for (let h = 1; h < 13 * 24; h++) for (let i = 0; i < perHour; i++) { const from = now - h * HOUR; s.next += 1; const b = makeBox(ctx, s, r, { size: r.chance(MIX.forty) ? 40 : 20, flow: 'import' }); if (b.size === 40 && b.type === 'dry' && r.chance(MIX.reefer * 1.6)) { b.type = 'reefer'; b.set = -18; b.temp = -17.8; b.off = 0; } b.by = r.chance(MIX.rail) ? 'rail' : 'truck'; const dwell = 4 * (0.35 + 0.35 * r.exp(1) + 0.35 * r.exp(1)); b.out = b.by === 'truck' ? openHour(r, from + clamp(dwell, 0.8, 13) * DAY) : from + clamp(dwell, 0.8, 13) * 0.7 * DAY; b.arrived = from; if (b.out <= now + 600) { delete s.boxes[b.id]; continue; } if (h < 26 && b.type !== 'empty') { b.cus = 'wait'; ctx.after(r.range(1, 26 - h) * HOUR, 'yard', 'customs', b.id); } if (r.chance(MIX.select) && b.by === 'truck') b.port += '*'; list.push(b); }
  for (let i = 0; i < 700; i++) { const b = add({ size: r.chance(0.6) ? 40 : 20, flow: 'import', type: 'empty' }, r.range(3, 25)); b.out = openHour(r, now + r.range(0.5, 21) * DAY); }
  for (let i = 0; i < 26; i++) { const b = add({ size: 40, flow: 'import', type: 'oog' }, r.range(1, 9)); b.out = openHour(r, now + r.range(0.4, 9) * DAY); }
  // Heavy ones first, and those that leave last first, so that they stand at the bottom.
  const goal = ctx.scenario?.setup.dens; if (goal) { let teu = list.reduce((a, b) => a + b.size / 20, 0); while (teu < (Math.min(92, goal) / 100) * CAPACITY) { const b = add({ size: r.chance(0.62) ? 40 : 20, flow: 'import', ...(r.chance(0.25) ? { type: 'empty' as const } : {}) }, r.range(4, 16)); b.out = openHour(r, now + r.range(0.3, 12) * DAY); teu += b.size / 20; } }
  list.sort((a, b) => Math.round(b.weight / 8) - Math.round(a.weight / 8) || b.out - a.out || a.id - b.id); for (const b of list) { const t = choose(s, b, () => 0, undefined, undefined, undefined, undefined, () => r.range(0, 9)) ?? (goal ? anywhere(s, b, 0.85) : null); if (!t) { delete s.boxes[b.id]; continue; } place(s, b, t[0], t[1], t[2]); }
}
/** Cargo of a ship that is on its way in, or already at the quay at the start of a run. */
function openShip(ctx: Ctx, s: TerminalState, c: Call) {
  const r = ctx.rng('ships'), k = s.books[c.id] ?? { load: Math.round(c.work / 2), land: 0, booked: 0, tranship: 0, got: 0, empties: 0 };
  const { work, boxes } = buildShip(c, r, (size, deck, tier) => makeBox(ctx, s, r, { size, flow: 'import', type: size === 40 && deck && tier < 2 && r.chance(0.32) ? 'reefer' : r.chance(MIX.empty * 0.45) ? 'empty' : deck && r.chance(0.03) ? 'dg' : 'dry' }), k.load);
  const land = Math.max(c.start, ctx.time); for (const b of boxes) { const to = r.chance(MIX.tranship * 1.08) && b.type !== 'empty' ? tranship(ctx, s, r, c.id, land) : null; if (to) { b.flow = 'tranship'; b.by = 'ship'; b.call = to; b.out = calls(ctx).find((q) => q.id === to)!.eta; s.books[to]!.tranship++; b.cus = 'ok'; } else importPlan(ctx, s, r, b, land + c.dur / 3); }
  s.log.inShip += boxes.length; s.ships[c.id] = work; return work;
}
/** A ship that was already working when the run began: part of its cargo is done. */
function progress(ctx: Ctx, s: TerminalState, w: ShipWork, part: number) {
  const r = ctx.rng('ships'); w.list = []; const n = Math.round(w.nLoad); const fake: Box[] = []; for (let i = 0; i < n; i++) fake.push(makeBox(ctx, s, r, { size: r.chance(MIX.forty) ? 40 : 20, flow: 'export', by: 'ship', call: w.call, out: ctx.time })); w.list = fake.map((x) => x.id); planLoad(w, s.boxes);
  const goal = part * (w.nDis + w.nLoad); let n0 = 0; const gone = (id: number) => { if (s.boxes[id]) { delete s.boxes[id]; s.log.inShip--; } }; const heavy = (i: number, two: boolean) => { const v = -(Math.round(r.range(9, 26)) * 10 + r.int(0, 7)); w.cells[i] = v; if (two) w.cells[i + 1] = v; };
  for (const q of w.bays) { if (n0 >= goal) break; for (const i of q.dis) { const id = w.cells[i]!; if (id < 100) continue; if (w.cells[i + 1] === id) w.cells[i + 1] = 0; w.cells[i] = 0; gone(id); w.did++; n0++; } q.dis = []; q.open = []; q.close = []; if (n0 + q.load.length <= goal + 40) { for (const x of q.load) heavy(x % 100000, wants40(x)); w.loaded += q.load.length; n0 += q.load.length; q.load = []; } }
  for (const x of fake) delete s.boxes[x.id]; const still = w.nLoad - w.loaded; w.list = [];
  // The rest of its export cargo stands in the yard.
  for (let i = 0; i < still; i++) { const b2 = makeBox(ctx, s, r, { size: r.chance(MIX.forty) ? 40 : 20, flow: 'export', by: 'ship', call: w.call, out: ctx.time }); at(b2, ctx, r.range(0.8, 5)); w.list.push(b2.id); } w.list = w.list.filter((id) => { const x = s.boxes[id]!, t = choose(s, x, () => 0); if (!t) { delete s.boxes[id]; return false; } return place(s, x, t[0], t[1], t[2]); });
  const done = w.bays.filter((q) => !q.dis.length && !q.load.length); for (const q of done) q.done = true; const keep = w.loaded; relist(s, w); w.nLoad = keep + w.bays.reduce((a, q) => a + q.load.length, 0);
}
/** Slots for the present loading list in the bays that are not finished. */
function relist(s: TerminalState, w: ShipWork) {
  const b = bays(w.kind), save = w.bays, open = save.filter((q) => !q.done); if (!open.length) { w.list = []; return; } // a bay whose old cargo has gone offers its empty slots
  for (const q of open) if (!q.dis.length) for (let ro = 0; ro < b.rows; ro++) for (let t = 0; t < tiersOf(b); t++) { const i = cell(b, q.b, ro, t, 0); if (w.cells[i] === 0 && w.cells[i + 1] === 0 && (t === 0 || w.cells[i - 2] !== 0 || q.dis.includes(i - 2)) && (t !== b.hold)) q.dis.push(i); }
  const ghost = new Map(open.map((q) => [q, q.dis.filter((i) => w.cells[i] === 0)])); w.bays = open; const { short } = planLoad(w, s.boxes); w.bays = save; for (const [q, l] of ghost) q.dis = q.dis.filter((i) => !l.includes(i)); w.nLoad = open.reduce((a, q) => a + q.load.length, 0); return void short;
}
/** The loading list is closed when the ship is fast. Containers without a verified weight stay behind. */
function closeList(ctx: Ctx, s: TerminalState, w: ShipWork) {
  w.list = []; for (const id in s.boxes) { const b = s.boxes[id]!; if (b.call !== w.call || (b.flow === 'import') || b.due) continue; if (b.at[0] === 'yard' && b.vgm) w.list.push(b.id); else if (!b.vgm) { w.left.push(b.id); s.log.shut++; ctx.emit('box.noWeight', 'BOX-' + b.id, { ship: w.ship, call: w.call }); rebook(ctx, s, b); } }
  const { short } = planLoad(w, s.boxes); if (short > 0) { const n40 = w.bays.reduce((a, q) => a + q.load.filter(wants40).length, 0), n20 = w.bays.reduce((a, q) => a + q.load.length, 0) - n40; let c40 = 0, c20 = 0; w.list = w.list.filter((id) => { const b = s.boxes[id]!, ok = b.size === 40 ? c40++ < n40 : c20++ < n20; if (!ok) { w.left.push(id); s.log.shut++; rebook(ctx, s, b); } return ok; }); }
  w.gmEnd = forecast(w, s.boxes, w.order); w.ready = true; w.begun = ctx.time;
}
/** Gives cranes to the ships at the quay. Cranes stay in order along the rail. */
function assign(ctx: Ctx, s: TerminalState) {
  const sts = s.cranes.filter((c) => c.kind === 'sts'), ships = Object.values(s.ships).filter((w) => w.ready && w.bays.some((q) => !q.done)).sort((a, b) => a.x - b.x), cs = callsOf(ctx).calls;
  for (const c of sts) { if (c.call && !ships.some((w) => w.call === c.call) && !c.lift) { c.call = null; c.bay = -1; } if (c.call && c.state === 'service' && !c.lift) free(s, c); }
  ships.forEach((w, i) => {
    const call = cs.find((q) => q.id === w.call), open = w.bays.filter((q) => !q.done).length, few = Math.round(2 * ctx.fault('staff.short', 'PORT')) /* no people for every crane */; const want = Math.min(few && call?.cranes ? Math.max(1, call.cranes - few) : call?.cranes ?? 0, open), have = sts.filter((c) => c.call === w.call); if (have.length > want) { const x = have.find((c) => !c.lift && c.bay < 0) ?? (want === 0 ? null : have.find((c) => !c.lift)); if (x && !(x.event > 0)) free(s, x); return; } if (have.length >= want) return;
    const lo = Math.max(-1, ...ships.slice(0, i).flatMap((o) => sts.filter((c) => c.call === o.call).map((c) => c.row))), hi = Math.min(6, ...ships.slice(i + 1).flatMap((o) => sts.filter((c) => c.call === o.call).map((c) => c.row)));
    const ok = sts.filter((c) => !c.call && c.row > lo && c.row < hi && c.state !== 'fault' && c.state !== 'service' && !c.pinned && !c.halt && (!have.length || have.some((h) => Math.abs(h.row - c.row) === 1))).sort((a, b) => Math.abs(a.x - w.x) - Math.abs(b.x - w.x) || a.row - b.row); if (ok[0]) { ok[0].call = w.call; ok[0].bay = -1; }
  });
}
function free(s: TerminalState, c: Crane) { const w = c.call ? s.ships[c.call] : undefined; if (w && c.bay >= 0) { const q = workAt(w, c.bay); if (q) q.crane = -1; } c.call = null; c.bay = -1; c.shift = -1; c.event = 0; }

function shipsStep(ctx: Ctx, s: TerminalState) {
  const list = calls(ctx);
  for (const c of list) {
    const w = s.ships[c.id]; if (!w) { if (c.body && ['channel', 'turning', 'berthing', 'alongside', 'working'].includes(c.status)) openShip(ctx, s, c); continue; } w.x = c.x;
    if (!w.ready && c.status === 'working') { closeList(ctx, s, w); ctx.emit('cargo.start', c.ship, { call: c.id, dis: w.nDis, load: w.nLoad }, c.event || undefined); }
    if (w.ready && ctx.time % 30 === 0) { weigh(w, s.boxes, 30); if (w.stopped) w.ballast += 30 * 0.00012; /* water into the double bottom, 0.4 m of stability an hour */ if (ctx.time % 300 === 0) { w.gmEnd = forecast(w, s.boxes, w.order); const bad = unsafe(w.gm); if (bad && !w.stopped) { w.stopped = 'gm'; ctx.emit('cargo.gm', c.ship, { gm: Math.round(w.gm * 100) / 100 }); } else if (w.gm > LIMITS.gm + 0.2) w.stopped = null; } }
  }
  for (const id in s.ships) { const c = list.find((q) => q.id === id); if (c && !['outbound', 'departed'].includes(c.status)) continue; const w = s.ships[id]!; if (w.ready) { w.ready = false; for (const k in s.boxes) { const b = s.boxes[k]!; if (b.call === id && b.at[0] !== 'ship') { w.left.push(b.id); rebook(ctx, s, b); } } } if (c && c.status === 'outbound' && c.body && c.body.y > -12000) continue; for (const k in s.boxes) if (s.boxes[k]!.at[0] === 'ship' && s.boxes[k]!.at[1] === id) { delete s.boxes[k]; s.log.outShip++; } delete s.ships[id]; }
}
/** Temperature of refrigerated containers. A good one warms very slowly without power. */
function reefers(ctx: Ctx, s: TerminalState, dt: number) {
  const air = ctx.num('env.temp', 28), power = [0, 1, 2].map((k) => ctx.flag(`pwr.${subOfReefer(k)}.essential`, true)); const wet = [0, 1, 2].map((c) => ctx.num(`flood.${c}`) > 0), soak = wet.includes(true) ? ctx.causeOf(`flood.${wet.indexOf(true)}`) : undefined; let hot = 0, off = 0;
  for (const id in s.boxes) { const b = s.boxes[id]!; if (b.type !== 'reefer') continue; const on = b.at[0] === 'ship' || (b.at[0] === 'yard' && power[b.at[1] % 3] && !wet[b.at[1] % 3] && !ctx.fault('reefer.power', `BLK-F${(b.at[1] % 3) + 1}`)); const set = b.set!; let T = b.temp!; if (on) { T += clamp(set + 0.2 - T, -dt * 0.00022, dt * 0.00022); b.off = 0; } else { T += ((air - T) * dt) / (150 * HOUR); b.off = (b.off ?? 0) + dt; if (b.at[0] === 'yard') off++; } b.temp = T; b.hot = T > set + LIMITS.unplugged; if (b.hot && b.at[0] === 'yard') hot++; }
  ctx.point('YRD.RFOFF', off, 'good', soak ?? ctx.faultEvent('reefer.power', 'BLK-F1') ?? ctx.faultEvent('reefer.power', 'BLK-F2') ?? ctx.faultEvent('reefer.power', 'BLK-F3') ?? (power.includes(false) ? ctx.causeOf(power[0] ? 'pwr.SS-4.essential' : 'pwr.SS-3.essential') : undefined)); ctx.point('YRD.RFHOT', hot, 'good', soak ?? ctx.faultEvent('reefer.power', 'BLK-F1') ?? ctx.faultEvent('reefer.power', 'BLK-F2') ?? ctx.faultEvent('reefer.power', 'BLK-F3') ?? (power.includes(false) ? ctx.causeOf(power[0] ? 'pwr.SS-4.essential' : 'pwr.SS-3.essential') : undefined)); ctx.set('load.reefer', s.plugs - off);
}
const CREW = 2400;
export const yard: Module<TerminalState> = {
  id: 'yard', period: 1,
  create(ctx) {
    const r = ctx.rng('yard'), s: TerminalState = {
      boxes: {}, next: 200000 + r.int(0, 5000), teu: 0, plugs: 0, ships: {}, books: {}, cranes: makeCranes(), veh: [], nodes: {}, ask: {}, nextVeh: 101, trains: [], nextTrain: 1, crossing: { closed: false, until: 0, closes: 0 },
      gate: { open: 6, out: 6, quota: 110, extended: false, hour: -1, plan: [], carry: 0, visits: [], lanes: Array.from({ length: GATE.entry.n + GATE.exit.n }, () => ({ veh: null, done: 0 })), staff: 6, turned: 0 },
      rail: { priority: true }, customs: { auto: true, seen: 0 }, shut: [], leak: null, stuck: 0, warm: 0, track: null, log: { start: 0, inShip: 0, outShip: 0, inTruck: 0, outTruck: 0, inTrain: 0, outTrain: 0, lifts: 0, shifts: 0, quay: 0, twins: 0, shut: 0, loops: 0, maxWait: 0, waved: 0, wrong: 0 },
    };
    for (let i = 0; i < VEHICLE.tractors; i++) { const l = i % PARK.lanes, n = Math.floor(i / PARK.lanes), v = vehicle(`TT-${i + 1}`, 'tractor', PARK.x(l), parkY(n)); v.stop = { k: 'park', lane: l }; v.way = [[v.x, v.y], [v.x, PARK.head]]; if (n === 0) { v.way = [[v.x, v.y + 1], [v.x, PARK.head]]; v.s = 1; v.here = true; } s.veh.push(v); }
    books(ctx, s); firstYard(ctx, s); const now = ctx.time;
    for (const c of calls(ctx)) if (c.moor) { const w = openShip(ctx, s, c); progress(ctx, s, w, clamp((now - c.start - HOUR) / (c.dur - 2 * HOUR), 0.02, 0.92)); w.ready = true; w.begun = now; delete s.books[c.id]; weigh(w, s.boxes, 100000); w.T0 = w.T = c.T; w.w0 = w.w; }
    s.log.start = Object.keys(s.boxes).length - s.log.inShip; planTrains(ctx, s); if (now % HOUR) { planTrucks(ctx, s); s.gate.plan = s.gate.plan.filter((e) => { e.at -= HOUR - (HOUR - (now % HOUR)); return e.at > now - 60; }); } publish(ctx, s); return s;
  },
  step(ctx, s) {
    const now = ctx.time;
    if (now % HOUR === 0) { books(ctx, s); planTrains(ctx, s); planTrucks(ctx, s); s.gate.visits = s.gate.visits.filter((v) => v[0] > now - 2 * HOUR); for (const c of s.cranes) c.moves = c.moves.filter((t) => t > now - HOUR); }
    if (now % 10 === 0) shipsStep(ctx, s); if (now % 30 === 0) { assign(ctx, s); leakStep(ctx, s); closed(ctx, s); }
    const tide = ctx.num('env.tide'); const serve = (v: TerminalState['veh'][number]) => { v.served = true; };
    for (const c of s.cranes) if (c.kind === 'sts') stepSts(ctx, s, c, tide, serve, serve); else stepGantry(ctx, s, c, serve);
    if (now % 30 === 0) for (const c of s.cranes) if (c.kind === 'sts' && !c.lift && (!c.call || c.state === 'blocked')) for (const v of s.veh) if (v.here && v.stop.k === 'quay' && v.stop.crane === c.row && now - v.since > 60) { if (onLane(v)) v.why = 'noslot'; v.served = true; } // other cranes can use them
    if (now % 2 === 0) matchCranes(ctx, s);
    gate(ctx, s); for (const t of s.trains) if (t.phase !== 'gone') train(ctx, s, t);
    for (let i = 0; i < s.veh.length; i++) {
      const v = s.veh[i]!; if (!v.here) continue; if (v.stop.k === 'leave') { leave(s, v); i--; continue; }
      if (v.k === 'tractor' && v.stop.k === 'park' && v.job === 'idle' && now % 8 === i % 8) { if (tractorWork(ctx, s, v)) continue; } if (!v.served || !mayPull(s, v)) continue;
      if (v.why && now % 30) continue; if (v.k === 'truck') { truckNext(s, v); v.served = false; } else if (tractorNext(ctx, s, v)) v.served = false;
    }
    if (s.track && now % 5 === 0) follow(ctx, s); traffic(s, now, (c, row) => (c === 1 || c === 2) && onRoad(s, c, row));
    if (now % 300 === 0 || ctx.reading('YRD.RFOFF') === undefined) reefers(ctx, s, 300); if (now % 10 === 0) publish(ctx, s);
  },
  onItem(ctx, s, it) {
    if (it.kind === 'customs') { const b = s.boxes[Number(it.data)]; if (!b) return; if (ctx.fault('customs.system', 'CUSTOMS') || !ctx.flag('it.pcs', true)) { ctx.after(900, 'yard', 'customs', b.id); return; } if (b.cus === 'wait' || b.cus === 'hold') { b.cus = 'ok'; if (b.by === 'truck' && b.out < ctx.time + 1800) b.out = ctx.time + 1800; } }
  },
  commands: {
    crane(ctx, s, cmd, event) { // stop, go, boom up, boom down, pin, unpin
      const c = s.cranes.find((q) => q.id === cmd.target); if (!c) return refuse('refuse.noAsset', { asset: cmd.target }); const v = String(cmd.value), gust = ctx.num('env.gust');
      if (v === 'stop') { c.halt = true; } else if (v === 'go') { if (c.state === 'stuck') return refuse('refuse.stuck'); if (gust > PARAMS.limits.craneStop) return refuse('refuse.wind', { v: Math.round(gust), max: PARAMS.limits.craneStop }); if (c.pinned) return refuse('refuse.pinned'); c.halt = false; c.wantBoom = null; }
      else if (c.kind !== 'sts') return refuse('refuse.notSts'); else if (v === 'up') { if (c.lift) return refuse('refuse.loadUp'); c.wantBoom = 1; c.halt = false; } else if (v === 'down') { if (c.pinned) return refuse('refuse.pinned'); if (gust > PARAMS.limits.craneStop) return refuse('refuse.wind', { v: Math.round(gust), max: PARAMS.limits.craneStop }); c.wantBoom = null; }
      else if (v === 'pin') { if (c.lift) return refuse('refuse.loadUp'); c.pinned = true; } else if (v === 'unpin') { if (gust > PARAMS.limits.craneStop) return refuse('refuse.wind', { v: Math.round(gust), max: PARAMS.limits.craneStop }); c.pinned = false; } else return refuse('refuse.unknown', { action: cmd.action }); c.event = 0; event();
    },
    move(ctx, s, cmd, event) { const c = s.cranes.find((q) => q.id === cmd.target); if (!c || c.kind !== 'sts') return refuse('refuse.notSts'); if (c.call) return refuse('refuse.busy'); if (c.pinned) return refuse('refuse.pinned'); const x = Number(cmd.value), a = s.cranes[c.row - 1], b = s.cranes[c.row + 1]; if ((a && x < a.x + 28) || (b?.kind === 'sts' && x > b.x - 28)) return refuse('refuse.near', { min: Math.round((a?.x ?? -22) + 28), max: Math.round((b?.kind === 'sts' ? b.x : 822) - 28) }); if (!(x >= 6 && x <= 794)) return refuse('refuse.range', { min: 6, max: 794 }); c.goal = x; event(); void ctx; },
    order(ctx, s, cmd, event) { // which containers go into the hold
      const w = Object.values(s.ships).find((q) => q.call === cmd.target || q.ship === cmd.target); if (!w) return refuse('refuse.noShip'); const o = cmd.value === 'heavyHigh' ? 'heavyHigh' : 'heavyLow', gm = forecast(w, s.boxes, o); if (gm < LIMITS.plan) return refuse('refuse.gm', { gm: Math.round(gm * 100) / 100, min: LIMITS.plan }); w.order = o; w.gmEnd = gm; event(); void ctx;
    },
    recover(ctx, s, cmd, event) { // a stuck spreader: stop, clear the area, hold the load, release by hand, test
      const c = s.cranes.find((q) => q.id === cmd.target), n = ['stop', 'clear', 'secure', 'release', 'test'].indexOf(String(cmd.value)); if (!c || c.state !== 'stuck') return refuse('refuse.notStuck'); if (n < 0) return refuse('refuse.unknown', { action: cmd.action }); if (n < s.stuck) return refuse('refuse.doneAlready'); if (n > s.stuck) return refuse('refuse.order.' + ['stop', 'clear', 'secure', 'release', 'test'][s.stuck]!); if (n === 4 && ctx.fault('sts.spreader', c.id)) return refuse('refuse.faultStays'); event(); s.stuck++; if (s.stuck === 5) { c.state = 'work'; s.stuck = 0; }
    },
    lanes(_ctx, s, cmd, event) { const n = Math.round(Number(cmd.value)); if (!(n >= 1 && n <= 8)) return refuse('refuse.range', { min: 1, max: 8 }); s.gate.open = n; event(); },
    quota(_ctx, s, cmd, event) { const n = Math.round(Number(cmd.value)); if (!(n >= 0 && n <= 160)) return refuse('refuse.range', { min: 0, max: 160 }); s.gate.quota = n; event(); },
    hours(_ctx, s, cmd, event) { s.gate.extended = cmd.value === true || cmd.value === 'night'; event(); },
    divert(ctx, s, cmd, event) { // import containers that wait for a train leave by truck
      const r = ctx.rng('rail'), max = clamp(Math.round(Number(cmd.value)) || 100, 1, 200); let n = 0; for (const id in s.boxes) { const b = s.boxes[id]!; if (n >= max) break; if (b.flow === 'import' && b.by === 'rail' && b.at[0] === 'yard' && !b.due && !s.trains.some((t) => t.take.some(([q]) => q === b.id))) { b.by = 'truck'; b.out = ctx.time + Math.round(r.range(1, 14) * HOUR); n++; } } if (!n) return refuse('refuse.noBox'); event();
    },
    train(_ctx, s, cmd, event) { s.rail.priority = cmd.value !== false && cmd.value !== 'trucks'; event(); },
    weigh(_ctx, s, cmd, event) { const b = s.boxes[cmd.target.replace('BOX-', '')]; if (!b) return refuse('refuse.noBox'); if (b.vgm) return refuse('refuse.doneAlready'); b.vgm = true; event(); },
    release(ctx, s, cmd, event) { const b = s.boxes[cmd.target.replace('BOX-', '')]; if (!b) return refuse('refuse.noBox'); if (ctx.fault('customs.system', 'CUSTOMS')) return refuse('refuse.customsDown'); if (b.cus !== 'hold') return refuse('refuse.notHeld'); b.cus = 'ok'; if (b.out < ctx.time) b.out = ctx.time + 1800; event(); },
    track(ctx, s, cmd, event) { // follow one container through the port
      if (cmd.value === 'stop') { s.track = null; event(); return; } let b: Box | undefined = s.boxes[cmd.target.replace('BOX-', '')];
      if (cmd.value === 'next') { const land = new Set(Object.values(s.ships).filter((w) => w.ready).flatMap((w) => w.bays.flatMap((q) => q.dis.slice(0, 40).map((i) => w.cells[i]!)))); b = [...land].map((i) => s.boxes[i]!).filter((x) => x && x.flow === 'import' && x.cus !== 'hold').sort((x, y) => x.out - y.out || x.id - y.id)[0]; }
      if (!b) return refuse('refuse.noBox'); s.track = { id: b.id, label: { line: b.line, size: b.size, by: b.by, flow: b.flow, type: b.type }, steps: [], gone: false }; follow(ctx, s); event();
    },
    leak(ctx, s, _cmd, event) { if (!s.leak || s.leak.done) return refuse('refuse.noLeak'); if (s.leak.team) return refuse('refuse.doneAlready'); s.leak.team = ctx.time; event(); },
  },
  upcoming(ctx, s): Upcoming[] { const t = s.trains.filter((q) => q.phase === 'due').sort((a, b) => a.due - b.due)[0]; void ctx; return t ? [{ at: t.due, kind: 'train', asset: t.id, label: t.id }] : []; },
  view: (ctx, s) => view(ctx, s),
};
/** A leak closes the blocks around it. Water on the ground closes a column of blocks for the machines. */
function closed(ctx: Ctx, s: TerminalState) {
  const l: number[] = ctx.flag('safe.dg') ? [18, 21] : []; if (s.fallen && !s.fallen.done) l.push(s.fallen.block); for (const c of [0, 1, 2]) if (ctx.num(`flood.${c}`) > (s.shut.includes(c) ? RAIN.stop * 0.6 : RAIN.stop)) for (let r = 0; r < 8; r++) l.push(r * 3 + c); if (l.join() !== s.shut.join()) { ctx.emit(l.length ? 'yard.shut' : 'yard.open', 'YARD', { n: new Set(l).size }, (s.fallen && !s.fallen.done ? s.fallen.event : undefined) ?? ctx.causeOf('safe.dg') ?? ctx.causeOf('flood.0') ?? ctx.causeOf('flood.1') ?? ctx.causeOf('flood.2')); s.shut = [...new Set(l)]; }
  ctx.set('safe.moving.Z-DG', s.cranes.some((c) => c.kind === 'rtg' && c.lift && (c.row === 6 || c.row === 7) && c.x < 262)); const id = ctx.get('safe.ship'); ctx.set('safe.moving.Z-SHIP', !!id && s.cranes.some((c) => c.kind === 'sts' && c.call === id && c.lift));
}
function fallStep(ctx: Ctx, s: TerminalState) { // a stack that has fallen: search first, then lift one container after the other
  const e = ctx.faultEvent('stack.fall', 'BLK-D2'), f = s.fallen; if (e !== undefined && f?.event !== e) { const n = 6 + ctx.rng('fall').int(0, 5); s.fallen = { at: ctx.time, event: e, block: FALL, n, left: n, done: false }; s.lost = (s.lost ?? 0) + n; ctx.emit('stack.fall', 'BLK-D2', { n }, e); return; } if (!f || f.done) return; if (e === undefined) { f.done = true; return; }
  if (ctx.num('env.gust') > PARAMS.limits.craneStop) return; if (ctx.time - f.at > 2400 && ctx.time % 900 === 0 && f.left > 0) f.left--; if (f.left <= 0) { f.done = true; ctx.emit('stack.clear', 'BLK-D2', { n: f.n }, e); }
}
const FALL = 3 * 3 + 1; // block D2
function leakStep(ctx: Ctx, s: TerminalState) { fallStep(ctx, s); const f = ctx.fault('dg.leak', 'BLK-H1'); if (f && !s.leak) s.leak = { since: ctx.time, team: 0, done: false }; if (!f && s.leak) s.leak = null; if (s.leak && !s.leak.team && ctx.flag('safe.dgTeam')) s.leak.team = ctx.time; if (s.leak?.team && !s.leak.done && ctx.time > s.leak.team + CREW) { s.leak.done = true; ctx.emit('leak.done', 'BLK-H1', {}, ctx.faultEvent('dg.leak', 'BLK-H1')); } }

/** Writes down each new place of the container that somebody follows. */
function follow(ctx: Ctx, s: TerminalState) {
  const k = s.track; if (!k || k.gone) return; const b = s.boxes[k.id], last = k.steps.at(-1); if (!b) { k.gone = true; k.steps.push([ctx.time, 'gone', last?.[1] === 'ship' ? 'ship' : last?.[1] === 'train' ? 'rail' : 'truck']); return; } k.label.by = b.by;
  const p = b.at, d = p[0] === 'yard' ? `${p[1]}.${p[2]}.${p[3]}.${p[4]}` : p[0] === 'ship' ? s.ships[p[1]]?.ship ?? p[1] : p[1]; if (last && last[1] === p[0] && last[2] === d) return; k.steps.push([ctx.time, p[0], d]); if (k.steps.length > 60) k.steps.splice(1, 1);
}
const rate = (c: Crane, now: number) => c.moves.reduce((a, t) => a + (t > now - HOUR ? 1 : 0), 0);
function publish(ctx: Ctx, s: TerminalState) {
  const now = ctx.time, wind = ctx.causeOf('env.cause'); let n = 0, sum = 0; const sts = s.cranes.filter((c) => c.kind === 'sts');
  for (const c of sts) { const m = rate(c, now); if (c.call) { n++; sum += m; } ctx.point(`${c.id}.MPH`, m); ctx.point(`${c.id}.STATE`, 'crane.' + c.state, 'good', ctx.faultEvent('sts.trip', c.id) ?? ctx.faultEvent('sts.spreader', c.id) ?? ctx.faultEvent('crane.fail', c.id) ?? (c.state === 'wind' ? wind : c.state === 'power' ? ctx.causeOf(`pwr.${subOfCrane('sts', c.row + 1, c.row)}.normal`) : undefined)); ctx.point(`${c.id}.LOAD`, c.boxes.length && c.phase >= 4 ? c.boxes.reduce((a, id) => a + (s.boxes[id]?.weight ?? 0), 11) : c.lift?.kind === 'open' || c.lift?.kind === 'close' ? 24 : 0); }
  const tr = s.veh.filter((v) => v.k === 'tractor'), tk = s.veh.filter((v) => v.k === 'truck'), rtg = s.cranes.filter((c) => c.kind === 'rtg'), ships = Object.values(s.ships).filter((w) => w.ready), queue = tk.filter((v) => v.stop.k === 'wait' && v.v < 1.5 && v.x < 3000 && v.x > -2500).length + s.gate.plan.filter((e) => e.at < now).length, seen = s.gate.visits.filter((v) => v[0] > now - HOUR), worst = ships.length ? ships.reduce((a, w) => (w.gm < a.gm ? w : a)) : null;
  ctx.point('CT.CRANES', n, 'good', ctx.faultEvent('staff.short', 'PORT')); ctx.point('CT.RATE', n ? sum / n : 0, 'good', wind); ctx.point('CT.TRACT', tr.filter((v) => v.job !== 'idle').length); ctx.point('CT.TWAIT', tr.filter((v) => v.job !== 'idle' && v.here).length); ctx.point('CT.GM', worst ? worst.gm : 9.9); ctx.point('CT.LIST', ships.length ? Math.max(...ships.map((w) => Math.abs(w.heel))) : 0); ctx.point('CT.LEFT', ships.reduce((a, w) => a + w.nDis + w.nLoad - w.did - w.loaded, 0));
  ctx.point('YRD.TEU', s.teu); ctx.point('YRD.DENS', (s.teu / CAPACITY) * 100); ctx.point('YRD.PLUGS', s.plugs); ctx.point('YRD.RTG', (rtg.filter((c) => c.veh || c.lift).length / rtg.length) * 100); ctx.point('YRD.RATE', rtg.reduce((a, c) => a + rate(c, now), 0)); ctx.point('YRD.SHIFT', s.log.lifts ? (s.log.shifts / s.log.lifts) * 100 : 0); ctx.point('YRD.LEAK', !!s.leak && !s.leak.done, 'good', ctx.faultEvent('dg.leak', 'BLK-H1'));
  ctx.point('GATE.QUEUE', queue, 'good', ctx.faultEvent('gate.ocr', 'GATEHOUSE') ?? ctx.faultEvent('customs.system', 'CUSTOMS') ?? ctx.faultEvent('staff.short', 'PORT') ?? ctx.faultEvent('rail.closed', 'RAIL')); ctx.point('GATE.INSIDE', tk.filter((v) => v.stop.k !== 'wait' && v.stop.k !== 'leave').length); ctx.point('GATE.VISIT', seen.length ? seen.reduce((a, v) => a + v[1], 0) / seen.length / 60 : 0); ctx.point('GATE.HOUR', seen.length); ctx.point('GATE.LANES', s.gate.open);
  const act = s.trains.filter((t) => !['due', 'gone'].includes(t.phase)); ctx.point('RAIL.TRAINS', act.length); ctx.point('RAIL.CROSS', s.crossing.closed); ctx.point('RAIL.LATE', act.length ? Math.max(0, ...act.map((t) => (now - t.leave) / 60)) : 0, 'good', ctx.faultEvent('rail.late', 'RAIL')); if (now % 300 === 0 || ctx.reading('CUS.HELD') === undefined) { let h = 0, w = 0; for (const id in s.boxes) { const q = s.boxes[id]!.cus; if (q === 'hold') h++; else if (q === 'wait' && s.boxes[id]!.at[0] === 'yard') w++; } ctx.point('CUS.HELD', h); ctx.point('CUS.WAIT', w, 'good', ctx.faultEvent('customs.system', 'CUSTOMS')); } ctx.point('CUS.UP', !ctx.fault('customs.system', 'CUSTOMS'), 'good', ctx.faultEvent('customs.system', 'CUSTOMS'));
  ctx.set('load.cranes', sts.filter((c) => c.lift).length); ctx.set('load.rtg', rtg.filter((c) => c.lift).length); ctx.set('road.trucks', tk.length);
}
const r1 = (n: number) => Math.round(n * 10) / 10, r2 = (n: number) => Math.round(n * 100) / 100, r3 = (n: number) => Math.round(n * 1000) / 1000;
const AXLES = [7.6, 4, -6.6];
/** Front of the cab, the coupling and the rear axles, all on the vehicle's way. A drawing can bend the vehicle between them. */
function body(v: Vehicle): number[] {
  const pl = planOf(v.way), o = { x: 0, y: 0, h: 0, seg: v.seg }; return AXLES.flatMap((d) => { const q = clamp(v.s + d, 0, pl.len), more = v.s + d - q; onWay(v.way, pl, q, o); return [r2(o.x + sin(o.h) * more), r2(o.y + cos(o.h) * more)]; });
}
function view(ctx: Ctx, s: TerminalState) {
  const now = ctx.time, fill = Array<number>(24).fill(0); for (const id in s.boxes) { const b = s.boxes[id]!; if (b.at[0] === 'yard') fill[b.at[1]]! += b.size / 20; }
  return {
    fill, customs: { auto: s.customs.auto, seen: s.customs.seen }, cranes: s.cranes.map((c) => ({ id: c.id, kind: c.kind, row: c.row, x: r2(c.x), y: r2(c.y), h: r2(c.h), vy: r2(c.vy), boom: r3(c.boom), state: c.state, call: c.call, bay: c.bay, boxes: c.boxes, len: c.len, lift: c.lift ? c.lift.kind : null, phase: c.phase, cover: c.lift && c.phase >= 4 && (c.lift.kind === 'open' || c.lift.kind === 'close') ? (c.lift.from[3] as number) : -1, mph: rate(c, now), total: c.total, halt: c.halt, pinned: c.pinned, veh: c.veh, step: c.state === 'stuck' ? s.stuck : 0 })),
    veh: s.veh.map((v) => ({ id: v.id, k: v.k, x: r2(v.x), y: r2(v.y), h: r3(v.h), body: body(v), v: r1(v.v), wait: v.job === 'idle' ? 0 : Math.max(v.wait, v.here ? now - v.since : 0), load: v.load, job: v.job, stop: v.stop.k, crane: v.crane, why: v.why, here: v.here, to: v.stop.k === 'strip' ? v.stop.strip : -1 })),
    ships: Object.values(s.ships).map((w) => ({ call: w.call, ship: w.ship, kind: w.kind, x: w.x, ready: w.ready, nDis: w.nDis, nLoad: w.nLoad, did: w.did, loaded: w.loaded, T: r2(w.T), gm: r2(w.gm), gmEnd: r2(w.gmEnd), heel: r2(w.heel), trim: r2(w.trim), order: w.order, stopped: w.stopped, left: w.left.length, covers: w.covers, open: w.bays.filter((q) => q.opened > q.closed).map((q) => q.b), begun: w.begun, bays: w.bays.map((q) => ({ b: q.b, n: q.n, dis: q.dis.length, load: q.load.length, crane: q.crane, done: q.done })), end: ends(callsOf(ctx).calls.find((c) => c.id === w.call)!, now), stowed: w.did * 7919 + w.loaded })),
    trains: s.trains.filter((t) => t.phase !== 'gone').map((t) => ({ id: t.id, track: t.track, x: r2(t.x), phase: t.phase, due: t.due, leave: t.leave, bring: t.bring.length, had: t.taken, take: t.take.length, put: t.put, loco: r1(t.loco), late: Math.round(t.late / 60), n: t.cells.length })),
    crossing: s.crossing.closed, gate: { open: s.gate.open, out: s.gate.out, quota: s.gate.quota, extended: s.gate.extended, plan: s.gate.plan.length, carry: s.gate.carry, lanes: s.gate.lanes.map((l) => l.veh), hour: hourOf(now) }, rail: s.rail, shut: s.shut, leak: s.leak, fallen: s.fallen && !s.fallen.done ? { block: s.fallen.block, left: s.fallen.left, n: s.fallen.n } : null, log: s.log, track: s.track, reefers: ctx.flag('pwr.SS-3.essential', true) && ctx.flag('pwr.SS-4.essential', true), count: Object.keys(s.boxes).length,
  };
}
export type YardView = ReturnType<typeof view>;
export type CraneRow = YardView['cranes'][number];
export type VehRow = YardView['veh'][number];
export type WorkRow = YardView['ships'][number];
