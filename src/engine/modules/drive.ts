import { angleDiff, clamp, DEG, hypot, cos } from '../core/math';
import { refuse, type Ctx, type Module } from '../core/module';
import type { SimTime } from '../core/types';
import { drive as pull, newRig, type Field, type Rig, type Sample, type Spot } from '../drive/hand';
import { DEFAULT, ends2, sail, type Orders, type Vessel, type Water } from '../drive/vessel';
import { cpa, hullGap } from '../marine/motion';
import type { Call, CallsState } from '../marine/types';
import { above, freeStacks, grid, height } from '../terminal/slots';
import { bays, cell, depthOf, shipAt, slotZ, tiersOf } from '../terminal/stow';
import type { Crane, TerminalState } from '../terminal/types';
import { mayEnter, mayLeave, quayY, side } from './calls';
import { HAND, HELM, LOSS, RATE, TASK, VTS, WEIGHT, type Help, type Marker, type Station } from '@/seed/drive';
import { chartDepth } from '@/seed/seabed';
import { SHIP_TYPES } from '@/seed/ships';
import { CONTAINER as C, QUAY, YARD } from '@/seed/site';
import { DRIVE, quayLane, STRIPS } from '@/seed/terminal';

/** Four stations where a person does the work of the automatic operator, inside the same running port. */
export type LossId = keyof typeof LOSS;
export interface Result { id: string; station: Station; asset: string; mode: 'practice' | 'test'; help: Help; at: SimTime; sec: number; n: number; safety: number; accuracy: number; time: number; total: number; loss: Partial<Record<LossId, number>>; extra: number; ended: boolean }
export type AskKind = 'enter' | 'leave' | 'speed' | 'cpa' | 'info';
export interface Ask { id: number; at: SimTime; kind: AskKind; call: string; ship: string; /** the other craft of a distance question */ other: string; /** answers to choose from */ opts: string[]; right: string; marks: Marker[]; facts: Record<string, number | boolean>; tip: string; said: string; marker: string; good: boolean; done: SimTime; /** what was true when the person answered */ why: string }
export interface DriveState {
  phase: 'idle' | 'wait' | 'live' | 'done'; station: Station; mode: 'practice' | 'test'; help: Help; asset: string; from: 'lane' | 'basin'; run: number; began: SimTime; did: number; /** seconds of real driving */ busy: number; /** containers moved aside, and how many had to be */ moved: number; need: number; served: string; extra: number; off: number[]; loss: Partial<Record<LossId, number>>; last: SimTime;
  /** crane: the levers work now */ active: boolean; rig: Rig | null; field: Field | null; queue: Sample[]; seen: number; sent: SimTime; put: [number, number, number] | null; lift: string;
  call: string; ship: Vessel | null; orders: Orders; /** speed at first contact, then the winches pull the last metres */ hit: number; /** last touch away from the place */ touch: number; gap: number; depth: number;
  asks: Ask[]; ok: string[]; asked: Record<string, SimTime>; fast: string; fastAt: SimTime; handled: number; replies: number[]; nextAsk: number; results: Result[];
}
const view = (s: DriveState) => ({
  phase: s.phase, station: s.station, mode: s.mode, help: s.help, asset: s.asset, from: s.from, run: s.run, began: s.began, did: s.did, goal: TASK[s.station][s.mode], extra: s.extra, loss: { ...s.loss }, active: s.active, rig: s.rig ? { ...s.rig } : null, field: s.field, seen: s.seen, lift: s.lift,
  call: s.call, ship: s.ship ? { ...s.ship, tugs: [...s.ship.tugs] } : null, orders: s.orders, gap: Math.round(s.gap * 100) / 100, depth: s.depth, hit: s.hit, now: s.phase === 'live' ? score(s) : null,
  asks: s.asks.map((a) => (a.done ? a : { ...a, right: '', marks: [], why: '' })), replies: s.replies.length, handled: s.handled, results: s.results,
});
export const drive: Module<DriveState> = {
  id: 'drive', period: 1,
  create: () => ({ phase: 'idle', station: 'sts', mode: 'practice', help: 2, asset: '', from: 'lane', run: 0, began: 0, did: 0, busy: 0, moved: 0, need: 0, served: '', extra: 0, off: [], loss: {}, last: 0, active: false, rig: null, field: null, queue: [], seen: 0, sent: 0, put: null, lift: '', call: '', ship: null, orders: { ...DEFAULT }, hit: 0, touch: 0, gap: 999, depth: 0, asks: [], ok: [], asked: {}, fast: '', fastAt: 0, handled: 0, replies: [], nextAsk: 1, results: [] }),
  step(ctx, s) {
    if (s.phase === 'wait') find(ctx, s); if (s.phase !== 'live') return;
    if (s.station === 'ship') steer(ctx, s); else if (s.station === 'vts') desk(ctx, s); else lever(ctx, s);
  },
  commands: {
    start(ctx, s, cmd, event) {
      const v = cmd.value as { mode?: string; help?: number; from?: string; asset?: string }, st = cmd.target.toLowerCase() as Station; if (!(st in TASK)) return refuse('refuse.noAsset', { asset: cmd.target }); if (s.phase === 'live' || s.phase === 'wait') return refuse('refuse.driving');
      const mode = v?.mode === 'test' ? 'test' : 'practice', help = clamp(Math.round(Number(v?.help ?? 2)), 0, mode === 'test' ? 1 : 2) as Help; Object.assign(s, { phase: 'wait', station: st, mode, help, asset: v?.asset ?? '', from: v?.from === 'basin' ? 'basin' : 'lane', run: s.run + 1, began: ctx.time, did: 0, busy: 0, moved: 0, need: 0, served: '', extra: 0, off: [], loss: {}, last: ctx.time, active: false, rig: null, field: null, queue: [], put: null, lift: '', call: '', ship: null, orders: { ...DEFAULT, tugs: [] }, hit: 0, touch: 0, gap: 999, asks: [], ok: [], asked: {}, fast: '', handled: 0, replies: [] } satisfies Partial<DriveState>); event(); find(ctx, s);
    },
    end(ctx, s, _cmd, event) { if (s.phase !== 'live' && s.phase !== 'wait') { s.phase = 'idle'; event(); return; } event(); if (s.phase === 'wait') s.phase = 'idle'; else finish(ctx, s, true); },
    help(_ctx, s, cmd, event) { s.help = clamp(Math.round(Number(cmd.value)), 0, s.mode === 'test' ? 1 : 2) as Help; event(); },
    /** Lever positions, twenty for each second. They are kept for an exact replay, but not written in the event log. */
    sticks(ctx, s, cmd) {
      const l = cmd.value as number[]; if (s.phase !== 'live' || !Array.isArray(l) || l.length > 800 || l.length % 4) return refuse('refuse.notDriving'); if (!s.active) { s.seen += l.length / 4; return; }
      const q = (v: number | undefined) => clamp(Math.round(Number(v) || 0), -100, 100); for (let i = 0; i < l.length; i += 4) s.queue.push([q(l[i]), q(l[i + 1]), q(l[i + 2]), clamp(Math.round(Number(l[i + 3]) || 0), 0, 15)]); s.sent = ctx.time;
    },
    helm(_ctx, s, cmd) { if (s.phase !== 'live' || s.station !== 'ship') return refuse('refuse.notDriving'); const v = cmd.value as Partial<Orders>, o = s.orders, n = (x: unknown, m: number, d: number) => (typeof x === 'number' && Number.isFinite(x) ? clamp(x, -m, m) : d); s.orders = { engine: Math.round(n(v.engine, 4, o.engine)), rudder: n(v.rudder, 35, o.rudder), thruster: n(v.thruster, 1, o.thruster), tugs: Array.isArray(v.tugs) ? o.tugs.map((q, i) => n(v.tugs![i], 1, q)) : o.tugs, hold: typeof v.hold === 'boolean' ? v.hold : o.hold, heading: n(v.heading, 7, o.heading) }; },
    say(ctx, s, cmd, event) { const v = cmd.value as { id: number; pick: string; marker?: string }, a = s.asks.find((q) => q.id === v?.id); if (s.phase !== 'live' || !a) return refuse('refuse.notDriving'); if (a.done) return refuse('refuse.doneAlready'); if (!a.opts.includes(v.pick)) return refuse('refuse.unknown', { action: v.pick }); event(); reply(ctx, s, a, v.pick, String(v.marker ?? '')); },
  },
  view: (_ctx, s) => view(s),
};
export type DriveView = ReturnType<typeof view>;

