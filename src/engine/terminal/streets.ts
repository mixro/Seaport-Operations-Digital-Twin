import { atan2, clamp, hypot } from '../core/math';
import { LANES } from '@/seed/safety';
import { ROADS, type P2 } from '@/seed/site';

/** Road network for fire engines, ambulances and guards. Built once from the drawn roads: they join where the lines cross or touch. */
interface Net { p: P2[]; to: [number, number][][] }
let net: Net | undefined;
function build(): Net {
  const p: P2[] = [], to: Net['to'] = [], node = (x: number, y: number) => { let i = p.findIndex((q) => hypot(q[0] - x, q[1] - y) < 9); if (i < 0) { i = p.length; p.push([x, y]); to.push([]); } return i; };
  const segs = [...ROADS.map((r) => r.line), ...LANES].flatMap((l) => l.slice(1).map((b, i) => [l[i]!, b] as const)).filter(([a, b]) => !(a[0] === 4200 && b[0] === 5200));
  const cuts = segs.map(() => new Set<number>()); // parts of the way, in thousandths
  segs.forEach(([a, b], i) => {
    const L = hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L; cuts[i]!.add(0); cuts[i]!.add(L);
    for (const [c, d] of segs) for (const q of [c, d]) { const t = (q[0] - a[0]) * ux + (q[1] - a[1]) * uy, off = Math.abs((q[0] - a[0]) * uy - (q[1] - a[1]) * ux); if (off < 14 && t > 0 && t < L) cuts[i]!.add(t); }
    for (const [c, d] of segs) { const vx = d[0] - c[0], vy = d[1] - c[1], k = ux * vy - uy * vx; if (Math.abs(k) < 1e-6) continue; const t = ((c[0] - a[0]) * vy - (c[1] - a[1]) * vx) / k, u = ((c[0] - a[0]) * uy - (c[1] - a[1]) * ux) / k; if (t > 0 && t < L && u > 0 && u < 1) cuts[i]!.add(t); }
  });
  const link = (a: number, b: number) => { if (a === b || to[a]!.some((q) => q[0] === b)) return; const d = hypot(p[a]![0] - p[b]![0], p[a]![1] - p[b]![1]); to[a]!.push([b, d]); to[b]!.push([a, d]); };
  segs.forEach(([a, b], i) => { const L = hypot(b[0] - a[0], b[1] - a[1]), l = [...cuts[i]!].sort((x, y) => x - y).map((t) => node(a[0] + ((b[0] - a[0]) * t) / L, a[1] + ((b[1] - a[1]) * t) / L)); for (let k = 1; k < l.length; k++) link(l[k - 1]!, l[k]!); });
  for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) if (hypot(p[i]![0] - p[j]![0], p[i]![1] - p[j]![1]) < 22) link(i, j);
  return { p, to };
}
/** Shortest way on the roads between two places. `avoid` is a closed circle: roads inside it cost far more. */
export function streetWay(from: P2, goal: P2, avoid?: { x: number; y: number; r: number }): P2[] {
  const g = (net ??= build()), inside = (x: number, y: number) => avoid !== undefined && hypot(x - avoid.x, y - avoid.y) < avoid.r;
  // The nearest place on any road, not the nearest crossing.
  const near = (q: P2) => { let best = { i: 0, j: 0, p: g.p[0]! }, d = Infinity; g.to.forEach((l, i) => { for (const [j, L] of l) if (j > i) { const [ax, ay] = g.p[i]!, [bx, by] = g.p[j]!, t = clamp(((q[0] - ax) * (bx - ax) + (q[1] - ay) * (by - ay)) / (L * L), 0, 1), x = ax + (bx - ax) * t, y = ay + (by - ay) * t, e = hypot(x - q[0], y - q[1]) + (inside(x, y) ? 300 : 0); if (e < d) { d = e; best = { i, j, p: [x, y] }; } } }); return best; };
  const A = near(from), B = near(goal), D = g.p.map(() => Infinity), prev = g.p.map(() => -1), done = g.p.map(() => false), gap = (n: number, q: P2) => hypot(g.p[n]![0] - q[0], g.p[n]![1] - q[1]); D[A.i] = gap(A.i, A.p); D[A.j] = gap(A.j, A.p);
  for (;;) { let u = -1; for (let i = 0; i < D.length; i++) if (!done[i] && D[i]! < Infinity && (u < 0 || D[i]! < D[u]!)) u = i; if (u < 0) break; done[u] = true; for (const [v, w] of g.to[u]!) { const n = g.p[v]!, c = D[u]! + w * (inside(n[0], n[1]) ? 12 : 1); if (c < D[v]!) { D[v] = c; prev[v] = u; } } }
  const end = D[B.i]! + gap(B.i, B.p) <= D[B.j]! + gap(B.j, B.p) ? B.i : B.j, mid: P2[] = []; const same = (A.i === B.i && A.j === B.j); if (!same && D[end]! < Infinity) for (let i = end; i >= 0; i = prev[i]!) mid.unshift(g.p[i]!);
  return [from, A.p, ...mid, B.p, goal].filter((q, i, l) => !i || hypot(q[0] - l[i - 1]![0], q[1] - l[i - 1]![1]) > 0.5);
}
/** Moves something along a way. Returns true at the end. */
export function follow(o: { x: number; y: number; h: number; k: number; way: P2[] }, step: number): boolean {
  let left = step; while (left > 0 && o.k < o.way.length) { const [x, y] = o.way[o.k]!, d = hypot(x - o.x, y - o.y); if (d > 0.01) o.h = atan2(x - o.x, y - o.y); if (d <= left) { o.x = x; o.y = y; left -= d; o.k++; } else { o.x += ((x - o.x) / d) * left; o.y += ((y - o.y) / d) * left; left = 0; } } return o.k >= o.way.length;
}
