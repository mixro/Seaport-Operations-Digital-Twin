import { clamp, cos, sin } from '../core/math';
import { HAND, RATE, type Help } from '@/seed/drive';
import { CONTAINER } from '@/seed/site';
import { DRIVE } from '@/seed/terminal';

/** The levers at one moment, whole numbers: trolley, hoist and gantry from -100 to 100, and the buttons. */
export type Sample = [number, number, number, number];
export const KEY = { lock: 1, unlock: 2, fine: 4, size: 8 } as const;
/** A crane driven by a person. y and h are the load, t is the trolley above it. */
export interface Rig {
  n: number; x: number; vx: number; t: number; vt: number; h: number; vh: number; a: number; w: number; held: boolean; down: boolean; len: number; want: 20 | 40;
  /** place where the load was set down on a free stack */ spot: number; hits: number; hard: number; swing: number; off: number; still: boolean; note: Note | ''; at: number;
}
export type Note = 'hit' | 'hard' | 'offPick' | 'offDrop' | 'inAir' | 'size' | 'locked' | 'free' | 'wait' | 'occupied';
export interface Aim { k: 'pick' | 'drop'; x: number; y: number; h: number }
export interface Spot { x: number; y: number; h: number; ok: boolean; to: [number, number, number] }
/** What the crane can touch: strips across its way with their height, seen from the crane at its present place. */
export interface Field { kind: 'sts' | 'rtg'; y0: number; aim: Aim | null; spots: Spot[]; floor: [number, number, number][]; lo: number; hi: number; wind: number; mass: number; size: 20 | 40; top: number; stop: boolean }

const DT = 1 / RATE, HALF = CONTAINER.w / 2;
export const loadY = (r: Rig, pivot: number) => r.t + (pivot - r.h) * sin(r.a);
export const newRig = (x: number, y: number, h: number, held: boolean, len: 20 | 40): Rig => ({ n: 0, x, vx: 0, t: y, vt: 0, h, vh: 0, a: 0, w: 0, held, down: false, len, want: len, spot: -1, hits: 0, hard: 0, swing: 0, off: 0, still: true, note: '', at: 0 });
/** Highest thing under the load between two places. */
export function floorAt(f: Field, a: number, b: number): number { let m = 0; for (const [p, q, h] of f.floor) if (q > a && p < b && h > m) m = h; return m; }
const near = (v: number, goal: number, a: number) => clamp(goal, v - a, v + a);
const say = (r: Rig, note: Note) => { r.note = note; r.at = r.n; };

