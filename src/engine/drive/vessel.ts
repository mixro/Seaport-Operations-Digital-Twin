import { angleDiff, clamp, cos, DEG, sin } from '../core/math';
import { windForce } from '../marine/mooring';
import { HELM, type Help } from '@/seed/drive';
import { CRAFT, displacement, type ShipType } from '@/seed/ships';

/** Orders to the ship: engine -4 to 4, rudder in degrees (+ starboard), thruster and tugs -1 to 1 (+ towards the quay). */
export interface Orders { engine: number; rudder: number; thruster: number; tugs: number[]; /** help keeps this heading */ hold: boolean; heading: number }
/** A ship that is free to move in three directions: forward u, sideways v (+ starboard), and turning r. */
export interface Vessel { x: number; y: number; psi: number; u: number; v: number; r: number; engine: number; rudder: number; thruster: number; tugs: number[] }
export interface Water { wind: number; from: number; /** current to the east and north */ cx: number; cy: number; depth: number; T: number; /** free water between the side and the fenders */ gap: number; /** +1 when starboard is the quay side */ quay: 1 | -1; tugLoss: number }
export const TUG_AT = (n: number): number[] => (n <= 1 ? [0] : n === 2 ? [0.34, -0.34] : n === 3 ? [0.36, -0.36, 0] : [0.38, -0.38, 0.13, -0.13]);
export const DEFAULT: Orders = { engine: 0, rudder: 0, thruster: 0, tugs: [], hold: true, heading: 0 };
const STEP = 0.25, to = (v: number, g: number, a: number) => clamp(g, v - a, v + a);
/** Sideways speed that is still safe at this distance from the quay. */
export const safeSpeed = (gap: number) => clamp(0.05 + 0.0052 * Math.max(0, gap - 4), 0.05, 0.38);
/** Resistance grows when there is little water under the keel. */
export const shallow = (T: number, depth: number) => { const k = clamp(T / Math.max(T * 1.02, depth), 0, 0.98); return 1 + 1.6 * k * k * k; };

export function sail(b: Vessel, t: ShipType, o: Orders, w: Water, help: Help, dt = 1): void {
  const m = displacement(t, w.T), mx = m * 1.05, my = m * 1.8, I = m * 0.0625 * t.L * t.L * 1.6, sh = shallow(w.T, w.depth), pull = CRAFT.tug.pull * 9.81, at = TUG_AT(o.tugs.length), full = m * t.accel * 1.6, top = 0.62 * t.seaSpeed;
  for (let k = 0; k < Math.round(dt / STEP); k++) {
    // Help: tugs and thruster keep the heading, and the ship does not come in faster than is safe.
    let turn = 0, side = 0; const e = angleDiff(o.heading, b.psi), v = b.v * w.quay; if (help >= 1 && o.hold) turn = clamp(e * 9 - b.r * 1100, -1, 1); if (help === 2 && w.gap < 200) { const over = v - safeSpeed(w.gap); if (over > -0.03) side = -clamp((over + 0.03) * 24, 0, 1.8); }
    b.engine = to(b.engine, o.engine / 4, STEP / HELM.engine); b.rudder = to(b.rudder, clamp(o.rudder, -35, 35), HELM.rudder * STEP); b.thruster = to(b.thruster, clamp(o.thruster + turn * w.quay, -1, 1), STEP / HELM.thruster);
    while (b.tugs.length < o.tugs.length) b.tugs.push(0); b.tugs.length = o.tugs.length; o.tugs.forEach((q, i) => { const want = clamp(clamp(q, -1, 1) + side + turn * w.quay * Math.sign(at[i]!) * 0.7, -1, 1); b.tugs[i] = to(b.tugs[i]!, want * (i === 0 ? 1 - w.tugLoss : 1), STEP / HELM.tug); });
    const c = cos(b.psi), s = sin(b.psi), cu = w.cx * s + w.cy * c, cv = w.cx * c - w.cy * s, u = b.u - cu, vv = b.v - cv, air = windForce(t, w.wind, w.from, b.psi), push = full * b.engine * (b.engine < 0 ? 0.6 : 1);
    const wash = Math.max(0, b.engine) * HELM.wash, flow = Math.max(0, u) * Math.max(0, u) + wash * wash * 0.5, rud = 0.5 * 1.025 * (t.L * w.T * 0.018) * flow * 1.7 * sin(b.rudder * DEG), bow = t.thruster * b.thruster * w.quay * clamp(1 - Math.abs(u) / 2.5, 0, 1), tug = b.tugs.map((q) => q * pull * w.quay);
    const X = push - (full / (top * top)) * u * Math.abs(u) * sh - Math.abs(rud) * sin(Math.abs(b.rudder) * DEG) + air.along, cd = 0.5 * 1.025 * t.L * w.T * sh;
    const Y = -rud + bow + tug.reduce((a, q) => a + q, 0) + air.side - cd * (vv * Math.abs(vv) + 0.22 * Math.abs(u) * vv + 0.02 * vv);
    const walk = b.engine < 0 ? -full * b.engine * 0.05 : 0, N = rud * t.L * 0.48 + bow * t.L * 0.42 + tug.reduce((a, q, i) => a + q * at[i]! * t.L, 0) + air.side * t.L * 0.04 + walk * t.L * 0.5 - cd * t.L * t.L * (0.03 * t.L * b.r * Math.abs(b.r) + 0.05 * Math.abs(u) * b.r + 0.006 * b.r);
    b.u += ((X + my * b.v * b.r * 0.4) / mx) * STEP; b.v += ((Y - mx * b.u * b.r) / my) * STEP; b.r += (N / I) * STEP; b.psi += b.r * STEP; if (b.psi > Math.PI) b.psi -= 2 * Math.PI; if (b.psi < -Math.PI) b.psi += 2 * Math.PI;
    b.x += (b.u * sin(b.psi) + b.v * cos(b.psi)) * STEP; b.y += (b.u * cos(b.psi) - b.v * sin(b.psi)) * STEP;
  }
}
/** Speed of bow and stern towards the quay, m/s. */
export const ends2 = (b: Vessel, L: number, quay: 1 | -1) => [(b.v + b.r * L * 0.4) * quay, (b.v - b.r * L * 0.4) * quay] as const;
