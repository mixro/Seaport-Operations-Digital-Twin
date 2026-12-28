import { atan2, clamp, DEG } from '../core/math';
import type { Rng } from '../core/rng';
import type { Call } from '../marine/types';
import { CONTAINER as C, QUAY } from '@/seed/site';
import { displacement, SHIP_TYPES, type ShipKind } from '@/seed/ships';
import { BAYS, COVER, LIMITS, ROW_W, type Bays } from '@/seed/terminal';
import type { BayWork, Box, ShipWork } from './types';

/**
 * A ship's cargo is one number for each half slot (20 ft): 0 is empty, 1 is not a slot, a number above 100 is the container
 * of this port, and a number below 0 is cargo that stays on board, written as -(tonnes × 10 + colour of the line).
 */
export const NOSLOT = 1;
export const bays = (k: ShipKind): Bays => BAYS[k]!;
export const tiersOf = (b: Bays) => b.hold + b.deck;
export const cell = (b: Bays, bay: number, row: number, tier: number, half: number) => ((bay * b.rows + row) * (b.hold + b.deck) + tier) * 2 + half;
export const uncell = (b: Bays, i: number) => { const T = b.hold + b.deck, half = i & 1, q = i >> 1, tier = q % T, r = (q - tier) / T; return { bay: Math.floor(r / b.rows), row: r % b.rows, tier, half }; };
/** The hull is narrow at the ends, so the outer rows and the lowest tiers are missing there. */
export function isSlot(k: ShipKind, bay: number, row: number, tier: number): boolean {
  const b = bays(k), e = Math.abs(b.a[bay]!) / SHIP_TYPES[k].L, off = Math.abs(row - (b.rows - 1) / 2) / (b.rows / 2); if (tier >= b.hold) return e < 0.36 || b.a[bay]! < 0 || off < 1.16 - (e - 0.36) * 4.2;
  const wide = e < 0.3 ? 1 - Math.max(0, 1.6 - tier) * 0.12 : 1.02 - (e - 0.3) * (6.2 - tier * 0.38); return off < wide && tier >= (e > 0.38 ? 2 : 0);
}
/** Height of the floor of a slot above the keel. */
export const slotZ = (b: Bays, D: number, tier: number) => (tier < b.hold ? b.floor + tier * C.h : D + COVER + (tier - b.hold) * C.h);
export const depthOf = (k: ShipKind) => SHIP_TYPES[k].T + SHIP_TYPES[k].free;
/** Middle of a container in a ship at the quay. Bow to the east, row 0 is on the quay side. */
export function shipAt(w: ShipWork, tide: number, bay: number, row: number, tier: number, half: number, size: number) {
  const b = bays(w.kind), y = -1.9 - SHIP_TYPES[w.kind].B / 2 + ((b.rows - 1) / 2 - row) * ROW_W; return { x: w.x + b.a[bay]! + (size === 40 ? 0 : half ? -3.08 : 3.08), y, z: tide - w.T + slotZ(b, depthOf(w.kind), tier) };
}
const weightOf = (cells: number[], i: number, boxes: Record<string, Box>) => { const v = cells[i]!; if (v === 0 || v === NOSLOT) return 0; if (v < 0) return Math.floor(-v / 10) / 2; const b = boxes[v]; return b ? (b.size === 40 ? b.weight / 2 : b.weight) : 0; };

/** Stiffness from the shape of the waterline. Teaching values that give a normal metacentric height of 1 to 4 m. */
const WIDE: Partial<Record<ShipKind, number>> = { large: 0.045, medium: 0.06, feeder: 0.065 };
export interface Balance { w: number; gm: number; heel: number; trim: number; kg: number }
/** Weight, height of the centre of gravity and moments of all cargo. */
export function cargo(w: ShipWork, boxes: Record<string, Box>) {
  const b = bays(w.kind), D = depthOf(w.kind), T = tiersOf(b); let m = 0, mz = 0, my = 0, mx = 0;
  for (let q = 0; q < b.a.length; q++) for (let r = 0; r < b.rows; r++) for (let t = 0; t < T; t++) { const i = cell(b, q, r, t, 0), v = weightOf(w.cells, i, boxes) + weightOf(w.cells, i + 1, boxes); if (!v) continue; m += v; mz += v * (slotZ(b, D, t) + 1.1); my += v * ((b.rows - 1) / 2 - r) * ROW_W; mx += v * b.a[q]!; }
  return { m, mz, my, mx };
}
/** Simple hydrostatics: enough to show how weight, height and side decide whether a ship is safe. Not for real loading. */
export function balance(kind: ShipKind, T: number, c: { m: number; mz: number; my: number; mx: number }, tank: number): Balance {
  const t = SHIP_TYPES[kind], disp = displacement(t, T), rest = Math.max(1, disp - c.m), D = depthOf(kind), KB = 0.54 * T, BM = (WIDE[kind]! * t.B * t.B) / (T * t.cb), kgRest = D * 0.52, kg = (c.mz + rest * kgRest) / disp, gm = KB + BM - kg;
  return { w: disp, kg, gm, heel: atan2(c.my - tank, disp * Math.max(0.2, gm)) / DEG, trim: ((c.mx - 0) / disp / (t.L * 1.05)) * t.L * 0.9 };
}

