import { BufferAttribute, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three';
import { shared } from '../materials';

const NOISE = 'float h2(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);} float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);} float fb(vec2 p){return n2(p)*0.55+n2(p*2.3+7.0)*0.3+n2(p*5.1+3.0)*0.15;}';
function quads(max: number, attrs: [string, number][]) {
  const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [n, k] of attrs) { const a = new InstancedBufferAttribute(new Float32Array(max * k), k); a.setUsage(DynamicDrawUsage); g.setAttribute(n, a); } g.instanceCount = 0; return g;
}
const TAIL = 'float f=1.0-exp(-pow(vD*uFogD,2.0)); c=mix(c,uFogCol,f);\n gl_FragColor=vec4(c,a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

/** Soft balls that always face the camera: smoke, flames, water jets and gas clouds. */
export class Puffs {
  mesh: Mesh; n = 0; private g; private a; private c;
  constructor(readonly max = 1400) {
    this.g = quads(max, [['at', 4], ['tint', 4], ['glow', 1]]); this.a = this.g.getAttribute('at') as InstancedBufferAttribute; this.c = this.g.getAttribute('tint') as InstancedBufferAttribute;
    this.mesh = new Mesh(this.g, new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uFogD: shared.uFogD, uFogCol: shared.uFogCol, uSun: shared.uSun }, vertexShader: 'attribute vec4 at,tint; attribute float glow; varying vec2 vU; varying vec4 vC; varying float vD,vG,vS; void main(){ vU=position.xy; vC=tint; vG=glow; vS=at.x*0.13+at.z*0.07+at.w; vec4 v=viewMatrix*vec4(at.xyz,1.0); vD=length(v.xyz); v.xy+=position.xy*at.w; gl_Position=projectionMatrix*v; }', fragmentShader: `varying vec2 vU; varying vec4 vC; varying float vD,vG,vS; uniform float uFogD; uniform vec3 uFogCol,uSun; ${NOISE} void main(){ float r=length(vU); if(r>1.0) discard; float q=fb(vU*1.7+vS); float a=vC.a*smoothstep(1.0,0.25,r+(q-0.5)*0.9); if(a<0.01) discard; float day=0.12+0.88*smoothstep(-0.05,0.35,uSun.y); vec3 c=vC.rgb*(0.75+0.4*vU.y*0.6+0.3*q); c=mix(c*day,c*(1.4+1.2*q),vG); ${TAIL} }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; this.mesh.name = 'puffs';
  }
  add(x: number, y: number, z: number, size: number, r: number, g: number, b: number, a: number, glow = 0) { if (this.n >= this.max || a < 0.01) return; this.a.setXYZW(this.n, x, z, -y, size); this.c.setXYZW(this.n, r, g, b, a); (this.g.getAttribute('glow') as InstancedBufferAttribute).setX(this.n++, glow); }
  done() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) for (const k of ['at', 'tint', 'glow']) this.g.getAttribute(k).needsUpdate = true; this.n = 0; }
}
export type FilmKind = 'oil' | 'mud' | 'flood' | 'foam';
const KIND: Record<FilmKind, number> = { oil: 0, mud: 1, flood: 2, foam: 3 };
/** Thin layers that lie flat: oil and mud on the water, rain water on the yard. */
export class Films {
  mesh: Mesh; private n = 0; private g;
  constructor(readonly max = 1000) {
    this.g = quads(max, [['at', 4], ['info', 3]]);
    this.mesh = new Mesh(this.g, new ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -60, uniforms: { uFogD: shared.uFogD, uFogCol: shared.uFogCol, uSun: shared.uSun, uTime: shared.uTime, uHorizon: shared.uHorizon }, vertexShader: 'attribute vec4 at; attribute vec3 info; varying vec2 vU; varying vec3 vW,vI; varying float vD; void main(){ vU=position.xy; vI=info; vW=vec3(at.x+position.x*at.w,at.y,at.z-position.y*info.z); vec4 v=viewMatrix*vec4(vW,1.0); vD=length(v.xyz); gl_Position=projectionMatrix*v; }', fragmentShader: `varying vec2 vU; varying vec3 vW,vI; varying float vD; uniform float uFogD,uTime; uniform vec3 uFogCol,uSun,uHorizon; ${NOISE} void main(){ float day=0.10+0.90*smoothstep(-0.05,0.35,uSun.y); float n=fb(vW.xz*0.045+uTime*0.01),m=fb(vW.xz*0.3-uTime*0.02),r=length(vU); vec3 c; float a; float edge=smoothstep(1.0,0.45,r+(n-0.5)*0.8);
      if(vI.x<0.5){ float mm=vI.y; if(mm>0.1){ c=mix(vec3(0.028,0.018,0.012),uHorizon*0.25*day,0.18+0.2*m); a=0.9*edge; } else if(mm>0.0003){ float p=fract(n*3.0+m*0.6); c=mix(vec3(0.30,0.10,0.42),mix(vec3(0.10,0.42,0.50),vec3(0.62,0.48,0.12),smoothstep(0.35,0.8,p)),smoothstep(0.0,0.4,p))*day; a=0.42*edge; } else { c=vec3(0.62,0.68,0.72)*day; a=0.24*edge; } }
      else if(vI.x<1.5){ c=vec3(0.30,0.20,0.11)*day; a=vI.y*edge*(0.6+0.6*m); }
      else if(vI.x<2.5){ float lim=1.0-clamp(vI.y*5.5,0.0,0.85); float q=n*0.75+m*0.25; a=smoothstep(lim,lim+0.06,q)*0.82*smoothstep(1.0,0.9,max(abs(vU.x),abs(vU.y))); vec3 V=normalize(cameraPosition-vW); float F=0.12+0.88*pow(1.0-max(V.y,0.0),4.0); c=mix(vec3(0.10,0.12,0.12)*day,uHorizon,F); }
      else { c=vec3(0.90,0.92,0.90)*day*(0.8+0.3*m); a=vI.y*smoothstep(1.0,0.9,r+(m-0.5)*0.2); }
      if(a<0.01) discard; ${TAIL} }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.mesh.name = 'films';
  }
  /** `w` and `d` are half sizes. `v` is thickness in mm for oil, depth in m for a flood, and cover from 0 to 1 for the rest. */
  add(kind: FilmKind, x: number, y: number, z: number, w: number, d: number, v: number) { if (this.n >= this.max) return; (this.g.getAttribute('at') as InstancedBufferAttribute).setXYZW(this.n, x, z, -y, w); (this.g.getAttribute('info') as InstancedBufferAttribute).setXYZ(this.n++, KIND[kind], v, d); }
  done() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) for (const k of ['at', 'info']) this.g.getAttribute(k).needsUpdate = true; this.n = 0; }
}
