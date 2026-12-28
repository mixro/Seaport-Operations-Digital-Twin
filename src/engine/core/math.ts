/**
 * Elementary functions built only from + - * / and sqrt, which IEEE 754 defines exactly.
 * Math.sin and friends may differ in the last digit between browsers, and one different
 * digit is enough to give a different event log for the same seed.
 */
export const PI = Math.PI;
export const TAU = 2 * PI;
export const DEG = PI / 180;
const LN2 = 0.6931471805599453;

export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, f: number) => a + (b - a) * f;
export const smooth = (f: number) => { const x = clamp(f, 0, 1); return x * x * (3 - 2 * x); };
export const hypot = (x: number, y: number) => Math.sqrt(x * x + y * y);

function sinCore(r: number): number { // |r| <= pi/4
  const q = r * r;
  return r * (1 + q * (-1 / 6 + q * (1 / 120 + q * (-1 / 5040 + q * (1 / 362880 + q * (-1 / 39916800 + q / 6227020800))))));
}
function cosCore(r: number): number {
  const q = r * r;
  return 1 + q * (-1 / 2 + q * (1 / 24 + q * (-1 / 720 + q * (1 / 40320 + q * (-1 / 3628800 + q * (1 / 479001600 - q / 87178291200))))));
}
export function sin(x: number): number {
  const k = Math.round(x / (PI / 2));
  const r = x - k * (PI / 2);
  switch (((k % 4) + 4) % 4) {
    case 0: return sinCore(r);
    case 1: return cosCore(r);
    case 2: return -sinCore(r);
    default: return -cosCore(r);
  }
}
export const cos = (x: number) => sin(x + PI / 2);

function atanCore(x: number): number { // |x| <= tan(pi/8), series
  const q = x * x;
  let sum = 0;
  for (let n = 33; n >= 1; n -= 2) sum = 1 / n - q * sum;
  return x * sum;
}
export function atan(x: number): number {
  if (x < 0) return -atan(-x);
  if (x > 1) return PI / 2 - atan(1 / x);
  if (x > 0.4142135623730951) return PI / 4 + atanCore((x - 1) / (x + 1));
  return atanCore(x);
}
export function atan2(y: number, x: number): number {
  if (x > 0) return atan(y / x);
  if (x < 0) return y >= 0 ? atan(y / x) + PI : atan(y / x) - PI;
  return y > 0 ? PI / 2 : y < 0 ? -PI / 2 : 0;
}
export const acos = (x: number) => { const c = clamp(x, -1, 1); return atan2(Math.sqrt(1 - c * c), c); };
export const asin = (x: number) => PI / 2 - acos(x);

export function powi(x: number, n: number): number {
  let r = 1, b = x, e = Math.abs(n);
  while (e > 0) { if (e & 1) r *= b; b *= b; e >>= 1; }
  return n < 0 ? 1 / r : r;
}
export function exp(x: number): number {
  if (x < -745) return 0;
  const k = Math.round(x / LN2);
  const r = x - k * LN2;
  let t = 1, s = 1;
  for (let n = 1; n < 16; n++) { t *= r / n; s += t; }
  return s * powi(2, k);
}
export function log(x: number): number {
  if (x <= 0) return -Infinity;
  let e = 0, m = x;
  while (m > 1.4142135623730951) { m /= 2; e++; }
  while (m < 0.7071067811865476) { m *= 2; e--; }
  const z = (m - 1) / (m + 1), q = z * z;
  let s = 0;
  for (let n = 25; n >= 1; n -= 2) s = 1 / n + q * s;
  return 2 * z * s + e * LN2;
}
export const pow = (x: number, y: number) => (x === 0 ? 0 : exp(y * log(x)));
/** Difference between two headings in radians, from -pi to pi. */
export const angleDiff = (a: number, b: number) => { let d = (a - b) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return d; };
