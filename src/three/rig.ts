import { Vector3, type PerspectiveCamera } from 'three';
import { BUILDINGS, QUAY, STS, YARD, type Building } from '@/seed/site';
import { groundLevel } from '@/seed/seabed';
import type { Mode } from '@/store/scene';
import { DIM } from './models/ships';
import type { World } from './world';

/** Movement asked for by keys or the touch pad. -1 to 1. */
export const pad = { x: 0, y: 0, z: 0, fast: false };
export interface Look { x: number; y: number; z: number; yaw: number; pitch: number }
const EYE = 1.7;
export const INSIDE = BUILDINGS.filter((b) => b.inside);
/** Where a visitor stands first, from the middle of the building, and the direction they face. */
const DOOR: Record<NonNullable<Building['inside']>, [number, number, number]> = { control: [-18, -10.5, -0.75], vts: [-4.2, 2.4, 3.7], substation: [-6, -8, -1.0], cruise: [-70, -4, -0.9], workshop: [-38, -12, -1.15], store: [-88, -22, -1.0] };
const floorOf = (b: Building) => (b.style === 'tower' ? QUAY + b.h - 8.2 : QUAY + 0.13);

/** Where a first-person mode starts. */
export function startOf(mode: Mode, place: string, now: Look, sts: (i: number) => { x: number; trolley: number }): Look {
  if (mode === 'tower') { const b = BUILDINGS.find((x) => x.id === 'VTS')!; return { x: b.x + 2.4, y: b.y - 1.2, z: floorOf(b) + EYE, yaw: Math.PI * 0.94, pitch: -0.1 }; }
  if (mode === 'cabin') { const i = Math.max(0, (Number(/STS-(\d+)/.exec(place)?.[1]) || 3) - 1), p = sts(i); if (place.startsWith('RTG')) return { x: 0, y: 0, z: 0, yaw: Math.PI, pitch: -0.95 }; return { x: p.x + 5.2, y: STS.seaRail - p.trolley + 2.6, z: QUAY + 44.4, yaw: Math.PI, pitch: -1.08 }; }
  if (mode === 'inside') { const b = INSIDE.find((x) => x.id === place) ?? INSIDE[0]!, [dx, dy, yaw] = DOOR[b.inside!]; return { x: b.x + dx, y: b.y + dy, z: floorOf(b) + EYE, yaw, pitch: -0.05 }; }
  if (mode === 'under') return { x: 238, y: -34, z: -3.2, yaw: 0.42, pitch: -0.1 };
  if (mode === 'bridge') return { x: 0, y: 0, z: 0, yaw: 0, pitch: -0.07 }; // relative to the ship
  // Walk: start near where the camera looks, if a person can stand there.
  const spots: [number, number, number][] = [[now.x, now.y, now.yaw], [215, 24, -0.9]]; for (const [x, y, yaw] of spots) if (canStand(null, x, y)) return { x, y, z: QUAY + EYE, yaw, pitch: 0.05 };
  return { x: 215, y: 24, z: QUAY + EYE, yaw: -0.9, pitch: 0.05 };
}
export function canStand(w: World | null, x: number, y: number) {
  if (y < 0.7 || y > 870 || x < -1490 || x > 2320) return false;
  for (const b of BUILDINGS) { const g = b.style === 'tower' ? 5 : 0; if (Math.abs(x - b.x) < (g || b.w / 2) + 0.5 && Math.abs(y - b.y) < (g || b.d / 2) + 0.5) return false; }
  if (w && y > YARD.y0 - 1 && y < 385) for (const [dx, dy] of [[0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]] as const) if (w.containers.at(x + dx, y + dy, 0)) return false;
  return true;
}
/** Moves the eye. Walls, water and container stacks stop it. */
export function moveLook(l: Look, mode: Mode, place: string, dt: number, w: World) {
  if (mode === 'tower' || mode === 'cabin' || mode === 'bridge') return;
  const v = (mode === 'under' ? 7 : 4) * (pad.fast ? (mode === 'inside' ? 1.6 : 4) : 1) * dt, s = Math.sin(l.yaw), c = Math.cos(l.yaw);
  const nx = l.x + (-s * pad.y + c * pad.x) * v, ny = l.y + (c * pad.y + s * pad.x) * v;
  if (mode === 'inside') { const b = INSIDE.find((q) => q.id === place) ?? INSIDE[0]!; l.x = Math.min(b.x + b.w / 2 - 0.8, Math.max(b.x - b.w / 2 + 0.8, nx)); l.y = Math.min(b.y + b.d / 2 - 0.8, Math.max(b.y - b.d / 2 + 0.8, ny)); return; }
  if (mode === 'under') { const nz = l.z + (Math.sin(l.pitch) * pad.y + pad.z) * v; if (ny < -1.5 && Math.abs(nx) < 3000 && groundLevel(nx, ny) < l.z - 0.8) { l.x = nx; l.y = ny; } l.z = Math.min(0.2, Math.max(groundLevel(l.x, l.y) + 0.9, nz)); return; }
  if (canStand(w, nx, l.y)) l.x = nx; if (canStand(w, l.x, ny)) l.y = ny; l.z = Math.max(QUAY, groundLevel(l.x, l.y)) + EYE;
}
/** The eye on a ship's bridge. `l` holds where the person looks, relative to the bow. */
export function onBridge(w: World, id: string, l: Look): Look | null { const it = w.fleet.items.get(id); if (!it) return null; const e = DIM[it.kind].eye; it.node.updateMatrixWorld(); F.set(e[0], e[1], 0).applyMatrix4(it.node.matrixWorld); return { x: F.x, y: -F.z, z: F.y, yaw: l.yaw - it.now.psi, pitch: l.pitch }; }
/** The eye of a quay crane driver, who sits behind the hanging load and travels with it. */
export function onCrane(w: World, id: string, l: Look): Look { const c = w.work.cabin(/^(STS|RTG)-\d+$/.test(id) ? id : 'STS-3'); if (c && id.startsWith('RTG')) { l.x = c.x + 1.8; l.y = c.y + 4; l.z = QUAY + 18.6; } else if (c) { l.x = c.x + 1.4; l.y = c.y + 3.6; l.z = QUAY + 44.4; } return l; }
const F = new Vector3();
export function aim(cam: PerspectiveCamera, l: Look) { cam.position.set(l.x, l.z, -l.y); cam.rotation.set(l.pitch, l.yaw, 0, 'YXZ'); }
export function readLook(cam: PerspectiveCamera): Look { cam.getWorldDirection(F); return { x: cam.position.x, y: -cam.position.z, z: cam.position.y, yaw: Math.atan2(-F.x, -F.z), pitch: Math.asin(Math.max(-1, Math.min(1, F.y))) }; }
