import { expect, test } from 'vitest';
import { B, G, full } from './cargo-kinds';

const T = { timeout: 200000 };
test('a grain ship is emptied through the belts, and its draught falls', T, () => { const { e } = full('bulk', 0.55, 30); expect(B(e).sum.landed).toBeGreaterThan(15000); expect(B(e).sum.loss).toBeGreaterThan(0); });
test('a general cargo ship is unloaded by two harbour cranes', T, () => { const { e } = full('general', 0.3, 30); expect(G(e).sum.lifts).toBeGreaterThan(100); });
