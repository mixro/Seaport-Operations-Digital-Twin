import { describe, expect, test } from 'vitest';
import type { BooksState } from '@/engine/modules/books';
import type { ClimateState } from '@/engine/modules/climate';
import type { EnergyState } from '@/engine/modules/energy';
import type { ItState } from '@/engine/modules/it';
import type { LiftState } from '@/engine/modules/lifts';
import type { UpkeepState } from '@/engine/modules/upkeep';
import type { TerminalState } from '@/engine/terminal/types';
import { CHECKS, CYBER } from '@/seed/control';
import { act, alarms, balances, fault, go, mod, root, start, v } from './cargo-kinds';
import { did, until } from './safety-kinds';

const I = (e: ReturnType<typeof start>) => mod<ItState>(e, 'it'), H = (e: ReturnType<typeof start>) => mod<ClimateState>(e, 'climate'), U = (e: ReturnType<typeof start>) => mod<UpkeepState>(e, 'upkeep'), Y = (e: ReturnType<typeof start>) => mod<TerminalState>(e, 'yard');
const clear = (e: ReturnType<typeof start>, target: string) => { for (const f of e.state.faults.filter((x) => x.target === target)) expect(act(e, f.id, 'fault.clear').ok).toBe(true); };

describe('port IT', () => {
  test('the terminal system fails: positions get old, wrong boxes are lifted, work and gate slow down, records are corrected later', { timeout: 200000 }, () => {
    const run = (bad: boolean) => { const e = start(); go(e, 5 * 3600); const a = Y(e).log.lifts, g = Y(e).log.inTruck + Y(e).log.outTruck; if (bad) fault(e, 'tos.link', 'TOS'); go(e, 4 * 3600); return { e, lifts: Y(e).log.lifts - a, gate: Y(e).log.inTruck + Y(e).log.outTruck - g }; };
    const ok = run(false), no = run(true), e = no.e; expect(Y(ok.e).log.wrong).toBe(0); expect(Y(e).log.wrong).toBeGreaterThan(0); expect(no.lifts).toBeLessThan(ok.lifts); expect(no.gate).toBeLessThan(ok.gate);
    expect(v(e, 'IT.RECORDS')).toBeGreaterThan(20); expect(I(e).sys.GATEIT.up).toBe(false); expect(alarms(e)).toEqual(expect.arrayContaining(['IT-TOS', 'IT-RECORDS'])); const box = did(e, 'box.wrong')!; expect(root(e, box.id)?.data).toMatchObject({ fault: 'tos.link' });
    clear(e, 'TOS'); const n = I(e).records; go(e, 1800); expect(I(e).sys.TOS.up).toBe(true); expect(I(e).records).toBeLessThan(n); until(e, () => I(e).records === 0, 1500, 'records corrected'); expect(did(e, 'records.done')).toBeTruthy(); balances(e);
  });
  test('one network path may fail, two may not', () => {
    const e = start(); fault(e, 'switch.out', 'NET-A'); go(e, 60); expect(v(e, 'IT.DOWN')).toBe(0); expect(alarms(e)).toContain('IT-NET-A'); fault(e, 'switch.out', 'NET-B'); go(e, 60); expect(v(e, 'IT.DOWN')).toBeGreaterThan(5); clear(e, 'NET-A'); go(e, 600); expect(v(e, 'IT.DOWN')).toBe(0);
  });
  test('the air plant of the server room stops: servers save themselves, spare copies take over, screens name the fan', () => {
    const e = start(); fault(e, 'fan.fail', 'AHU-SRV'); const m = until(e, () => I(e).hot, 180, 'server room too hot'); expect(m).toBeGreaterThan(5); go(e, 900); expect(alarms(e)).toContain('IT-HOT'); expect(I(e).sys.TOS.up).toBe(true); expect(I(e).sys.TOS.copy).toBe(2); expect(root(e, did(e, 'server.hot')!.id)?.data).toMatchObject({ fault: 'fan.fail' });
    clear(e, 'AHU-SRV'); until(e, () => !I(e).hot, 240, 'cool again'); go(e, 1800); expect(did(e, 'server.boot')).toBeTruthy(); balances(e);
  });
  test('harmful software: the steps go in one order, cranes and traffic service keep working', { timeout: 60000 }, () => {
    const e = start(); act(e, 'OFFICE', 'it.auto', false); fault(e, 'malware', 'OFFICE'); go(e, 600); expect(I(e).cyber).toBeTruthy(); expect(I(e).sys.PCS.up).toBe(false); for (const id of ['VTSS', 'SCADA', 'VHF'] as const) expect(I(e).sys[id].up, id).toBe(true);
    expect(act(e, 'OFFICE', 'it.step', CYBER[2]).ok).toBe(false); for (const s of CYBER) { until(e, () => act(e, 'OFFICE', 'it.step', s).ok, 600, 'step ' + s); } until(e, () => !I(e).cyber, 600, 'closed'); go(e, 1800); expect(I(e).past).toHaveLength(1); expect(v(e, 'IT.DOWN')).toBe(0);
  });
});
describe('buildings', () => {
  test('a chiller trips and the other takes over; both stop and rooms get warm', { timeout: 60000 }, () => {
    const e = start(); go(e, 4 * 3600); fault(e, 'chiller.trip', 'CH-1'); go(e, 1800); expect(H(e).ch['CH-1'].run).toBe(false); expect(H(e).ch['CH-2'].run).toBe(true); expect(H(e).water).toBeLessThan(11); fault(e, 'chiller.trip', 'CH-2'); until(e, () => alarms(e).includes('CHW-WARM'), 240, 'warm water'); const T = H(e).rooms['AHU-POC']!.T; go(e, 3600); expect(H(e).rooms['AHU-POC']!.T).toBeGreaterThan(T); balances(e);
  });
  test('an open cold store door warms the store and costs energy', () => { const e = start(); go(e, 1800); const q = H(e).cold.q; fault(e, 'cold.door', 'COLD'); go(e, 3 * 3600); expect(H(e).cold.q).toBeGreaterThan(q); balances(e); });
  test('a lift stops between floors: people inside get out, nobody is lost', () => {
    const e = start(), c = mod<LiftState>(e, 'lifts').cabins.find((x) => x.id === 'LIFT-2')!; expect(act(e, 'LIFT-2', 'lifts.call', 2).ok).toBe(true); for (let i = 0; i < 600 && c.v === 0; i++) e.step(); expect(c.v).not.toBe(0); fault(e, 'lift.stuck', 'LIFT-2'); go(e, 60); expect(c.state).toBe('stuck'); expect(alarms(e)).toContain('LFT-STUCK');
    expect(act(e, 'LIFT-2', 'lifts.rescue').ok).toBe(true); go(e, 3600); expect(c.ride).toHaveLength(0); clear(e, 'LIFT-2'); go(e, 600); expect(['idle', 'open', 'move']).toContain(c.state); balances(e);
  });
});
describe('energy and maintenance', () => {
  test('lamps burn only at night, and less where nobody works', () => {
    const e = start(), n = mod<EnergyState>(e, 'energy'); until(e, () => new Date((e.state.time) * 1000).getUTCHours() === 9, 1500, 'noon'); expect(Math.max(...n.light)).toBe(0); until(e, () => new Date(e.state.time * 1000).getUTCHours() === 20, 1500, 'night'); const mean = () => n.light.reduce((a, x) => a + x, 0) / n.light.length, low = mean(); expect(low).toBeGreaterThan(0.1); expect(low).toBeLessThan(0.95); expect(act(e, 'SITE', 'energy.light', 'full').ok).toBe(true); go(e, 900); expect(mean()).toBeCloseTo(1, 1);
  });
  test('a worn rope stops its crane before the limit, and a repair with a permit brings it back', { timeout: 120000 }, () => {
    const e = start(); go(e, 3600); fault(e, 'part.worn', 'STS-4'); U(e).cond['STS-4:rope'] = 11; go(e, 120); expect(U(e).stopped).toContain('STS-4'); expect(U(e).cond['STS-4:rope']).toBeGreaterThan(0); expect(alarms(e)).toContain('UPK-STOP');
    act(e, 'UPKEEP', 'upkeep.auto', false); const o = U(e).orders.find((q) => q.key === 'STS-4:rope')!; expect(o).toBeTruthy(); until(e, () => o.step === 'permit', 1500, 'team is there'); expect(act(e, o.id, 'upkeep.permit').ok).toBe(false); for (const p of ['height', 'electric'] as const) for (const c of CHECKS[p]) if (!o.checks[c]) expect(act(e, o.id, 'upkeep.check', c).ok).toBe(true);
    until(e, () => act(e, o.id, 'upkeep.permit').ok, 1500, 'permit given'); until(e, () => o.step === 'work', 900, 'work starts'); expect(Y(e).cranes.find((q) => q.id === 'STS-4')!.state).not.toBe('work'); until(e, () => o.step === 'done', 1500, 'work done'); expect(U(e).cond['STS-4:rope']).toBeGreaterThan(95); go(e, 120); expect(U(e).stopped).not.toContain('STS-4'); expect(U(e).busy.mech).toBeGreaterThanOrEqual(0);
  });
  test('without a spare part the order waits', () => { const e = start(); fault(e, 'spare.missing', 'rope'); fault(e, 'part.worn', 'STS-4'); go(e, 1800); expect(U(e).orders.find((q) => q.key === 'STS-4:rope')?.wait).toBe('spare'); });
  test('the daily record starts with a labelled synthetic history and adds one calculated day', { timeout: 90000 }, () => { const e = start(), b = mod<BooksState>(e, 'books'); expect(b.days.filter((d) => d.syn)).toHaveLength(14); go(e, 25 * 3600); const d = b.days.at(-1)!; expect(d.syn).toBe(false); for (const [k, x] of Object.entries(d.v)) expect(Number.isFinite(x), k).toBe(true); balances(e); });
});
