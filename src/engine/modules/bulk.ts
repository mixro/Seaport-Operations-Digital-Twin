import { clamp, hypot } from '../core/math';
import { refuse, type Ctx, type Module } from '../core/module';
import type { SimTime } from '../core/types';
import { BULK as B, GRAINS, SIDING, SPOUT, type Grain } from '@/seed/terminals';
import { PARAMS as P } from '@/seed/params';
import { alongsideNow, freshJob, shipAt, type ShipJob } from '../terminal/job';
import { makeBelt, onBelt, put, roll, strip, type Belt } from '../terminal/belt';
import { clearStart, drive, lorryView, makeLorry, type Lorry } from '../terminal/lorries';

export const BELT_IDS = ['BELT-1', 'BELT-2', 'BELT-3'] as const;
type Why = 'slip' | 'align' | 'chute' | 'hot' | 'cord' | 'next' | 'power' | 'dust' | 'fire';
interface Line extends Belt { on: boolean; temp: number; off: number; /** mm beside the middle */ why: Why | null; at: SimTime; event: number }
export interface Unloader { x: number; hatch: number; phase: number; /** 0 to 1 in one cycle */ grab: number; hopper: number; moved: number; state: 'idle' | 'work' | 'move' | 'wait' | 'fault' | 'off'; clean: boolean; on: boolean; last: number[] }
export interface Silo { grain: Grain; t: number; temp: number; fan: 'auto' | 'on' | 'off'; blow: boolean }
export interface GrainTrain { id: number; grain: Grain; s: number; v: number; state: 'in' | 'load' | 'out'; loads: number[]; wagon: number; fed: number; due: SimTime }
export interface BulkState {
  job: (ShipJob & { grain: Grain; hold: number[]; full: number[] }) | null; cover: number; /** 0 open, 1 closed */ hatches: 'auto' | 'closed'; unl: Unloader[]; line: Line[]; chute: number[]; auto: boolean; want: boolean; filter: boolean; dust: number; iron: number; scale: number;
  dest: number; autoDest: boolean; from: number; silos: Silo[]; out: { truck: Belt; rail: Belt; bin: number; fed: Record<string, number>; next: number }; lorries: Lorry[]; seq: number; order: SimTime; train: GrainTrain | null; trains: number;
  sum: { start: number; landed: number; trucks: number; rail: number; loss: number; nTrucks: number; nTrains: number }; rate: number[]; cause: Record<string, number>;
}
const STORE = 12; /** The flat store comes after the twelve silos. */ const LEN: Record<Why, number> = { slip: 900, align: 900, chute: 1200, hot: 1800, cord: 600, next: 0, power: 0, dust: 600, fire: 300 };
const cap = (i: number) => (i === STORE ? B.store : B.silo), N = B.hatches;
export const stockOf = (s: BulkState) => s.silos.reduce((a, q) => a + q.t, 0);
const inside = (s: BulkState) => stockOf(s) + s.unl.reduce((a, u) => a + u.hopper + u.grab, 0) + s.line.reduce((a, b) => a + onBelt(b), 0) + s.chute.reduce((a, v) => a + v, 0) + onBelt(s.out.truck) + onBelt(s.out.rail) + s.out.bin + s.lorries.reduce((a, l) => a + l.load, 0) + (s.train?.loads.reduce((a, v) => a + v, 0) ?? 0);

