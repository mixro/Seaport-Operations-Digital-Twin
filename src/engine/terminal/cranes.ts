import { clamp } from '../core/math';
import type { Ctx } from '../core/module';
import { CONTAINER as C, QUAY, STS } from '@/seed/site';
import { bays, depthOf, cell, openSlot, settle, shipAt, topOf, uncell, wants40 } from './stow';
import { COVER, DRIVE, quayLane, RMG, ROW_W, RTG_ROW, STRIPS, V, RAIL_STRIP } from '@/seed/terminal';
import { PARAMS } from '@/seed/params';
import { subOfCrane } from '@/seed/power';
import { SHIP_TYPES } from '@/seed/ships';
import { loadY } from '../drive/hand';
import { HAND } from '@/seed/drive';
import { above, choose, grid, height, place, reserve, take, trainAt, yardAt } from './slots';
import type { DriveState } from '../modules/drive';
import type { Box, BayWork, Crane, Lift, Place, ShipWork, TerminalState, Vehicle } from './types';

type Pt = { x: number; y: number; /** underside of the spreader above the pavement */ h: number };
type Drive = { hoist: number; hoistEmpty: number; trolley: number; gantry: number; aHoist: number; aTrolley: number; top: number; clear: number };
const LAND = DRIVE.land + C.h;
/** One axis with limited speed and acceleration. */
function axis(p: number, v: number, goal: number, max: number, a: number): [number, number] {
  const d = goal - p, m = Math.abs(d); if (m < 0.04 && Math.abs(v) < 0.3) return [goal, 0]; const w = Math.sign(d) * Math.min(max, Math.sqrt(1.6 * a * m), m), n = clamp(w, v - a * 1.4, v + a); return n * d > 0 && Math.abs(n) >= m ? [goal, 0] : [p + n, n];
}
export const boxOnVehicle = (v: Vehicle, b: Box) => { const o = b.size === 40 ? 0 : v.load[0] === b.id ? 3.08 : -3.08, e = v.h >= 0 ? 1 : -1; return { x: v.x + (v.stop.k === 'strip' ? o : o * e), y: v.y }; };
/** Moves the crane through one lift. A point is null while the vehicle has not arrived; the crane then waits above it. */
function run(c: Crane, d: Drive, pick: Pt | null, drop: Pt | null, wait: { x: number; y: number }, high: number, mayGo: (x: number) => number): 'pick' | 'drop' | null {
  const at = c.phase < 4 ? pick : drop, x = at?.x ?? wait.x, y = at?.y ?? wait.y, full = c.boxes.length > 0 || c.phase >= 4, vh = full ? d.hoist : d.hoistEmpty;
  switch (c.phase) {
    case 1: case 5: { // rise, then travel
      const safe = c.h >= high - 0.5, gx = mayGo(x); [c.h, c.vh] = axis(c.h, c.vh, high, vh, d.aHoist); if (safe || Math.abs(y - c.y) < 0.3) [c.y, c.vy] = axis(c.y, c.vy, y, d.trolley, d.aTrolley); if (safe || Math.abs(x - c.x) < 0.5 || c.kind === 'sts') [c.x, c.vx] = axis(c.x, c.vx, gx, d.gantry * (full && c.kind === 'rtg' ? 0.54 : 1), 0.25);
      if (at && Math.abs(c.x - x) < 0.06 && Math.abs(c.y - y) < 1.2) { c.phase++; c.vx = 0; } return null; }
    case 2: case 6: { [c.y, c.vy] = axis(c.y, c.vy, y, d.trolley, d.aTrolley); if (!at) return null; const near = Math.abs(c.y - y) < 0.05; [c.h, c.vh] = axis(c.h, c.vh, near ? at.h : Math.max(at.h, c.h - 2), vh, d.aHoist); if (near && Math.abs(c.h - at.h) < 0.05) { c.vh = c.vy = 0; if (c.timer-- <= 0) { c.phase++; return c.phase === 3 ? 'pick' : 'drop'; } } return null; }
    default: return null;
  }
}
/** A person drives this crane now. The load follows the levers, and the work goes on when the twist locks turn. */
const byHand = (ctx: Ctx, c: Crane) => { const d = ctx.peek<DriveState>('drive'); return d?.phase === 'live' && d.asset === c.id ? d : null; };
function follow(d: DriveState, c: Crane, pick: Pt | null, drop: Pt | null): 'pick' | 'drop' | null {
  const r = d.rig, full = c.phase >= 4, p = full ? drop : pick; c.aim = p ? { k: full ? 'drop' : 'pick', x: p.x, y: p.y, h: p.h } : null; if (!r || !d.active) return null; const y = loadY(r, HAND[c.kind as 'sts' | 'rtg'].pivot); c.vx = r.x - c.x; c.vy = r.vt; c.vh = r.vh; c.x = r.x; c.y = y; c.h = r.h;
  if (!full && r.held) { c.phase = 3; return 'pick'; } if (full && !r.held) { c.phase = 7; return 'drop'; } c.phase = full ? 5 : 1; return null;
}
const dead = (c: Crane) => c.state === 'fault' || c.state === 'service';
const quiet = (c: Crane) => { c.vx = c.vy = c.vh = 0; };
/** Runs at each step. Cranes with a fault, without power or in too much wind stand still with the brakes on. */
export function stopped(ctx: Ctx, s: TerminalState, c: Crane): boolean {
  const type = c.kind === 'sts' ? 'sts.trip' : c.kind === 'rtg' ? 'rtg.out' : 'rmg.out';
  if (ctx.fault(type, c.id)) { quiet(c); c.state = 'fault'; return true; } if (!ctx.flag(`pwr.${subOfCrane(c.kind, Number(c.id.split('-')[1]), c.row)}.normal`, true) && ctx.get('pwr.rescue') !== c.id) { quiet(c); c.state = 'power'; return true; }
  if (!c.lift && (ctx.flag('stop.' + c.id) || ctx.flag('work.' + c.id))) { quiet(c); c.state = 'service'; return true; }
  if (c.kind === 'sts') { if (ctx.fault('sts.spreader', c.id) || c.state === 'stuck') { if (c.state !== 'stuck' && c.phase >= 4) { c.state = 'stuck'; s.stuck = 0; } if (c.state === 'stuck') { quiet(c); return true; } } }
  if (c.kind === 'sts' && ctx.fault('crane.fail', c.id)) { quiet(c); c.state = 'fault'; return true; } if (c.kind === 'sts' && ctx.flag('quay.railWork')) { quiet(c); c.state = 'safety'; return true; }
  if (c.lift && c.phase > 0) return false; if (c.kind === 'sts' && c.call && (ctx.get('safe.ship') === c.call || ctx.get('mar.snap') === c.call)) { c.state = 'safety'; return true; } if (c.pinned || (c.kind === 'sts' && ctx.flag('plan.cranes'))) { c.state = 'pinned'; return true; } if (c.halt) { c.state = 'stopped'; return true; }
  if (ctx.num('env.gust') > PARAMS.limits.craneStop) { c.state = 'wind'; return true; } if (c.state === 'wind' && ctx.num('env.gust') > PARAMS.limits.craneStop - 2) return true; return false;
}
const locking = (ctx: Ctx, fine: number) => DRIVE.lock + Math.round(ctx.rng('cranes').range(2, fine));
function begin(ctx: Ctx, c: Crane, l: Lift) {
  c.lift = l; c.phase = 1; c.timer = locking(ctx, c.kind === 'sts' ? 14 : 10) + ctx.num('it.paper') * (c.kind === 'sts' ? 0.5 : 1); c.state = 'work'; // without the system each lift is checked by radio and on paper
  const p = ctx.num('it.wrong'); if (p && l.kind === 'get' && ctx.rng('wrong').chance(p)) { c.timer += 170; const y = ctx.peek<TerminalState>('yard'); if (y) y.log.wrong++; ctx.emit('box.wrong', 'BOX-' + l.boxes[0], { crane: c.id }, ctx.causeOf('it.wrong')); } // the number does not fit: put it back and look for the right one
}
const say = (c: Crane, st: Crane['state']) => { c.state = st; };
export const onLane = (v: Vehicle) => v.load[0] || v.load[1];