/** One twentieth of a second. The app runs the same steps ahead of the engine, so the levers answer at once. */
export function drive(r: Rig, f: Field, s: Sample, help: Help): void {
  r.n++; if (f.stop) { r.vt = r.vx = r.vh = 0; pend(r, f, 0); return; }
  const D = DRIVE[f.kind], P = HAND[f.kind], under = r.held ? CONTAINER.h : 0, L = P.pivot - r.h, y = loadY(r, P.pivot), fine = s[3] & KEY.fine ? HAND.fine : 1, w = f.aim, side = HALF + 0.12;
  let tw = (s[0] / 100) * D.trolley * fine, hw = (s[1] / 100) * (r.held ? D.hoist : D.hoistEmpty) * fine, gw = (s[2] / 100) * D.gantry * (r.held && f.kind === 'rtg' ? 0.54 : 1) * fine; if (f.kind === 'rtg' && r.h < f.top - 1.2 && Math.abs(gw) > 0.25) gw = Math.sign(gw) * 0.25; // travelling only with the load high
  const bottom = r.h - under, spotNow = w ? null : closest(f, r.x, y), goal = w ?? spotNow;
  if (help === 2) {
    if (goal) { const dy = goal.y - r.t - lean(r, f, L), dx = goal.x - r.x; if (Math.abs(s[0]) < 8 && Math.abs(dy) < 3.2 && Math.abs(dx) < 4 && !r.down) tw = clamp(dy * 0.5, -0.45, 0.45); else if (tw * dy > 0) tw = Math.sign(tw) * Math.min(Math.abs(tw), 0.25 + Math.sqrt(1.1 * D.aTrolley * Math.max(0, Math.abs(dy) - 0.2))); if (Math.abs(s[2]) < 8 && Math.abs(dx) < (f.kind === 'sts' ? 9 : 2.4) && (bottom > goal.h - CONTAINER.h - 6 || f.kind === 'sts')) gw = clamp(dx * 0.6, -0.5, 0.5); }
    // The guard: no travel into something that is higher than the load.
    const brake = (r.vt * r.vt) / (2 * D.aTrolley) + 1.2 + Math.min(2, Math.abs(tw) * 3), fits = goal && Math.abs(goal.y - y) < 0.35, ahead = tw > 0 ? floorAt(f, y + side, y + side + brake) : tw < 0 ? floorAt(f, y - side - brake, y - side) : 0; if (tw && !fits && bottom < ahead + 0.4) tw = 0;
  }
  if (help >= 1 && hw < 0) { const over = goal && Math.abs(goal.y - y) <= HAND.fit[2] && Math.abs(goal.x - r.x) <= HAND.fit[2], clear = bottom - (over ? goal.h - (r.held || !w ? CONTAINER.h : 0) : floorAt(f, y - side, y + side)); hw = -Math.min(-hw, 0.22 + Math.min(Math.max(0, clear - 0.3) * 0.42, Math.sqrt(0.8 * Math.max(0, clear - 0.3)))); if (help === 2 && goal && clear < 1.6 && !r.down && (Math.abs(goal.y - y) > HAND.fit[2] || Math.abs(goal.x - r.x) > HAND.fit[2] || Math.abs(r.w) > 0.03)) hw = 0; }
  // Drives with limits.
  const old = r.vt; /* anti-sway: the trolley follows the load a little, which takes the energy out of the swing */ const calm = help >= 1 && !r.down ? 0.9 * (L * r.a - lean(r, f, L)) : 0, at = clamp((tw + calm - r.vt) * 2.5, -D.aTrolley * (help ? 1.5 : 1), D.aTrolley * (help ? 1.5 : 1)); r.vt = clamp(r.vt + at * DT, -D.trolley, D.trolley);
  r.t += r.vt * DT; const y0 = f.y0 + P.yMin, y1 = f.y0 + P.yMax; if (r.t < y0 || r.t > y1) { r.t = clamp(r.t, y0, y1); r.vt = 0; }
  r.vx = near(r.vx, gw, 0.25 * DT * 2); r.x += r.vx * DT; if (r.x < f.lo || r.x > f.hi) { r.x = clamp(r.x, f.lo, f.hi); r.vx = 0; }
  r.vh = near(r.vh, hw, D.aHoist * DT * (hw === 0 ? 2 : 1)); const h0 = r.h; r.h = Math.min(f.top, r.h + r.vh * DT); if (r.h === f.top && r.vh > 0) r.vh = 0;
  if (r.down && r.vh > 0) { r.down = false; }
  if (!r.down) pend(r, f, (r.vt - old) / DT); else r.w = r.vt = r.vx = 0;
  // Contact below and at the side. Guides at the corners allow a little overlap.
  const yy = loadY(r, P.pivot), g = HALF - 0.3, floor = floorAt(f, yy - g, yy + g), b = r.h - under, dy = goal ? goal.y - yy : 9, dx = goal ? goal.x - r.x : 9, fit = !!goal && Math.abs(dx) <= HAND.fit[help] && Math.abs(dy) <= HAND.fit[help], rest = fit ? goal!.h - (r.held || !w ? CONTAINER.h : 0) : floor;
  if (r.down || (r.vh <= 0 && b <= rest && h0 - under >= rest - 0.2)) {
    if (!r.down) { if (-r.vh > HAND.hard) { r.hard++; say(r, 'hard'); } if (fit) { r.off = Math.max(Math.abs(dy), Math.abs(dx)); r.t = goal!.y; r.x = goal!.x; } else r.t = yy; r.a = r.w = r.vt = r.vx = 0; }
    r.h = rest + under; r.vh = 0; r.down = true;
  } else if (b < floor - 0.05 && !(fit && b >= rest - 0.05)) { // the load strikes a stack from the side
    const way = r.vt + L * r.w, left = floorAt(f, yy - g, yy), away = left >= floor ? 1 : -1; if (Math.abs(way) > HAND.hit && r.n - r.at > 20) { r.hits++; say(r, 'hit'); } r.t += away * 0.06; r.vt = away * Math.min(0.15, Math.abs(r.vt)); r.w = 0; r.a *= 0.8;
  }
  const s2 = Math.abs(r.a) * L; if (s2 > r.swing && !r.down) r.swing = s2; r.still = Math.abs(r.vt) < 0.1 && Math.abs(r.w * L) < 0.15;
  buttons(r, f, s[3], help, goal, fit);
  if (r.len !== r.want) r.len = near(r.len, r.want, (20 / HAND.spread) * DT);
}
/** Where a steady wind holds the load, seen from the trolley. */
const lean = (r: Rig, f: Field, L: number) => (L * HAND.wind * f.wind * Math.abs(f.wind) * (r.held ? 1 : 0.35)) / (r.held ? f.mass + 11 : 11) / 9.81;
/** The load hangs on ropes: g pulls it back, the trolley and the wind push it out. */
function pend(r: Rig, f: Field, acc: number) {
  const L = Math.max(3, HAND[f.kind].pivot - r.h), breath = 1 + HAND.gust * sin(r.n * 0.021) * sin(r.n * 0.0067 + 1), push = (HAND.wind * f.wind * Math.abs(f.wind) * breath * (r.held ? 1 : 0.35)) / (r.held ? f.mass + 11 : 11);
  r.w += ((-9.81 * sin(r.a) - acc * cos(r.a) + push * cos(r.a) + 2 * r.vh * r.w) / L - 2 * HAND.damp * r.w) * DT; r.a = clamp(r.a + r.w * DT, -0.6, 0.6);
}
export function closest(f: Field, x: number, y: number): Spot | null { let best: Spot | null = null, low = 9; for (const q of f.spots) { const d = Math.abs(q.x - x) * 0.4 + Math.abs(q.y - y); if (q.ok && Math.abs(q.x - x) < 2.4 && d < low) { low = d; best = q; } } return best; }
function buttons(r: Rig, f: Field, k: number, help: Help, goal: { x: number } | null, fit: boolean) {
  if (k & KEY.size && !r.held) r.want = r.want === 40 ? 20 : 40; if (help === 2 && !r.held && f.aim) r.want = f.size;
  if (k & KEY.lock && !r.held) { if (!r.down) say(r, 'inAir'); else if (!f.aim || f.aim.k !== 'pick') say(r, 'wait'); else if (!fit) say(r, 'offPick'); else if (Math.abs(r.len - f.size) > 0.1) say(r, 'size'); else { r.held = true; say(r, 'locked'); } }
  else if (k & KEY.unlock && r.held) { if (!r.down) say(r, 'inAir'); else if (f.aim?.k === 'pick' || (!f.aim && !f.spots.length)) say(r, 'wait'); else if (!fit) say(r, 'offDrop'); else { r.held = false; r.spot = f.aim ? -1 : f.spots.indexOf(goal as Spot); say(r, 'free'); } }
}