export const bulk: Module<BulkState> = {
  id: 'bulk', period: 1,
  create(ctx) {
    const r = ctx.rng('bulk'), silos: Silo[] = Array.from({ length: 13 }, (_, i) => ({ grain: i === STORE ? 'soya' : GRAINS[Math.floor(i / 4)]!, t: Math.round(i === STORE ? r.range(9000, 15000) : i % 4 === 3 ? r.range(0, 900) : r.range(2500, 6200)), temp: r.range(25, 28.5), fan: 'auto', blow: false }));
    const s: BulkState = { job: null, cover: 0, hatches: 'auto', unl: [0, 1].map((i) => ({ x: [-370, -240][i]!, hatch: -1, phase: 0, grab: 0, hopper: 0, moved: 0, state: 'idle', clean: false, on: true, last: [] })), line: B.belts.map((b) => ({ ...makeBelt(b.L, B.belt.v), on: false, temp: 32, off: 4, why: null, at: 0, event: 0 })), chute: [0, 0], auto: true, want: false, filter: true, dust: 0.5, iron: 0, scale: 0,
      dest: 0, autoDest: true, from: -1, silos, out: { truck: makeBelt(145, B.belt.v), rail: makeBelt(300, B.belt.v), bin: 0, fed: {}, next: 0 }, lorries: [], seq: 0, order: ctx.time, train: null, trains: 0, sum: { start: 0, landed: 0, trucks: 0, rail: 0, loss: 0, nTrucks: 0, nTrains: 0 }, rate: [], cause: {} };
    s.sum.start = stockOf(s); return s;
  },
  step(ctx, s) { ship(ctx, s); belts(ctx, s); store(ctx, s); delivery(ctx, s); if (ctx.time % 2 === 0) publish(ctx, s); },
  commands: {
    auto(_c, s, cmd, event) { s.auto = cmd.value === true; event(); },
    /** Starts or stops the whole line. The order of the belts is always the same. */
    line(ctx, s, cmd, event) { if (s.auto) return refuse('refuse.bulkAuto'); const on = cmd.value === true; if (on) { const bad = s.line.findIndex((b) => b.why && b.why !== 'next'); if (bad >= 0) return refuse('refuse.bulkTrip', { asset: BELT_IDS[bad]! }); if (!ctx.flag('pwr.SS-2.normal', true)) return refuse('refuse.noPower'); } s.want = on; event(); },
    belt(ctx, s, cmd, event) {
      const i = BELT_IDS.indexOf(cmd.target as 'BELT-1'), b = s.line[i]; if (!b) return refuse('refuse.noAsset', { asset: cmd.target }); if (s.auto) return refuse('refuse.bulkAuto'); const on = cmd.value === true;
      if (on) { if (b.why && b.why !== 'next') return refuse('refuse.bulkTrip', { asset: cmd.target }); if (!ctx.flag('pwr.SS-2.normal', true)) return refuse('refuse.noPower'); if (!s.filter) return refuse('refuse.bulkDust'); const nx = s.line[i + 1]; if (nx && nx.v < 0.9) return refuse('refuse.bulkNext', { asset: BELT_IDS[i + 1]! }); }
      b.on = on; b.why = null; s.want = s.line.every((q) => q.on); event();
    },
    cord(ctx, s, cmd, event) { const i = BELT_IDS.indexOf(cmd.target as 'BELT-1'); if (i < 0) return refuse('refuse.noAsset', { asset: cmd.target }); trip(ctx, s, i, 'cord', event()); },
    reset(ctx, s, _cmd, event) { const bad = s.line.findIndex((b, i) => b.why && still(ctx, s, i, b.why)); if (bad >= 0) return refuse('refuse.bulkStill', { asset: BELT_IDS[bad]! }); for (const b of s.line) b.why = null; event(); },
    dest(_c, s, cmd, event) { if (cmd.value === 'auto') { s.autoDest = true; event(); return; } const i = Number(cmd.value), q = s.silos[i]; if (!q) return refuse('refuse.noAsset', { asset: cmd.target }); if (s.job && q.t > 1 && q.grain !== s.job.grain) return refuse('refuse.bulkGrain'); if (q.t >= cap(i) * 0.98) return refuse('refuse.bulkFull'); s.autoDest = false; s.dest = i; event(); },
    from(_c, s, cmd, event) { const i = Number(cmd.value); if (cmd.value !== 'auto' && !s.silos[i]) return refuse('refuse.noAsset', { asset: cmd.target }); s.from = cmd.value === 'auto' ? -1 : i; event(); },
    fan(_c, s, cmd, event) { const q = s.silos[cmd.target === 'BULKSTORE' ? STORE : Number(cmd.target.split('-')[1]) - 1]; if (!q) return refuse('refuse.noAsset', { asset: cmd.target }); const v = cmd.value; if (v !== 'auto' && v !== 'on' && v !== 'off') return refuse('refuse.unknown', { action: String(v) }); q.fan = v; event(); },
    filter(_c, s, cmd, event) { s.filter = cmd.value === true; event(); },
    hatches(_c, s, cmd, event) { s.hatches = cmd.value === 'closed' ? 'closed' : 'auto'; event(); },
    unloader(_c, s, cmd, event) { const u = s.unl[Number(cmd.target.split('-')[1]) - 1]; if (!u) return refuse('refuse.noAsset', { asset: cmd.target }); u.on = cmd.value === true; event(); },
  },
  view: (ctx, s) => view(ctx, s),
};

