import { BufferAttribute, BufferGeometry, Color, Group, Mesh } from 'three';
import { groundLevel, distToLine } from '@/seed/seabed';
import { BREAKWATERS } from '@/seed/site';
import { Builder } from '../builder';
import { MAT } from '../materials';

/** Lines closer together near the port, wide apart far away. */
function axis(knots: [number, number][]) { const out: number[] = []; for (let i = 1; i < knots.length; i++) { const [a, s] = knots[i - 1]!, b = knots[i]![0], n = Math.max(1, Math.round((b - a) / s)); for (let k = 0; k < n; k++) out.push(a + ((b - a) * k) / n); } out.push(knots.at(-1)![0]); return out; }
export function terrain(): Mesh {
  const xs = axis([[-14000, 900], [-4000, 200], [-1700, 25], [-1000, 20], [240, 5], [560, 20], [1000, 25], [2600, 200], [5000, 900], [15000, 900]]);
  const ys = axis([[-15000, 500], [-10200, 200], [-4300, 100], [-1800, 25], [-1200, 20], [-60, 7], [0, 1]]).slice(0, -1).concat([-0.02, 0.02], axis([[4, 22], [160, 120], [880, 60], [2000, 250], [9000, 1000], [16000, 1000]]));
  const p = new Float32Array(xs.length * ys.length * 3), c = new Float32Array(p.length), idx: number[] = []; const k = new Color();
  ys.forEach((y, j) => xs.forEach((x, i) => {
    const o = (j * xs.length + i) * 3, z = groundLevel(x, y); p[o] = x; p[o + 1] = z; p[o + 2] = -y;
    const rock = z > -14 && BREAKWATERS.some((b) => distToLine(x, y, b.line) < 34);
    if (rock) k.set('#77756d'); else if (z < 0.5 && y < 0) k.set(z < -13 ? '#8d8468' : '#b3a57e'); else if (z < 3.2) k.set('#dccba0'); else if (y < 870 && x > -1500 && x < 2330) k.set('#a7a48e'); else k.set('#7f8f5c').lerp(new Color('#59704a'), Math.min(1, z / 160) * 0.8 + 0.2 * Math.sin(x * 0.011) * Math.cos(y * 0.013));
    c[o] = k.r; c[o + 1] = k.g; c[o + 2] = k.b;
  }));
  for (let j = 1; j < ys.length; j++) for (let i = 1; i < xs.length; i++) { const a = (j - 1) * xs.length + i - 1, b = a + 1, d = j * xs.length + i - 1, e = d + 1; idx.push(a, b, e, a, e, d); }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(p, 3)); g.setAttribute('color', new BufferAttribute(c, 3)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
  const m = new Mesh(g, MAT.ground); m.receiveShadow = true; m.name = 'terrain'; return m;
}
/** Armour blocks on the breakwaters and their crown walls and lights. */
export function breakwaters(): Group {
  const grp = new Group(), b = new Builder(); let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (const w of BREAKWATERS) {
    b.at(0, 0);
    for (let i = 1; i < w.line.length; i++) {
      const [ax, ay] = w.line[i - 1]!, [bx, by] = w.line[i]!, l = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / l, uy = (by - ay) / l;
      b.at(0, 0); b.beam('#a8a69c', [ax, ay, 8.3], [bx, by, 8.3], 5, 2);
      for (let q = 0; q < l; q += 5.5) for (const side of [-1, 1]) for (let row = 0; row < 3; row++) { const off = side * (6 + row * 4.4 + r() * 2), z = 6.4 - row * 2.7 - r(); b.at(ax + ux * q - uy * off, ay + uy * q + ux * off, z, r() * 6.3); const v = 2 + r() * 1.6; b.box(['#8a877e', '#98958b', '#7a786f', '#a19d92'][Math.floor(r() * 4)]!, 0, 0, 0, v * 1.3, v, v, false); }
    }
    const h = w.line.at(-1)!; b.at(h[0], h[1], 8); const c = w.head === 'red' ? '#b3261e' : '#1f7a45';
    b.cyl('#c9c6bb', 0, 0, -3, 9, 3.4, 16).cyl(c, 0, 0, 0, 2.1, 5, 14, 1.9).cyl('#f2f2ee', 0, 0, 5, 1.9, 2.4, 14, 1.8).cyl(c, 0, 0, 7.4, 1.8, 3, 14, 1.7).cyl('#dfe6e8', 0, 0, 10.4, 1.1, 1.6, 10).cyl(c, 0, 0, 12, 1.4, 1, 10, 0);
  }
  const m = new Mesh(b.build(), MAT.matte); m.castShadow = m.receiveShadow = true; grp.add(m); grp.name = 'breakwaters'; return grp;
}
