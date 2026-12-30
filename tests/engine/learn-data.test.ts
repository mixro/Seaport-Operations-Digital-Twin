import { expect, test } from 'vitest';
import { createSession } from '@/engine';
import { assetName, COUNTS, GLOSSARY, has, t } from '@/i18n/learn';
import { decode, encode } from '@/learn/code';
import { LAB, SOLVED, waiting } from '@/learn/labs';
import { emptyBook, mix, nextLesson, planScore, shiftScore, skill, weak } from '@/learn/score';
import { CATALOGUE } from '@/seed/catalogue';
import { HUNTS, JOURNEYS, LABS, LAB_OF, LESSONS, LIVE, QUIZ, REPAIRS, SHIFTS, SYSTEMS, TEAMS } from '@/seed/learn';
import { SCENARIOS } from '@/seed/scenarios';
import { PAGES, pathOf } from '@/ui/nav';
import { known3d } from '@/ui/learn/go';
import { split } from '@/ui/learn/Rich';
import { draw } from '@/ui/learn/Quiz';
import { classCsv, csvCell, readResult, rowOf } from '@/ui/learn/Teacher';

const { engine } = createSession({ seed: 7 }); engine.runTo(engine.state.time + 60);
const points = new Set(Object.keys(engine.state.points)), pages = new Set<string>(PAGES.map(pathOf));
const none = (l: string[]) => expect(l).toEqual([]), page = (p: string) => pages.has(p.split('?')[0]!);
test('the lessons cover every system, and every step has its texts and its places', () => {
  expect(LESSONS.length).toBeGreaterThanOrEqual(22); none(SYSTEMS.filter((s) => !LESSONS.some((l) => l.id === s))); const miss: string[] = [];
  for (const l of LESSONS) { for (const k of ['t', 'g', 's']) if (!has(`lesson.${l.id}.${k}`)) miss.push(l.id + k); if (has(`lesson.${l.id}.steps.${l.steps.length}.h`)) miss.push(l.id + ' has too many texts'); expect(l.steps.some((s) => s.k === 'do'), l.id + ' has a live task').toBe(true); expect(l.steps.some((s) => s.k === 'ask'), l.id + ' has a check').toBe(true);
    l.steps.forEach((s, i) => { const b = `lesson.${l.id}.steps.${i}`; for (const k of ['h', 'p', ...(s.k === 'ask' || s.k === 'predict' ? ['a.0', 'a.1', 'a.2', 'r'] : [])]) if (!has(`${b}.${k}`)) miss.push(`${b}.${k}`); if (s.view && !known3d(s.view)) miss.push(b + ' view ' + s.view); if (s.page && !page(s.page)) miss.push(b + ' page ' + s.page); for (const c of s.on ?? []) if ('page' in c && !page(c.page)) miss.push(b + ' check ' + c.page); }); }
  none(miss);
});
test('quizzes: at least six questions for each system, each with an explanation', () => {
  const miss: string[] = []; for (const s of SYSTEMS) { expect(COUNTS[s], s).toBeGreaterThanOrEqual(QUIZ.ask); for (let i = 0; i < COUNTS[s]!; i++) for (const k of ['q', 'a.0', 'a.1', 'a.2', 'w']) if (!has(`quiz.${s}.${i}.${k}`)) miss.push(`${s}.${i}.${k}`); } none(miss);
  const q = draw('power', ['yard.1', 'yard.2', 'gate.0', 'it.3'], 1); expect(q.length).toBe(9); expect(new Set(q).size).toBe(9); expect(q.filter((k) => k.startsWith('power.')).length).toBe(6); const m = draw('mixed', ['yard.1'], 1); expect(m).toContain('yard.1'); expect(new Set(m).size).toBe(10);
});
test('exercises, shifts, teams and journeys refer to things that exist', () => {
  const miss: string[] = [], want = (k: string) => { if (!has(k)) miss.push(k); }, fault = (f: readonly [string, string]) => { if (!CATALOGUE.faults.some((q) => q.type === f[0] && q.target === f[1]) && !(f[0] === 'sensor.drift' && points.has(f[1]))) miss.push('fault ' + f.join()); };
  expect(HUNTS.length).toBeGreaterThanOrEqual(24); expect(new Set(HUNTS.map((h) => h.level)).size).toBe(3); expect(JOURNEYS.length).toBe(7); expect(SHIFTS.length).toBe(7); expect(Object.keys(LIVE).length).toBe(18);
  for (const h of HUNTS) { fault(h.f); for (const k of ['t', 'call', 'h.0', 'h.1', 'h.2', 'first.0', 'first.1', 'first.2', 'first.3', 'why']) want(`hunt.${h.id}.${k}`); for (const w of [h.f[1], ...h.where]) if (!points.has(w) && assetName(w) === w) miss.push('place ' + w); for (const w of [h.f[0], ...h.what]) want('fault.' + w); for (const p of h.pages) if (!page(p)) miss.push(p); for (const c of h.see) if ('p' in c && !points.has(c.p)) miss.push(c.p); }
  for (const r of REPAIRS) { fault(r.f); for (const k of ['t', 'p', 's.0', 's.1', 's.2', 's.3', 's.4', 's.5', 'x', 'w']) want(`repair.${r.id}.${k}`); }
  for (const s of SHIFTS) { expect(s.hours * 6).toBeGreaterThanOrEqual(15); expect(s.hours * 6).toBeLessThanOrEqual(30); want(`shift.${s.id}.t`); want(`shift.${s.id}.p`); for (const q of s.tasks) { if (q.f) fault(q.f); if (!page(q.page)) miss.push(q.page); for (const k of ['t', 'from', 'm', 'a.0', 'a.1', 'a.2', 'w']) want(`shift.${s.id}.k.${q.k}.${k}`); } }
  for (const d of TEAMS) { if (!SCENARIOS.some((s) => s.id === d.scenario)) miss.push(d.scenario); expect(d.roles.length).toBe(4); for (const r of d.roles) { want('role.' + r); want(`team.${d.id}.r.${r}`); } for (const k of [...d.plan, ...d.extra]) want(`pick.${k}.t`); want(`team.${d.id}.w`); }
  for (const j of JOURNEYS) j.stops.forEach((s, i) => { if (!known3d(s.view)) miss.push(`${j.id} ${s.view}`); for (const p of s.see) if (!points.has(p)) miss.push(p); want(`trip.${j.id}.s.${i}.h`); want(`trip.${j.id}.s.${i}.p`); });
  for (const s of SYSTEMS) { for (const p of LIVE[s]) if (!points.has(p)) miss.push(p); for (const k of ['b', 't', 'e', 'f']) want(`know.${s}.${k}`); }
  none(miss);
});
test('every word of the glossary leads to a page, a laboratory or a place in 3D, and texts offer it', () => {
  const miss: string[] = []; for (const [k, g] of Object.entries(GLOSSARY)) { const lab = /lab=(\w+)/.exec(g.l)?.[1]; if (g.l.startsWith('3d:') ? !known3d(g.l.slice(3)) : !page(g.l) || (lab && !(LABS as readonly string[]).includes(lab))) miss.push(`${k} ${g.l}`); if (!has('learn.kind.' + g.k)) miss.push(k + ' kind'); } none(miss);
  const parts = split('The TOS and the UKC: it is the TOS again.'); expect(parts.filter((p) => typeof p !== 'string').map((p) => (p as { w: string }).w)).toEqual(['TOS', 'UKC']);
});
test('each laboratory task is unsolved at the start and can be solved with the sliders', () => {
  for (const id of LABS) { const lab = LAB[id], at = Object.fromEntries(lab.knobs.map((k) => [k.id, k.at])); expect(lab.run(at).ok, id).toBe(false); for (const k of lab.knobs) expect(has('learn.knob.' + k.id), k.id).toBe(true); for (const o of lab.run(at).out) expect(has('learn.out.' + o.id), o.id).toBe(true); for (const a of [lab.run(at).curve.xl, lab.run(at).curve.yl]) expect(has('learn.axis.' + a), a).toBe(true); expect(SYSTEMS).toContain(LAB_OF[id]); expect(lab.run({ ...at, ...SOLVED[id] }).ok, id + ' help').toBe(true);
    let n = 0; const go = (i: number, v: Record<string, number>): boolean => { const k = lab.knobs[i]; if (!k) { n++; return lab.run(v).ok; } const steps = Math.round((k.max - k.min) / k.step), jump = Math.max(1, Math.ceil(steps / 40)); for (let j = 0; j <= steps; j += jump) if (n < 2e5 && go(i + 1, { ...v, [k.id]: k.min + j * k.step })) return true; return false; }; expect(go(0, at), id + ' can be solved').toBe(true); }
  expect(waiting(100, 5, 3)).toBe(Infinity); expect(waiting(30, 1, 1)).toBeCloseTo(0.5, 6); // one lane, half busy: r²/(1-r)
});
test('codes survive copying and refuse mistakes', () => {
  const c = encode({ k: 'secret', f: 'pump.trip', t: 'WTR-P1', s: 5 }); expect(decode(`  ${c.slice(0, 9)}\n${c.slice(9)} `)).toEqual({ k: 'secret', f: 'pump.trip', t: 'WTR-P1', s: 5 }); expect(c).not.toContain('pump'); expect(decode(c.slice(0, -1))).toBe(null); expect(decode(c.replace(/.$/, (q) => (q === 'a' ? 'b' : 'a')))).toBe(null); expect(decode('')).toBe(null); expect(decode('hello')).toBe(null);
});
test('scores and progress', () => {
  const b = emptyBook(); expect(nextLesson(b)!.id).toBe('intro'); expect(skill(b, 'power')).toBe(0); b.lessons.power = { at: 0, right: 3, asked: 3, helped: 0 }; b.quiz.power = { best: 0.5, last: 0.5, n: 1 }; expect(skill(b, 'power')).toBeGreaterThan(40); expect(weak(b)).toEqual(['power']); b.lessons = Object.fromEntries(LESSONS.map((l) => [l.id, { at: 0, right: 1, asked: 1, helped: 0 }])); expect(nextLesson(b)).toBeUndefined();
  for (const s of SYSTEMS) { b.quiz[s] = { best: 1, last: 1, n: 1 }; } b.hunts = Object.fromEntries(HUNTS.map((h) => [h.id, { best: 100, n: 1 }])); b.repairs = Object.fromEntries(REPAIRS.map((h) => [h.id, { errors: 0 }])); b.labs = [...LABS]; none(SYSTEMS.filter((s) => skill(b, s) !== 100));
  for (const d of TEAMS) { expect(planScore(d.plan, d.plan)).toBe(100); expect(planScore(d.plan, [...d.plan].reverse())).toBe(60); expect(planScore(d.plan, d.extra)).toBe(0); }
  const d = SHIFTS[0]!, good = Object.fromEntries(d.tasks.map((q) => [q.k, { prio: q.prio, reply: 0, done: q.at * 60 + 60 }])); expect(shiftScore(d, good, 0).total).toBe(100); expect(shiftScore(d, {}, 0).total).toBe(0); expect([...mix(4, 'x')].sort()).toEqual([0, 1, 2, 3]);
});
test('the instructor can read good files, refuses others, and exports a safe table', () => {
  expect(readResult('no')).toBe(null); expect(readResult('{}')).toBe(null); const r = readResult(JSON.stringify({ format: 'meridian-results', version: 1, id: 'a', name: '=SUM(A1)', at: 1, book: { lessons: { power: { at: 1, right: 1, asked: 1, helped: 0 } }, quiz: { power: { best: 1 } }, labs: [5, 'tide'], shifts: 'x' }, hands: 3 }))!; expect(r.book.labs).toEqual(['tide']); expect(r.book.shifts).toEqual({}); expect(r.hands).toEqual([]);
  const row = rowOf(r); expect(row.lessons).toBe(1); expect(row.quiz).toBe(100); expect(classCsv([row]).split('\r\n')[1]).toMatch(/^'=SUM\(A1\),1,100/); expect(csvCell('a "b", c')).toBe('"a ""b"", c"'); expect(csvCell(-5)).toBe('-5'); expect(t('learn.col.name')).not.toContain('learn.');
});