// The ship and the two unloaders -----------------------------------------------------------------------------------------
function ship(ctx: Ctx, s: BulkState) {
  const c = shipAt(ctx, 'bulk'), now = ctx.time, power = ctx.flag('pwr.SS-2.normal', true);
  if (c && s.job?.call !== c.id) {
    const room = GRAINS.map((g) => s.silos.reduce((a, q, i) => a + (q.grain === g || q.t < 1 ? cap(i) - q.t : 0), 0)), left = c.work - c.done, full = Array.from({ length: N }, (_, i) => (c.work * (i === 0 || i === N - 1 ? 0.82 : 1.072)) / N), k = c.work / full.reduce((a, v) => a + v, 0);
    s.job = { ...freshJob(c, now), grain: GRAINS[room.indexOf(Math.max(...room))]!, full: full.map((v) => v * k), hold: full.map((v) => (v * k * left) / c.work) }; for (const u of s.unl) { u.hatch = -1; u.moved = 0; } s.scale = 0; s.autoDest = true;
  }
  const j = s.job, here = j ? alongsideNow(ctx, j.call) : undefined; if (j && !here) { s.job = null; return; }
  const rain = ctx.num('env.rain') > B.rain, shut = s.hatches === 'closed' || (rain && !ctx.fault('hatch.open', 'BULK')), wind = ctx.num('env.gust') > P.limits.craneStop, hold = here?.wait === 'hold'; s.cover = clamp(s.cover + (shut || !j ? 1 : -1) / 240, 0, 1);
  const ready = s.line[0]!.v > 0.95 && s.line[0]!.on;
  s.unl.forEach((u, i) => {
    const id = `UNL-${i + 1}`, bad = ctx.fault('unloader.out', id) > 0; u.phase = u.phase % 1;
    if (bad || !power) { u.state = bad ? 'fault' : 'off'; } else if (!j || j.end || !u.on || (hold && u.grab === 0)) { u.state = 'idle'; if (u.grab > 0) swing(s, u); }
    else if ((shut || wind || s.cover > 0.02) && u.grab === 0) u.state = 'wait';
    else {
      const o = s.unl[1 - i]!; if (u.hatch < 0 || j.hold[u.hatch]! < 0.01 || (u.phase < 0.02 && u.grab === 0 && far(s, i))) { const h = pickHatch(s, i); if (h !== u.hatch && u.grab === 0) { u.hatch = h; u.phase = 0; } }
      if (u.hatch < 0) u.state = 'idle';
      else {
        const x = clamp(-295 + -B.hatchX(u.hatch), B.unloader.x0, B.unloader.x1), d = x - u.x;
        if (Math.abs(d) > 0.05 && u.grab === 0 && u.phase < 0.02) { const nx = u.x + Math.sign(d) * Math.min(B.unloader.v, Math.abs(d)); if (Math.abs(nx - o.x) >= B.unloader.apart - 1 || Math.abs(nx - o.x) > Math.abs(u.x - o.x)) { u.x = nx; u.state = 'move'; } else { u.state = 'wait'; if (o.state !== 'work' && o.state !== 'move' && o.state !== 'fault') { o.x = clamp(o.x + Math.sign(o.x - u.x) * B.unloader.v, B.unloader.x0, B.unloader.x1); o.hatch = -1; } } }
        else swing(s, u);
      }
    }
    // The hopper lets the cargo fall on the first belt.
    if (ready && u.hopper > 0 && power) { const f = Math.min(B.feed, u.hopper); u.hopper -= f; const lost = f * 0.00012; s.sum.loss += lost; put(s.line[0]!, Math.round((u.x + 430) / B.belt.v), f - lost); }
  });
  if (j) {
    j.done = j.work - j.hold.reduce((a, v) => a + v, 0); const full = s.dest < 0, down = s.line.some((b) => b.why && b.why !== 'next');
    j.stop = hold ? 'hold' : !power ? 'power' : rain || shut ? 'rain' : wind ? 'wind' : full ? 'store' : down ? 'line' : s.unl.every((u) => u.state === 'fault' || !u.on) ? 'cranes' : null;
    j.cause = j.stop === 'power' ? ctx.causeOf('pwr.SS-2.normal') : j.stop === 'rain' || j.stop === 'wind' ? ctx.causeOf('env.cause') : j.stop === 'line' ? s.line.find((b) => b.why && b.why !== 'next')?.event : j.stop === 'cranes' ? ctx.faultEvent('unloader.out', 'UNL-1') : undefined;
    if (j.work - j.done < 0.5 && s.unl.every((u) => u.grab === 0)) { j.done = j.work; j.end = true; }
  }
}
/** True when another hatch holds much more cargo, so that the ship stays level. */
function far(s: BulkState, i: number) { const j = s.job!, u = s.unl[i]!, h = pickHatch(s, i); return h >= 0 && h !== u.hatch && j.hold[h]! / j.full[h]! > j.hold[u.hatch]! / j.full[u.hatch]! + 0.22; }
function pickHatch(s: BulkState, i: number): number {
  const j = s.job!, o = s.unl[1 - i]!, busy = o.hatch >= 0 && j.hold[o.hatch]! > 0.01 && o.state !== 'fault' && o.on; let best = -1, v = -9;
  for (let h = 0; h < N; h++) { if (j.hold[h]! < 0.01 || (busy && (i === 0 ? h > o.hatch - 2 : h < o.hatch + 2))) continue; const f = j.hold[h]! / j.full[h]! + (h === s.unl[i]!.hatch ? 0.1 : 0) - Math.abs(-295 - B.hatchX(h) - s.unl[i]!.x) / 4000; if (f > v) { v = f; best = h; } } // the west unloader stays west
  return best;
}
/** One second of a grab cycle: down, bite, up, over the hopper, open, back. */
function swing(s: BulkState, u: Unloader) {
  const j = s.job; u.state = 'work'; const d = 1 / B.cycle; if (u.phase < 0.3 && u.phase + d >= 0.3) { if (!j) { u.phase = 0; return; } const left = j.hold[u.hatch]!, f = left / j.full[u.hatch]!; u.clean = f < 0.15; const t = Math.min(left, u.clean ? B.clean : B.grab * (0.96 + 0.08 * ((u.moved * 7.13) % 1))); u.grab = t; j.hold[u.hatch] = left - t < 0.01 ? 0 : left - t; u.grab = left - (j.hold[u.hatch] ?? 0); s.sum.landed += u.grab; u.moved += u.grab; }
  if (u.phase < 0.72 && u.phase + d >= 0.72 && u.grab > 0) { if (u.hopper + u.grab > B.hopper) { u.state = 'wait'; return; } u.last.push(Math.round(u.grab * 10) / 10); if (u.last.length > 20) u.last.shift(); u.hopper += u.grab; u.grab = 0; }
  u.phase += d; if (u.phase >= 1) u.phase = 0;
}

