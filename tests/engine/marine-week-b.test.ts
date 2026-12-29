import { test } from 'vitest';
import { sevenDays } from './marine-week';

test('ships keep apart and follow the rules for seven days, seed 21', { timeout: 400000 }, () => sevenDays(21));
