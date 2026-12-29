import { hypot } from '../core/math';
import type { P2 } from '@/seed/site';

/** Way of a small boat between two places: clear of the ships at the quays, around the jetty, and through the entrance. */
export function waterWay(from: P2, to: P2): P2[] {
  const out: P2[] = [from], lane = -300, outside = (p: P2) => p[1] < -1600; const quay = (p: P2) => p[1] > -290;
  if (hypot(from[0] - to[0], from[1] - to[1]) < 160 && !outside(from) === !outside(to)) return [from, to];
  if (!outside(from) && quay(from)) out.push([from[0], lane]); if (outside(from) && !outside(to)) out.push([400, -1800], [420, -1450]); if (!outside(from) && outside(to)) out.push([420, -1450], [400, -1800]);
  if (!outside(to) && quay(to)) out.push([to[0], to[0] < -700 ? -340 : lane]); out.push(to); return out;
}