function lose(ctx: Ctx, s: DriveState, k: LossId, n = 1) { if (n <= 0) return; s.loss[k] = (s.loss[k] ?? 0) + n; if (k !== 'speed' && k !== 'swing') ctx.emit('drive.' + k, s.asset || s.station.toUpperCase(), {}, s.last || undefined); }
function score(s: DriveState) {
  const T = TASK[s.station], lost = Object.entries(s.loss).reduce((a, [k, n]) => a + LOSS[k as LossId] * n, 0), safety = clamp(Math.round(100 - lost), 0, 100), mean = s.off.length ? s.off.reduce((a, b) => a + b, 0) / s.off.length : s.did ? 100 : 0, accuracy = clamp(Math.round(mean - s.extra * 12), 0, 100);
  const n = Math.max(1, s.did), sec = s.station === 'vts' ? (s.replies.length ? s.replies.reduce((a, b) => a + b, 0) / s.replies.length : T.usual) : s.busy / n, time = clamp(Math.round((100 * T.usual) / Math.max(1, sec)), 0, 100), all = Math.round(safety * WEIGHT.safety + accuracy * WEIGHT.accuracy + time * WEIGHT.time);
  return { safety, accuracy, time, total: safety < 50 ? Math.min(all, safety) : all };
}
function finish(ctx: Ctx, s: DriveState, ended = false) {
  const q = score(s), id = `${s.run}-${s.began}`; if (s.did || s.handled || !ended) { s.results.push({ id, station: s.station, asset: s.asset, mode: s.mode, help: s.help, at: ctx.time, sec: s.station === 'vts' ? Math.round(s.replies.reduce((a, b) => a + b, 0)) : s.busy, n: s.station === 'vts' ? s.handled : s.did, ...q, loss: { ...s.loss }, extra: s.extra, ended }); if (s.results.length > 40) s.results.shift(); ctx.emit('drive.done', s.asset || 'VTS', { station: s.station, points: q.total }); }
  s.phase = s.did || s.handled || !ended ? 'done' : 'idle'; s.active = false; s.queue = []; s.ship = null; s.rig = null; s.field = null; s.fast = ''; s.ok = [];
}
function live(ctx: Ctx, s: DriveState, asset: string) { s.phase = 'live'; s.asset = asset; s.began = ctx.time; s.last = ctx.emit('drive.start', asset || 'VTS', { station: s.station }); }

