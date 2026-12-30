import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { HUNTS, JOURNEYS, LESSONS, SHIFTS, type LessonDef } from '@/seed/learn';
import { emptyBook, shiftScore, type Book, type TaskMark } from '@/learn/score';
import { callAt, huntRun, lessonRun, shiftRun } from '@/learn/run';
import { LEARN, setupRun } from '@/engine/scenario';
import type { EngineOptions } from '@/engine/core/types';
import { control, startRun, useTwin } from './twin';

interface Books { name: string; id: string; book: Book; set(p: Partial<Pick<Books, 'name' | 'book'>>): void; mark(f: (b: Book) => Partial<Book>): void }
export const useBook = create<Books>()(persist((set) => ({ name: '', id: Math.random().toString(36).slice(2, 8), book: emptyBook(), set: (p) => set(p), mark: (f) => set((s) => ({ book: { ...s.book, ...f(s.book) } })) }), { name: 'meridian-learning', merge: (old, now) => ({ ...now, ...(old as Books), book: { ...emptyBook(), ...(old as Books | undefined)?.book } }) }));

/** A fault that a teacher hid. */
export interface Secret { type: string; target: string; at: number; severity: number; seed: number }
interface Base { id: string; busy: boolean }
export interface LessonNow extends Base { kind: 'lesson'; step: number; /** last event before this step */ first: number; since: number; pick: number | null; /** a prediction: open, the port runs, result */ phase: 'open' | 'run' | 'done'; before: Record<string, string>; right: number; asked: number; helped: number; end: boolean }
export interface HuntNow extends Base { kind: 'hunt'; seed: number; secret?: Secret; call: number; tries: number; hints: number; wrong: string[]; score: number | null }
export interface ShiftNow extends Base { kind: 'shift'; seed: number; from: number; marks: Record<string, TaskMark>; score: ReturnType<typeof shiftScore> | null }
export interface TripNow extends Base { kind: 'trip'; step: number }
export type Now = LessonNow | HuntNow | ShiftNow | TripNow;
export const useNow = create<{ now: Now | null; /** the panel is folded on a phone */ small: boolean }>(() => ({ now: null, small: false }));
export const patch = (p: object) => useNow.setState((s) => (s.now ? { now: { ...s.now, ...p } as Now } : s));
/** The Why? button gives the answer away, so it is locked while a fault is hidden. */
export const useLocked = () => useNow((s) => s.now?.kind === 'hunt' && s.now.score === null);

const last = () => useTwin.getState().events.at(-1)?.id ?? 0, time = () => useTwin.getState().snap?.time ?? 0;
async function begin(now: Now, o: EngineOptions, after: () => Promise<void> | void) { useNow.setState({ now: { ...now, busy: true }, small: false }); await startRun(o); await after(); patch({ busy: false }); }
export const enter = (step: number) => patch({ step, first: last(), since: time(), pick: null, phase: 'open', before: {} });
export const startLesson = (d: LessonDef) => begin({ kind: 'lesson', id: d.id, busy: true, step: 0, first: 0, since: 0, pick: null, phase: 'open', before: {}, right: 0, asked: 0, helped: 0, end: false }, lessonRun(d), async () => { await control({ running: true, speed: 1 }); enter(0); });
export async function startHunt(id: string, seed = 2027, secret?: Secret) {
  const d = HUNTS.find((h) => h.id === id), o = secret ? setupRun({ id: LEARN, calm: true, seed: secret.seed, day: 0, hour: 6, hours: 24, hidden: true, extra: [{ type: secret.type, target: secret.target, at: 5, severity: secret.severity }] }) : huntRun(d!, seed), call = secret ? o.scenario!.from + (5 + secret.at) * 60 : callAt(d!, o);
  await begin({ kind: 'hunt', id, busy: true, seed, secret, call, tries: 0, hints: 0, wrong: [], score: null }, o, () => control({ running: true, speed: 1, skipTo: { at: call } }));
}
export const startShift = (id: string, seed = 2027) => { const d = SHIFTS.find((s) => s.id === id)!, o = shiftRun(d, seed); return begin({ kind: 'shift', id, busy: true, seed, from: o.scenario!.from, marks: {}, score: null }, o, () => control({ running: true, speed: 10 })); };
export const startTrip = (id: string) => useNow.setState({ now: { kind: 'trip', id, busy: false, step: 0 }, small: false });
export const leave = () => useNow.setState({ now: null });

export function endLesson(n: LessonNow) { useBook.getState().mark((b) => ({ lessons: { ...b.lessons, [n.id]: { at: Math.floor(Date.now() / 1000), right: n.right, asked: n.asked, helped: n.helped } } })); patch({ end: true }); }
export function endHunt(n: HuntNow, score: number) { if (!n.secret) useBook.getState().mark((b) => ({ hunts: { ...b.hunts, [n.id]: { best: Math.max(b.hunts[n.id]?.best ?? 0, score), n: (b.hunts[n.id]?.n ?? 0) + 1 } } })); patch({ score }); }
export function endShift(n: ShiftNow) { const s = shiftScore(SHIFTS.find((d) => d.id === n.id)!, n.marks, n.from); useBook.getState().mark((b) => ({ shifts: { ...b.shifts, ...((b.shifts[n.id]?.best ?? -1) < s.total ? { [n.id]: { best: s.total, parts: s.parts } } : {}) } })); patch({ score: s }); void control({ running: false }); }
export const endTrip = (id: string) => { useBook.getState().mark((b) => (b.trips.includes(id) ? {} : { trips: [...b.trips, id] })); leave(); };
export const lessonOf = (id: string) => LESSONS.find((l) => l.id === id)!, tripOf = (id: string) => JOURNEYS.find((j) => j.id === id)!;
