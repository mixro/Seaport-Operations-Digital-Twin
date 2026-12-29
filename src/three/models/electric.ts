import { BufferAttribute, BufferGeometry, Color, CatmullRomCurve3, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, NormalBlending, Points, ShaderMaterial, SphereGeometry, TubeGeometry, Vector3 } from 'three';
import type { PowerView } from '@/engine/modules/power';
import { CABLES, MAST_FEED, SHORE, SS, SUB_AT, type ShoreId } from '@/seed/power';
import { BUOYS, BREAKWATERS, LEADING, MASTS, QUAY as Q, STS } from '@/seed/site';
import { Builder } from '../builder';
import { bakeLamps, MAT, portMaterial, shared } from '../materials';
import { DIM, type Fleet, type Hull } from './ships';
import type { Net } from './plant';

/** Top of the funnel: metres forward of the middle, to the left, and above the keel. */
const FUNNEL: Partial<Record<Hull, [number, number, number]>> = { large: [-95, 0, 30], medium: [-84, 0, 26], feeder: [-63, 0, 15], bulk: [-104, 0, 18], tanker: [-83, 0, 17], car: [-70, 9, 13], general: [-60, 0, 13], cruise: [-70, 0, 27] };
const STACKS = [-206, -190, -174], PUFFS = 26, SOURCES = 28, SPS = Object.keys(SHORE) as ShoreId[];
/** Colours of the power layer. The same meaning as on the page of the power system. */
export const FEED = { grid: '#f2cf3a', gen: '#ff7a1c', dead: '#77838a', bad: '#ff3b2a' } as const;
type Feed = keyof typeof FEED;

