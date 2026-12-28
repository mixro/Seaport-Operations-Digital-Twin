import { angleDiff, asin, atan2, clamp, cos, hypot, PI, sin } from '../core/math';

/** Point of a route. The last number is the radius of the bend, 0 at the ends. */
export type Way = [number, number, number?];
interface Seg { s0: number; len: number; x: number; y: number; h: number; k: number } // k = curvature, + is to starboard
export interface Route { segs: Seg[]; length: number }
const cache = new WeakMap<object, Route>();
/** Straight parts joined by arcs, so that a ship never turns on a corner. Headings are clockwise from north. */
export function route(way: Way[]): Route {
  const hit = cache.get(way); if (hit) return hit;
  const segs: Seg[] = []; let s = 0, px = way[0]![0], py = way[0]![1];
  const line = (x: number, y: number) => { const len = hypot(x - px, y - py); if (len > 1e-6) { segs.push({ s0: s, len, x: px, y: py, h: atan2(x - px, y - py), k: 0 }); s += len; } px = x; py = y; };
  for (let i = 1; i < way.length; i++) {
    const [x, y, want = 0] = way[i]!, nx = way[i + 1];
    if (!nx || !want) { line(x, y); continue; }
    const h1 = atan2(x - px, y - py), h2 = atan2(nx[0] - x, nx[1] - y), turn = angleDiff(h2, h1); if (Math.abs(turn) < 0.002) { line(x, y); continue; }
    const half = Math.abs(turn) / 2, tan = sin(half) / cos(half), room = Math.min(hypot(x - px, y - py), hypot(nx[0] - x, nx[1] - y) * 0.5), r = Math.min(want, room / tan), cut = r * tan;
    line(x - sin(h1) * cut, y - cos(h1) * cut); const len = r * Math.abs(turn); segs.push({ s0: s, len, x: px, y: py, h: h1, k: turn > 0 ? 1 / r : -1 / r }); s += len; px = x + sin(h2) * cut; py = y + cos(h2) * cut;
  }
  const out = { segs, length: s }; cache.set(way, out); return out;
}
export function at(rt: Route, s: number): { x: number; y: number; h: number } {
  const q = clamp(s, 0, rt.length); let g = rt.segs[0]; for (const e of rt.segs) { if (e.s0 > q) break; g = e; } if (!g) return { x: 0, y: 0, h: 0 };
  const d = q - g.s0; if (!g.k) return { x: g.x + sin(g.h) * d, y: g.y + cos(g.h) * d, h: g.h };
  const h = g.h + g.k * d, r = 1 / g.k; return { x: g.x + r * (cos(g.h) - cos(h)), y: g.y + r * (sin(h) - sin(g.h)), h };
}
/** Part of a passage. With `turn` tugs hold the heading, without it the ship follows the line. */
export interface Leg { way: Way[]; v: number; end: number; turn?: number; /** the turn waits until the ship is this far south */ below?: number; tag: string }
export interface Body { x: number; y: number; psi: number; u: number; r: number; s: number; vx: number; vy: number }

