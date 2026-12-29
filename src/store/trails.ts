import type { CallsView } from '@/engine/modules/calls';
import { useTwin } from './twin';

/** Where each ship and boat was in the last hours. Kept while the app is open, also when the 3D port is not on the screen. */
export interface Dot { t: number; x: number; y: number }
export const TRAIL = { step: 20, keep: 3 * 3600, most: 260 } as const;
export const trails = new Map<string, Dot[]>();
export const trailState = { n: 0 };
let last = 0;
export function record(time: number, list: { id: string; x: number; y: number }[]) {
  if (time < last) for (const [id, l] of trails) { const k = l.filter((d) => d.t <= time); if (k.length) trails.set(id, k); else trails.delete(id); }
  if (time < last || time - last >= TRAIL.step) trailState.n++; else return;
  last = time;
  for (const s of list) { let l = trails.get(s.id); if (!l) trails.set(s.id, (l = [])); const p = l.at(-1); if (p && (p.x - s.x) ** 2 + (p.y - s.y) ** 2 < 64) { p.t = time; continue; } l.push({ t: time, x: s.x, y: s.y }); if (l.length > TRAIL.most) l.shift(); }
  for (const [id, l] of trails) { while (l.length && l[0]!.t < time - TRAIL.keep) l.shift(); if (!l.length) trails.delete(id); }
}
export function keepTrails() { let seed: number | null = null; useTwin.subscribe((s, o) => { if (!s.snap || s.snap === o.snap) return; if (seed !== s.snap.seed) { seed = s.snap.seed; trails.clear(); last = 0; } const v = s.snap.views.calls as CallsView | undefined; if (v) record(s.snap.time, [...v.ships, ...v.boats]); }); }
