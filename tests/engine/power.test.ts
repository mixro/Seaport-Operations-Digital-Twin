import { expect, test } from 'vitest';
import { createSession } from '@/engine';
import type { Engine } from '@/engine/core/engine';
import type { Json } from '@/engine/core/types';
import { cranePower, type PowerState } from '@/engine/modules/power';
import type { TerminalState } from '@/engine/terminal/types';
import type { CallsState } from '@/engine/marine/types';
import { HOTEL } from '@/seed/power';

const P = (e: Engine) => e.state.mod.power as unknown as PowerState, Y = (e: Engine) => e.state.mod.yard as unknown as TerminalState;
const act = (e: Engine, target: string, action: string, value?: Json) => e.command({ by: 'student', target, action, value });
const fault = (e: Engine, type: string, target: string) => expect(act(e, target, 'fault.inject', { type }).ok).toBe(true), repair = (e: Engine) => act(e, '*', 'fault.clear');
const on = (e: Engine, k: string) => P(e).on[k]; const v = (e: Engine, id: string) => e.state.points[id]!.v; const go = (e: Engine, s: number) => e.runTo(e.state.time + s);
const error = (e: Engine) => { const m = P(e).meter; return m.grid + m.solar + m.gen + m.batOut + m.back - m.batIn - m.load - m.loss; };
/** Why? must lead from any effect back to its first cause. */
const root = (e: Engine, id: number | undefined) => { let q = e.events.find((x) => x.id === id); while (q?.cause) { const c = q.cause; const n = e.events.find((x) => x.id === c); if (!n || n.type === 'command') break; q = n; } return q; };

