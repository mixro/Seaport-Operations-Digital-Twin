import { describe, expect, it } from 'vitest';
import { createEngine } from '@/engine';
import type { Engine } from '@/engine/core/engine';
import type { EngineOptions } from '@/engine/core/types';
import { ordersFor } from '@/engine/scenario';
import { met, type Look } from '@/learn/check';
import { callAt, huntRun, lessonRun, shiftRun, silent } from '@/learn/run';
import { CATALOGUE } from '@/seed/catalogue';
import { HUNTS, LABS, LESSONS, SHIFTS, type Cmd } from '@/seed/learn';

const begin = (o: EngineOptions) => { const e = createEngine(o); e.runTo(o.scenario!.from + 5); return e; };
const look = (e: Engine, first: number, since: number, more: Partial<Look> = {}): Look => ({ time: e.state.time, points: e.state.points, events: e.events.filter((x) => x.id > first), since, ...more });
const give = (e: Engine, by: Cmd[]) => ordersFor(by, e.state).map((o) => ({ o, r: e.command({ by: 'administrator', ...o }) }));
/** Every step of a lesson can be done with the orders that the app would show. */
export function lessonTests(i: number, n: number) {
  describe('lessons ' + (i + 1), () => { for (const d of LESSONS.filter((_, k) => k % n === i)) it(d.id, () => {
    const e = begin(lessonRun(d)); expect(d.steps.length).toBeGreaterThanOrEqual(6); expect(d.steps.length).toBeLessThanOrEqual(10);
    for (const [k, s] of d.steps.entries()) {
      const first = e.state.nextEvent - 1, since = e.state.time, at = `${d.id} step ${k + 1}`; for (const p of s.see ?? []) expect(e.state.points[p], `${at} ${p}`).toBeTruthy(); if (s.k === 'read' || s.k === 'ask') continue;
      const cmds = s.k === 'predict' ? s.run! : s.by!, away = s.on!.find((c) => 'page' in c || 'sel' in c || 'lab' in c); if (away) { expect('lab' in away ? (LABS as readonly string[]).includes(away.lab) : true).toBe(true); continue; }
      if (s.k === 'do') expect(met(s.on, look(e, first, since)), `${at} is not done before the student acts`).toBe(false);
      for (const { o, r } of give(e, cmds)) expect(r.ok, `${at} ${o.target} ${o.action} ${r.ok ? '' : r.reason}`).toBe(true);
      const end = since + (s.max ?? (s.k === 'predict' ? 3600 : 600)); while (!met(s.on, look(e, first, since)) && e.state.time < end) e.runTo(e.state.time + 5); expect(met(s.on, look(e, first, since)), `${at} ends within ${end - since} s`).toBe(true);
    }
  }, 300_000); });
}
/** The evidence of each exercise is there with the fault and not in a normal run, and the faulty machine is silent from level 2. */
export function huntTests(i: number, n: number) {
  describe('find the fault ' + (i + 1), () => { const normal = new Map<number, Engine['state']['points']>(); for (const d of HUNTS.filter((_, k) => k % n === i)) it(d.id, () => {
    const o = huntRun(d), e = createEngine(o), at = callAt(d, o); if (!normal.size) { const b = createEngine({ ...o, scenario: { ...o.scenario!, commands: [], faults: [] } }); for (const t of [...new Set(HUNTS.filter((_, k) => k % n === i).map((h) => callAt(h, o)))].sort()) { b.runTo(t); normal.set(t, JSON.parse(JSON.stringify(b.state.points))); } }
    e.runTo(at); const has = (p: Engine['state']['points'], c: (typeof d.see)[number]) => met([c], { time: at, points: p, events: [], since: at }); for (const c of d.see) expect(has(e.state.points, c), `evidence ${JSON.stringify(c)}`).toBe(true); expect(d.see.some((c) => !has(normal.get(at)!, c)), 'not normal').toBe(true);
    const own = new Set(silent(d) ?? []); if (d.level > 1) expect(Object.entries(e.state.alarms).filter(([k, a]) => own.has(k) && a.active).map(([k]) => k)).toEqual([]); else expect(Object.values(e.state.alarms).some((a) => a.active)).toBe(true);
    expect(e.state.faults.length).toBe(1); expect(e.state.faults[0]!.hidden).toBe(true); expect(new Set([d.f[1], ...d.where]).size).toBe(4); expect(new Set([d.f[0], ...d.what]).size).toBe(4); for (const w of d.what) expect(CATALOGUE.faults.some((f) => f.type === w), w).toBe(true);
  }, 200_000); });
}
/** Every task of a shift can be done when it comes, and it is not done by itself. */
export function shiftTests() {
  describe('shifts', () => { for (const d of SHIFTS) it(d.id, () => {
    const o = shiftRun(d), e = begin(o); for (const t of d.tasks) { e.runTo(o.scenario!.from + t.at * 60 + 60); const first = e.state.nextEvent - 1; e.runTo(e.state.time + 180); expect(met(t.on, look(e, first, e.state.time)), t.k + ' needs the student').toBe(false); for (const { o: q, r } of give(e, t.by)) expect(r.ok, `${t.k} ${q.target} ${q.action} ${r.ok ? '' : r.reason}`).toBe(true); expect(met(t.on, look(e, first, e.state.time)), t.k).toBe(true); }
    expect(d.tasks.at(-1)!.at + d.tasks.at(-1)!.in).toBeLessThanOrEqual(d.hours * 60 + 10);
  }, 200_000); });
}
