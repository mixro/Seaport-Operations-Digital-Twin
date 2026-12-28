import { cos, sin } from '../core/math';
import { displacement, type ShipType } from '@/seed/ships';

/** Tugs for a ship by length and wind in m/s, from the Harwich Haven towage guide. The pilot may add one. */
export function tugsFor(L: number, wind: number): number { const w = wind < 7.7 ? 0 : wind < 10.3 ? 1 : wind < 12.9 ? 2 : 3; return L < 200 ? [1, 1, 2, 2][w]! : L < 310 ? [2, 2, 2, 3][w]! : L < 355 ? [2, 3, 4, 4][w]! : [3, 3, 4, 4][w]!; }
/** Wind force on the ship's side in kN. `from` is the wind direction in radians, `psi` the heading. Positive pushes to starboard. */
export function windForce(t: ShipType, wind: number, from: number, psi: number) { const q = 0.5 * 1.2 * wind * wind * t.windage / 1000, a = from + Math.PI - psi; return { side: q * sin(a), along: q * 0.18 * cos(a) }; }
export const LINES = { mbl: 1250, /** kN */ brake: 0.6, bollard: 2000 };
/** Berthing energy in kJ. Added water mass 1.8, and part of the energy goes into turning the ship. */
export const energy = (t: ShipType, T: number, v: number) => 0.5 * displacement(t, T) * v * v * 1.8 * 0.6;
export const FENDER = { energy: 1900 };
/** Highest line load as part of breaking load: pretension, wind, a level that changed since the last adjustment, and swell in the basin. */
export function lineLoad(t: ShipType, lines: number, wind: number, from: number, psi: number, level: number, hsin: number) {
  const f = windForce(t, wind, from, psi), off = Math.max(0, cos(from) > 0 ? Math.abs(f.side) : 0), n = Math.max(2, lines); // only wind from the land pulls the ship off the quay
  return 0.12 + off / (n * 0.55 * LINES.mbl) + Math.abs(f.along) / (n * 0.3 * LINES.mbl) + Math.abs(level) * 0.11 + hsin * 0.16;
}
