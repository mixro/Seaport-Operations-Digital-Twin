import { expect, test } from 'vitest';
import { createSession } from '@/engine';
import type { TerminalState } from '@/engine/terminal/types';

test('between two storms the cranes go back to work', { timeout: 300000 }, () => {
  const e = createSession({ seed: 2027 }).engine; e.step(); const from = e.state.time; let run = 0, longest = 0, pinned = 0; // this run has one storm after 26 hours and the next after 54
  for (let i = 0; i < 56 * 4; i++) { e.runTo(from + 900 * (i + 1)); const all = (e.state.mod.yard as unknown as TerminalState).cranes.filter((c) => c.kind === 'sts' && c.state === 'pinned').length > 3; if (all) pinned++; run = all && Number(e.state.bus['env.gust']) < 14 ? run + 1 : 0; longest = Math.max(longest, run); }
  expect(pinned).toBeGreaterThan(8); expect(longest / 4).toBeLessThan(6);
});
