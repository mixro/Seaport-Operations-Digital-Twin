import type { SecEvent, Craft, Walker } from '@/engine/modules/security';
import { assetName, t } from '@/i18n';
import { CAMS, DOORS, FENCE, LEVELS, RESPONSE } from '@/seed/safety';
import { command, useTwin, useView } from '@/store/twin';
import { AlarmList } from '../components/Alarms';
import { Grid, Page, Section, Seg } from '../components/basic';
import { FaultPanel, PointTable } from '../components/Points';
import { PortMap, pts } from '../components/PortMap';
import { Tile } from '../components/Terminal';
import { TrendChart } from '../components/TrendChart';
import { fmt, hhmm, span } from '../format';
import { AutoMode } from './FirePage';

interface V { level: 1 | 2 | 3; since: number; auto: boolean; list: (Omit<SecEvent, 'x' | 'y'> & { x: number; y: number; next: string | null; wait: boolean })[]; craft: Pick<Craft, 'id' | 'x' | 'y' | 'h' | 'known'>[]; teams: Pick<Walker, 'id' | 'x' | 'y' | 'h' | 'state' | 'ev'>[]; staff: number; held: number; checks: number; cams: boolean[]; doors: ('forced' | 'shut')[]; fence: boolean[] }
export default function SecurityPage() {
  const v = useView<V>('security')!, L = LEVELS[v.level - 1]!, open = v.list.filter((e) => !e.end), done = v.list.filter((e) => e.end).reverse();
  return <Page id="security" title={t('page.security')}><Grid>
    <Section id="level" title={t('se.level')} span={5} hint={t('se.levelHint')}><div className="space-y-3"><Seg label={t('se.level')} value={String(v.level)} options={(['1', '2', '3'] as const).map((n) => ({ v: n as string, text: t('se.l.' + n) }))} onChange={(n) => void command('PORT', 'security.level', Number(n))} /><p>{t('se.lt.' + v.level)}</p>
      <div className="grid grid-cols-2 gap-2"><Tile k={t('se.guards')} v={`${v.staff} / ${L.guards}`} /><Tile k={t('se.check')} v={`${L.check * 100} %`} /><Tile k={t('se.lane')} v={L.lane === 1 ? t('se.normal') : `× ${fmt(L.lane, 1)}`} /><Tile k={t('se.ship')} v={L.ship ? span(L.ship) : t('se.normal')} /><Tile k={t('se.patrol')} v={span(L.patrol)} /><Tile k={t('se.visitors')} v={t(L.visitors ? 'common.yes' : 'common.no')} /></div></div></Section>
    <Section id="map" title={t('se.map')} span={7} hint={t('se.mapHint')}><Plan v={v} /></Section>
    <Section id="events" title={t('se.events')} span={7} hint={t('se.eventsHint')}><div className="space-y-3"><AutoMode on={v.auto} target="PORT" action="security.auto" label={t('se.mode')} />{open.length ? open.map((e) => <Event key={e.id} e={e} />) : <p className="rounded-md bg-sunk px-3 py-3">{t('se.none')}</p>}{done.length > 0 && <ul className="divide-y divide-line text-sm">{done.slice(0, 5).map((e) => <li key={e.id} className="num flex flex-wrap gap-x-3 py-1.5"><span className="mr-auto">{t('sec.kind.' + e.kind)}: {assetName(e.target)}</span><span className="text-mute">{hhmm(e.at)}</span><span>{t('se.closed')}, {span(e.end - e.at)}</span></li>)}</ul>}</div></Section>
    <Section id="faults" title={t('se.faults')} span={5}><FaultPanel system="security" /></Section>
    <Section id="room" title={t('se.room')} span={7}><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{CAMS.map((c, i) => <Cam key={c.id} n={i + 1} ok={v.cams[i]!} />)}</div></Section>
    <Section id="doors" title={t('se.doors')} span={5}><ul className="divide-y divide-line">{DOORS.map((d, i) => <li key={d.id} className="flex gap-3 py-1.5"><span className="mr-auto">{assetName(d.zone)}</span><b className={v.doors[i] === 'forced' ? 'text-crit' : 'text-ok'}>{t('se.' + v.doors[i])}</b></li>)}</ul><p className="mt-3 text-sm text-mute"><b className="text-ink">{t('se.who')}.</b> {t('se.whoText')}</p></Section>
    <Section id="alarms" title={t('se.alarms')} span={7}><AlarmList system="security" /></Section>
    <Section id="trend" title={t('se.trend')} span={5}><TrendChart ids={['SEC.STAFF', 'SEC.OPEN', 'GATE.QUEUE']} hours={12} height={110} /></Section>
    <Section id="points" title={t('se.points')} span={12}><PointTable ids={['SEC.LEVEL', 'SEC.OPEN', 'SEC.STAFF', 'SEC.CRAFT', 'SEC.CAMS', 'SEC.DOOR', 'SEC.FENCE', 'SEC.ITEM', 'SEC.SEAL']} /></Section>
  </Grid></Page>;
}
function Event({ e }: { e: V['list'][number] }) {
  const now = useTwin((s) => s.snap!.time), all = RESPONSE[e.kind], next = e.next;
  return <div className="rounded-md border-2 border-warn p-3"><div className="mb-2 flex flex-wrap gap-x-3"><b className="mr-auto">{t('sec.kind.' + e.kind)}: {assetName(e.target)}</b><span className="num text-sm">{span(now - e.at)}</span></div>
    <ol className="space-y-1">{all.map((s, i) => { const d = e.steps[i], now_ = d && i === e.steps.length - 1 && e.wait; return <li key={s} className={`num flex items-center gap-2 rounded px-2 py-1 ${now_ ? 'bg-accent-soft font-semibold' : d ? '' : 'text-mute'}`}><span aria-hidden="true" className={`w-5 text-center ${d && !now_ ? 'text-ok' : ''}`}>{d && !now_ ? '✓' : i + 1}</span><span className="mr-auto">{t('sec.step.' + s)}</span>{d && <span className="text-sm">{hhmm(d.at)}</span>}</li>; })}</ol>
    {next && <button className="btn mt-2" disabled={e.wait} onClick={() => void command(e.id, 'security.step', next)}>{e.wait ? t('se.wait') : `${t('se.next')}: ${t('sec.step.' + next)}`}</button>}</div>;
}
function Plan({ v }: { v: V }) {
  const open = v.list.filter((e) => !e.end);
  return <PortMap x0={-1650} y1={860} w={4200} h={2100} label={t('se.map')} minWidth={680}>
    {FENCE.map((f, i) => <polyline key={f.id} points={pts(f.line)} fill="none" stroke={v.fence[i] ? 'var(--crit)' : 'var(--ok)'} strokeWidth={v.fence[i] ? 26 : 13} />)}
    <circle cx="852" cy="-88" r="1300" fill="none" stroke="var(--accent)" strokeWidth="5" strokeDasharray="10 26" opacity=".6"><title>{t('se.radar')}</title></circle>
    {CAMS.map((c, i) => { const a = (Math.atan2(c.look[0] - c.at[0], c.look[1] - c.at[1]) * 180) / Math.PI; return <g key={c.id} transform={`translate(${c.at[0]} ${-c.at[1]})`}><path transform={`rotate(${a})`} d="M0 0L-75 -230H75Z" fill={v.cams[i] ? 'var(--accent)' : 'var(--crit)'} opacity=".24" /><rect x="-20" y="-20" width="40" height="40" rx="8" fill={v.cams[i] ? 'var(--accent)' : 'var(--crit)'} stroke="var(--panel)" strokeWidth="6" /><title>{assetName(c.id)}</title></g>; })}
    {DOORS.map((d, i) => <g key={d.id} transform={`translate(${d.at[0]} ${-d.at[1]})`}><circle r="19" fill={v.doors[i] === 'forced' ? 'var(--crit)' : 'var(--ok)'} stroke="var(--panel)" strokeWidth="6" /><title>{assetName(d.zone)}</title></g>)}
    {v.craft.map((c) => <g key={c.id} transform={`translate(${c.x} ${-c.y})`}><path transform={`rotate(${(c.h * 180) / Math.PI})`} d="M0 -42L22 30H-22Z" fill={c.known ? 'var(--mute)' : 'var(--crit)'} stroke="var(--panel)" strokeWidth="6" /><text y="-62" textAnchor="middle" fontSize="72" fill="var(--ink)" stroke="var(--panel)" strokeWidth="16" paintOrder="stroke">{t(c.known ? 'se.known' : 'se.unknown')}</text></g>)}
    {v.teams.map((g) => <g key={g.id} transform={`translate(${g.x} ${-g.y})`}><circle r={g.state === 'home' ? 20 : 30} fill="var(--c7)" stroke="var(--panel)" strokeWidth="8" /><text y="-42" textAnchor="middle" fontSize="72" fill="var(--ink)" stroke="var(--panel)" strokeWidth="16" paintOrder="stroke">{assetName(g.id)}</text></g>)}
    {open.map((e) => <circle key={e.id} cx={e.x} cy={-e.y} r="80" fill="none" stroke="var(--crit)" strokeWidth="14" />)}
  </PortMap>;
}
const VIEWS = ['M0 62H160M20 62L70 30H90L140 62', 'M0 60H160M30 60V20H36V60M80 60V14H86V60M36 24H80', 'M0 52H160M20 52L34 66H120L136 52M60 52V34H86V52', 'M0 64H160M20 64V26H140V64M34 64V40H60V64M100 64V40H126V64', 'M0 54H160M36 54L44 66H92L100 54M120 54L126 62H148L152 54', 'M0 66H160M0 66V30M20 66V30M40 66V30M60 66V30M80 66V30M100 66V30M120 66V30M140 66V30M0 36H160M0 48H160', 'M0 64H160M10 64V46H50V64M54 64V46H94V64M98 64V46H138V64', 'M0 66H160M20 66V30M60 66V30M100 66V30M140 66V30M0 40H160'];
const Cam = ({ n, ok }: { n: number; ok: boolean }) => <figure className="min-w-0"><svg viewBox="0 0 160 84" className={`w-full rounded ${ok ? 'bg-sunk' : 'bg-crit-soft'}`} aria-hidden="true">{ok ? <path d={VIEWS[n - 1]} fill="none" stroke="var(--mute)" strokeWidth="2.5" /> : <path d="M60 28L100 58M100 28L60 58" stroke="var(--crit)" strokeWidth="5" />}</svg><figcaption className="flex justify-between text-sm"><span>{t('se.cam', { n })}</span><span className={ok ? 'text-ok' : 'text-crit'}>{t(ok ? 'se.up' : 'se.down')}</span></figcaption></figure>;
