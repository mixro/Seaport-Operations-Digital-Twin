import { Color, DataTexture, LinearFilter, MeshStandardMaterial, RGBAFormat, Vector2, Vector3, type MeshStandardMaterialParameters } from 'three';
import { MASTS } from '@/seed/site';

/** Values shared by every material. One update changes the whole scene. */
export const shared = {
  uTime: { value: 0 }, uNight: { value: 0 }, uWet: { value: 0 }, uXray: { value: 0 }, uTide: { value: 1.9 }, uHs: { value: 0.8 }, uWind: { value: new Vector2(0.6, 0.8) }, uWindV: { value: 5 },
  uSun: { value: new Vector3(0.3, 0.6, 0.4) }, uSunCol: { value: new Color(1, 1, 1) }, uZenith: { value: new Color('#3f78b0') }, uHorizon: { value: new Color('#cfdfe8') }, uCloud: { value: 0.25 },
  uFogCol: { value: new Color('#cfdfe8') }, uFogD: { value: 0.0001 }, uLamps: { value: null as unknown as DataTexture }, uUnder: { value: 0 }, uDepthLayer: { value: 0 },
  /** Share of the windows that have light: in the port, and in the city behind it. */ uPower: { value: 1 }, uCity: { value: 1 },
  /** The room that is lit from inside, in three axes. Empty when min is above max. */
  uRoomA: { value: new Vector3(1, 1, 1) }, uRoomB: { value: new Vector3(0, 0, 0) },
};
/** Light on the ground from the high masts, stored as a map. The power system can switch each mast. */
const LW = 512, LH = 160, X0 = -1500, Y0 = -60, SX = 3800, SY = 880;
const lamp = new Uint8Array(LW * LH * 4);
shared.uLamps.value = new DataTexture(lamp, LW, LH, RGBAFormat); shared.uLamps.value.magFilter = shared.uLamps.value.minFilter = LinearFilter;
export function bakeLamps(level: (i: number) => number) {
  const f = new Float32Array(LW * LH);
  MASTS.forEach(([mx, my], i) => { const k = level(i); if (k <= 0) return; const R = 115;
    const cx = ((mx - X0) / SX) * LW, cy = ((my - Y0) / SY) * LH, rx = (R / SX) * LW, ry = (R / SY) * LH;
    for (let y = Math.max(0, Math.floor(cy - ry)); y < Math.min(LH, cy + ry); y++) for (let x = Math.max(0, Math.floor(cx - rx)); x < Math.min(LW, cx + rx); x++) { const d = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry); if (d < 1) f[y * LW + x]! += k * (1 - d) * (1 - d) * 1.1; } });
  for (let i = 0; i < f.length; i++) { const v = Math.min(255, f[i]! * 200); lamp[i * 4] = v; lamp[i * 4 + 1] = v * 0.93; lamp[i * 4 + 2] = v * 0.78; lamp[i * 4 + 3] = 255; }
  shared.uLamps.value.needsUpdate = true;
}
bakeLamps(() => 1);

