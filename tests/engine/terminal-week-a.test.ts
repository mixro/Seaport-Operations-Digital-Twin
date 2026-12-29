import { test } from 'vitest';
import { week } from './terminal';

test('all containers are accounted for during seven days, run A', { timeout: 400000 }, () => week(7));