// Belts, chutes and what protects them -----------------------------------------------------------------------------------
const FAULT: [Why, string, number][] = [['slip', 'belt.slip', 1], ['align', 'belt.align', 0], ['hot', 'bearing.hot', 2]];
const still = (ctx: Ctx, s: BulkState, i: number, w: Why) => FAULT.some(([k, f, n]) => k === w && n === i && ctx.fault(f, BELT_IDS[i]!) > 0) || (w === 'hot' && s.line[i]!.temp > B.bearing.alarm) || (w === 'chute' && ctx.fault('chute.block', 'CHUTE-1') > 0) || (w === 'dust' && s.dust > B.dust.alarm) || (w === 'power' && !ctx.flag('pwr.SS-2.normal', true));
function trip(ctx: Ctx, s: BulkState, i: number, why: Why, cause?: number) { const b = s.line[i]!; if (b.why && b.why !== 'next') return; b.why = why; b.on = false; b.at = ctx.time; b.event = ctx.emit('belt.trip', BELT_IDS[i]!, { why }, cause); s.cause[BELT_IDS[i]!] = b.event; for (let k = 0; k < i; k++) { const u = s.line[k]!; if (u.on) { u.on = false; u.why = u.why ?? 'next'; u.at = ctx.time; u.event = b.event; s.cause[BELT_IDS[k]!] = b.event; } } if (!s.auto) s.want = false; }
function belts(ctx: Ctx, s: BulkState) {
  const j = s.job, now = ctx.time, power = ctx.flag('pwr.SS-2.normal', true), L = s.line, cargo = L.some((b) => onBelt(b) > 0.05) || s.chute.some((v) => v > 0.05) || s.unl.some((u) => u.hopper > 0.05);
  const care = BELT_IDS.some((id) => ctx.flag('stop.' + id) || ctx.flag('work.' + id)); // a worn belt runs empty and then waits for its repair
  if (s.auto) { s.want = (!!j && !j.end && s.dest >= 0 && s.cover < 0.5 && !care) || cargo; for (let i = 0; i < 3; i++) { const b = L[i]!; if (b.why && now - b.at > LEN[b.why] && !still(ctx, s, i, b.why) && (b.why !== 'next' || !L[i + 1]?.why)) { b.why = null; } } }
  // Start from the end of the line, stop from the ship.
  for (let i = 2; i >= 0; i--) { const b = L[i]!, nx = L[i + 1]; if (s.want && !b.on && !b.why && !(care && !cargo) && power && s.filter && (!nx || nx.v > 0.95)) { if (s.auto || i === 2 || nx) { b.on = true; if (i === 2) ctx.emit('line.start', 'BULK', {}); } } }
  if (!s.want) for (let i = 0; i < 3; i++) { const up = i ? L[i - 1]! : null; if (L[i]!.on && (!up || (!up.on && up.v < 0.05)) && (onBelt(L[i]!) < 0.05 || !s.auto)) L[i]!.on = false; }
  L.forEach((b, i) => {
    if (ctx.flag('safe.belts') && b.on) trip(ctx, s, i, 'fire', ctx.causeOf('safe.belts')); if (!power && b.on) trip(ctx, s, i, 'power', ctx.causeOf('pwr.SS-2.normal')); const id = BELT_IDS[i]!, slip = ctx.fault('belt.slip', id), al = ctx.fault('belt.align', id), hot = ctx.fault('bearing.hot', id);
    const goal = b.on ? (slip ? 0.66 : 1) : 0; b.v = b.v < goal ? Math.min(goal, b.v + 1 / B.belt.run) : Math.max(goal, b.v - (b.why === 'cord' ? 1 / 5 : slip && b.on ? 0.02 : 1 / 8));
    if (b.on && b.v < B.belt.slip && slip && now % 3 === 0) trip(ctx, s, i, 'slip', ctx.faultEvent('belt.slip', id));
    b.off += ((al && b.v > 0.1 ? 95 : 4) - b.off) * 0.01; if (b.on && b.off > 75) trip(ctx, s, i, 'align', ctx.faultEvent('belt.align', id));
    const load = onBelt(b) / 40; b.temp += ((hot && b.v > 0.1 ? 105 : ctx.num('env.temp', 28) + (b.v > 0.1 ? 12 + 6 * Math.min(1, load) : 1)) - b.temp) * (hot ? 0.0022 : 0.0009); if (b.on && b.temp > B.bearing.trip) trip(ctx, s, i, 'hot', ctx.faultEvent('bearing.hot', id));
  });
  // Cargo falls from belt to belt through chutes, and from the last one into the store.
  let out = 0; for (let i = 2; i >= 0; i--) {
    const d = roll(L[i]!), next = L[i + 1]; if (d && d.t > 0) { if (next) s.chute[i]! += d.t; else { out += d.t; const q = s.silos[s.dest] ?? s.silos[STORE]!; if (q.t < 1 && j) q.grain = j.grain; q.temp = q.t + d.t > 0 ? (q.temp * q.t + 27.5 * d.t) / (q.t + d.t) : 27.5; q.t += d.t; } }
    if (next) { const block = i === 0 && ctx.fault('chute.block', 'CHUTE-1') > 0, pass = next.v > 0.3 ? Math.min(s.chute[i]!, block ? 0.06 : (B.belt.cap / 3600) * 1.25) : 0; if (pass > 0) { s.chute[i]! -= pass; put(next, 0, pass); if (i === 0) s.scale += pass * 1.0015; } if (s.chute[i]! > B.chute * 0.9 && L[i]!.on) trip(ctx, s, i, 'chute', block ? ctx.faultEvent('chute.block', 'CHUTE-1') : L[i + 1]!.event || undefined); }
  }
  if (out > 0 && ctx.rng('bulk').chance(out / 4200)) { s.iron++; ctx.emit('magnet.iron', 'BULK', { n: s.iron }); }
  s.rate.push(out); if (s.rate.length > 60) s.rate.shift();
  const flow = s.rate.reduce((a, v) => a + v, 0) * 60, weak = !s.filter || ctx.fault('dust.filter', 'DUST-1') > 0; s.dust += ((weak ? 1 + flow / 95 : 0.6 + flow / 900) - s.dust) * 0.01;
  if (s.dust > B.dust.trip && L[2]!.on) trip(ctx, s, 2, 'dust', ctx.faultEvent('dust.filter', 'DUST-1'));
}

