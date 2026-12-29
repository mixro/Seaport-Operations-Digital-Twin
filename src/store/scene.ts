import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { World } from '@/three/world';

/** Settings of the 3D view. Nothing here changes the port itself. */
export type Mode = 'orbit' | 'follow' | 'tower' | 'bridge' | 'cabin' | 'walk' | 'inside' | 'under';
export type LayerId = 'labels' | 'depth' | 'arrows' | 'xray' | 'power' | 'water' | 'drain' | 'product' | 'path' | 'status' | 'density' | 'wait' | 'danger' | 'zones' | 'air' | 'trails';
export type QualityChoice = 'auto' | 'low' | 'medium' | 'high';
export type Quality3 = 'low' | 'medium' | 'high';
export type Cam = [number, number, number, number, number, number];
export interface SavedView { name: string; cam: Cam }
interface SceneStore {
  mode: Mode; selected: string | null; place: string; /** the crane, building or ship that the mode uses */ layers: Record<LayerId, boolean>; opened: Record<string, boolean>;
  goto: { cam?: Cam; asset?: string; n: number } | null; auto: Quality3; ready: boolean;
  set(p: Partial<SceneStore>): void; layer(id: LayerId): void; fly(to: { cam?: Cam; asset?: string }): void;
}
let n = 0;
export const useScene = create<SceneStore>()((set) => ({
  mode: 'orbit', selected: null, place: '', layers: { labels: true, depth: false, arrows: false, xray: false, power: false, water: false, drain: false, product: false, path: true, status: false, density: false, wait: false, danger: false, zones: false, air: false, trails: false }, opened: {}, goto: null, auto: 'medium', ready: false,
  set: (p) => set(p), layer: (id) => set((s) => ({ layers: { ...s.layers, [id]: !s.layers[id] } })), fly: (to) => set({ goto: { ...to, n: ++n }, mode: 'orbit' }),
}));
interface ScenePrefs { quality: QualityChoice; views: SavedView[]; map: boolean; set(p: Partial<ScenePrefs>): void }
export const useScenePrefs = create<ScenePrefs>()(persist((set) => ({ quality: 'auto', views: [], map: true, set: (p) => set(p) }), { name: 'meridian-3d' }));
/** The camera now, in site axes. Written every frame, so it is not React state. */
export const camNow: { cam: Cam; heading: number; listeners: Set<() => void> } = { cam: [0, 0, 0, 0, 0, 0], heading: 0, listeners: new Set() };
/** The 3D world while it is on the screen, for the hands-on stations. */
export const sceneNow: { world: World | null } = { world: null };
