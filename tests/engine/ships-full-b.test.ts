import { expect, test } from 'vitest';
import { C, L, R, full } from './cargo-kinds';

const T = { timeout: 200000 };
test('a tanker goes through every step of the transfer', T, () => { const { e } = full('tanker', 0, 36); expect(L(e).sum.landed).toBeGreaterThan(20000); expect(e.events.some((x) => x.type === 'esd.one')).toBe(false); });
test('a car carrier lands every vehicle over its ramp', T, () => { const { e, c } = full('car', 0, 22); expect(R(e).landed).toBe(c.work); });
test('a cruise ship lets everybody off and takes everybody on', T, () => { const { e } = full('cruise', 0, 20); expect(C(e).sum.ships).toBe(1); expect(C(e).sum.out).toBeGreaterThan(2000); expect(C(e).sum.in).toBeGreaterThan(2000); });