// Quay cranes ----------------------------------------------------------------------------------------------------------
const laneOf = (c: Crane) => quayLane(c.row);
export const holdLoad = (w: ShipWork, q: BayWork) => q.load.filter((x) => uncell(bays(w.kind), x % 100000).tier < bays(w.kind).hold).length;
/** What this bay needs next. Deck, hatch covers, hold, then the same way back up. */
export function stage(w: ShipWork, q: BayWork): 'dis' | 'open' | 'load' | 'close' | 'deck' | null {
  const b = bays(w.kind), first = q.dis[0]; if (first !== undefined && uncell(b, first).tier >= b.hold) return 'dis'; if (q.open.length) return 'open'; if (first !== undefined) return 'dis'; if (holdLoad(w, q)) return 'load'; if (q.close.length) return 'close'; return q.load.length ? 'deck' : null;
}
const bayX = (w: ShipWork, b: number) => w.x + bays(w.kind).a[b]!;
const GAP = 28;
/** Next bay for a crane: in its part of the ship, away from the other cranes, and rather further west, so that waiting tractors need not go round. */
function pickBay(s: TerminalState, w: ShipWork, c: Crane): number {
  const mates = s.cranes.filter((o) => o.kind === 'sts' && o.call === w.call), n = mates.length, me = mates.indexOf(c), open = w.bays.filter((q) => !q.done && q.crane < 0); if (!open.length) return -1; const todo = w.bays.filter((q) => !q.done), left = todo.reduce((a, q) => a + q.dis.length + q.load.length, 0) || 1;
  let lo = -Infinity, hi = Infinity; mates.forEach((o, i) => { if (o === c || o.bay < 0) return; const x = bayX(w, o.bay); if (i < me) lo = Math.max(lo, x + GAP * (me - i)); else hi = Math.min(hi, x - GAP * (i - me)); }); for (const o of s.cranes) if (o.kind === 'sts' && o.call !== w.call && o.call !== null && o.bay >= 0) { const k = s.cranes.indexOf(o); if (k < c.row) lo = Math.max(lo, o.goal + GAP * (c.row - k)); else hi = Math.min(hi, o.goal - GAP * (k - c.row)); }
  let best = -1, low = Infinity, sum = 0; for (const q of todo) { const mid = (sum + (q.dis.length + q.load.length) / 2) / left; sum += q.dis.length + q.load.length; if (q.crane >= 0) continue; const x = bayX(w, q.b); if (x < lo || x > hi) continue; const zone = Math.max(0, me / n - mid, mid - (me + 1) / n), cost = Math.abs(x - c.x) + (x > c.x ? 12 : 0) + zone * 900 + (house(w, c.x, x) ? 160 : 0); if (cost < low) { low = cost; best = w.bays.indexOf(q); } } return best < 0 ? -1 : w.bays[best]!.b;
}
/** Slots for which no container is left are taken off the plan. */
function noBoxes(s: TerminalState, w: ShipWork, q: BayWork) {
  settle(w, q);
  for (const big of [true, false]) { let extra = -[...w.list, ...w.sent].filter((id) => (s.boxes[id]?.size === 40) === big).length; for (const z of w.bays) extra += z.load.filter((x) => wants40(x) === big).length; for (let i = q.load.length - 1; i >= 0 && extra > 0; i--) if (wants40(q.load[i]!) === big) { q.load.splice(i, 1); extra--; w.nLoad--; } }
}
/** A crane without a free bay asks its neighbour to go on in another bay, when there is one. */
function askRoom(s: TerminalState, w: ShipWork, c: Crane) {
  const mates = s.cranes.filter((o) => o.kind === 'sts' && o.call === w.call), open = w.bays.filter((q) => !q.done && q.crane < 0 && q.dis.length + q.load.length > 12);
  for (const d of [-1, 1]) {
    const o = mates[mates.indexOf(c) + d], far = mates[mates.indexOf(c) + 2 * d], back = mates[mates.indexOf(c) - d]; if (!o || o.bay < 0 || o.shift >= 0) continue;
    for (const q of open) { const x = bayX(w, q.b); if (back && back.bay >= 0 && (x - bayX(w, back.bay)) * d < GAP) continue; const to = open.filter((z) => { const y = bayX(w, z.b); return (y - x) * d >= GAP && (!far || far.bay < 0 || (bayX(w, far.bay) - y) * d >= GAP) && !house(w, o.x, y); }).sort((a, b) => Math.abs(bayX(w, a.b) - o.x) - Math.abs(bayX(w, b.b) - o.x))[0]; if (to) { o.shift = to.b; return; } }
  }
}
/** The accommodation is higher than a lowered boom. */
const house = (w: ShipWork, a: number, b: number) => { const h = w.kind === 'large' ? 72 : w.kind === 'medium' ? -66 : -53, x = w.x + h; return w.kind !== 'feeder' && (a - x) * (b - x) < 0; };
export const workAt = (w: ShipWork, b: number) => w.bays.find((q) => q.b === b);
export function stepSts(ctx: Ctx, s: TerminalState, c: Crane, tide: number, done: (v: Vehicle) => void, landed: (v: Vehicle, boxes: Box[]) => void) {
  const now = ctx.time, w = c.call ? s.ships[c.call] : undefined, slow = ctx.get('pwr.rescue') === c.id, wantBoom = slow ? 1 : c.wantBoom ?? (w?.ready && !c.pinned ? 0 : 1); if (stopped(ctx, s, c)) { if (c.state === 'pinned' && c.boom < 1 && c.phase === 0) c.boom = Math.min(1, c.boom + 1 / DRIVE.sts.boom); return; }
  if (slow && now % 4) return; // on generators one crane may finish its lift and raise its boom, at a quarter of the speed
  if (!c.lift && c.bay >= 0 && w && Math.abs(c.goal - c.x) > 1 && house(w, c.x, c.goal) && c.boom < 1) { c.boom = Math.min(1, c.boom + 1 / DRIVE.sts.boom); [c.y, c.vy] = axis(c.y, c.vy, 18, 4, 0.6); return say(c, 'boom'); }
  const crossing = !!w && c.bay >= 0 && house(w, c.x, c.goal);
  if (!c.lift && !crossing && c.boom !== wantBoom) { c.boom = clamp(c.boom + Math.sign(wantBoom - c.boom) / DRIVE.sts.boom, 0, 1); [c.y, c.vy] = axis(c.y, c.vy, 18, 4, 0.6); [c.h, c.vh] = axis(c.h, c.vh, 34, 1.5, 0.6); return say(c, 'boom'); }
  const makeRoom = () => { const k = s.cranes.indexOf(c), a = s.cranes[k - 1], b = s.cranes[k + 1]; let g = c.goal; if (a?.kind === 'sts' && a.goal > g - GAP) g = a.goal + GAP + 4; if (b?.kind === 'sts' && b.call && b.goal < g + GAP) g = b.goal - GAP - 4; c.goal = clamp(g, 6 + k * GAP, 794 - (5 - k) * GAP); [c.x, c.vx] = axis(c.x, c.vx, room(s, c, c.goal), DRIVE.sts.gantry, 0.25); };
  if (!w?.ready) { makeRoom(); return say(c, 'idle'); }
  c.busy++;
  if (!c.lift) {
    if (w.stopped) return say(c, 'stopped'); let q = c.bay >= 0 ? workAt(w, c.bay) : undefined;
    if (q && c.shift >= 0) { const to = workAt(w, c.shift)!; if (!to.done && to.crane < 0) { q.crane = -1; c.bay = c.shift; to.crane = c.row; c.goal = bayX(w, c.bay); q = to; for (const v of s.veh) if (v.stop.k === 'quay' && v.stop.crane === c.row) v.here = false; } c.shift = -1; } if (q && !stage(w, q)) { q.done = true; q.crane = -1; c.bay = -1; q = undefined; }
    if (!q) { const b = pickBay(s, w, c); if (b < 0) { if (now % 30 === 0 && now - c.free > 300) askRoom(s, w, c); makeRoom(); return say(c, w.bays.every((z) => z.done) ? 'idle' : 'blocked'); } c.bay = b; q = workAt(w, b)!; q.crane = c.row; c.goal = bayX(w, b); for (const v of s.veh) if (v.stop.k === 'quay' && v.stop.crane === c.row) v.here = false; }
    if (Math.abs(c.x - c.goal) > 0.05 && Math.abs(c.x - c.goal) > 3.3) { [c.h, c.vh] = axis(c.h, c.vh, DRIVE.sts.top, 3, 0.6); if (c.h > DRIVE.sts.top - 4) { [c.x, c.vx] = axis(c.x, c.vx, room(s, c, c.goal), DRIVE.sts.gantry, 0.25); } return say(c, Math.abs(room(s, c, c.goal) - c.goal) > 1 ? 'blocked' : 'move'); }
    const st = stage(w, q)!, b = bays(w.kind), v = s.veh.find((o) => o.stop.k === 'quay' && o.stop.crane === c.row && o.here); const lift = (l: Lift) => { c.settle = Math.max(topOf(w, tide, q.b) + C.h + DRIVE.sts.clear, 21.5); begin(ctx, c, l); };
    if (st === 'dis') { if (v && v.job !== 'dis') { done(v); return; } const i = q.dis[0]!, u = uncell(b, i), id = w.cells[i]!, bx = s.boxes[id]!, i2 = q.dis[1], twin = bx.size === 20 && i2 === i + 1; const from: Place = ['ship', w.call, u.bay, u.row, u.tier, twin ? 0 : u.half]; c.len = bx.size === 20 && !twin ? 20 : 40; return lift({ boxes: twin ? [id, w.cells[i2]!] : [id], from, to: ['vehicle', ''], veh: null, kind: 'dis' }); }
    if (st === 'open' || st === 'close') { const p = (st === 'open' ? q.open : q.close)[0]!; c.len = 40; return lift({ boxes: [], from: ['ship', w.call, q.b, p, b.hold, 0], to: ['ship', w.call, q.b, p, b.hold, 0], veh: null, kind: st }); }
    if (!v) { if (now % 60 === 0) noBoxes(s, w, q); [c.y, c.vy] = axis(c.y, c.vy, laneOf(c), DRIVE.sts.trolley, 0.6); [c.h, c.vh] = axis(c.h, c.vh, 12, 3, 0.6); return say(c, 'wait'); }
    if (v.job !== 'load' || !onLane(v)) { done(v); return; }
    const a = s.boxes[v.load[1] || v.load[0]]!, a2 = v.load[0] && v.load[1] && v.load[0] !== v.load[1] ? s.boxes[v.load[0]]! : null, n = openSlot(w, q, a.size, st === 'deck'); if (n < 0) { noBoxes(s, w, q); if (openSlot(w, q, a.size, st === 'deck') < 0) { v.why = 'noslot'; done(v); } return; }
    const k = q.load[n]!, i = k % 100000, u = uncell(b, i), both = a2 && !wants40(k) && u.half === 0 && q.load.includes(i + 1) && (u.tier === 0 || u.tier === b.hold || w.cells[i - 1] !== 0); q.load.splice(n, 1); if (both) q.load.splice(q.load.indexOf(i + 1), 1);
    c.len = a.size === 20 && !both ? 20 : 40; return lift({ boxes: both ? [a.id, a2.id] : [a.id], from: ['vehicle', v.id], to: ['ship', w.call, u.bay, u.row, u.tier, u.half], veh: v.id, kind: 'load' });
  }
  const l = c.lift, d = DRIVE.sts; let pick: Pt | null = null, drop: Pt | null = null; const wait = { x: c.goal, y: laneOf(c) }, top = (p: Place, size: number) => { const q = shipAt(w, tide, p[2] as number, p[3] as number, p[4] as number, p[5] as number, size); return { x: q.x, y: q.y, h: q.z - QUAY + C.h }; };
  if (l.kind === 'open' || l.kind === 'close') {
    const B = SHIP_TYPES[w.kind].B, P = bays(w.kind).panels, p = l.from[3] as number, on = { x: c.goal, y: -1.9 - B / 2 + ((P - 1) / 2 - p) * ((bays(w.kind).rows / P) * ROW_W), h: tide - w.T + depthOf(w.kind) + COVER - QUAY }, q = workAt(w, c.bay)!, land = { x: c.goal, y: 43, h: 0.9 + (l.kind === 'open' ? w.covers.filter((z) => z[0] === c.bay).length : w.covers.filter((z) => z[0] === c.bay).length - 1) * 0.9 }; [pick, drop] = l.kind === 'open' ? [on, land] : [land, on];
    const r = run(c, d, pick, drop, wait, c.settle, (x) => x); if (r === 'pick') { c.phase = 4; if (l.kind === 'close') w.covers.splice(w.covers.findIndex((z) => z[0] === c.bay && z[1] === p), 1); c.phase = 5; c.timer = locking(ctx, 16); } else if (r === 'drop') { c.phase = 0; c.lift = null; c.free = now; if (l.kind === 'open') { q.open.shift(); q.opened++; w.covers.push([c.bay, p]); } else { q.close.shift(); q.closed++; } }
    return say(c, 'work');
  }
  const size = c.len, v = l.veh ? s.veh.find((o) => o.id === l.veh) : undefined, sit = (o: Vehicle): Pt => ({ x: size === 40 ? o.x : o.x + (l.kind === 'load' ? (o.load[1] === l.boxes[0] ? 3.08 : -3.08) : 3.08), y: laneOf(c), h: LAND });
  if (l.kind === 'dis') { pick = top(l.from, size); if (c.phase >= 4) { let o = v; if (!o) { o = s.veh.find((z) => z.stop.k === 'quay' && z.stop.crane === c.row && z.here); if (o && (o.job !== 'dis' || onLane(o))) { done(o); o = undefined; } if (o) l.veh = o.id; } drop = o ? sit(o) : null; } }
  else { if (c.phase < 4 && v) pick = sit(v); drop = top(l.to, size); }
  const me = byHand(ctx, c), r = me ? follow(me, c, pick, drop) : run(c, d, pick, drop, wait, c.settle, (x) => x); say(c, c.phase === 5 && !drop && Math.abs(c.y - wait.y) < 1 ? 'wait' : 'work');
  if (r === 'pick') {
    c.boxes = [...l.boxes]; c.phase = 5; c.timer = locking(ctx, 16);
    if (l.kind === 'dis') { const q = workAt(w, c.bay)!; for (const id of l.boxes) { const i = w.cells.indexOf(id); w.cells[i] = 0; if (w.cells[i + 1] === id) w.cells[i + 1] = 0; q.dis.splice(q.dis.indexOf(i), 1); } } else if (v) { v.load = v.load.map((id) => (l.boxes.includes(id) ? 0 : id)) as [number, number]; if (!onLane(v)) done(v); }
    for (const id of l.boxes) s.boxes[id]!.at = ['crane', c.id];
  } else if (r === 'drop') {
    const n = l.boxes.length; c.phase = 0; c.lift = null; c.boxes = []; c.free = now; c.total += n; for (let i = 0; i < n; i++) c.moves.push(now); s.log.quay += n; if (n > 1) s.log.twins++; s.log.lifts++;
    if (l.kind === 'dis' && v) { v.load = size === 40 && n === 1 ? [l.boxes[0]!, l.boxes[0]!] : n === 2 ? [l.boxes[1]!, l.boxes[0]!] : [0, l.boxes[0]!]; for (const id of l.boxes) { s.boxes[id]!.at = ['vehicle', v.id]; s.boxes[id]!.arrived = now; } w.did += n; landed(v, l.boxes.map((id) => s.boxes[id]!)); }
    else { const p = l.to as Extract<Place, ['ship', ...unknown[]]>, b = bays(w.kind); l.boxes.forEach((id, k) => { const x = s.boxes[id]!, half = p[5] + k, i = cell(b, p[2], p[3], p[4], half); x.at = ['ship', w.call, p[2], p[3], p[4], half]; w.cells[i] = id; if (x.size === 40) w.cells[i + 1] = id; w.sent.splice(w.sent.indexOf(id), 1); delete x.due; }); w.loaded += n; }
  }
}
/** A quay crane keeps its distance from its neighbours. */
function room(s: TerminalState, c: Crane, x: number) { const a = s.cranes[c.row - 1], b = s.cranes[c.row + 1]; let g = x; if (a?.kind === 'sts') g = Math.max(g, a.x + GAP - 0.5); if (b?.kind === 'sts') g = Math.min(g, b.x - GAP + 0.5); return x > c.x ? Math.max(c.x, Math.min(x, g)) : Math.min(c.x, Math.max(x, g)); }

