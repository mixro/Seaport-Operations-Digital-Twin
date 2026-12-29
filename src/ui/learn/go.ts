import type { NavigateFunction } from 'react-router';
import { ASSETS } from '@/seed/assets';
import { VIEWPOINTS } from '@/seed/site';
import { useScene } from '@/store/scene';

let turn = 0;
/** Opens the 3D port, flies to a viewpoint or an object, and marks the object. */
export function show3d(nav: NavigateFunction, view: string) {
  const place = VIEWPOINTS.find((v) => v.id === view), n = ++turn, here = location.pathname === '/port3d', asset = place ? undefined : view;
  const fly = () => { if (n !== turn || location.pathname !== '/port3d') return; useScene.getState().set({ selected: asset ?? null }); useScene.getState().fly(place ? { cam: [...place.from, ...place.to] } : { asset }); };
  if (here && useScene.getState().ready) { fly(); return; } void nav(`/port3d${place ? `?view=${view}` : `?select=${view}`}`);
  const stop = Date.now() + 40_000, wait = () => { if (n !== turn) return; if (useScene.getState().ready && location.pathname === '/port3d') setTimeout(fly, 400); else if (Date.now() < stop) setTimeout(wait, 250); }; setTimeout(wait, 500);
}
export const known3d = (view: string) => VIEWPOINTS.some((v) => v.id === view) || ASSETS.has(view) || /^(SHIP|TUG|PILOT|RTG|TT|TRK)-\d+$/.test(view);
