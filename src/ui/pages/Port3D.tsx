import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { assetName, t } from '@/i18n';
import { ASSETS } from '@/seed/assets';
import { VIEWPOINTS } from '@/seed/site';
import { camNow, useScene, useScenePrefs, type Cam, type Mode } from '@/store/scene';
import { useView } from '@/store/twin';
import { useNow } from '@/store/learn';
import type { CallsView } from '@/engine/modules/calls';
import { pad } from '@/three/rig';
import { Icon } from '../icons';
import { PHONE, useMedia } from '../media';
import { scrolls } from '../scrolls';
import { Labels } from '../port3d/Labels';
import { MiniMap } from '../port3d/MiniMap';
import { Find, Info, INSIDE, Layers, Views, type Tab } from '../port3d/Panel';
import Scene, { defaultCam, isShip } from '../port3d/Scene';

const MODES: Mode[] = ['orbit', 'follow', 'bridge', 'walk', 'tower', 'cabin', 'inside', 'under'];
const TABS: [Tab, string][] = [['info', 'port3d'], ['find', 'trace'], ['layers', 'yard'], ['views', 'overview']];
const wide = () => matchMedia('(min-width: 1024px)').matches;
let glOk: boolean | undefined;
const hasGl = () => { if (glOk === undefined) { const g = document.createElement('canvas').getContext('webgl2'); glOk = !!g; g?.getExtension('WEBGL_lose_context')?.loseContext(); } return glOk; };

