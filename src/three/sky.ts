import { BackSide, Mesh, ShaderMaterial, SphereGeometry } from 'three';
import { shared } from './materials';

/** The same sky colour is used by the dome, the water reflection and the fog. */
export const SKY_GLSL = /* glsl */ `
uniform vec3 uSun,uSunCol,uZenith,uHorizon; uniform float uCloud,uNight,uTime,uWindV; uniform vec2 uWind;
float sh(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float sn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(sh(i),sh(i+vec2(1,0)),f.x),mix(sh(i+vec2(0,1)),sh(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=0.5,s=0.0; for(int i=0;i<5;i++){ s+=a*sn(p); p=p*2.03+17.0; a*=0.5; } return s; }
vec3 skyBase(vec3 d){ float h=max(d.y,0.0); vec3 c=mix(uHorizon,uZenith,1.0-exp(-h*4.2)); float s=max(dot(d,uSun),0.0); c+=uSunCol*(pow(s,6.0)*0.10+pow(s,64.0)*0.18); return c; }
vec3 skyFull(vec3 d){
  vec3 c=skyBase(d); float s=max(dot(d,uSun),0.0);
  if(d.y>0.02){ vec2 p=d.xz/(d.y+0.12)*1.5+uWind*uTime*0.0006*(1.0+uWindV*0.15); float n=fbm(p); float k=smoothstep(0.78-uCloud*0.72,1.0-uCloud*0.55,n)*smoothstep(0.02,0.16,d.y);
    float lit=0.55+0.45*fbm(p*1.7+uSun.xz*0.3); vec3 cc=mix(uHorizon*0.75,uSunCol*0.9+uHorizon*0.35,lit)*(1.0-uCloud*0.45); c=mix(c,cc,k*0.92); s*=1.0-k*0.9; }
  c+=uSunCol*smoothstep(0.99975,0.99992,s)*12.0;
  if(uNight>0.05&&d.y>0.0){ vec2 q=floor(d.xz/(d.y+0.3)*220.0); float st=step(0.9965,sh(q)); c+=vec3(st)*uNight*uNight*uNight*0.7*sh(q+3.0)*(1.0-uCloud); }
  return c;
}`;
export function createSky() {
  const m = new ShaderMaterial({
    side: BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: { ...shared },
    vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position*100.0,1.0); gl_Position=p.xyww; }',
    fragmentShader: `${SKY_GLSL} varying vec3 vD; uniform vec3 uFogCol; uniform float uFogD; void main(){ vec3 d=normalize(vD); vec3 c=skyFull(d); float f=exp(-max(d.y,0.0)*(0.9/(uFogD*900.0+0.02))); f=clamp(uFogD*900.0,0.0,1.0)>0.99?max(f,0.0):f; c=mix(c,uFogCol,clamp(f,0.0,1.0)); gl_FragColor=vec4(c,1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
  });
  const mesh = new Mesh(new SphereGeometry(1, 32, 24), m); mesh.frustumCulled = false; mesh.renderOrder = -10; mesh.name = 'sky';
  return mesh;
}
