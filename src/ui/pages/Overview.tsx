import { Link } from 'react-router';
import { assetName, t } from '@/i18n';
import { portStatus } from '@/store/status';
import { useTwin } from '@/store/twin';
import { AlarmList } from '../components/Alarms';
import { Bar, Grid, Page, Section } from '../components/basic';
import { Reading } from '../components/Points';
import { Spark, TrendChart } from '../components/TrendChart';
import { fmt, pointName, span, when } from '../format';
import { statusOf, useCalls, waitText } from '../components/Ships';
import { MiniMap } from '../port3d/MiniMap';
import { BERTHS } from '@/seed/site';
import { phasesDone } from '../nav';

const TILES = [['ENV.WIND', '/weather'], ['ENV.TIDE', '/weather'], ['ENV.VIS', '/weather'], ['PWR.LOAD', '/power'], ['WTR.PRESS', '/water'], ['WTR.LEVEL', '/water']] as const;
const CHART = ['ENV.TIDE', 'ENV.WIND'];
function Berths() {
  const v = useCalls(), at = v.calls.filter((c) => !c.planned && !['departed', 'outbound', 'channel', 'turning', 'waitPilot'].includes(c.status)), sea = v.calls.filter((c) => ['inbound', 'anchor', 'waitPilot', 'channel', 'turning', 'outbound', 'emergency'].includes(c.status));
  return <ul className="divide-y divide-line">{BERTHS.map((b) => { const l = at.filter((c) => c.berth === b.id); return <li key={b.id} className="flex gap-3 py-2"><Link to="/calls" className="w-36 shrink-0 rounded">{assetName(b.id)}</Link><div className="min-w-0 flex-1 space-y-1.5">{l.length ? l.map((c) => <div key={c.id}><div className="flex flex-wrap justify-between gap-x-3"><b className="font-medium">{assetName(c.ship)}</b><span className="text-sm text-mute">{statusOf(c)}{c.status === 'working' && `, ${fmt(c.progress * 100)} %`}</span></div>{c.wait && <p className="text-sm text-warn">{waitText(c)}</p>}<Bar f={c.progress * 0.79} tone="ok" /></div>) : <span className="text-mute">{t('overview.free')}</span>}</div></li>; })}
    <li className="flex gap-3 py-2"><Link to="/vts" className="w-36 shrink-0 rounded">{t('overview.water')}</Link><div className="min-w-0 flex-1">{sea.length ? sea.map((c) => <p key={c.id} className="flex flex-wrap justify-between gap-x-3"><b className="font-medium">{assetName(c.ship)}</b><span className="text-sm text-mute">{statusOf(c)}</span></p>) : <span className="text-mute">{t('vts.none')}</span>}</div></li></ul>;
}
export default function Overview() {
  const snap = useTwin((s) => s.snap)!;
  const st = portStatus(snap), top = st.limits[0]!;
  return <Page id="overview" title={t('overview.title')}>
    <Grid>
      <Section id="limit" title={t('overview.limit')} span={5}><Link to="/weather" className="block rounded">
        <p className={`text-2xl font-semibold ${top.used >= 1 ? 'text-crit' : top.used >= 0.8 ? 'text-warn' : ''}`}>{t('limit.' + top.key)}</p>
        <p className="num my-2">{top.used >= 1 ? t('overview.limitReached') : t('overview.limitNow', { now: fmt(top.now, top.unit === 'm' && top.limit > 100 ? 0 : 1), limit: top.limit, unit: top.unit })}</p>
        <Bar f={top.used} /><p className="num mt-1 text-sm text-mute">{t('overview.limitUsed', { n: fmt(top.used * 100) })}</p></Link>
      </Section>
      <Section id="alarms" title={t('overview.alarms')} span={7}><AlarmList max={5} /></Section>
      <Section id="portmap" title={t('overview.portMap')} span={5}><Link to="/port3d" className="block rounded" aria-label={t('ship.see3d')}><MiniMap still /></Link></Section>
      <Section id="berths" title={t('overview.berths')} span={7}><Berths /></Section>
      <Section id="systems" title={t('overview.systems')} span={5}><ul className="divide-y divide-line">{TILES.map(([id, to]) => <li key={id} className="flex items-center gap-3 py-2"><Link to={to} className="min-w-0 flex-1 rounded">{pointName(id)}</Link><Spark id={id} /><Reading id={id} className="min-w-20 text-right" /></li>)}</ul></Section>
      <Section id="map" title={t('overview.map')} span={7}><TrendChart ids={CHART} /></Section>
      <Section id="next" title={t('overview.next')} span={12}><ul className="grid gap-x-6 sm:grid-cols-2">{snap.upcoming.slice(0, 8).map((u) => <li key={u.kind + u.at} className="num flex gap-3 border-b border-line py-2"><span className="flex-1">{t('skip.' + u.kind)}{u.kind.endsWith('Water') ? `, ${u.label} m` : `: ${u.label}`}</span><span className="text-mute">{when(u.at)}</span><b>{span(u.at - snap.time)}</b></li>)}</ul><p className="mt-3 text-sm text-mute">{t('overview.phase', { n: phasesDone })}</p></Section>
    </Grid>
  </Page>;
}
