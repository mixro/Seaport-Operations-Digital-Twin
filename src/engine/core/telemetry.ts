import type { Engine } from './engine';

const EVERY = 60, KEEP = 3 * 1440; // one sample a minute for three days
/** Trend history. It is not part of the state, because it never influences the simulation. */
export class Trends {
  private times = new Float64Array(KEEP);
  private data = new Map<string, Float32Array>();
  private n = 0;
  constructor(ids: string[]) { for (const id of ids) this.data.set(id, new Float32Array(KEEP).fill(NaN)); }
  sample(e: Engine) {
    if (e.state.time % EVERY) return;
    const i = this.n++ % KEEP;
    this.times[i] = e.state.time;
    for (const [id, d] of this.data) { const v = e.state.points[id]?.v; d[i] = typeof v === 'number' ? v : typeof v === 'boolean' ? +v : NaN; }
  }
  cut(time: number) { while (this.n > 0 && this.times[(this.n - 1) % KEEP]! > time) this.n--; }
  query(ids: string[], from: number, to: number, max = 400) {
    const idx: number[] = [];
    for (let k = Math.max(0, this.n - KEEP); k < this.n; k++) { const t = this.times[k % KEEP]!; if (t >= from && t <= to) idx.push(k % KEEP); }
    const every = Math.max(1, Math.ceil(idx.length / max));
    const use = idx.filter((_, j) => (idx.length - 1 - j) % every === 0);
    return { t: use.map((i) => this.times[i]!), v: Object.fromEntries(ids.map((id) => [id, use.map((i) => this.data.get(id)?.[i] ?? NaN)])) as Record<string, number[]> };
  }
}