test('crane power fits a hand calculation', () => {
  // 24 t container and 11 t spreader rise at 1.5 m/s: 35 x 9.81 x 1.5 = 515 kW, and 599 kW with the losses of the drive.
  const c = { kind: 'sts' as const, vx: 0, vy: 0, vh: 1.5, state: 'work' as const, phase: 5 }; expect(cranePower(c, 24, [0, 0, 1.5])).toBeCloseTo((35 * 9.81 * 1.5) / 0.86 + 75, 3);
  expect(cranePower({ ...c, vh: -1.5 }, 24, [0, 0, -1.5])).toBeCloseTo(-35 * 9.81 * 1.5 * 0.78 + 75, 3); expect(cranePower({ ...c, state: 'power' }, 24, [0, 0, 0])).toBe(0);
});
test('a grid failure reaches every system in the right order, and the power comes back in stages', () => {
  const e = createSession({ seed: 7 }).engine; go(e, 3 * 3600); const moves = () => Y(e).cranes.filter((c) => c.kind === 'sts').reduce((a, c) => a + c.total, 0);
  const call = P(e).shore['SP-C'].call!; expect(P(e).ships[call]).toBe('shore'); expect(v(e, 'PWR.SOURCE')).toBe('src.grid'); const before = moves();
  while (!Y(e).cranes.some((c) => c.kind === 'sts' && c.boxes.length && c.h > 12)) e.step(); const hung = Y(e).cranes.find((c) => c.kind === 'sts' && c.boxes.length && c.h > 12)!.id, crane = () => Y(e).cranes.find((c) => c.id === hung)!;
  fault(e, 'grid.fail', 'GRID'); go(e, 3); const h = crane().h;
  expect(crane().state).toBe('power'); expect(P(e).ships[call]).toBe('dark'); expect(v(e, 'PWR.SOURCE')).toBe('src.dark'); expect(P(e).upsOn).toBe(true); expect(e.state.bus['pwr.SS-6.short']).toBe(false);
  go(e, 8); expect(v(e, 'PWR.SOURCE')).toBe('src.gen'); expect(v(e, 'PWR.SOLAR')).toBe(0); go(e, 60);
  for (const k of ['SS-3.essential', 'SS-4.essential', 'SS-6.essential', 'SS-6.short']) expect(on(e, k), k).toBe(true); expect(on(e, 'SS-3.normal')).toBe(false); expect(P(e).ships[call]).toBe('own'); expect(e.state.bus['power.WTR']).toBe(true);
  const why = root(e, e.state.causes[`${hung}.STATE`]); expect(why?.type).toBe('fault.start'); expect(why?.asset).toBe('GRID');
  go(e, 600); expect(crane().h).toBe(h); expect(crane().boxes.length).toBeGreaterThan(0); const held = moves(); expect(held - before).toBeLessThan(6);
  // One crane may free its load at low speed.
  expect(act(e, hung, 'power.rescue').ok).toBe(true); expect(act(e, 'STS-6', 'power.rescue').ok).toBe(false); go(e, 2400); expect(crane().boxes.length).toBe(0); expect(crane().boom).toBe(1); expect(P(e).rescue).toBe('');
  repair(e); let dark = 0; for (let i = 0; i < 80; i++) { e.step(); if (v(e, 'PWR.SOURCE') === 'src.dark') dark++; } expect(dark, 'no second blackout').toBe(0); expect(v(e, 'PWR.SOURCE')).toBe('src.grid');
  const back = e.events.filter((x) => x.type === 'power.on').map((x) => x.at); go(e, 60); expect(P(e).gens.every((g) => g.state === 'cool')).toBe(true); expect(new Set(back).size).toBe(back.length); go(e, 900); expect(moves()).toBeGreaterThan(held); expect(P(e).ships[call]).toBe('shore'); expect(Math.abs(error(e))).toBeLessThan(0.01);
});
test('ring exercise: find the bad cable, isolate it and feed the rest from the other side', () => {
  const e = createSession({ seed: 7 }).engine; go(e, 60); fault(e, 'cable.fault', 'CAB-3'); go(e, 5); const p = () => P(e);
  expect(p().sw['Q-1A']).toBe(false); expect(p().fed['SS-1']).toBeNull(); expect(p().fed['SS-4']).toBeNull(); expect(p().fed['SS-5']).toBe('T2'); expect(p().passed).toEqual(['CAB-1', 'CAB-2', 'CAB-3']);
  expect(act(e, 'Q-1A', 'power.switch', true).ok).toBe(true); go(e, 2); expect(p().sw['Q-1A'], 'closing on the fault trips again').toBe(false);
  for (const q of ['Q-3A', 'Q-3B']) act(e, q, 'power.switch', false); act(e, 'Q-1A', 'power.switch', true); act(e, 'Q-5B', 'power.switch', true); go(e, 60);
  expect(Object.values(p().fed)).toEqual(['T1', 'T1', 'T2', 'T2', 'T2', 'T2']); expect(act(e, 'STS-1', 'power.rescue').ok).toBe(false); go(e, 200); expect(p().on['SS-3.normal']).toBe(true); expect(act(e, 'SS-M', 'power.normal').ok).toBe(false); repair(e); expect(act(e, 'SS-M', 'power.normal').ok).toBe(true); go(e, 60); expect(p().fed['SS-3']).toBe('T1');
});
test('interlocks refuse dangerous switching', () => {
  const e = createSession({ seed: 7 }).engine; go(e, 30); expect(act(e, 'Q-BC', 'power.switch', true)).toMatchObject({ ok: false, reason: 'refuse.pwrAuto' }); act(e, 'SS-M', 'power.auto', false); expect(act(e, 'Q-BC', 'power.switch', true)).toMatchObject({ ok: false, reason: 'refuse.pwrBoth' });
  expect(act(e, 'Q-GEN', 'power.switch', true)).toMatchObject({ ok: false, reason: 'refuse.pwrNoGen' }); act(e, 'GEN-1', 'power.gen', 'on'); go(e, 20); expect(act(e, 'Q-GEN', 'power.switch', true)).toMatchObject({ ok: false, reason: 'refuse.pwrGen' }); expect(act(e, 'Q-5B', 'power.switch', true)).toMatchObject({ ok: false, reason: 'refuse.pwrRing' });
  // Switch to one transformer by hand without the automatic system.
  act(e, 'Q-IN2', 'power.switch', false); go(e, 1); expect(P(e).fed['SS-6']).toBeNull(); expect(act(e, 'Q-BC', 'power.switch', true).ok).toBe(true); go(e, 120); expect(P(e).fed['SS-6']).toBe('T1');
});
test('the shore breaker refuses to close and names what is missing', () => {
  const e = createSession({ seed: 7 }).engine; while (!P(e).shore['SP-P'].call) go(e, 60); act(e, 'SP-P', 'power.shore', 'manual'); const s = () => P(e).shore['SP-P'], step = (k: string) => act(e, 'SP-P', 'power.shore', k);
  const r = step('close'); expect(r.ok).toBe(false); expect(!r.ok && r.blockedBy).toEqual(expect.arrayContaining(['need.cable', 'need.bond', 'need.loop', 'need.match']));
  for (const k of ['cable', 'bond', 'plug', 'permit', 'converter', 'earth']) { expect(step(k).ok, k).toBe(true); go(e, 620); expect(s().done[k as 'cable'], k).toBe(true); } fault(e, 'sp.bond', 'SP-P'); const b = step('close'); expect(!b.ok && b.blockedBy).toEqual(['need.bond']); repair(e); expect(step('close').ok).toBe(true); go(e, 70); expect(step('transfer').ok).toBe(true); go(e, 200);
  expect(P(e).ships[s().call!]).toBe('shore'); expect(s().kw).toBeGreaterThan(HOTEL.cruise * 0.9); step('stop'); go(e, 2); expect(s().done.close).toBeUndefined(); expect(P(e).ships[s().call!]).toBe('dark'); go(e, 60); expect(P(e).ships[s().call!]).toBe('own');
});
test('with one transformer out, only one large ship gets shore power', () => {
  const e = createSession({ seed: 7 }).engine; while (!P(e).shore['SP-P'].call) go(e, 60); fault(e, 'tx.trip', 'TX-1'); go(e, 20); expect(v(e, 'PWR.SOURCE')).toBe('src.one'); expect(Object.values(P(e).fed).every((o) => o === 'T2')).toBe(true); go(e, 2 * 3600);
  const c = Object.values(P(e).shore); expect(c.filter((h) => h.done.transfer).length).toBe(1); expect(e.events.some((x) => x.type === 'shore.wait')).toBe(true); expect(P(e).now.tx[1]).toBeLessThan(36); const wait = c.find((h) => !h.done.transfer)!; expect(P(e).ships[wait.call!]).toBe('own');
});
test('energy balances over a day with a storm, a blackout and a battery', () => {
  const e = createSession({ seed: 5 }).engine; go(e, 8 * 3600); fault(e, 'grid.fail', 'GRID'); go(e, 3600); repair(e); go(e, 15 * 3600); const m = P(e).meter; expect(Math.abs(error(e)) / m.load).toBeLessThan(1e-6); expect(m.gen).toBeGreaterThan(1000); expect(m.back).toBeGreaterThan(2000); expect(m.loss / m.load).toBeGreaterThan(0.005); expect(m.loss / m.load).toBeLessThan(0.04);
  const s = P(e), stored = m.stored + m.batIn * 0.94 - m.batOut / 0.94; expect(stored / 40).toBeCloseTo(s.soc, 0); expect(s.air.saved).toBeGreaterThan(1000); expect((e.state.mod.calls as unknown as CallsState).calls.length).toBeGreaterThan(5);
});
