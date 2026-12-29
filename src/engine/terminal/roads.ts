import { clamp, hypot, atan2 } from '../core/math';
import { YARD } from '@/seed/site';
import { CUSTOMS_STRIP, GATE, LANE, PARK, QR, quayLane, STRIPS, TOP, V, VEHICLE as K } from '@/seed/terminal';
import type { P, Stop, TerminalState, Vehicle } from './types';

/** Junctions. One vehicle at a time may be inside, or two that pass each other straight on. It may enter only when there is room behind the junction. */
interface Node { x: number; y: number; r: number }
const rowY = (r: number) => YARD.y0 + r * YARD.dy + 26;
export const NODES: Node[] = [
  ...V.flatMap((x) => [...Array.from({ length: YARD.rows }, (_, r) => ({ x, y: rowY(r), r: 9 })), { x, y: QR, r: 9 }]),
  { x: V[0], y: 408, r: 12 }, { x: V[1], y: TOP, r: 9 }, { x: V[2], y: TOP, r: 9 }, { x: V[3], y: 408, r: 12 }, { x: V[3], y: 452, r: 26 },
  { x: V[0], y: 20, r: 24 }, { x: -86, y: PARK.out, r: 14 }, { x: 625, y: 520, r: 9 }, { x: 98, y: 520, r: 9 }, { x: 438, y: 750, r: 10 }, { x: 603, y: 700, r: 30 }, { x: 604, y: 640, r: 17 }, { x: 642, y: 750, r: 15 }, { x: V[3], y: 500, r: 8 },
];
const VN = YARD.rows + 1, BASE = VN * 4;
export const CROSSING = BASE + 4;
const HALF = K.len / 2;

