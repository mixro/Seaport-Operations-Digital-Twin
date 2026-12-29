import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Role } from '@/engine/core/types';

export type Theme = 'light' | 'dark' | 'auto';
interface Prefs {
  theme: Theme; role: Role; menuSmall: boolean; /** large text for a projector */ big: boolean; closed: Record<string, boolean>; level: 'beginner' | 'technician' | 'engineer';
  set(p: Partial<Omit<Prefs, 'set' | 'toggle' | 'closeAll'>>): void;
  toggle(id: string): void;
  closeAll(ids: string[], closed: boolean): void;
}
export const usePrefs = create<Prefs>()(persist((set) => ({
  theme: 'auto', role: 'student', menuSmall: false, big: false, closed: {}, level: 'beginner',
  set: (p) => set(p),
  toggle: (id) => set((s) => ({ closed: { ...s.closed, [id]: !s.closed[id] } })),
  closeAll: (ids, closed) => set((s) => ({ closed: { ...s.closed, ...Object.fromEntries(ids.map((i) => [i, closed])) } })),
}), { name: 'meridian-prefs' }));
