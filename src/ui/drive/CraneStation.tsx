import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { KEY, type Field, type Rig } from '@/engine/drive/hand';
import type { DriveView } from '@/engine/modules/drive';
import { assetName, t } from '@/i18n';
import { HAND } from '@/seed/drive';
import { CONTAINER, QUAY } from '@/seed/site';
import { goalNow, hand, input, press, seen, twist } from '@/store/hand';
import { sceneNow, useScene } from '@/store/scene';
import { useNum } from '@/store/twin';
import { fmt } from '../format';
import { coarse, Cockpit, Live, Stick, useEach, useSmall } from './parts';

const Scene = lazy(() => import('../port3d/Scene'));
let gl: boolean | undefined; export const hasGl = () => { if (gl === undefined) { const g = document.createElement('canvas').getContext('webgl2'); gl = !!g; g?.getExtension('WEBGL_lose_context')?.loseContext(); } return gl; };
/** The 3D port seen from the seat. The same scene as on the 3D page. */
export function Seat({ mode, place }: { mode: 'cabin' | 'bridge'; place: string }) {
  const set = useScene((s) => s.set), ready = useScene((s) => s.ready), small = coarse() || innerWidth < 900; useEffect(() => { set({ mode, place, selected: null, goto: null }); return () => set({ mode: 'orbit' }); }, [mode, place, set]);
  return <div className="absolute inset-0"><Suspense fallback={null}><Scene quality={small ? 'low' : 'medium'} dpr={small ? 1 : Math.min(devicePixelRatio, 1.5)} start={START} /></Suspense>{!ready && <span className="absolute bottom-2 left-2 rounded bg-panel/90 px-2 py-1 text-sm" role="status">{t('scene.loading')}</span>}</div>;
}
const START: [number, number, number, number, number, number] = [215, -70, 50, 215, 10, 5];

