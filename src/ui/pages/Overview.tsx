import { scrolls } from '@/ui/scrolls';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { canPass } from '@/engine/marine/depth';
import type { CallRow } from '@/engine/modules/calls';
import { assetName, t } from '@/i18n';
import { CATALOGUE } from '@/seed/catalogue';
import { PARAMS } from '@/seed/params';
import { BERTHS } from '@/seed/site';
import { alarmRows, portStatus } from '@/store/status';
import { useNum, useTwin, useView } from '@/store/twin';
import { AlarmList } from '../components/Alarms';
import { Bar, Grid, Page, Section } from '../components/basic';
import { Reading } from '../components/Points';
import { kindName, statusOf, useCalls, waitText } from '../components/Ships';
import { Spark, TrendChart } from '../components/TrendChart';
import { eventText, fmt, hhmm, span, when } from '../format';
import type { PageId } from '../nav';
import { pathOf } from '../nav';
import { MiniMap } from '../port3d/MiniMap';
import { Delays, Plan } from './CallsPage';

/** One tile for each system: the page, the reading that tells most, and the systems whose alarms colour it. */
const TILES: [PageId, string, string[], string?][] = [['vts', 'VTS.ANCHOR', ['vts', 'pilot']], ['channel', 'CHN.INNER', ['channel']], ['cranes', 'CT.RATE', ['cranes']], ['yard', 'YRD.DENS', ['yard']], ['gate', 'GATE.QUEUE', ['gate']], ['bulk', 'BLK.RATE', ['bulk']], ['liquid', 'LIQ.RATE', ['liquid']], ['cruise', 'CRU.WAIT', ['cruise']], ['power', 'PWR.LOAD', ['power']], ['water', 'WTR.PRESS', ['water', 'drains']], ['water', 'HVAC.KW', ['climate'], 'climate'], ['it', 'IT.DOWN', ['it']], ['energy', 'NRG.CO2', ['energy']], ['fire', 'FIR.READY', ['fire', 'spill', 'nature']], ['security', 'SEC.OPEN', ['security']], ['services', 'SVC.OPEN', ['services']], ['assets', 'UPK.OPEN', ['upkeep']], ['weather', 'ENV.WIND', ['sea']]];
const EDGE = ['', 'var(--crit)', 'var(--warn)', 'var(--accent)', 'var(--mute)'];
export default function Overview() {
  const snap = useTwin((s) => s.snap)!, v = useCalls(), st = portStatus(snap);
  return <Page id="overview" title={t('overview.title')}>
    <Grid>
      <Section id="glance" title={t('ovw.strip')} span={12}><Glance /></Section>
      <Section id="alarms" title={t('overview.alarms')} span={7}><AlarmList max={6} /></Section>
      <Section id="limit" title={t('overview.limit')} span={5}><Limits st={st} calls={v.calls} /></Section>
      <Section id="portmap" title={t('overview.portMap')} span={5}><Link to="/port3d" className="block rounded" aria-label={t('ship.see3d')}><MiniMap still /></Link></Section>
      <Section id="arrivals" title={t('ovw.arrivals')} span={7}><Arrivals calls={v.calls} now={snap.time} /></Section>
      <Section id="systems" title={t('ovw.systems')} span={12} hint={t('ovw.sysHint')}><ul className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">{TILES.map((x) => <SysTile key={x[1]} x={x} />)}</ul></Section>
      <Section id="plan" title={t('ovw.plan')} span={8}><Plan calls={v.calls} now={snap.time} days={2} onPick={() => undefined} /></Section>
      <Section id="delays" title={t('ovw.delays')} span={4}><Delays calls={v.calls} log={v.log} /></Section>
      <Section id="berths" title={t('ovw.berths')} span={5}><Berths calls={v.calls} /></Section>
      <Section id="map" title={t('overview.map')} span={7}><TrendChart ids={['ENV.TIDE', 'ENV.WIND']} height={120} /></Section>
      <Section id="work" title={t('ovw.work')} span={6}><Latest /></Section>
      <Section id="next" title={t('overview.next')} span={6}><ul>{snap.upcoming.slice(0, 8).map((u) => <li key={u.kind + u.at} className="num flex gap-3 border-b border-line py-2"><span className="flex-1">{t('skip.' + u.kind)}{u.kind.endsWith('Water') ? `, ${u.label} m` : `: ${u.label}`}</span><span className="text-mute max-sm:order-1 max-sm:text-sm">{when(u.at)}</span><b className="max-sm:order-1">{span(u.at - snap.time)}</b></li>)}</ul></Section>
    </Grid>
  </Page>;
}
const Fig = ({ k, to, children, sub, tone }: { k: string; to: PageId; children: ReactNode; sub?: string; tone?: string }) => <div className="min-w-0 border-line px-3 py-1 max-sm:rounded-md max-sm:bg-sunk max-sm:py-2 max-sm:last:col-span-2 sm:border-l sm:first:border-l-0"><Link to={pathOf(to)} className="block min-h-6 rounded text-sm leading-6 text-mute underline-offset-2 hover:underline">{k}</Link><div className={`num text-2xl font-semibold ${tone ?? ''}`}>{children}</div>{sub && <p className="num text-sm text-mute">{sub}</p>}</div>;
function Glance() {
  const off = useNum('YRD.RFOFF'), hot = useNum('YRD.RFHOT'), anchor = useNum('VTS.ANCHOR'), sec = useNum('SEC.LEVEL', 1), work = useNum('UPK.WORK'), open = useNum('UPK.OPEN');
  return <div className="grid grid-cols-2 gap-2 sm:gap-x-0 sm:gap-y-3 sm:grid-cols-4 xl:grid-cols-7"><Fig k={t('ovw.anchor')} to="vts">{fmt(anchor)}</Fig><Fig k={t('ovw.rate')} to="cranes"><Reading id="CT.RATE" className="text-2xl" plain /></Fig><Fig k={t('ovw.dens')} to="yard"><Reading id="YRD.DENS" className="text-2xl" plain /></Fig><Fig k={t('ovw.visit')} to="gate"><Reading id="GATE.VISIT" className="text-2xl" plain /></Fig><Fig k={t('ovw.risk')} to="yard" tone={off + hot > 0 ? 'text-warn' : ''} sub={t('ovw.riskSub', { a: off, b: hot })}>{off + hot > 0 && '▲ '}{fmt(off + hot)}</Fig><Fig k={t('ovw.security')} to="security" tone={sec > 1 ? 'text-warn' : ''}>{t('ovw.secLevel', { n: sec })}</Fig><Fig k={t('ovw.teams')} to="assets" sub={`${fmt(work)} ${t('point.ordersWork').toLowerCase()}`}>{fmt(open)}</Fig></div>;
}
function SysTile({ x: [page, point, systems, name] }: { x: (typeof TILES)[number] }) {
  const snap = useTwin((s) => s.snap)!, l = alarmRows(snap).filter((r) => systems.includes(r.def.system) && r.st.active), p = l.length ? Math.min(...l.map((r) => r.def.priority)) : 0, d = CATALOGUE.points.find((q) => q.id === point)!;
  return <li className="min-w-0 rounded-md border border-line p-2" style={p ? { borderColor: EDGE[p], borderWidth: 2 } : undefined}><Link to={pathOf(page) + (name ? '?tab=' + name : '')} className="block min-h-6 truncate rounded text-sm leading-6 font-medium" title={t('page.' + page)}>{name ? t('system.' + name) : t('short.' + page)}</Link><div className="flex items-end justify-between gap-1"><Reading id={point} className="text-lg whitespace-nowrap" plain /><Spark id={point} /></div><p className="truncate text-sm text-mute" title={t('point.' + d.name)}>{t('point.' + d.name)}</p><p className="text-sm" style={{ color: p ? EDGE[p] : 'var(--ok)' }}>{p ? `▲ ${t(l.length > 1 ? 'ovw.tileAlarms' : 'ovw.tileAlarm', { n: l.length })}` : `● ${t('ovw.tileOk')}`}</p></li>;
}
/** The limit that is nearest now, then the hours when the forecast passes one, and the water for the next deep ship. */
function Limits({ st, calls }: { st: ReturnType<typeof portStatus>; calls: CallRow[] }) {
  const w = useView<{ forecast: { t: number; wind: number }[] }>('weather'), top = st.limits[0]!, now = useTwin((s) => s.snap!.time), hs = useNum('ENV.HS'), silt = useCalls().silt, L = PARAMS.limits;
  const next = ([['craneWind', L.craneStop], ['gangway', L.gangwayWind], ['tankerWind', L.tankerDisconnect]] as const).flatMap(([k, lim]) => { const i = w?.forecast.findIndex((f) => f.wind * 1.35 >= lim) ?? -1; return i > 0 ? [{ k, at: w!.forecast[i]!.t, lim }] : []; });
  const ship = calls.filter((c) => (c.planned || c.status === 'anchor') && c.start > now && c.start < now + 48 * 3600).sort((a, b) => b.tin - a.tin)[0], slot = Math.floor(now / 1800) * 1800; let from = 0, to = 0; if (ship) for (let k = 0; k < 60; k++) { const ok = canPass(ship.tin, slot + k * 1800, true, hs, silt); if (ok && !from) from = slot + k * 1800; if (from && !ok) { to = slot + k * 1800; break; } }
  return <><Link to="/weather" className="block rounded"><p className={`text-xl font-semibold ${top.used >= 1 ? 'text-crit' : top.used >= 0.8 ? 'text-warn' : ''}`}>{t('limit.' + top.key)}</p><p className="num my-1">{top.used >= 1 ? t('overview.limitReached') : t('overview.limitNow', { now: fmt(top.now, top.unit === 'm' && top.limit > 100 ? 0 : 1), limit: top.limit, unit: top.unit })}</p><Bar f={top.used} /><p className="num mt-1 text-sm text-mute">{t('overview.limitUsed', { n: fmt(top.used * 100) })}</p></Link>
    <h3 className="mt-3 font-medium">{t('ovw.forecast')}</h3>{next.length ? <ul className="num text-sm">{next.map((n) => <li key={n.k} className="flex justify-between border-b border-line py-1"><span>{t('ovw.passes', { what: t('limit.' + n.k), v: n.lim, u: 'm/s' })}</span><b className="text-warn">{when(n.at)}</b></li>)}</ul> : <p className="text-sm text-mute">{t('ovw.noLimit')}</p>}
    <h3 className="mt-3 font-medium">{t('ovw.depth')}</h3>{ship ? <p className="num text-sm">{t('ovw.deepest', { ship: assetName(ship.ship), d: fmt(ship.tin, 1) })} {from ? <b>{from <= now + 1800 ? t('ovw.over') : t('ovw.at', { time: hhmm(from) })}{to ? ` – ${hhmm(to)}` : ''}</b> : null}</p> : <p className="text-sm text-mute">{t('ovw.noDeep')}</p>}</>;
}
function Arrivals({ calls, now }: { calls: CallRow[]; now: number }) {
  const gone = ['departed'], rows = calls.filter((c) => !gone.includes(c.status)).flatMap((c) => { const here = !c.planned && !['inbound', 'anchor', 'waitPilot', 'channel', 'turning', 'berthing', 'announced'].includes(c.status); return [{ c, k: here ? 'out' : 'in', at: here ? c.end : c.start }]; }).filter((r) => r.at > now - 3600).sort((a, b) => a.at - b.at).slice(0, 8);
  return <div className="overflow-x-auto" ref={scrolls}><table className="num w-full text-sm"><tbody>{rows.map(({ c, k, at }) => <tr key={c.id}><td className="cell whitespace-nowrap"><b className="font-medium">{hhmm(at)}</b> <span className="text-mute max-sm:block">{span(at - now)}</span></td><td className="cell whitespace-nowrap">{k === 'in' ? '↓' : '↑'} {t('ovw.' + k)}</td><td className="cell"><Link to="/calls" className="rounded font-medium">{assetName(c.ship)}</Link><span className="block text-mute">{kindName(c.kind)}</span><span className="block sm:hidden">{statusOf(c)}{c.wait && <span className="block text-warn">{waitText(c)}</span>}</span></td><td className="cell max-sm:hidden">{assetName(c.berth)}</td><td className="cell max-sm:hidden">{statusOf(c)}{c.wait && <span className="block text-warn">{waitText(c)}</span>}</td></tr>)}</tbody></table></div>;
}
function Berths({ calls }: { calls: CallRow[] }) {
  const at = calls.filter((c) => !c.planned && !['departed', 'outbound', 'channel', 'turning', 'waitPilot'].includes(c.status));
  return <ul className="divide-y divide-line">{BERTHS.map((b) => { const l = at.filter((c) => c.berth === b.id); return <li key={b.id} className="flex gap-3 py-2"><span className="w-32 shrink-0">{assetName(b.id)}</span><div className="min-w-0 flex-1 space-y-1.5">{l.length ? l.map((c) => <div key={c.id}><div className="flex flex-wrap justify-between gap-x-3"><b className="font-medium">{assetName(c.ship)}</b><span className="num text-sm text-mute">{statusOf(c)}{c.status === 'working' && `, ${fmt(c.progress * 100)} %`}</span></div><Bar f={c.progress * 0.79} tone="ok" /></div>) : <span className="text-mute">{t('overview.free')}</span>}</div></li>; })}</ul>;
}
function Latest() {
  const l = useTwin((s) => s.events).filter((e) => !e.type.startsWith('alarm') && !e.data?.hidden).slice(-9).reverse();
  return l.length ? <ul className="divide-y divide-line text-sm">{l.map((e) => <li key={e.id} className="flex gap-3 py-1.5"><span className="num text-mute">{hhmm(e.at)}</span><span className="min-w-0 flex-1">{eventText(e)}</span></li>)}</ul> : <p className="text-mute">{t('ovw.quiet')}</p>;
}