/** Substations, shore connections, lamps and engine smoke. All of them only show what the power module says. */
export class Electric {
  group = new Group(); private lit = ''; private litAt = 0; private lampMat = new MeshBasicMaterial({ toneMapped: false }); private lamps = new InstancedMesh(new SphereGeometry(0.75, 10, 8), this.lampMat, SS.length + SPS.length); private smoke: Points; private units = new Map<ShoreId, { box: Mesh; cable: Mesh; key: string }>(); private key = ''; private cableMat = { off: portMaterial({ roughness: 0.7, vertexColors: false, color: '#2a2f33', key: 'cb' }), on: portMaterial({ roughness: 0.5, vertexColors: false, color: '#e07b1c', emissive: '#7a3300', key: 'cb' }) };
  constructor() {
    this.group.name = 'electric'; const b = new Builder(), kiosk = (x: number, y: number, w: number, d: number, h: number, c: string) => { b.box('#a7aba8', x, y, Q, w + 2, d + 2, 0.25).box(c, x, y, Q + 0.25, w, d, h).box('#66727a', x, y, Q + 0.25 + h, w + 0.8, d + 0.8, 0.4); for (let i = 0; i < 3; i++) b.box('#5a666d', x - w / 3 + (i * w) / 3, y - d / 2 - 0.06, Q + 0.4, w / 4.2, 0.14, h - 0.9); b.box('#f2cf3a', x + w / 2 + 0.07, y, Q + 1.9, 0.12, 1, 1); };
    const m = new Matrix4(); SS.forEach((id, i) => { const [x, y] = SUB_AT[id]; kiosk(x, y, 11, 5, 3.6, '#cfd6cf'); this.lamps.setMatrixAt(i, m.makeTranslation(x, Q + 5.2, -y)); });
    SPS.forEach((id, i) => { const [x, y] = HOUSE[id]; kiosk(x, y, 18, 7, 5, '#d8dde0'); for (let k = 0; k < 4; k++) b.cyl('#8b969b', x - 6 + k * 4, y, Q + 5.6, 1.1, 0.7, 12); this.lamps.setMatrixAt(SS.length + i, m.makeTranslation(x, Q + 7.4, -y)); });
    for (const x of STACKS) b.cyl('#6c7479', x, 586, Q + 9.4, 0.8, 5, 12);
    const st = new Mesh(b.build(), MAT.paint); st.castShadow = st.receiveShadow = true; this.group.add(st, this.lamps); this.lamps.frustumCulled = false;
    const u = new Builder().box('#e07b1c', 0, 0, 0, 7, 2.4, 2.6).box('#33383b', 0, 0, 2.6, 6, 1.6, 0.5).cyl('#33383b', -2, 0, 2.8, 0.9, 0.9, 12).build(); for (const id of SPS) { const box = new Mesh(u, MAT.paint), cable = new Mesh(new BufferGeometry(), this.cableMat.off); box.castShadow = true; box.visible = cable.visible = false; this.units.set(id, { box, cable, key: '' }); this.group.add(box, cable); }
    this.smoke = smoke(); this.group.add(this.smoke);
  }
  /** Things that change with the state, not with every picture. Returns true when the shadow must be drawn again. */
  update(v: PowerView, light: number[], fleet: Fleet, lights: Points, nets: Map<string, Net>, tide: number): boolean {
    let moved = false; const key = JSON.stringify([v.on, v.feed, v.rescue, v.fed, v.passed, v.sw, v.lock]);
    if (key !== this.key) {
      this.key = key; const tint = lights.geometry.getAttribute('tint') as BufferAttribute, put = (i: number, on: boolean, c: string) => { C.set(on ? c : '#000000'); tint.setXYZ(i, C.r, C.g, C.b); };
      const n0 = MASTS.length + BUOYS.length + BREAKWATERS.length + 1 + LEADING.length; for (let i = 0; i < STS.count; i++) for (const k of [1, 2]) put(n0 + i * 3 + k, !!v.on[`${i < 3 ? 'SS-3' : 'SS-4'}.normal`], '#fff0d0'); tint.needsUpdate = true;
      shared.uPower.value = v.on['SS-6.normal'] ? 1 : v.on['SS-6.short'] ? 0.3 : 0; shared.uCity.value = v.feed[0] || v.feed[1] ? 1 : 0;
      SS.forEach((id, i) => this.lamps.setColorAt(i, C.set(!v.fed[id] ? '#ff2f22' : v.fed[id] === 'G' ? '#ffa21c' : '#37e07a'))); this.wires(v, nets);
    }
    // The light of each mast in steps of an eighth, so that the ground map is not made too often.
    const lit = MASTS.map((_, i) => (v.on[`${MAST_FEED[i]!.sub}.${MAST_FEED[i]!.cls}`] ? Math.round((light[i] ?? 100) / 12.5) / 8 : 0)), sum = lit.join(), now = performance.now();
    if (sum !== this.lit && now - this.litAt > 400) { this.lit = sum; this.litAt = now; bakeLamps((i) => lit[i]!); const tint = lights.geometry.getAttribute('tint') as BufferAttribute; lit.forEach((k, i) => { C.set('#ffe2b0').multiplyScalar(k ? 0.25 + 0.75 * k : 0); tint.setXYZ(i, C.r, C.g, C.b); }); tint.needsUpdate = true; }
    SPS.forEach((id, i) => {
      const h = v.shore[id], u = this.units.get(id)!, it = h.call ? fleet.items.get(fleet.view?.calls.find((c) => c.id === h.call)?.ship ?? '') : undefined, show = !!it && !!h.done.cable; this.lamps.setColorAt(SS.length + i, C.set(h.stop ? '#ff2f22' : h.done.close ? '#37e07a' : h.call ? '#ffa21c' : '#5d6b73'));
      if (u.box.visible !== show) moved = true; u.box.visible = u.cable.visible = show; if (!it || !show) return; const d = DIM[it.kind], x = it.now.x + Math.sin(it.now.psi) * d.L * -0.3, side = it.now.y + d.B / 2, top = tide - it.now.T + d.D - (it.kind === 'cruise' ? 11 : 3), k = [x.toFixed(1), top.toFixed(1), side.toFixed(1), h.done.close].join();
      if (k !== u.key) { u.key = k; u.box.position.set(x, Q, -2.4); u.cable.geometry.dispose(); const n = SHORE[id].cables; u.cable.geometry = bundle(n, [x, Q + 3.2, -2.4], [x + 3, top, -side]); u.cable.material = h.done.close ? this.cableMat.on : this.cableMat.off; moved = true; }
    });
    this.lamps.instanceColor!.needsUpdate = true; this.puffs(v, fleet); return moved;
  }
  private wires(v: PowerView, nets: Map<string, Net>) {
    const n = nets.get('power')?.lines; if (!n) return; const set = (id: string, f: Feed, load: number) => { const l = n.get(id); if (!l) return; l.color.value.set(FEED[f]); l.live.value = 1; l.flow.value = f === 'dead' ? 0 : f === 'bad' ? 0.0011 : Math.sign(load || 1) * Math.min(1, 0.12 + Math.abs(load) / 14); l.kind.value = f === 'gen' ? 1 : f === 'bad' ? 2 : f === 'dead' ? 3 : 0; };
    set('HV-A', v.feed[0] ? 'grid' : 'dead', v.tx[0]! || 0.2); set('HV-B', v.feed[1] ? 'grid' : 'dead', v.tx[1]! || 0.2); const g = v.sw['Q-GEN'] && v.gens.some((x) => x.state === 'on'); set('HV-G', g ? 'gen' : 'dead', 3); set('HV-S', v.feed[0] || v.feed[1] ? 'grid' : 'dead', 2);
    CABLES.forEach((id, i) => { if (v.passed.includes(id)) { set(id, 'bad', 0); return; } const a = SS[i - 1], b = SS[i], fa = a ? v.side[a] === 'A' && v.fed[a] && v.sw[`Q-${i + 1}A`] : v.sw['Q-1A'] && v.volt[0], fb = b ? v.side[b] === 'B' && v.fed[b] && v.sw[`Q-${i + 1}B`] : v.sw['Q-7B'] && v.volt[1], o = fa ? (a ? v.fed[a] : v.alive[0] && v.sw['Q-IN1'] ? 'T1' : v.sw['Q-GEN'] ? 'G' : 'T2') : fb ? (b ? v.fed[b] : v.alive[1] && v.sw['Q-IN2'] ? 'T2' : v.sw['Q-GEN'] ? 'G' : 'T1') : null; set(id, !o ? 'dead' : o === 'G' ? 'gen' : 'grid', (fa ? 1 : -1) * Math.max(0.3, v.cab[i]!)); });
    for (const [id, s] of [['SP-L1', 'SS-4'], ['SP-L2', 'SS-5'], ['HV-L', 'SS-1']] as const) set(id, !v.fed[s] ? 'dead' : v.fed[s] === 'G' ? 'gen' : 'grid', 1);
  }
  /** Engines that run make smoke: ships on their own power and the diesel generators. */
  private puffs(v: PowerView, fleet: Fleet) {
    const p = this.smoke.geometry.getAttribute('position') as BufferAttribute, s = this.smoke.geometry.getAttribute('strength') as BufferAttribute; let n = 0; const add = (x: number, y: number, z: number, k: number, r: number) => { if (n >= SOURCES) return; for (let i = 0; i < PUFFS; i++) { const j = n * PUFFS + i; p.setXYZ(j, x, y, z); s.setXY(j, k, r); } n++; };
    v.gens.forEach((g, i) => { if (g.state === 'start' || g.state === 'ready' || g.state === 'on' || g.state === 'cool') add(STACKS[i]!, Q + 14.6, -586, g.state === 'start' ? 0.75 : g.state === 'on' ? 0.55 : 0.3, 3); });
    for (const it of fleet.items.values()) { const f = FUNNEL[it.kind]; if (!f || !it.row || it.row.dead) continue; const c = fleet.view?.calls.find((x) => x.ship === it.id && x.status !== 'departed'), way = c ? v.ships[c.id] : 'own'; if (way === 'shore' || way === 'dark') continue; V.set(f[0], f[2] + DIM[it.kind].D, -f[1]).applyQuaternion(it.node.quaternion).add(it.node.position); add(V.x, V.y, V.z, it.now.u > 0.5 ? 0.5 : 0.34, it.kind === 'cruise' || it.kind === 'large' ? 7 : 4.5); }
    this.smoke.geometry.setDrawRange(0, n * PUFFS); p.needsUpdate = s.needsUpdate = true;
  }
  /** Pixels for one metre at one metre distance, for the size of the smoke. */
  height(h: number) { (this.smoke.material as ShaderMaterial).uniforms.uH!.value = h; }
  dispose() { this.lamps.dispose(); }
}
/** Where the converter houses of the two shore connections stand. */
export const HOUSE: Record<ShoreId, [number, number]> = { 'SP-C': [936, 72], 'SP-P': [1430, 118] };
function bundle(n: number, a: [number, number, number], b: [number, number, number]) {
  const parts = Array.from({ length: n }, (_, i) => { const o = (i - (n - 1) / 2) * 0.9; return new TubeGeometry(new CatmullRomCurve3([new Vector3(a[0] + o, a[1], a[2]), new Vector3(a[0] + o + (b[0] - a[0]) * 0.2, (a[1] + b[1]) / 2 + 1.5, a[2] + (b[2] - a[2]) * 0.35), new Vector3(b[0] + o, b[1], b[2] - 0.2)]), 14, 0.24, 6).toNonIndexed(); });
  const g = new BufferGeometry(); for (const k of ['position', 'normal'] as const) { const l = parts.map((x) => x.getAttribute(k).array as Float32Array), out = new Float32Array(l.reduce((s, x) => s + x.length, 0)); let q = 0; for (const x of l) { out.set(x, q); q += x.length; } g.setAttribute(k, new BufferAttribute(out, 3)); } for (const x of parts) x.dispose(); return g;
}
function smoke() {
  const n = PUFFS * SOURCES, g = new BufferGeometry(), age = new Float32Array(n * 2); for (let i = 0; i < n; i++) { age[i * 2] = (i % PUFFS) / PUFFS; age[i * 2 + 1] = ((i * 7919) % 97) / 97; }
  g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('strength', new BufferAttribute(new Float32Array(n * 2), 2)); g.setAttribute('age', new BufferAttribute(age, 2));
  const m = new ShaderMaterial({ transparent: true, depthWrite: false, blending: NormalBlending, uniforms: { uTime: shared.uTime, uWind: shared.uWind, uWindV: shared.uWindV, uNight: shared.uNight, uFogD: shared.uFogD, uFogCol: shared.uFogCol, uUnder: shared.uUnder, uH: { value: 900 } },
    vertexShader: `attribute vec2 strength, age; uniform float uTime,uWindV,uH,uFogD,uUnder; uniform vec2 uWind; varying float vA,vF;
      void main(){ float a=fract(age.x+uTime*0.085+age.y*0.03), s=a*11.0; float r=strength.y*(0.35+2.6*a); vec3 q=position; q.xz+=uWind*uWindV*0.75*s+vec2(sin(age.y*40.0+s*0.7),cos(age.y*63.0+s*0.6))*r*0.35; q.y+=(16.0/(1.0+uWindV*0.22))*(1.0-exp(-s*0.35))+s*0.5;
      vec4 v=modelViewMatrix*vec4(q,1.0); float d=length(v.xyz); vF=1.0-exp(-pow(d*uFogD,2.0)); vA=strength.x*smoothstep(0.0,0.05,a)*pow(1.0-a,1.6)*(1.0-uUnder); gl_Position=projectionMatrix*v; gl_PointSize=min(r*uH*2.0/d,420.0); }`,
    fragmentShader: 'uniform float uNight; uniform vec3 uFogCol; varying float vA,vF; void main(){ float d=length(gl_PointCoord-0.5)*2.0; float a=smoothstep(1.0,0.15,d)*vA; if(a<0.004) discard; gl_FragColor=vec4(mix(mix(vec3(0.17,0.17,0.18),vec3(0.05),uNight),uFogCol,vF),a);\n#include <colorspace_fragment>\n}' });
  const p = new Points(g, m); p.frustumCulled = false; p.renderOrder = 7; p.name = 'smoke'; return p;
}
const C = new Color(), V = new Vector3();
