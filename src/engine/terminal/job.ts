import type { Ctx } from '../core/module';
import type { SimTime } from '../core/types';
import type { Call, CallsState, Reason } from '../marine/types';

/** What a terminal tells the port about the work on one ship. */
export interface ShipJob { call: string; ship: string; work: number; done: number; /** done at the start of the job */ from: number; stop: Reason | null; cause?: number; end: boolean; at: SimTime }
const HOME: Record<string, string> = { bulk: 'bulk', tanker: 'liquid', car: 'roro', general: 'cargo', cruise: 'cruise' };
export const jobOf = (ctx: Ctx, c: Call): ShipJob | null => { const j = ctx.peek<{ job: ShipJob | null }>(HOME[c.kind]!)?.job; return j && j.call === c.id ? j : null; };
/** The ship that a terminal works on now. */
export const shipAt = (ctx: Ctx, kind: Call['kind']): Call | undefined => ctx.peek<CallsState>('calls')?.calls.find((c) => c.kind === kind && c.moor && c.status === 'working');
export const freshJob = (c: Call, now: SimTime): ShipJob => ({ call: c.id, ship: c.ship, work: c.work, done: c.done, from: c.done, stop: null, end: false, at: now });
export const alongsideNow = (ctx: Ctx, id: string): Call | undefined => ctx.peek<CallsState>('calls')?.calls.find((c) => c.id === id && c.body && c.moor);
