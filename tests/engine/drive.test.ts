import { expect, test } from 'vitest';
import { drive, newRig, type Field } from '@/engine/drive/hand';
import { DEFAULT, sail, safeSpeed, shallow, type Vessel, type Water } from '@/engine/drive/vessel';
import { side } from '@/engine/modules/calls';
import type { CallsState } from '@/engine/marine/types';
import { createSession } from '@/engine';
import { HAND, RATE } from '@/seed/drive';
import { displacement, SHIP_TYPES } from '@/seed/ships';
import type { TerminalState } from '@/engine/terminal/types';
import { act, balances, fault, go, mod, start } from './cargo-kinds';
import { D, doCrane, helm } from './student';

const field = (p: Partial<Field> = {}): Field => ({ kind: 'sts', y0: 0, aim: null, spots: [], floor: [], lo: -9, hi: 9, wind: 0, mass: 20, size: 40, top: 39, stop: false, ...p });
const vessel = (p: Partial<Vessel> = {}): Vessel => ({ x: 0, y: 0, psi: 0, u: 0, v: 0, r: 0, engine: 0, rudder: 0, thruster: 0, tugs: [], ...p });
const calm: Water = { wind: 0, from: 0, cx: 0, cy: 0, depth: 60, T: 12, gap: 999, quay: 1, tugLoss: 0 };

