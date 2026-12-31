import { useMemo, useState, type ReactNode } from 'react';
import { angleDiff } from '@/engine/core/math';
import { ends2, safeSpeed, TUG_AT } from '@/engine/drive/vessel';
import type { DriveView } from '@/engine/modules/drive';
import { side } from '@/engine/modules/calls';
import { assetName, t } from '@/i18n';
import { BERTHS } from '@/seed/site';
import { SHIP_TYPES } from '@/seed/ships';
import { helm } from '@/store/hand';
import { control, useNum, useTwin } from '@/store/twin';
import { useCalls } from '../components/Ships';
import { fmt } from '../format';
import { SpeedPick } from '../sim/RunBar';
import { coarse, Cockpit, READ, Stick, useSmall } from './parts';
import { hasGl, Seat } from './CraneStation';

const DEG = 180 / Math.PI, turn = (a: number) => ((Math.round(a * DEG) % 360) + 360) % 360;
export function shipStep(v: DriveView, end: number, x: number): string {
  const s = v.ship!; if (v.hit) return 'lines'; const e = Math.abs(angleDiff(end, s.psi)) * DEG, off = Math.abs(s.x - x); if (v.gap > 260) return e > 60 ? 'basin' : 'near'; if (e > 6) return 'parallel'; if (off > 40) return 'along'; if (v.gap > 25) return 'push'; return 'soft';
}
export function ShipStation({ v, tools, view }: { v: DriveView; tools: ReactNode; view: string }) {
  const [three, setThree] = useState(view === '3d'), [panel, setPanel] = useState(false), calls = useCalls(), row = calls.calls.find((c) => c.id === v.call), ship = calls.ships.find((q) => q.call === v.call), speed = useTwin((s) => s.snap!.speed), wind = useNum('ENV.WIND'), from = useNum('ENV.WDIR'), touch = coarse(), small = useSmall(); const s = v.ship;
  if (!s || !row || !ship) return <Cockpit name={t('drv.name.ship')} tools={tools}><p className="p-4 text-mute">{t('drv.step.wait')}</p></Cockpit>;
  const k = SHIP_TYPES[ship.kind], end = side({ kind: ship.kind, berth: row.berth } as never), quay = end > 0 ? -1 : 1, [bow, stern] = ends2(s, k.L, quay as 1 | -1), safe = safeSpeed(v.gap), fast = Math.max(bow, stern) > safe * 1.25 && v.gap < 200, num = (n: string, val: string, bad = false) => <div className={READ}><span>{n}</span><b className={`num whitespace-nowrap ${bad ? 'text-crit' : ''}`}>{val}</b></div>;
  return <Cockpit name={`${t('drv.name.ship')}: ${assetName(v.asset)}`} tools={<>{small ? <SpeedPick list={[1, 2, 5, 10]} speed={speed} onPick={(n) => void control({ speed: n, running: true })} /> : <span className="flex shrink-0 gap-1" role="group" aria-label={t('bar.speed')}>{[1, 2, 5, 10].map((n) => <button key={n} className={`btn num px-2.5 ${speed === n ? 'btn-on' : ''}`} aria-pressed={speed === n} onClick={() => void control({ speed: n, running: true })}>×{n}</button>)}</span>}{hasGl() && <button className="btn shrink-0" aria-label={t(three ? 'drv.toPlan' : 'drv.toBridge')} onClick={() => setThree(!three)}>{small ? (three ? '2D' : '3D') : t(three ? 'drv.toPlan' : 'drv.toBridge')}</button>}{touch && <button className={`btn shrink-0 lg:hidden ${panel ? 'btn-on' : ''}`} aria-pressed={panel} onClick={() => setPanel(!panel)}>{t('drv.orders')}</button>}{tools}</>}>
    <div className="flex min-h-0 flex-1 flex-col landscape:flex-row lg:flex-row"><div className="relative min-h-0 flex-1 overflow-hidden bg-sunk">
      {three ? <Seat mode="bridge" place={v.asset} /> : <Plan v={v} x={row.x} y={BERTHS.find((b) => b.id === row.berth)!.y} L={k.L} B={k.B} end={end} own={v.call} wind={wind} from={from} />}
      <div className="pointer-events-none absolute inset-x-2 top-2 flex flex-wrap items-start gap-1.5 max-sm:grid max-sm:grid-cols-5 max-sm:gap-1 low:gap-1"><div className="w-64 rounded-md max-sm:col-span-full max-sm:w-full low:w-full low:max-w-72 low:py-1 low:text-sm border border-line bg-panel/95 px-3 py-1.5 shadow-sm"><p className="font-semibold" data-step>{t('drv.ship.' + shipStep(v, end, row.x))}</p>{fast && <p className="mt-1 text-sm text-crit" role="status">{t('drv.tooFast')}</p>}</div>
        {num(t('drv.gap'), `${fmt(Math.max(0, v.gap), v.gap < 20 ? 1 : 0)} m`)}{num(t('drv.off'), `${fmt(Math.abs(s.x - row.x))} m`)}{num(t('drv.bowIn'), `${fmt(bow, 2)} m/s`, fast)}{num(t('drv.sternIn'), `${fmt(stern, 2)} m/s`, fast)}{num(t('drv.safeIn'), `${fmt(safe, 2)} m/s`)}{num(t('drv.ahead'), `${fmt(s.u * 1.944, 1)} kn`)}{num(t('drv.head'), `${turn(s.psi)}°`)}{num(t('drv.under'), `${fmt(v.depth, 1)} m`, v.depth < 1)}{num(t('drv.windNow'), `${fmt(wind, 1)} m/s`)}</div>
      {touch && <div className="pointer-events-none absolute inset-x-3 bottom-3 flex justify-between"><div className="pointer-events-auto"><Stick side="l" label={t('drv.stickTug')} x={[t('drv.k.bowL'), t('drv.k.bowR')]} y={[t('drv.k.push'), t('drv.k.pull')]} /></div><div className="pointer-events-auto"><Stick side="r" label={t('drv.stickShip')} x={[t('drv.k.port'), t('drv.k.stbd')]} y={[t('drv.k.faster'), t('drv.k.slower')]} /></div></div>}
    </div><Orders v={v} end={end} hide={touch && !panel} /></div>
  </Cockpit>;
}
function Orders({ v, end, hide }: { v: DriveView; end: number; hide: boolean }) {
  const o = helm.orders ?? v.orders, set = helm.set; const bar = (id: string, name: string, val: number, max: number, step: number, on: (n: number) => void, show: string, real?: number) => <label key={id} className="block text-sm"><span className="flex justify-between"><span>{name}</span><b className="num">{show}</b></span><span className="relative block"><input type="range" className="h-8 w-full accent-(--accent)" min={-max} max={max} step={step} value={val} onChange={(e) => on(Number(e.target.value))} onDoubleClick={() => on(0)} />{real !== undefined && <span className="pointer-events-none absolute -bottom-0.5 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-warn" style={{ left: `${50 + (real / max) * 47}%` }} />}</span></label>;
  return <div className={`shrink-0 space-y-2 overflow-auto border-line bg-panel p-3 max-lg:max-h-[45%] max-lg:border-t landscape:max-lg:max-h-none landscape:max-lg:w-72 lg:w-80 lg:border-l ${hide ? 'max-lg:hidden' : ''}`}>
    <div><p className="mb-1 flex justify-between text-sm"><span>{t('drv.engine')}</span><b>{t('drv.eng.' + (o.engine + 4))}</b></p><div className="grid grid-cols-9 gap-0.5" role="group" aria-label={t('drv.engine')}>{[-4, -3, -2, -1, 0, 1, 2, 3, 4].map((n) => <button key={n} title={t('drv.eng.' + (n + 4))} aria-label={t('drv.eng.' + (n + 4))} aria-pressed={o.engine === n} className={`btn num min-w-0 px-0 ${o.engine === n ? 'btn-on' : ''}`} onClick={() => set({ engine: n })}>{n > 0 ? '+' + n : n}</button>)}</div></div>
    {bar('rud', t('drv.rudder'), o.rudder, 35, 1, (n) => set({ rudder: n }), o.rudder ? `${Math.abs(o.rudder)}° ${t(o.rudder > 0 ? 'drv.k.stbd' : 'drv.k.port')}` : t('drv.mid'), v.ship!.rudder)}
    {bar('thr', t('drv.thruster'), o.thruster, 1, 0.1, (n) => set({ thruster: n }), pushText(o.thruster), v.ship!.thruster)}
    {o.tugs.map((q, i) => bar('tug' + i, t('drv.tug' + place(o.tugs.length, i)), q, 1, 0.05, (n) => set({ tugs: o.tugs.map((z, j) => (j === i ? n : z)) }), pushText(q), v.ship!.tugs[i]))}
    {!o.tugs.length && <p className="text-sm text-mute">{t('drv.noTugs')}</p>}
    {v.help > 0 && <div className="rounded-md bg-sunk p-2 text-sm"><label className="flex items-center gap-2"><input type="checkbox" checked={o.hold} onChange={(e) => set({ hold: e.target.checked })} />{t('drv.holdHead')}<b className="num ml-auto">{turn(o.heading)}°</b></label><div className="mt-1.5 flex flex-wrap gap-1.5">{[-10, 10].map((d) => <button key={d} className="btn num" onClick={() => set({ heading: ((o.heading + d / DEG + 9.42478) % 6.28319) - 3.14159 })}>{d > 0 ? '+' : '−'}{Math.abs(d)}°</button>)}<button className="btn" onClick={() => set({ heading: end })}>{t('drv.toQuay')}</button></div></div>}
    <button className="btn w-full" onClick={() => set({ engine: 0, rudder: 0, thruster: 0, tugs: o.tugs.map(() => 0) })}>{t('drv.allStop')}</button>
  </div>;
}
const place = (n: number, i: number) => { const a = TUG_AT(n)[i]!; return Math.abs(a) < 0.05 ? 'Mid' : a > 0.2 ? 'Bow' : a < -0.2 ? 'Stern' : a > 0 ? 'MidF' : 'MidA'; };
const pushText = (v: number) => (Math.abs(v) < 0.03 ? t('drv.k.stop') : `${t(v > 0 ? 'drv.k.push' : 'drv.k.pull')} ${Math.round(Math.abs(v) * 100)}%`);
/** The basin from above. North is up. The scale changes in steps, so that the picture stays calm. */
function Plan({ v, x, y, L, B, end, own, wind, from }: { v: DriveView; x: number; y: number; L: number; B: number; end: number; own: string; wind: number; from: number }) {
  const calls = useCalls(), s = v.ship!, hull = useMemo(() => (l: number, b: number) => `M0 ${-l / 2}C${b * 0.4} ${-l * 0.42} ${b / 2} ${-l * 0.36} ${b / 2} ${-l * 0.28}V${l * 0.46}L${b * 0.38} ${l / 2}H${-b * 0.38}L${-b / 2} ${l * 0.46}V${-l * 0.28}C${-b / 2} ${-l * 0.36} ${-b * 0.4} ${-l * 0.42} 0 ${-l / 2}Z`, []);
  const need = Math.max(L * 1.7, (Math.abs(s.x - x) + L * 1.25), (y + 40 - s.y + L * 0.7) * 1.7), w = L * 1.7 * Math.pow(1.35, Math.ceil(Math.log(need / (L * 1.7)) / Math.log(1.35) - 0.01)), h = w * 0.58, cx = (s.x + x) / 2;
  const top = 40 + (w / 400) * 24, u = w / 900, body = (q: { x: number; y: number; psi: number }) => `translate(${q.x} ${-q.y}) rotate(${q.psi * DEG})`, later = (sec: number) => { const q = { x: s.x, y: s.y, psi: s.psi }; for (let i = 0; i < sec; i += 5) { q.psi += s.r * 5; q.x += (s.u * Math.sin(q.psi) + s.v * Math.cos(q.psi)) * 5; q.y += (s.u * Math.cos(q.psi) - s.v * Math.sin(q.psi)) * 5; } return q; }, quay = end > 0 ? -1 : 1, at = TUG_AT(s.tugs.length);
  return <svg viewBox={`${cx - w / 2} ${-y - top} ${w} ${h}`} preserveAspectRatio="xMidYMin meet" className="absolute inset-0 h-full w-full max-sm:top-34 max-sm:h-[calc(100%-8.5rem)]" role="img" aria-label={t('drv.plan')}>
    <rect x={cx - 3 * w} y={-y - 3 * w} width={6 * w} height={9 * w} fill="var(--water)" />{BERTHS.map((b) => <rect key={b.id} x={b.x0} y={-b.y - 400} width={b.x1 - b.x0} height={400} fill="var(--sunk)" />)}<rect x={x - L / 2 - 60} y={-y - 400} width={L + 120} height="400" fill="var(--sunk)" />
    <path d={`M${cx - 3 * w} ${-y}H${cx + 3 * w}`} stroke="var(--ink)" strokeWidth={3 * u} />{Array.from({ length: Math.ceil(L / 20) + 1 }, (_, i) => <rect key={i} x={x - L / 2 + (i * L) / Math.ceil(L / 20) - 1.5} y={-y} width="3" height="1.9" fill="var(--ink)" />)}
    <rect x={x - L / 2} y={-y + 2} width={L} height={B} rx={2} fill="none" stroke="var(--ok)" strokeWidth={2.5 * u} strokeDasharray={`${9 * u} ${6 * u}`} />
    {calls.ships.filter((q) => q.call !== own).map((q) => <path key={q.id} transform={body(q)} d={hull(SHIP_TYPES[q.kind].L, SHIP_TYPES[q.kind].B)} fill="var(--dead)" stroke="var(--panel)" strokeWidth={u} />)}
    {v.help > 0 && [60, 120].map((n) => <path key={n} transform={body(later(n))} d={hull(L, B)} fill="none" stroke="var(--accent)" strokeWidth={1.4 * u} strokeDasharray={`${4 * u} ${4 * u}`} opacity={n === 60 ? 0.8 : 0.45} />)}
    <g transform={body(s)}><path d={hull(L, B)} fill="var(--accent)" stroke="var(--panel)" strokeWidth={u} /><path d={`M0 ${-L / 2}V${-L / 2 - 40 * u}`} stroke="var(--ink)" strokeWidth={1.6 * u} />
      {s.tugs.map((p, i) => { const f = -at[i]! * L, out = -quay * (B / 2 + 9), len = p * 60 * u * quay, a = p >= 0 ? out + quay * -8 : out; return <g key={i}><rect x={out - 5} y={f - 14} width="10" height="28" rx="5" fill="var(--c2)" />{Math.abs(p) > 0.04 && <Arrow x0={a - (p >= 0 ? len : 0)} x1={p >= 0 ? a : a + len} y={f} u={u} color="var(--c2)" />}</g>; })}
      {Math.abs(s.thruster) > 0.04 && <Arrow x0={0} x1={s.thruster * quay * 60 * u} y={-L * 0.42} u={u} color="var(--ink)" />}<path d={`M0 ${L / 2}l${Math.sin((-s.rudder / DEG)) * 14} ${Math.cos(s.rudder / DEG) * 14}`} stroke="var(--ink)" strokeWidth={2.5 * u} /></g>
    <g transform={`translate(${cx - w / 2 + 60 * u} ${-y - top + h - 70 * u})`}><g transform={`rotate(${from + 180})`}><path d={`M0 ${26 * u}V${-26 * u}M${-8 * u} ${-14 * u}L0 ${-26 * u}L${8 * u} ${-14 * u}`} fill="none" stroke="var(--ink)" strokeWidth={2.4 * u} /></g><text y={48 * u} textAnchor="middle" fontSize={15 * u} fill="var(--ink)">{t('drv.windNow')} {fmt(wind)} m/s</text></g>
    <g transform={`translate(${cx + w / 2 - 170 * u} ${-y - top + h - 24 * u})`}><path d={`M0 ${-5 * u}V0H${w > 1500 ? 200 : w > 700 ? 100 : 50}V${-5 * u}`} fill="none" stroke="var(--ink)" strokeWidth={1.6 * u} /><text y={-9 * u} fontSize={15 * u} fill="var(--ink)">{w > 1500 ? 200 : w > 700 ? 100 : 50} m</text></g>
  </svg>;
}
const Arrow = ({ x0, x1, y, u, color }: { x0: number; x1: number; y: number; u: number; color: string }) => { const d = Math.sign(x1 - x0) || 1; return <path d={`M${x0} ${y}H${x1}M${x1 - d * 8 * u} ${y - 6 * u}L${x1} ${y}L${x1 - d * 8 * u} ${y + 6 * u}`} fill="none" stroke={color} strokeWidth={3 * u} />; };
