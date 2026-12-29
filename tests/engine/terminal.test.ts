import { expect, test } from 'vitest';
import { createSession } from '@/engine';
import type { Engine } from '@/engine/core/engine';
import { bays } from '@/engine/terminal/stow';
import { LIMITS } from '@/seed/terminal';
import { PARAMS } from '@/seed/params';
import { audit, balance, HOUR, yardOf } from './terminal';

const begin = (seed = 7) => { const e = createSession({ seed }).engine; e.runTo(PARAMS.start); return e; };
const say = (e: Engine, target: string, action: string, value?: unknown) => e.command({ by: 'student', target, action, value: value as never });
const on = (e: Engine, s: number) => e.runTo(e.state.time + s);

test('cranes stop in strong wind, and nobody can start them', () => {
  const e = begin(); on(e, HOUR); expect(yardOf(e).cranes.some((c) => c.kind === 'sts' && c.lift)).toBe(true); say(e, 'SEA', 'weather.preset', 'storm'); let seen = false;
  for (let i = 0; i < 6 * HOUR && !seen; i += 30) { on(e, 30); if ((e.state.bus['env.gust'] as number) > PARAMS.limits.craneStop + 1) { on(e, 500); if ((e.state.bus['env.gust'] as number) <= PARAMS.limits.craneStop) continue; /* the lift that was under way is finished first */  seen = true; const s = yardOf(e), at = s.cranes.map((c) => c.x); for (const c of s.cranes) if (c.kind === 'sts' && c.call) expect(['wind', 'boom', 'pinned']).toContain(c.state); const r = say(e, 'STS-1', 'yard.crane', 'go'); expect(!r.ok && r.reason).toBe('refuse.wind'); on(e, 10); expect(yardOf(e).cranes.slice(0, 6).map((c) => c.x)).toEqual(at.slice(0, 6)); } }
  expect(seen).toBe(true);
});
test('a stuck spreader needs its five steps in order', () => {
  const e = begin(); let id = ''; for (let i = 0; i < 200 && !id; i++) { on(e, 60); id = yardOf(e).cranes.find((c) => ['STS-2', 'STS-4', 'STS-5'].includes(c.id) && c.phase >= 5 && c.boxes.length)?.id ?? ''; } expect(id).not.toBe('');
  expect(say(e, id, 'fault.inject', { type: 'sts.spreader' }).ok).toBe(true); on(e, 60); const c = () => yardOf(e).cranes.find((q) => q.id === id)!; expect(c().state).toBe('stuck'); const box = c().boxes[0]!; on(e, 600); expect(yardOf(e).boxes[box]!.at).toEqual(['crane', id]);
  const no = say(e, id, 'yard.recover', 'release'); expect(!no.ok && no.reason).toBe('refuse.order.stop'); for (const k of ['stop', 'clear', 'secure', 'release']) expect(say(e, id, 'yard.recover', k).ok).toBe(true); const still = say(e, id, 'yard.recover', 'test'); expect(!still.ok && still.reason).toBe('refuse.faultStays');
  say(e, '*', 'fault.clear'); expect(say(e, id, 'yard.recover', 'test').ok).toBe(true); on(e, 1200); expect(yardOf(e).boxes[box]?.at).not.toEqual(['crane', id]);
});
test('loading changes draught and stability, and an unsafe order is refused', () => {
  const e = begin(); for (let i = 0; i < 40 && !Object.values(yardOf(e).ships).some((w) => w.ready); i++) on(e, HOUR); const w = () => Object.values(yardOf(e).ships).find((q) => q.ready)!; const call = w().call, w0 = w().w, T0 = w().T; on(e, 3 * HOUR); const x = yardOf(e).ships[call]!; expect(Math.abs(x.w - w0)).toBeGreaterThan(50); expect(Math.sign(x.T - T0)).toBe(Math.sign(x.w - w0));
  // Fill all free places on deck with heavy cargo: the ship becomes top-heavy and the planner must refuse to go on.
  const b = bays(x.kind), tiers = b.hold + b.deck; for (let i = 0; i < x.cells.length; i++) if ((i >> 1) % tiers >= b.hold && x.cells[i] === 0) x.cells[i] = -305; for (let i = 0; i < x.cells.length; i++) if ((i >> 1) % tiers < b.hold && x.cells[i]! < 0) x.cells[i] = -20;
  const r = say(e, call, 'yard.order', 'heavyHigh'); expect(!r.ok && r.reason).toBe('refuse.gm'); on(e, 700); const y = yardOf(e).ships[call]; if (y) { expect(y.gm).toBeLessThan(LIMITS.plan); if (y.gm < LIMITS.gm) { expect(y.stopped).toBe('gm'); expect(e.state.alarms['CT-GM']!.active).toBe(true); } }
});
test('without power reefers warm slowly, and a leak stays until the team has worked', () => {
  const e = begin(); expect(say(e, 'BLK-F1', 'fault.inject', { type: 'reefer.power' }).ok).toBe(true); on(e, 700); expect(e.state.points['YRD.RFOFF']!.v as number).toBeGreaterThan(5); expect(e.state.alarms['YRD-RFOFF']!.active).toBe(true); const b = Object.values(yardOf(e).boxes).find((q) => (q.off ?? 0) > 0 && q.set! < -10)!, t0 = b.temp!; on(e, 6 * HOUR); const now = yardOf(e).boxes[b.id]; if (now?.at[0] === 'yard') { expect(now.temp! - t0).toBeGreaterThan(0.5); expect(now.temp! - t0).toBeLessThan(5); }
  say(e, 'FP', 'safety.auto', false); say(e, 'BLK-H1', 'fault.inject', { type: 'dg.leak' }); on(e, 60); expect(e.state.alarms['YRD-LEAK']!.active).toBe(true); on(e, HOUR); expect(e.state.points['YRD.LEAK']!.v).toBe(true); expect(say(e, 'BLK-H1', 'yard.leak').ok).toBe(true); on(e, HOUR); expect(e.state.points['YRD.LEAK']!.v).toBe(false);
});
test('a container without a verified weight is not loaded', () => {
  const e = begin(3); const s = yardOf(e), bad = Object.values(s.boxes).filter((b) => b.flow === 'export' && b.call && !s.ships[b.call]).slice(0, 5); for (const b of bad) b.vgm = false; expect(bad.length).toBeGreaterThan(0); for (let i = 0; i < 30; i++) { on(e, HOUR); for (const b of bad) { const q = yardOf(e).boxes[b.id]; if (q && !q.vgm) expect(q.at[0]).not.toBe('ship'); } } expect(audit(yardOf(e))).toEqual([]);
});
test('going back in time gives the same terminal again', () => {
  const s = createSession({ seed: 5 }); s.engine.runTo(PARAMS.start); const t = PARAMS.start + 5000; while (s.engine.state.time < t) s.step(); s.command({ by: 'student', target: 'GATE-SYS', action: 'yard.lanes', value: 3 }); while (s.engine.state.time < t + 5000) s.step(); const a = JSON.stringify(s.engine.state.mod.yard); s.rewind(t - 2000, true); while (s.engine.state.time < t + 5000) s.step(); expect(JSON.stringify(s.engine.state.mod.yard) === a).toBe(true); expect(balance(yardOf(s.engine))).toBe(0);
});
