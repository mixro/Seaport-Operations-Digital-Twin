import { describe, expect, it } from 'vitest';
import { createSession } from '@/engine';
import * as m from '@/engine/core/math';
import { nextTurn, tideAt } from '@/engine/modules/environment';
import type { Session } from '@/engine/core/recorder';

const print = (s: Session) => JSON.stringify([s.engine.events, s.engine.state]);
const run = (s: Session, secs: number) => { const end = s.engine.state.time + secs; while (s.engine.state.time < end) s.step(); };

describe('own maths functions', () => {
  it('agree with the built-in ones', () => {
    for (let x = -50; x <= 50; x += 0.37) {
      expect(m.sin(x)).toBeCloseTo(Math.sin(x), 9); expect(m.cos(x)).toBeCloseTo(Math.cos(x), 9);
      expect(m.atan(x)).toBeCloseTo(Math.atan(x), 9); expect(m.exp(x / 5) / Math.exp(x / 5)).toBeCloseTo(1, 10);
      if (x > 0) { expect(m.log(x)).toBeCloseTo(Math.log(x), 10); expect(m.pow(x, 0.37)).toBeCloseTo(Math.pow(x, 0.37), 9); }
    }
    expect(m.atan2(-1, -1)).toBeCloseTo(Math.atan2(-1, -1), 10); expect(m.acos(0.3)).toBeCloseTo(Math.acos(0.3), 9);
  });
});

describe('repeatable engine', () => {
  const cmds = (s: Session) => {
    run(s, 1000); s.command({ by: 'student', target: 'SEA', action: 'weather.preset', value: 'storm' });
    run(s, 1500); s.command({ by: 'student', target: 'WTR-P1', action: 'fault.inject', value: { type: 'pump.trip' } });
    run(s, 4000);
  };
  it('gives the same log and state for the same seed and commands', () => {
    const a = createSession({ seed: 7 }), b = createSession({ seed: 7 }), c = createSession({ seed: 8 });
    cmds(a); cmds(b); cmds(c);
    expect(print(a)).toBe(print(b)); expect(print(a)).not.toBe(print(c));
  });
  it('replays exactly after a rewind', () => {
    const a = createSession({ seed: 7 }); cmds(a);
    const want = print(a), end = a.engine.state.time;
    a.rewind(end - 5200, true); expect(a.engine.state.time).toBe(end - 5200);
    run(a, 5200); expect(print(a)).toBe(want);
  });
  it('takes another future after a rewind and a new decision', () => {
    const a = createSession({ seed: 7 }); cmds(a); const want = print(a);
    a.rewind(a.engine.state.time - 5200, false); run(a, 5200); expect(print(a)).not.toBe(want);
    expect(a.engine.state.faults).toHaveLength(0);
  });
  it('continues from a saved session exactly', () => {
    const a = createSession({ seed: 3 }); run(a, 2000);
    const b = createSession(a.options, JSON.parse(JSON.stringify(a.save()))); run(a, 2000); run(b, 2000);
    expect(JSON.stringify(b.engine.state)).toBe(JSON.stringify(a.engine.state));
  });
  it('is much faster than ×300', () => {
    // Other tests share the processor, so the best of four pieces counts. 2000 is almost seven times the fastest speed of the app.
    const a = createSession({ seed: 1 }); let best = 0;
    for (let i = 0; i < 4; i++) { const t = performance.now(); run(a, 5000); best = Math.max(best, 5000 / ((performance.now() - t) / 1000)); }
    expect(best).toBeGreaterThan(2000);
  });
});

describe('tide', () => {
  it('has about 3.0 m range at springs and 1.2 m at neaps, two high waters a day', () => {
    let t = 1805000000, n = 0; const ranges: number[] = []; const t0 = t;
    while (t < t0 + 30 * 86400) { const hw = nextTurn(t, true), lw = nextTurn(hw.at, false); ranges.push(hw.level - lw.level); t = lw.at; n++; }
    expect(n / 30).toBeGreaterThan(1.85); expect(n / 30).toBeLessThan(2.05);
    expect(Math.max(...ranges)).toBeGreaterThan(2.8); expect(Math.max(...ranges)).toBeLessThan(3.3);
    expect(Math.min(...ranges)).toBeGreaterThan(0.95); expect(Math.min(...ranges)).toBeLessThan(1.35);
    for (let i = 0; i < 9000; i++) expect(tideAt(t0 + i * 600)).toBeGreaterThan(0);
  });
});

describe('water, control and alarms', () => {
  it('holds pressure and balances the volume for a day', () => {
    const a = createSession({ seed: 5 }); run(a, 86400);
    const w = a.engine.state.mod.water as unknown as { pressure: number; volume: number; start: number; inTotal: number; outTotal: number; lossTotal: number };
    expect(w.pressure).toBeGreaterThan(4.8); expect(w.pressure).toBeLessThan(5.2);
    expect(Math.abs(w.volume - (w.start + w.inTotal - w.outTotal - w.lossTotal))).toBeLessThan(0.01);
  });
  it('starts the standby pump, and links the alarm to its fault', () => {
    const a = createSession({ seed: 5 }); run(a, 600);
    a.command({ by: 'student', target: 'WTR-P1', action: 'fault.inject', value: { type: 'pump.trip' } }); run(a, 120);
    expect(a.engine.state.points['WTR-P2.RUN']!.v).toBe(true);
    a.command({ by: 'student', target: 'WTR-P2', action: 'fault.inject', value: { type: 'pump.trip' } }); run(a, 200);
    expect(a.engine.state.alarms['WTR-PRESS-L']!.active).toBe(true);
    const byId = new Map(a.engine.events.map((e) => [e.id, e]));
    let e = byId.get(a.engine.state.alarms['WTR-PRESS-L']!.event); const chain: string[] = [];
    while (e) { chain.push(e.type); e = e.cause ? byId.get(e.cause) : undefined; }
    expect(chain).toEqual(['alarm.on', 'pump.tripped', 'fault.start', 'command']);
  });
  it('checks roles, ranges and mode', () => {
    const a = createSession({ seed: 5 });
    expect(a.command({ by: 'viewer', target: 'WTR.PC', action: 'loop.setpoint', value: 4 }).ok).toBe(false);
    expect(a.command({ by: 'engineer', target: 'WTR.PC', action: 'loop.setpoint', value: 40 }).ok).toBe(false);
    expect(a.command({ by: 'engineer', target: 'WTR.PC', action: 'loop.output', value: 40 }).ok).toBe(false);
    expect(a.command({ by: 'engineer', target: 'WTR.PC', action: 'loop.mode', value: 'manual' }).ok).toBe(true);
    expect(a.command({ by: 'engineer', target: 'WTR.PC', action: 'loop.output', value: 40 }).ok).toBe(true);
    run(a, 60); expect(a.engine.state.points['WTR.SPEED']!.v).toBe(40);
  });
  it('shows a lost sensor as stale and keeps its last value', () => {
    const a = createSession({ seed: 5 }); run(a, 100); const v = a.engine.state.points['WTR.PRESS']!.v;
    a.command({ by: 'student', target: 'WTR.PRESS', action: 'fault.inject', value: { type: 'sensor.lost' } }); run(a, 60);
    expect(a.engine.state.points['WTR.PRESS']).toMatchObject({ v, q: 'stale' });
  });
});
it('starts calm: no alarm in the first hour of a normal run', () => {
  const a = createSession({ seed: 2027 }); run(a, 3600);
  expect(a.engine.events.filter((e) => e.type === 'alarm.on')).toEqual([]);
});