/** Waits for the next piece of real work that suits the station. */
function find(ctx: Ctx, s: DriveState) {
  if (s.station === 'vts') return live(ctx, s, '');
  if (s.station === 'ship') { const m = ctx.peek<CallsState>('calls'); if (!m) return; for (const c of m.calls) { if (!c.body || c.dead || c.legs.length < 4) continue; const back = c.legs.length - c.leg; if (s.from === 'lane' ? back === 2 : back === 4 && c.status === 'turning' && c.body.y > -1150 && c.tugs.length) { s.call = c.id; const h = c.body.psi; s.ship = { x: c.body.x, y: c.body.y, psi: h, u: s.from === 'lane' ? 0 : c.body.u, v: s.from === 'lane' ? c.body.u * (side(c) > 0 ? -1 : 1) : 0, r: 0, engine: 0, rudder: 0, thruster: 0, tugs: c.tugs.map(() => 0) }; s.orders = { ...DEFAULT, tugs: c.tugs.map(() => 0), heading: s.from === 'lane' ? side(c) : 0 }; return live(ctx, s, c.ship); } } return; }
  const y = ctx.peek<TerminalState>('yard'); if (!y) return;
  const fit = (c: Crane) => { if (c.kind !== s.station || (s.asset && c.id !== s.asset) || !['work', 'wait', 'idle', 'move'].includes(c.state)) return false; if (c.kind === 'sts') return !!c.lift && c.phase === 1 && (c.lift.kind === 'load' || (c.lift.kind === 'dis' && y.veh.some((v) => v.stop.k === 'quay' && v.stop.crane === c.row && v.here && v.job === 'dis'))); const v = c.veh ? y.veh.find((q) => q.id === c.veh) : undefined, get = v?.here && v.stop.k === 'strip' ? v.stop.get[0] : undefined, b = get ? y.boxes[get] : undefined; const n = b ? above(y, b).length : 0; return !!b && Math.abs(c.x - v!.x) < 60 && !c.lift && b.at[0] === 'yard' && (s.mode === 'practice' ? n === 1 : n >= 1 && n <= 3) && !(v!.stop.k === 'strip' && v!.stop.put.length); };
  const c = y.cranes.find(fit); if (c) live(ctx, s, c.id);
}

