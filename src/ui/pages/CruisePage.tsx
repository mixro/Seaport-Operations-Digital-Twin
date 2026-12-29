import type { CruiseView } from '@/engine/modules/cruise';
import type { RoroView } from '@/engine/modules/roro';
import { assetName, t } from '@/i18n';
import { CRUISE as C, RORO as R } from '@/seed/terminals';
import { command, useView } from '@/store/twin';
import { AlarmList } from '../components/Alarms';
import { Bar, Grid, Page, Section, Seg } from '../components/basic';
import { Diagram, Flow } from '../components/Diagram';
import { FaultPanel, PointTable, Reading } from '../components/Points';
import { Facts, useCalls } from '../components/Ships';
import { Dial, See, Tile } from '../components/Terminal';
import { TrendChart } from '../components/TrendChart';
import { fmt } from '../format';
import { useEffect, useRef } from 'react';
import { Row } from './BulkPage';

export default function CruisePage() {
  const v = useView<CruiseView>('cruise')!, r = useView<RoroView>('roro')!;
  return <Page id="cruise" title={t('page.cruise')}>
    <Grid>
      <Section id="flow" title={t('cru.flow')} span={12} hint={t('cru.flowHint')}>
        <dl className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">{([['gangwayState', 'CRU.OPEN'], ['paxWait', 'CRU.WAIT'], ['paxLeft', 'CRU.OFF'], ['paxOn', 'CRU.ON'], ['cars', 'RO.CARS'], ['rampState', 'RO.RAMP']] as const).map(([k, id]) => <div key={id} className="rounded-md bg-sunk px-3 py-2"><dt className="text-sm text-mute">{t('point.' + k)}</dt><dd><Reading id={id} /></dd></div>)}</dl>
        <People v={v} />{!v.job && <p className="mt-2 text-mute">{t('cru.noShip')}</p>}{v.job?.stop && <p className="mt-2 text-warn">{t('ship.reason.' + v.job.stop)}</p>}
      </Section>
      <Section id="staff" title={t('cru.staff')} span={7} hint={t('cru.staffHint')}><Staff v={v} /></Section>
      <Section id="walk" title={t('cru.walk')} span={5} hint={t('cru.walkHint')}><div className="space-y-3"><Seg label={t('cru.walk')} value={v.apart ? 'apart' : 'mixed'} options={[{ v: 'apart', text: t('cru.apart') }, { v: 'mixed', text: t('cru.mixed') }]} onChange={(x) => void command('CRUISET', 'cruise.apart', x === 'apart')} /><Tile k={t('cru.near')} v={fmt(v.near)} tone={v.near ? 'text-crit' : ''} /><div><p className="num mb-1 text-sm">{t('cru.slope')}: <b>{v.job ? `${fmt(v.angle, 1)} %` : t('gw.none')}</b></p><Bar f={Math.abs(v.angle) / C.slope.stop} /></div></div></Section>
      <Section id="ramp" title={t('cru.ramp')} span={6} hint={t('cru.rampHint')}><Ramp v={r} /></Section>
      <Section id="yard" title={t('cru.yard')} span={6} hint={t('cru.yardHint')}><Yard v={r} /></Section>
      <Section id="balance" title={t('cru.balance')} span={12} hint={t('cru.balanceHint')}><div className="grid gap-6 md:grid-cols-2"><Facts rows={[[t('cru.opening'), fmt(r.start)], [t('cru.landed'), `+ ${fmt(r.landed)}`], [t('cru.gone'), `− ${fmt(r.gone)}`], [t('cru.road'), `− ${fmt(r.movers.filter((m) => m.k !== 'van').length + r.lorries.reduce((a, l) => a + l.load, 0))}`], [t('cru.inYard'), `= ${fmt(r.n)}`], [t('cru.error'), fmt(Math.abs(r.error)), r.error ? 'text-crit' : 'text-ok']]} />{v.job ? <Facts rows={[[t('cru.people'), fmt(v.out + v.in)], [`${t('cru.off')}: ${t('cru.o.city')}`, `${fmt(v.left)} / ${fmt(v.out)}`], [`${t('cru.on')}: ${t('cru.i.aboard')}`, `${fmt(v.aboard)} / ${fmt(v.in)}`], [t('cru.error'), fmt(Math.abs(v.error)), v.error ? 'text-crit' : 'text-ok']]} /> : <p className="text-mute">{t('cru.noShip')}</p>}</div></Section>
      <Section id="alarms" title={t('cru.alarms')} span={6}><AlarmList system="cruise" /></Section>
      <Section id="faults" title={t('cru.faults')} span={6}><FaultPanel system="cruise" /></Section>
      <Section id="trend" title={t('cru.trend')} span={12}><TrendChart ids={['CRU.WAIT', 'CRU.QOUT', 'CRU.QIN', 'RO.CARS', 'RO.SLOPE']} hours={12} /></Section>
      <Section id="points" title={t('cru.points')} span={12}><PointTable ids={['CRU.OPEN', 'CRU.WAIT', 'CRU.QOUT', 'CRU.QIN', 'CRU.KERB', 'CRU.BAGS', 'CRU.OFF', 'CRU.ON', 'CRU.ANGLE', 'CRU.ERR', 'RO.RAMP', 'RO.SLOPE', 'RO.RATE', 'RO.CARS', 'RO.LEFT', 'RO.LASH', 'RO.HOT', 'RO.DAMAGE', 'RO.ERR']} /></Section>
    </Grid>
  </Page>;
}
const Spot = ({ x, y, n, label, wait }: { x: number; y: number; n: number; label: string; wait?: number }) => { const r = 17 + Math.min(27, Math.sqrt(n) * 0.72), hot = (wait ?? 0) > 30, warm = (wait ?? 0) > 15; return <g><circle cx={x} cy={y} r={r} fill={hot ? 'var(--crit-soft)' : warm ? 'var(--warn-soft)' : 'var(--accent-soft)'} stroke={hot ? 'var(--crit)' : warm ? 'var(--warn)' : 'var(--accent)'} strokeWidth="2" /><text x={x} y={y + 5} textAnchor="middle" fontSize="15" fontWeight="600" className="num" fill="var(--ink)">{fmt(n)}</text><text x={x} y={y + 62} textAnchor="middle" fontSize="13" fill="var(--ink)">{label}</text>{wait !== undefined && n > 0 && <text x={x} y={y + 78} textAnchor="middle" fontSize="12" className="num" fill={hot ? 'var(--crit)' : 'var(--mute)'}>{fmt(wait)} {t('cru.min')}</text>}</g>; };
function People({ v }: { v: CruiseView }) {
  const n = v.n, X = (i: number) => 80 + i * 166, on = !!v.job && v.open; const link = (y: number, k: number, busy: boolean, back = false) => { const a = X(k) + 47, b = X(k + 1) - 47; return <Flow key={`${y}${k}`} d={back ? `M${b} ${y}H${a}` : `M${a} ${y}H${b}`} on={busy} rate={0.8} width={5} />; };
  const out: [string, number, number?][] = [['ship', n['o.ship']!], ['passport', n['o.passport']! + v.walks.gout, v.waits.out], ['luggage', n['o.luggage']!], ['kerb', n['o.kerb']!], ['city', v.left + v.riding.out]], inn: [string, number, number?][] = [['aboard', v.aboard + v.walks.gin], ['shops', n['i.shops']! + n['i.walk']!], ['border', n['i.border']!], ['checkin', n['i.checkin']!], ['security', n['i.security']!, v.waits.in], ['hall', n['i.hall']!], ['city', v.due + v.riding.in]];
  return <Diagram w={1160} h={370} label={t('cru.diagram')} minWidth={980}><text x="20" y="20" fontSize="14" fontWeight="600" fill="var(--ink)">{t('cru.off')}</text><text x="20" y="200" fontSize="14" fontWeight="600" fill="var(--ink)">{t('cru.on')}</text>
    {out.slice(0, -1).map(([k], i) => link(82, i, i === 0 ? on && n['o.ship']! > 0 : k === 'kerb' ? n['o.kerb']! > 0 || v.riding.out > 0 : (out[i]?.[1] ?? 0) > 0))}{out.map(([k, c, w], i) => <Spot key={k} x={X(i)} y={82} n={c} label={t('cru.o.' + k)} wait={w} />)}
    {inn.slice(0, -1).map((_, i) => link(266, i, i === 0 ? v.walks.gin > 0 : (inn[i + 1]?.[1] ?? 0) > 0 && (i < 5 || v.riding.in > 0), true))}{inn.map(([k, c, w], i) => <Spot key={k} x={X(i)} y={266} n={c} label={t('cru.i.' + k)} wait={w} />)}
    <g transform="translate(876 34)">{[0, 1].map((i) => <g key={i} transform={`translate(${i * 130} 0)`}><rect width="116" height="26" rx="4" fill={v.gwBad[i] ? 'var(--crit-soft)' : v.open && i < v.gates ? 'var(--accent-soft)' : 'var(--sunk)'} stroke={v.gwBad[i] ? 'var(--crit)' : 'var(--line)'} /><text x="58" y="18" textAnchor="middle" fontSize="13" fill="var(--ink)">{`${t('cru.gate')} ${i + 1}: ${t(v.gwBad[i] ? 'ramp.fault' : v.open && i < v.gates ? 'gw.open' : 'gw.closed')}`.replace(t('cru.gate') + ' ', '')}</text></g>)}<text x="0" y="-8" fontSize="13" fill="var(--mute)">{t('cru.gate')}</text><text x="0" y="56" fontSize="13" fill="var(--mute)" className="num">{t('point.bags')}: {fmt(v.bags.ship + v.bags.hall)}</text></g>
  </Diagram>;
}
function Staff({ v }: { v: CruiseView }) {
  const set = (k: string) => (n: number) => void command(k, 'cruise.set', n); return <div className="space-y-3"><Row k={t('cru.plan')}><Seg label={t('cru.plan')} value={v.auto ? 'auto' : 'manual'} options={[{ v: 'auto', text: t('common.auto') }, { v: 'manual', text: t('common.manual') }]} onChange={(x) => void command('CRUISET', 'cruise.auto', x === 'auto')} /></Row>
    <fieldset disabled={v.auto} className={`grid gap-x-5 sm:grid-cols-2 ${v.auto ? 'opacity-70' : ''}`}><Dial label={t('cru.counters')} value={v.counters} min={0} max={C.counters} send={set('COUNTERS')} /><Dial label={t('cru.toOut')} value={v.toOut} min={0} max={C.counters} send={set('TOOUT')} /><Dial label={t('cru.lanes')} value={v.lanes} min={0} max={C.lanes} send={set('LANES')} /><Dial label={t('cru.gates')} value={v.gates} min={0} max={C.gates} send={set('GATES')} /><Dial label={t('cru.crews')} value={v.crews} min={0} max={10} send={set('CREWS')} /><Dial label={t('cru.buses')} value={v.buses} min={0} max={40} send={set('BUSES')} /></fieldset>
    <div className="grid grid-cols-3 gap-2"><Tile k={t('cru.waitOut')} v={`${fmt(v.job ? v.waits.out : 0)} ${t('cru.min')}`} tone={v.waits.out > 30 ? 'text-crit' : ''} /><Tile k={t('cru.waitIn')} v={`${fmt(v.job ? v.waits.in : 0)} ${t('cru.min')}`} tone={v.waits.in > 30 ? 'text-crit' : ''} /><Tile k={t('cru.max')} v={`${fmt(v.waits.max)} ${t('cru.min')}`} /></div></div>;
}
function Ramp({ v }: { v: RoroView }) {
  const j = v.job, cars = useCalls().ships.find((s) => s.call === j?.call); const y = 118 - v.slope * 3.2, bad = Math.abs(v.slope) > R.ramp.warn;
  return <div className="space-y-3"><svg viewBox="0 0 480 190" className="h-auto w-full" role="img" aria-label={t('cru.side')}><rect x="0" y="146" width="300" height="44" fill="var(--water)" /><path d="M300 190V118H480" stroke="var(--ink)" strokeWidth="2" fill="var(--sunk)" />{j && cars ? <g><path d={`M-4 28H172V${y}H-4Z`} fill="var(--panel)" stroke="var(--ink)" strokeWidth="2" />{[52, 76, 100].map((q) => <path key={q} d={`M0 ${q}H170`} stroke="var(--line)" />)}<path d={`M-4 ${y}H172L150 176H-4Z`} fill="var(--dead)" opacity="0.55" /><path d={v.ramp > 0.98 ? `M172 ${y}L348 118` : `M172 ${y}L${172 + 176 * v.ramp} ${y - 150 * (1 - v.ramp)}`} stroke={bad ? 'var(--crit)' : 'var(--accent)'} strokeWidth="6" strokeLinecap="round" />{v.movers.some((m) => m.way === 'yard' && m.s < 90) && <rect x="236" y={118 - (118 - y) * -0.45 - 14 - (y - 118) * 0.05} width="26" height="10" rx="3" fill="var(--c2)" />}<text x="12" y="20" fontSize="14" fontWeight="600" fill="var(--ink)">{assetName(j.ship)}</text><text x="300" y="86" fontSize="16" fontWeight="600" className="num" fill={bad ? 'var(--crit)' : 'var(--ink)'}>{fmt(v.slope, 1)} %</text></g> : <text x="150" y="100" textAnchor="middle" fontSize="14" fill="var(--mute)">{t('gw.none')}</text>}</svg>
    {j ? <><div className="grid grid-cols-3 gap-2"><Tile k={t('cru.left')} v={fmt(j.work - j.done)} /><Tile k={t('cru.rate')} v={fmt(v.rate)} /><Tile k={t('cru.free')} v={fmt(v.lash)} /></div><Bar f={j.done / j.work} tone="ok" />{j.stop && <p className="text-warn">{t('ship.reason.' + j.stop)}</p>}</> : <p className="text-mute">{t('cru.noCars')}</p>}
    <div className="grid gap-x-5 sm:grid-cols-2"><Dial label={t('cru.gangs')} value={v.gangsOn} min={1} max={4} send={(n) => void command('CARYARD', 'roro.gangs', n)} /><Dial label={t('cru.lashers')} value={v.lashers} min={0} max={4} send={(n) => void command('CARYARD', 'roro.lashers', n)} /></div>
    <ul className="space-y-1 text-sm">{v.gangs.slice(0, Math.max(v.gangsOn, 1)).map((g, i) => <li key={i} className="flex justify-between"><span>{t('cru.gang', { n: i + 1 })}</span><span className="num text-mute">{t('cru.gs.' + g.state, { n: g.sent, m: g.want })}</span></li>)}</ul><See id="MP" mode="orbit" text={t('yard.see')} /></div>;
}
const CARS: Record<string, string> = { 1: '#4f7f93', 2: '#3f9a63', 3: '#c9772b' };
function Yard({ v }: { v: RoroView }) {
  const cv = useRef<HTMLCanvasElement>(null), W = R.yard.cols * 4, H = R.yard.rows * 17; const hot = v.hot && !v.hot.safe ? v.hot.slot : -1;
  useEffect(() => { const g = cv.current!.getContext('2d')!, dark = getComputedStyle(document.documentElement).getPropertyValue('--sunk'); g.fillStyle = dark; g.fillRect(0, 0, W * 2, H * 2); const per = R.yard.cols * R.yard.deep; for (let i = 0; i < v.slots.length; i++) { const k = v.slots[i]!; if (k === '0' && i !== hot) continue; const row = Math.floor(i / per), q = i % per, col = Math.floor(q / R.yard.deep), d = R.yard.deep - 1 - (q % R.yard.deep); g.fillStyle = i === hot ? '#ff3b26' : CARS[k]!; const big = i === hot ? 6 : 0; g.fillRect(col * 8 + 1 - big, (R.yard.rows - 1 - row) * 34 + 4 + (R.yard.deep - 1 - d) * 9 - big, 6 + big * 2, 8 + big * 2); } }, [v.slots, hot, W, H]);
  return <div className="space-y-3"><canvas ref={cv} width={W * 2} height={H * 2} className="h-auto w-full rounded ring-1 ring-line" role="img" aria-label={`${t('cru.yard')}, ${fmt(v.n)} ${t('cru.of')} ${fmt(R.cap)}`} />
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">{['1', '2', '3'].map((k) => <span key={k}><span className="mr-1.5 inline-block size-2.5 rounded-sm" style={{ background: CARS[k] }} />{t('cru.kinds.' + k)}</span>)}</div>
    <Facts rows={[[t('cru.used'), `${fmt(v.n)} ${t('cru.of')} ${fmt(R.cap)}`], [t('cru.kinds.2'), fmt(v.evs)], [t('point.damaged'), fmt(v.damaged)], [t('cru.transporters'), fmt(v.trucks)]]} />
    {v.hot ? <div className={`space-y-2 rounded-md border p-2 ${v.hot.safe ? 'border-line' : 'border-crit'}`}><div className="flex justify-between"><b>{t('cru.hotCar')}</b><span className="num font-semibold text-crit">{v.hot.temp} °C</span></div><button className="btn w-full" onClick={() => void command('CARYARD', 'roro.isolate')}>{t('cru.tow')}</button></div> : <p className="text-sm text-mute">{t('cru.noHot')}</p>}</div>;
}