test('the load swings like a pendulum of the same length', () => {
  const r = newRig(0, 0, 20, true, 40), f = field(), L = HAND.sts.pivot - 20; r.a = 0.05; let n = 0, old = r.a; const cross: number[] = [];
  while (cross.length < 5 && n < 4000) { drive(r, f, [0, 0, 0, 0], 0); n++; if (old > 0 !== r.a > 0) cross.push(n / RATE); old = r.a; }
  expect((cross[4]! - cross[0]!) / 2).toBeCloseTo(2 * Math.PI * Math.sqrt(L / 9.81), 0); expect(Math.abs(r.a)).toBeLessThan(0.05);
});
test('a steady wind holds the load off the middle, and help calms the swing', () => {
  const push = (HAND.wind * 100) / 31, f = field({ wind: 10 }), r = newRig(0, 0, 20, true, 40); let sum = 0; for (let i = 0; i < 12000; i++) { drive(r, f, [0, 0, 0, 0], 0); if (i >= 6000) sum += r.a; } expect(sum / 6000).toBeCloseTo(push / 9.81, 3);
  const swing = (help: 0 | 1) => { const q = newRig(0, 0, 20, true, 40), g = field(); for (let i = 0; i < 160; i++) drive(q, g, [80, 0, 0, 0], help); for (let i = 0; i < 300; i++) drive(q, g, [0, 0, 0, 0], help); let m = 0; for (let i = 0; i < 200; i++) { drive(q, g, [0, 0, 0, 0], help); m = Math.max(m, Math.abs(q.a)); } return m; }; expect(swing(1)).toBeLessThan(0.004); expect(swing(0)).toBeGreaterThan(swing(1) * 5);
});
test('twist locks cannot open in the air, close beside a container, or lift the wrong length', () => {
  const f = field({ aim: { k: 'pick', x: 0, y: 0, h: 5 } }), r = newRig(0, 1.5, 12, false, 20), run = (s: [number, number, number, number], n: number) => { for (let i = 0; i < n; i++) drive(r, f, s, 0); };
  run([0, 0, 0, 1], 1); expect(r.held).toBe(false); expect(r.note).toBe('inAir'); f.floor = [[-1.2, 1.2, 5]]; run([0, -30, 0, 0], 400); expect(r.down).toBe(true); run([0, 0, 0, 1], 1); expect(r.note).toBe('offPick');
  const q = newRig(0, 0, 6, false, 20); for (let i = 0; i < 200; i++) drive(q, f, [0, -20, 0, 0], 0); drive(q, f, [0, 0, 0, 1], 0); expect(q.note).toBe('size'); drive(q, f, [0, 0, 0, 8], 0); for (let i = 0; i < 300; i++) drive(q, f, [0, 0, 0, 0], 0); drive(q, f, [0, 0, 0, 1], 0); expect(q.held).toBe(true); for (let i = 0; i < 60; i++) drive(q, f, [0, 60, 0, 0], 0); drive(q, f, [0, 0, 0, 2], 0); expect(q.held).toBe(true); expect(q.note).toBe('inAir');
});
test('without help a load can strike a stack, with full help it cannot', () => {
  const hits = (help: 0 | 2) => { const f = field({ floor: [[5, 7.4, 15]] }), r = newRig(0, 0, 10, true, 40); for (let i = 0; i < 400; i++) drive(r, f, [60, 0, 0, 0], help); return r.hits; }; expect(hits(0)).toBeGreaterThan(0); expect(hits(2)).toBe(0);
});
test('the ship slows down as a hand calculation says, and slower in deep water', () => {
  const t = SHIP_TYPES.large, m = displacement(t, 12), full = m * t.accel * 1.6, top = 0.62 * t.seaSpeed, sh = shallow(12, 60), run = (depth: number) => { const b = vessel({ u: 4 }); for (let i = 0; i < 600; i++) sail(b, t, { ...DEFAULT, hold: false }, { ...calm, depth }, 0); return b; };
  const k = ((full / (top * top)) * sh) / (m * 1.05); expect(run(60).u).toBeCloseTo(4 / (1 + 4 * k * 600), 1); expect(run(60).y).toBeCloseTo(Math.log(1 + 4 * k * 600) / k, -2); expect(run(13).u).toBeLessThan(run(60).u);
  const turnTo = (rudder: number) => { const b = vessel({ u: 3 }); for (let i = 0; i < 240; i++) sail(b, t, { ...DEFAULT, hold: false, engine: 2, rudder }, calm, 0); return b.psi; }; expect(turnTo(20)).toBeGreaterThan(0.1); expect(turnTo(-20)).toBeCloseTo(-turnTo(20), 5);
});
test('with full help a ship comes in slowly, even if somebody only pushes', () => {
  const t = SHIP_TYPES.large, b = vessel(), w = { ...calm, depth: 16, gap: 100 }; let y = 100; while (y > 0) { w.gap = y; sail(b, t, { ...DEFAULT, tugs: [1, 1, 1] }, w, 2); y -= b.v; } expect(b.v).toBeLessThan(0.1); expect(safeSpeed(0)).toBeLessThan(0.1);
});
test('a new student moves a container with the quay crane, and the port goes on with it', () => {
  const e = start(5); go(e, 60); expect(act(e, 'STS', 'drive.start', { mode: 'practice', help: 2 }).ok).toBe(true); expect(act(e, 'RTG', 'drive.start', {}).ok).toBe(false); const y = mod<TerminalState>(e, 'yard'), before = y.log.lifts; const events = e.events.length, r = doCrane(e)!;
  expect(D(e).phase).toBe('done'); expect(r.n).toBe(1); expect(r.safety).toBeGreaterThanOrEqual(88); expect(r.total).toBeGreaterThan(80); expect(y.log.lifts).toBeGreaterThan(before); expect(e.events.slice(events).some((v) => String(v.data?.action).startsWith('drive.sticks'))).toBe(false); balances(e);
  const c = y.cranes.find((q) => q.id === r.asset)!, n = c.total; go(e, 1800); expect(c.total).toBeGreaterThan(n); balances(e);
});
test('a new student serves a truck with the yard crane without extra moves', () => {
  const e = start(5); go(e, 3 * 3600); act(e, 'RTG', 'drive.start', { mode: 'practice', help: 2 }); const r = doCrane(e)!; expect(D(e).phase).toBe('done'); expect(r.extra).toBe(0); expect(r.total).toBeGreaterThan(80); balances(e); go(e, 1200); balances(e);
});
test.each(['lane', 'basin'])('a new student berths a ship from the %s, and it stays there and works', (from) => {
  const e = start(5); act(e, 'SHIP', 'drive.start', { mode: 'practice', help: 2, from }); for (let i = 0; i < 90000 && D(e).phase === 'wait'; i++) go(e, 1); const c = mod<CallsState>(e, 'calls').calls.find((q) => q.id === D(e).call)!; for (let i = 0; i < 4000 && D(e).phase === 'live'; i++) { helm(e, D(e), c, side(c)); go(e, 1); }
  const r = D(e).results.at(-1)!; expect(r.ended).toBe(false); expect(r.total).toBeGreaterThan(80); expect(c.moor).not.toBeNull(); expect(c.body!.x).toBe(c.x); go(e, 3600); expect(['alongside', 'working', 'waitSail']).toContain(c.status);
});
test('a new student at the traffic desk gives clearance, and no ship moves without it', () => {
  const e = start(5); act(e, 'VTS', 'drive.start', { mode: 'practice', help: 2 }); const m = mod<CallsState>(e, 'calls');
  for (let i = 0; i < 86400 && D(e).phase === 'live'; i++) { for (const a of D(e).asks) if (!a.done && e.state.time - a.at >= 40) expect(act(e, 'VTS', 'drive.say', { id: a.id, pick: a.tip, marker: a.marks[0] ?? '' }).ok).toBe(true); for (const c of m.calls) if (c.granted && D(e).asked['enter' + c.id]) expect(D(e).ok).toContain(c.id); go(e, 1); }
  const r = D(e).results.at(-1)!; expect(r.n).toBe(4); expect(r.total).toBeGreaterThan(90);
});
test('the automatic operator takes over a hanging load and a ship in the basin', () => {
  const e = start(5); go(e, 60); act(e, 'STS', 'drive.start', { help: 2 }); for (let i = 0; i < 600 && !D(e).rig?.held; i++) { doCrane(e, 1); } expect(D(e).rig!.held).toBe(true); for (let i = 0; i < 5; i++) doCrane(e, 1); const id = D(e).asset, y = mod<TerminalState>(e, 'yard'), c = y.cranes.find((q) => q.id === id)!, box = c.boxes[0]!; act(e, 'STS', 'drive.end'); go(e, 900); expect(y.boxes[box]!.at[1]).not.toBe(id); balances(e);
  const s = start(5); act(s, 'SHIP', 'drive.start', { from: 'basin' }); for (let i = 0; i < 90000 && D(s).phase === 'wait'; i++) go(s, 1); go(s, 200); const call = mod<CallsState>(s, 'calls').calls.find((q) => q.id === D(s).call)!; act(s, 'SHIP', 'drive.end'); go(s, 5400); expect(call.moor).not.toBeNull();
});
test('a yard crane fault stops the levers, and the same levers give the same run', () => {
  const play = () => { const s = createSession({ seed: 5 }), e = s.engine; e.step(); go(e, 60); s.command({ by: 'student', target: 'STS', action: 'drive.start', value: { help: 1 } }); while (!D(e).active) s.step(); return { s, e }; };
  const a = play(), b = play(); for (const { s, e } of [a, b]) for (let i = 0; i < 120; i++) { s.command({ by: 'student', target: 'STS', action: 'drive.sticks', value: Array.from({ length: 20 }, () => [i < 30 ? 0 : -60, i < 30 ? 80 : 0, 0, 0]).flat() }); s.step(); void e; }
  expect(JSON.stringify(D(a.e).rig)).toBe(JSON.stringify(D(b.e).rig)); expect(JSON.stringify(D(a.e).rig)).not.toBe('null'); const id = D(a.e).asset, r = D(a.e).rig!; fault(a.e, 'sts.trip', id); a.e.step(); const x = r.t; act(a.e, id, 'drive.sticks', Array.from({ length: 20 }, () => [100, 0, 0, 0]).flat()); go(a.e, 2); expect(Math.abs(r.t - x)).toBeLessThan(0.5);
  const replay = createSession(a.s.save().options, a.s.save()); expect(replay.engine.state.time).toBe(a.e.state.time);
});
