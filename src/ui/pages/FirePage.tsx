import { scrolls } from '@/ui/scrolls';
import type { SafetyView, IncidentRow, UnitRow } from '@/engine/modules/safety';
import { assetName, t } from '@/i18n';
import { ACTS, FIRE as F, INCIDENTS, ZONES, type Act } from '@/seed/safety';
import { command, useNum, useTwin, useView } from '@/store/twin';
import { AlarmList } from '../components/Alarms';
import { Bar, Grid, Page, Section, Seg } from '../components/basic';
import { Diagram, Flow } from '../components/Diagram';
import { FaultPanel, PointTable, Reading } from '../components/Points';
import { PortMap, pts, Tabs, useTab, WindArrow } from '../components/PortMap';
import { See, Tile } from '../components/Terminal';
import { TrendChart } from '../components/TrendChart';
import { fmt, hhmm, span } from '../format';
import { Row } from './BulkPage';
import { NatureTab } from './fire/NatureTab';
import { OilTab } from './fire/OilTab';
import { StormTab } from './fire/StormTab';

const TABS = ['fire', 'oil', 'storm', 'nature'] as const;
export const AutoMode = ({ on, target, action, label }: { on: boolean; target: string; action: string; label: string }) => <Row k={label}><Seg label={label} value={on ? 'auto' : 'manual'} options={[{ v: 'auto', text: t('common.auto') }, { v: 'manual', text: t('common.manual') }]} onChange={(x) => void command(target, action, x === 'auto')} /></Row>;
export default function FirePage() {
  const [tab, set] = useTab(TABS); return <Page id="fire" title={t('page.fire')}><Tabs list={TABS} prefix="fr.tab" value={tab} onChange={set} />{tab === 'fire' ? <Fire /> : tab === 'oil' ? <OilTab /> : tab === 'storm' ? <StormTab /> : <NatureTab />}</Page>;
}
function Fire() {
  const v = useView<SafetyView>('safety')!, live = v.list.filter((q) => !q.end && q.known), old = v.list.filter((q) => q.end).reverse();
  return <Grid>
    <Section id="now" title={t('fr.now')} span={5} hint={t('fr.nowHint')}><div className="space-y-3"><AutoMode on={v.auto} target="FP" action="safety.auto" label={t('fr.mode')} />{live.length ? live.map((q) => <Card key={q.id} q={q} units={v.units} />) : <p className="rounded-md bg-sunk px-3 py-3">{t('fr.calm')}</p>}</div></Section>
    <Section id="map" title={t('fr.map')} span={7} hint={t('fr.mapHint')}><TeamMap v={v} /></Section>
    <Section id="faults" title={t('fr.faults')} span={12}><FaultPanel system="fire" /></Section>
    <Section id="table" title={t('fr.table')} span={12} hint={t('fr.tableHint')}><Matrix v={v} /></Section>
    <Section id="water" title={t('fr.water')} span={7} hint={t('fr.waterHint')}><Ring v={v} /></Section>
    <Section id="alarms" title={t('fr.alarms')} span={5}><AlarmList system="fire" /></Section>
    <Section id="teams" title={t('fr.teams')} span={7}><Teams v={v} /></Section>
    <Section id="last" title={t('fr.last')} span={5}>{old.length ? <ul className="divide-y divide-line">{old.slice(0, 6).map((q) => <li key={q.id} className="num flex flex-wrap gap-x-3 py-2"><b className="mr-auto font-medium">{t('inc.kind.' + q.kind)}</b><span className="text-mute">{hhmm(q.at)}</span><span>{span(q.end - q.at)}</span></li>)}</ul> : <p className="text-mute">{t('fr.none')}</p>}{v.log.answer.length > 0 && <p className="num mt-2 text-sm">{t('fr.answer')}: <b>{fmt(v.log.answer.reduce((a, b) => a + b, 0) / v.log.answer.length / 60, 1)} min</b></p>}</Section>
    <Section id="trend" title={t('fr.trend')} span={12}><TrendChart ids={['FIR.BAR', 'FIR.FLOW', 'FIR.SIZE', 'FIR.HEAT']} hours={3} height={120} /></Section>
    <Section id="points" title={t('fr.points')} span={12}><PointTable ids={['FIR.BAR', 'FIR.FLOW', 'FIR.FOAM', 'FIR.E', 'FIR.D', 'FIR.READY', 'FIR.INC', 'FIR.FIRE', 'FIR.SIZE', 'FIR.HEAT', ...ZONES.map((z) => z.id + '.STATE')]} /></Section>
  </Grid>;
}
function Card({ q, units }: { q: IncidentRow; units: UnitRow[] }) {
  const now = useTwin((s) => s.snap!.time), water = INCIDENTS[q.kind].water > 0 || q.kind === 'tankFire', steps: [string, number][] = [['since', q.at], ['known', q.known], ['first', q.first], ['held', q.held]], mine = units.filter((u) => u.inc === q.id);
  return <div className="rounded-md border-2 border-crit p-3"><div className="mb-2 flex flex-wrap items-baseline gap-x-3"><b className="mr-auto text-crit">{t('inc.kind.' + q.kind)}: {assetName(q.target)}</b><span className="num text-sm">{span(now - q.at)}</span></div>
    <ol className="num mb-3 grid grid-cols-2 gap-1 text-sm sm:grid-cols-4">{steps.map(([k, at]) => <li key={k} className={`rounded px-2 py-1 ${at ? 'bg-accent-soft' : 'bg-sunk text-mute'}`}>{t('fr.' + k)}<br /><b>{at ? hhmm(at) : '…'}</b></li>)}</ol>
    <div className="space-y-2 text-sm">{q.kind !== 'mob' && <div><div className="num flex justify-between"><span>{t('fr.size')}</span><b>{fmt(q.size * 100)} %</b></div><Bar f={q.size} tone="crit" /></div>}{water && <div><div className="num flex justify-between"><span>{t('fr.need')}</span><b>{q.got > 2 ? '> 200' : fmt(q.got * 100)} %</b></div><Bar f={q.got} tone={q.got >= 1 ? 'ok' : 'warn'} /></div>}{q.kind === 'tankFire' && <div><div className="num flex justify-between"><span>{t('fr.heat')}</span><b>{fmt(q.near * 100)} %</b></div><Bar f={q.near} /></div>}
      {q.kind === 'mob' && <div><div className="num flex justify-between"><span>{t('fr.fit')}</span><b>{fmt(q.fit * 100)} %</b></div><Bar f={q.fit} tone={q.fit > 0.4 ? 'ok' : 'crit'} />{!q.aboard && (q.ring ? <p className="mt-2 text-ok">{t('fr.ringOn')}</p> : <button className="btn mt-2" onClick={() => void command('CT', 'safety.ring')}>{t('fr.ring')}</button>)}</div>}{q.hurt > 0 && <p className="num">{t('fr.hurt')}: <b>{q.hurt}</b>, {t('fr.saved')}: <b>{q.saved}</b></p>}
      <p>{mine.length ? mine.map((u) => `${assetName(u.id)} (${t('fr.st.' + u.state).toLowerCase()}${u.eta ? `, ${fmt(u.eta / 60, 1)} min` : ''})`).join(', ') : null}</p><See id="" at={[q.x, q.y, q.kind === 'tankFire' || q.kind === 'gas' ? 230 : 150]} /></div></div>;
}
const TONE: Record<UnitRow['kind'], string> = { fire: 'var(--crit)', foam: 'var(--c4)', med: 'var(--ok)', haz: 'var(--warn)', boat: 'var(--c5)', guard: 'var(--c7)', patrol: 'var(--c7)', city: 'var(--c2)' };
function TeamMap({ v }: { v: SafetyView }) {
  const wind = useNum('ENV.WIND'), live = v.list.filter((q) => !q.end && q.known);
  return <PortMap x0={-1500} y1={900} w={3860} h={1520} label={t('fr.map')} minWidth={720}>
    {ZONES.map((z) => { const on = live.some((q) => q.zone === z.id); return <circle key={z.id} cx={z.at[0]} cy={-z.at[1]} r={z.r} fill={on ? 'var(--crit)' : 'none'} fillOpacity={on ? 0.14 : 0} stroke={on ? 'var(--crit)' : 'var(--mute)'} strokeWidth={on ? 12 : 5} strokeDasharray={on ? undefined : '18 14'}><title>{assetName(z.id)}</title></circle>; })}
    {v.units.map((u) => u.way.length > 1 && <polyline key={u.id} points={pts([[u.x, u.y], ...u.way.slice(1)])} fill="none" stroke={TONE[u.kind]} strokeWidth="13" strokeDasharray="30 18" opacity=".9" />)}
    {live.map((q) => <g key={q.id} transform={`translate(${q.x} ${-q.y})`}>{q.r > 0 && <circle r={q.r} fill="var(--crit)" fillOpacity=".16" stroke="var(--crit)" strokeWidth="6" />}<path d="M0 -46L42 30H-42Z" fill="var(--crit)" stroke="var(--panel)" strokeWidth="8" /><path d="M0 -20V6M0 14V22" stroke="var(--panel)" strokeWidth="9" /></g>)}
    {v.units.filter((u) => u.x < 2360 && (u.state !== 'home' || u.kind === 'fire' || u.kind === 'boat' || u.kind === 'med')).map((u) => <g key={u.id} transform={`translate(${u.x} ${-u.y})`}><title>{assetName(u.id)}</title><circle r={u.state === 'home' ? 15 : 27} fill={TONE[u.kind]} stroke="var(--panel)" strokeWidth="7" />{u.state !== 'home' && u.state !== 'back' && !(u.state === 'work' && v.units.some((o) => o !== u && o.id < u.id && o.state === 'work' && Math.hypot(o.x - u.x, o.y - u.y) < 60)) && <text y="-52" textAnchor="middle" fontSize="72" fill="var(--ink)" stroke="var(--panel)" strokeWidth="16" paintOrder="stroke">{assetName(u.id)}</text>}</g>)}
    <WindArrow x={2240} y={420} from={v.wdir} speed={`${fmt(wind)} m/s`} />
  </PortMap>;
}
function Matrix({ v }: { v: SafetyView }) {
  const live = v.list.filter((q) => !q.end && q.known), cell = (z: (typeof ZONES)[number], a: Act) => {
    if (!(z.acts as readonly Act[]).includes(a)) return <span className="text-mute/40" title={t('fr.notHere')}>·</span>; const q = live.find((i) => i.zone === z.id), o = q?.acts[a];
    if (!q) return <span className="inline-block size-3 rounded-full border-2 border-line" title={t('fr.todo')} />; if (o?.ok) return <span className="font-bold text-ok" title={`${t('fr.proved')} ${hhmm(o.ok)}`}>✓<span className="sr-only">{t('fr.proved')}</span></span>; if (o) return <span className="font-bold text-warn" title={t('fr.asked')}>…<span className="sr-only">{t('fr.asked')}</span></span>;
    return <button className="btn min-h-8 px-2" onClick={() => void command(z.id, 'safety.act', a)} aria-label={`${assetName(z.id)}: ${t('inc.act.' + a)}`}>!</button>;
  };
  return <><div className="overflow-x-auto" ref={scrolls}><table className="w-full min-w-[56rem] border-collapse text-sm"><thead><tr><th className="cell align-bottom">{t('fr.zone')}</th><th className="cell align-bottom">{t('fr.state')}</th>{ACTS.map((a) => <th key={a} className="h-36 border-b border-line p-0 align-bottom"><span className="mx-auto block w-fit max-w-32 rotate-180 py-1 font-medium [writing-mode:vertical-rl]">{t('inc.act.' + a)}</span></th>)}</tr></thead>
    <tbody>{ZONES.map((z) => <tr key={z.id} className={live.some((q) => q.zone === z.id) ? 'bg-crit-soft' : ''}><th scope="row" className="cell font-medium whitespace-nowrap">{assetName(z.id)}</th><td className="cell whitespace-nowrap"><Reading id={z.id + '.STATE'} plain /></td>{ACTS.map((a) => <td key={a} className="border-b border-line text-center">{cell(z, a)}</td>)}</tr>)}</tbody></table></div>
    <p className="mt-2 flex flex-wrap gap-x-5 text-sm text-mute"><span><span className="mr-1 inline-block size-3 rounded-full border-2 border-line" />{t('fr.todo')}</span><span><b className="text-warn">…</b> {t('fr.asked')}</span><span><b className="text-ok">✓</b> {t('fr.proved')}</span></p></>;
}
function Ring({ v }: { v: SafetyView }) {
  const lvl = useNum('WTR.LEVEL'), e = v.pumps['FP-E'], d = v.pumps['FP-D'], flow = v.flow, live = v.list.filter((q) => !q.end), sp = live.some((q) => q.acts.sprinkler?.ok), foam = live.some((q) => q.acts.foam?.ok) && v.foam > 0, hyd = v.units.some((u) => u.state === 'work' && (u.kind === 'fire' || u.kind === 'city')), cool = live.some((q) => q.acts.cooling?.ok), on = e.run || d.run, res = (F.reserve / 5000) * 100;
  const pump = (p: typeof e, id: string, name: string, y: number) => <g><Flow d={`M150 190H190V${y}H236`} on={p.run && flow > 0} rate={1} /><Flow d={`M284 ${y}H330V130H370`} on={p.run && flow > 0} rate={1} /><circle cx="260" cy={y} r="24" fill="var(--panel)" stroke={p.run ? 'var(--ok)' : 'var(--dead)'} strokeWidth="3" /><path d={`M251 ${y - 13}L277 ${y}L251 ${y + 13}Z`} fill={p.run ? 'var(--ok)' : 'none'} stroke="var(--ok)" /><text x="260" y={y - 32} textAnchor="middle" fontSize="14" fill="var(--ink)">{name}</text><text x="260" y={y + 42} textAnchor="middle" fontSize="13" fill="var(--mute)">{t(p.run ? 'common.on' : 'common.off')}</text><title>{id}</title></g>;
  const out = (y: number, k: string, use: boolean, note?: string) => <g><Flow d={`M560 130H590V${y}H620`} on={use && on} rate={0.8} width={5} /><circle cx="630" cy={y} r="9" fill={use ? 'var(--accent)' : 'var(--panel)'} stroke="var(--ink)" strokeWidth="1.5" /><text x="648" y={y + 5} fontSize="14" fill="var(--ink)">{t('fr.' + k)}{note ? `: ${note}` : ''}</text></g>;
  return <><Diagram w={800} h={290} label={t('fr.water')} minWidth={560}>
    <rect x="30" y="60" width="120" height="190" rx="6" fill="var(--sunk)" stroke="var(--ink)" strokeWidth="2" /><rect x="32" y={248 - lvl * 1.86} width="116" height={lvl * 1.86} fill="var(--pipe)" opacity=".45" /><rect x="32" y={248 - Math.min(lvl, res) * 1.86} width="116" height={Math.min(lvl, res) * 1.86} fill="var(--crit)" opacity=".28" /><path d={`M30 ${248 - res * 1.86}H150`} stroke="var(--crit)" strokeDasharray="5 4" /><text x="90" y="48" textAnchor="middle" fontSize="14" fill="var(--mute)">{t('fr.tank')}</text><text x="90" y={236} textAnchor="middle" fontSize="13" fill="var(--ink)">{t('fr.reserve')}</text><text x="90" y="140" textAnchor="middle" fontSize="15" fontWeight="600" className="num" fill="var(--ink)">{fmt(lvl)} %</text>
    {pump(e, 'FP-E', t('fr.pumpE'), 80)}{pump(d, 'FP-D', t('fr.pumpD'), 210)}
    <rect x="370" y="60" width="190" height="140" rx="26" fill="none" stroke={v.bar < F.main.low ? 'var(--crit)' : 'var(--pipe)'} strokeWidth="9" /><text x="465" y="112" textAnchor="middle" fontSize="14" fill="var(--mute)">{t('fr.ring_')}</text><text x="465" y="136" textAnchor="middle" fontSize="20" fontWeight="600" className="num" fill={v.bar < F.main.low ? 'var(--crit)' : 'var(--ink)'}>{fmt(v.bar, 1)} bar</text><text x="465" y="158" textAnchor="middle" fontSize="14" className="num" fill="var(--ink)">{fmt(flow)} l/min</text><text x="465" y="232" textAnchor="middle" fontSize="13" fill="var(--mute)">{v.sea ? t('fr.sea') : t('fr.jockey')}</text>
    {out(50, 'hydrants', hyd)}{out(105, 'sprinklers', sp)}{out(160, 'monitors', cool)}{out(215, 'foam', foam, `${fmt(v.foam, 1)} m³`)}
  </Diagram><div className="mt-2 grid gap-2 sm:grid-cols-2">{(['FP-E', 'FP-D'] as const).map((id) => <Row key={id} k={assetName(id)}><Seg label={assetName(id)} value={v.pumps[id].mode} options={(['auto', 'on', 'off'] as const).map((m) => ({ v: m, text: t('fr.pump' + m[0]!.toUpperCase() + m.slice(1)) }))} onChange={(x) => void command(id, 'safety.pump', x)} /></Row>)}</div>{v.foam < F.foam.stock - 0.05 && <button className="btn mt-2" onClick={() => void command('FP', 'safety.foam')}>{t('fr.refill')}</button>}</>;
}
function Teams({ v }: { v: SafetyView }) {
  const live = v.list.some((q) => !q.end && q.known);
  return <><div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3"><Tile k={t('point.teamsReady')} v={`${v.units.filter((u) => u.state === 'home').length} / ${v.units.length}`} /><Tile k={t('point.incidents')} v={String(v.list.filter((q) => !q.end && q.known).length)} tone={live ? 'text-crit' : ''} /><Tile k={t('point.foamStock')} v={`${fmt(v.foam, 1)} m³`} /></div>
    <div className="overflow-x-auto" ref={scrolls}><table className="w-full border-collapse text-sm"><thead><tr>{['team', 'crew', 'state', 'eta', 'do'].map((k) => <th key={k} className="cell">{t('fr.' + k)}</th>)}</tr></thead><tbody>{v.units.map((u) => <tr key={u.id}><th scope="row" className="cell font-medium"><span aria-hidden="true" className="mr-2 inline-block size-3 rounded-full" style={{ background: TONE[u.kind] }} />{assetName(u.id)}</th><td className="cell num">{u.crew}</td><td className="cell">{t('fr.st.' + u.state)}</td><td className="cell num">{u.eta ? `${fmt(u.eta / 60, 1)} min` : ''}</td><td className="cell">{u.state === 'home' || u.state === 'back' ? <button className="btn min-h-8" disabled={!live} onClick={() => void command(u.id, 'safety.send')}>{t('fr.send')}</button> : <button className="btn min-h-8" disabled={u.load > 0} onClick={() => void command(u.id, 'safety.recall')}>{t('fr.recall')}</button>}</td></tr>)}</tbody></table></div></>;
}
