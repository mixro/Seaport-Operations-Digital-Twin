import { expect, test } from 'vitest';
import { createSession } from '@/engine';
import { heave, KNOT, nextWindow, squat, under } from '@/engine/marine/depth';
import { lineLoad, tugsFor } from '@/engine/marine/mooring';
import { advance, at, route, type Body, type Leg } from '@/engine/marine/motion';
import type { CallsState } from '@/engine/marine/types';
import { tideAt } from '@/engine/modules/environment';
import { SHIP_TYPES } from '@/seed/ships';
import { PARAMS } from '@/seed/params';

const run = (seed = 7) => { const s = createSession({ seed }), e = s.engine; return { s, e, st: () => e.state.mod.calls as unknown as CallsState }; };
const body = (): Body => ({ x: 0, y: 0, psi: 0, u: 0, r: 0, s: 0, vx: 0, vy: 0 });
test('squat agrees with a hand calculation', () => { expect(squat(0.66, 8 * KNOT, true)).toBeCloseTo((0.66 * 64) / 50, 6); expect(squat(0.66, 8 * KNOT, false)).toBeCloseTo((0.66 * 64) / 100, 6); });
test('clearance is depth + tide - draught - squat - wave movement', () => {
  const t = SHIP_TYPES.large, q = under(t, 14, 400, -7000, 0, 4, 2, 1, 0.2, Array(24).fill(0.3)); expect(q.depth).toBeCloseTo(17.2, 5); expect(q.ukc).toBeCloseTo(17.2 + 2 - 14 - squat(t.cb, 4, false) - heave(1, 366), 5);
});
test('a ship stops in the distance of its braking power', () => {
  const way: Leg = { way: [[0, 0], [0, 20000]], v: 4, end: 0, tag: 't' }, b = body(); b.u = 4; let n = 0; const s0 = b.s; while (b.u > 0.045 && n++ < 5000) advance(b, way, 0.006, 0.008, 366, { x: 0, y: 0 }, 0.0001); expect(b.s - s0).toBeGreaterThan((4 * 4) / 2 / 0.008 * 0.95); expect(b.s - s0).toBeLessThan((4 * 4) / 2 / 0.008 * 1.05);
});
test('a route is one smooth line', () => { const r = route([[0, 0], [0, 1000, 300], [1000, 1000]]); let p = at(r, 0); for (let s = 1; s <= r.length; s++) { const q = at(r, s); expect(Math.hypot(q.x - p.x, q.y - p.y)).toBeLessThan(1.0001); expect(Math.abs(q.h - p.h)).toBeLessThan(0.0034); p = q; } expect(at(r, r.length).x).toBeCloseTo(1000, 3); });
test('more wind needs more tugs, and only wind from the land pulls on the lines', () => {
  expect([3, 9, 11, 14].map((w) => tugsFor(366, w))).toEqual([3, 3, 4, 4]); expect(tugsFor(150, 3)).toBe(1); const t = SHIP_TYPES.large;
  expect(lineLoad(t, 16, 22, 0, Math.PI / 2, 0, 0)).toBeGreaterThan(lineLoad(t, 16, 11, 0, Math.PI / 2, 0, 0) + 0.1); expect(lineLoad(t, 16, 22, Math.PI, Math.PI / 2, 0, 0)).toBeLessThan(0.2);
});
test('a deep ship must wait for the tide and a light one need not', () => {
  const silt = Array(24).fill(0.2), low = PARAMS.start + Array.from({ length: 780 }, (_, i) => i * 60).reduce((a, b) => (tideAt(PARAMS.start + b) < tideAt(PARAMS.start + a) ? b : a)); expect(nextWindow(10, low - 3600, true, 0.8, silt)).toBe(low - 3600); const w = nextWindow(15, low - 3600, true, 1.8, silt); expect(w).toBeGreaterThan(low);
});
test('one ship can be followed from arrival to departure', () => {
  const { e, st } = run(); const id = st().calls.filter((c) => c.status === 'announced' && c.kind === 'feeder').sort((a, b) => a.eta - b.eta)[0]!.id; for (let i = 0; i < 60 * 3600 && st().calls.some((c) => c.id === id && c.status !== 'departed'); i++) e.step();
  const seen = e.events.filter((v) => v.data?.call === id).map((v) => v.type); for (const k of ['ship.inbound', 'vts.clear', 'ship.channel', 'ship.turning', 'ship.berthing', 'ship.alongside', 'ship.working', 'ship.complete', 'ship.waitSail', 'ship.unberthing', 'ship.outbound', 'ship.departed']) expect(seen).toContain(k);
  const c = st().calls.find((x) => x.id === id)!; expect(c.times.pbp.a!).toBeLessThan(c.times.berth.a!); expect(c.times.berth.a!).toBeLessThan(c.times.start.a!); expect(c.times.start.a!).toBeLessThan(c.times.end.a!); expect(c.times.end.a!).toBeLessThan(c.times.depart.a!); expect(c.T).toBeCloseTo(c.tout, 5); expect(c.fuel).toBeGreaterThan(0.5);
}, 150000);
test('a disabled ship blocks the channel until tugs or a repair free it', () => {
  const { e, st } = run(); e.runTo(PARAMS.start + 3600); const r = e.command({ by: 'student', target: 'CHANNEL', action: 'fault.inject', value: { type: 'ship.engine' } }); expect(r.ok).toBe(true); for (let i = 0; i < 20000 && !st().stuck; i++) e.step(); expect(st().stuck).toBeTruthy(); const id = st().stuck!; e.runTo(e.state.time + 60);
  expect(e.state.bus['channel.state']).toBe('closed'); expect(e.state.alarms['VTS-STUCK']!.active).toBe(true); const why = e.events.find((v) => v.id === e.events.find((q) => q.type === 'ship.emergency')!.cause); expect(why?.type).toBe('fault.start');
  e.runTo(e.state.time + 900); const c = () => st().calls.find((x) => x.id === id)!; e.command({ by: 'student', target: '*', action: 'fault.clear' }); e.runTo(e.state.time + 30); expect(st().stuck).toBeNull(); e.runTo(e.state.time + 4 * 3600); expect(['alongside', 'working', 'complete', 'departed', 'outbound']).toContain(c().status);
});
test('fog keeps ships at anchor, and the wait names its cause', () => {
  const { e, st } = run(); e.command({ by: 'student', target: 'SEA', action: 'weather.preset', value: 'fog' }); e.runTo(PARAMS.start + 9 * 3600); expect(st().calls.some((c) => c.wait === 'fog')).toBe(true); expect(st().calls.filter((c) => c.status === 'channel').length).toBe(0); const w = e.events.find((v) => v.type === 'ship.wait' && v.data?.reason === 'fog')!; expect(e.events.find((v) => v.id === w.cause)?.type).toBe('command');
});
test('the plan refuses what cannot work and accepts what can', () => {
  const { e, st } = run(); const cs = st().calls.filter((c) => c.status === 'announced'), f = cs.find((c) => c.kind === 'feeder')!; const say = (x: number, start: number, t = f) => { const r = e.command({ by: 'planner', target: t.ship, action: 'calls.move', value: { x, start } }); return r.ok ? 'ok' : r.reason; };
  expect(say(900, f.start + 7200)).toBe('refuse.plan.length'); expect(say(f.x, f.eta - 3600)).toBe('refuse.plan.past'); const busy = st().calls.find((c) => c.status === 'working' && c.berth === 'CT'); if (busy) expect(say(busy.x, f.eta + 5500)).toMatch(/taken|ok/); expect(say(f.x, f.start + 1800)).toBe('ok'); expect(st().calls.find((c) => c.id === f.id)!.pin).toBe(true);
});
test('a late berth lets a ship slow down, which saves fuel', () => {
  const { e, st } = run(); const c = st().calls.filter((q) => q.status === 'announced' && q.start - 5400 - q.eta > 5400 && q.eta > e.state.time + 20 * 3600)[0]!; expect(c).toBeDefined(); const eta = c.eta; e.command({ by: 'planner', target: c.ship, action: 'calls.jit' }); e.runTo(e.state.time + 2 * 3600); const n = st().calls.find((q) => q.id === c.id)!; expect(n.eta).toBeGreaterThan(eta); expect(n.saved).toBeGreaterThan(0);
});
test('no ship is in two places at the start, and a tanker lies at the jetty in the run of the app', () => {
  for (const seed of [2027, 1, 5]) { const at = run(seed).st().calls.filter((c) => c.body).map((c) => c.ship); expect(new Set(at).size).toBe(at.length); }
  expect(run(2027).st().calls.some((c) => c.berth === 'JETTY' && c.moor)).toBe(true);
});
