import { BoxGeometry, CanvasTexture, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, LinearMipmapLinearFilter, Matrix4, type Group } from 'three';
import { CONTAINER as C, QUAY, YARD } from '@/seed/site';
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
/** All boxes of one length in one draw call. */
class Pool {
  mesh: InstancedMesh; info: InstancedBufferAttribute; ids: number[] = []; index = new Map<number, number>();
  constructor(len: number, max: number, parent: Group, tex: CanvasTexture) {
    const g = new BoxGeometry(len, C.h, C.w); g.deleteAttribute('uv'); const n = g.getAttribute('position').count; const col = new Float32Array(n * 3).fill(1); g.setAttribute('color', new InstancedBufferAttribute(col, 3)); (g.getAttribute('color') as InstancedBufferAttribute & { isInstancedBufferAttribute?: boolean });
    const mat = portMaterial({ vertexColors: false, roughness: 0.62, metalness: 0.12, key: 'box', pre: 'vec3 totalGlow=vec3(0.0);\n' + PRE, colorCode: CODE, uniforms: { uAtlas: { value: tex } }, vertHead: 'attribute vec4 info; varying vec3 vL; varying vec3 vLN; varying vec4 vInfo; varying vec3 vSize;', vert: `vL=position; vLN=normal; vInfo=info; vSize=vec3(${len.toFixed(2)},${C.h.toFixed(2)},${C.w.toFixed(2)});` });
    mat.onBeforeCompile = ((o) => (s: Parameters<typeof o>[0], r: Parameters<typeof o>[1]) => { o.call(mat, s, r); s.fragmentShader = s.fragmentShader.replace('vec2 luv =', 'totalEmissiveRadiance += totalGlow*(0.4+uNight);\n vec2 luv ='); })(mat.onBeforeCompile);
    g.deleteAttribute('color'); this.info = new InstancedBufferAttribute(new Float32Array(max * 4), 4); this.info.setUsage(DynamicDrawUsage); g.setAttribute('info', this.info);
    mat.customProgramCacheKey = () => 'box' + len;
    this.mesh = new InstancedMesh(g, mat, max); this.mesh.instanceMatrix.setUsage(DynamicDrawUsage); this.mesh.count = 0; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.name = 'boxes-' + Math.round(len); for (let i = 0; i < max; i++) if (i === 0) this.mesh.setColorAt(i, white); parent.add(this.mesh);
  }
  add(b: Box) { const i = this.ids.length; if (i >= this.mesh.instanceMatrix.count) return -1; this.ids.push(b.id); this.index.set(b.id, i); this.mesh.count = this.ids.length; this.look(i, b); return i; }
  look(i: number, b: Box) { tmp.set(b.type === 'reefer' ? '#dfe2e0' : SHIPPING_LINES[b.line]!.color); const v = 0.82 + ((b.id * 7919) % 100) / 280; tmp.multiplyScalar(v); this.mesh.setColorAt(i, tmp); this.mesh.instanceColor!.needsUpdate = true; this.info.setXYZW(i, b.id, b.line, TYPE[b.type], b.type === 'reefer' ? 1 : 0); this.info.needsUpdate = true; }
  place(id: number, x: number, y: number, z: number, turn = 0) { const i = this.index.get(id); if (i === undefined) return; M.makeRotationY(turn).setPosition(x, z + C.h / 2, -y); this.mesh.setMatrixAt(i, M); this.mesh.instanceMatrix.needsUpdate = true; }
  remove(id: number) { const i = this.index.get(id); if (i === undefined) return; const j = this.ids.length - 1, last = this.ids[j]!; if (i !== j) { this.mesh.getMatrixAt(j, M); this.mesh.setMatrixAt(i, M); this.mesh.getColorAt(j, tmp); this.mesh.setColorAt(i, tmp); for (let k = 0; k < 4; k++) this.info.array[i * 4 + k] = this.info.array[j * 4 + k]!; this.ids[i] = last; this.index.set(last, i); } this.ids.pop(); this.index.delete(id); this.mesh.count = j; this.mesh.instanceMatrix.needsUpdate = this.info.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true; }
}
export function yardSpot(block: number, bay: number, row: number, tier: number, size: number) { const b = YARD.block(block); return { x: b.x + (bay + (size === 40 ? 1 : 0.5)) * 6.5, y: b.y + (row + 0.5) * C.row, z: QUAY + 0.1 + tier * C.h }; }
export class Containers {
  p20: Pool; p40: Pool; boxes = new Map<number, Box>(); private stack = new Map<string, number>();
  private tex: CanvasTexture;
  constructor(parent: Group) { const t = this.tex = atlas(); this.p20 = new Pool(C.l20, 14000, parent, t); this.p40 = new Pool(C.l40, 14000, parent, t); }
  load(list: Box[]) { for (const b of list) this.add(b); }
  add(b: Box) { this.boxes.set(b.id, b); const p = b.size === 40 ? this.p40 : this.p20; p.add(b); const [, k, bay, row, tier] = b.at; const s = yardSpot(k, bay, row, tier, b.size); p.place(b.id, s.x, s.y, s.z); this.stack.set(`${k}.${bay}.${row}.${tier}`, b.id); }
  /** The container at a point of the yard, or null. */
  at(x: number, y: number, tier: number): Box | null {
    const col = Math.floor((x - YARD.x0) / YARD.dx), line = Math.floor((y - YARD.y0) / YARD.dy); if (col < 0 || col > 2 || line < 0 || line > 7) return null;
    const k = line * 3 + col, b = YARD.block(k), bay = Math.floor((x - b.x) / 6.5), row = Math.floor((y - b.y) / C.row); if (bay >= YARD.bays || row >= YARD.wide) return null;
    for (const q of [bay, bay - 1]) { const id = this.stack.get(`${k}.${q}.${row}.${tier}`), v = id === undefined ? undefined : this.boxes.get(id); if (v && (q === bay || v.size === 40)) return v; }
    return null;
  }
  spot(id: number) { const b = this.boxes.get(id); if (!b) return null; const [, k, bay, row, tier] = b.at; return { ...yardSpot(k, bay, row, tier, b.size), l: b.size === 40 ? C.l40 : C.l20 }; }
  dispose() { this.tex.dispose(); }
}
