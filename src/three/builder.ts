import { BufferAttribute, BufferGeometry, Color, ShapeUtils, Vector2 } from 'three';
import type { P2 } from '@/seed/site';

const col = new Color();
/** Collects many simple solids into one geometry with vertex colours. Input is in site axes, output in three axes. */
export class Builder {
  private p: number[] = []; private n: number[] = []; private c: number[] = [];
  /** Shift and turn applied to everything that is added next. */
  ox = 0; oy = 0; oz = 0; private cs = 1; private sn = 0;
  at(x: number, y: number, z = 0, turn = 0) { this.ox = x; this.oy = y; this.oz = z; this.cs = Math.cos(turn); this.sn = Math.sin(turn); return this; }
  private tri(a: number[], b: number[], c: number[], color: string | number, na?: number[], nb?: number[], nc?: number[]) {
    const f = (v: number[]) => { const x = v[0]! * this.cs - v[1]! * this.sn + this.ox, y = v[0]! * this.sn + v[1]! * this.cs + this.oy; return [x, v[2]! + this.oz, -y]; };
    const g = (v: number[]) => { const x = v[0]! * this.cs - v[1]! * this.sn, y = v[0]! * this.sn + v[1]! * this.cs; return [x, v[2]!, -y]; };
    if (!na) { const u = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!], w = [c[0]! - a[0]!, c[1]! - a[1]!, c[2]! - a[2]!]; const m = [u[1]! * w[2]! - u[2]! * w[1]!, u[2]! * w[0]! - u[0]! * w[2]!, u[0]! * w[1]! - u[1]! * w[0]!]; const l = Math.hypot(m[0]!, m[1]!, m[2]!) || 1; na = nb = nc = [m[0]! / l, m[1]! / l, m[2]! / l]; }
    col.set(color);
    for (const [v, k] of [[a, na], [b, nb!], [c, nc!]] as const) { this.p.push(...f(v)); this.n.push(...g(k)); this.c.push(col.r, col.g, col.b); }
  }
  quad(a: number[], b: number[], c: number[], d: number[], color: string) { this.tri(a, b, c, color); this.tri(a, c, d, color); return this; }
  /** Centre x, y; bottom z. */
  box(color: string, x: number, y: number, z: number, w: number, d: number, h: number, bottom = true) {
    const a = x - w / 2, b = x + w / 2, e = y - d / 2, f = y + d / 2, t = z + h;
    this.quad([a, e, t], [b, e, t], [b, f, t], [a, f, t], color).quad([a, e, z], [b, e, z], [b, e, t], [a, e, t], color).quad([b, f, z], [a, f, z], [a, f, t], [b, f, t], color).quad([b, e, z], [b, f, z], [b, f, t], [b, e, t], color).quad([a, f, z], [a, e, z], [a, e, t], [a, f, t], color);
    if (bottom) this.quad([a, f, z], [b, f, z], [b, e, z], [a, e, z], color);
    return this;
  }
  cyl(color: string, x: number, y: number, z: number, r: number, h: number, seg = 12, r2 = r, cap = true) {
    const sl = (r - r2) / (h || 1);
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * 2 * Math.PI, b = ((i + 1) / seg) * 2 * Math.PI, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      const A = [x + ca * r, y + sa * r, z], B = [x + cb * r, y + sb * r, z], C = [x + cb * r2, y + sb * r2, z + h], D = [x + ca * r2, y + sa * r2, z + h], na = [ca, sa, sl], nb = [cb, sb, sl];
      this.tri(A, B, C, color, na, nb, nb); if (r2 > 0) this.tri(A, C, D, color, na, nb, na);
      if (cap && r2 > 0) this.tri([x, y, z + h], D, C, color);
    }
    return this;
  }
  /** A square bar between two points. */
  beam(color: string, a: [number, number, number], b: [number, number, number], t: number, t2 = t) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(d[0]!, d[1]!, d[2]!) || 1, u = d.map((v) => v / l);
    const ref = Math.abs(u[2]!) > 0.95 ? [1, 0, 0] : [0, 0, 1];
    let s = [u[1]! * ref[2]! - u[2]! * ref[1]!, u[2]! * ref[0]! - u[0]! * ref[2]!, u[0]! * ref[1]! - u[1]! * ref[0]!]; const sl = Math.hypot(s[0]!, s[1]!, s[2]!); s = s.map((v) => (v / sl) * (t / 2));
    const k = [s[1]! * u[2]! - s[2]! * u[1]!, s[2]! * u[0]! - s[0]! * u[2]!, s[0]! * u[1]! - s[1]! * u[0]!].map((v) => (v / (t / 2)) * (t2 / 2));
    const q = (o: number[], i: number, j: number) => [o[0]! + s[0]! * i + k[0]! * j, o[1]! + s[1]! * i + k[1]! * j, o[2]! + s[2]! * i + k[2]! * j];
    const R = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
    for (let i = 0; i < 4; i++) { const m = R[i]!, n = R[(i + 1) % 4]!; this.quad(q(a, m[0], m[1]), q(b, m[0], m[1]), q(b, n[0], n[1]), q(a, n[0], n[1]), color); }
    this.quad(q(b, -1, -1), q(b, -1, 1), q(b, 1, 1), q(b, 1, -1), color); this.quad(q(a, -1, -1), q(a, 1, -1), q(a, 1, 1), q(a, -1, 1), color);
    return this;
  }
  poly(color: string, pts: P2[], z: number) {
    const v = pts.map((q) => new Vector2(q[0], q[1])); const ccw = ShapeUtils.isClockWise(v) ? v.reverse() : v;
    for (const f of ShapeUtils.triangulateShape(ccw, [])) { const [a, b, c] = f.map((i) => [ccw[i]!.x, ccw[i]!.y, z]) as [number[], number[], number[]]; this.tri(a, b, c, color, [0, 0, 1], [0, 0, 1], [0, 0, 1]); }
    return this;
  }
  rect(color: string, x0: number, y0: number, x1: number, y1: number, z: number) { return this.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], color); }
  /** A flat band along a line, for roads, rails and painted lines. */
  strip(color: string, line: P2[], w: number, z: number) {
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1]!, b = line[i]!, dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, e = i < line.length - 1 ? w / 2 : 0, s = i > 1 ? w / 2 : 0;
      const px = (-dy / l) * (w / 2), py = (dx / l) * (w / 2), ax = a[0] - (dx / l) * s, ay = a[1] - (dy / l) * s, bx = b[0] + (dx / l) * e, by = b[1] + (dy / l) * e;
      this.quad([ax - px, ay - py, z], [bx - px, by - py, z], [bx + px, by + py, z], [ax + px, ay + py, z], color);
    }
    return this;
  }
  /** Dashes along a straight line. */
  dashes(color: string, a: P2, b: P2, w: number, z: number, on: number, off: number) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l;
    for (let s = 0; s < l; s += on + off) { const e = Math.min(l, s + on); this.strip(color, [[a[0] + ux * s, a[1] + uy * s], [a[0] + ux * e, a[1] + uy * e]], w, z); }
    return this;
  }
  get empty() { return this.p.length === 0; }
  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(this.n), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(this.c), 3));
    g.computeBoundingSphere(); this.p = []; this.n = []; this.c = [];
    return g;
  }
}