// Silos and delivery ----------------------------------------------------------------------------------------------------
function store(ctx: Ctx, s: BulkState) {
  const j = s.job; if (s.autoDest && j) { const q = s.silos[s.dest]; if (!q || q.t > cap(s.dest) * 0.96 || (q.grain !== j.grain && q.t > 1)) { const l = s.silos.map((x, i) => ({ x, i })).filter(({ x, i }) => (x.grain === j.grain || x.t < 1) && x.t < cap(i) * 0.9 && i !== s.from).sort((a, b) => Number(b.x.t > 1) - Number(a.x.t > 1) || a.i - b.i); s.dest = l[0]?.i ?? -1; } }
  if (!s.autoDest && s.silos[s.dest] && s.silos[s.dest]!.t > cap(s.dest) * 0.97) s.autoDest = true;
  if (ctx.time % 10) return; const air = ctx.num('env.temp', 28), power = ctx.flag('pwr.SS-2.essential', true), dry = ctx.num('env.rain') < 0.5;
  s.silos.forEach((q, i) => { const id = `SILO-${i + 1}`, hot = ctx.fault('silo.heat', id) > 0 && q.t > 5; q.blow = power && q.t > 5 && (q.fan === 'on' || (q.fan === 'auto' && dry && (q.blow ? q.temp > 26.5 : q.temp > 30))); const h = 10 / 3600; q.temp += hot ? 5 * h : 0.02 * h; if (q.blow) q.temp += (Math.min(q.temp, air - 3) - q.temp) * 0.35 * h; if (q.t < 5) q.temp += (air - q.temp) * h; });
}
function source(s: BulkState, grain: Grain | null, need: number): number { if (s.from >= 0 && s.silos[s.from]!.t > need) return s.from; let best = -1, v = -99; s.silos.forEach((q, i) => { if (q.t < need || (grain && q.grain !== grain) || (i === s.dest && s.job && !s.job.end)) return; const k = q.temp + q.t / cap(i) * 4; if (k > v) { v = k; best = i; } }); return best; }
function delivery(ctx: Ctx, s: BulkState) {
  const now = ctx.time, r = ctx.rng('bulk'), h = ((now + P.localOffset) % 86400) / 3600, power = ctx.flag('pwr.SS-2.normal', true), total = stockOf(s), rain = ctx.num('env.rain') > 25;
  if (now >= s.order) { s.order = now + clamp(r.exp(86400 / B.perDay.trucks) / (h > 5 && h < 21 ? 1.25 : 0.5) / clamp(total / 45000, 0.15, 1.5), 60, 3600); if (s.lorries.length < 14 && total > 3000 && clearStart(s.lorries, 'grain')) s.lorries.push(makeLorry(`GT-${++s.seq}`, 'grain', 'grain', B.truck, now)); }
  // Trucks: the belt brings exactly what one truck needs.
  const o = s.out, bay = (b: number) => s.lorries.find((l) => l.state === 'bay' && l.bay === b); o.truck.v = power ? 1 : 0; o.rail.v = power ? 1 : 0;
  const cur = [0, 1].map(bay).find((l) => l && (o.fed[l.id] ?? 0) < l.want - 1e-6); if (cur && power && !rain && now >= o.next) { const f = Math.min(B.truckRate, cur.want - (o.fed[cur.id] ?? 0)), q = s.silos[source(s, null, f)]; if (q) { const t = Math.min(f, q.t); q.t -= t; put(o.truck, 0, t, cur.bay + 1); o.fed[cur.id] = (o.fed[cur.id] ?? 0) + t; if (o.fed[cur.id]! >= cur.want - 1e-6) o.next = now + 20; } }
  const d = power ? roll(o.truck) : null; if (d && d.t > 0) { const l = bay(d.to - 1); if (l) l.load += d.t; else s.sum.loss += d.t; }
  for (const l of drive(s.lorries, (q) => q.load >= q.want - 1e-4)) { s.sum.trucks += l.load; s.sum.nTrucks++; delete o.fed[l.id]; }
  train(ctx, s, power, total);
}
/** The train pushes slowly through under the spout, so that each wagon is filled in turn. s is the way of the engine along the siding. */
function train(ctx: Ctx, s: BulkState, power: boolean, total: number) {
  const now = ctx.time, T = B.train, o = s.out, hr = ((now + P.localOffset) % 86400); if (!s.train && B.perDay.trains.some((h) => hr === h * 3600) && total > 9000) { const best = GRAINS.map((g) => s.silos.reduce((a, q) => a + (q.grain === g ? q.t : 0), 0)); s.train = { id: ++s.trains, grain: GRAINS[best.indexOf(Math.max(...best))]!, s: 0, v: 8, state: 'in', loads: Array.from({ length: T.wagons }, () => 0), wagon: 0, fed: 0, due: now }; }
  const t = s.train; if (!t) return; const at = (w: number) => SPOUT_S + 17 + w * T.pitch; // place of the engine when wagon w stands under the spout
  if (t.state === 'out') { t.v = Math.min(t.s < SIDING_LEN - 700 ? 9 : 4, t.v + 0.1); t.s -= t.v; if (t.s <= 0) { s.sum.rail += t.loads.reduce((a, v) => a + v, 0); s.sum.nTrains++; ctx.emit('grain.trainOut', 'BULK', { n: t.id }); s.train = null; } return; }
  const goal = at(t.wagon), gap = goal - t.s; if (gap > 0.01) { t.v = Math.min(gap > 600 ? 8 : 3, t.v + 0.05, Math.sqrt(2 * 0.12 * gap) + 0.05); t.s = Math.min(goal, t.s + t.v); } else { t.v = 0; t.state = 'load'; }
  const need = T.load * T.wagons; if (t.state === 'load' && power && t.fed < need && o.bin < 45) { const f = Math.min(B.trainRate, need - t.fed), i = source(s, t.grain, f), k = i >= 0 ? i : source(s, null, f), q = s.silos[k]; if (q) { const x = Math.min(f, q.t); q.t -= x; put(o.rail, 0, x); t.fed += x; } }
  if (gap <= 0.01 && o.bin > 0 && t.loads[t.wagon]! < T.load) { const x = Math.min(0.5, o.bin, T.load - t.loads[t.wagon]!); o.bin -= x; t.loads[t.wagon]! += x; }
  const d = power ? roll(o.rail) : null; if (d) o.bin += d.t;
  if (t.loads[t.wagon]! >= T.load - 1e-4 || (t.fed >= need - 1e-6 && o.bin + onBelt(o.rail) < 1e-6)) { if (t.wagon < T.wagons - 1) t.wagon++; else { t.state = 'out'; t.v = 0; } }
}
export const SIDING_LEN = SIDING.reduce((a, p, i) => (i ? a + hypot(p[0] - SIDING[i - 1]![0], p[1] - SIDING[i - 1]![1]) : 0), 0);
const SPOUT_S = SIDING_LEN - (SPOUT - SIDING.at(-1)![1]);

