import { atan2, cos, hypot, sin } from '../core/math';
import type { SimTime } from '../core/types';
import { WAYS, type WayId } from '@/seed/terminals';

/** Trucks, buses and taxis of the smaller terminals. Each follows a one-way road and stops in a loading bay. */
export interface Lorry { id: string; k: string; way: WayId; s: number; v: number; x: number; y: number; h: number; load: number; want: number; state: 'in' | 'bay' | 'out'; bay: number; until: SimTime; since: SimTime; wait: number; note: string }
interface Track { pts: { x: number; y: number; h: number; s: number }[]; len: number; bays: number[] }
const tracks = {} as Record<WayId, Track>;
for (const id of Object.keys(WAYS) as WayId[]) {
  const l = WAYS[id].line as [number, number][]; let s = 0; const pts = l.map(([x, y], i) => { if (i) s += hypot(x - l[i - 1]![0], y - l[i - 1]![1]); const n = l[i + 1] ?? l[i]!, p = l[i + 1] ? l[i]! : l[i - 1]!; return { x, y, s, h: atan2(n[0] - p[0], n[1] - p[1]) }; });
  const at = ([bx, by]: readonly [number, number]) => { for (let i = 1; i < pts.length; i++) { const a = pts[i - 1]!, b = pts[i]!, L = b.s - a.s, u = ((bx - a.x) * (b.x - a.x) + (by - a.y) * (b.y - a.y)) / (L * L); if (u >= 0 && u <= 1 && hypot(a.x + (b.x - a.x) * u - bx, a.y + (b.y - a.y) * u - by) < 1) return a.s + u * L; } return 0; };
  tracks[id] = { pts, len: s, bays: WAYS[id].bays.map((b) => at(b as [number, number])) };
}
export const bayS = (way: WayId, i: number) => tracks[way].bays[i]!;
/** Place on the road. Corners are rounded, so that a vehicle never turns on the spot. */
export function place(way: WayId, s: number): [number, number, number] {
  const p = tracks[way].pts; let i = 1; while (i < p.length - 1 && s > p[i]!.s) i++; const a = p[i - 1]!, b = p[i]!, f = (s - a.s) / (b.s - a.s); const x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f, R = 7;
  const near = (c: typeof a, d: number, before: number, after: number): [number, number, number] | null => { const q = (d + R) / (2 * R); if (q < 0 || q > 1) return null; const p0 = [c.x - sin(before) * R, c.y - cos(before) * R] as const, p2 = [c.x + sin(after) * R, c.y + cos(after) * R] as const, u = 1 - q; const dx = 2 * u * (c.x - p0[0]) + 2 * q * (p2[0] - c.x), dy = 2 * u * (c.y - p0[1]) + 2 * q * (p2[1] - c.y); return [u * u * p0[0] + 2 * u * q * c.x + q * q * p2[0], u * u * p0[1] + 2 * u * q * c.y + q * q * p2[1], atan2(dx, dy)]; };
  if (i < p.length - 1 && b.s - s < R) { const c = near(b, s - b.s, a.h, b.h); if (c) return c; } if (i > 1 && s - a.s < R) { const c = near(a, s - a.s, p[i - 2]!.h, a.h); if (c) return c; } return [x, y, a.h];
}
export const makeLorry = (id: string, k: string, way: WayId, want: number, now: SimTime): Lorry => { const [x, y, h] = place(way, 0); return { id, k, way, s: 0, v: 12, x, y, h, load: 0, want, state: 'in', bay: -1, until: 0, since: now, wait: 0, note: '' }; };
export const clearStart = (list: Lorry[], way: WayId) => { const [x, y] = place(way, 0); return !list.some((l) => hypot(l.x - x, l.y - y) < 40); };
/** Moves all lorries by one second. Returns those that left the port. */
export function drive(list: Lorry[], done: (l: Lorry) => boolean): Lorry[] {
  const gone: Lorry[] = [];
  for (const l of list) {
    const t = tracks[l.way]; if (l.state === 'bay') { if (done(l)) { l.state = 'out'; l.bay = -1; } else { l.v = 0; continue; } }
    let stop = Infinity;
    if (l.state === 'in') { if (l.bay < 0) l.bay = freeBay(list, l, t); stop = l.bay >= 0 ? t.bays[l.bay]! - l.s : t.bays[t.bays.length - 1]! - 22 - l.s; if (stop < -1) stop = Infinity; }
    let lim = 14; const p = t.pts; for (let i = 1; i < p.length - 1; i++) { const d = p[i]!.s - l.s; if (d > -8 && d < 60) lim = Math.min(lim, Math.sqrt(4.2 * 4.2 + 2 * 1.1 * Math.max(0, d - 7))); } const inside = l.s > p[1]!.s && l.s < p[p.length - 2]!.s; if (inside) lim = Math.min(lim, 8);
    lim = Math.min(lim, Math.sqrt(Math.max(0, 2 * 1.1 * stop))); let held = false;
    for (const o of list) { if (o === l) continue; const dx = o.x - l.x, dy = o.y - l.y, d = hypot(dx, dy); if (d > 70) continue; const ahead = dx * sin(l.h) + dy * cos(l.h), side = Math.abs(dx * cos(l.h) - dy * sin(l.h)), same = cos(o.h - l.h) > 0.4; if (ahead <= 0) continue;
      if (same && side < 2.3) lim = Math.min(lim, Math.sqrt(Math.max(0, 2 * 1.1 * (ahead - 20))) + (ahead > 18 ? o.v * 0.4 : 0)); else if (!same && cos(o.h - l.h) > -0.5 && side < 16 && ahead < 24 && l.wait < 40 && (o.wait >= 1 ? o.id < l.id : true) && o.v > 0.2) { lim = 0; held = true; } }
    l.wait = held && l.v < 0.3 ? l.wait + 1 : 0; l.v = Math.max(0, Math.min(lim, l.v + 0.8, 14)); if (l.v > lim) l.v = Math.max(lim, l.v - 2); if (stop < 0.4) { l.v = 0; if (l.bay >= 0) l.state = 'bay'; } else l.s += Math.min(l.v, stop);
    if (l.s >= t.len) { gone.push(l); continue; } const [x, y, h] = place(l.way, l.s); l.x = x; l.y = y; l.h = h;
  }
  if (gone.length) for (const g of gone) list.splice(list.indexOf(g), 1); return gone;
}
/** The bay nearest to the exit that can still be reached without passing somebody. */
function freeBay(list: Lorry[], l: Lorry, t: Track): number {
  let back = Infinity; for (const o of list) if (o !== l && o.way === l.way && o.bay >= 0) back = Math.min(back, t.bays[o.bay]!); let best = -1; t.bays.forEach((s, i) => { if (s < back - 1 && s > l.s - 0.5 && (best < 0 || s > t.bays[best]!)) best = i; }); return best;
}
export const lorryView = (l: Lorry) => ({ id: l.id, k: l.k, way: l.way, s: Math.round(l.s * 100) / 100, x: Math.round(l.x * 100) / 100, y: Math.round(l.y * 100) / 100, h: Math.round(l.h * 10000) / 10000, v: Math.round(l.v * 10) / 10, load: Math.round(l.load * 10) / 10, want: l.want, state: l.state, bay: l.bay, note: l.note });
export type LorryRow = ReturnType<typeof lorryView>;
