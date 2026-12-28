import { BoxGeometry, CanvasTexture, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, LinearMipmapLinearFilter, Matrix4, type Group, type Material } from 'three';
import { CONTAINER as C, YARD } from '@/seed/site';
import { yardAt } from '@/engine/terminal/slots';
import { SHIPPING_LINES } from '@/seed/lines';
import type { Box } from '@/engine/modules/yard';
import { portMaterial } from '../materials';

/** Letters of the line codes in rows, then the digits. The shader puts ten signs on each side, so each box shows its own number. */
function atlas() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512; const x = c.getContext('2d')!; x.fillStyle = '#000'; x.fillRect(0, 0, 512, 512); x.fillStyle = '#fff'; x.font = '700 46px "IBM Plex Mono", monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
  SHIPPING_LINES.forEach((l, r) => [...l.code].forEach((ch, i) => x.fillText(ch, i * 51.2 + 25.6, r * 51.2 + 27))); for (let i = 0; i < 10; i++) x.fillText(String(i), i * 51.2 + 25.6, 8 * 51.2 + 27);
  const t = new CanvasTexture(c); t.generateMipmaps = true; t.minFilter = LinearMipmapLinearFilter; t.anisotropy = 4; return t;
}
const PRE = `varying vec3 vL; varying vec3 vLN; varying vec4 vInfo; uniform sampler2D uAtlas; varying vec3 vSize;
 float dig(float n,float i){ return floor(mod(n/pow(10.0,5.0-i)+0.0001,10.0)); }
 float ch(vec2 q,float id,float line){ float i=floor(q.x*10.0); vec2 f=vec2(fract(q.x*10.0),q.y); vec2 cell=i<4.0?vec2(i,line):vec2(dig(id,i-4.0),8.0); return texture2D(uAtlas, vec2((cell.x+f.x)*0.1, 1.0-(cell.y+1.0-f.y)*0.1)).r; }
 float hh(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); } float hn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y); }`;
const CODE = `vec3 aN=abs(vLN); vec2 q=aN.z>0.5?vec2(vL.x*sign(vLN.z),vL.y):aN.x>0.5?vec2(-vL.z*sign(vLN.x),vL.y):vL.xz; vec2 hs=aN.z>0.5?vSize.xy*0.5:aN.x>0.5?vSize.zy*0.5:vSize.xz*0.5;
 float camD=distance(cameraPosition,vW); float fade=1.0-smoothstep(60.0,260.0,camD);
 vec2 e=hs-abs(q); float frame=1.0-smoothstep(0.10,0.16,min(e.x,e.y)); float corr=sin(q.x*22.0); float rib=(aN.y>0.5?0.05:0.13)*corr*(1.0-frame)*fade; diffuseColor.rgb*=1.0+rib-0.10*frame;
 float seed=vInfo.x; float dirt=hn(q*1.3+seed*0.37)*0.6+hn(q*7.0+seed)*0.4; diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*0.72+vec3(0.05,0.035,0.02),smoothstep(0.52,0.85,dirt)*0.75); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.24,0.11,0.06),smoothstep(0.80,0.93,hn(q*3.1+seed*1.7))*0.6);
 float tp=vInfo.z; if(aN.x>0.5&&vLN.x<0.0){ if(tp>0.5&&tp<1.5){ diffuseColor.rgb=vec3(0.80,0.82,0.82)*(0.9+0.1*frame); vec2 fq=q-vec2(0.0,0.35); float rr=length(fq); float bl=step(rr,0.62)*step(0.12,rr); float a=atan(fq.y,fq.x)+uTime*vInfo.w*9.0; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.12)+0.25*step(0.0,sin(a*4.0)),bl); if(q.y<-0.45) diffuseColor.rgb*=0.55; vec2 lm=q-vec2(0.85,0.95); if(length(lm)<0.11) totalGlow=vInfo.w>0.5?vec3(0.1,1.0,0.35)*1.6:vec3(1.0,0.25,0.1)*1.6; } else { diffuseColor.rgb*=1.0-0.35*step(abs(abs(q.x)-0.25),0.03)*fade-0.35*step(abs(q.x),0.012); } }
 if(aN.z>0.5||aN.x>0.5){ vec2 w=aN.z>0.5?vec2(2.6,0.34):vec2(1.3,0.17); vec2 o=vec2(hs.x-w.x-0.35,hs.y-w.y-0.3); vec2 l=(q-o)/w; if(l.x>0.0&&l.x<1.0&&l.y>0.0&&l.y<1.0){ float k=ch(l,vInfo.x,vInfo.y)*(1.0-smoothstep(45.0,140.0,camD)); float lum=dot(diffuseColor.rgb,vec3(0.3,0.6,0.1)); diffuseColor.rgb=mix(diffuseColor.rgb,lum>0.42?vec3(0.06):vec3(0.93),k); }
  if(tp>1.5&&tp<2.5){ vec2 dg=abs(q-vec2(-hs.x*0.4,0.0)); float s=dg.x+dg.y; if(s<0.42) diffuseColor.rgb=s>0.36?vec3(0.05):vec3(0.95,0.45,0.08); } }`;
