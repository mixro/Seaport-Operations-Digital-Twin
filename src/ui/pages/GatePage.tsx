import type { YardView } from '@/engine/modules/yard';
import { assetName, t } from '@/i18n';
import { GATE } from '@/seed/terminal';
import { boxNumber } from '@/seed/lines';
import { command, useNum, useTwin } from '@/store/twin';
import { AlarmList } from '../components/Alarms';
import { Bar, Grid, Page, Section, Seg } from '../components/basic';
import { Diagram } from '../components/Diagram';
import { FaultPanel, PointTable } from '../components/Points';
import { Facts } from '../components/Ships';
import { boxPlace, Dial, numberOf, Tile, useBoxList, useYard } from '../components/Terminal';
import { TrendChart } from '../components/TrendChart';
import { fmt, hhmm } from '../format';

export default function GatePage() {
  const v = useYard(), queue = useNum('GATE.QUEUE'), inside = useNum('GATE.INSIDE'), visit = useNum('GATE.VISIT'), hour = useNum('GATE.HOUR'), g = v.gate;
  return <Page id="gate" title={t('page.gate')}>
    <Grid>
      <Section id="gate" title={t('gate.gate')} span={8} hint={t('gate.gateHint')}><Gate v={v} /><div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4"><Tile k={t('gate.queue')} v={fmt(queue)} tone={queue > 20 ? 'text-warn' : ''} /><Tile k={t('gate.inside')} v={fmt(inside)} /><Tile k={t('gate.visit')} v={visit ? `${fmt(visit)} ${t('gate.min')}` : '–'} /><Tile k={t('gate.hour')} v={fmt(hour)} /></div></Section>
      <Section id="ctrl" title={t('gate.ctrl')} span={4}><div className="space-y-3"><Dial label={t('gate.lanes')} value={g.open} min={1} max={GATE.entry.n} send={(n) => void command('GATE-SYS', 'yard.lanes', n)} /><Dial label={t('gate.quota')} value={g.quota} min={0} max={160} step={5} send={(n) => void command('GATE-SYS', 'yard.quota', n)} /><p className="text-sm text-mute">{t('gate.quotaHint')}</p><div><p className="mb-1 text-sm">{t('gate.hours')}</p><Seg label={t('gate.hours')} value={g.extended ? 'night' : 'day'} onChange={(x) => void command('GATE-SYS', 'yard.hours', x)} options={[{ v: 'day', text: t('gate.dayOnly') }, { v: 'night', text: t('gate.night') }]} /></div>{g.carry > 0 && <p className="num text-sm text-warn">{t('gate.late', { n: fmt(g.carry) })}</p>}<div className="border-t border-line pt-3"><h3 className="font-semibold">{t('gate.why')}</h3><p className="mt-1 text-sm">{t('gate.whyText')}</p></div></div></Section>
      <Section id="rail" title={t('gate.rail')} span={8} hint={t('gate.railHint')}><Rail v={v} /></Section>
      <Section id="customs" title={t('gate.customs')} span={4} hint={t('gate.customsHint')}><Customs v={v} /></Section>
      <Section id="vgm" title={t('gate.vgm')} span={6} hint={t('gate.vgmHint')}><Weight /></Section>
      <Section id="flows" title={t('gate.flows')} span={6} hint={t('gate.flowsHint')}><Flows v={v} /></Section>
      <Section id="alarms" title={t('gate.alarms')} span={6}><AlarmList system="gate" /></Section>
      <Section id="faults" title={t('gate.faults')} span={6}><FaultPanel system="gate" /></Section>
      <Section id="trend" title={t('gate.trend')} span={12}><TrendChart ids={['GATE.INSIDE', 'GATE.HOUR', 'GATE.VISIT']} hours={24} /></Section>
      <Section id="points" title={t('gate.points')} span={12}><PointTable ids={['GATE.QUEUE', 'GATE.INSIDE', 'GATE.VISIT', 'GATE.HOUR', 'GATE.LANES', 'RAIL.TRAINS', 'RAIL.CROSS', 'RAIL.LATE', 'CUS.HELD', 'CUS.WAIT', 'CUS.UP']} /></Section>
    </Grid>
  </Page>;
}
/** The truck park and the gate from above, north at the top. One unit is half a metre. */
function Gate({ v }: { v: YardView }) {
  const X = (x: number) => (x - 430) * 2.9, Y = (y: number) => (768 - y) * 2.5, W = GATE.wait, trucks = v.veh.filter((q) => q.k === 'truck' && q.x > 425 && q.x < 672 && q.y > 635 && q.y < 770), y0 = Y(GATE.booth);
  return <Diagram w={700} h={330} label={t('gate.gate')}><rect width="700" height="330" fill="var(--sunk)" /><rect y={Y(756)} width="700" height={12 * 2.5} fill="var(--line)" /><rect x={X(W.x(-0.6))} y={Y(W.top + 9)} width={(W.n + 0.4) * 5 * 2.9} height={(W.top - W.out + 18) * 2.5} fill="var(--panel)" stroke="var(--line)" /><text x={X(W.x(0))} y={Y(W.out - 16)} fontSize="13" fill="var(--mute)">{t('gate.park')}</text>
    {Array.from({ length: W.n + 1 }, (_, k) => <path key={k} d={`M${X(W.x(k) - 2.5)} ${Y(W.top - 5)}V${Y(W.out + 4)}`} stroke="var(--line)" strokeWidth="1.2" />)}
    {[GATE.entry, GATE.exit].map((l, s) => Array.from({ length: l.n }, (_, i) => { const x = l.x0 + i * GATE.w, open = i < (s ? v.gate.out : v.gate.open), busy = !!v.gate.lanes[s ? GATE.entry.n + i : i]; return <g key={s + '.' + i}><rect x={X(x) - 5.4} y={y0 - 26} width="10.8" height="56" fill={!open ? 'var(--dead)' : busy ? 'var(--warn-soft)' : 'var(--panel)'} stroke="var(--mute)" strokeWidth=".8" /><rect x={X(x) - 5.4} y={y0 + 6} width="10.8" height="3" fill={open ? 'var(--ok)' : 'var(--crit)'} /><text x={X(x)} y={y0 + 44} fontSize="12" textAnchor="middle" fill="var(--ink)" className="num">{i + 1}</text></g>; }))}
    <text x={X(GATE.entry.x0 + 3.5 * GATE.w)} y={y0 + 62} textAnchor="middle" fontSize="14" fontWeight="600" fill="var(--ink)">{t('gate.in')} ↓</text><text x={X(GATE.exit.x0 + 2.5 * GATE.w)} y={y0 + 62} textAnchor="middle" fontSize="14" fontWeight="600" fill="var(--ink)">{t('gate.out')} ↑</text>
    {trucks.map((q) => { const a = q.body, h = (Math.atan2(a[0]! - a[4]!, a[1]! - a[5]!) * 180) / Math.PI; return <g key={q.id} transform={`translate(${X(q.x)} ${Y(q.y)}) rotate(${h})`}><rect x="-3.4" y="-16" width="6.8" height="38" rx="1" fill={q.load[0] || q.load[1] ? 'var(--c1)' : 'var(--mute)'} /><rect x="-3.4" y="-22" width="6.8" height="7" rx="1.5" fill="var(--ink)" /></g>; })}
  </Diagram>;
}
function Rail({ v }: { v: YardView }) {
  const now = useTwin((s) => s.snap?.time ?? 0), due = v.trains.filter((x) => x.phase === 'due').sort((a, b) => a.due - b.due)[0], X = (x: number) => 40 + ((x - 100) / 760) * 780, here = v.trains.filter((x) => x.phase !== 'due');
  return <div className="space-y-3"><Diagram w={860} h={190} label={t('gate.rail')} minWidth={620}><rect width="860" height="190" fill="var(--sunk)" />
    <rect x={X(812)} width="18" height="190" fill={v.crossing ? 'var(--crit-soft)' : 'var(--line)'} /><path d={`M${X(812) - 4} 14h26M${X(812) - 4} 170h26`} stroke={v.crossing ? 'var(--crit)' : 'var(--ok)'} strokeWidth="5" opacity={v.crossing ? 1 : 0.35} />
    {[0, 1, 2, 3].map((k) => { const y = 34 + (3 - k) * 38, q = here.find((x) => x.track === k); return <g key={k}><path d={`M0 ${y + 8}H860`} stroke="var(--dead)" strokeWidth="3" /><text x="4" y={y - 4} fontSize="12" fill="var(--mute)" className="num">{t('gate.track', { n: k + 1 })}{q ? '' : `: ${t('gate.free')}`}</text>{q && <><Train q={q} y={y} X={X} /></>}</g>; })}
    {v.cranes.filter((c) => c.kind === 'rmg').map((c) => <g key={c.id} transform={`translate(${X(c.x)} 0)`}><rect x="-7" y="8" width="14" height="172" fill="none" stroke="var(--c2)" strokeWidth="3" /><rect x="-6" y={34 + ((471 - c.y) / 39) * 114 + 4} width="12" height="6" fill={c.boxes.length ? 'var(--c1)' : 'var(--c2)'} /></g>)}
  </Diagram>
    <ul className="divide-y divide-line">{here.map((q) => <li key={q.id} className="num flex flex-wrap items-center gap-x-4 gap-y-1 py-2"><b className="min-w-24 font-medium">{assetName(q.id)}</b><span className="min-w-40 flex-1 text-sm">{t('gate.track', { n: q.track + 1 })}, {t('gate.phase.' + q.phase)}</span><span className="text-sm">{q.bring > 0 && `${t('gate.toUnload', { n: q.bring })}, `}{t('gate.loaded', { n: q.put, m: q.take })}</span><span className={`text-sm ${now > q.leave ? 'text-warn' : 'text-mute'}`}>{t('gate.leaves', { t: hhmm(q.leave) })}</span></li>)}</ul>
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2"><span className="num">{due && t('gate.nextTrain', { t: hhmm(due.due) })}</span><span className="flex flex-wrap items-center gap-2 text-sm">{t('gate.crossRule')}<Seg label={t('gate.crossRule')} value={v.rail.priority ? 'train' : 'trucks'} onChange={(x) => void command('RAIL-SYS', 'yard.train', x)} options={[{ v: 'train', text: t('gate.trainFirst') }, { v: 'trucks', text: t('gate.trucksFirst') }]} /></span></div></div>;
}
function Train({ q, y, X }: { q: YardView['trains'][number]; y: number; X: (x: number) => number }) {
  const off = q.x - 788, w = 19.8 * (780 / 760), done = q.had + q.take > 0 ? q.put / Math.max(1, q.take) : 0; return <g>{Array.from({ length: q.n }, (_, i) => { const x = X(778 - i * 19.8 + off); return x > -w && x < 860 + w && <rect key={i} x={x - w / 2 + 1} y={y} width={w - 2} height="8" fill={q.phase === 'work' || q.phase === 'test' || q.phase === 'out' ? (i / q.n < done ? 'var(--c1)' : 'var(--mute)') : 'var(--c2)'} />; })}<rect x={X(q.x + 1 + q.loco)} y={y - 3} width="20" height="13" rx="2" fill="var(--ink)" /></g>;
}
function Customs({ v }: { v: YardView }) {
  const up = useTwin((s) => s.snap?.points['CUS.UP']?.v) !== false, wait = useNum('CUS.WAIT'), n = useNum('CUS.HELD'), held = useBoxList({ want: 'held', max: 6 });
  return <div className="space-y-3"><Facts rows={[[t('gate.system'), t(up ? 'gate.up' : 'gate.downS'), up ? '' : 'text-crit'], [t('gate.waitP'), fmt(wait)], [t('gate.hold'), fmt(n)], [t('gate.seen'), fmt(v.customs.seen)]]} />{held?.length ? <ul className="divide-y divide-line">{held.map((b) => <li key={b.id} className="flex items-center gap-2 py-1"><span className="num min-w-0 flex-1 text-sm"><b className="font-medium">{numberOf(b)}</b><span className="block text-mute">{boxPlace(b, v)}</span></span><button className="btn" onClick={() => void command('BOX-' + b.id, 'yard.release')}>{t('gate.release')}</button></li>)}</ul> : <p className="text-mute">{t('gate.noHeld')}</p>}</div>;
}
function Weight() {
  const v = useYard(), list = useBoxList({ want: 'noWeight', max: 8 }); return list?.length ? <ul className="divide-y divide-line">{list.map((b) => <li key={b.id} className="flex items-center gap-2 py-1"><span className="num min-w-0 flex-1 text-sm"><b className="font-medium">{boxNumber(b.id, b.line)}</b><span className="block text-mute">{t('gate.for')} {b.call ? assetName(v.ships.find((w) => w.call === b.call)?.ship ?? b.call) : ''}</span></span><button className="btn" onClick={() => void command('BOX-' + b.id, 'yard.weigh')}>{t('gate.weigh')}</button></li>)}</ul> : <p className="text-mute">{t('gate.noVgm')}</p>;
}
function Flows({ v }: { v: YardView }) {
  const l = v.log, miss = l.start + l.inShip + l.inTruck + l.inTrain - l.outShip - l.outTruck - l.outTrain - v.count, max = Math.max(1, l.inShip, l.outShip, l.inTruck, l.outTruck, l.inTrain, l.outTrain);
  return <div className="space-y-2"><div className="num grid grid-cols-[auto_1fr_1fr] items-center gap-x-3 gap-y-2 text-sm"><span /><b>{t('gate.in')}</b><b>{t('gate.out')}</b>{([['ship', l.inShip, l.outShip], ['truck', l.inTruck, l.outTruck], ['train', l.inTrain, l.outTrain]] as const).map(([k, a, b]) => <div key={k} className="contents"><span>{t('gate.' + k)}</span>{[a, b].map((n, i) => <span key={i}>{fmt(n)}<Bar f={(n / max) * 0.79} tone="ok" /></span>)}</div>)}</div>
    <Facts rows={[[t('gate.start'), fmt(l.start)], [t('gate.now'), fmt(v.count)]]} /><p className={miss ? 'font-semibold text-crit' : 'text-ok'}>{miss ? t('gate.bad', { n: Math.abs(miss) }) : `✓ ${t('gate.ok')}`}</p></div>;
}