// Yard and rail cranes -------------------------------------------------------------------------------------------------
const RGAP = 22;
const rowOf = (c: Crane) => (c.kind === 'rmg' ? 8 : c.row);
const span = (kind: Crane['kind']) => (kind === 'rmg' ? [20, 800] : [-38, 800]) as [number, number];
const inRow = (v: Vehicle) => (v.stop.k === 'strip' ? (v.stop.strip === RAIL_STRIP ? 8 : Math.floor(v.stop.strip / 3)) : -1);
const road = (x: number) => { for (const r of [V[1], V[2]]) if (Math.abs(x - r) < 15) return x < r ? r - 15 : r + 15; return x; };
export const onRoad = (s: TerminalState, c: number, row: number) => s.cranes.some((o) => o.kind === 'rtg' && o.row === row && Math.abs(o.x - V[c]!) < 13);
/** x positions a vehicle's work needs. */
function reach(s: TerminalState, v: Vehicle): [number, number] { if (v.stop.k !== 'strip') return [0, 0]; const xs = [v.stop.x]; for (const id of v.stop.put) { const t = s.boxes[id]?.to; if (t && v.stop.strip < 24) xs.push(yardAt(t[0], t[1], t[2], 0, s.boxes[id]!.size).x); } for (const id of v.stop.get) { const b = s.boxes[id]; if (b?.at[0] === 'yard') xs.push(yardAt(b.at[1], b.at[2], b.at[3], 0, b.size).x); } return [Math.min(...xs) - 4, Math.max(...xs) + 4]; }
/** Gives the vehicles that wait longest to the nearest free crane of their row. Cranes in a row cannot pass each other. */
export function matchCranes(ctx: Ctx, s: TerminalState) {
  const wait = s.veh.filter((v) => v.stop.k === 'strip' && (v.here || (v.hx !== null && Math.abs(v.stop.x - v.x) < 60)) && (v.stop.put.length || v.stop.get.length) && v.since <= ctx.time && !s.cranes.some((c) => c.veh === v.id)).sort((a, b) => (a.here ? a.since : ctx.time) - (b.here ? b.since : ctx.time) || (a.id < b.id ? -1 : 1));
  for (const v of wait) {
    if (v.stop.k === 'strip' && s.shut.includes(v.stop.strip)) continue; const row = inRow(v), mates = s.cranes.filter((c) => c.kind !== 'sts' && rowOf(c) === row), [lo, hi] = reach(s, v), [e0, e1] = span(row === 8 ? 'rmg' : 'rtg'); let best: Crane | null = null, low = Infinity;
    mates.forEach((c, k) => {
      if (c.veh || c.lift || dead(c) || c.state === 'wind' || c.state === 'power' || c.halt) return; if (lo < e0 + RGAP * k || hi > e1 - RGAP * (mates.length - 1 - k)) return;
      for (let j = 0; j < mates.length; j++) { const o = mates[j]!; if (o === c || (!o.veh && !o.lift && !dead(o))) continue; const [a, b] = o.veh ? [o.lo, o.hi] : [o.x, o.x], n = Math.abs(j - k); if (j < k ? lo < b + RGAP * n : hi > a - RGAP * n) return; }
      const cost = Math.abs(c.x - v.x); if (cost < low) { low = cost; best = c; }
    });
    if (best) { const c = best as Crane; c.veh = v.id; c.lo = lo; c.hi = hi; c.goal = (v.stop as { x: number }).x; }
  }
}
/** Where a yard crane may go now, and a push for free neighbours that stand in the way. */
function clearTo(s: TerminalState, c: Crane, x: number): number {
  const mates = s.cranes.filter((o) => o.kind === c.kind && rowOf(o) === rowOf(c)), k = mates.indexOf(c), dir = Math.sign(x - c.x); if (!dir) return x; const o = mates[k + dir]; if (!o) return x; const gap = (o.x - c.x) * dir, need = (o.x - x) * dir;
  if (need < RGAP && !o.veh && !o.lift && !dead(o)) { const [a, b] = span(c.kind); let g = x + dir * (RGAP + 6); if (c.kind === 'rtg') for (const r of [V[1], V[2]]) if (Math.abs(g - r) < 15) g = r + dir * 15; o.goal = clamp(g, a, b); } return gap - RGAP < Math.abs(x - c.x) ? c.x + dir * Math.max(0, gap - RGAP) : x;
}
export function stepGantry(ctx: Ctx, s: TerminalState, c: Crane, done: (v: Vehicle) => void) {
  const d = DRIVE[c.kind as 'rtg' | 'rmg']; if (stopped(ctx, s, c)) return; const now = ctx.time; if (c.kind === 'rtg' && s.leak && !s.leak.done && c.row === 7 && !c.lift) return say(c, 'stopped');
  const v = c.veh ? s.veh.find((o) => o.id === c.veh) : undefined; if (c.veh && !v) { c.veh = null; }
  const go = (x: number) => clearTo(s, c, x), rest = c.kind === 'rmg' ? RMG.south + 6 : yardAt(c.row * 3, 0, 5, 0, 40).y;
  if (!c.lift) {
    if (!v) { if (Math.abs(c.goal - c.x) > 0.1) { [c.h, c.vh] = axis(c.h, c.vh, d.top, d.hoistEmpty, d.aHoist); if (c.h > d.top - 1.5) [c.x, c.vx] = axis(c.x, c.vx, go(c.goal), d.gantry, 0.25); return say(c, 'move'); } c.vx = 0; return say(c, 'idle'); }
    c.busy++; const st = v.stop as Extract<Vehicle['stop'], { k: 'strip' }>;
    if (st.k !== 'strip') { c.veh = null; return; }
    const put = st.put[0], get = st.get[0];
    if (put !== undefined) { const b = s.boxes[put]!; if (!v.here) { near(c, d, v.stop.k === 'strip' ? v.stop.x : c.x, rest, go); return; } c.len = b.size; if (!b.to && st.strip < 24) { const to = choose(s, b, () => 0, st.strip, v.x); if (!to) { say(c, 'blocked'); return; } reserve(s, b, to); } return begin(ctx, c, { boxes: [put], from: ['vehicle', v.id], to: ['yard', 0, 0, 0, 0], veh: v.id, kind: 'put' }); }
    if (get !== undefined) {
      const b = s.boxes[get]!; if (b.at[0] === 'yard') { const top = above(s, b); if (top.length) { const o = s.boxes[top[0]!]!, p = o.at as Extract<Place, ['yard', ...unknown[]]>, [lo, hi] = bounds(s, c); if (byHand(ctx, c)) { c.len = o.size; s.log.shifts++; return begin(ctx, c, { boxes: [o.id], from: o.at, to: ['yard', p[1], p[2], p[3], 0], veh: null, kind: 'shift' }); } const to = choose(s, o, () => 0, p[1], yardAt(p[1], p[2], p[3], 0, o.size).x, [p[1], p[2], p[3]], [lo, hi]) ?? choose(s, o, () => 0, p[1], c.x, [p[1], p[2], p[3]], [lo, hi], undefined, true); if (!to) { /* no free stack between the neighbours: let them work first */ c.veh = null; v.since = now + 120; c.goal = c.x; return say(c, 'blocked'); } reserve(s, o, to); c.len = o.size; s.log.shifts++; const tx = yardAt(to[0], to[1], to[2], 0, o.size).x; c.lo = Math.min(c.lo, tx - 4); c.hi = Math.max(c.hi, tx + 4); return begin(ctx, c, { boxes: [o.id], from: o.at, to: ['yard', ...to, 0], veh: null, kind: 'shift' }); } }
      if (b.at[0] !== 'yard' && b.at[0] !== 'train') { st.get.shift(); return; } c.len = b.size; return begin(ctx, c, { boxes: [get], from: b.at, to: ['vehicle', v.id], veh: v.id, kind: 'get' });
    }
    c.veh = null; c.goal = road(c.x); done(v); return;
  }
  c.busy++; const l = c.lift, b = s.boxes[l.boxes[0]!]!, put = l.kind === 'put'; const spot = (): Pt | null => { if (l.kind === 'put' && v && v.stop.k === 'strip' && v.stop.strip === RAIL_STRIP) { const t = trainOf(s, b.id); if (!t) return null; const q = trainAt(t.t.x, t.t.track, t.w, t.k, b.size); return { x: q.x, y: q.y, h: q.z - QUAY + C.h }; } const to = b.to; if (!to) return null; const q = yardAt(to[0], to[1], to[2], height(grid(s), to[0], to[1], to[2]), b.size); return { x: q.x, y: q.y, h: q.z - QUAY + C.h }; };
  const source = (): Pt | null => { if (b.at[0] === 'yard') { const q = yardAt(b.at[1], b.at[2], b.at[3], b.at[4], b.size); return { x: q.x, y: q.y, h: q.z - QUAY + C.h }; } if (b.at[0] === 'train') { const t = s.trains.find((o) => o.id === b.at[1])!, q = trainAt(t.x, t.track, b.at[2] as number, b.at[3] as number, b.size); return { x: q.x, y: q.y, h: q.z - QUAY + C.h }; } return null; };
  const onV = (o: Vehicle, front: boolean): Pt => ({ x: o.x + (b.size === 40 ? 0 : front ? 3.08 : -3.08), y: o.y, h: LAND }); let pick: Pt | null = null, drop: Pt | null = null;
  if (put) { if (v && c.phase < 4) pick = onV(v, v.load[0] === b.id); drop = c.phase >= 4 ? spot() : null; } else { if (c.phase < 4) pick = source(); drop = c.phase < 4 ? null : l.kind === 'shift' ? spot() : v?.here ? onV(v, !v.load[0]) : null; }
  const me = c.kind === 'rtg' ? byHand(ctx, c) : null; if (me) { c.range = bounds(s, c); c.lo = Math.min(c.lo, c.x - 4); c.hi = Math.max(c.hi, c.x + 4); if (l.kind === 'shift' && c.phase >= 4 && me.put && !b.to) { reserve(s, b, me.put); drop = spot(); } }
  else if (l.kind === 'shift' && c.phase >= 4 && !b.to) { const [lo, hi] = bounds(s, c), from = l.from as Extract<Place, ['yard', ...unknown[]]>, to = choose(s, b, () => 0, from[1], c.x, undefined, [lo, hi], undefined, true); if (!to) return say(c, 'blocked'); reserve(s, b, to); drop = spot(); } // the person stopped driving with the load in the air
  const r = me ? follow(me, c, pick, drop) : run(c, d, pick, drop, { x: v?.stop.k === 'strip' ? v.stop.x : c.x, y: STRIPS[c.kind === 'rmg' ? RAIL_STRIP : c.row * 3]!.yH }, d.top, go); say(c, 'work');
  if (r === 'pick') { if (b.at[0] === 'yard') take(s, b); else if (b.at[0] === 'train') { const t = s.trains.find((o) => o.id === b.at[1])!, w = b.at[2] as number; t.cells[w] = t.cells[w]!.map((q) => (q === b.id ? 0 : q)); t.bring.splice(t.bring.indexOf(b.id), 1); } else if (v) v.load = v.load.map((q) => (q === b.id ? 0 : q)) as [number, number]; b.at = ['crane', c.id]; c.boxes = [b.id]; c.phase = 5; c.timer = locking(ctx, 10); }
  else if (r === 'drop') {
    c.phase = 0; c.lift = null; c.boxes = []; c.total++; c.moves.push(now); s.log.lifts++;
    if (l.kind === 'get' && v) { b.at = ['vehicle', v.id]; if (b.size === 40) v.load = [b.id, b.id]; else if (!v.load[0]) v.load[0] = b.id; else v.load[1] = b.id; const st = v.stop as Extract<Vehicle['stop'], { k: 'strip' }>; st.get.splice(st.get.indexOf(b.id), 1); }
    else if (put && v && v.stop.k === 'strip') { v.stop.put.splice(v.stop.put.indexOf(b.id), 1); if (v.stop.strip === RAIL_STRIP) { const t = trainOf(s, b.id)!; t.t.cells[t.w] = t.t.cells[t.w]!.map((q) => (q === -b.id ? b.id : q)); b.at = ['train', t.t.id, t.w, t.k]; delete b.due; t.t.put++; } else put2(s, b); }
    else put2(s, b);
  }
}
const put2 = (s: TerminalState, b: Box) => { const t = b.to!; if (!place(s, b, t[0], t[1], t[2])) throw new Error('stack is full'); };
export function trainOf(s: TerminalState, id: number) { for (const t of s.trains) for (let w = 0; w < t.cells.length; w++) { const k = t.cells[w]!.indexOf(-id); if (k >= 0) return { t, w, k }; } return null; }
function near(c: Crane, d: Drive, x: number, y: number, go: (x: number) => number) { [c.h, c.vh] = axis(c.h, c.vh, d.top, d.hoistEmpty, d.aHoist); if (c.h > d.top - 1.5) { [c.x, c.vx] = axis(c.x, c.vx, go(x), d.gantry, 0.25); [c.y, c.vy] = axis(c.y, c.vy, y, d.trolley, d.aTrolley); } say(c, 'move'); }
/** The part of the row that this crane can use without disturbing a busy neighbour. */
function bounds(s: TerminalState, c: Crane): [number, number] { const mates = s.cranes.filter((o) => o.kind === c.kind && rowOf(o) === rowOf(c)), k = mates.indexOf(c); const [e0, e1] = span(c.kind); let lo = e0 + RGAP * k, hi = e1 - RGAP * (mates.length - 1 - k); mates.forEach((o, j) => { if (o === c || (!o.veh && !o.lift && !dead(o))) return; if (dead(o) && !o.veh) { if (j < k) lo = Math.max(lo, o.x + RGAP * (k - j)); else hi = Math.min(hi, o.x - RGAP * (j - k)); return; } if (j < k) lo = Math.max(lo, o.hi + RGAP * (k - j)); else hi = Math.min(hi, o.lo - RGAP * (j - k)); }); return [lo, hi]; }
export function makeCranes(): Crane[] {
  const base = (id: string, kind: Crane['kind'], row: number, x: number, y: number, h: number): Crane => ({ id, kind, row, x, vx: 0, y, vy: 0, h, vh: 0, boom: kind === 'sts' ? 1 : 0, phase: 0, timer: 0, lift: null, boxes: [], len: 40, veh: null, goal: x, lo: 0, hi: 0, state: 'idle', call: null, bay: -1, shift: -1, halt: false, pinned: false, wantBoom: null, free: 0, moves: [], total: 0, busy: 0, settle: 0, event: 0 });
  const seen: number[] = []; return [...Array.from({ length: STS.count }, (_, i) => base(`STS-${i + 1}`, 'sts', i, STS.x(i), 18, 34)), ...RTG_ROW.map((r, i) => { const k = (seen[r] = (seen[r] ?? 0) + 1) - 1, n = RTG_ROW.filter((q) => q === r).length; return base(`RTG-${i + 1}`, 'rtg', r, road(120 + (k * 560) / Math.max(1, n - 1 || 1)), 75 + r * 39 + 15.7, DRIVE.rtg.top); }), ...Array.from({ length: RMG.n }, (_, i) => base(`RMG-${i + 1}`, 'rmg', i, 250 + i * 350, RMG.south + 6, DRIVE.rmg.top))];
}
