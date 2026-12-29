import { useEffect, useState } from 'react';
import { assetName, t } from '@/i18n';
import { CYBER, CYBER_TIME, HOPS, IT, SWITCHES_IT, SYSTEMS, type CyberStep, type SysId } from '@/seed/control';
import { command, useNum, useTwin, useView } from '@/store/twin';
import { AlarmList } from '../components/Alarms';
import { Bar, Grid, Page, Section } from '../components/basic';
import { Diagram, Flow } from '../components/Diagram';
import { FaultPanel, PointTable, Reading } from '../components/Points';
import { Tabs, useTab } from '../components/PortMap';
import { Facts } from '../components/Ships';
import { See, Tile } from '../components/Terminal';
import { TrendChart } from '../components/TrendChart';
import { fmt, hhmm, span } from '../format';
import { AutoMode } from './FirePage';

type State = 'up' | 'switch' | 'boot' | 'down' | 'locked';
interface V { sys: Record<SysId, { up: boolean; state: State; copy: 1 | 2; at: number }>; net: Record<string, boolean>; hot: boolean; clock: number; gps: number; queue: number; records: number; fixed: number; helping: number; backup: number; since: number; auto: boolean; msg: number; cyber: { id: string; at: number; steps: { id: CyberStep; at: number }[]; hit: SysId[]; next: CyberStep | null } | null; past: { at: number; end: number; steps: unknown[] }[]; down: Record<string, number> }
const TABS = ['map', 'move', 'cyber'] as const, TONE: Record<State, string> = { up: 'var(--ok)', switch: 'var(--warn)', boot: 'var(--warn)', down: 'var(--crit)', locked: 'var(--crit)' };
const DEF = new Map(SYSTEMS.map((s) => [s.id as string, s]));
export default function ItPage() {
  const [tab, set] = useTab(TABS), v = useView<V>('it')!;
  return <Page id="it" title={t('page.it')}><Tabs list={TABS} prefix="it.tab" value={tab} onChange={set} /><Grid>
    {tab === 'map' ? <Systems v={v} /> : tab === 'move' ? <Move v={v} /> : <Cyber v={v} />}
    <Section id="alarms" title={t('it.alarms')} span={6}><AlarmList system="it" /></Section><Section id="faults" title={t('it.faults')} span={6}><FaultPanel system="it" only={tab === 'cyber' ? (f) => f === 'malware' : undefined} /></Section>
    {tab === 'map' && <><Section id="trend" title={t('it.trend')} span={12}><TrendChart ids={['IT.QUEUE', 'IT.RECORDS', 'IT.SRV']} hours={6} height={110} /></Section><Section id="points" title={t('it.points')} span={12}><PointTable ids={[...SYSTEMS.map((q) => `IT.${q.id}`), ...SWITCHES_IT.map((q) => `IT.${q}`), 'IT.DOWN', 'IT.QUEUE', 'IT.RECORDS', 'IT.CLOCK', 'IT.GPS', 'IT.SRV', 'IT.HOT', 'IT.CYBER']} /></Section></>}
  </Grid></Page>;
}
function effects(v: V): string[] { const l: string[] = [], s = v.sys; if (!s.TOS.up || !s['5G'].up) l.push(t('it.paper', { n: IT.paper })); if (!s.GATEIT.up) l.push(t('it.gate')); if (!s.VTSS.up) l.push(t('it.vts')); if (!s.PCS.up) l.push(t('it.pcs')); if (v.hot) l.push(t('it.heat')); if (SYSTEMS.some((q) => !s[q.id].up)) l.push(t('it.stale')); return l; }
/** Places in the drawing: column by layer, office, control and radio one below the other. */
const AT: Record<string, [number, number]> = { TOS: [390, 54], PCS: [390, 122], MSW: [640, 122], GATEIT: [640, 54], NTP: [390, 246], VTSS: [640, 246], SCADA: [640, 314], CNVPLC: [860, 246], CRNPLC: [860, 314], POS: [860, 382], RFM: [860, 450], '5G': [390, 548], WIFI: [390, 616], VHF: [640, 616], BKP: [860, 616] };
const ZONES = [['office', 295, 16, 445, 156], ['control', 295, 208, 665, 290], ['radio', 295, 510, 445, 156], ['backup', 765, 578, 190, 88]] as const;
function Systems({ v }: { v: V }) {
  const [pick, setPick] = useState<SysId>('TOS'), d = DEF.get(pick)!, s = v.sys[pick], fx = effects(v), room = useNum('IT.SRV', 23), net = SWITCHES_IT.some((n) => v.net[n]);
  const line = (a: [number, number], b: [number, number]) => (b[0] - a[0] > 150 ? `M${a[0] + 85} ${a[1]}H${b[0] - a[0] > 400 ? 750 : (a[0] + b[0]) / 2}V${b[1]}H${b[0] - 85}` : `M${a[0] - 40} ${a[1] + (b[1] > a[1] ? 24 : -24)}V${b[1] + (b[1] > a[1] ? -24 : 24)}`);
  return <>
    <Section id="net" title={t('it.title')} span={8} hint={t('it.hint')}><Diagram w={980} h={680} label={t('it.title')} minWidth={760}>
      {ZONES.map(([z, x, y, w, h]) => <g key={z}><rect x={x} y={y} width={w} height={h} rx="8" fill="var(--sunk)" stroke="var(--line)" strokeDasharray="6 5" /><text x={x + 10} y={y + h - 7} fontSize="13" fill="var(--mute)">{t('it.zone.' + z)}</text></g>)}
      {SWITCHES_IT.map((n, i) => <g key={n}>{SYSTEMS.filter((q) => (q.needs as readonly string[]).includes('NET') && AT[q.id]![0] === 390).map((q) => <Flow key={q.id} d={`M230 ${300 + i * 90}H${262 + i * 14}V${AT[q.id]![1] - 6 + i * 12}H305`} on={v.net[n]!} rate={v.sys[q.id].up ? 0.8 : 0.2} width={3} />)}<rect x="60" y={276 + i * 90} width="170" height="48" rx="6" fill="var(--panel)" stroke={v.net[n] ? 'var(--ok)' : 'var(--crit)'} strokeWidth="3" /><text x="145" y={305 + i * 90} textAnchor="middle" fontSize="14" fill="var(--ink)">{v.net[n] ? '' : '✕ '}{assetName(n)}</text></g>)}
      {SYSTEMS.flatMap((q) => (q.needs as readonly string[]).filter((k) => k !== 'NET' && k !== 'NTP').map((k) => <Flow key={q.id + k} d={line(AT[k]!, AT[q.id]!)} on={v.sys[k as SysId].up} rate={0.7} width={3} />))}{(['VTSS', 'SCADA'] as const).map((k) => <Flow key={k} d={`M475 ${AT.NTP![1]}H515V${AT[k]![1]}H555`} on={v.sys.NTP.up && net} rate={0.7} width={3} />)}
      {SYSTEMS.map((q) => { const [x, y] = AT[q.id]!, o = v.sys[q.id], on = q.id === pick; return <g key={q.id} role="button" tabIndex={0} aria-pressed={on} aria-label={`${assetName(q.id)}: ${t('it.state.' + o.state)}`} style={{ cursor: 'pointer' }} onClick={() => setPick(q.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPick(q.id); } }}><rect x={x - 85} y={y - 24} width="170" height="48" rx="6" fill={on ? 'var(--accent-soft)' : 'var(--panel)'} stroke={TONE[o.state]} strokeWidth={on ? 4 : 2.5} /><text x={x} y={y - 2} textAnchor="middle" fontSize={assetName(q.id).length > 24 ? 11.5 : 13.5} fontWeight="600" fill="var(--ink)">{short(q.id)}</text><text x={x} y={y + 16} textAnchor="middle" fontSize="12.5" fill={o.up ? 'var(--mute)' : TONE[o.state]}>{o.up ? '' : '▲ '}{t('it.state.' + o.state)}{q.room ? `, ${o.copy}` : ''}</text></g>; })}
      <text x="145" y="260" textAnchor="middle" fontSize="13" fill="var(--mute)">{t('it.net')}</text>{[1, 2].map((n) => { const hot = n === 1 && v.hot, T = n === 1 ? room : 22.4, y = n === 1 ? 60 : 480; return <g key={n}><rect x="60" y={y} width="170" height="92" rx="6" fill={hot ? 'var(--crit)' : 'var(--panel)'} fillOpacity={hot ? 0.25 : 1} stroke={T > IT.warm ? 'var(--crit)' : 'var(--ink)'} strokeWidth="2" /><text x="76" y={y + 24} fontSize="14" fill="var(--ink)">{t('it.room' + n)}</text>{[0, 1, 2, 3].map((k) => <g key={k}><rect x={76 + k * 22} y={y + 34} width="18" height="46" fill="var(--ink)" opacity=".75" /><rect x={79 + k * 22} y={y + 39 + (k % 3) * 8} width="12" height="3" fill={hot ? 'var(--dead)' : 'var(--ok)'} /></g>)}{n === 1 && <text x="218" y={y + 64} textAnchor="end" fontSize="15" fontWeight="600" className="num" fill="var(--ink)">{fmt(T, 1)} °C</text>}</g>; })}
    </Diagram></Section>
    <Section id="one" title={assetName(pick)} span={4}><p className="mb-2">{t('it.about.' + pick)}</p><Facts rows={[[t('svc.st'), t('it.state.' + s.state), s.up ? 'text-ok' : 'text-crit'], [t('clim.room'), d.room ? t('it.copy', { n: s.copy }) : t('it.field')], [t('it.needs'), (d.needs as readonly string[]).map((k) => (k === 'NET' ? t('it.net') : short(k))).join(', ') || t('it.nothing')], [t('it.used'), SYSTEMS.filter((q) => (q.needs as readonly string[]).includes(pick)).map((q) => short(q.id)).join(', ')], [t('it.since'), v.down[pick] ? span(v.down[pick]!) : null]]} /><div className="mt-3 flex flex-wrap gap-2"><button className="btn" disabled={!d.spare} onClick={() => void command(pick, 'it.copy')}>{t(d.spare ? 'it.change' : 'it.one')}</button><See id="SRV-1" /></div></Section>
    <Section id="effects" title={t('it.effects')} span={6}>{fx.length ? <ul className="list-disc space-y-1 pl-5">{fx.map((x) => <li key={x}>{x}</li>)}</ul> : <p>{t('it.fine')}</p>}</Section>
    <Section id="work" title={t('it.records')} span={6}><Records v={v} /></Section>
  </>;
}
const short = (id: string) => ({ TOS: 'Terminal system', PCS: 'Community system', MSW: 'Single window', VTSS: 'Vessel traffic', SCADA: 'SCADA', 'CNVPLC': 'Conveyor PLC', CRNPLC: 'Crane PLCs', '5G': 'Mobile network' } as Record<string, string>)[id] ?? assetName(id);
function Records({ v }: { v: V }) {
  const now = useTwin((s) => s.snap!.time); return <><div className="grid grid-cols-2 gap-2 sm:grid-cols-4"><Tile k={t('it.queue')} v={fmt(v.queue)} /><Tile k={t('it.records')} v={fmt(v.records)} tone={v.records > 100 ? 'text-warn' : ''} /><div className="rounded-md bg-sunk px-3 py-2"><p className="text-sm text-mute">{t('it.clock')}</p><Reading id="IT.CLOCK" className="text-lg" /></div><div className="rounded-md bg-sunk px-3 py-2"><p className="text-sm text-mute">{t('it.gps')}</p><Reading id="IT.GPS" className="text-lg" /></div></div>
    <div className="mt-3 flex flex-wrap items-center gap-3"><button className="btn" disabled={v.records < 1} onClick={() => void command('TOS', 'it.records')}>{t('it.help')}</button>{v.helping > now && <span className="num text-sm text-mute">{t('it.helping', { time: hhmm(v.helping) })}</span>}<button className="btn" onClick={() => void command('BKP', 'it.backup')}>{t('it.make')}</button><span className="num text-sm text-mute">{t('it.backup')} {hhmm(v.backup)}, {t('it.moves').toLowerCase()}: {fmt(v.since)}</span></div><p className="mt-2 text-sm text-mute">{t('it.backupHint')}</p></>;
}
/** One container move, drawn as a way of messages. A dot follows it and stops where a system is down. */
function Move({ v }: { v: V }) {
  const [at, setAt] = useState(-1), stop = HOPS.findIndex((h) => !v.sys[h.sys].up), ms = (i: number) => (v.sys[HOPS[i]!.sys].up ? HOPS[i]!.ms : (i === 2 ? 240 : IT.paper) * 1000);
  useEffect(() => { if (at < 0 || at >= HOPS.length) return; const h = setTimeout(() => setAt(at + 1), v.sys[HOPS[at]!.sys].up ? 700 : 1800); return () => clearTimeout(h); }, [at, v.sys]);
  const total = HOPS.reduce((a, _, i) => a + ms(i), 0), show = (x: number) => (x < 1000 ? `${x} ms` : x < 60000 ? `${fmt(x / 1000, 1)} s` : `${fmt(x / 60000, 1)} min`);
  return <Section id="move" title={t('it.move')} span={12} hint={t('it.moveHint')} tools={<button className="btn" onClick={() => setAt(0)}>{t('it.play')}</button>}>
    <ol className="grid gap-x-3 gap-y-6 pt-3 sm:grid-cols-2 xl:grid-cols-4">{HOPS.map((h, i) => { const ok = v.sys[h.sys].up, done = at > i, here = at === i; return <li key={h.id} className={`relative rounded-lg border-2 p-3 ${here ? 'border-accent bg-accent-soft' : ok ? 'border-line' : 'border-crit'}`}><span className={`num absolute -top-3.5 left-3 grid size-7 place-items-center rounded-full text-sm font-semibold ${done ? 'bg-ok text-panel' : here ? 'bg-accent text-accent-ink' : 'bg-sunk'}`}>{done ? '✓' : i + 1}</span><p className="mt-1 text-sm text-mute">{assetName(h.sys)}</p><p className="font-medium">{t('it.hop.' + h.id)}</p><p className={`num mt-1 text-sm ${ok ? 'text-ok' : 'text-crit'}`}>{ok ? `● ${t('it.ok')}, ${show(h.ms)}` : `✕ ${t('it.blocked')}, ${t('it.hand')} ${show(ms(i))}`}</p>{!ok && <p className="text-sm">{t('it.handText.' + h.id)}</p>}</li>; })}</ol>
    <p className="num mt-4"><b>{t('it.total')}:</b> {show(total)}{stop >= 0 && <span className="text-crit">, {t('it.blocked')}: {assetName(HOPS[stop]!.sys)}</span>}</p>
  </Section>;
}
function Cyber({ v }: { v: V }) {
  const c = v.cyber, now = useTwin((s) => s.snap!.time), last = v.past.at(-1);
  return <><Section id="cyber" title={t('it.cyber')} span={8} hint={t('it.cyberHint')}><div className="mb-3"><AutoMode on={v.auto} target="OFFICE" action="it.auto" label={t('it.auto')} /></div>{!c && <p className="mb-3">{t('it.none')}{last && <span className="num"> {t('it.last', { min: Math.round((last.end - last.at) / 60), n: last.steps.length })}.</span>}</p>}
    <ol className="space-y-2">{CYBER.map((id, i) => { const s = c?.steps.find((x) => x.id === id), end = s ? s.at + CYBER_TIME[id] : 0, run = !!s && now < end, next = c?.next === id; return <li key={id} className={`flex flex-wrap items-center gap-3 rounded-md border p-3 ${next ? 'border-accent bg-accent-soft' : 'border-line'}`}><span className={`num grid size-7 shrink-0 place-items-center rounded-full text-sm font-semibold ${s && !run ? 'bg-ok text-panel' : 'bg-sunk'}`}>{s && !run ? '✓' : i + 1}</span><div className="min-w-48 flex-1"><b className="font-medium">{t('it.step.' + id)}</b><p className="text-sm text-mute">{t('it.stepWhy.' + id)}</p>{run && <Bar f={(now - s.at) / CYBER_TIME[id]} tone="ok" />}</div>{c && <span className="num text-sm text-mute">{run ? t('it.running', { time: hhmm(end) }) : s ? t('it.ready') : null}</span>}{next && !v.auto && <button className="btn btn-on" onClick={() => void command('OFFICE', 'it.step', id)}>{t('it.do')}</button>}</li>; })}</ol>
    {c && <p className="mt-3 text-crit">{t('it.reached')}: {c.hit.map((h) => assetName(h)).join(', ')}</p>}</Section>
  <Section id="habits" title={t('it.safe')} span={4}><ul className="list-disc space-y-2 pl-5">{['a', 'b', 'c', 'd', 'e', 'f'].map((k) => <li key={k}>{t('it.habits.' + k)}</li>)}</ul></Section>
  <Section id="work" title={t('it.records')} span={12}><Records v={v} /></Section></>;
}
