import { useState } from 'react';
import type { CallsView, ShipRow } from '@/engine/modules/calls';
import { cpa } from '@/engine/marine/motion';
import { assetName, t } from '@/i18n';
import { ANCHORAGE, BERTHS, BREAKWATERS, BUOYS, CHANNEL, PILOT_STATION, TURN } from '@/seed/site';
import { SHIP_TYPES } from '@/seed/ships';
import { command, useTwin, useView } from '@/store/twin';
import type { SimEvent } from '@/engine/core/types';
import { AlarmList } from '../components/Alarms';
import { Grid, Page, Section, Seg } from '../components/basic';
import { Diagram } from '../components/Diagram';
import { FaultPanel, PointTable } from '../components/Points';
import { In3D, KN, ShipFacts, statusOf, useCalls } from '../components/Ships';
import { eventText, fmt, hhmm } from '../format';

type Show = 'radar' | 'ais' | 'both';
// The picture is turned: the sea is on the left and the quay on the right, 10 m for each unit.
const S = 0.05, px = (y: number) => (y + 17800) * S, py = (x: number) => (x + 2300) * S, W = 960, H = 250;
export default function VtsPage() {
  const v = useCalls(), state = useTwin((s) => String(s.snap?.points['VTS.STATE']?.v ?? 'open')); const [show, setShow] = useState<Show>('both'), [pick, setPick] = useState<string | null>(null);
  const moving = v.ships.filter((s) => s.under), s = v.ships.find((x) => x.id === pick) ?? moving[0] ?? v.ships[0]; const call = v.calls.find((c) => c.id === s?.call);
  let near: { o: ShipRow; d: number; t: number } | null = null; if (s && s.under) for (const o of moving) if (o !== s) { const q = cpa({ ...s, r: 0, s: 0 }, { ...o, r: 0, s: 0 }); if (!near || q.d < near.d) near = { o, ...q }; }
  return <Page id="vts" title={t('page.vts')}>
    <Grid>
      <Section id="picture" title={t('vts.picture')} span={12} tools={<Seg<Show> label={t('vts.layers')} value={show} onChange={setShow} options={(['radar', 'ais', 'both'] as const).map((k) => ({ v: k, text: t('vts.' + k) }))} />}><Picture v={v} show={show} pick={s?.id} onPick={setPick} /><p className="mt-2 text-sm text-mute">{t('vts.map')} {t('vts.vectorHint')} {t('vts.radarHint')}</p></Section>
      <Section id="ship" title={s ? assetName(s.id) : t('vts.ships')} span={5}>{s ? <div className="space-y-3"><ShipFacts s={s} c={call} />{near && <p className="num text-sm"><span className="text-mute">{t('vts.cpa')}:</span> {assetName(near.o.id)}, {fmt(near.d)} m, {fmt(near.t / 60)} min</p>}<div className="flex flex-wrap gap-1.5"><In3D id={s.id} moving={!!s.under} /></div></div> : <p className="text-mute">{t('vts.none')}</p>}</Section>
      <Section id="booking" title={t('vts.booking')} span={7} hint={t('vts.bookingHint')}><Booking v={v} />
        <div className="mt-3 flex flex-wrap items-center gap-2"><b className="mr-auto">{t('vts.state')}: <span className={state === 'closed' ? 'text-crit' : state === 'restricted' ? 'text-warn' : 'text-ok'}>{t('bar.' + state)}</span></b><button className="btn" onClick={() => void command('CHANNEL', 'calls.channel', v.closed ? 'open' : 'closed')}>{t(v.closed ? 'vts.open' : 'vts.close')}</button></div><p className="mt-1 text-sm text-mute">{t('vts.closed')}</p></Section>
      <Section id="alarms" title={t('vts.alarms')} span={5}><AlarmList system="vts" /></Section>
      <Section id="log" title={t('vts.log')} span={7}><Log /></Section>
      <Section id="ships" title={t('vts.ships')} span={5}>{v.ships.filter((x) => !x.moor).length ? <ul className="divide-y divide-line">{v.ships.filter((x) => !x.moor).map((x) => <li key={x.id}><button className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded text-left hover:bg-sunk" onClick={() => setPick(x.id)}><b className="flex-1 font-medium">{assetName(x.id)}</b><span className="text-sm text-mute">{statusOf(x)}</span><span className="num w-14 text-right text-sm">{fmt(x.u * KN, 1)} {t('vts.kn')}</span></button></li>)}</ul> : <p className="text-mute">{t('vts.none')}</p>}</Section>
      <Section id="roles" title={t('vts.roles')} span={7}><ul className="list-disc space-y-1.5 pl-5">{[1, 2, 3, 4].map((n) => <li key={n}>{t('vts.role' + n)}</li>)}</ul></Section>
      <Section id="faults" title={t('vts.faults')} span={5}><FaultPanel system="vts" /></Section>
      <Section id="points" title={t('vts.points')} span={7}><PointTable ids={['VTS.STATE', 'VTS.MOVING', 'VTS.ANCHOR', 'VTS.GAP', 'VTS.STUCK']} /></Section>
    </Grid>
  </Page>;
}
export function Picture({ v, show, pick, other, onPick }: { v: CallsView; show: Show; pick?: string; other?: string; onPick: (id: string) => void }) {
  const aids = useView<{ list: { id: string; lit: boolean; dx: number; dy: number }[] }>('aids')!, line = (l: readonly (readonly [number, number])[]) => l.map((p) => `${px(p[1])},${py(p[0])}`).join(' '), radar = show !== 'ais', ais = show !== 'radar';
  const tone = (k: string) => { const r = v.region === 'B'; return k === 'port' ? (r ? 'var(--ok)' : 'var(--crit)') : k === 'starboard' ? (r ? 'var(--crit)' : 'var(--ok)') : k === 'special' || k === 'cardinal' ? 'var(--warn)' : 'var(--ink)'; };
  return <Diagram w={W} h={H} label={t('vts.picture')} minWidth={680}>
    <rect width={W} height={H} fill="var(--water)" /><path d={`M${px(0)} ${py(-1450)}V${py(2280)}H${W}V${py(-1450)}Z`} fill="var(--sunk)" stroke="var(--dead)" />{BREAKWATERS.map((b) => <polyline key={b.id} points={line(b.line)} fill="none" stroke="var(--dead)" strokeWidth="4" strokeLinejoin="round" />)}
    <rect x={px(CHANNEL.outerFrom)} y={py(CHANNEL.x - CHANNEL.half)} width={(CHANNEL.innerTo - CHANNEL.outerFrom) * S} height={CHANNEL.half * 2 * S} fill="var(--panel)" opacity=".5" stroke="var(--accent)" strokeDasharray="5 4" /><circle cx={px(TURN.y)} cy={py(TURN.x)} r={TURN.r * S} fill="none" stroke="var(--accent)" strokeDasharray="5 4" />
    {ANCHORAGE.map((a) => <g key={a.id}><circle cx={px(a.y)} cy={py(a.x)} r={a.r * S} fill="none" stroke="var(--mute)" strokeDasharray="2 4" /><text x={px(a.y)} y={py(a.x) + (a.x < 0 ? -a.r * S - 4 : a.r * S + 13)} textAnchor="middle" fontSize="11" fill="var(--mute)">{a.id}</text></g>)}
    <g fontSize="12" fill="var(--mute)"><path d={`M${px(PILOT_STATION.y)} ${py(PILOT_STATION.x) - 5}l5 5l-5 5l-5 -5z`} fill="none" stroke="var(--mute)" /><text x={px(PILOT_STATION.y)} y={py(PILOT_STATION.x) - 12} textAnchor="middle">{t('vts.pilotPlace')}</text></g>
    {BUOYS.map((b) => { const a = aids.list.find((q) => q.id === b.id)!; return <circle key={b.id} cx={px(b.y + a.dy)} cy={py(b.x + a.dx)} r="2.6" fill={a.lit ? tone(b.type) : 'var(--panel)'} stroke={tone(b.type)} strokeWidth="1.2"><title>{assetName('BUOY-' + b.id)}</title></circle>; })}
    {BERTHS.map((b) => <path key={b.id} d={`M${px(b.y)} ${py(b.x0)}V${py(b.x1)}`} stroke="var(--ink)" strokeWidth="3" />)}
    {radar && <g className="radar-sweep" style={{ transformOrigin: `${px(0)}px ${py(852)}px` }}><path d={`M${px(0)} ${py(852)}L${px(-17800)} ${py(852) - 40}L${px(-17800)} ${py(852) + 6}Z`} fill="var(--accent)" opacity=".12" /></g>}
    {[...v.ships, ...v.boats].filter((b) => b.id === other).map((b) => <circle key={b.id} cx={px(b.y)} cy={py(b.x)} r="13" fill="none" stroke="var(--c4)" strokeWidth="2" strokeDasharray="4 3" />)}
    {v.boats.map((b) => (b.x > 1850 && b.y > -400 ? null : <g key={b.id} transform={`translate(${px(b.y)} ${py(b.x)})`}><circle r="2.4" fill={b.type === 'tug' ? 'var(--c2)' : 'var(--c4)'} /><title>{assetName(b.id)}</title></g>))}
    {v.ships.map((s) => { const q = SHIP_TYPES[s.kind], x = px(s.y), y = py(s.x), a = (s.psi * 180) / Math.PI - 90, l = Math.max(9, (q.L * S) / 2 + 4), on = s.id === pick; return <g key={s.id} role="button" tabIndex={0} aria-label={assetName(s.id)} className="cursor-pointer" onClick={() => onPick(s.id)} onKeyDown={(e) => { if (e.key === 'Enter') onPick(s.id); }}>
      <circle cx={x} cy={y} r="14" fill="transparent" />{radar && <ellipse cx={x} cy={y} rx={Math.max(4, (q.L * S) / 2)} ry="3.4" transform={`rotate(${a + 180} ${x} ${y})`} fill="var(--c2)" opacity=".65" />}
      {ais && <><path d={`M${x} ${y}L${x + s.vy * 360 * S} ${y + s.vx * 360 * S}`} stroke="var(--ink)" strokeWidth="1.4" /><path transform={`translate(${x} ${y}) rotate(${a + 180})`} d={`M${-l} 0L${l * 0.7} -4.500V4.500Z`} fill={s.dead ? 'var(--crit)' : 'var(--accent)'} stroke="var(--panel)" />{(!s.moor || on) && <text x={Math.min(W - 60, x)} y={y + (on ? 31 : s.x > 400 ? 20 : -10)} textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--ink)" stroke="var(--water)" strokeWidth="3" paintOrder="stroke">{assetName(s.id)}{s.u > 0.1 ? ` ${fmt(s.u * KN, 1)}` : ''}</text>}</>}
      {on && <circle cx={x} cy={y} r="17" fill="none" stroke="var(--accent)" strokeWidth="2" />}</g>; })}
    <g transform="translate(24 24)" stroke="var(--ink)" fill="none"><path d="M-14 0H12M6 -5l8 5l-8 5" strokeWidth="1.8" /><text x="20" y="5" fontSize="13" stroke="none" fill="var(--ink)">N</text></g><g transform={`translate(${W - 180} ${H - 12})`}><path d={`M0 -4V0H${1852 * S}V-4`} fill="none" stroke="var(--ink)" /><text x={(1852 * S) / 2} y="-5" textAnchor="middle" fontSize="11" fill="var(--ink)">1 nm</text></g>
  </Diagram>;
}
function Booking({ v }: { v: CallsView }) {
  const now = useTwin((s) => s.snap!.time), f = useView<{ forecast: { t: number; tide: number }[] }>('weather')!.forecast; const w = 640, X = (x: number) => 10 + ((x - now) / 86400) * 620;
  const slots = v.calls.flatMap((c) => { const o: { id: string; ship: string; a: number; b: number; in: boolean }[] = []; const L = c.start - 5400; if (!['announced', 'anchor', 'inbound', 'waitPilot'].includes(c.status) ? ['channel', 'turning', 'berthing', 'emergency'].includes(c.status) : true) o.push({ id: c.id + 'i', ship: c.ship, a: L, b: c.start, in: true }); if (!['outbound', 'departed'].includes(c.status)) o.push({ id: c.id + 'o', ship: c.ship, a: c.end, b: c.end + 3900, in: false }); return o; }).filter((s) => s.b > now && s.a < now + 86400).sort((a, b) => a.a - b.a);
  const rows: number[] = [];
  return <svg viewBox={`0 0 ${w} 176`} className="w-full" role="img" aria-label={t('vts.booking')}>
    <path d={`M${f.map((p) => `${X(p.t)} ${150 - p.tide * 12}`).join('L')}L630 152H10Z`} fill="var(--water)" />{Array.from({ length: 25 }, (_, i) => Math.ceil(now / 3600) * 3600 + i * 3600).filter((h) => (h / 3600) % 4 === 1 && h < now + 86400).map((h) => <g key={h}><path d={`M${X(h)} 8V152`} stroke="var(--line)" /><text x={X(h)} y="168" textAnchor="middle" fontSize="12" fill="var(--mute)">{hhmm(h)}</text></g>)}
    {slots.map((s) => {
      // The label goes after the bar, or before it at the right edge. A row takes the bar only when both fit.
      const x0 = Math.max(10, X(s.a)), x1 = Math.max(x0 + 4, Math.min(630, X(s.b))), name = `${assetName(s.ship)}, ${t(s.in ? 'vts.in' : 'vts.out')}`, len = name.length * 6.6 + 8, left = x1 + len > 634, from = left ? x0 - len : x0, to = left ? x1 : x1 + len; let r = rows.findIndex((e) => e < from); if (r < 0) r = rows.length; rows[r] = to + 6; const y = 6 + r * 20;
      return <g key={s.id}><rect x={x0} y={y} width={x1 - x0} height="15" rx="3" fill={s.in ? 'var(--c1)' : 'var(--c2)'} /><text x={left ? x0 - 4 : x1 + 4} y={y + 12} textAnchor={left ? 'end' : 'start'} fontSize="12" fill="var(--ink)">{name}</text></g>;
    })}
  </svg>;
}
const KEEP = /^(ship|vts|pilot|tugs|line|berth|aid|plan)\./;
function Log() { const e = useTwin((s) => s.events); const l: SimEvent[] = []; for (let i = e.length - 1; i >= 0 && l.length < 14; i--) if (KEEP.test(e[i]!.type)) l.push(e[i]!); return <ol className="text-sm">{l.map((x) => <li key={x.id} className="flex gap-3 border-b border-line py-1.5 last:border-0"><span className="num text-mute">{hhmm(x.at)}</span><span>{eventText(x)}</span></li>)}</ol>; }