/** Builds the cargo of a ship that comes in: what stays on board, what leaves here, and which slots will be filled again. */
export function buildShip(c: Call, r: Rng, make: (size: 20 | 40, deck: boolean, tier: number) => Box, load: number): { work: ShipWork; boxes: Box[] } {
  const kind = c.kind, b = bays(kind), T = tiersOf(b), cells = new Array<number>(b.a.length * b.rows * T * 2).fill(0), boxes: Box[] = [], want = Math.round(c.work / 2), P = b.panels, W = b.rows / P;
  for (let q = 0; q < b.a.length; q++) for (let ro = 0; ro < b.rows; ro++) for (let t = 0; t < T; t++) if (!isSlot(kind, q, ro, t)) cells[cell(b, q, ro, t, 0)] = cells[cell(b, q, ro, t, 1)] = NOSLOT;
  const panels: [number, number][] = []; for (let q = 0; q < b.a.length; q++) for (let p = 0; p < P; p++) panels.push([q, p]); for (let i = panels.length - 1; i > 0; i--) { const j = r.int(0, i); [panels[i], panels[j]] = [panels[j]!, panels[i]!]; }
  const works = new Map<number, BayWork>(), of = (q: number) => { let w = works.get(q); if (!w) works.set(q, (w = { b: q, dis: [], open: [], close: [], load: [], n: 0, crane: -1, opened: 0, closed: 0, done: false })); return w; };
  const base = (q: number, ro: number, deck: boolean) => { let t = deck ? b.hold : 0; while (t < (deck ? T : b.hold) && cells[cell(b, q, ro, t, 0)] === NOSLOT) t++; return t; };
  const put = (q: number, ro: number, t: number, twenty: boolean, w: BayWork) => { for (const h of twenty ? [0, 1] : [0]) { const x = make(twenty ? 20 : 40, t >= b.hold, t >= b.hold ? t - b.hold : t); x.at = ['ship', c.id, q, ro, t, h]; boxes.push(x); const i = cell(b, q, ro, t, h); cells[i] = x.id; if (!twenty) cells[i + 1] = x.id; w.dis.push(i); } };
  const stay = (q: number, ro: number, from: number, to: number, heavy: number) => { for (let t = from; t < to; t++) { const i = cell(b, q, ro, t, 0); if (cells[i] !== 0) continue; const v = -(Math.round(clamp(heavy - (t - from) * 1.6 + r.range(-3, 3), 4, 30)) * 10 + r.int(0, 7)); cells[i] = cells[i + 1] = v; } };
  let n = 0; const deckMax = b.deck - (kind === 'large' ? 1 : 0); const openAt = new Set<string>();
  for (const [q, p] of panels) {
    const rows = Array.from({ length: W }, (_, i) => p * W + i), go = n < want, holdToo = go && r.chance(0.72); const deep = r.int(3, b.hold), high = r.int(2, deckMax); const w = go ? of(q) : null;
    for (const ro of rows) {
      const hb = base(q, ro, false), db = base(q, ro, true); if (hb < b.hold) { const twenty = r.chance(0.34) && holdToo, top = Math.min(b.hold, hb + r.int(b.hold - 2, b.hold)); const from = holdToo && n < want ? (twenty ? hb : Math.max(hb, top - deep)) : top; stay(q, ro, hb, from, 23); if (holdToo) for (let t = from; t < top; t++) { put(q, ro, t, twenty, w!); n += twenty ? 2 : 1; } }
      if (db < T) { const h = go ? high : r.int(1, deckMax); if (go) { const twenty = r.chance(0.22); for (let t = db; t < db + h && t < T; t++) { put(q, ro, t, twenty, w!); n += twenty ? 2 : 1; } } else stay(q, ro, db, db + h, 13); }
    }
    if (holdToo) openAt.add(q + '.' + p);
  }
  for (const k of openAt) { const [q, p] = k.split('.').map(Number) as [number, number]; of(q).open.push(p); }
  const bw = [...works.values()].sort((x, y) => x.b - y.b); for (const w of bw) { w.dis.sort((x, y) => order(b, y) - order(b, x) || x - y); w.close = [...w.open]; }
  const work: ShipWork = { call: c.id, ship: c.ship, kind, x: c.x, cells, bays: bw, list: [], sent: [], nDis: boxes.length, nLoad: load, did: 0, loaded: 0, left: [], order: 'heavyLow', ready: false, T0: c.tin, w0: 0, w: 0, T: c.tin, gm: 0, gmEnd: 0, heel: 0, trim: 0, ballast: 0, tank: 0, begun: 0, cranes: 0, stopped: null, covers: [] };
  const by: Record<string, Box> = {}; for (const x of boxes) by[x.id] = x; const g = cargo(work, by); work.w0 = work.w = g.m; Object.assign(work, pick(balance(kind, c.tin, g, (work.tank = g.my)))); return { work, boxes };
}
const pick = (q: Balance) => ({ gm: q.gm, heel: q.heel, trim: q.trim });
/** Containers on deck go first, tier by tier from the top, so the lifting never digs under another one. */
const order = (b: Bays, i: number) => uncell(b, i).tier;

