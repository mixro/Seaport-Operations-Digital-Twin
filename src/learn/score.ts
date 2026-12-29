import type { Look } from './check';
import { met } from './check';
import { SCORES, SYSTEMS, LAB_OF, LESSONS, HUNTS, REPAIRS, QUIZ, type LabId, type ScoreId, type ShiftDef, type SystemId } from '@/seed/learn';

export interface LessonMark { at: number; right: number; asked: number; helped: number }
/** Everything that a student has done. It stays in this browser and goes into the result file. */
export interface Book { lessons: Record<string, LessonMark>; quiz: Record<string, { best: number; last: number; n: number }>; /** questions that were wrong the last time, such as power.3 */ wrong: string[]; hunts: Record<string, { best: number; n: number }>; repairs: Record<string, { errors: number }>; shifts: Record<string, { best: number; parts: Partial<Record<ScoreId, number>> }>; teams: Record<string, number>; labs: string[]; trips: string[] }
export const emptyBook = (): Book => ({ lessons: {}, quiz: {}, wrong: [], hunts: {}, repairs: {}, shifts: {}, teams: {}, labs: [], trips: [] });
/** 0 to 100 for a system: lesson 40, quiz 30, faults and repairs 20, laboratory 10. Parts that a system does not have are left out. */
export function skill(b: Book, s: SystemId): number {
  const parts: [number, number][] = [[40, b.lessons[s] ? 1 : 0], [30, b.quiz[s]?.best ?? 0]]; const h = [...HUNTS.filter((q) => q.system === s).map((q) => (b.hunts[q.id]?.best ?? 0) / 100), ...REPAIRS.filter((q) => q.system === s).map((q) => (b.repairs[q.id] ? Math.max(0.4, 1 - b.repairs[q.id]!.errors * 0.15) : 0))]; if (h.length) parts.push([20, Math.min(1, h.reduce((a, v) => a + v, 0) / Math.min(2, h.length))]);
  const l = (Object.keys(LAB_OF) as LabId[]).filter((k) => LAB_OF[k] === s); if (l.length) parts.push([10, l.filter((k) => b.labs.includes(k)).length / l.length]); const w = parts.reduce((a, p) => a + p[0], 0); return Math.round((parts.reduce((a, p) => a + p[0] * p[1], 0) / w) * 100);
}
/** Systems with a low quiz result or several open mistakes. */
export const weak = (b: Book): SystemId[] => SYSTEMS.filter((s) => (b.quiz[s] && b.quiz[s]!.best < QUIZ.pass) || b.wrong.filter((w) => w.startsWith(s + '.')).length >= 2);
/** The next lesson: first the four general ones in order of level, then the systems, easy ones first. */
export const nextLesson = (b: Book) => { const left = LESSONS.filter((l) => !b.lessons[l.id]); return left.find((l) => l.id === 'intro') ?? left.filter((l) => weak(b).includes(l.system as SystemId))[0] ?? left.sort((a, c) => a.level - c.level)[0]; };

export interface TaskMark { prio?: number; reply?: number; /** port time when it was done */ done?: number }
/** For each task: the right urgency 20, the right answer 30, the action in time 50, late 25. */
export function shiftScore(d: ShiftDef, marks: Record<string, TaskMark>, from: number) {
  const got: Partial<Record<ScoreId, [number, number]>> = {}, put = (k: ScoreId, v: number, max: number) => { const q = (got[k] ??= [0, 0]); q[0] += v; q[1] += max; };
  for (const t of d.tasks) { const m = marks[t.k] ?? {}, late = m.done === undefined ? Infinity : (m.done - from) / 60 - t.at; put('talk', m.reply === 0 ? 30 : 0, 30); put(t.score, (m.prio === t.prio ? 20 : m.prio && Math.abs(m.prio - t.prio) === 1 ? 8 : 0) + (late <= t.in ? 50 : late < Infinity ? 25 : 0), 70); }
  const weight: Record<ScoreId, number> = { safety: 40, nature: 20, delay: 15, cost: 10, talk: 15 }, parts: Partial<Record<ScoreId, number>> = {}; let a = 0, w = 0; for (const k of SCORES) { const q = got[k]; if (!q) continue; parts[k] = Math.round((q[0] / q[1]) * 100); a += weight[k] * (q[0] / q[1]); w += weight[k]; } return { total: Math.round((a / w) * 100), parts };
}
/** Marks tasks that the student has done in the port. */
export function follow(d: ShiftDef, marks: Record<string, TaskMark>, l: Look, from: number): Record<string, TaskMark> { let out = marks; for (const t of d.tasks) { const at = from + t.at * 60; if (l.time < at || marks[t.k]?.done !== undefined) continue; if (met(t.on, { ...l, since: at, events: l.events.filter((e) => e.at >= at && (e.type !== 'command' || e.data?.by !== 'administrator' || !(t.run ?? []).some((r) => r[1] === e.data?.action && r[0] === e.asset)))})) out = { ...out, [t.k]: { ...out[t.k], done: l.time } }; } return out; }
/** A team plan: every right answer 15, every pair in the right order 40 shared, every answer that does not help costs 10. */
export function planScore(good: string[], plan: string[]): number { const hit = plan.filter((k) => good.includes(k)); let ok = 0, all = 0; for (let i = 0; i < good.length; i++) for (let j = i + 1; j < good.length; j++) { all++; const a = plan.indexOf(good[i]!), b = plan.indexOf(good[j]!); if (a >= 0 && b >= 0 && a < b) ok++; } return Math.max(0, Math.round((hit.length / good.length) * 60 + (ok / all) * 40 - (plan.length - hit.length) * 10)); }
/** The same mixed order for everybody who sees the same thing. The right answer is first in the texts. */
export function mix(n: number, key: string): number[] { let h = 2166136261; for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619); const l = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { h = Math.imul(h ^ (h >>> 13), 1540483477) >>> 0; const j = h % (i + 1); [l[i], l[j]] = [l[j]!, l[i]!]; } return l; }
