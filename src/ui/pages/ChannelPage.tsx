import { useMemo, useState } from 'react';
import { canPass, KNOT, under, type Under } from '@/engine/marine/depth';
import { tideAt } from '@/engine/modules/environment';
import type { CallsView } from '@/engine/modules/calls';
import { assetName, t } from '@/i18n';
import { CHANNEL as C } from '@/seed/site';
import { chartDepth } from '@/seed/seabed';
import { SHIP_TYPES, type ShipKind } from '@/seed/ships';
import { command, useNum, useTwin } from '@/store/twin';
import { AlarmList } from '../components/Alarms';
import { Grid, Page, Section, Seg } from '../components/basic';
import { Diagram } from '../components/Diagram';
import { FaultPanel, PointTable } from '../components/Points';
import { KN, kindName, useCalls } from '../components/Ships';
import { Works } from './water/Works';
import { fmt, hhmm, when } from '../format';

const KINDS = Object.keys(SHIP_TYPES) as ShipKind[], PLACE = { outer: -7000, inner: -3000, basin: -640 } as const;
export default function ChannelPage() {
  const v = useCalls(), hs = useNum('ENV.HS'), hsin = useNum('ENV.HSIN'), tide = useNum('ENV.TIDE'), live = v.ships.find((s) => s.under && s.y > C.outerFrom - 800 && s.status !== 'emergency') ?? v.ships.find((s) => s.under);
  const [src, setSrc] = useState<'live' | 'calc'>('calc'), [kind, setKind] = useState<ShipKind>('large'), [draught, setDraught] = useState(14.2), [kn, setKn] = useState(8), [place, setPlace] = useState<keyof typeof PLACE>('outer');
  const useLive = src === 'live' && live?.under, q: Under = useLive ? live.under! : under(SHIP_TYPES[kind], draught, C.x, PLACE[place], 0, kn * KNOT, tide, hs, hsin, v.silt);
  return <Page id="channel" title={t('page.channel')}>
    <Grid>
      <Section id="section" title={t('channel.section')} span={12} hint={t('channel.sectionHint')}><Side v={v} tide={tide} /></Section>
      <Section id="keel" title={t('channel.keel')} span={7} hint={t('channel.keelHint')}><Keel q={q} name={useLive ? assetName(live.id) : kindName(kind)} speed={useLive ? live.u * KN : kn} /></Section>
      <Section id="calc" title={t('channel.calc')} span={5}><div className="space-y-3"><Seg label={t('channel.calc')} value={src} onChange={setSrc} options={[{ v: 'calc', text: t('channel.calc') }, ...(live ? [{ v: 'live' as const, text: `${t('channel.live')}: ${assetName(live.id)}` }] : [])]} />
        <fieldset disabled={!!useLive} className="space-y-3 disabled:opacity-50"><label className="block text-sm text-mute">{t('channel.ship')}<select className="field mt-1 block w-full" value={kind} onChange={(e) => { const k = e.target.value as ShipKind; setKind(k); setDraught(Math.round(SHIP_TYPES[k].T * 9.5) / 10); }}>{KINDS.map((k) => <option key={k} value={k}>{kindName(k)}</option>)}</select></label>
          <label className="num block text-sm text-mute">{t('channel.draught')}: <b className="text-ink">{fmt(draught, 1)} m</b><input type="range" className="block w-full accent-(--accent)" min={4} max={16} step={0.1} value={draught} onChange={(e) => setDraught(Number(e.target.value))} /></label>
          <label className="num block text-sm text-mute">{t('channel.speed')}: <b className="text-ink">{fmt(kn, 1)}</b><input type="range" className="block w-full accent-(--accent)" min={0} max={14} step={0.5} value={kn} onChange={(e) => setKn(Number(e.target.value))} /></label>
          <Seg label={t('channel.place')} value={place} onChange={setPlace} options={(['outer', 'inner', 'basin'] as const).map((k) => ({ v: k, text: t('channel.places.' + k) }))} /></fieldset><p className="text-sm text-mute">{t('channel.calcHint')}</p></div></Section>
      <Section id="windows" title={t('channel.windows')} span={7} hint={t('channel.windowsHint')}><Windows T={useLive ? live.T : draught} hs={hs} silt={v.silt} /></Section>
      <Section id="alarms" title={t('channel.alarms')} span={5}><AlarmList system="channel" /></Section>
      <Section id="silt" title={t('channel.silt')} span={7} hint={t('channel.siltHint')}><Silt v={v} /></Section>
      <Works calls={v} />
      <Section id="faults" title={t('channel.faults')} span={5}><FaultPanel system="channel" /></Section>
      <Section id="points" title={t('channel.points')} span={12}><PointTable ids={['CHN.UKC', 'CHN.OUTER', 'CHN.INNER', 'CHN.SILT', 'ENV.TIDE', 'ENV.HS', 'DRG.STATE', 'DRG.LOAD', 'DRG.TURB', 'QUAY.SCOUR', 'QUAY.CP', 'QUAY.RAIL', 'BW.OVER', 'BW.COND']} /></Section>
    </Grid>
  </Page>;
}
function Side({ v, tide }: { v: CallsView; tide: number }) {
  const X = (y: number) => 40 + ((y + 11400) / 11400) * 900, Z = (z: number) => 88 - z * 8; const bed = useMemo(() => Array.from({ length: 115 }, (_, i) => { const y = -11400 + i * 100; return [y, chartDepth(C.x, y)] as const; }), []);
  const silt = (y: number) => (y < C.outerFrom || y > C.innerTo ? 0 : v.silt[Math.min(23, Math.floor(((y - C.outerFrom) / (C.innerTo - C.outerFrom)) * 24))]!); const line = (f: (y: number, d: number) => number) => bed.map(([y, d]) => `${X(y).toFixed(1)} ${Z(-f(y, d)).toFixed(1)}`).join('L');
  const ships = v.ships.filter((s) => s.under && s.y > -11300 && Math.abs(s.x - C.x) < 420);
  return <Diagram w={960} h={280} label={t('channel.section')} minWidth={640}>
    <path d={`M40 ${Z(tide)}H940V${Z(-22)}H40Z`} fill="var(--water)" /><path d={`M${line((y, d) => d - silt(y))}L940 268L40 268Z`} fill="var(--c2)" opacity=".75" /><path d={`M${line((_, d) => d)}L940 268L40 268Z`} fill="var(--c8)" opacity=".9" />
    <path d={`M40 ${Z(tide)}H940`} stroke="var(--pipe)" strokeWidth="2.5" /><path d={`M40 ${Z(0)}H940`} stroke="var(--ink)" strokeDasharray="4 4" opacity=".6" /><text x="44" y={Z(0) + 14} fontSize="12" fill="var(--ink)">{t('weather.datum')}</text>
    {[0, 5, 10, 15, 20].map((d) => <text key={d} x="34" y={Z(-d) + 4} textAnchor="end" fontSize="12" fill="var(--mute)">{d}</text>)}
    {([['outer', C.outerFrom, C.innerFrom], ['inner', C.innerFrom, -1000], ['basin', -1000, 0]] as const).map(([k, a, b]) => <g key={k}><path d={`M${X(a)} 24V34H${X(b)}V24`} fill="none" stroke="var(--mute)" /><text x={(X(a) + X(b)) / 2} y="20" textAnchor="middle" fontSize="13" fill="var(--ink)">{t('channel.' + k)}</text></g>)}<text x="60" y="20" fontSize="13" fill="var(--mute)">{t('channel.sea')}</text>
    {ships.map((s) => { const q = SHIP_TYPES[s.kind], l = Math.max(12, (q.L / 11400) * 900), x = X(s.y), z = Z(tide - s.T - s.under!.squat), top = Z(tide + 3), d = s.vy >= 0 ? 1 : -1; return <g key={s.id}><path d={`M${x - (d * l) / 2} ${top}H${x + (d * l) / 2 + d * 3}L${x + (d * l) / 2} ${z}H${x - (d * l) / 2}Z`} fill={s.dead ? 'var(--crit)' : 'var(--ink)'} /><text x={Math.min(880, Math.max(80, x))} y={top - 5} textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--ink)">{assetName(s.id)}, {fmt(s.under!.ukc, 1)} m</text></g>; })}
  </Diagram>;
}
function Keel({ q, name, speed }: { q: Under; name: string; speed: number }) {
  const k = 12, wl = 60, bed = wl + (q.depth + q.tide) * k, keel = wl + q.draught * k, sunk = keel + q.squat * k, low = sunk + q.heave * k, ok = q.depth + q.tide >= q.need, H = Math.max(bed, low) + 30;
  const Bar = ({ x, y, h, fill }: { x: number; y: number; h: number; fill: string }) => <rect x={x} y={y} width="22" height={Math.max(1, h)} fill={fill} />, Say = ({ x, y, text, v }: { x: number; y: number; text: string; v?: number }) => <text x={x} y={y} fontSize="14" fill="var(--ink)">{text} {v !== undefined && <tspan fontWeight="600">{fmt(v, 1)} m</tspan>}</text>;
  return <><svg viewBox={`0 0 420 ${H}`} className="mx-auto w-full max-w-xl" role="img" aria-label={`${name}: ${t('channel.left')} ${fmt(q.ukc, 1)} m`}>
    <rect y={wl} width="420" height={bed - wl} fill="var(--water)" /><rect y={bed} width="420" height={H - bed} fill="var(--c8)" /><text x="8" y="18" fontSize="14" fontWeight="600" fill="var(--ink)" className="num">{name}, {fmt(speed, 1)} kn</text>
    <path d={`M8 ${wl - 28}H108V${sunk - 12}Q108 ${sunk} 96 ${sunk}H20Q8 ${sunk} 8 ${sunk - 12}Z`} fill="var(--dead)" stroke="var(--ink)" strokeWidth="2" /><path d={`M8 ${wl + 1}H108`} stroke="var(--panel)" strokeWidth="2" />{bed > sunk && <path d={`M58 ${sunk}V${bed}`} stroke={q.ukc < 0.5 ? 'var(--crit)' : 'var(--ok)'} strokeWidth="4" />}
    <Bar x={122} y={wl} h={q.draught * k} fill="var(--mute)" /><Bar x={122} y={keel} h={q.squat * k} fill="var(--c2)" /><Bar x={122} y={sunk} h={q.heave * k} fill="var(--c4)" />{q.ukc > 0 && <Bar x={122} y={low} h={q.ukc * k} fill="var(--ok)" />}
    <Say x={150} y={(wl + keel) / 2} text={t('channel.draught')} v={q.draught} /><Say x={150} y={keel - 14} text={t('channel.squat')} v={q.squat} /><Say x={150} y={keel + 4} text={t('channel.heave')} v={q.heave} /><Say x={150} y={Math.min(H - 10, Math.max(low + 22, (low + bed) / 2 + 6))} text={t('channel.left')} v={q.ukc} />
    <Bar x={280} y={wl} h={q.tide * k} fill="var(--pipe)" /><Bar x={280} y={wl + q.tide * k} h={q.depth * k} fill="var(--c1)" /><Say x={308} y={wl + 16} text={t('channel.tide')} v={q.tide} /><Say x={308} y={(wl + bed) / 2 + 10} text={t('channel.depth')} /><Say x={308} y={(wl + bed) / 2 + 28} text="" v={q.depth} />
  </svg><p className="mt-2"><b className={ok ? 'text-ok' : 'text-crit'}>{t(ok ? 'channel.enough' : 'channel.short')}.</b> {t('channel.need', { a: fmt(q.need, 1), b: fmt(q.depth + q.tide, 1) })}</p></>;
}
function Windows({ T, hs, silt }: { T: number; hs: number; silt: number[] }) {
  const now = useTwin((s) => Math.floor(s.snap!.time / 600) * 600), key = silt.map((x) => x.toFixed(1)).join(), wave = Math.round(hs * 10) / 10;
  const w = useMemo(() => Array.from({ length: 193 }, (_, i) => { const at = now + i * 900; return { at, z: tideAt(at), ok: canPass(T, at, true, wave, silt) }; }), [now, T, wave, key]); // eslint-disable-line react-hooks/exhaustive-deps
  const X = (i: number) => 34 + i * 3.1, Y = (z: number) => 130 - z * 28, open = w.filter((p) => p.ok).length;
  return <><svg viewBox="0 0 640 160" className="w-full" role="img" aria-label={t('channel.windows')}>{w.map((p, i) => p.ok && <rect key={i} x={X(i)} y="8" width="3.4" height="124" fill="var(--ok)" opacity=".28" />)}{[0, 2, 4].map((z) => <g key={z}><path d={`M34 ${Y(z)}H632`} stroke="var(--line)" /><text x="28" y={Y(z) + 4} textAnchor="end" fontSize="12" fill="var(--mute)">{z}</text></g>)}<path d={`M${w.map((p, i) => `${X(i)} ${Y(p.z).toFixed(1)}`).join('L')}`} fill="none" stroke="var(--c1)" strokeWidth="2.2" />{w.map((p, i) => p.at % 21600 === 0 && i < 186 && <text key={i} x={X(i)} y="150" fontSize="12" textAnchor="middle" fill="var(--mute)">{hhmm(p.at)}</text>)}</svg>{(open === w.length || !open) && <p>{t(open ? 'channel.always' : 'channel.never')}</p>}</>;
}
function Silt({ v }: { v: CallsView }) {
  const [real, setReal] = useState(false), top = Math.max(1, ...v.silt), H = 110;
  return <><svg viewBox="0 0 640 150" className="w-full" role="img" aria-label={t('channel.silt')}>{[0, 0.5, 1].map((f) => <g key={f}><path d={`M40 ${H - f * 90}H632`} stroke="var(--line)" /><text x="34" y={H - f * 90 + 4} textAnchor="end" fontSize="12" fill="var(--mute)">{fmt(f * top, 1)}</text></g>)}{v.surveyed.map((s, i) => <g key={i}><rect x={44 + i * 24.5} y={H - (s / top) * 90} width="19" height={(s / top) * 90} fill="var(--c2)" />{real && <path d={`M${43 + i * 24.5} ${H - (v.silt[i]! / top) * 90}h21`} stroke="var(--crit)" strokeWidth="3" />}</g>)}<text x="44" y="128" fontSize="12" fill="var(--mute)">{t('channel.outer')}</text><text x="632" y="128" textAnchor="end" fontSize="12" fill="var(--mute)">{t('channel.basin')}</text><text x="44" y="12" fontSize="12" fill="var(--mute)">m</text></svg>
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2"><span className="num mr-auto text-sm text-mute">{t('channel.surveyed', { t: when(v.surveyAt) })}</span><label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-(--accent)" checked={real} onChange={(e) => setReal(e.target.checked)} />{t('channel.real')}</label><button className="btn" onClick={() => void command('CHANNEL', 'calls.survey')}>{t('channel.survey')}</button></div></>;
}