export default function Port3D() {
  const [params] = useSearchParams(); const mode = useScene((s) => s.mode), place = useScene((s) => s.place), ready = useScene((s) => s.ready), auto = useScene((s) => s.auto), labels = useScene((s) => s.layers.labels), selected = useScene((s) => s.selected), set = useScene((s) => s.set), fly = useScene((s) => s.fly);
  const phone = useMedia(PHONE);
  const fleet = useView<CallsView>('calls'), moving = fleet?.ships.filter((s) => !s.moor) ?? [], ships = fleet?.ships ?? [];
  const choice = useScenePrefs((s) => s.quality), map = useScenePrefs((s) => s.map), setP = useScenePrefs((s) => s.set); const quality = choice === 'auto' ? auto : choice;
  const [tab, setTab] = useState<Tab | null>(() => (wide() && !useNow.getState().now ? 'info' : null)), [full, setFull] = useState(false); const [ok] = useState(hasGl), box = useRef<HTMLDivElement>(null);
  const start = useMemo<Cam>(() => { const c = params.get('cam')?.split(',').map(Number); return c?.length === 6 && c.every(Number.isFinite) ? (c as Cam) : defaultCam(params.get('view') ?? 'port'); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    document.title = `${t('page.port3d')} · ${t('app.name')}`;
    const m = params.get('mode') as Mode | null, s = params.get('select'); set({ mode: m && MODES.includes(m) ? m : 'orbit', place: params.get('place') ?? '', goto: null, selected: s && (ASSETS.has(s) || isShip(s) || s.startsWith('BOX-')) ? s : null, auto: wide() ? 'medium' : 'low' });
    return () => set({ goto: null, mode: 'orbit' });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (selected && !useNow.getState().now) setTab((o) => (o === 'find' || o === null || o === 'layers' || o === 'views' ? 'info' : o)); }, [selected]);
  useEffect(() => { // keys work while the 3D area has the focus
    const el = box.current!; const K: Record<string, [('x' | 'y' | 'z'), number]> = { KeyW: ['y', 1], ArrowUp: ['y', 1], KeyS: ['y', -1], ArrowDown: ['y', -1], KeyA: ['x', -1], ArrowLeft: ['x', -1], KeyD: ['x', 1], ArrowRight: ['x', 1], KeyE: ['z', 1], KeyQ: ['z', -1] };
    const f = (v: number) => (e: KeyboardEvent) => { const tag = (e.target as HTMLElement).tagName; if (v && (tag === 'INPUT' || tag === 'SELECT' || !el.contains(document.activeElement) || e.ctrlKey || e.metaKey)) return; if (e.key === 'Shift') pad.fast = !!v; if (e.key === 'Escape' && v) { setFull(false); set({ mode: 'orbit' }); } const k = K[e.code]; if (k) { pad[k[0]] = v ? k[1] : 0; if (v) e.preventDefault(); } };
    const d = f(1), u = f(0), stop = () => { pad.x = pad.y = pad.z = 0; pad.fast = false; }; addEventListener('keydown', d); addEventListener('keyup', u); addEventListener('blur', stop); return () => { stop(); removeEventListener('keydown', d); removeEventListener('keyup', u); removeEventListener('blur', stop); };
  }, [set]);
  const link = () => { const q = new URLSearchParams(); if (mode === 'orbit') q.set('cam', camNow.cam.map((n) => Math.round(n)).join(',')); else { q.set('mode', mode); if (place) q.set('place', place); } if (selected) q.set('select', selected); return `${location.origin}/port3d?${q}`; };
  const go = (m: Mode) => { set({ mode: m, goto: null, place: m === 'inside' ? (INSIDE.some((b) => b.id === selected) ? selected! : INSIDE[0]!.id) : m === 'bridge' || m === 'follow' ? (selected && isShip(selected) && (m === 'follow' || selected.startsWith('SHIP')) ? selected : (moving[0] ?? ships[0])?.id ?? '') : m === 'cabin' ? (selected?.startsWith('STS') ? selected : 'STS-3') : '' }); box.current?.focus({ preventScroll: true }); };
  const moves = mode === 'walk' || mode === 'inside' || mode === 'under'; const dpr = Math.min(devicePixelRatio, quality === 'low' ? 1 : quality === 'medium' ? 1.5 : 2);
  const chip = 'rounded-lg border border-line bg-panel/95 shadow-sm';
  const pick = <>
          {mode === 'orbit' && <select className={`field min-w-0 max-sm:flex-1 ${chip}`} aria-label={t('scene.goView')} value="" onChange={(e) => fly({ cam: defaultCam(e.target.value) })}><option value="">{t('scene.goView')}</option>{VIEWPOINTS.map((v) => <option key={v.id} value={v.id}>{t('scene.view.' + v.id)}</option>)}</select>}
          {mode === 'inside' && <select className={`field min-w-0 max-sm:flex-1 ${chip}`} aria-label={t('scene.mode.inside')} value={place} onChange={(e) => set({ place: e.target.value })}>{INSIDE.map((b) => <option key={b.id} value={b.id}>{assetName(b.id)}</option>)}</select>}
          {(mode === 'bridge' || mode === 'follow') && <select className={`field min-w-0 max-sm:flex-1 ${chip}`} aria-label={t('scene.whichShip')} value={place} onChange={(e) => set({ place: e.target.value, selected: e.target.value })}>{ships.map((s) => <option key={s.id} value={s.id}>{`${assetName(s.id)}: ${t('ship.status.' + s.status).toLowerCase()}`}</option>)}{!ships.some((s) => s.id === place) && place && <option value={place}>{assetName(place)}</option>}</select>}
          {mode === 'cabin' && <select className={`field min-w-0 max-sm:flex-1 ${chip}`} aria-label={t('scene.mode.cabin')} value={place} onChange={(e) => set({ place: e.target.value })}>{[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={`STS-${n}`}>{assetName(`STS-${n}`)}</option>)}</select>}
  </>;
  const touch = matchMedia('(pointer: coarse)').matches;
  const content = { info: <Info />, find: <Find />, layers: <Layers />, views: <Views link={link} /> };
  return <div className={full ? 'fixed inset-0 z-40 flex bg-bg pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]' : 'relative -m-3 flex h-[calc(100%+1.5rem)] overflow-hidden lg:-m-4 lg:h-[calc(100%+2rem)]'}>
    <div ref={box} tabIndex={0} role="application" aria-label={t('scene.area')} onPointerDown={() => box.current?.focus({ preventScroll: true })} className="relative min-w-0 flex-1 overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset">
      {ok ? <Scene quality={quality} dpr={dpr} start={start} /> : <p className="grid h-full place-items-center p-6 text-center">{t('scene.noGl')}</p>}
      {labels && ok && mode !== 'inside' && mode !== 'under' && <Labels />}
      <div className="pointer-events-none absolute inset-x-2 top-2 flex flex-col items-start gap-2">
        <div className="pointer-events-auto flex w-full items-center gap-1.5 sm:w-auto sm:max-w-full">
          <h1 className="sr-only">{t('page.port3d')}</h1>
          {phone ? <select className={`field min-w-0 font-semibold ${chip}`} aria-label={t('scene.camera')} value={mode} onChange={(e) => go(e.target.value as Mode)}>{MODES.map((m) => <option key={m} value={m}>{t('scene.mode.' + m)}</option>)}</select> : <div role="group" aria-label={t('scene.camera')} ref={scrolls} className={`noscroll flex min-w-0 gap-1 overflow-x-auto p-1 ${chip}`}>{MODES.map((m) => <button key={m} aria-pressed={mode === m} className={`btn shrink-0 border-transparent px-2.5 ${mode === m ? 'btn-on' : ''}`} onClick={() => go(m)}>{t('scene.mode.' + m)}</button>)}</div>}{phone && pick}
          <button className={`btn ml-auto shrink-0 ${chip}`} onClick={() => setFull(!full)} aria-label={t(full ? 'common.close' : 'common.fullView')} title={t(full ? 'common.close' : 'common.fullView')}><Icon name={full ? 'close' : 'full'} size={18} /></button>
        </div>
        <div className="pointer-events-auto flex flex-wrap gap-1.5">{!phone && pick}
          {!ready && ok && <span className={`px-2.5 py-1.5 text-sm ${chip}`} role="status">{t('scene.loading')}</span>}
        </div>
      </div>
      {moves && <Pad up={mode === 'under'} />}
      <div className="pointer-events-none absolute right-2 bottom-2 left-2 flex items-end justify-between gap-2">
        <div className={`pointer-events-auto p-1.5 max-sm:hidden ${chip} ${map ? 'w-56' : ''} low:hidden`}>{map && <MiniMap />}<button className="flex w-full cursor-pointer items-center justify-between gap-2 rounded px-1 pt-1 text-xs text-mute" aria-expanded={map} onClick={() => setP({ map: !map })}>{t('scene.map')}<Icon name="down" size={14} className={map ? '' : 'rotate-180'} /></button></div>
        <p className="rounded bg-[#0d1a23]/70 px-2 py-1 text-xs text-white max-sm:hidden low:hidden">{t((mode === 'orbit' || mode === 'follow' ? 'scene.helpOrbit' : moves ? 'scene.helpWalk' : 'scene.helpLook') + (touch ? 'Touch' : ''))}</p>
        <div className={`pointer-events-auto ml-auto flex gap-1 p-1 max-sm:w-full max-sm:[&>*]:flex-1 lg:hidden ${chip} ${tab ? 'hidden' : ''}`}><TabBar tab={tab} onTab={setTab} /></div>
      </div>
    </div>
    <aside aria-label={t('scene.panel')} className={`z-10 flex flex-col border-line bg-panel max-lg:absolute max-lg:inset-x-0 max-lg:bottom-0 max-lg:h-[46%] max-lg:rounded-t-xl max-lg:border-t max-lg:shadow-lg low:top-0 low:left-auto low:h-auto low:w-80 low:rounded-none low:border-t-0 low:border-l lg:w-80 lg:border-l ${tab ? '' : 'hidden'}`}>
      <div className="flex gap-1 border-b border-line p-1.5"><TabBar tab={tab} onTab={setTab} /><button className="btn ml-auto" aria-label={t('common.close')} onClick={() => setTab(null)}><Icon name="close" size={16} /></button></div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">{tab && content[tab]}</div>
    </aside>
    {!tab && <button className={`btn absolute top-2 right-2 z-10 max-lg:hidden ${chip}`} onClick={() => setTab('info')}><Icon name="left" size={16} />{t('scene.panel')}</button>}
  </div>;
}
const TabBar = ({ tab, onTab }: { tab: Tab | null; onTab: (x: Tab | null) => void }) => <>{TABS.map(([k]) => <button key={k} aria-pressed={tab === k} className={`btn px-2.5 ${tab === k ? 'btn-on' : 'border-transparent'}`} onClick={() => onTab(k)}>{t('scene.tab.' + k)}</button>)}</>;
/** Movement buttons for touch and mouse. */
function Pad({ up }: { up: boolean }) {
  const hold = (k: 'x' | 'y' | 'z', v: number) => ({ onPointerDown: (e: React.PointerEvent) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); pad[k] = v; }, onPointerUp: () => { pad[k] = 0; }, onPointerCancel: () => { pad[k] = 0; } });
  const b = 'btn size-12 touch-none bg-panel/90 p-0 select-none';
  return <div className="absolute bottom-20 left-3 low:bottom-3 grid grid-cols-3 gap-1 sm:bottom-52" role="group" aria-label={t('scene.move')}><span>{up && <button className={b} aria-label={t('scene.up')} {...hold('z', 1)}><Icon name="plus" /></button>}</span><button className={b} aria-label={t('scene.forward')} {...hold('y', 1)}><Icon name="down" className="rotate-180" /></button><span>{up && <button className={b} aria-label={t('scene.down')} {...hold('z', -1)}><Icon name="minus" /></button>}</span><button className={b} aria-label={t('scene.left')} {...hold('x', -1)}><Icon name="left" /></button><button className={b} aria-label={t('scene.back')} {...hold('y', -1)}><Icon name="down" /></button><button className={b} aria-label={t('scene.right')} {...hold('x', 1)}><Icon name="right" /></button></div>;
}