export interface Plan { cum: number[]; key: number[]; ax: (0 | 1)[]; sg: number[]; nodes: { n: number; a: number; b: number; up: number; /** way in and way out as two digits: 1 east, 2 west, 3 north, 4 south, 0 for a slanted lane */ mv: number }[]; len: number }
const plans = new WeakMap<object, Plan>();
/** Lane number of a straight line: roads have one lane for each direction, so the place across the road names the lane. */
export function planOf(way: P[]): Plan {
  const hit = plans.get(way); if (hit) return hit;
  const n = way.length - 1, cum = [0], key: number[] = [], ax: (0 | 1)[] = [], sg: number[] = [], nodes: Plan['nodes'] = [];
  for (let i = 0; i < n; i++) { const [ax0, ay0] = way[i]!, [bx, by] = way[i + 1]!, dx = bx - ax0, dy = by - ay0, vert = Math.abs(dx) < 0.01, flat = Math.abs(dy) < 0.01; cum.push(cum[i]! + hypot(dx, dy)); if (vert) { key.push(Math.round(ax0 * 10)); ax.push(1); sg.push(Math.sign(dy)); } else { key.push(flat ? 1000000 + Math.round(ay0 * 10) : -1); ax.push(0); sg.push(Math.sign(dx)); } }
  for (let i = n - 1; i >= 0; i--) if (key[i] === -1) { key[i] = i + 1 < n && ax[i + 1] === 0 ? key[i + 1]! : 2000000 + Math.round(way[i + 1]![1] * 10); }
  for (let i = 0; i < n; i++) {
    const [px, py] = way[i]!, [qx, qy] = way[i + 1]!, l = cum[i + 1]! - cum[i]!; if (l < 0.01) continue; const ux = (qx - px) / l, uy = (qy - py) / l; const found: Plan['nodes'] = [];
    for (let k = 0; k < NODES.length; k++) { const o = NODES[k]!, t = (o.x - px) * ux + (o.y - py) * uy, d = Math.abs((o.x - px) * uy - (o.y - py) * ux); if (d >= o.r) continue; const h = Math.sqrt(o.r * o.r - d * d), a = Math.max(0, t - h), b = Math.min(l, t + h); if (b > a) found.push({ n: k, a: cum[i]! + a, b: cum[i]! + b, up: Math.abs(uy) > 0.5 ? Math.sign(uy) : 0, mv: 11 * (ux > 0.999 ? 1 : ux < -0.999 ? 2 : uy > 0.999 ? 3 : uy < -0.999 ? 4 : 0) }); }
    found.sort((a, b) => a.a - b.a); for (const f of found) { const last = nodes.find((q) => q.n === f.n && f.a - q.b < 12); if (last) { last.b = f.b; last.up = f.up; last.mv = last.mv && f.mv ? Math.floor(last.mv / 10) * 10 + (f.mv % 10) : 0; } else nodes.push(f); }
  }
  nodes.sort((a, b) => a.a - b.a); const out = { cum, key, ax, sg, nodes, len: cum[n]! }; plans.set(way, out); return out;
}
/** Two vehicles may be in a junction together when their lanes stay apart. */
const apart = new Map<number, boolean>();
function together(n: number, a: number, b: number): boolean {
  if (!a || !b) return false; const plain = n < BASE + 4 || n === BASE + 13; if (!plain) return a % 11 === 0 && b % 11 === 0 && a !== b && a > 22 === b > 22;
  const strip = n < BASE && n % VN < VN - 1, key = (strip ? 10000 : 0) + a * 100 + b, hit = apart.get(key); if (hit !== undefined) return hit; const e = strip ? 0 : LANE;
  const off = (d: number): P => (d === 1 ? [0, -e] : d === 2 ? [0, LANE] : d === 3 ? [LANE, 0] : [-LANE, 0]), go = (d: number): P => (d === 1 ? [1, 0] : d === 2 ? [-1, 0] : d === 3 ? [0, 1] : [0, -1]);
  const pts = (m: number): P[] => { const i = Math.floor(m / 10), o = m % 10, oi = off(i), oo = off(o), gi = go(i), g = go(o), mid: P = [oi[0] + oo[0] * (i === o ? 0 : 1), oi[1] + oo[1] * (i === o ? 0 : 1)]; return Array.from({ length: 41 }, (_, k) => { const t = (k - 20) * 1.2; return t < 0 ? [mid[0] + gi[0] * t, mid[1] + gi[1] * t] : [mid[0] + g[0] * t, mid[1] + g[1] * t]; }); };
  const A = pts(a), B = pts(b), ok = A.every((p) => B.every((q) => hypot(p[0] - q[0], p[1] - q[1]) > 5)); apart.set(key, ok); return ok;
}
/** Point and heading on a way. Corners are rounded, so nothing turns on the spot. */
export function onWay(way: P[], pl: Plan, s: number, out: { x: number; y: number; h: number; seg: number }) {
  const n = way.length - 1, q = clamp(s, 0, pl.len); let i = Math.min(out.seg, n - 1); while (i > 0 && pl.cum[i]! > q) i--; while (i < n - 1 && pl.cum[i + 1]! <= q) i++; out.seg = i;
  const a = way[i]!, b = way[i + 1]!, l = pl.cum[i + 1]! - pl.cum[i]! || 1, t = q - pl.cum[i]!, ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l; let k = -1, d = 0;
  const rad = (j: number) => Math.min(9, (pl.cum[j]! - pl.cum[j - 1]!) / 2, (pl.cum[j + 1]! - pl.cum[j]!) / 2);
  if (i < n - 1 && l - t < rad(i + 1)) { k = i + 1; d = t - l; } else if (i > 0 && t < rad(i)) { k = i; d = t; }
  if (k < 0) { out.x = a[0] + ux * t; out.y = a[1] + uy * t; out.h = atan2(ux, uy); return; }
  const r = rad(k), c = way[k]!, p = way[k - 1]!, e = way[k + 1]!, l0 = pl.cum[k]! - pl.cum[k - 1]!, l1 = pl.cum[k + 1]! - pl.cum[k]!, x0 = c[0] - ((c[0] - p[0]) / l0) * r, y0 = c[1] - ((c[1] - p[1]) / l0) * r, x1 = c[0] + ((e[0] - c[0]) / l1) * r, y1 = c[1] + ((e[1] - c[1]) / l1) * r, f = (d + r) / (2 * r), g = 1 - f;
  out.x = g * g * x0 + 2 * g * f * c[0] + f * f * x1; out.y = g * g * y0 + 2 * g * f * c[1] + f * f * y1; out.h = atan2(g * (c[0] - x0) + f * (x1 - c[0]), g * (c[1] - y0) + f * (y1 - c[1]));
}

