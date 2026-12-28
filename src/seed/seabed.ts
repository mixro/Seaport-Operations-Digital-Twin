import { clamp, hypot, sin, smooth } from '@/engine/core/math';
import { BERTHS, BREAKWATERS, CHANNEL as C, QUAY, TURN, type P2 } from './site';

export function distToLine(x: number, y: number, l: readonly P2[]): number {
  let best = Infinity;
  for (let i = 1; i < l.length; i++) {
    const [ax, ay] = l[i - 1]!, [bx, by] = l[i]!, dx = bx - ax, dy = by - ay;
    const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1);
    best = Math.min(best, hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return best;
}
export function inside(x: number, y: number, poly: readonly P2[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [ax, ay] = poly[i]!, [bx, by] = poly[j]!; if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) c = !c; }
  return c;
}
export const BASIN: P2[] = [...BREAKWATERS[0]!.line, ...[...BREAKWATERS[1]!.line].reverse()];
/** Natural seabed before dredging, metres below chart datum. */
export function natural(x: number, y: number): number {
  const s = -y;
  const d = s < 1700 ? 4 + (s / 1700) * 4.5 : s < 9700 ? 8.5 + ((s - 1700) / 8000) * 9 : 17.5 + ((s - 9700) / 3600) * 6.5;
  return d + 0.5 * sin(x / 310 + y / 530) + 0.3 * sin(x / 97 - y / 141);
}
const DREDGED: P2[] = [[-450, 0], [1330, 0], [1330, -420], [840, -640], [800, -820], [540, -1120], [260, -1120], [-20, -750], [-450, -330]];
const LIQUID: P2[] = [[-1130, -236], [-820, -236], [-450, -215], [-10, -420], [-10, -760], [-700, -470], [-1130, -430]];
const CRUISE: P2[] = [[1330, 0], [1830, 0], [1830, -300], [1330, -420]];
const edge = (x: number, y: number, poly: P2[]) => (inside(x, y, poly) ? 0 : distToLine(x, y, [...poly, poly[0]!]));

/** Chart depth in metres below chart datum, as last dredged. Silt is added by the engine from phase 3. */
export function chartDepth(x: number, y: number): number {
  let d = natural(x, y);
  const cut = (depth: number, off: number) => { d = Math.max(d, depth - off / C.slope); };
  if (y <= C.innerTo && y >= C.outerFrom - 200) cut(y > C.innerFrom ? C.innerDepth : C.outerDepth, Math.max(0, Math.abs(x - C.x) - C.half));
  cut(TURN.depth, Math.max(0, hypot(x - TURN.x, y - TURN.y) - TURN.r));
  if (y > -1300) { cut(12 + 4.5 * smooth((900 - x) / 60) * smooth((x + 20) / 40) + (x < 0 ? 2.5 : 0), edge(x, y, DREDGED)); cut(14, edge(x, y, LIQUID)); cut(10.5, edge(x, y, CRUISE)); }
  for (const b of BERTHS) if (y > b.y - 75 && y <= b.y + 1) cut(b.depth, Math.max(0, b.x0 - x, x - b.x1));
  return d;
}
/** Ground or seabed level above chart datum, for drawing. */
export function groundLevel(x: number, y: number): number {
  if (y >= 0 && x > -1500 && x < 2330) return y > 880 ? QUAY + Math.max(0, (y - 1000) / 26) * (0.7 + 0.3 * sin(x / 420)) * smooth((y - 900) / 900) : QUAY - 0.12;
  if (y >= 0) { const beach = -1 + y * 0.055; return Math.min(QUAY + Math.max(0, (y - 900) / 24) * (0.7 + 0.3 * sin(x / 420)), beach + (y > 110 ? 0.4 * sin(x / 60) : 0)); }
  const shore = x <= -1500 || x >= 2330 ? smooth(-y / 300) : 1;
  let z = -chartDepth(x, y) * shore + (1 - shore) * (-1 + y * 0.03);
  for (const b of BREAKWATERS) { const q = distToLine(x, y, b.line); if (q < 45) z = Math.max(z, 7.5 - Math.max(0, q - 5) / 1.5); }
  return z;
}
