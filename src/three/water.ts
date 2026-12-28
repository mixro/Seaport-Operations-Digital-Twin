import { BufferAttribute, BufferGeometry, DataTexture, DoubleSide, LinearFilter, Mesh, RedFormat, ShaderMaterial, HalfFloatType, DataUtils } from 'three';
import { BASIN, groundLevel, inside, distToLine } from '@/seed/seabed';
import { shared } from './materials';
import { SKY_GLSL } from './sky';

/** Depth map of the port area (4 m cells near the quays would be large, so 512 x 512 over 4.4 km), and shelter behind the breakwaters. */
const N = 512, S = 4400, X0 = -1800, Y0 = -4000;
export function depthTexture() {
  const d = new Uint16Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) d[j * N + i] = DataUtils.toHalfFloat(groundLevel(X0 + ((i + 0.5) / N) * S, Y0 + ((j + 0.5) / N) * S));
  const t = new DataTexture(d, N, N, RedFormat, HalfFloatType); t.minFilter = t.magFilter = LinearFilter; t.needsUpdate = true; return t;
}
function shelterTexture() {
  const n = 128, d = new Uint16Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = X0 + ((i + 0.5) / n) * S, y = Y0 + ((j + 0.5) / n) * S; const e = distToLine(x, y, [...BASIN, BASIN[0]!]); d[j * n + i] = DataUtils.toHalfFloat(inside(x, y, BASIN) ? Math.min(1, e / 160) : 0); }
  const t = new DataTexture(d, n, n, RedFormat, HalfFloatType); t.minFilter = t.magFilter = LinearFilter; t.needsUpdate = true; return t;
}
/** Rings around the camera: small triangles near, large ones far. */
function grid(rings: number, seg: number) {
  const p: number[] = [0, 0, 0], idx: number[] = [];
  for (let r = 1; r <= rings; r++) { const R = r === rings ? 60000 : 3 * Math.pow(6000, r / rings); for (let s = 0; s < seg; s++) { const a = (s / seg) * 2 * Math.PI; p.push(Math.cos(a) * R, 0, Math.sin(a) * R); } }
  for (let s = 0; s < seg; s++) idx.push(0, 1 + ((s + 1) % seg), 1 + s);
  for (let r = 1; r < rings; r++) for (let s = 0; s < seg; s++) { const a = 1 + (r - 1) * seg + s, b = 1 + (r - 1) * seg + ((s + 1) % seg), c = a + seg, d = b + seg; idx.push(a, b, c, b, d, c); }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setIndex(idx); return g;
}
/** Waves in the vertex shader and in `waveHeight` use the same numbers, so buoys and ships float on the drawn surface. */
export const WAVES = [[0.8, 0.6, 118, 0.5], [0.95, 0.3, 74, 0.3], [0.45, 0.9, 43, 0.17], [1, -0.1, 27, 0.1]] as const;
const waveGlsl = WAVES.map(([x, y, l, a]) => { const n = Math.hypot(x, y), k = (2 * Math.PI) / l, w = Math.sqrt(9.81 * k); return `ph=dot(p,vec2(${((x / n) * k).toFixed(6)},${((-y / n) * k).toFixed(6)}))-${w.toFixed(5)}*uTime; h+=${(a * 0.5).toFixed(3)}*sin(ph); g+=${(a * 0.5).toFixed(3)}*cos(ph)*vec2(${((x / n) * k).toFixed(6)},${((-y / n) * k).toFixed(6)});`; }).join('\n');
export function waveHeight(x: number, y: number, t: number, hs: number, shelter: number) {
  let h = 0; for (const [wx, wy, l, a] of WAVES) { const n = Math.hypot(wx, wy), k = (2 * Math.PI) / l; h += a * 0.5 * Math.sin((x * wx + y * wy) / n * k - Math.sqrt(9.81 * k) * t); } return h * hs * (1 - 0.8 * shelter);
}
export function createWater(quality: 'low' | 'medium' | 'high') {
  const m = new ShaderMaterial({
    side: DoubleSide, transparent: true, defines: { Q: quality === 'low' ? 0 : quality === 'medium' ? 1 : 2 },
    uniforms: { ...shared, uDepth: { value: depthTexture() }, uShelter: { value: shelterTexture() } },
    vertexShader: `uniform float uTime,uHs; uniform sampler2D uShelter; varying vec3 vW; varying vec2 vG; varying float vS;
      void main(){ vec4 w=modelMatrix*vec4(position,1.0); vec2 p=w.xz; vec2 u=vec2((w.x-(${X0}.0))/${S}.0,(-w.z-(${Y0}.0))/${S}.0);
      vS = (u.x>0.0&&u.x<1.0&&u.y>0.0&&u.y<1.0)?texture2D(uShelter,u).r:0.0; float amp=uHs*(1.0-0.8*vS); float far=smoothstep(5000.0,1500.0,distance(p,cameraPosition.xz));
      float h=0.0; vec2 g=vec2(0.0); float ph; ${waveGlsl} w.y+=h*amp*far; vG=g*amp*far; vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `${SKY_GLSL} varying vec3 vW; varying vec2 vG; varying float vS; uniform sampler2D uDepth,uLamps; uniform float uTide,uHs,uFogD,uXray,uUnder,uDepthLayer; uniform vec3 uFogCol;
      vec2 rip(vec2 p,float t){ float e=0.35; float a=sn(p+t),b=sn(p+vec2(e,0.0)+t),c=sn(p+vec2(0.0,e)+t); return vec2(a-b,a-c)/e; }
      void main(){
        vec2 u=vec2((vW.x-(${X0}.0))/${S}.0,(-vW.z-(${Y0}.0))/${S}.0); bool inn=u.x>0.001&&u.x<0.999&&u.y>0.001&&u.y<0.999; float bed=inn?texture2D(uDepth,u).r:-18.0; float depth=max(uTide-bed,0.0);
        if(inn&&bed>uTide+0.6) discard;
        vec3 V=normalize(cameraPosition-vW); float dist=distance(cameraPosition,vW);
        float chop=clamp(uWindV/14.0,0.12,1.4)*(1.0-0.55*vS); vec2 dir=normalize(uWind+0.001); vec2 g=vG;
        float near=1.0/(1.0+dist*0.0016);
        g+=rip(vW.xz*0.22+dir*uTime*0.55,0.0)*0.16*chop*near+rip(vW.zx*0.71-dir*uTime*0.9,uTime*0.2)*0.12*chop*near;
        #if Q>0
        g+=rip(vW.xz*2.3+dir*uTime*1.6,uTime*0.3)*0.09*chop*near*near;
        #endif
        vec3 N=normalize(vec3(-g.x,1.0,-g.y)); if(!gl_FrontFacing) N=-N;
        float c=max(dot(N,V),0.0); float F=0.02+0.98*pow(1.0-c,5.0); F=mix(F,F*0.72,smoothstep(300.0,4000.0,dist));
        vec3 R=reflect(-V,N); R.y=abs(R.y)+0.01; R=normalize(R);
        #if Q>1
        vec3 refl=skyFull(R);
        #else
        vec3 refl=skyBase(R);
        #endif
        float day=max(uSun.y,0.0); vec3 deep=vec3(0.010,0.060,0.078), shal=vec3(0.075,0.235,0.225); vec3 body=mix(shal,deep,1.0-exp(-depth*0.13)); body*=0.10+0.95*smoothstep(-0.08,0.5,uSun.y)*(1.0-0.45*uCloud);
        vec3 H=normalize(uSun+V); float spec=pow(max(dot(N,H),0.0),mix(420.0,90.0,smoothstep(0.0,3000.0,dist)))*step(0.0,uSun.y); vec3 col=mix(body,refl,F)+uSunCol*spec*1.6*(1.0-uCloud*0.8);
        float edge=inn?smoothstep(1.4,0.15,depth-0.2+0.5*sn(vW.xz*0.5+uTime*0.4)):0.0; float cap=smoothstep(0.62,0.9,sn(vW.xz*0.05+dir*uTime*0.6)*0.55+sn(vW.xz*0.32-uTime*0.3)*0.45)*smoothstep(8.5,19.0,uWindV)*(1.0-vS*0.75);
        float foam=clamp(edge*0.75+cap*0.8,0.0,0.9)*(0.6+0.4*sn(vW.xz*2.0)); col=mix(col,vec3(0.86,0.9,0.92)*(0.06+0.94*smoothstep(-0.05,0.4,uSun.y)),foam);
        if(uNight>0.01){ vec2 lu=vec2((vW.x+1500.0)/3800.0,(-vW.z+60.0)/880.0); float s=exp(min(-vW.z,0.0)/130.0); if(lu.x>0.0&&lu.x<1.0){ vec3 L=texture2D(uLamps,vec2(lu.x+N.x*0.02,0.12)).rgb; col+=L*s*uNight*0.32*(0.35+0.65*sn(vec2(vW.x*0.25,vW.z*0.045)+uTime*0.2)); } }
        if(uDepthLayer>0.5){ float z=-bed; vec3 k=z<5.0?vec3(0.85,0.35,0.2):z<10.0?vec3(0.95,0.72,0.3):z<14.0?vec3(0.5,0.75,0.55):z<16.2?vec3(0.2,0.55,0.75):vec3(0.1,0.3,0.6); col=mix(col,pow(k,vec3(2.2))*(0.25+0.95*smoothstep(-0.05,0.4,uSun.y)),0.88); }
        float f=1.0-exp(-pow(dist*uFogD,2.0)); col=mix(col,uFogCol,f);
        float a=mix(0.72,1.0,clamp(depth*0.16+F,0.0,1.0)); a=mix(a,0.32,uXray); if(uUnder>0.5) { col=mix(vec3(0.05,0.22,0.26),col,0.35); a=0.75; }
        gl_FragColor=vec4(col,a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(quality === 'low' ? grid(70, 72) : grid(120, quality === 'high' ? 160 : 112), m); mesh.frustumCulled = false; mesh.name = 'water'; mesh.renderOrder = 2;
  return mesh;
}
