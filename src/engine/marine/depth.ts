import { clamp, cos, sin } from '../core/math';
import { tideAt } from '../modules/environment';
import { chartDepth } from '@/seed/seabed';
import { CHANNEL as C } from '@/seed/site';
import type { ShipType } from '@/seed/ships';

export const KNOT = 0.514444;
export const SILT_N = 24;
/** Silt is stored for equal parts of the channel, from the sea to the basin. */
export const siltAt = (silt: number[], y: number) => silt[Math.floor(clamp((y - C.outerFrom) / (C.innerTo - C.outerFrom), 0, 0.9999) * SILT_N)]!;
/** Simple squat estimate in metres: Cb × knots² ÷ 100 in open water, ÷ 50 in a confined channel. */
export const squat = (cb: number, u: number, confined: boolean) => (cb * (u / KNOT) * (u / KNOT)) / (confined ? 50 : 100);
/** How much a ship moves down in waves. */
export const heave = (hs: number, L: number) => hs * clamp(0.62 - L * 0.0008, 0.25, 0.55);
/** Required depth to draught ratio from PIANC, with an extra allowance for a sand bottom outside. */
export function ratio(y: number, hs: number) { if (y > -1500) return { k: 1.07, add: 0 }; if (y > C.innerFrom) return { k: 1.1, add: 0 }; return { k: hs < 1 ? 1.15 + 0.05 * hs : hs < 2 ? 1.2 + 0.1 * (hs - 1) : Math.min(1.4, 1.3 + 0.1 * (hs - 2)), add: 0.4 }; }
export interface Under { depth: number; tide: number; draught: number; squat: number; heave: number; ukc: number; need: number }
export function under(t: ShipType, T: number, x: number, y: number, psi: number, u: number, tide: number, hs: number, hsin: number, silt: number[]): Under {
  const f = t.L * 0.45, sx = sin(psi) * f, sy = cos(psi) * f, mud = siltAt(silt, y); const depth = Math.min(chartDepth(x, y), chartDepth(x + sx, y + sy), chartDepth(x - sx, y - sy)) - mud;
  const confined = Math.abs(x - C.x) < 200 && y > C.outerFrom && y < C.innerTo, sq = squat(t.cb, u, confined && y > C.innerFrom), he = heave(y < -1650 ? hs : hsin, t.L), q = ratio(y, hs); return { depth, tide, draught: T, squat: sq, heave: he, ukc: depth + tide - T - sq - he, need: q.k * T + q.add };
}
const STOPS = [C.outerFrom, -8600, -7300, -6000, -4900, -4250, -4100, -2800, -1600, -700];
/** Can this draught pass if it reaches the outer (or, outbound, the inner) end at a given time? */
export function canPass(T: number, start: number, inbound: boolean, hs: number, silt: number[], v = 3.9): boolean {
  for (const y of STOPS) { const d = inbound ? y - C.outerFrom : -700 - y, tide = tideAt(start + d / v), q = ratio(y, hs), chart = (y > C.innerFrom ? C.innerDepth : C.outerDepth) - (y < -1000 ? siltAt(silt, y) : 0); if (chart + tide < q.k * T + q.add) return false; }
  return true;
}
/** First time from `from` at which the passage is possible, or null within 60 hours. */
export function nextWindow(T: number, from: number, inbound: boolean, hs: number, silt: number[]): number | null { for (let t = from; t < from + 60 * 3600; t += 600) if (canPass(T, t, inbound, hs, silt)) return t; return null; }
