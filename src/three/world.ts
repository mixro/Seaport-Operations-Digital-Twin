import { Color, DirectionalLight, FogExp2, Group, HemisphereLight, LineBasicMaterial, LineSegments, BoxGeometry, EdgesGeometry, Ray, Vector3, Box3, type Material, type Mesh, type PerspectiveCamera, type Scene, type WebGLRenderer, type Points } from 'three';
import type { Snapshot } from '@/engine/core/types';
import type { Box } from '@/engine/modules/yard';
import { RTG_COUNT, STATIC_ASSETS } from '@/seed/assets';
import { RMG } from '@/seed/terminal';
import { Work } from './models/work';
import { Terminals } from './models/terminals';
import { Response } from './models/response';
import { Control } from './models/control';
import type { YardView } from '@/engine/modules/yard';
import { BREAKWATERS, BUILDINGS, BUOYS, CONTAINER, LEADING, MASTS, QUAY, STS, YARD } from '@/seed/site';
import { PARAMS } from '@/seed/params';
import type { LayerId, Quality3 } from '@/store/scene';
import { bakeLamps, shared } from './materials';
import { createSky } from './sky';
import { createWater, waveHeight } from './water';
import { breakwaters, terrain } from './models/terrain';
import { ground } from './models/ground';
import { bulkAndLiquid, buildings, lines } from './models/plant';
import { Cranes } from './models/cranes';
import { Containers } from './models/containers';
import { Marks } from './models/marks';
import { createLights, lampList } from './lights';
import { DIM, Fleet } from './models/ships';
import { Electric } from './models/electric';
import type { PowerView } from '@/engine/modules/power';
import type { CallsView } from '@/engine/modules/calls';
import type { AidsView } from '@/engine/modules/aids';
import { Arrows, createRain, Flash } from './weather';
import { Overlay } from './models/overlay';

const num = (s: Snapshot, id: string, d: number) => { const v = s.points[id]?.v; return typeof v === 'number' ? v : d; };
const mix = (a: number, b: number, k: number) => a + (b - a) * k, sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const NIGHT = { zen: new Color('#070d1c'), hor: new Color('#16202e') }, DUSK = { zen: new Color('#3b5a86'), hor: new Color('#e2a071') }, DAY = { zen: new Color('#3a78b4'), hor: new Color('#c7dce8') }, GREY = { zen: new Color('#8b979f'), hor: new Color('#b4bec4') };

