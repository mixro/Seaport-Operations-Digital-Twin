import { describe, expect, it } from 'vitest';
import { MODULES, createEngine } from '@/engine';
import { Engine } from '@/engine/core/engine';
import type { EngineState } from '@/engine/core/types';
import type { StoryState } from '@/engine/modules/story';
import { debrief, ordersOf, setupRun } from '@/engine/scenario';
import { CATALOGUE } from '@/seed/catalogue';
import { FIGURES, PAGE_OF, SCENARIOS } from '@/seed/scenarios';
import { eventText } from '@/ui/format';

/** An order may be refused at its stage when the port has already done it, or when there is nothing left to do. */
export const DONE = ['refuse.already', 'refuse.doneAlready', 'refuse.same', 'refuse.busyStep'];
export const storyOf = (e: Engine) => e.state.mod.story as unknown as StoryState;
/** The scenarios in groups of about the same length, so that several files can run beside each other. */
export function part(i: number, n: number) { const sum = Array<number>(n).fill(0), of = new Map<string, number>(); for (const s of [...SCENARIOS].sort((a, b) => b.hours - a.hours)) { const k = sum.indexOf(Math.min(...sum)); sum[k]! += s.hours; of.set(s.id, k); } return SCENARIOS.filter((s) => of.get(s.id) === i); }
/** Every scenario reaches all its stages and ends with a complete result, and every answer that it offers is possible at that moment. */
export function scenarioTests(i: number, n: number) {
  describe('scenarios ' + (i + 1), () => {
    for (const d of part(i, n)) it(d.id, () => {
      const o = setupRun({ id: d.id, seed: 2027 }), e = createEngine(o), bad: string[] = []; let seen = 0; e.runTo(o.scenario!.from);
      while (!storyOf(e).over && e.state.time < o.scenario!.from + 200 * 3600) {
        e.step(); const s = storyOf(e); if (s.marks.length === seen) continue;
        for (const m of s.marks.slice(seen)) for (const [k] of d.picks.filter((p) => p[1] === m.k)) {
          // The order is tried in a copy of the port, so that the run itself stays as it is.
          const c = new Engine(CATALOGUE, MODULES, o, { state: JSON.parse(JSON.stringify(e.state)) as EngineState, events: [...e.events], commands: [] }); let r = { ok: false } as ReturnType<Engine['command']>; for (const q of ordersOf(k, c.state)) { const x = c.command({ by: 'administrator', ...q }); if (x.ok || !r.ok) r = x; } if (!r.ok && !DONE.includes(r.reason)) bad.push(`${k} at ${m.k}: ${r.reason} ${r.blockedBy ?? ''}`); for (let j = 0; j < 30; j++) c.step();
        } seen = s.marks.length;
      }
      const s = storyOf(e), b = debrief(e.events, e.commands, s, o), min = d.hours * 60;
      expect(d.stages.filter((q) => !s.marks.some((m) => m.k === q.k)).map((q) => q.k), 'stages not reached').toEqual([]); expect(bad, 'orders refused').toEqual([]);
      expect(s.over).toBe(s.until); expect(s.rows.at(-1)![0]).toBe(min); expect(s.rows.length).toBeGreaterThan(min / 10 - 2); expect(s.rows.flat().every(Number.isFinite)).toBe(true);
      for (const [c, f] of FIGURES.entries()) for (let r = 1; r < s.rows.length; r++) if (f.id !== 'damage') expect(s.rows[r]![c + 1]!, `${f.id} never falls`).toBeGreaterThanOrEqual(s.rows[r - 1]![c + 1]! - 0.02);
      expect(s.now.mwh).toBeGreaterThan(d.hours * 2); expect(s.now.cost).toBeGreaterThan(0); expect(b.answers.length).toBe(d.picks.length); expect(b.answers.every((a) => a.state === 'missed' && a.from !== null)).toBe(true);
      if (d.steps.length) { expect(b.chain.length, 'chain').toBeGreaterThan(0); expect(b.systems.length, 'systems').toBeGreaterThan(0); }
      for (const q of b.systems) expect(PAGE_OF[q.id], q.id).toBeTruthy(); for (const q of b.chain) expect(eventText(q, false)).not.toMatch(/\{\w+\}|undefined|\w+\.\w+\.\w+/);
    }, 400_000);
  });
}
