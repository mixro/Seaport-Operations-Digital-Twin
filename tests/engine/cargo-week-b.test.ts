import { test } from 'vitest';
import { week } from './cargo-kinds';

test('grain, goods, product, vehicles and people are accounted for during seven days, run B', { timeout: 400000 }, () => { week(12); });
