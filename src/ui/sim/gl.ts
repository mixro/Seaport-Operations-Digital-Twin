import { VIEWPOINTS } from '@/seed/site';
import type { Cam } from '@/store/scene';

let glOk: boolean | undefined;
/** Can this browser draw 3D? Asked once, and the test context is given back. */
export const hasGl = () => { if (glOk === undefined) { const g = document.createElement('canvas').getContext('webgl2'); glOk = !!g; g?.getExtension('WEBGL_lose_context')?.loseContext(); } return glOk; };
export const camOf = (id: string): Cam => { const v = VIEWPOINTS.find((q) => q.id === id) ?? VIEWPOINTS[0]!; return [...v.from, ...v.to]; };