/** Chooses the slots for the loading list: the same slots that were emptied, first in the hold, then on deck. */
export function planLoad(w: ShipWork, boxes: Record<string, Box>) {
  const b = bays(w.kind), n20 = w.list.filter((i) => boxes[i]!.size === 20).length, n40 = w.list.length - n20, total = w.bays.reduce((a, q) => a + q.dis.length, 0) || 1; let l20 = n20, l40 = n40, seen = 0;
  const stacks = new Map<BayWork, { key: number; cells: number[] }[]>();
  for (const q of w.bays) { const m = new Map<number, number[]>(); for (const i of q.dis) { const u = uncell(b, i), k = u.row * 2 + (u.tier >= b.hold ? 1 : 0), i0 = i & ~1; const l = m.get(k) ?? []; if (!l.includes(i0)) l.push(i0); m.set(k, l); } stacks.set(q, [...m].map(([key, l]) => ({ key, cells: l.sort((x, y) => x - y) })).sort((x, y) => (x.key & 1) - (y.key & 1) || Math.abs((x.key >> 1) - (b.rows - 1) / 2) - Math.abs((y.key >> 1) - (b.rows - 1) / 2) || x.key - y.key)); }
  // Room above the emptied slots is used too when the list is long.
  const T = tiersOf(b); for (const l of stacks.values()) for (const st of l) { const u = uncell(b, st.cells.at(-1)!), top = u.tier < b.hold ? b.hold : T - (w.kind === 'large' ? 1 : 0); for (let t = u.tier + 1; t < top; t++) { const i = cell(b, u.bay, u.row, t, 0); if (w.cells[i] === 0) st.cells.push(i); else break; } }
  for (const q of w.bays) {
    q.load = []; seen += q.dis.length; const goal40 = Math.round((n40 * seen) / total) - (n40 - l40), goal20 = Math.round((n20 * seen) / total) - (n20 - l20); let g40 = Math.min(goal40, l40), g20 = Math.min(goal20, l20); if (q === w.bays.at(-1)) { g40 = l40; g20 = l20; }
    for (const st of stacks.get(q)!) { const u0 = uncell(b, st.cells[0]!), bare = u0.tier === 0 || u0.tier === b.hold || w.cells[st.cells[0]! - 2] === NOSLOT; const twenty = bare && g20 > 0 && (g20 * 1.0 >= st.cells.length || g40 <= 0) && (g20 / 2 >= g40 || g40 <= 0 || (q.load.length + st.key) % 3 === 0); for (const i of st.cells) { if (twenty) { if (g20 <= 0) break; q.load.push(i); g20--; l20--; if (g20 > 0) { q.load.push(i + 1); g20--; l20--; } } else { if (g40 <= 0) break; q.load.push(i + 100000); g40--; l40--; } } }
  }
  // What did not fit in its bay goes to the bays that still have room.
  for (const q of w.bays) for (const st of stacks.get(q)!) { const have = st.cells.filter((i) => q.load.includes(i) || q.load.includes(i + 100000) || q.load.includes(i + 1)).length; const mode = have ? (q.load.includes(st.cells[0]! + 100000) ? 40 : 20) : l40 > 0 ? 40 : 20; const u1 = uncell(b, st.cells[0]!); if (mode === 20 && !have && !(u1.tier === 0 || u1.tier === b.hold || w.cells[st.cells[0]! - 2] === NOSLOT)) continue; for (const i of st.cells.slice(have)) { if (mode === 40 && l40 > 0) { q.load.push(i + 100000); l40--; } else if (mode === 20 && l20 > 0) { q.load.push(i); l20--; if (l20 > 0) { q.load.push(i + 1); l20--; } } } }
  for (const q of w.bays) { q.load.sort((x, y) => key(b, x) - key(b, y)); q.n = q.dis.length + q.load.length; }
  w.nLoad = w.bays.reduce((a, q) => a + q.load.length, 0); return { short: l20 + l40 };
}
const key = (b: Bays, x: number) => { const u = uncell(b, x % 100000); return (u.tier < b.hold ? 0 : 1000) + u.tier * 20 + Math.abs(u.row - (b.rows - 1) / 2) + u.half * 0.1; };
export const wants40 = (x: number) => x >= 100000;
/** Next slot for a container of this size: the lowest one with something solid under it. Hold slots come before the covers are closed. */
export function openSlot(w: ShipWork, q: BayWork, size: number, deck: boolean): number {
  const b = bays(w.kind); return q.load.findIndex((x) => { if (wants40(x) !== (size === 40)) return false; const i = x % 100000, u = uncell(b, i); if (u.tier >= b.hold !== deck) return false; if (u.tier === 0 || u.tier === b.hold) return true; const d = i - 2; if (w.cells[d] === NOSLOT) return true; return size === 40 ? w.cells[d] !== 0 && w.cells[d + 1] !== 0 : w.cells[d] !== 0; });
}
/** Moves planned slots down when nothing will ever stand under them, and drops those that can never be used. */
export function settle(w: ShipWork, q: BayWork) {
  const b = bays(w.kind); for (let again = true; again; ) {
    again = false; const plan = new Set<number>(); for (const x of q.load) { const i = x % 100000; plan.add(i); if (wants40(x)) plan.add(i + 1); } const held = (d: number) => w.cells[d] !== 0 || plan.has(d);
    for (let n = 0; n < q.load.length; n++) { const x = q.load[n]!, i = x % 100000, big = wants40(x), u = uncell(b, i); if (u.tier === 0 || u.tier === b.hold) continue; const d = i - 2, free = !held(d), free2 = !held(d + 1); if (big ? free || free2 : free) { if (big ? free && free2 : true) q.load[n] = x - 2; else { q.load.splice(n, 1); w.nLoad--; } again = true; break; } }
  }
  q.load.sort((x, y) => key(b, x) - key(b, y));
}
/** New draught, stability and list after cargo work. Ballast pumps correct part of the list. */
export function weigh(w: ShipWork, boxes: Record<string, Box>, dt: number) {
  const g = cargo(w, boxes), t = SHIP_TYPES[w.kind], limit = displacement(t, t.T) * 0.35; w.w = g.m; w.T = w.T0 + (g.m - w.w0) / (t.L * t.B * (t.cb + 0.14) * 1.025); w.tank += clamp(g.my - w.tank, -dt * 9, dt * 9); w.tank = clamp(w.tank, -limit, limit);
  const q = balance(w.kind, w.T, g, w.tank); w.gm = q.gm + w.ballast; w.heel = q.heel; w.trim = q.trim;
}
/** GM at the end if the remaining list is loaded in this order. Heavy containers high up make the ship tender. */
export function forecast(w: ShipWork, boxes: Record<string, Box>, order: ShipWork['order']): number {
  const b = bays(w.kind), D = depthOf(w.kind), g = cargo(w, boxes), left = w.bays.flatMap((q) => q.load).sort((x, y) => key(b, x) - key(b, y)), ids = [...w.list, ...w.sent].filter((i) => boxes[i]).map((i) => boxes[i]!.weight).sort((x, y) => (order === 'heavyLow' ? y - x : x - y));
  for (const q of w.bays) for (const i of q.dis) { const v = w.cells[i]!; if (v > 100 && boxes[v]) { const x = boxes[v]!.weight, u = uncell(b, i); g.m -= x; g.mz -= x * (slotZ(b, D, u.tier) + 1.1); } }
  left.forEach((x, i) => { const v = ids[i] ?? 0, u = uncell(b, x % 100000); g.m += v; g.mz += v * (slotZ(b, D, u.tier) + 1.1); }); g.my = 0;
  const t = SHIP_TYPES[w.kind]; return balance(w.kind, w.T0 + (g.m - w.w0) / (t.L * t.B * (t.cb + 0.14) * 1.025), g, 0).gm + w.ballast;
}
export const unsafe = (gm: number) => gm < LIMITS.gm;
/** Top of the highest stack near a bay, above the pavement. The spreader stays above it when it travels. */
export function topOf(w: ShipWork, tide: number, bay: number): number { const b = bays(w.kind), D = depthOf(w.kind); let top = 0; for (const q of [bay - 1, bay, bay + 1]) if (q >= 0 && q < b.a.length) for (let r = 0; r < b.rows; r++) for (let t = tiersOf(b) - 1; t > top; t--) if (w.cells[cell(b, q, r, t, 0)]! !== 0 && w.cells[cell(b, q, r, t, 0)]! !== NOSLOT || w.cells[cell(b, q, r, t, 1)]! > 100) { top = t; break; } return tide - w.T + slotZ(b, D, Math.max(top, b.hold)) + C.h - QUAY; }
