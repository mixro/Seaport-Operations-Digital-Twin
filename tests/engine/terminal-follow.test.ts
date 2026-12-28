import { expect, test } from 'vitest';
import { createSession } from '@/engine';
import { PARAMS } from '@/seed/params';
import { HOUR, yardOf } from './terminal';

test('one container can be followed from the ship to a truck or a train', { timeout: 200000 }, () => {
  const e = createSession({ seed: 7 }).engine; e.runTo(PARAMS.start); let ok = false; for (let i = 0; i < 60 && !ok; i++) { ok = e.command({ by: 'student', target: 'BOX-0', action: 'yard.track', value: 'next' }).ok; if (!ok) e.runTo(e.state.time + HOUR); } expect(ok).toBe(true);
  const k = () => yardOf(e).track!; for (let i = 0; i < 160 && !k().gone; i++) e.runTo(e.state.time + HOUR); const kinds = k().steps.map((q) => q[1]); expect(k().gone).toBe(true); expect(['truck', 'rail']).toContain(k().steps.at(-1)![2]);
  // Every step of the way happens, and in the right order.
  let from = 0; for (const want of ['ship', 'crane', 'vehicle', 'crane', 'yard', 'crane', 'vehicle', 'gone']) { const i = kinds.indexOf(want as never, from); expect(i, `${want} in ${kinds.join(' ')}`).toBeGreaterThanOrEqual(from); from = i + 1; }
  const times = k().steps.map((q) => q[0]); expect([...times].sort((a, b) => a - b)).toEqual(times);
});