/** The drawn port. It reads snapshots and never decides anything about the port. */
export class World {
  root = new Group(); water: Mesh; cranes = new Cranes(STS.count, RTG_COUNT, RMG.n); containers = new Containers(this.root); marks = new Marks(); fleet = new Fleet(); work = new Work(this.cranes, this.containers, this.fleet); /** ship or boat in the yellow frame */ chosen: string | null = null; private lamps = lampList(); arrows = new Arrows(); private electric = new Electric(); lights: Points; private rain; private sky = createSky(); private nets = lines(); private lids; terminals = new Terminals(); response = new Response(); control = new Control(); overlay = new Overlay(); flash = new Flash(); /** no blinking and no flashes */ still = false;
  sun = new DirectionalLight(0xffffff, 3); private hemi = new HemisphereLight(0xffffff, 0x8a8674, 1); private fog = new FogExp2(0xffffff, 0.0001); private frame: LineSegments;
  private t = 0; private f = 0; private last = new Vector3(); private lastSun = -9; private wind = 5; private vis = 14000; private rainV = 0; private hs = 0.8; private cloud = 0.25; private started = false; under = false; stable = 0;
  constructor(readonly quality: Quality3) {
    const r = this.root; this.water = createWater(quality); this.lights = createLights(this.lamps); this.rain = createRain(quality === 'low' ? 900 : 2600);
    const b = buildings(), p = bulkAndLiquid(); this.lids = b.lids;
    r.add(this.sky, this.water, terrain(), breakwaters(), ground(), b.group, p, this.terminals.group, this.response.group, this.control.group, this.cranes.group, this.marks.group, this.fleet.group, this.work.group, this.arrows.group, this.electric.group, this.lights, this.rain, this.overlay.group, this.flash.group, this.sun, this.sun.target, this.hemi);
    for (const n of this.nets.values()) r.add(n.group);
    this.sun.castShadow = quality !== 'low'; const q = quality === 'high' ? 4096 : 2048; this.sun.shadow.mapSize.set(q, q); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.25;
    this.frame = new LineSegments(new EdgesGeometry(new BoxGeometry(1, 1, 1)), new LineBasicMaterial({ color: '#ffd34d', depthTest: false, transparent: true })); this.frame.renderOrder = 20; this.frame.visible = false; this.frame.frustumCulled = false; r.add(this.frame);
    bakeLamps(() => 1);
  }
  load(boxes: Box[]) { this.work.reset(); this.terminals.reset(); this.response.reset(); this.control.reset(); this.containers.load(boxes); this.stable = 0; }
  /** New places of containers since the last snapshot. */
  change(c: Snapshot['cargo']) { for (const id of c.gone) this.containers.drop(id); for (const b of c.put) this.containers.put(b); if (c.put.length) this.work.moved = true; }
  /** Place and size of something that can move, or null. */
  where(id: string) { if (id.startsWith('BOX-')) { const b = this.containers.spot(Number(id.slice(4))); return b ? { x: b.x, y: b.y, z: b.z, size: [b.l, 2.44, 2.59] as [number, number, number], turn: 0 } : null; } return this.work.where(id) ?? this.terminals.where(id) ?? this.response.where(id) ?? this.control.where(id); }
  attach(scene: Scene) { scene.fog = this.fog; scene.add(this.root); }
  layer(id: LayerId, on: boolean) { if (id === 'depth') shared.uDepthLayer.value = on ? 1 : 0; else if (id === 'xray') shared.uXray.value = on ? 0.72 : 0; else if (id === 'arrows') this.arrows.group.visible = on; else { const n = this.nets.get(id); if (n) n.group.visible = on; else this.overlay.layer(id, on); } }
  open(id: string, on: boolean) { const l = this.lids.find((x) => x.id === id); if (l) { l.lid.visible = !on; this.stable = 0; } }
  /** Lights the room the camera is in, or the one whose roof is open. */
  room(id: string | null) { const b = BUILDINGS.find((x) => x.id === id); if (!b) { shared.uRoomA.value.set(1, 1, 1); shared.uRoomB.value.set(0, 0, 0); return; } const z = b.style === 'tower' ? QUAY + b.h - 8.6 : QUAY - 0.1; shared.uRoomA.value.set(b.x - b.w / 2 - 0.1, z, -b.y - b.d / 2 - 0.1); shared.uRoomB.value.set(b.x + b.w / 2 + 0.1, QUAY + b.h + 3, -b.y + b.d / 2 + 0.1); }
  /** Box around the selected thing. */
  /** a hands-on station has shown its target */ framed = false;
  /** 1 by day, 0 at night */ day = 1;
  mark(at: [number, number, number] | null, size: [number, number, number] = [1, 1, 1]) { this.chosen = null; this.frame.rotation.set(0, 0, 0); this.frame.visible = !!at; if (at) { this.frame.position.set(at[0], at[2] + size[2] / 2, -at[1]); this.frame.scale.set(size[0] + 1, size[2] + 1, size[1] + 1); } }
  update(dt: number, simTime: number, s: Snapshot, camera: PerspectiveCamera, focus: Vector3, gl: WebGLRenderer, height: number) {
    if (s.running) this.t += Math.min(dt, 0.1); this.f++;
    const k = this.started ? 1 - Math.exp(-dt * 1.5) : 1; this.started = true;
    this.wind = mix(this.wind, num(s, 'ENV.WIND', 5), k); this.vis = mix(this.vis, num(s, 'ENV.VIS', 14000), k); this.rainV = mix(this.rainV, num(s, 'ENV.RAIN', 0), k); this.hs = mix(this.hs, num(s, 'ENV.HS', 0.8), k); this.cloud = mix(this.cloud, (s.views.weather as { cloud: number }).cloud, k);
    const tide = num(s, 'ENV.TIDE', 1.9), from = ((num(s, 'ENV.WDIR', 215) + 180) * Math.PI) / 180, wx = Math.sin(from), wz = -Math.cos(from);
    const h = (((simTime + PARAMS.localOffset) % 86400) + 86400) % 86400 / 3600, ha = ((h - 12) * Math.PI) / 12, up = Math.cos(ha) * 0.93, sx = -Math.sin(ha), sz = Math.cos(ha) * 0.37;
    const u = shared, day = this.day = sm(-0.06, 0.32, up), night = 1 - sm(-0.1, 0.12, up), dusk = Math.max(0, 1 - Math.abs(up - 0.03) / 0.24) * (1 - this.cloud * 0.7);
    u.uTime.value = this.t; u.uNight.value = night; u.uWet.value = Math.min(1, this.rainV / 4); u.uTide.value = tide; u.uHs.value = this.hs; u.uWind.value.set(wx, wz); u.uWindV.value = this.wind; u.uCloud.value = this.cloud; u.uSun.value.set(sx, up, sz).normalize();
    const grey = sm(0.45, 0.95, this.cloud);
    const col = (key: 'zen' | 'hor', out: Color) => { out.copy(NIGHT[key]).lerp(DAY[key], day).lerp(DUSK[key], dusk * 0.75); const g = tmp.copy(GREY[key]).multiplyScalar(0.06 + 0.94 * day); out.lerp(g, grey * 0.85); };
    col('zen', u.uZenith.value); col('hor', u.uHorizon.value);
    u.uSunCol.value.setRGB(1, mix(0.55, 0.96, sm(0, 0.45, up)), mix(0.28, 0.88, sm(0, 0.5, up))).multiplyScalar(sm(-0.05, 0.12, up) * (1 - grey * 0.85));
    const bolt = this.flash.update(dt, this.still || this.under ? 0 : this.wind, this.rainV, camera); if (bolt > 0) { u.uZenith.value.lerp(FLASH, bolt * 0.35); u.uHorizon.value.lerp(FLASH, bolt * 0.45); }
    const camY = camera.position.y, surf = tide + waveHeight(camera.position.x, -camera.position.z, this.t, this.hs, 0.7); this.under = camY < surf && -camera.position.z < 0.5; u.uUnder.value = this.under ? 1 : 0; this.sky.visible = !this.under;
    let D = Math.sqrt(3) / Math.max(60, this.vis); if (this.under) { D = Math.sqrt(3) / 75; u.uFogCol.value.setRGB(0.02, 0.13, 0.15).multiplyScalar(0.12 + 0.88 * day); gl.setClearColor(u.uFogCol.value); } else u.uFogCol.value.copy(u.uHorizon.value).lerp(tmp.copy(u.uSunCol.value), 0.05);
    u.uFogD.value = D; this.fog.density = D; this.fog.color.copy(u.uFogCol.value);
    // Light: the sun by day, a weak moon at night so that shapes stay readable.
    const dir = up > -0.03 ? u.uSun.value : MOON; const sun = up > -0.03 ? 3.4 * sm(-0.03, 0.3, up) * (1 - grey * 0.88) * sm(300, 5000, this.vis) : 0.4;
    this.sun.color.copy(up > -0.03 ? u.uSunCol.value : MOONC).multiplyScalar(up > -0.03 ? 1 / Math.max(0.2, u.uSunCol.value.r) : 1); this.sun.intensity = this.under ? sun * 0.35 : sun;
    this.hemi.color.copy(u.uZenith.value).lerp(WHITE, 0.45); this.hemi.groundColor.set('#8d8878').multiplyScalar(0.25 + 0.75 * day); this.hemi.intensity = (0.85 + 1.24 * day + 0.9 * dusk * (1 - day)) * (this.under ? 0.8 : 1) + bolt * 1.6;
    const dist = camera.position.distanceTo(focus), ext = Math.min(quality2(this.quality), Math.max(45, dist * 0.75)), tex = (ext * 2) / this.sun.shadow.mapSize.x;
    const fx = Math.round(focus.x / tex / 8) * tex * 8, fz = Math.round(focus.z / tex / 8) * tex * 8;
    this.sun.target.position.set(fx, QUAY, fz); this.sun.position.set(fx, QUAY, fz).addScaledVector(dir, 1800); const sc = this.sun.shadow.camera; if (Math.abs(sc.right - ext) > ext * 0.05) { sc.left = sc.bottom = -ext; sc.right = sc.top = ext; sc.near = 200; sc.far = 3600; sc.updateProjectionMatrix(); this.stable = 0; }
    if (Math.abs(up - this.lastSun) > 0.004 || this.last.distanceToSquared(this.sun.target.position) > 1) { this.stable = 0; this.lastSun = up; this.last.copy(this.sun.target.position); }
    // The shadow map is drawn again only when something in it moved.
    gl.shadowMap.autoUpdate = false; if (this.stable < 3 && (this.f % 3 === 0 || this.stable === 0)) { gl.shadowMap.needsUpdate = true; this.stable++; }
    this.water.position.set(camera.position.x, tide, camera.position.z);
    const wall = performance.now(), fleet = s.views.calls as CallsView, aid = s.views.aids as AidsView; this.fleet.read(fleet, s.time, wall); let lit = this.fleet.update(wall, tide, this.hs, this.t, waveHeight, this.lights, this.lamps.length); this.work.read(s.views.yard as YardView, s.time, wall); lit = this.work.update(wall, this.lights, lit); this.terminals.read(s, wall); lit = this.terminals.update(wall, simTime, dt, tide, this.fleet, this.lights, lit); this.response.read(s, wall); lit = this.response.update(wall, dt, tide, this.fleet, this.lights, lit); this.control.read(s, wall); lit = this.control.update(wall, s.running ? Math.min(dt, 0.1) : 0, this.lights, lit); this.crab();
    const pw = s.views.power as PowerView | undefined; if (pw && this.electric.update(pw, (s.views.energy as { light: number[] } | undefined)?.light ?? [], this.fleet, this.lights, this.nets, tide)) this.stable = 0;
    this.lights.geometry.setDrawRange(0, lit); for (const q of ['position', 'tint', 'beat', 'size']) this.lights.geometry.getAttribute(q).needsUpdate = true;
    if (this.work.moved) { this.work.moved = false; if (focus.x > -ext - 400 && focus.x < ext + 1000 && focus.z < ext + 60 && focus.z > -ext - 800) this.stable = Math.min(this.stable, 1); }
    if (this.response.moved) { this.response.moved = false; this.stable = Math.min(this.stable, 1); }
    if (this.control.moved) { this.control.moved = false; this.stable = Math.min(this.stable, 1); }
    if (this.terminals.moved) { this.terminals.moved = false; this.stable = Math.min(this.stable, 1); }
    if (this.fleet.moved) { this.fleet.moved = false; for (const i of this.fleet.items.values()) if (Math.abs(i.now.x - focus.x) < ext + 200 && Math.abs(-i.now.y - focus.z) < ext + 200) { this.stable = Math.min(this.stable, 1); break; } }
    const ch = this.chosen ? this.fleet.items.get(this.chosen) : null, wh = this.chosen && !ch ? this.where(this.chosen) : null; if (this.chosen && !ch) { this.frame.visible = !!wh; if (wh) { this.frame.position.set(wh.x, wh.z + wh.size[2] / 2, -wh.y); this.frame.rotation.set(0, wh.turn, 0); this.frame.scale.set(wh.size[0] + 1, wh.size[2] + 1, wh.size[1] + 1); } } else if (this.chosen) { this.frame.visible = !!ch; if (ch) { const d = DIM[ch.kind]; this.frame.position.copy(ch.node.position); this.frame.position.y += d.eye[1] / 2; this.frame.rotation.set(0, Math.PI / 2 - ch.now.psi, 0); this.frame.scale.set(d.L + 2, d.eye[1] + 2, d.B + 2); } }
    this.marks.update(this.t, tide, this.hs, aid, fleet.region, this.lights, MASTS.length); if (this.f % 10 === 0 || !this.arrows.group.visible) this.arrows.update(Math.PI / 2 - from, this.wind, num(s, 'ENV.CURRENT', 0), tide);
    (this.rain.material).uniforms.uRain!.value = this.rainV; this.rain.visible = this.rainV > 0.2 && !this.under; (this.lights.material as unknown as { uniforms: { uH: { value: number } } }).uniforms.uH.value = height / 2 / Math.tan((camera.fov * Math.PI) / 360);
    this.electric.height(height / 2 / Math.tan((camera.fov * Math.PI) / 360));
    const w = this.nets.get('water'); if (w) { w.live.value = 1; w.flow.value = Math.min(1, num(s, 'WTR.OUT', 0) / 200); }
    const dr = this.nets.get('drain'), pr = this.nets.get('product'); if (dr) { dr.live.value = 1; dr.flow.value = Math.min(1, num(s, 'DRN.OUT', 0) / 2000); } if (pr) { pr.live.value = 1; pr.flow.value = Math.min(1, num(s, 'LIQ.RATE', 0) / 1200); }
    this.overlay.update(s, this.t, camera, this.fleet, this.containers, tide, this.still);
    const near = Math.min(14, Math.max(0.12, Math.min(Math.abs(camY - QUAY) + 1, dist) * 0.02)); if (Math.abs(camera.near - near) > near * 0.08) { camera.near = near; camera.far = 42000; camera.updateProjectionMatrix(); }
  }
  /** The lamps on the quay cranes move with them. */
  private crab() { const p = this.lights.geometry.getAttribute('position'), n0 = MASTS.length + BUOYS.length + BREAKWATERS.length + 1 + LEADING.length; for (let i = 0; i < STS.count; i++) { const c = this.work.cabin(`STS-${i + 1}`); if (c) for (let k = 0; k < 3; k++) p.setX(n0 + i * 3 + k, c.x + [0, -6, 6][k]!); } }
  /** What is under the pointer. Uses simple boxes, not triangles. */
  pick(ray: Ray): string | null {
    let best = Infinity, id: string | null = null; const o = ray.origin, d = ray.direction;
    for (const a of STATIC_ASSETS) { if (['berth', 'solar', 'block', 'rail', 'sts', 'rtg', 'rmg', 'unl', 'mhc', 'barge', 'cars', 'unit', 'zone', 'boom', 'reeds', 'lift', 'van'].includes(a.kind)) continue; B.min.set(a.at[0] - a.size[0] / 2, a.at[2], -a.at[1] - a.size[1] / 2); B.max.set(a.at[0] + a.size[0] / 2, a.at[2] + a.size[2], -a.at[1] + a.size[1] / 2); if (a.kind === 'mast' || a.kind.startsWith('buoy')) B.expandByScalar(o.distanceTo(V.set(a.at[0], a.at[2], -a.at[1])) * 0.008); const h = ray.intersectBox(B, V); if (h) { const q = h.distanceTo(o); if (q < best) { best = q; id = a.id; } } }
    // Containers: walk along the ray through the yard volume.
    B.min.set(YARD.x0, QUAY, -400); B.max.set(805, QUAY + 5 * CONTAINER.h + 0.2, -YARD.y0); const enter = B.containsPoint(o) ? V.copy(o) : ray.intersectBox(B, V);
    if (enter) { let q = enter.distanceTo(o) + 0.05; for (let i = 0; i < 6000 && q < best; i++, q += 0.4) { const x = o.x + d.x * q, y = o.y + d.y * q, z = o.z + d.z * q; if (y < QUAY || !B.containsPoint(V.set(x, y, z))) break; const b = this.containers.at(x, -z, Math.floor((y - QUAY - 0.1) / CONTAINER.h)); if (b) { best = q; id = 'BOX-' + b.id; break; } } }
    const w = this.work.pick(ray); if (w && w.d < best) { best = w.d; id = w.id; } const u = this.terminals.pick(ray); if (u && u.d < best) { best = u.d; id = u.id; }
    const e = this.response.pick(ray); if (e && e.d < best) { best = e.d; id = e.id; } const q = this.control.pick(ray); if (q && q.d < best) { best = q.d; id = q.id; }
    const ship = this.fleet.pick(ray); if (ship && ship.d < best) { best = ship.d; id = ship.id; }
    if (!id && d.y < 0) { const q = (QUAY - o.y) / d.y, x = o.x + d.x * q, y = -(o.z + d.z * q); const a = STATIC_ASSETS.find((k) => ['berth', 'solar', 'block', 'rail', 'cars'].includes(k.kind) && Math.abs(x - k.at[0]) < k.size[0] / 2 && Math.abs(y - k.at[1]) < Math.max(k.size[1] / 2, k.kind === 'berth' ? 26 : 0)); if (a) id = a.id; }
    return id;
  }
  dispose() {
    this.root.removeFromParent(); const seen = new Set<Material>();
    this.root.traverse((o) => { const m = o as Mesh; m.geometry?.dispose(); if ((o as { isInstancedMesh?: boolean }).isInstancedMesh) (o as unknown as { dispose(): void }).dispose(); for (const x of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) seen.add(x); });
    for (const x of seen) { const un = (x as unknown as { uniforms?: Record<string, { value: { isTexture?: boolean; dispose?(): void } | null }> }).uniforms; if (un) for (const v of Object.values(un)) if (v.value && typeof v.value === 'object' && v.value.isTexture) v.value.dispose!(); x.dispose(); }
    this.electric.dispose(); this.fleet.dispose(); this.containers.dispose(); shared.uLamps.value.dispose(); this.sun.dispose(); this.hemi.dispose();
  }
}
const quality2 = (q: Quality3) => (q === 'high' ? 900 : 650);
const FLASH = new Color('#dfe6ff'), tmp = new Color(), WHITE = new Color(1, 1, 1), MOON = new Vector3(-0.35, 0.8, 0.45).normalize(), MOONC = new Color('#9db6dc'), B = new Box3(), V = new Vector3();