// Ways between places --------------------------------------------------------------------------------------------------
const lane = (i: number, up: boolean) => V[i]! + (up ? LANE : -LANE);
/** From a road between the columns to another one, over the quay road or the top road. The last point is on the second road. */
function across(a: number, ya: number, b: number, yb: number): P[] {
  if (a === b) return ya === yb ? [] : [[lane(a, yb > ya), ya], [lane(a, yb > ya), yb]];
  const low = Math.abs(ya - QR) + Math.abs(yb - QR), high = Math.abs(ya - TOP) + Math.abs(yb - TOP), at = low <= high ? QR : TOP, east = V[b]! > V[a]!, y = at + (east ? -LANE : LANE);
  return [[lane(a, at > ya), ya], [lane(a, at > ya), y], [lane(b, yb > at), y], [lane(b, yb > at), yb]];
}
const col = (x: number) => (V as readonly number[]).indexOf(x);
const low = (s: number, x: number) => x < STRIPS[s]!.from + 48;
/** Where a vehicle leaves its present place, and the road it comes to. */
function leaving(v: Vehicle): { pts: P[]; a: number; y: number } {
  const s = v.stop; const at: P = [v.x, v.y];
  if (s.k === 'strip' || s.k === 'inspect') { const q = STRIPS[s.k === 'strip' ? s.strip : CUSTOMS_STRIP]!; return { pts: [at, [Math.min(v.x + 10, q.to - 24), q.yH], [Math.min(v.x + 27, q.to - 10), q.yB]], a: col(q.to), y: q.yB }; }
  if (s.k === 'quay') return { pts: [at], a: 0, y: quayLane(s.crane) };
  if (s.k === 'park') return { pts: [at, [PARK.x(s.lane), PARK.out]], a: 0, y: PARK.out };
  return { pts: [at], a: 3, y: 0 };
}
const clean = (w: P[]) => w.filter((p, i) => i === 0 || Math.abs(p[0] - w[i - 1]![0]) + Math.abs(p[1] - w[i - 1]![1]) > 0.5).filter((p, i, a) => { const q = a[i - 1], r = a[i + 1]; return !q || !r || !((Math.abs(q[0] - p[0]) < 0.01 && Math.abs(r[0] - p[0]) < 0.01) || (Math.abs(q[1] - p[1]) < 0.01 && Math.abs(r[1] - p[1]) < 0.01)); });
const intoStrip = (n: number, x: number): { y: number; pts: P[] } => { const q = STRIPS[n]!; if (low(n, x)) return { y: q.yH, pts: [[x, q.yH]] }; return { y: q.yB, pts: [[x - 27, q.yB], [x - 10, q.yH], [x, q.yH]] }; };
const toGate = (lane2: number): P[] => { const e = GATE.exit.x0 + lane2 * GATE.w; return [[GATE.outX, 503.2], [GATE.outX, 628], [e, 652], [e, GATE.booth]]; };
/** Sends a vehicle to its next stop from where it stands. */
export function send(v: Vehicle, to: Stop) {
  const f = leaving(v); let w: P[];
  if (to.k === 'strip') {
    const q = STRIPS[to.strip]!, i = intoStrip(to.strip, to.x);
    w = v.stop.k === 'booth' ? [f.pts[0]!, [v.x, 652], [GATE.inX, 628], [GATE.inX, 496.8], [lane(3, false), 496.8], ...(q.from === V[0] && to.strip >= 24 ? [[lane(3, false), TOP + LANE], [lane(0, true), TOP + LANE], [lane(0, true), i.y]] as P[] : [[lane(3, false), TOP + LANE], [lane(col(q.from), false), TOP + LANE], [lane(col(q.from), false), i.y]] as P[]), ...i.pts]
      : [...f.pts, ...across(f.a, f.y, col(q.from), i.y), ...i.pts];
  } else if (to.k === 'quay') { const y = quayLane(to.crane); w = [...f.pts, ...across(f.a, f.y, 3, QR - LANE).slice(0, f.a === 3 ? 1 : -1), [lane(3, false), y], [lane(0, true), y], [lane(0, true), 44]]; }
  else if (to.k === 'park') { const x = PARK.x(to.lane); w = [...f.pts, ...(f.a === 0 && f.y < 60 ? [[lane(0, true), f.y], [lane(0, true), TOP + LANE]] as P[] : [[lane(f.a, true), f.y], [lane(f.a, true), TOP + LANE]] as P[]), [x, TOP + LANE], [x, PARK.head]]; }
  else if (to.k === 'booth' && to.dir === 'in') { const x = GATE.entry.x0 + to.lane * GATE.w; w = [...f.pts, [v.x, GATE.wait.out], [x, GATE.wait.out], [x, GATE.booth]]; }
  else if (to.k === 'booth') w = v.stop.k === 'inspect' ? [...f.pts, [98, STRIPS[CUSTOMS_STRIP]!.yB], [98, 516.8], [GATE.outX, 516.8], ...toGate(to.lane).slice(1)] : [...f.pts, ...(f.a === 3 ? [[lane(3, true), f.y], [lane(3, true), 503.2]] as P[] : [[lane(f.a, true), f.y], [lane(f.a, true), TOP - LANE], [lane(3, true), TOP - LANE], [lane(3, true), 503.2]] as P[]), ...toGate(to.lane)];
  else if (to.k === 'inspect') { const c = STRIPS[CUSTOMS_STRIP]!, i = intoStrip(CUSTOMS_STRIP, to.x); w = [...f.pts, ...(f.a === 3 ? [[lane(3, true), f.y], [lane(3, true), 503.2]] as P[] : [[lane(f.a, true), f.y], [lane(f.a, true), TOP - LANE], [lane(3, true), TOP - LANE], [lane(3, true), 503.2]] as P[]), [GATE.outX, 503.2], [GATE.outX, 523.2], [c.from, 523.2], [c.from, i.y], ...i.pts]; }
  else if (to.k === 'leave') { const east = v.turn > 0.3; w = [...f.pts, [v.x, east ? GATE.road - LANE : GATE.road + LANE], [east ? 4200 : -3200, east ? GATE.road - LANE : GATE.road + LANE]]; }
  else { const x = GATE.wait.x(to.lane), east = v.x > 438; w = [[v.x, v.y], [438, east ? GATE.road + LANE : GATE.road - LANE], [438, GATE.wait.top], [x, GATE.wait.top], [x, GATE.wait.y]]; }
  v.held = v.held.map(([n, b]) => [n, Math.max(1, b - v.s)]); v.way = clean(w); v.s = 0; v.seg = 0; v.ni = 0; v.stop = to; v.here = false; v.wait = 0; const pl = planOf(v.way); while (v.ni < pl.nodes.length && pl.nodes[v.ni]!.a < 2) v.ni++; v.hs = to.k === 'strip' ? to.strip : to.k === 'inspect' ? CUSTOMS_STRIP : -1; v.hx = null; v.wants = null;
}
/** Metres from the start to the place where the vehicle must stop. Quay stops move with the crane. */
const goal = (s: TerminalState, v: Vehicle, pl: Plan) => (v.stop.k === 'quay' ? (() => { const x = s.cranes[v.stop.crane]!.goal, i = v.way.length - 2; const d = pl.cum[i]! - (x - v.way[i]![0]); return d > v.s - 2 ? d : pl.len; })() : pl.len);