// Cranes ---------------------------------------------------------------------------------------------------------------
function lever(ctx: Ctx, s: DriveState) {
  const y = ctx.peek<TerminalState>('yard')!, c = y.cranes.find((q) => q.id === s.asset)!, l = c.lift, able = !!l && l.kind !== 'open' && l.kind !== 'close' && c.phase > 0, key = l ? `${l.kind}.${l.boxes.join()}` : '';
  if (s.active && key !== s.lift) { // the container is where it should be
    const r = s.rig!; s.off.push(clamp(100 - (r.off / HAND.fit[2]) * 60, 0, 100)); lose(ctx, s, 'swing', r.swing > 2.2 ? 1 : 0); if (s.lift.startsWith('shift')) s.moved++; else s.did++;
    s.active = false; s.seen += s.queue.length; s.queue = []; s.put = null; if (s.did >= TASK[s.station][s.mode]) return finish(ctx, s);
  }
  if (s.station === 'rtg' && c.veh && c.veh + s.did !== s.served) { const v = y.veh.find((q) => q.id === c.veh), id = v?.stop.k === 'strip' ? v.stop.get[0] : undefined, b = id ? y.boxes[id] : undefined; if (b?.at[0] === 'yard') { s.served = c.veh + s.did; s.need += above(y, b).length; } } s.extra = Math.max(0, s.moved - s.need);
  if (!able) { s.active = false; s.lift = ''; s.field = null; return; }
  if (!s.active) { s.active = true; s.lift = key; const full = c.phase >= 4, n = s.rig?.n ?? 0; s.rig = { ...newRig(c.x, c.y, c.h, full, c.len), n, at: n }; s.sent = ctx.time; }
  s.busy++; const r = s.rig!; s.field = field(ctx, s, y, c); if (!s.queue.length && ctx.time - s.sent > 2) for (let i = 0; i < RATE; i++) pull(r, s.field, [0, 0, 0, 0], s.help); // nobody holds the levers, so they spring back
  const hits = r.hits, hard = r.hard; for (const q of s.queue.splice(0, 2 * RATE)) { const was = r.held; pull(r, s.field, q, s.help); s.seen++; if (was && !r.held) { s.put = r.spot >= 0 ? s.field.spots[r.spot]!.to : null; } if (was !== r.held) { s.seen += s.queue.length; s.queue = []; break; } }
  lose(ctx, s, 'hit', r.hits - hits); lose(ctx, s, 'hard', r.hard - hard);
}
/** What the crane can touch at its present place. */
function field(ctx: Ctx, s: DriveState, y: TerminalState, c: Crane): Field {
  const l = c.lift!, k = c.kind as 'sts' | 'rtg', from = ctx.num('env.wdir') * DEG, w = ctx.num('env.wind'), aim = c.aim ?? null, mass = l.boxes.reduce((a, id) => a + (y.boxes[id]?.weight ?? 0), 0), floor: Field['floor'] = [], still = ['fault', 'power', 'stuck', 'wind', 'pinned', 'stopped', 'service', 'safety'].includes(c.state); let spots: Spot[] = [], lo = c.goal - 9, hi = c.goal + 9, y0 = 0;
  if (k === 'sts') {
    floor.push([3.2, 4.8, 17.6], [33.2, 34.8, 17.6]); const lane = quayLane(c.row), v = y.veh.find((q) => q.stop.k === 'quay' && q.stop.crane === c.row && q.here); if (v) floor.push([lane - 1.25, lane + 1.25, DRIVE.land + (v.load[0] || v.load[1] ? C.h : 0)]); const S = c.call ? y.ships[c.call] : undefined;
    if (S && c.bay >= 0) { const b = bays(S.kind), D = depthOf(S.kind), tide = ctx.num('env.tide'), base = tide - S.T - QUAY, B = SHIP_TYPES[S.kind].B, off = new Set(S.covers.filter((q) => q[0] === c.bay).map((q) => q[1])), per = b.rows / b.panels; floor.push([-1.9 - B, -1.9 - B / 2 - (b.rows / 2) * 2.5, base + D], [-1.9 - B / 2 + (b.rows / 2) * 2.5, -1.9, base + D]);
      for (let q = 0; q < b.rows; q++) { const at = shipAt(S, tide, c.bay, q, 0, 0, 40).y, open = off.has(Math.floor(q / per)); let h = open ? base + b.floor : base + slotZ(b, D, b.hold); for (let t = tiersOf(b) - 1; t >= (open ? 0 : b.hold); t--) if (full(S.cells, cell(b, c.bay, q, t, 0))) { h = base + slotZ(b, D, t) + C.h; break; } floor.push([at - 1.22, at + 1.22, h]); } }
    for (const q of S?.covers.filter((z) => z[0] === c.bay).slice(0, 1) ?? []) floor.push([38, 48, 0.9 * S!.covers.filter((z) => z[0] === q[0]).length]);
  } else {
    const base = c.row * 3, x = s.rig?.x ?? c.x, i = [0, 1, 2].find((n) => x < YARD.block(base + n).x + YARD.length + 20) ?? 2, K = base + i, bl = YARD.block(K); y0 = bl.y; const p = clamp(Math.floor((x - bl.x) / (2 * C.pitch)), 0, YARD.bays / 2 - 1), g = grid(y); [lo, hi] = c.range ?? [c.x - 1, c.x + 1];
    if (x > bl.x - 5 && x < bl.x + YARD.length + 5) for (let r = 0; r < YARD.wide; r++) { const t = Math.max(height(g, K, p * 2, r), height(g, K, p * 2 + 1, r)), at = bl.y + (r + 0.5) * C.row; if (t) floor.push([at - 1.22, at + 1.22, 0.1 + t * C.h]); }
    for (const v of y.veh) if (v.stop.k === 'strip' && v.stop.strip === K && v.here && Math.abs(v.x - x) < 9) floor.push([STRIPS[K]!.yH - 1.25, STRIPS[K]!.yH + 1.25, DRIVE.land + (v.load[0] || v.load[1] ? C.h : 0)]);
    const b = y.boxes[l.boxes[0]!]; if (l.kind === 'shift' && b && c.phase >= 4) { const old = l.from as ['yard', number, number, number, number]; spots = freeStacks(y, b, old[1], (old[2] >> 1) - 5, (old[2] >> 1) + 5).filter((q) => q[1] >> 1 !== old[2] >> 1 || q[2] !== old[3]).map((to) => { const q = { x: YARD.block(to[0]).x + (to[1] + (b.size === 40 ? 1 : 0.5)) * C.pitch, y: YARD.block(to[0]).y + (to[2] + 0.5) * C.row }; return { ...q, h: 0.1 + (height(g, to[0], to[1], to[2]) + 1) * C.h, ok: true, to }; }).filter((q) => q.x > lo && q.x < hi); }
  }
  return { kind: k, y0, aim, spots, floor, lo, hi, wind: -w * cos(from), mass, size: c.len, top: DRIVE[k].top, stop: still };
}
const full = (cells: number[], i: number) => (cells[i]! !== 0 && cells[i]! !== 1) || (cells[i + 1]! !== 0 && cells[i + 1]! !== 1);

