import { expect } from 'vitest';
import type { Engine } from '@/engine/core/engine';
import type { DrainsState } from '@/engine/modules/drains';
import type { PlanState } from '@/engine/modules/plan';
import type { SafetyState } from '@/engine/modules/safety';
import type { SecurityState } from '@/engine/modules/security';
import type { SpillState } from '@/engine/modules/spill';
import { balances, go, mod } from './cargo-kinds';

export const F = (e: Engine) => mod<SafetyState>(e, 'safety'), O = (e: Engine) => mod<SpillState>(e, 'spill'), D = (e: Engine) => mod<DrainsState>(e, 'drains'), P = (e: Engine) => mod<PlanState>(e, 'plan'), X = (e: Engine) => mod<SecurityState>(e, 'security');
/** Oil and rain water that came must equal what is there and what left, like every cargo. */
export const wet = balances;
export const did = (e: Engine, type: string, asset?: string) => e.events.find((x) => x.type === type && (!asset || x.asset === asset));
/** Runs in steps of a minute until something is true. Returns the minutes, or fails. */
export function until(e: Engine, what: () => boolean, max: number, say: string) { for (let m = 0; m <= max; m++) { if (what()) return m; go(e, 60); } expect.fail(`${say}: not within ${max} minutes`); }
/** Teams drive on roads and boats sail: nothing jumps. */
export function steady(e: Engine, minutes: number) { const at = (): [string, number, number][] => [...F(e).units, ...X(e).teams, ...O(e).boats, ...X(e).craft, { id: 'DRG-1', ...mod<{ ship: { x: number; y: number } }>(e, 'dredge').ship }].map((u) => [u.id, u.x, u.y]); let old = new Map(at().map((q) => [q[0], q])); for (let i = 0; i < minutes * 60; i++) { e.step(); const now = at(); for (const [id, x, y] of now) { const o = old.get(id); if (o) expect(Math.hypot(x - o[1], y - o[2]), `${id} moved`).toBeLessThan(17); } old = new Map(now.map((q) => [q[0], q])); } }