const white = new Color(1, 1, 1), tmp = new Color(), M = new Matrix4();
const TYPE = { dry: 0, reefer: 1, dg: 2, oog: 3, empty: 4 };
/** What the drawing needs to know about a container. */
interface Look { id: number; line: number; type: Box['type'] }
const SIZE = { 20: C.l20, 40: C.l40 } as const;
export type BoxMats = Record<20 | 40, Material>;
export function boxMaterials(): BoxMats & { tex: CanvasTexture } {
  const tex = atlas(), make = (len: number) => {
    const mat = portMaterial({ vertexColors: false, dry: true, roughness: 0.62, metalness: 0.12, key: 'box', pre: 'vec3 totalGlow=vec3(0.0);\n' + PRE, colorCode: CODE, uniforms: { uAtlas: { value: tex } }, vertHead: 'attribute vec4 info; varying vec3 vL; varying vec3 vLN; varying vec4 vInfo; varying vec3 vSize;', vert: `vL=position; vLN=normal; vInfo=info; vSize=vec3(${len.toFixed(2)},${C.h.toFixed(2)},${C.w.toFixed(2)});` });
    mat.onBeforeCompile = ((o) => (s: Parameters<typeof o>[0], r: Parameters<typeof o>[1]) => { o.call(mat, s, r); s.fragmentShader = s.fragmentShader.replace('vec2 luv =', 'totalEmissiveRadiance += totalGlow*(0.4+uNight);\n vec2 luv ='); })(mat.onBeforeCompile);
    mat.customProgramCacheKey = () => 'box' + len; return mat;
  };
  return { 20: make(C.l20), 40: make(C.l40), tex };
}
/** All boxes of one length in one draw call. */
export class Pool {
  mesh: InstancedMesh; info: InstancedBufferAttribute; ids: number[] = []; index = new Map<number, number>();
  constructor(size: 20 | 40, readonly max: number, parent: Group, mats: BoxMats) {
    const g = new BoxGeometry(SIZE[size], C.h, C.w); g.deleteAttribute('uv'); this.info = new InstancedBufferAttribute(new Float32Array(max * 4), 4); this.info.setUsage(DynamicDrawUsage); g.setAttribute('info', this.info);
    this.mesh = new InstancedMesh(g, mats[size], max); this.mesh.instanceMatrix.setUsage(DynamicDrawUsage); this.mesh.count = 0; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.name = 'boxes-' + size; this.mesh.setColorAt(0, white); parent.add(this.mesh);
  }
  add(b: Look) { if (this.index.has(b.id)) return; const i = this.ids.length; if (i >= this.max) return; this.ids.push(b.id); this.index.set(b.id, i); this.mesh.count = i + 1; this.look(i, b); }
  look(i: number, b: Look) { tmp.set(b.type === 'reefer' ? '#dfe2e0' : SHIPPING_LINES[b.line]!.color); const n = Math.abs(b.id), v = 0.82 + ((n * 7919) % 100) / 280; tmp.multiplyScalar(v); this.mesh.setColorAt(i, tmp); this.mesh.instanceColor!.needsUpdate = true; this.info.setXYZW(i, b.id < 0 ? 100000 + ((n * 7919) % 899981) : n, b.line, TYPE[b.type], b.type === 'reefer' ? 1 : 0); this.info.needsUpdate = true; }
  place(id: number, x: number, y: number, z: number, turn = 0) { const i = this.index.get(id); if (i === undefined) return; M.makeRotationY(turn).setPosition(x, z + C.h / 2, -y); this.mesh.setMatrixAt(i, M); this.mesh.instanceMatrix.needsUpdate = true; }
  remove(id: number) { const i = this.index.get(id); if (i === undefined) return; const j = this.ids.length - 1, last = this.ids[j]!; if (i !== j) { this.mesh.getMatrixAt(j, M); this.mesh.setMatrixAt(i, M); this.mesh.getColorAt(j, tmp); this.mesh.setColorAt(i, tmp); for (let k = 0; k < 4; k++) this.info.array[i * 4 + k] = this.info.array[j * 4 + k]!; this.ids[i] = last; this.index.set(last, i); } this.ids.pop(); this.index.delete(id); this.mesh.count = j; this.mesh.instanceMatrix.needsUpdate = this.info.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true; }
  clear() { this.ids = []; this.index.clear(); this.mesh.count = 0; }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.dispose(); }
}
/** The containers in the yard and on the cranes, vehicles and trains. Those on ships belong to the ship, see cargo.ts. */
export class Containers {
  boxes = new Map<number, Box>(); mats = boxMaterials(); /** containers whose place changes with the thing that carries them */ riding = new Set<number>(); /** has to be told about containers on ships */ onShip: ((b: Box, on: boolean) => void) | null = null;
  private pools: Record<20 | 40, Pool>; private stack = new Map<string, number>(); private was = new Map<number, Box['at']>();
  constructor(parent: Group) { this.pools = { 20: new Pool(20, 14000, parent, this.mats), 40: new Pool(40, 14000, parent, this.mats) }; }
  load(list: Box[]) { this.pools[20].clear(); this.pools[40].clear(); this.boxes.clear(); this.riding.clear(); this.stack.clear(); this.was.clear(); for (const b of list) this.put(b); }
  put(b: Box) {
    const old = this.was.get(b.id), p = this.pools[b.size], at = b.at; if (old) this.leave(b, old, at[0] === 'ship'); this.boxes.set(b.id, b); this.was.set(b.id, at);
    if (at[0] === 'ship') { this.onShip?.(b, true); return; } p.add(b); if (at[0] !== 'yard') { this.riding.add(b.id); return; }
    const s = yardAt(at[1], at[2], at[3], at[4], b.size); p.place(b.id, s.x, s.y, s.z); this.stack.set(`${at[1]}.${at[2]}.${at[3]}.${at[4]}`, b.id);
  }
  private leave(b: Box, old: Box['at'], out: boolean) { if (old[0] === 'yard') { const k = `${old[1]}.${old[2]}.${old[3]}.${old[4]}`; if (this.stack.get(k) === b.id) this.stack.delete(k); } else if (old[0] === 'ship') this.onShip?.({ ...b, at: old }, false); this.riding.delete(b.id); if (out) this.pools[b.size].remove(b.id); }
  drop(id: number) { const b = this.boxes.get(id), old = this.was.get(id); if (!b || !old) return; this.leave(b, old, true); this.boxes.delete(id); this.was.delete(id); }
  ride(id: number, x: number, y: number, z: number, turn: number) { const b = this.boxes.get(id); if (b && this.riding.has(id)) this.pools[b.size].place(id, x, y, z, turn); }
  /** The container at a point of the yard, or null. */
  at(x: number, y: number, tier: number): Box | null {
    const col = Math.floor((x - YARD.x0) / YARD.dx), line = Math.floor((y - YARD.y0) / YARD.dy); if (col < 0 || col > 2 || line < 0 || line > 7) return null;
    const k = line * 3 + col, b = YARD.block(k), bay = Math.floor((x - b.x) / 6.5), row = Math.floor((y - b.y) / C.row); if (bay >= YARD.bays || row >= YARD.wide) return null;
    for (const q of [bay, bay - 1]) { const id = this.stack.get(`${k}.${q}.${row}.${tier}`), v = id === undefined ? undefined : this.boxes.get(id); if (v && (q === bay || v.size === 40)) return v; }
    return null;
  }
  /** Middle of a container, at its floor. Null while it is on a ship. */
  spot(id: number): { x: number; y: number; z: number; l: number } | null { const b = this.boxes.get(id); if (!b) return null; const i = this.pools[b.size].index.get(id); if (i === undefined) return null; this.pools[b.size].mesh.getMatrixAt(i, M); const e = M.elements; return { x: e[12], y: -e[14], z: e[13] - C.h / 2, l: SIZE[b.size] }; }
  dispose() { this.mats.tex.dispose(); }
}
