import { assetName, t } from '@/i18n';
import { command, useNum, usePoint, useView } from '@/store/twin';
import { AlarmList } from '../components/Alarms';
import { Grid, Page, Section, Seg } from '../components/basic';
import { Diagram, Flow } from '../components/Diagram';
import { FaultPanel, LoopPanel, PointTable } from '../components/Points';
import { Tabs, useTab } from '../components/PortMap';
import { ClimateTab, LiftTab } from './water/Climate';
import { DrainTab, SewageTab } from './water/Drains';
import { TrendChart } from '../components/TrendChart';
import { fmt, showValue } from '../format';

interface V { lead: 0 | 1; ready: [boolean, boolean]; volume: number; tank: number; balance: number; inTotal: number; outTotal: number; lossTotal: number; fireTotal: number }
const TREND = ['WTR.PRESS', 'WTR.LEVEL', 'WTR.OUT'];
const TABS = ['drink', 'drain', 'sewage', 'climate', 'lifts'] as const;
export default function WaterPage() {
  const [tab, set] = useTab(TABS); return <Page id="water" title={t('page.water')}><Tabs list={TABS} prefix="wt.tab" value={tab} onChange={set} />{tab === 'drink' ? <Drink /> : tab === 'drain' ? <DrainTab /> : tab === 'sewage' ? <SewageTab /> : tab === 'climate' ? <ClimateTab /> : <LiftTab />}</Page>;
}
function Drink() {
  const v = useView<V>('water')!;
  return <>
    <Grid>
      <Section id="diagram" title={t('water.title')} span={8}><Draw v={v} /></Section>
      <Section id="controls" title={t('water.controls')} span={4}><div className="space-y-3"><LoopPanel id="WTR.PC" /><LoopPanel id="WTR.LC" /><div className="flex items-center gap-2"><span className="mr-auto">{t('water.lead')}</span><Seg label={t('water.lead')} value={String(v.lead + 1)} onChange={(x) => void command('WTR', 'water.lead', Number(x))} options={[{ v: '1', text: '1' }, { v: '2', text: '2' }]} /></div></div></Section>
      <Section id="alarms" title={t('water.alarms')} span={4}><AlarmList system="water" /></Section>
      <Section id="trend" title={t('water.trend')} span={8}><TrendChart ids={TREND} hours={4} height={120} /></Section>
      <Section id="faults" title={t('water.faults')} span={4}><FaultPanel system="water" /></Section>
      <Section id="points" title={t('water.points')} span={8}><PointTable ids={['WTR.LEVEL', 'WTR.PRESS', 'WTR.IN', 'WTR.OUT', 'WTR.SPEED', 'WTR.VALVE', 'WTR.KW', 'WTR-P1.RUN', 'WTR-P2.RUN']} /></Section>
      <Section id="balance" title={t('water.balance')} span={4} hint={t('water.balanceHint')}><dl className="num grid grid-cols-[1fr_auto] gap-y-1">{([['in', v.inTotal], ['out', v.outTotal], ['loss', v.lossTotal], ['fire', v.fireTotal], ['error', Math.abs(v.balance) < 0.05 ? 0 : v.balance]] as const).map(([k, x]) => <div key={k} className="contents"><dt>{t(k === 'fire' ? 'wt.fire' : 'water.' + k)}</dt><dd className="text-right font-semibold">{fmt(x, 1)} m³</dd></div>)}</dl></Section>
    </Grid>
  </>;
}
function Draw({ v }: { v: V }) {
  const inn = useNum('WTR.IN'), out = useNum('WTR.OUT'), lvl = useNum('WTR.LEVEL'), sp = useNum('WTR.SPEED'), r1 = usePoint('WTR-P1.RUN')?.v === true, r2 = usePoint('WTR-P2.RUN')?.v === true;
  const V = (p: { id: string; x: number; y: number; a?: 'start' | 'middle' | 'end' }) => { const r = usePoint(p.id); return <text x={p.x} y={p.y} textAnchor={p.a ?? 'middle'} fontSize="16" fontWeight="600" fill="var(--ink)" className="num">{showValue(p.id, r?.v)}{r?.q === 'stale' ? ' ◌' : ''}</text>; };
  const pump = (n: 1 | 2, y: number, on: boolean, ready: boolean) => <g key={n}>
    <Flow d={`M330 ${y > 160 ? 210 : 210}H370V${y}H400`} on={on} rate={sp / 60} /><Flow d={`M440 ${y}H480V160H520`} on={on} rate={sp / 60} />
    <circle cx="420" cy={y} r="22" fill="var(--panel)" stroke={ready ? (on ? 'var(--ok)' : 'var(--dead)') : 'var(--crit)'} strokeWidth="3" /><path d={`M412 ${y - 12}L436 ${y}L412 ${y + 12}Z`} fill={on ? 'var(--ok)' : 'none'} stroke={ready ? 'var(--ok)' : 'var(--crit)'} strokeWidth="1.5" />
    <text x="420" y={y - 30} textAnchor="middle" fontSize="14" fill="var(--ink)">{assetName(`WTR-P${n}`)}</text><text x="420" y={y + 40} textAnchor="middle" fontSize="14" fill={ready ? 'var(--mute)' : 'var(--crit)'}>{ready ? (on ? `${fmt(sp)} %` : t('common.off')) : `✕ ${t('fault.pump.trip')}`}</text></g>;
  return <Diagram w={700} h={300} label={t('water.diagram')} minWidth={540}>
    <Flow d="M20 90H200" on={inn > 1} rate={inn / 200} /><path d="M112 78l24 24v-24l-24 24z" fill="var(--panel)" stroke="var(--ink)" strokeWidth="2" /><text x="124" y="66" textAnchor="middle" fontSize="14" fill="var(--mute)">{t('point.valve')}</text><V id="WTR.VALVE" x={124} y={126} /><text x="20" y="66" fontSize="14" fill="var(--mute)">{t('water.main')}</text><V id="WTR.IN" x={20} y={126} a="start" />
    <rect x="200" y="60" width="130" height="190" rx="6" fill="var(--sunk)" stroke="var(--ink)" strokeWidth="2" /><rect x="202" y={248 - lvl * 1.86} width="126" height={lvl * 1.86} fill="var(--pipe)" opacity=".5" /><text x="265" y="46" textAnchor="middle" fontSize="14" fill="var(--mute)">{t('water.tank')}</text><V id="WTR.LEVEL" x={265} y={160} /><text x="265" y="180" textAnchor="middle" fontSize="13" fill="var(--ink)" className="num">{fmt(v.volume)} m³</text>
    {pump(1, 90, r1, v.ready[0])}{pump(2, 225, r2, v.ready[1])}
    <Flow d="M520 160H680" on={out > 1} rate={out / 100} width={8} /><circle cx="560" cy="160" r="5" fill="var(--ink)" /><path d="M560 160V128" stroke="var(--ink)" /><V id="WTR.PRESS" x={560} y={120} /><V id="WTR.OUT" x={640} y={190} /><text x="680" y="140" textAnchor="end" fontSize="14" fill="var(--mute)">{t('water.net')}</text>
  </Diagram>;
}
