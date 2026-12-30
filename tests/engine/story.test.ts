import { describe, expect, it } from 'vitest';
import { createEngine, createSession } from '@/engine';
import type { SavedSession } from '@/engine/core/recorder';
import type { EngineOptions, EngineState } from '@/engine/core/types';
import type { CallsState } from '@/engine/marine/types';
import { debrief, FREE, normalOf, ordersOf, setupRun, tideDay, tideRange } from '@/engine/scenario';
import { has } from '@/i18n';
import { PARAMS } from '@/seed/params';
import { CHOICES, FIGURES, GROUPS, SCENARIOS } from '@/seed/scenarios';
import { storyOf } from './scenarios';

type Session = ReturnType<typeof createSession>;
const at = (o: EngineOptions, min: number) => o.scenario!.from + min * 60, to = (s: Session, t: number) => { while (s.engine.state.time < t) s.step(); }, order = (s: Session, k: string) => ordersOf(k, s.engine.state).map((q) => s.command({ by: 'duty', ...q }));
const told = (s: Session, o: EngineOptions) => debrief(s.engine.events, s.engine.commands, storyOf(s.engine), o), port = (s: { state: EngineState }) => { const { story: _s, ...mod } = s.state.mod; return JSON.stringify(mod); };

describe('the list of scenarios', () => {
  it('has more than forty, each with every text, and an example of each chain and each large event', () => {
    expect(SCENARIOS.length).toBeGreaterThanOrEqual(40); expect(new Set(SCENARIOS.map((s) => s.id)).size).toBe(SCENARIOS.length); const miss: string[] = [], need = (k: string) => { if (!has(k)) miss.push(k); };
    for (const s of SCENARIOS) { for (const k of ['t', 'what', 'why', 'best', ...s.stages.map((q) => 's.' + q.k)]) need(`scn.${s.id}.${k}`); for (const p of s.picks) expect(p[1] === 'start' || s.stages.some((q) => q.k === p[1]), `${s.id} ${p[0]}`).toBe(true); for (const k of [...s.picks.map((p) => p[0]), ...(s.traps ?? [])]) { need(`pick.${k}.t`); need(`pick.${k}.why`); expect(CHOICES[k], k).toBeTruthy(); } }
    for (const c of Object.values(CHOICES)) for (const q of c.cmd) need('action.' + q[1]); for (const f of FIGURES) { need('fig.' + f.id); need('figHint.' + f.id); } for (const g of GROUPS) { need('sgroup.' + g); expect(SCENARIOS.some((s) => s.group === g)).toBe(true); } expect(miss).toEqual([]);
    expect(new Set(SCENARIOS.flatMap((s) => s.chain ?? [])).size).toBe(12);
    for (const id of ['stormShips', 'storm', 'engine', 'ground', 'hardBerth', 'lineBreak', 'shipFire', 'stackFall', 'overfill', 'oil', 'beltFire', 'gridGen', 'season', 'cruiseDay', 'railClosed', 'network']) expect(SCENARIOS.some((s) => s.id === id), id).toBe(true);
  });
});
describe('settings of a run', () => {
  it('start at the chosen hour, with more ships, a fuller yard and a spring tide', () => {
    const quiet = setupRun({ id: FREE, seed: 2027, day: 4, hour: 9, hours: 3, traffic: 0.6 }), busy = setupRun({ id: FREE, seed: 2027, day: 4, hour: 9, hours: 3, traffic: 1.8, dens: 72 }), a = createEngine(quiet), b = createEngine(busy), calls = (e: typeof a) => (e.state.mod.calls as unknown as CallsState).calls.length, dens = (e: typeof a) => e.state.points['YRD.DENS']!.v as number;
    expect(new Date((quiet.scenario!.from + PARAMS.localOffset) * 1000).toISOString()).toContain('2027-03-19T09:00'); a.runTo(at(quiet, 5)); b.runTo(at(busy, 5)); expect(calls(b)).toBeGreaterThan(calls(a) * 1.5); expect(dens(b)).toBeGreaterThan(dens(a) + 8);
    const day0 = PARAMS.start + 6 * 3600, r = (d: number) => tideRange(day0 + d * 86400); expect(r(tideDay(5, 'spring'))).toBeGreaterThan(r(tideDay(5, 'neap')) + 0.5); expect(tideDay(5, 'neap')).toBeGreaterThanOrEqual(5);
  });
  it('an extra fault comes at its minute, and hidden faults stay hidden', () => {
    const o = setupRun({ id: FREE, seed: 5, hours: 2, hidden: true, extra: [{ type: 'sts.trip', target: 'STS-4', at: 30, severity: 1 }] }), e = createEngine(o); e.runTo(at(o, 29)); expect(e.state.faults.length).toBe(0); e.runTo(at(o, 32)); expect(e.state.faults.map((f) => [f.type, f.hidden])).toEqual([['sts.trip', true]]);
    e.runTo(at(o, 121)); const s = storyOf(e); expect(s.over).toBe(s.until); expect(debrief(e.events, [], s, o).chain[0]!.type).toBe('fault.start');
  });
});
describe('compare with normal', () => {
  it('is the same port until the first planned event, and different after it', () => {
    const o = setupRun({ id: 'grid', seed: 2027 }), a = createEngine(o), b = createEngine(normalOf(o)); a.runTo(at(o, 29)); b.runTo(at(o, 29)); expect(port(a) === port(b)).toBe(true); a.runTo(at(o, 301)); b.runTo(at(o, 301));
    const x = storyOf(a), y = storyOf(b); expect(x.rows.map((r) => r[0])).toEqual(y.rows.map((r) => r[0])); expect(x.rows[2]).toEqual(y.rows[2]); expect(x.now.moves).toBeLessThan(y.now.moves - 100); expect(x.now.wait).toBeGreaterThan(y.now.wait); expect(x.now.mwh).toBeLessThan(y.now.mwh); expect(x.now.co2).toBeGreaterThan(y.now.co2); expect(y.marks.filter((m) => m.k === 'dark')).toEqual([]);
  });
});
describe('rewind, replay and debrief', () => {
  it('repeats the same story, lets a person decide differently, and judges the answers', () => {
    const o = setupRun({ id: 'drift', seed: 2027, hand: true }), s = createSession(o); to(s, at(o, 62)); const moves = () => storyOf(s.engine).marks.find((m) => m.k === 'moves')?.at; while (!moves() && s.engine.state.time < at(o, 120)) s.step(); expect(moves()).toBeTruthy(); const t0 = moves()!;
    to(s, t0 + 60); expect(order(s, 'esd1').at(-1)!.ok).toBe(true); to(s, t0 + 3600); const first = port(s.engine), d1 = told(s, o); expect(d1.answers.find((a) => a.k === 'esd1')).toMatchObject({ state: 'good', at: t0 + 60 }); expect(d1.orders.length).toBe(1); expect(d1.first).toBeLessThanOrEqual(180);
    s.rewind(t0 - 600, true); expect(s.replaying).toBe(true); expect(storyOf(s.engine).marks.some((m) => m.k === 'moves')).toBe(false); to(s, t0 + 3600); expect(port(s.engine) === first).toBe(true); expect(s.replaying).toBe(false);
    s.rewind(t0 - 600, false); to(s, t0 + 3600); expect(port(s.engine) === first).toBe(false); const d2 = told(s, o); expect(d2.orders).toEqual([]); expect(d2.answers.find((a) => a.k === 'esd1')!.state).toBe('missed');
    order(s, 'esd1'); expect(told(s, o).answers.find((a) => a.k === 'esd1')!.state).toBe('late');
  });
  it('an order that does harm is named, and End run stops the figures', () => {
    const o = setupRun({ id: 'fog', seed: 2027 }), s = createSession(o); to(s, at(o, 90)); expect(order(s, 'tug').at(-1)!.ok).toBe(true); to(s, at(o, 100)); expect(told(s, o).traps.map((x) => x.k)).toEqual(['tug']); expect(s.command({ by: 'student', target: 'PORT', action: 'story.end' }).ok).toBe(true); const v = storyOf(s.engine), rows = v.rows.length, over = v.over; expect(v.ended).toBe(true); expect(over).toBeGreaterThan(0);
    to(s, over + 3600); expect(storyOf(s.engine).over).toBe(over); expect(storyOf(s.engine).rows.length).toBe(rows); expect(s.command({ by: 'student', target: 'PORT', action: 'story.end' })).toMatchObject({ ok: false, reason: 'refuse.noScenario' });
  });
  it('a saved scenario goes on in the same way, and a file from before the scenarios still opens', () => {
    const o = setupRun({ id: 'crane', seed: 9 }), a = createSession(o); to(a, at(o, 60)); const file = JSON.parse(JSON.stringify(a.save())) as SavedSession, b = createSession(file.options, file); to(a, at(o, 120)); to(b, at(o, 120)); expect(port(b.engine) === port(a.engine)).toBe(true); expect(storyOf(b.engine).marks).toEqual(storyOf(a.engine).marks);
    const old = createSession({ seed: 9 }).save(); delete (old.state.mod as Record<string, unknown>).story; const c = createSession(old.options, old); for (let i = 0; i < 100; i++) c.step(); expect(storyOf(c.engine).id).toBe('');
  });
});
