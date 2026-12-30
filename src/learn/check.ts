import type { Json, Reading, SimEvent, SimTime } from '@/engine/core/types';
import type { Check } from '@/seed/learn';

/** What a check can look at. The app fills it from snapshots, the tests from the engine. */
export interface Look { time: SimTime; points: Record<string, Reading>; /** events since the step began */ events: SimEvent[]; /** time when the step began */ since: SimTime; page?: string; sel?: string | null; labs?: string[] }
const same = (a: Json | undefined, b: Json) => a === b || JSON.stringify(a) === JSON.stringify(b);
export function holds(c: Check, l: Look): boolean {
  if ('e' in c) return l.events.some((e) => e.type === c.e && (!c.a || e.asset === c.a) && (!c.d || Object.entries(c.d).every(([k, v]) => e.data?.[k] === v)));
  if ('p' in c) { const v = l.points[c.p]?.v; return c.is !== undefined ? v === c.is : typeof v === 'number' && (c.gt === undefined || v > c.gt) && (c.lt === undefined || v < c.lt); }
  if ('c' in c) return l.events.some((e) => e.type === 'command' && e.data?.action === c.c && (!c.t || e.asset === c.t) && (c.v === undefined || same(e.data.value, c.v)));
  if ('page' in c) return l.page === c.page;
  if ('sel' in c) return !!l.sel?.startsWith(c.sel);
  if ('lab' in c) return !!l.labs?.includes(c.lab);
  return l.time - l.since >= c.wait;
}
export const met = (on: Check[] | undefined, l: Look) => !on?.length || on.some((c) => holds(c, l));
