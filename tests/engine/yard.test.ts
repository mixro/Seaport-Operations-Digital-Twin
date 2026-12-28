import { expect, test } from 'vitest';
import { createSession } from '@/engine';
import type { YardState } from '@/engine/modules/yard';
import { YARD } from '@/seed/site';

const yardOf = (seed: number) => (createSession({ seed }).engine.state.mod.yard as unknown as YardState).boxes;
test('the starting yard is legal: one box for each place, nothing floats, heavy below light', () => {
  const boxes = Object.values(yardOf(7)), at = new Map<string, (typeof boxes)[number]>();
  for (const b of boxes) { const [, k, bay, row, tier] = b.at; expect(k).toBeLessThan(24); expect(row).toBeLessThan(YARD.wide); expect(tier).toBeLessThan(YARD.tiers); for (const q of b.size === 40 ? [bay, bay + 1] : [bay]) { expect(q).toBeLessThan(YARD.bays); const key = `${k}.${q}.${row}.${tier}`; expect(at.has(key)).toBe(false); at.set(key, b); } }
  for (const b of boxes) { const [, k, bay, row, tier] = b.at; if (tier === 0) continue; for (const q of b.size === 40 ? [bay, bay + 1] : [bay]) { const under = at.get(`${k}.${q}.${row}.${tier - 1}`); expect(under).toBeDefined(); expect(under!.weight).toBeGreaterThanOrEqual(b.weight); } }
  expect(boxes.length).toBeGreaterThan(8000);
});
test('the same seed gives the same yard', () => { expect(yardOf(11)).toEqual(yardOf(11)); expect(Object.keys(yardOf(11))).not.toEqual(Object.keys(yardOf(12))); });
