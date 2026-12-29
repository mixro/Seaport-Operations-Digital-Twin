import { BufferAttribute, BufferGeometry, Color, Group, InstancedMesh, LineSegments, Matrix4, MeshBasicMaterial, ShaderMaterial, Quaternion, Vector3 } from 'three';
import { Builder } from './builder';
import { shared } from './materials';

/** Rain streaks in a box that moves with the camera. */
export function createRain(n: number) {
  const p = new Float32Array(n * 6), e = new Float32Array(n * 2); let s = 3; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) { const a = [r(), r(), r()]; p.set([...a, ...a], i * 6); e[i * 2 + 1] = 1; }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(p, 3)); g.setAttribute('end', new BufferAttribute(e, 1));
  const m = new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: shared.uTime, uWind: shared.uWind, uWindV: shared.uWindV, uRain: { value: 0 }, uNight: shared.uNight },
    vertexShader: 'attribute float end; uniform float uTime,uWindV,uRain; uniform vec2 uWind; varying float a; void main(){ vec3 v=vec3(uWind.x*uWindV,-9.0,uWind.y*uWindV); vec3 b=vec3(46.0,30.0,46.0); vec3 q=position*b+v*uTime*1.0-cameraPosition; q=mod(q,b)-b*0.5; q+=cameraPosition-v*end*0.075; a=step(fract(position.x*91.7),clamp(uRain/18.0,0.0,1.0))*(0.16+0.16*end); gl_Position=projectionMatrix*viewMatrix*vec4(q,1.0); }',
    fragmentShader: 'uniform float uNight; varying float a; void main(){ if(a<0.01) discard; gl_FragColor=vec4(vec3(mix(0.82,0.45,uNight)),a); }' });
  const l = new LineSegments(g, m); l.frustumCulled = false; l.name = 'rain'; l.renderOrder = 9; return l;
}
const M = new Matrix4(), Q = new Quaternion(), P = new Vector3(), S = new Vector3(), UP = new Vector3(0, 1, 0);
/** Arrows that point where the wind blows and where the current runs. Their length follows the speed. */
export class Arrows {
  group = new Group(); private wind: InstancedMesh; private sea: InstancedMesh; private wp: [number, number][] = []; private cp: [number, number][] = [];
  constructor() {
    for (let x = -1300; x <= 2100; x += 340) for (let y = -900; y <= 500; y += 350) this.wp.push([x, y]); for (let y = -2100; y > -10400; y -= 700) for (const x of [-250, 400, 1050]) this.cp.push([x, y]);
    const geo = () => new Builder().box('#ffffff', 0, 0, -0.5, 6, 0.9, 1).quad([3, -2.6, 0], [8, 0, 0], [3, 2.6, 0], [3, 0, 0], '#ffffff').quad([3, 2.6, 0], [8, 0, 0], [3, -2.6, 0], [3, 0, 0], '#ffffff').build();
    this.wind = new InstancedMesh(geo(), new MeshBasicMaterial({ color: new Color('#ffb84a'), depthTest: false, transparent: true, opacity: 0.9 }), this.wp.length); this.sea = new InstancedMesh(geo(), new MeshBasicMaterial({ color: new Color('#8ff0ff'), depthTest: false, transparent: true, opacity: 0.9 }), this.cp.length);
    for (const m of [this.wind, this.sea]) { m.frustumCulled = false; m.renderOrder = 7; this.group.add(m); } this.group.name = 'arrows'; this.group.visible = false;
  }
  update(windTo: number, wind: number, current: number, tide: number) {
    Q.setFromAxisAngle(UP, windTo); const w = 4 + wind * 0.9; this.wp.forEach(([x, y], i) => this.wind.setMatrixAt(i, M.compose(P.set(x, 95, -y), Q, S.set(w, 5, 5)))); this.wind.instanceMatrix.needsUpdate = true;
    Q.setFromAxisAngle(UP, current >= 0 ? 0 : Math.PI); const c = Math.abs(current) * 28; this.cp.forEach(([x, y], i) => this.sea.setMatrixAt(i, M.compose(P.set(x, tide + 3, -y), Q, S.set(c, 9, 9)))); this.sea.instanceMatrix.needsUpdate = true;
  }
}
