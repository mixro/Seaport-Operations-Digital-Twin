import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { DriveView, Result } from '@/engine/modules/drive';
import { useTwin } from './twin';

/** Results of the hands-on stations. They stay in this browser, also after a new run. */
export interface Kept extends Result { key: string }
export const useResults = create<{ list: Kept[]; clear(): void }>()(persist((set) => ({ list: [] as Kept[], clear: () => set({ list: [] }) }), { name: 'meridian-results' }));
let seen: unknown = null;
export const keepResults = () => useTwin.subscribe((s) => {
  const d = s.snap?.views.drive as DriveView | undefined; if (!d?.results.length || d.results.at(-1)!.id === seen) return; seen = d.results.at(-1)!.id;
  const have = new Set(useResults.getState().list.map((q) => q.key)), add = d.results.map((q) => ({ ...q, key: `${s.snap!.seed}.${q.id}` })).filter((q) => !have.has(q.key)); if (add.length) useResults.setState((o) => ({ list: [...o.list, ...add].slice(-200) }));
});