// Ship -----------------------------------------------------------------------------------------------------------------
function steer(ctx: Ctx, s: DriveState) {
  const m = ctx.peek<CallsState>('calls')!, c = m.calls.find((q) => q.id === s.call), b = s.ship; if (!c?.body || !b) return finish(ctx, s, true); if (c.moor) { return finish(ctx, s); }
  const t = SHIP_TYPES[c.kind], quay = side(c) > 0 ? -1 : 1; s.busy++; const line = quayY(c) + t.B / 2, tide = ctx.num('env.tide');
  if (s.hit) { const d = c.x - b.x, a = angleDiff(side(c), b.psi); b.x += clamp(d, -0.15, 0.15); b.psi += clamp(a, -0.0006, 0.0006); b.y += clamp(quayY(c) - b.y, -0.08, 0.08); b.u = b.v = b.r = 0; return; }
  const skew = angleDiff(b.psi, side(c)), reach = (t.B / 2) * (1 - skew * skew * 0.5) + t.L * 0.45 * Math.min(1, Math.abs(skew)); s.gap = line - (b.y + reach); s.depth = Math.min(chartDepth(b.x, b.y), chartDepth(b.x + t.L * 0.4 * (side(c) > 0 ? 1 : -1), b.y)) + tide - c.T;
  const w: Water = { wind: ctx.num('env.wind'), from: ctx.num('env.wdir') * DEG, cx: b.y < -1700 ? ctx.num('env.current') : 0, cy: 0, depth: s.depth + c.T, T: c.T, gap: s.gap, quay, tugLoss: ctx.fault('tug.weak', 'TUG-1') ? 0.6 : 0 }; sail(b, t, s.orders, w, s.help);
  const near = m.calls.find((o) => o !== c && o.body && o.moor && hullGap({ ...b, s: 0, vx: 0, vy: 0 }, t.L, t.B, o.body, SHIP_TYPES[o.kind].L, SHIP_TYPES[o.kind].B) < 1.5);
  if (near) { lose(ctx, s, 'touch'); s.did = 1; s.off = [0]; return finish(ctx, s, true); } if (s.depth < 0.25) { lose(ctx, s, 'ground'); s.did = 1; s.off = [0]; return finish(ctx, s, true); }
  if (s.gap <= 0) {
    const [bow, stern] = ends2(b, t.L, quay), v = Math.max(bow, stern, 0.02), off = Math.abs(b.x - c.x); if (off > HELM.line || Math.abs(skew) > 0.12) { b.v = -0.05 * quay; b.u *= 0.3; b.r = 0; b.y -= 0.6; if (ctx.time - s.touch > 30) lose(ctx, s, 'near'); s.touch = ctx.time; return; }
    s.hit = v; s.did = 1; s.off = [clamp(100 - off * 2 - (Math.abs(skew) / DEG) * 8, 0, 100)]; lose(ctx, s, 'speed', Math.round(Math.max(0, v - HELM.touch) * 100) * 4); ctx.emit('drive.contact', c.ship, { v: Math.round(v * 100) }, s.last);
  }
}

