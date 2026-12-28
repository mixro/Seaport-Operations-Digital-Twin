import { cos, log, TAU } from './math';

/** One independent seeded stream for each module, so one extra truck cannot change the weather. */
export type RngState = { s: number };

export function hashText(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}
export const seedStream = (seed: number, name: string): RngState => ({ s: (hashText(name) ^ Math.imul(seed | 0, 2654435761)) >>> 0 });

export class Rng {
  constructor(private st: RngState) {}
  next(): number {
    this.st.s = (this.st.s + 0x6d2b79f5) >>> 0;
    let t = this.st.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(lo: number, hi: number) { return lo + (hi - lo) * this.next(); }
  int(lo: number, hi: number) { return lo + Math.floor(this.next() * (hi - lo + 1)); }
  chance(p: number) { return this.next() < p; }
  normal(mean = 0, sd = 1) { return mean + sd * Math.sqrt(-2 * log(1 - this.next())) * cos(TAU * this.next()); }
  exp(mean: number) { return -mean * log(1 - this.next()); }
  pick<T>(list: readonly T[]): T { return list[Math.floor(this.next() * list.length)] as T; }
  weighted<T>(list: readonly { item: T; w: number }[]): T {
    let r = this.next() * list.reduce((a, b) => a + b.w, 0);
    for (const e of list) { r -= e.w; if (r < 0) return e.item; }
    return list[list.length - 1]!.item;
  }
}
