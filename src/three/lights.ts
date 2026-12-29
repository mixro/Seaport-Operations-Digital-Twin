import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Points, ShaderMaterial } from 'three';
import { BREAKWATERS, BUOYS, LEADING, LIGHTHOUSE, MASTS, QUAY, STS } from '@/seed/site';
import { groundLevel } from '@/seed/seabed';
import { shared } from './materials';

/** Every lamp in one draw call. The flash rhythm is worked out in the shader. */
export interface Lamp { at: [number, number, number]; color: string; size: number; /** 0 = lit whenever lamps are on, 1 = navigation light */ nav?: boolean; period?: number; flashes?: number; long?: boolean; offset?: number }
export function lampList(): Lamp[] {
  const C = { red: '#ff2a1a', green: '#19ff6a', white: '#fff4dc', yellow: '#ffc21a' };
  return [
    ...MASTS.map(([x, y]): Lamp => ({ at: [x, y, QUAY + 32], color: '#ffe2b0', size: 6 })),
    ...BUOYS.map((b): Lamp => ({ at: [b.x, b.y, 7.2], color: C[b.light.color], size: 5, nav: true, period: b.light.period, flashes: b.light.flashes, long: !!b.light.long, offset: b.light.offset })),
    ...BREAKWATERS.map((b): Lamp => { const h = b.line.at(-1)!; return { at: [h[0], h[1], 19], color: C[b.head], size: 9, nav: true, period: 5, flashes: 1, offset: 0 }; }),
    { at: [LIGHTHOUSE.x, LIGHTHOUSE.y, QUAY + LIGHTHOUSE.h], color: C.white, size: 26, nav: true, period: LIGHTHOUSE.period, flashes: LIGHTHOUSE.flashes },
    ...LEADING.map((l): Lamp => ({ at: [l.x, l.y - 3, groundLevel(l.x, l.y) + l.h], color: C.white, size: 12, nav: true })),
    ...Array.from({ length: STS.count }, (_, i) => i).flatMap((i): Lamp[] => [{ at: [STS.x(i), 1, QUAY + 77], color: '#ff2a1a', size: 4, nav: true }, { at: [STS.x(i) - 6, 0, QUAY + 46], color: '#fff0d0', size: 5 }, { at: [STS.x(i) + 6, 34, QUAY + 46], color: '#fff0d0', size: 5 }]),
  ];
}
export function createLights(list = lampList(), extra = 520) {
  const n = list.length + extra, p = new Float32Array(n * 3), c = new Float32Array(n * 3), a = new Float32Array(n * 4), z = new Float32Array(n); const k = new Color();
  list.forEach((l, i) => { p.set([l.at[0], l.at[2], -l.at[1]], i * 3); k.set(l.color).toArray(c, i * 3); a.set([l.nav ? 1 : 0, l.period ?? 0, (l.flashes ?? 0) + (l.long ? 0.5 : 0), l.offset ?? 0], i * 4); z[i] = l.size; });
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(p, 3)); g.setAttribute('tint', new BufferAttribute(c, 3)); g.setAttribute('beat', new BufferAttribute(a, 4)); g.setAttribute('size', new BufferAttribute(z, 1)); g.setDrawRange(0, list.length);
  const m = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uTime: shared.uTime, uNight: shared.uNight, uFogD: shared.uFogD, uUnder: shared.uUnder, uH: { value: 900 }, uTide: shared.uTide },
    vertexShader: `attribute vec3 tint; attribute vec4 beat; attribute float size; uniform float uTime,uNight,uFogD,uH,uUnder,uTide; varying vec3 vC;
      void main(){ vec3 q=position; float on=1.0; if(beat.y>0.0){ float t=mod(uTime+beat.w,beat.y); float n=floor(beat.z); float lg=step(0.4,fract(beat.z)); on=0.0; for(float i=0.0;i<n;i+=1.0){ float d=t-i*1.1; on=max(on,smoothstep(0.0,0.08,d)*smoothstep(0.55,0.42,d)); } if(lg>0.5){ float d=t-(n>1.0?n*1.1:0.0); on=max(on,smoothstep(0.0,0.15,d)*smoothstep(2.2,2.0,d)); } }
      if(beat.x>0.5&&beat.y>0.0&&q.y<10.0) q.y+=uTide-1.9;
      vec4 v=modelViewMatrix*vec4(q,1.0); float d=length(v.xyz); float haze=clamp(uFogD*2600.0-0.4,0.0,1.0); float lit=beat.x>0.5?max(uNight,haze*0.8):max(uNight,haze*0.35); float f=exp(-pow(d*uFogD*0.42,2.0)); vC=tint*on*lit*f*(1.0-uUnder)*1.3; gl_Position=projectionMatrix*v; float px=size*uH/d; gl_PointSize=clamp(px,beat.x>0.5?3.2:1.6,70.0); vC*=clamp(px/(beat.x>0.5?1.2:1.6),beat.x>0.5?0.55:0.12,1.0); if(on*lit<0.01) gl_Position=vec4(2.0,2.0,2.0,1.0); }`,
    fragmentShader: 'varying vec3 vC; void main(){ float d=length(gl_PointCoord-0.5)*2.0; float a=smoothstep(1.0,0.0,d); a=a*a*0.55+smoothstep(0.34,0.12,d); gl_FragColor=vec4(vC*a+vec3(0.35)*smoothstep(0.2,0.0,d)*max(vC.r,max(vC.g,vC.b)),1.0);\n#include <colorspace_fragment>\n}',
  });
  const pts = new Points(g, m); pts.frustumCulled = false; pts.name = 'lights'; pts.renderOrder = 8; return pts;
}
