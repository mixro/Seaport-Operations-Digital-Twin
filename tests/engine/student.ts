import type { Engine } from '@/engine/core/engine';
import { closest, KEY, loadY } from '@/engine/drive/hand';
import { safeSpeed } from '@/engine/drive/vessel';
import type { DriveState } from '@/engine/modules/drive';
import { HAND } from '@/seed/drive';
import { act, go, mod } from './cargo-kinds';

/** Somebody who looks at the screen once a second and moves the same levers as a person in the app. */
export const D = (e: Engine) => mod<DriveState>(e, 'drive');

export function levers(d: DriveState): number[] {
  const r = d.rig!, f = d.field!, y = loadY(r, HAND[f.kind].pivot), free = f.spots.filter((q) => q.ok).sort((a, b) => Math.abs(a.x - r.x) * 3 + Math.abs(a.y - y) - Math.abs(b.x - r.x) * 3 - Math.abs(b.y - y)), g = f.aim ?? closest(f, r.x, y) ?? free[0]; if (!g) return hold(0, 0, 0, 0);
  const dy = g.y - y, dx = g.x - r.x, high = r.h > f.top - (f.kind === 'rtg' ? 0.3 : 1.3), over = Math.abs(dy) < 0.45 && Math.abs(dx) < 0.45;
  if (r.down) { if (over && !r.held) return hold(0, 0, 0, KEY.lock); if (over && r.held && (f.aim?.k === 'drop' || (!f.aim && f.spots.length))) return hold(0, 0, 0, KEY.unlock); return hold(0, 100, 0, 0); }
  if (over && r.still) return hold(0, -100, 0, 0);
  if (Math.abs(dy) < 3 && Math.abs(dx) < 2) return hold(0, !over && r.h < g.h + 0.6 ? 100 : 0, 0, 0);
  if (!high) return hold(0, 100, 0, 0);
  return hold(Math.abs(dy) < 3 ? 0 : clamp(dy * 14), 0, Math.abs(dx) < 2 ? 0 : clamp(dx * 40), 0);
}
const clamp = (v: number) => Math.round(Math.max(-100, Math.min(100, v)));
const hold = (a: number, b: number, c: number, k: number) => Array.from({ length: 20 }, (_, i) => [a, b, c, i === 0 ? k : 0]).flat();
/** Waits for work, then drives until the task is finished. */
export function doCrane(e: Engine, max = 3600) {
  for (let i = 0; i < 20000 && D(e).phase === 'wait'; i++) go(e, 1);
  for (let i = 0; i < max && D(e).phase === 'live'; i++) { if (D(e).active && D(e).rig && D(e).field) act(e, D(e).asset, 'drive.sticks', levers(D(e))); go(e, 1); }
  return D(e).results.at(-1);
}
/** Turns the ship in the basin, brings it in front of the berth, then lets the tugs push it in. */
export function helm(e: Engine, d: DriveState, call: { x: number }, end: number) {
  const b = d.ship!, dir = Math.sign(end), px = call.x - dir * 90, py = -190, far = Math.hypot(px - b.x, py - b.y), lane = b.y > -330 || far < 150, ahead = lane ? (call.x - b.x) * dir : far;
  const heading = lane ? end : Math.atan2(px - b.x, py - b.y), off = Math.abs(Math.atan2(Math.sin(heading - b.psi), Math.cos(heading - b.psi))), want = off > 0.5 ? 0.3 : Math.max(-0.6, Math.min(1.8, ahead * 0.008)), err = want - b.u, engine = Math.abs(err) < 0.04 ? 0 : Math.max(-2, Math.min(2, Math.round(err * 8) || Math.sign(err)));
  const q = dir > 0 ? -1 : 1, in_ = !lane ? 0 : Math.abs(ahead) < 25 && off < 0.05 ? safeSpeed(d.gap) * 0.9 : (d.gap - 70) * 0.01, push = Math.max(-1, Math.min(1, (in_ - b.v * q) * 8));
  act(e, d.asset, 'drive.helm', { engine, rudder: 0, thruster: 0, tugs: d.orders.tugs.map(() => push), hold: true, heading });
}