// Points and picture ----------------------------------------------------------------------------------------------------
const fault = (ctx: Ctx, s: BulkState) => { const b = s.line.find((q) => q.why && q.why !== 'next'); return b?.event || (s.job?.stop ? s.job.cause : undefined) || ctx.causeOf('env.cause'); };
const flowOf = (s: BulkState) => s.rate.reduce((a, v) => a + v, 0) * 60;
export const bulkError = (s: BulkState) => s.sum.start + s.sum.landed - inside(s) - s.sum.trucks - s.sum.rail - s.sum.loss;
function publish(ctx: Ctx, s: BulkState) {
  const c = fault(ctx, s), pt = (id: string, v: number | boolean | string, cause = c) => ctx.point(id, v, 'good', cause), run = s.line.every((b) => b.v > 0.95), bad = s.line.some((b) => b.why && b.why !== 'next');
  pt('BLK.STATE', bad ? 'line.trip' : run ? 'line.run' : s.line.some((b) => b.on) ? 'line.starting' : 'line.stop'); pt('BLK.RATE', flowOf(s)); pt('BLK.LEFT', s.job ? s.job.work - s.job.done : 0); pt('BLK.STOCK', stockOf(s)); pt('BLK.DUST', s.dust, ctx.faultEvent('dust.filter', 'DUST-1') ?? c); pt('BLK.HOT', Math.max(...s.silos.map((q) => (q.t > 5 ? q.temp : 0))), ctx.faultEvent('silo.heat', 'SILO-2') ?? c); pt('BLK.HATCH', s.cover < 0.02 ? 'hatch.open' : s.cover > 0.98 ? 'hatch.closed' : 'hatch.moving'); pt('BLK.TRUCKS', s.lorries.length); pt('BLK.ERR', bulkError(s));
  s.line.forEach((b, i) => { const id = BELT_IDS[i]!; pt(`${id}.SPEED`, b.v * 100, s.cause[id]); pt(`${id}.TEMP`, b.temp, ctx.faultEvent('bearing.hot', id) ?? s.cause[id]); pt(`${id}.ALIGN`, b.off, ctx.faultEvent('belt.align', id) ?? s.cause[id]); pt(`${id}.STATE`, b.why && b.why !== 'next' ? 'belt.trip' : b.why ? 'belt.lock' : b.on ? 'belt.run' : 'belt.off', s.cause[id]); });
  s.chute.forEach((v, i) => pt(`CHUTE-${i + 1}.LEVEL`, (v / B.chute) * 100, ctx.faultEvent('chute.block', 'CHUTE-1') ?? c)); s.unl.forEach((u, i) => { const id = `UNL-${i + 1}`, e = ctx.faultEvent('unloader.out', id) ?? c; pt(`${id}.STATE`, 'unl.' + u.state, e); pt(`${id}.HOPPER`, (u.hopper / B.hopper) * 100, e); });
  const kw = (flow: number, on: number) => on * 130 + flow * 0.12; ctx.set('load.BULK', Math.round(s.unl.reduce((a, u) => a + (u.state === 'work' ? 480 : u.state === 'move' ? 160 : 40), 0) + kw(flowOf(s), s.line.filter((b) => b.v > 0.1).length) + s.silos.filter((q) => q.blow).length * 30 + (s.filter ? 90 : 0) + (onBelt(s.out.truck) + onBelt(s.out.rail) > 0 ? 180 : 20)));
}
const r1 = (v: number) => Math.round(v * 10) / 10, r2 = (v: number) => Math.round(v * 100) / 100;
function view(ctx: Ctx, s: BulkState) {
  return {
    job: s.job ? { call: s.job.call, ship: s.job.ship, grain: s.job.grain, work: s.job.work, from: Math.round(s.job.from), done: r1(s.job.done), stop: s.job.stop, end: s.job.end, hold: s.job.hold.map((v, i) => r2(v / s.job!.full[i]!)) } : null, cover: r2(s.cover), hatches: s.hatches, auto: s.auto, want: s.want, filter: s.filter, dust: r1(s.dust), iron: s.iron, scale: r1(s.scale),
    unl: s.unl.map((u) => ({ x: r2(u.x), hatch: u.hatch, phase: r2(u.phase), grab: r1(u.grab), hopper: r2(u.hopper / B.hopper), state: u.state, clean: u.clean, on: u.on, moved: Math.round(u.moved), last: u.last })),
    line: s.line.map((b, i) => ({ id: BELT_IDS[i]!, on: b.on, v: r2(b.v), temp: r1(b.temp), off: Math.round(b.off), why: b.why, load: strip(b), again: b.why && b.why !== 'next' ? Math.max(0, b.at + LEN[b.why] - ctx.time) : 0 })), chute: s.chute.map((v) => r2(v / B.chute)),
    dest: s.dest, autoDest: s.autoDest, from: s.from, using: source(s, null, 1), silos: s.silos.map((q, i) => ({ grain: q.grain, t: Math.round(q.t), f: Math.round((q.t / cap(i)) * 1000) / 1000, temp: r1(q.temp), fan: q.fan, blow: q.blow })), out: { truck: onBelt(s.out.truck) > 0.01, rail: onBelt(s.out.rail) > 0.01, bin: r1(s.out.bin) },
    lorries: s.lorries.map(lorryView), train: s.train ? { id: s.train.id, grain: s.train.grain, s: r2(s.train.s), v: r1(s.train.v), state: s.train.state, wagon: s.train.wagon, loads: s.train.loads.map((v) => r2(v / B.train.load)) } : null, sum: Object.fromEntries(Object.entries(s.sum).map(([k, v]) => [k, r1(v)])) as unknown as BulkState['sum'], inside: r1(inside(s)), error: r2(bulkError(s)), rate: Math.round(flowOf(s)),
  };
}
export type BulkView = ReturnType<typeof view>;