type Opt = MeshStandardMaterialParameters & { noXray?: boolean; /** never under water: no wet line and no growth */ dry?: boolean; ground?: boolean; pre?: string; colorCode?: string; vert?: string; vertHead?: string; uniforms?: Record<string, { value: unknown }>; key?: string };
/** Standard material plus port lamps, wet surfaces and the X-ray dither. */
export function portMaterial(o: Opt): MeshStandardMaterial {
  const { noXray, dry, ground, pre = '', colorCode = '', vert = '', vertHead = '', uniforms = {}, key = '', ...rest } = o;
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, ...rest });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uNight: shared.uNight, uWet: shared.uWet, uXray: shared.uXray, uLamps: shared.uLamps, uTide: shared.uTide, uTime: shared.uTime, uRoomA: shared.uRoomA, uRoomB: shared.uRoomB }, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; varying vec3 vWN;\n${vertHead}`)
      .replace('#include <project_vertex>', `${vert}\nvec4 wPos = vec4(transformed,1.0); vec3 wN = objectNormal;\n#ifdef USE_INSTANCING\n wPos = instanceMatrix*wPos; wN = mat3(instanceMatrix)*wN;\n#endif\n vW = (modelMatrix*wPos).xyz; vWN = normalize(mat3(modelMatrix)*wN);\n#include <project_vertex>`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; varying vec3 vWN; uniform float uNight,uWet,uXray,uTide,uTime; uniform vec3 uRoomA,uRoomB; uniform sampler2D uLamps;\n${pre}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${noXray ? '' : 'if(uXray>0.0){ vec2 q=mod(floor(gl_FragCoord.xy),4.0); float b=mod(q.x*7.0+q.y*11.0,16.0)/16.0; if(b<uXray) discard; }'}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nfloat inRoom = step(uRoomA.x,vW.x)*step(vW.x,uRoomB.x)*step(uRoomA.y,vW.y)*step(vW.y,uRoomB.y)*step(uRoomA.z,vW.z)*step(vW.z,uRoomB.z);\n${colorCode}\n${dry ? '' : `float wetLine = smoothstep(uTide+0.9,uTide+0.1,vW.y)*step(-30.0,vW.y); diffuseColor.rgb *= mix(1.0,0.55,wetLine);
 if(vW.y<uTide+0.4&&vW.y>-25.0&&vW.z>-1.2){ float gw=sin(vW.x*1.7+sin(vW.y*2.3)*1.4)*sin(vW.y*1.9+sin(vW.x*0.9)*1.7); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.10,0.15,0.08),clamp(0.45+0.45*gw,0.0,0.8)*step(abs(vWN.y),0.6)); }`}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n float up = clamp(vWN.y,0.0,1.0); roughnessFactor = mix(roughnessFactor, ${ground ? '0.18' : '0.35'}, uWet*up); diffuseColor.rgb *= 1.0-0.3*uWet*up;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb*inRoom*(0.42+0.30*vWN.y+0.12*vWN.x+0.16*abs(vWN.z));
 vec2 luv = vec2((vW.x-(${X0}.0))/${SX}.0, (-vW.z-(${Y0}.0))/${SY}.0);\n if(uNight>0.01 && luv.x>0.0&&luv.x<1.0&&luv.y>0.0&&luv.y<1.0){ vec3 L = texture2D(uLamps,luv).rgb; float f = mix(0.62,1.0,clamp(vWN.y,0.0,1.0))*smoothstep(95.0,30.0,vW.y); totalEmissiveRadiance += diffuseColor.rgb*L*f*uNight*2.7; }`);
  };
  m.customProgramCacheKey = () => `${noXray}|${ground}|${key}|${colorCode.length}|${vert.length}`;
  return m;
}
export const MAT = {
  /** Painted marks on the pavement, kept above it at any distance. */
  marks: portMaterial({ roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, key: 'mk' }),
  /** Real see-through glass, for the control tower. */
  clear: portMaterial({ roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.16, depthWrite: false, key: 'cg' }),
  /** Screens in control rooms. */
  screen: portMaterial({ roughness: 0.3, key: 'sc', colorCode: 'float ln = step(0.86,fract(vW.y*9.0))+step(0.93,fract((vW.x+vW.z)*2.7)); totalGlowS = diffuseColor.rgb*(1.1+0.9*ln);', pre: 'vec3 totalGlowS = vec3(0.0);' }),
  /** Cargo and holds, which can be below sea level but never get wet by it. */
  dry: portMaterial({ roughness: 0.92, dry: true, key: 'dry' }), matte: portMaterial({ roughness: 0.9 }), paint: portMaterial({ roughness: 0.5, metalness: 0.15 }), steel: portMaterial({ roughness: 0.38, metalness: 0.7 }),
  ground: portMaterial({ roughness: 0.95, ground: true, key: 'gr', pre: 'float h2(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);} float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}', colorCode: 'float g = n2(vW.xz*0.07)*0.5+n2(vW.xz*0.6)*0.3+n2(vW.xz*4.0)*0.2; diffuseColor.rgb *= 0.86+0.28*g;' }),
  /** Windows that light up at night. */
  glass: portMaterial({ uniforms: { uPower: shared.uPower, uCity: shared.uCity }, roughness: 0.12, metalness: 0.4, key: 'gl', pre: 'uniform float uPower,uCity; float h3(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}', colorCode: 'float on = step(1.0-0.58*(vW.z>0.0?1.0:vW.z<-860.0?uCity:uPower), h3(floor(vW*vec3(0.28,0.3,0.28)))); totalGlow = mix(vec3(1.0,0.82,0.55)*on*uNight*0.9, vec3(0.42,0.55,0.62)*(1.0-uNight), inRoom);' }),
};
MAT.glass.onBeforeCompile = ((old) => (s: Parameters<typeof old>[0], r: Parameters<typeof old>[1]) => { old.call(MAT.glass, s, r); s.fragmentShader = s.fragmentShader.replace('void main() {', 'vec3 totalGlow = vec3(0.0);\nvoid main() {').replace('vec2 luv =', 'totalEmissiveRadiance += totalGlow;\n vec2 luv ='); })(MAT.glass.onBeforeCompile);
MAT.screen.onBeforeCompile = ((old) => (s: Parameters<typeof old>[0], r: Parameters<typeof old>[1]) => { old.call(MAT.screen, s, r); s.fragmentShader = s.fragmentShader.replace('vec2 luv =', 'totalEmissiveRadiance += totalGlowS;\n vec2 luv ='); })(MAT.screen.onBeforeCompile);