/** How far a vehicle is along the lanes of its strip, also while it still has to turn in. */
const ahead = (v: Vehicle) => v.wants! - planOf(v.way).len + v.s;
/** True for a vehicle whose piece of lane ends at this place, so it does not go on along the lane. */
const turnsOff = (o: Vehicle, st: number, sg: number) => { const p = planOf(o.way), e = o.way[o.seg + 1]!; return Math.abs((p.ax[o.seg] ? e[1] : e[0]) * sg - st) < 1; };
const lists = new Map<number, Vehicle[]>();
const keyAt = (v: Vehicle, pl: Plan) => pl.key[v.seg]!, along = (v: Vehicle, pl: Plan) => (pl.ax[v.seg] ? v.y : v.x) * pl.sg[v.seg]!;
/** One second of traffic. `blocked` says whether a yard crane stands on the road at a column and a row. */
export function traffic(s: TerminalState, now: number, blocked: (c: number, row: number) => boolean) {
  for (const l of lists.values()) l.length = 0; const ps = new Map<Vehicle, number>();
  for (const v of s.veh) { const pl = planOf(v.way), k = keyAt(v, pl); let l = lists.get(k); if (!l) lists.set(k, (l = [])); l.push(v); ps.set(v, along(v, pl)); }
  for (const v of s.veh) {
    if (v.here || v.until > now) { v.v = 0; continue; }
    // The crane went on while the tractor was coming, so the tractor makes one more round. It has to know that before the junction at the end of the quay.
    if (v.stop.k === 'quay' && v.seg === v.way.length - 2 && goal(s, v, planOf(v.way)) === planOf(v.way).len) { s.log.loops++; const y = quayLane(v.stop.crane), w = v.way; send(v, v.stop); v.way = clean([[v.x, v.y], [lane(0, true), y], [lane(0, true), QR - LANE], [lane(3, false), QR - LANE], [lane(3, false), y], ...w.slice(-2)]); v.seg = 0; v.ni = 0; }
    const pl = planOf(v.way), d = v.k === 'tractor' ? K.tractor : K.truck, i = v.seg, p = ps.get(v)!, end = goal(s, v, pl); let lim = end, vmax: number = pl.ax[i] === 0 && Math.abs(v.y - GATE.road) < 5 ? K.road : d.v, lead = 0;
    if (v.hs >= 0 && v.hx !== null && (pl.len - v.s < 30)) vmax = 3.5; if (v.stop.k === 'leave' && v.y < 700) vmax = 4;
    // In the passing lane of a strip: wait there, behind the place, until the truck lane is free.
    if (v.wants !== null) { const first = !s.veh.some((o) => o !== v && o.hs === v.hs && o.wants !== null && ahead(o) > ahead(v)), occ = s.veh.filter((o) => o !== v && o.hs === v.hs && o.hx !== null && Math.abs(o.hx - v.wants!) < 34); if (first && !occ.length) { v.hx = v.wants; v.wants = null; } else lim = Math.min(lim, pl.len - 2 - (v.wants - Math.min(v.wants, ...occ.map((o) => o.hx!)) + 36)); }
    // The vehicle ahead on this lane, or at the start of the next one.
    let gap = Infinity; for (const o of lists.get(pl.key[i]!) ?? []) { if (o === v) continue; const q = ps.get(o)! - p; if (q > 0 || (q === 0 && o.id < v.id)) if (q < gap) { gap = q; lead = o.v; } }
    const rem = pl.cum[i + 1]! - v.s; for (let j = i + 1, base = rem; j < pl.key.length && base < 45 && gap > base; j++) { const a = v.way[j]!, st = (pl.ax[j] ? a[1] : a[0]) * pl.sg[j]!; if (pl.key[j] !== pl.key[i]) for (const o of lists.get(pl.key[j]!) ?? []) { if (o === v) continue; const q = ps.get(o)! - st; if (q > -3 && q + base < gap && (q > 0.5 || !turnsOff(o, st, pl.sg[j]!))) { gap = q + base; lead = o.v; } } base += pl.cum[j + 1]! - pl.cum[j]!; }
    if (gap < Infinity) lim = Math.min(lim, v.s + gap - K.len - K.gap + (lead * lead) / (2 * d.b));
    // Junctions
    while (v.held.length && v.s > v.held[0]![1]) { const n = v.held.shift()![0]; if (!v.held.some((h) => h[0] === n)) letGo(s, n, v.id); }
    const nx = pl.nodes[v.ni];
    if (nx && nx.a < lim + HALF + 2 && v.s > nx.a - HALF - 3 - (v.v * v.v) / (2 * d.b) - v.v * 1.5) { if (enter(s, v, pl, blocked, ps, now)) { /* the way is free */ } else lim = Math.min(lim, nx.a - HALF - 1.5); }
    const corner = rem < 14 && i < pl.key.length - 1 && pl.ax[i] !== pl.ax[i + 1] ? 4 + rem * 0.22 : 99, turning = v.s - pl.cum[i]! < 8 && i > 0 && pl.ax[i] !== pl.ax[i - 1] ? 4.2 : 99; vmax = Math.min(vmax, corner, turning);
    const left = lim - v.s; v.v = left <= 0.05 ? 0 : clamp(Math.min(vmax, Math.sqrt(2 * d.b * 0.75 * left), left), Math.max(0, v.v - d.b * 2), v.v + d.a);
    if (left > 0.05 && v.v < 0.15) v.v = Math.min(0.15, left); if (v.v > left) v.v = Math.max(0, left);
    v.s += v.v; onWay(v.way, pl, v.s, v); if (v.v > 0.3) v.wait = 0; else { v.wait++; if (v.wait > s.log.maxWait && v.stop.k !== 'wait' && v.stop.k !== 'park') s.log.maxWait = v.wait; }
    if (end - v.s < 0.35 && v.v < 0.5) { v.here = true; v.v = 0; v.since = now; }
  }
}
/** Takes the next junction, and the one after it when there is no room to wait between them. */
function enter(s: TerminalState, v: Vehicle, pl: Plan, blocked: (c: number, row: number) => boolean, ps: Map<Vehicle, number>, now: number): boolean {
  const need: number[] = []; let i = v.ni; for (;;) { need.push(i); const a = pl.nodes[i]!, b = pl.nodes[i + 1]; if (!b || b.a - a.b > K.len + 3) break; i++; }
  const free = (q: Plan['nodes'][number]) => (s.nodes[q.n] ?? []).every(([id, mv]) => id === v.id || together(q.n, mv, q.mv)), late = v.wait > 600;
  for (const k of need) {
    const q = pl.nodes[k]!; if (q.n === CROSSING && s.crossing.closed) return false;
    if (q.n < BASE && q.up) { const c = Math.floor(q.n / VN), r = q.n % VN, zone = r === VN - 1 ? (q.up > 0 ? 0 : -1) : q.up > 0 ? r + 1 : r; if (zone >= 0 && zone < YARD.rows && blocked(c, zone)) return false; } else if (q.n >= BASE && q.n < BASE + 4 && q.up < 0 && blocked(q.n - BASE, YARD.rows - 1)) return false;
  }
  // The last part before a strip also needs a free place under the crane.
  const last = pl.nodes[need.at(-1)!]!, strip = v.hs >= 0 && v.hx === null && need.at(-1)! === pl.nodes.length - 1; const x = v.stop.k === 'strip' || v.stop.k === 'inspect' ? v.stop.x : 0;
  if (strip) { const near = rivals(s, v, x), q = STRIPS[v.hs]!; if (low(v.hs, x) ? near.length : near.length && Math.min(...near) - 36 < q.from + 20) return false; }
  // Room behind the junction
  const out = last.b + HALF, sp = clamp(out, 0, pl.len - 0.01); let j = v.seg; while (j < pl.key.length - 1 && pl.cum[j + 1]! <= sp) j++; const a = v.way[j]!, base = (pl.ax[j] ? a[1] : a[0]) * pl.sg[j]!, pOut = base + (last.b - pl.cum[j]!) * 1;
  for (const o of lists.get(pl.key[j]!) ?? []) { if (o === v) continue; const d = ps.get(o)! - pOut; if (d > -HALF - 1 && d < K.len + HALF + 4 && !late) return false; }
  // Of those who wait for the same junction, the one that has waited longest goes first. Who does not cross its way need not wait for it.
  if (!late && need.some((k) => !free(pl.nodes[k]!))) { for (const k of need) { const n = pl.nodes[k]!.n, a = s.ask[n]; if (!a || a[0] === v.id || a[2] < now - 2 || v.wait > a[1]) s.ask[n] = [v.id, v.wait, now, pl.nodes[k]!.mv]; } return false; }
  if (!late && need.some((k) => { const a = s.ask[pl.nodes[k]!.n]; return a && a[0] !== v.id && a[2] >= now - 1 && a[1] > v.wait && !together(pl.nodes[k]!.n, a[3], pl.nodes[k]!.mv); })) return false;
  for (const k of need) delete s.ask[pl.nodes[k]!.n];
  if (late) s.log.waved++;
  for (const k of need) { const q = pl.nodes[k]!; (s.nodes[q.n] ??= []).push([v.id, q.mv]); v.held.push([q.n, Math.min(q.b + HALF, pl.len - 0.5)]); } if (strip) { if (low(v.hs, x)) v.hx = x; else v.wants = x; } v.ni = need.at(-1)! + 1; return true;
}
/** Places in the truck lane of a strip that are too near to a wished place. */
const rivals = (s: TerminalState, v: Vehicle, x: number) => s.veh.flatMap((o) => { const h = o.hx ?? o.wants; return o !== v && o.hs === v.hs && h !== null && Math.abs(h - x) < 34 ? [h] : []; });
function letGo(s: TerminalState, n: number, id: string) { const l = s.nodes[n]?.filter((q) => q[0] !== id); if (l?.length) s.nodes[n] = l; else delete s.nodes[n]; }
export function drop(s: TerminalState, v: Vehicle) { for (const [n] of v.held) letGo(s, n, v.id); v.held = []; s.veh.splice(s.veh.indexOf(v), 1); }
/** A vehicle may leave a strip only when the passing lane is free. */
export function mayPull(s: TerminalState, v: Vehicle): boolean {
  if (v.stop.k !== 'strip' && v.stop.k !== 'inspect') return true; const q = STRIPS[v.hs]!; if (!q) return true;
  return !s.veh.some((o) => o !== v && !o.here && Math.abs(o.y - q.yB) < 3 && o.x > v.x - 24 - o.v * 3 && o.x < v.x + 48 && o.x > q.from && o.x < q.to);
}
