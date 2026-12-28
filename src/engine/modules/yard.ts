import type { Module } from '../core/module';
import { YARD } from '@/seed/site';
import { SHIPPING_LINES } from '@/seed/lines';

export type BoxType = 'dry' | 'reefer' | 'dg' | 'oog' | 'empty';
export type Flow = 'import' | 'export' | 'tranship' | 'empty';
/** Exactly one place for each container. Yard: block 0-23, bay 0-33, row 0-5, tier 0-4. */
export type Place = ['yard', number, number, number, number];
export interface Box { id: number; size: 20 | 40; type: BoxType; line: number; weight: number; flow: Flow; arrived: number; at: Place }
export interface YardState { boxes: Record<string, Box>; next: number; teu: number; plugs: number }

export const AREA = (block: number): { type: BoxType; flow: Flow; fill: number } => {
  const row = Math.floor(block / 3);
  if (row <= 1) return { type: 'dry', flow: 'export', fill: 0.7 };
  if (row === 4) return { type: 'dry', flow: 'tranship', fill: 0.66 };
  if (row === 5) return { type: 'reefer', flow: block % 3 === 0 ? 'export' : 'import', fill: 0.5 };
  if (row === 6) return { type: 'empty', flow: 'empty', fill: 0.78 };
  if (block === 21) return { type: 'dg', flow: 'import', fill: 0.3 };
  if (block === 22) return { type: 'oog', flow: 'import', fill: 0.16 };
  return { type: 'dry', flow: 'import', fill: 0.66 };
};
const maxTier = (t: BoxType) => (t === 'reefer' ? 4 : t === 'dg' ? 2 : t === 'oog' ? 1 : YARD.tiers);

/** Totals are kept while boxes come and go, so nothing has to walk through the whole yard. */
export function count(s: YardState, b: Box, by: 1 | -1) { s.teu += (by * b.size) / 20; if (b.type === 'reefer') s.plugs += by; }

export const yard: Module<YardState> = {
  id: 'yard', period: 5,
  create(ctx) {
    const r = ctx.rng('yard'), boxes: Record<string, Box> = {}; let id = 200000 + r.int(0, 5000);
    for (let b = 0; b < YARD.cols * YARD.rows; b++) {
      const a = AREA(b);
      for (let row = 0; row < YARD.wide; row++) for (let bay = 0; bay < YARD.bays - 1; bay += 2) {
        const forty = r.chance(0.6) || a.type === 'reefer';
        for (const sub of forty ? [0] : [0, 1]) {
          const h = Math.min(maxTier(a.type), Math.max(0, Math.round(r.normal(a.fill * maxTier(a.type), 1.1)))); const line = r.int(0, SHIPPING_LINES.length - 1);
          // Heavy boxes go to the bottom of a stack.
          const w = Array.from({ length: h }, () => (a.type === 'empty' ? (forty ? 3.9 : 2.3) : Math.round(r.range(forty ? 9 : 6, forty ? 30 : 26) * 10) / 10)).sort((x, y) => y - x);
          for (let t = 0; t < h; t++) { id += r.int(1, 7); boxes[id] = { id, size: forty ? 40 : 20, type: a.type, line: a.type === 'empty' ? line : r.int(0, SHIPPING_LINES.length - 1), weight: w[t]!, flow: a.flow, arrived: ctx.time - r.int(3600, 9 * 86400), at: ['yard', b, bay + sub, row, t] }; }
        }
      }
    }
    const s: YardState = { boxes, next: id + 1, teu: 0, plugs: 0 }; for (const b of Object.values(boxes)) count(s, b, 1);
    return s;
  },
  step(ctx, s) {
    if (ctx.time % 60 && ctx.reading('YRD.TEU') !== undefined) return;
    ctx.point('YRD.TEU', s.teu); ctx.point('YRD.DENS', (s.teu / (YARD.cols * YARD.rows * YARD.bays * YARD.wide * YARD.tiers)) * 100); ctx.point('YRD.PLUGS', s.plugs);
  },
};