/** The next thing to do, in one line. */
export function stepOf(v: DriveView): string {
  const r = hand.rig, f = v.field; if (!v.active || !r || !f) return 'wait'; if (f.stop) return 'stop'; const g = goalNow(); if (r.held && (f.aim?.k === 'pick' || (!g && !f.spots.length))) return 'up';
  if (!g) return 'stack'; const dy = g.y - hand.y, dx = g.x - r.x, far = Math.abs(dy) > 3 || Math.abs(dx) > 2.4; if (r.down) { const fit = Math.abs(dy) < HAND.fit[v.help] && Math.abs(dx) < HAND.fit[v.help]; if (fit) return r.held ? 'unlock' : 'lock'; return 'up'; }
  if (far) return r.h < f.top - 3 ? 'up' : Math.abs(dx) > 2.4 ? (dx < 0 ? 'right' : 'left') : dy < 0 ? 'fore' : 'aft'; const fit = Math.abs(dy) < HAND.fit[v.help] && Math.abs(dx) < HAND.fit[v.help]; return !fit && r.h < g.h + 0.6 ? 'up' : !fit ? 'middle' : !r.still ? 'calm' : 'lower';
}
export function CraneStation({ v, tools, view }: { v: DriveView; tools: ReactNode; view: string }) {
  const [three, setThree] = useState(() => view !== '2d' && hasGl()), [slow, setSlow] = useState(false), wind = useNum('ENV.WIND'); const touch = coarse(), small = useSmall();
  const spot = useRef(''); useEach(() => { const w = sceneNow.world, r = seen(); if (w && v.help > 0) { const q = goalNow(), k = q ? `${q.x.toFixed(1)} ${q.y.toFixed(1)} ${q.h.toFixed(1)}` : ''; if (k !== spot.current || !w.framed) { spot.current = k; const len = r?.len ?? 40; w.mark(q ? [q.x, q.y, QUAY + q.h - CONTAINER.h] : null, [len > 30 ? 12.2 : 6.1, 2.44, CONTAINER.h]); w.framed = true; } } if (w) w.work.hand = r ? { id: v.asset, x: r.x, t: r.t, y: hand.y, h: r.h, len: r.len } : null; });
  useEffect(() => () => { if (sceneNow.world) sceneNow.world.work.hand = null; input.slow = false; }, []);
  const g = () => goalNow(), r = () => hand.rig, n = (x: number | undefined, d = 1) => (x === undefined ? '–' : `${fmt(Math.abs(x) < 0.05 ? 0 : x, d)} m`);
  return <Cockpit name={`${t('drv.name.' + v.station)}: ${assetName(v.asset)}`} tools={<>{hasGl() && <button className="btn shrink-0" aria-label={t(three ? 'drv.to2' : 'drv.to3')} onClick={() => setThree(!three)}>{small ? (three ? '2D' : '3D') : t(three ? 'drv.to2' : 'drv.to3')}</button>}{tools}</>}>
    <div className="relative min-h-0 flex-1 overflow-hidden">
      {three && <Seat mode="cabin" place={v.asset} />}
      <div className={three ? 'absolute top-16 right-2 h-[44%] w-[34%] max-w-md overflow-hidden rounded-md border border-line bg-panel/90 shadow max-sm:hidden pointer-coarse:h-[36%]' : 'absolute inset-0 bg-panel pt-14 pointer-coarse:pb-8 max-sm:pt-40 max-sm:pb-56'}><Side v={v} /></div>
      <div className="pointer-events-none absolute inset-x-2 top-2 flex flex-wrap items-start gap-1.5 max-sm:grid max-sm:grid-cols-3"><Guide v={v} />
        <Live name={t('drv.across')} get={() => { const q = g(); return n(q ? Math.abs(q.y - hand.y) : undefined); }} tone={() => ok(g() ? Math.abs(g()!.y - hand.y) : 9, HAND.fit[v.help])} /><Live name={t('drv.along')} get={() => { const q = g(); return n(q && r() ? Math.abs(q.x - r()!.x) : undefined); }} tone={() => ok(g() && r() ? Math.abs(g()!.x - r()!.x) : 9, HAND.fit[v.help])} />
        <Live name={t('drv.above')} get={() => { const q = g(), a = r(); return n(q && a ? Math.max(0, a.h - q.h) : undefined); }} /><Live name={t('drv.sway')} get={() => (r() ? n(Math.abs(hand.y - seen()!.t)) : '–')} tone={() => ok(r() ? Math.abs(hand.y - r()!.t) : 0, 0.8)} />
        <Live name={t('drv.windNow')} get={() => `${fmt(wind, 1)} m/s`} /><Live name={t('drv.locks')} get={() => t(r()?.held ? 'drv.locked' : 'drv.open')} tone={() => (r()?.held ? 'var(--warn)' : 'var(--ok)')} /></div>
      <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-end justify-between gap-2 max-sm:flex-wrap">
        {touch && <div className="pointer-events-auto"><Stick side="l" label={t('drv.stickL')} x={[t('drv.k.left'), t('drv.k.right')]} y={[t('drv.k.' + (v.station === 'sts' ? 'sea' : 'fwd')), t('drv.k.' + (v.station === 'sts' ? 'land' : 'back'))]} /></div>}
          <div className={`pointer-events-auto flex flex-wrap gap-1.5 max-sm:order-first max-sm:w-full max-sm:justify-center ${touch ? 'justify-center' : 'mr-auto'}`}><Lock /><button className="btn" onClick={() => press(KEY.size)}>{t('drv.size')}</button><button className={`btn ${slow ? 'btn-on' : ''}`} aria-pressed={slow} onClick={() => { input.slow = !slow; setSlow(!slow); }}>{t('drv.slow')}</button></div>
        {touch && <div className="pointer-events-auto"><Stick side="r" label={t('drv.stickR')} y={[t('drv.k.up'), t('drv.k.down')]} /></div>}
      </div>
    </div>
  </Cockpit>;
}
const ok = (v: number, lim: number) => (v <= lim ? 'var(--ok)' : 'var(--ink)');
/** Reads what the locks do now. */
function Lock() { const [held, setHeld] = useState(false); useEach(() => { const h = !!hand.rig?.held; if (h !== held) setHeld(h); }); return <button className="btn btn-on" onClick={twist}>{t(held ? 'drv.unlockB' : 'drv.lockB')}</button>; }
function Guide({ v }: { v: DriveView }) {
  const el = useRef<HTMLParagraphElement>(null), note = useRef<HTMLParagraphElement>(null); useEach(() => { const s = t(`drv.step.${stepOf(v)}`), a = el.current; if (a && a.textContent !== s) a.textContent = s; const r = hand.rig, m = r?.note && r.n - r.at < 90 && !['locked', 'free'].includes(r.note) ? t('drv.note.' + r.note) : ''; if (note.current && note.current.textContent !== m) { note.current.textContent = m; note.current.hidden = !m; } });
  return <div className="w-64 rounded-md max-sm:col-span-full max-sm:w-full low:w-52 border border-line bg-panel/95 px-3 py-1.5 shadow-sm"><p ref={el} className="font-semibold low:text-sm" data-step /><p ref={note} hidden className="mt-1 text-sm text-crit" role="status" /></div>;
}
/** The crane from the side, to scale. Moving parts are placed at each picture without React. */
export function Side({ v }: { v: DriveView }) {
  const f = v.field, last = useRef<Field | null>(null); const F = f ?? last.current; useEffect(() => { if (f) last.current = f; }, [f]); const tide = useNum('ENV.TIDE');
  const tr = useRef<SVGGElement>(null), ropes = useRef<SVGPathElement>(null), sp = useRef<SVGGElement>(null), bx = useRef<SVGRectElement>(null), way = useRef<SVGGElement>(null), here = useRef<SVGGElement>(null), sts = v.station === 'sts', y0 = F?.y0 ?? 0;
  const place = (r: Rig | null) => { if (!r) return; const x = r.t - y0, y = hand.y - y0, top = sts ? 41 : 19; tr.current?.setAttribute('transform', `translate(${x} ${-top})`); ropes.current?.setAttribute('d', `M${x - 1} ${-top}L${y - 1} ${-r.h - 0.8}M${x + 1} ${-top}L${y + 1} ${-r.h - 0.8}`); sp.current?.setAttribute('transform', `translate(${y} ${-r.h})`); if (bx.current) bx.current.style.display = r.held ? '' : 'none'; const g = goalNow(); if (way.current) { way.current.style.display = g ? '' : 'none'; if (g) way.current.setAttribute('transform', `translate(${g.y - y0} ${-g.h})`); } if (here.current) { here.current.style.display = g ? '' : 'none'; if (g) here.current.setAttribute('transform', `translate(${Math.max(-10, Math.min(10, r.x - g.x)) * (sts ? 2 : 0.75)} 0)`); } };
  useEach(() => place(seen())); if (!F) return <p className="grid h-full place-items-center p-4 text-center text-mute">{t('drv.step.wait')}</p>;
  const [x0, x1, hi, lo] = sts ? [-64, 48, 50, -20] : [-3.5, 25, 24, -2.6], C = CONTAINER.h, cx = (x0 + x1) / 2, k = sts ? 1 : 0.32;
  return <svg viewBox={`${x0} ${-hi} ${x1 - x0} ${hi - lo}`} className="h-full w-full" role="img" aria-label={t('drv.side')}>
    {sts ? <><rect x="-64" y={QUAY - tide} width="64" height="30" fill="var(--water)" /><rect x="-1" y="0" width="60" height="30" fill="var(--sunk)" stroke="var(--dead)" strokeWidth=".3" /></> : <rect x="-9" y="0" width="60" height="9" fill="var(--sunk)" stroke="var(--dead)" strokeWidth=".1" />}
    {F.floor.map(([a, b, h], i) => { const beam = sts && h === 17.6, ship = sts && b < 0, low = ship ? -19 : 0, truck = !ship && b - a < 2.6 && h < 5; if (ship && b - a > 8) return <path key={i} d={`M${a} ${-h}H${b}V14L${b - 3} 18H${a + 3}L${a} 14Z`} fill="var(--dead)" opacity=".55" />; return <g key={i}><rect x={a - y0} y={-h} width={b - a} height={Math.max(0.1, h - low)} fill={beam ? 'var(--dead)' : ship || !truck ? 'var(--c3)' : 'var(--c2)'} opacity={beam ? 1 : 0.55} />{!beam && !truck && Array.from({ length: Math.min(16, Math.floor((h - low) / C)) }, (_, n) => <path key={n} d={`M${a - y0} ${-h + n * C}h${b - a}`} stroke="var(--panel)" strokeWidth={0.25 * k + 0.05} />)}</g>; })}
    <path d={sts ? 'M-62 -44H46M4 -44V0M34 -44V0M4 -44V-66' : 'M-2.200 0V-20.500H21.500V0'} fill="none" stroke="var(--ink)" strokeWidth={sts ? 1.2 : 0.5} opacity=".7" />
    {v.help > 0 && F.spots.map((s, i) => <rect key={i} x={s.y - y0 - 1.2} y={-s.h} width="2.4" height={C} fill="none" stroke="var(--ok)" strokeWidth=".09" strokeDasharray=".5 .3" />)}
    <g ref={way} stroke="var(--accent)" fill="none" strokeWidth={0.6 * k}><path d={`M${-3 * k - 1} ${-4 * k}L0 ${-0.6 * k}L${3 * k + 1} ${-4 * k}M0 ${-0.6 * k}V${-8 * k}`} /></g>
    <path ref={ropes} stroke="var(--ink)" strokeWidth={0.25 * k + 0.03} fill="none" /><g ref={tr}><rect x={-2.5 * k - 0.6} y={-1.2 * k} width={5 * k + 1.2} height={2.2 * k} fill="var(--c1)" /></g><g ref={sp}><rect x="-1.22" y={-0.9 * (sts ? 1.2 : 0.6)} width="2.44" height={sts ? 1 : 0.5} fill="var(--warn)" /><rect ref={bx} x="-1.22" y="0" width="2.44" height={C} fill="var(--c2)" stroke="var(--ink)" strokeWidth=".1" /></g>
    <g transform={`translate(${sts ? 24 : cx} ${sts ? 9 : 1.4})`}><path d={`M${sts ? -20 : -7.5} 0H${sts ? 20 : 7.5}M0 ${-2 * k}V${2 * k}`} stroke="var(--mute)" strokeWidth={0.4 * k} /><g ref={here}><circle r={1.7 * k} fill="var(--accent)" /></g><text y={(sts ? 4 : 1.1)} textAnchor="middle" fontSize={sts ? 2 : 0.7} fill="var(--mute)">{t('drv.gantryBar')}</text></g>
  </svg>;
}