// Traffic desk ---------------------------------------------------------------------------------------------------------
function desk(ctx: Ctx, s: DriveState) {
  const now = ctx.time, m = ctx.peek<CallsState>('calls')!, open = s.asks.filter((a) => !a.done), goal = TASK.vts[s.mode];
  if (s.fast && !m.calls.some((c) => c.id === s.fast && c.body && c.status === 'channel')) s.fast = ''; for (const a of open) if (a.kind === 'speed' && now - a.at > VTS.slow) { a.done = now; a.said = ''; a.why = 'late'; s.handled++; lose(ctx, s, 'missed'); s.off.push(0); s.fast = ''; } else if (now - a.at > VTS.answer * 2.5) { a.done = now; a.why = 'late'; s.handled++; s.off.push(0); lose(ctx, s, 'late'); } if (s.handled >= goal) { s.did = s.handled; return finish(ctx, s); }
  for (const a of open) if (a.at === now || now % 10 === 0) look(ctx, s, m, a);
  if (now % 10 || open.length >= 3) return;
  const ask = (kind: AskKind, c: Call, opts: string[], right: string, marks: Marker[], other = '') => { s.asked[kind + c.id] = now; const a: Ask = { id: s.nextAsk++, at: now, kind, call: c.id, ship: c.ship, other, opts, right, marks, facts: {}, tip: '', said: '', marker: '', good: false, done: 0, why: '' }; s.asks.push(a); look(ctx, s, m, a); if (s.asks.length > 24) s.asks.shift(); ctx.emit('drive.ask', c.ship, { kind }); };
  const since = (kind: AskKind, c: Call) => now - (s.asked[kind + c.id] ?? -1e9), r = ctx.rng('desk'), REASONS = ['clear', 'berth', 'channel', 'tide', 'weather'];
  for (const c of m.calls) {
    if (!c.body || open.some((a) => a.call === c.id)) continue; const why = c.status === 'waitSail' && !c.granted ? mayLeave(ctx, m, c) : (c.status === 'anchor' || (c.status === 'inbound' && c.legs[c.leg]?.tag !== 'anchor' && c.body.y < -15700)) && !c.granted ? mayEnter(ctx, m, c) : undefined;
    if (why !== undefined && !s.ok.includes(c.id)) { const kind = c.status === 'waitSail' ? 'leave' : 'enter'; if (since(kind, c) > (why ? 3 * 3600 : 900)) { ask(kind, c, REASONS, plain(why), why ? ['instruction', 'answer', 'information', 'advice', 'warning'] : ['instruction', 'answer', 'information', 'advice']); return; } }
    if (c.status === 'inbound' && !c.pilot && since('info', c) > 1e8) { const w = Math.round(ctx.num('env.wind')), o = [w, w + 5 + r.int(0, 2), w > 6 ? w - 4 : w + 11].map(String), k = r.int(0, 2); [o[0], o[k]] = [o[k]!, o[0]!]; ask('info', c, o, String(w), ['information', 'answer']); return; }
    if (c.status === 'channel' && c.body.y > -8200 && c.body.y < -6500 && since('speed', c) > 1e8) { s.asked['speed' + c.id] = now; if (r.chance(0.75)) { s.fast = c.id; s.fastAt = now; } }
    if (s.fast === c.id && since('speed', c) >= 60 && since('speed', c) < 600 && !s.asks.some((a) => a.kind === 'speed' && a.call === c.id)) { ask('speed', c, ['slow', 'stop', 'nothing'], 'slow', ['warning', 'instruction', 'advice', 'information']); return; }
    if (['channel', 'outbound', 'inbound'].includes(c.status) && c.body.u > 2 && since('cpa', c) > 1e8) { const o = [...m.boats.filter((b) => b.body.u > 1).map((b) => ({ id: b.id, body: b.body })), ...m.calls.filter((q) => q !== c && q.body && q.body.u > 1).map((q) => ({ id: q.ship, body: q.body! }))].map((q) => ({ ...q, q: cpa(c.body!, q.body), d: hypot(q.body.x - c.body!.x, q.body.y - c.body!.y) })).filter((q) => q.d > 900 && q.d < 7000 && q.q.t > 60).sort((a, b) => a.q.d - b.q.d)[0]; if (o && (o.q.d < 3000 || c.body.y > -11000)) { const list = ['0-500', '500-1500', '1500-3000', '3000+'], right = o.q.d < 500 ? list[0]! : o.q.d < 1500 ? list[1]! : o.q.d < 3000 ? list[2]! : list[3]!; ask('cpa', c, list, right, [], o.id); return; } }
  }
}
const plain = (r: string | null) => (r === null ? 'clear' : r === 'berth' ? 'berth' : r === 'tide' ? 'tide' : ['fog', 'wave', 'wind', 'storm'].includes(r) ? 'weather' : 'channel');
/** What an operator can see on the screens at this moment. With full help the desk also points at the thing that decides. */
function look(ctx: Ctx, s: DriveState, m: CallsState, a: Ask) {
  const c = m.calls.find((q) => q.id === a.call); if (!c) return; const at = (o: Call) => ['alongside', 'working', 'waitSail'].includes(o.status);
  a.facts = a.kind === 'enter' || a.kind === 'leave' ? { berth: a.kind === 'leave' || !m.calls.some((o) => o !== c && at(o) && o.berth === c.berth && Math.abs(o.x - c.x) < (SHIP_TYPES[o.kind].L + SHIP_TYPES[c.kind].L) / 2 + 20), moving: m.calls.filter((o) => o !== c && ['channel', 'turning', 'berthing', 'outbound'].includes(o.status)).length, wind: ctx.num('env.wind'), vis: ctx.num('env.vis'), wave: ctx.num('env.hs'), tide: ctx.num('env.tide'), draught: c.T } : a.kind === 'info' ? { wind: ctx.num('env.wind') } : a.kind === 'speed' ? { speed: (c.body?.u ?? 0) * 1.944, limit: VTS.limit } : {};
  a.tip = s.help < 2 ? '' : a.kind === 'enter' || a.kind === 'leave' ? plain((a.kind === 'enter' ? mayEnter : mayLeave)(ctx, m, c)) : a.right;
}
function reply(ctx: Ctx, s: DriveState, a: Ask, pick: string, marker: string) {
  const m = ctx.peek<CallsState>('calls')!, c = m.calls.find((q) => q.id === a.call), now = ctx.time; if (c && (a.kind === 'enter' || a.kind === 'leave')) { a.right = plain((a.kind === 'enter' ? mayEnter : mayLeave)(ctx, m, c)); a.marks = ['instruction', 'answer', 'information', 'advice', ...(a.right === 'clear' ? [] : ['warning' as Marker])]; }
  a.said = pick; a.marker = marker; a.done = now; a.good = pick === a.right; a.why = a.right; const voice = !a.marks.length || a.marks.includes(marker as Marker); s.handled++; s.replies.push(now - a.at); s.off.push(a.good ? (voice ? 100 : 70) : pick === 'clear' || a.right === 'clear' ? 0 : a.kind === 'enter' || a.kind === 'leave' ? 40 : 0);
  if (now - a.at > VTS.answer) lose(ctx, s, 'late'); if ((a.kind === 'enter' || a.kind === 'leave') && pick === 'clear') { if (a.good) s.ok.push(a.call); else lose(ctx, s, 'unsafe'); } if (a.kind === 'speed') { if (pick === 'slow' || pick === 'stop') s.fast = ''; else lose(ctx, s, 'missed'); }
  ctx.emit('drive.say', a.ship, { kind: a.kind, good: a.good }, s.last);
}
