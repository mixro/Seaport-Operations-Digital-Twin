import { test } from 'vitest';
import { week } from './terminal';

test('all containers are accounted for during seven days, run B', { timeout: 400000 }, () => week(21));
