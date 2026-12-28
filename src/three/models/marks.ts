import { Group, InstancedMesh, Matrix4, Euler, Quaternion, Vector3 } from 'three';
import { BUOYS, type Buoy } from '@/seed/site';
import { Builder } from '../builder';
import { MAT } from '../materials';
import { waveHeight } from '../water';

/** Buoys drawn to the IALA system: colour, topmark and light agree with the type. Origin is the waterline. */
function shape(type: Buoy['type']) {
  const b = new Builder(); const [a, c, d] = type === 'port' ? ['#c0261c', '#c0261c', '#c0261c'] : type === 'starboard' ? ['#1c8a4b', '#1c8a4b', '#1c8a4b'] : type === 'safe' ? ['#c0261c', '#f2f2ee', '#c0261c'] : type === 'isolated' ? ['#17191a', '#c0261c', '#17191a'] : type === 'cardinal' ? ['#17191a', '#17191a', '#e8bf1c'] : ['#e8bf1c', '#e8bf1c', '#e8bf1c'];
  b.cyl('#4b4f46', 0, 0, -3, 0.35, 2.2, 10).cyl(a, 0, 0, -0.8, 1.5, 1.8, 20, 1.5);
  if (type === 'safe') for (let i = 0; i < 8; i++) { const w = (i / 8) * 6.283; b.box(i % 2 ? '#c0261c' : '#f2f2ee', Math.cos(w) * 0.55, Math.sin(w) * 0.55, 1, 0.42, 0.42, 4); }
  else for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { b.beam(c, [x * 0.95, y * 0.95, 1], [x * 0.5, y * 0.5, 3.2], 0.16).beam(d, [x * 0.5, y * 0.5, 3.2], [x * 0.28, y * 0.28, 5], 0.14); }
  if (type !== 'safe') { b.box(c, 0, 0, 1.3, 1.1, 1.1, 1.5).box(d, 0, 0, 3.1, 0.9, 0.9, 1.2); }
  b.cyl('#dfe6e8', 0, 0, 5, 0.22, 0.45, 10);
  const top = 5.7; if (type === 'port') b.cyl(d, 0, 0, top, 0.5, 0.9, 14); else if (type === 'starboard') b.cyl(d, 0, 0, top, 0.6, 1, 14, 0); else if (type === 'special') b.beam(d, [-0.5, 0, top], [0.5, 0, top + 1], 0.16).beam(d, [0.5, 0, top], [-0.5, 0, top + 1], 0.16);
  else if (type === 'cardinal') for (const o of [0, 0.95]) b.cyl('#17191a', 0, 0, top + o, 0.02, 0.8, 12, 0.5); // both points down: safe water is to the south
  else for (const o of type === 'isolated' ? [0, 0.85] : [0]) { const k = type === 'isolated' ? '#17191a' : '#c0261c'; b.cyl(k, 0, 0, top + o, 0.2, 0.2, 12, 0.4).cyl(k, 0, 0, top + o + 0.2, 0.4, 0.2, 12, 0.4).cyl(k, 0, 0, top + o + 0.4, 0.4, 0.2, 12, 0.18); }
  return b.build();
}
const M = new Matrix4(), Q = new Quaternion(), E = new Euler(), P = new Vector3(), ONE = new Vector3(1, 1, 1);
export class Marks {
  group = new Group(); private sets: { mesh: InstancedMesh; list: Buoy[] }[] = [];
  constructor() { this.group.name = 'buoys'; for (const type of ['port', 'starboard', 'safe', 'isolated', 'special', 'cardinal'] as const) { const list = BUOYS.filter((b) => b.type === type), mesh = new InstancedMesh(shape(type), MAT.paint, list.length); mesh.frustumCulled = false; mesh.name = 'buoy-' + type; this.sets.push({ mesh, list }); this.group.add(mesh); } }
  update(t: number, tide: number, hs: number) {
    for (const s of this.sets) { s.list.forEach((b, i) => { const z = waveHeight(b.x, b.y, t, hs, 0), e = waveHeight(b.x + 4, b.y, t, hs, 0), n = waveHeight(b.x, b.y + 4, t, hs, 0); E.set((z - n) / 5, 0, (e - z) / 5); s.mesh.setMatrixAt(i, M.compose(P.set(b.x, tide + z, -b.y), Q.setFromEuler(E), ONE)); }); s.mesh.instanceMatrix.needsUpdate = true; }
  }
}
