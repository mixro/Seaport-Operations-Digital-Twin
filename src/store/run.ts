import { create } from 'zustand';
import type { StoryView } from '@/engine/modules/story';
import type { EngineOptions } from '@/engine/core/types';
import { setupRun, type RunSetup } from '@/engine/scenario';
import type { NormalRun } from '@/source/TwinSource';
import { control, normalRun, startRun, useTwin } from './twin';

/** An earlier try of the same scenario, kept when a person goes back and decides differently or starts again. */
export interface Try { n: number; rows: number[][]; marks: StoryView['marks'] }
interface RunStore {
  setup: RunSetup; compare: boolean; guided: boolean; /** the person does not know which scenario it is */ secret: boolean; busy: boolean;
  normal: NormalRun | null; tries: Try[]; count: number; set(p: Partial<RunStore>): void; change(p: Partial<RunSetup>): void;
}
export const useRun = create<RunStore>((set) => ({ setup: { id: 'fog', seed: 2027 }, compare: true, guided: false, secret: false, busy: false, normal: null, tries: [], count: 1, set: (p) => set(p), change: (p) => set((s) => ({ setup: { ...s.setup, ...p } })) }));

let stop: (() => void) | null = null, key = '';
/** Calculates the normal run in the background. The same normal run is not calculated twice. */
export function compareWith(o: EngineOptions) {
  const s = o.scenario!, k = JSON.stringify([o.seed, o.start, s.hours, s.setup]); if (k === key && useRun.getState().normal) return;
  stop?.(); key = k; useRun.setState({ normal: { rows: [], done: false } }); stop = normalRun(o, (normal) => useRun.setState({ normal }));
}
const story = () => useTwin.getState().snap?.views.story as StoryView | null | undefined;
/** Keeps the figures of the present run, to compare the next one with them. */
export function keepTry() { const v = story(); if (v && v.rows.length > 1) useRun.setState((s) => ({ tries: [...s.tries, { n: s.count, rows: v.rows, marks: v.marks }].slice(-4), count: s.count + 1 })); }

async function launch(o: EngineOptions, go: boolean) {
  const r = useRun.getState(), same = JSON.stringify(useTwin.getState().options) === JSON.stringify(o); if (same) keepTry(); else useRun.setState({ tries: [], count: 1 });
  useRun.setState({ busy: true }); const speed = useTwin.getState().snap?.speed ?? 1;
  try { await startRun(o); await control({ running: go, guided: r.guided, speed: Math.max(20, speed) }); } finally { useRun.setState({ busy: false }); }
  if (r.compare) compareWith(o); else { stop?.(); key = ''; useRun.setState({ normal: null }); }
}
export const begin = () => launch(setupRun(useRun.getState().setup), true);
/** The same run from its beginning, waiting for Start. */
export const reset = () => { const o = useTwin.getState().options; return o?.scenario ? launch(o, false) : Promise.resolve(); };
export async function goBack(to: number, keep: boolean) { if (!keep) keepTry(); useRun.setState({ busy: true }); try { await control({ rewind: { to, keep } }); if (keep) await control({ running: true }); } finally { useRun.setState({ busy: false }); } }
