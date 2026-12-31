import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { CameraControls } from '@react-three/drei';
import { ACESFilmicToneMapping, Ray as RAY, Vector3, type PerspectiveCamera } from 'three';
import { ASSETS } from '@/seed/assets';
import { STS, VIEWPOINTS } from '@/seed/site';
import { camNow, sceneNow, useScene, type Cam, type Quality3 } from '@/store/scene';
import { allBoxes, command, shipCells, simNow, useTwin } from '@/store/twin';
import { World } from '@/three/world';
import { DIM } from '@/three/models/ships';
import { aim, moveLook, onBridge, onCrane, pad, readLook, startOf, type Look } from '@/three/rig';

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export let world: World | null = null;
declare global { interface Window { __port3d?: { calls: number; triangles: number; geometries: number; textures: number; frames: number; ms: number; ready: boolean; quality: string; scene: typeof useScene; run: typeof command; time: typeof simNow; ships: { id: string; kind: string; status: string }[] } } }

export default function Scene({ quality, dpr, start }: { quality: Quality3; dpr: number; start: Cam }) {
  return <Canvas key={quality} shadows={quality !== 'low' ? 'percentage' : false} dpr={dpr} gl={{ antialias: quality !== 'low', powerPreference: 'high-performance', toneMapping: ACESFilmicToneMapping, toneMappingExposure: 1.05 }} camera={{ fov: 50, near: 1, far: 42000, position: [start[0], start[2], -start[1]] }} style={{ touchAction: 'none' }} tabIndex={-1} aria-hidden="true">
    <Port quality={quality} start={start} />
  </Canvas>;
}
function Port({ quality, start }: { quality: Quality3; start: Cam }) {
  const { scene, gl, camera: c0, size } = useThree(); const camera = c0 as PerspectiveCamera;
  const ref = useRef<World | null>(null), controls = useRef<CameraControls>(null), look = useRef<Look>({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }), focus = useMemo(() => new Vector3(start[3], start[5], -start[4]), [start]);
  const from = useRef<{ p: Look; k: number } | null>(null), slow = useRef({ t: 0, n: 0, wait: 3 }), ray = useRef<{ x: number; y: number; moved: boolean; id: number } | null>(null);
  const mode = useScene((s) => s.mode), place = useScene((s) => s.place), go = useScene((s) => s.goto), layers = useScene((s) => s.layers), opened = useScene((s) => s.opened), selected = useScene((s) => s.selected);
  const orbit = mode === 'orbit' || mode === 'follow', near = useRef('');
  useEffect(() => {
    const w = new World(quality); ref.current = world = sceneNow.world = w; w.attach(scene); w.still = calm(); let live = true; gl.info.autoReset = true;
    let turn = 0, loaded = false; const all = () => { const n = ++turn; loaded = false; void allBoxes().then((b) => { if (live && n === turn) { w.load(b); loaded = true; useScene.getState().set({ ready: true }); } }); }; all();
    w.work.want = (call) => { const n = turn; void shipCells(call).then((c) => { if (live && n === turn && c) w.work.plan(call, c); }); };
    const stop = useTwin.subscribe((st, old) => { if (!st.snap || st.snap === old.snap) return; if (st.snap.full) all(); else if (loaded) w.change(st.snap.cargo); });
    return () => { live = false; stop(); w.dispose(); ref.current = null; if (world === w) world = sceneNow.world = null; scene.fog = null; useScene.getState().set({ ready: false }); };
  }, [quality, scene, gl]);
  useEffect(() => { for (const [k, v] of Object.entries(layers)) ref.current?.layer(k as keyof typeof layers, v); }, [layers, quality]);
  useEffect(() => { for (const [k, v] of Object.entries(opened)) ref.current?.open(k, v); }, [opened, quality]);
  useEffect(() => { ref.current?.room(mode === 'inside' ? place : mode === 'tower' ? 'VTS' : (Object.keys(opened).find((k) => opened[k]) ?? null)); }, [mode, place, opened, quality]);
  useEffect(() => { const a = selected && !moving(selected) ? ASSETS.get(selected) : null; if (a) ref.current?.mark(a.at, a.size); else if (selected) { ref.current?.mark(null); if (ref.current) ref.current.chosen = selected; } else ref.current?.mark(null); ref.current?.overlay.select(selected); }, [selected, quality]);
  // Change of mode: first person modes start at their place, the free camera starts where the eye was.
  const was = useRef(false);
  useEffect(() => {
    if (orbit) { if (was.current && controls.current) { const l = readLook(camera), d = 40; void controls.current.setLookAt(l.x, Math.max(l.z, 9), -l.y, l.x - Math.sin(l.yaw) * d, 6, -(l.y + Math.cos(l.yaw) * d), false); if (!useScene.getState().goto) void controls.current.dolly(-60, !calm()); } was.current = false; }
    else { const now = readLook(camera); const near = { ...now, x: focus.x, y: -focus.z }; look.current = startOf(mode, place, near, (i) => { const c = ref.current?.work.cabin(`STS-${i + 1}`); return { x: c?.x ?? STS.x(i), trolley: STS.seaRail - (c?.y ?? 18) }; }); from.current = calm() ? null : { p: now, k: 0 }; was.current = true; }
  }, [mode, place, orbit, camera, focus]);
  useEffect(() => { // the first position
    const c = controls.current; if (c && !was.current) void c.setLookAt(start[0], start[2], -start[1], start[3], start[5], -start[4], false);
  }, [start]);
  useEffect(() => {
    const c = controls.current; if (!go || !c) return; const smooth = !calm();
    if (go.cam) { const [x, y, z, a, b, d] = go.cam; void c.setLookAt(x, z, -y, a, d, -b, smooth); }
    else if (go.asset && isShip(go.asset)) { const i = ref.current?.fleet.items.get(go.asset); if (i) { const r = DIM[i.kind].L * 0.95 + 25, p = i.now; void c.setLookAt(p.x + r * 0.7, r * 0.42 + 8, -(p.y - r * 0.75), p.x, 8, -p.y, smooth); } }
    else if (go.asset) { const a = ref.current?.where(go.asset), s = ASSETS.get(go.asset); if (!a && !s) return; const at: [number, number, number] = a ? [a.x, a.y, a.z] : s!.at, sz = a ? a.size : s!.size; const r = Math.min(420, Math.max(16, Math.hypot(sz[0]!, sz[1]! * 0.6, sz[2]!) * 1.25)); const cx = at[0], cy = at[2] + sz[2]! * 0.45, side = at[1] > 430 ? 1 : -1; void c.setLookAt(cx + r * 0.62, cy + r * 0.5, -(at[1] + side * r * 0.75), cx, cy, -at[1], smooth); }
  }, [go]);
  useEffect(() => { // pointer: a short press selects, a drag looks around in first person modes
    const el = gl.domElement;
    const down = (e: PointerEvent) => { ray.current = { x: e.clientX, y: e.clientY, moved: false, id: e.pointerId }; if (!orbit) el.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => { const r = ray.current; if (!r || r.id !== e.pointerId) return; const dx = e.clientX - r.x, dy = e.clientY - r.y; if (!r.moved && Math.hypot(dx, dy) < 6) return; r.moved = true; if (orbit) return; const l = look.current, k = 0.0042 * (camera.fov / 50); l.yaw += dx * k; l.pitch = Math.max(-1.5, Math.min(1.5, l.pitch + dy * k)); r.x = e.clientX; r.y = e.clientY; };
    const up = (e: PointerEvent) => { const r = ray.current; ray.current = null; if (!r || r.moved) return; const b = el.getBoundingClientRect(); const w = ref.current; if (!w) return; CAST.x = ((e.clientX - b.left) / b.width) * 2 - 1; CAST.y = 1 - ((e.clientY - b.top) / b.height) * 2; const o = camera.position.clone(), d = new Vector3(CAST.x, CAST.y, 0.5).unproject(camera).sub(o).normalize(); useScene.getState().set({ selected: w.pick(new RAY(o, d)) }); };
    const wheel = (e: WheelEvent) => { if (orbit) return; e.preventDefault(); camera.fov = Math.min(75, Math.max(12, camera.fov * (e.deltaY > 0 ? 1.08 : 0.925))); camera.updateProjectionMatrix(); };
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('wheel', wheel, { passive: false });
    return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('wheel', wheel); if (camera.fov !== 50) { camera.fov = 50; camera.updateProjectionMatrix(); } };
  }, [gl, orbit, camera]);
  useFrame((_, dt) => {
    const w = ref.current, s = useTwin.getState().snap; if (!w || !s) return;
    w.fleet.own = mode === 'bridge' ? place : null;
    if (mode === 'follow' && controls.current) { // the camera keeps its place beside the ship
      const i = w.fleet.items.get(place), c = controls.current, o = i ? null : w.where(place); if (o) { const r = Math.max(26, o.size[0] * 1.6), p = [o.x, o.y] as const; if (near.current !== place) { near.current = place; void c.setLookAt(p[0] - r * 0.8, o.z + r * 0.62, -(p[1] - r * 0.9), p[0], o.z + 2, -p[1], false); } else void c.moveTo(p[0], o.z + 2, -p[1], !calm()); } else if (!i) { if (w.fleet.view) useScene.getState().set({ mode: 'orbit' }); }
      else { const p = i.now, big = DIM[i.kind].L, y = Math.min(14, big * 0.1); if (near.current !== place) { near.current = place; const r = big * 0.9 + 22, fx = Math.sin(p.psi), fy = Math.cos(p.psi); void c.setLookAt(p.x - fx * r * 0.8 + fy * r * 0.62, r * 0.36 + 6, -(p.y - fy * r * 0.8 - fx * r * 0.62), p.x, y, -p.y, false); } else void c.moveTo(p.x, y, -p.y, false); }
    } else near.current = '';
    if (orbit) { const c = controls.current; if (c) { if (pad.x || pad.y) { const v = Math.max(20, c.distance) * dt * 0.7; void c.truck(pad.x * v, 0, false); void c.forward(pad.y * v, false); } c.getTarget(focus); } }
    else { let l = look.current; if (mode === 'bridge') { const b = onBridge(w, place, l); if (!b) { if (w.fleet.view) useScene.getState().set({ mode: 'orbit' }); return; } l = b; } else if (mode === 'cabin') l = onCrane(w, place, l); else moveLook(l, mode, place, Math.min(dt, 0.1), w); const f = from.current; if (f && f.k < 1) { f.k = Math.min(1, f.k + dt / 1.1); const e = f.k * f.k * (3 - 2 * f.k); const dy = Math.atan2(Math.sin(l.yaw - f.p.yaw), Math.cos(l.yaw - f.p.yaw)); aim(camera, { x: f.p.x + (l.x - f.p.x) * e, y: f.p.y + (l.y - f.p.y) * e, z: f.p.z + (l.z - f.p.z) * e, yaw: f.p.yaw + dy * e, pitch: f.p.pitch + (l.pitch - f.p.pitch) * e }); } else aim(camera, l); focus.set(l.x - Math.sin(l.yaw) * 25, l.z, -(l.y + Math.cos(l.yaw) * 25)); }
    gl.toneMappingExposure = mode === 'cabin' ? 1.05 + 2.6 * (1 - w.day) : 1.05; const wide = mode === 'cabin' && camera.fov === 50; if (wide) { camera.fov = 62; camera.updateProjectionMatrix(); } // the driver sees by the floodlights of the crane
    w.update(dt, simNow(), s, camera, focus, gl, size.height * gl.getPixelRatio());
    camNow.cam = [camera.position.x, -camera.position.z, camera.position.y, focus.x, -focus.z, focus.y]; camNow.heading = Math.atan2(focus.x - camera.position.x, -(focus.z - camera.position.z)); for (const f of camNow.listeners) f();
    const q = slow.current; if (q.wait > 0) q.wait -= dt; else if (document.visibilityState === 'visible') { q.t += dt; q.n++; if (q.t > 4) { const fps = q.n / q.t; q.t = q.n = 0; const a = useScene.getState().auto; if (fps < 24 && a !== 'low') useScene.getState().set({ auto: a === 'high' ? 'medium' : 'low' }); } }
    const i = gl.info; window.__port3d = { calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures, frames: (window.__port3d?.frames ?? 0) + 1, ms: dt * 1000, ready: useScene.getState().ready, quality, scene: useScene, run: command, time: simNow, ships: w.fleet.view?.ships ?? [] };
  });
  return orbit ? <CameraControls ref={controls} makeDefault minDistance={5} maxDistance={16000} maxPolarAngle={Math.PI * 0.495} dollyToCursor smoothTime={0.28} draggingSmoothTime={0.09} /> : null;
}
/** Things that never stay in one place, so their place comes from the drawing. */
export const moving = (id: string) => /^(BOX|STS|RTG|RMG|TT|TRK|TRN|UNL|MHC|BARGE|GTR|GT|LT|FT|CC|BUS|SHIP|TUG|PILOT|FIRE|FOAM|MED|HAZ|RESCUE|PATROL|GUARD|CITY|OSR|DRG|LIFT|VAN)-/.test(id);
export const isShip = (id: string) => /^(SHIP|TUG|PILOT)-\d+$/.test(id);
/** On an upright screen the whole port fits only when the camera looks along the quay. */
const TALL: Cam = [-1750, -1050, 900, 330, 60, 0];
export const defaultCam = (id = 'port'): Cam => { if (id === 'port' && innerWidth < 640 && innerHeight > innerWidth) return [...TALL]; const v = VIEWPOINTS.find((q) => q.id === id) ?? VIEWPOINTS[0]!; return [...v.from, ...v.to]; };
const CAST = { x: 0, y: 0 };