/** One second of motion. Speed, heading rate and their changes are all limited, so nothing can jump. */
export function advance(b: Body, leg: Leg, accel: number, brake: number, len: number, drift: { x: number; y: number }, cap: number): boolean {
  const rt = route(leg.way), left = rt.length - b.s, here = at(rt, b.s); let want = Math.min(leg.v, cap), aim: number;
  if (leg.turn === undefined) {
    const side = drift.x * cos(here.h) - drift.y * sin(here.h); aim = here.h - (b.u > 0.8 ? asin(clamp(side / b.u, -0.26, 0.26)) : 0); // crab into wind and current
  } else { aim = leg.below !== undefined && b.y > leg.below ? b.psi : leg.turn; const e = Math.abs(angleDiff(leg.turn, b.psi)); if (e > 0.35 && leg.below === undefined) want *= 0.3; if (leg.below !== undefined && left < 60 && e > 0.05) want = Math.min(want, 0.15); }
  want = Math.min(want, Math.sqrt(leg.end * leg.end + 2 * brake * 0.7 * Math.max(0, left)));
  b.u = Math.max(0, clamp(want, b.u - brake, b.u + accel)); if (left > 0.05 && b.u < 0.04 && cap > 0) b.u = 0.04;
  const e = angleDiff(aim, b.psi), max = leg.turn === undefined ? Math.max(b.u / (1.6 * len), 0.0012) : 0.0034, rw = clamp(e * 0.02, -max, max); b.r = clamp(rw, b.r - max / 40, b.r + max / 40); b.psi += b.r; if (b.psi > PI) b.psi -= 2 * PI; if (b.psi < -PI) b.psi += 2 * PI;
  b.s = Math.min(rt.length, b.s + b.u); const p = at(rt, b.s); b.vx = p.x - b.x; b.vy = p.y - b.y; b.x = p.x; b.y = p.y;
  return rt.length - b.s < 0.05 && (leg.turn === undefined || Math.abs(angleDiff(leg.turn, b.psi)) < 0.012);
}
/** Small craft run straight to a goal that may move, for example the side of a ship. */
export function chase(b: Body, gx: number, gy: number, gh: number | null, gvx: number, gvy: number, speed: number, dt: number) {
  const dx = gx - b.x, dy = gy - b.y, d = hypot(dx, dy), v = Math.min(speed, Math.sqrt(2 * 0.08 * d), d / 4), f = d > 0.01 ? v / d : 0, rx = gvx + dx * f, ry = gvy + dy * f, lim = Math.min(1, speed / (hypot(rx, ry) || 1)), wx = rx * lim, wy = ry * lim, ax = wx - b.vx, ay = wy - b.vy, a = hypot(ax, ay), m = 0.35 * dt, q = a > m ? m / a : 1;
  b.vx += ax * q; b.vy += ay * q; b.x += b.vx * dt; b.y += b.vy * dt; b.u = hypot(b.vx, b.vy); const goal = d < 45 && gh !== null ? gh : b.u > 0.4 ? atan2(b.vx, b.vy) : b.psi, e = angleDiff(goal, b.psi), t = clamp(e, -0.09 * dt, 0.09 * dt); b.psi += t; b.r = t / dt; if (b.psi > PI) b.psi -= 2 * PI; if (b.psi < -PI) b.psi += 2 * PI;
  return d;
}
/** Free water between two hulls, each taken as a line with round ends. */
export function hullGap(a: Body, la: number, ba: number, b: Body, lb: number, bb: number): number {
  const ha = (la - ba) / 2, hb = (lb - bb) / 2, ax = sin(a.psi) * ha, ay = cos(a.psi) * ha, bx = sin(b.psi) * hb, by = cos(b.psi) * hb;
  const toSeg = (px: number, py: number, cx: number, cy: number, dx: number, dy: number) => { const t = clamp(((px - cx) * dx + (py - cy) * dy) / (dx * dx + dy * dy || 1), -1, 1); return hypot(px - cx - t * dx, py - cy - t * dy); };
  return Math.min(toSeg(a.x + ax, a.y + ay, b.x, b.y, bx, by), toSeg(a.x - ax, a.y - ay, b.x, b.y, bx, by), toSeg(b.x + bx, b.y + by, a.x, a.y, ax, ay), toSeg(b.x - bx, b.y - by, a.x, a.y, ax, ay)) - (ba + bb) / 2;
}
/** Least distance and the seconds until it, for two bodies that keep their course. */
export function cpa(a: Body, b: Body) { const dx = b.x - a.x, dy = b.y - a.y, vx = b.vx - a.vx, vy = b.vy - a.vy, q = vx * vx + vy * vy, t = q < 1e-6 ? 0 : Math.max(0, -(dx * vx + dy * vy) / q); return { t, d: hypot(dx + vx * t, dy + vy * t) }; }
