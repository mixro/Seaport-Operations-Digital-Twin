import { expect, test } from 'vitest';
import { createSession } from '@/engine';
import type { Box, YardState } from '@/engine/modules/yard';
import { YARD } from '@/seed/site';

const yardOf = (seed: number) => (createSession({ seed }).engine.state.mod.yard as unknown as YardState).boxes;
test('the starting yard is legal: one box for each place, nothing floats, no heavy box on a light one', () => {
  const boxes = Object.values(yardOf(7)).filter((b) => b.at[0] === 'yard'), at = new Map<string, Box>(), spots = (b: Box) => { const [, k, bay, row, tier] = b.at as ['yard', number, number, number, number]; return { k, row, tier, bays: b.size === 40 ? [bay, bay + 1] : [bay] }; };
  for (const b of boxes) { const p = spots(b); expect(p.k).toBeLessThan(24); expect(p.row).toBeLessThan(YARD.wide); expect(p.tier).toBeLessThan(YARD.tiers); for (const q of p.bays) { expect(q).toBeLessThan(YARD.bays); const key = `${p.k}.${q}.${p.row}.${p.tier}`; expect(at.has(key)).toBe(false); at.set(key, b); } }
  for (const b of boxes) { const p = spots(b); if (p.tier === 0) continue; for (const q of p.bays) { const under = at.get(`${p.k}.${q}.${p.row}.${p.tier - 1}`); expect(under).toBeDefined(); expect(under!.weight + 6.01).toBeGreaterThanOrEqual(b.weight); } }
  expect(boxes.length).toBeGreaterThan(8000);
});
test('the same seed gives the same yard', () => { expect(yardOf(11)).toEqual(yardOf(11)); expect(Object.keys(yardOf(11))).not.toEqual(Object.keys(yardOf(12))); });
