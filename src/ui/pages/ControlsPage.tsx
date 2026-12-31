import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { DriveView } from '@/engine/modules/drive';
import { assetName, t } from '@/i18n';
import { STATIONS, TASK, type Station } from '@/seed/drive';
import { hold, input } from '@/store/hand';
import { useResults } from '@/store/results';
import { command, control, useTwin, useView } from '@/store/twin';
import { Grid, Page, Section, Seg } from '../components/basic';
import { CraneStation } from '../drive/CraneStation';
import { ResultCard, ResultTable, useSmall } from '../drive/parts';
import { ShipStation } from '../drive/ShipStation';
import { VtsStation } from '../drive/VtsStation';
import { Icon } from '../icons';

type Mode = 'practice' | 'test';
const ICON: Record<Station, string> = { sts: 'cranes', ship: 'calls', rtg: 'yard', vts: 'vts' }, TWIN: Record<Station, string> = { sts: '/cranes', ship: '/calls', rtg: '/yard', vts: '/vts' };
export default function ControlsPage() {
  const v = useView<DriveView>('drive')!, [params] = useSearchParams(), view = params.get('view') ?? '', seeking = useTwin((s) => s.snap!.seeking !== null), running = useTwin((s) => s.snap!.running); useEffect(hold, []);
  // Time runs fast until there is something to do. A pause by the student stays a pause.
  const idle = v.phase === 'wait' || (v.phase === 'live' && (v.station === 'vts' ? !v.asks.some((a) => !a.done) : v.station !== 'ship' && !v.active)); const [busy, setBusy] = useState(false);
  useEffect(() => { if (!idle || seeking || !running) return; const h = setTimeout(() => { setBusy(true); void control({ seek: 'drive' }).finally(() => setBusy(false)); }, v.phase === 'wait' ? 0 : 1200); return () => clearTimeout(h); }, [idle, seeking, running, v.phase]);
  const small = useSmall(), stop = <button className="btn shrink-0" onClick={() => void command(v.station.toUpperCase(), 'drive.end')} aria-label={t('drv.handBack')}>{t(small ? 'drv.handBackShort' : 'drv.handBack')}</button>;
  if (v.phase === 'live') return <Page id="controls" title={t('page.controls')}>{v.station === 'ship' ? <ShipStation v={v} tools={stop} view={view} /> : v.station === 'vts' ? <VtsStation v={v} tools={stop} /> : <CraneStation key={v.asset} v={v} tools={<>{seeking && <span className="shrink-0 text-sm text-mute" role="status">{t('drv.seeking')}</span>}<span className="num shrink-0 px-2 text-sm">{t('drv.done_', { n: v.did, all: v.goal })}</span>{stop}</>} view={view} />}<Keys st={v.station} /></Page>;
  return <Page id="controls" title={t('page.controls')}><Grid>
    {v.phase === 'wait' && <Section id="wait" title={t('drv.waitTitle')} span={12}><div className="flex flex-wrap items-center gap-3" role="status"><Icon name="reset" className={busy || seeking ? 'spin' : ''} /><p className="flex-1">{t('drv.waitFor.' + v.station)}</p><button className="btn" onClick={() => { void command(v.station.toUpperCase(), 'drive.end'); void control({ running: true }); }}>{t('common.cancel')}</button></div></Section>}
    {v.phase === 'done' && v.results.length > 0 && <Section id="result" title={`${t('drv.result')}: ${t('drv.name.' + v.results.at(-1)!.station)}${v.results.at(-1)!.asset ? ', ' + assetName(v.results.at(-1)!.asset) : ''}`} span={12}><ResultCard r={v.results.at(-1)!} /><Link className="btn mt-3" to={TWIN[v.results.at(-1)!.station]}>{t('drv.see')}</Link></Section>}
    <Stations v={v} /><Section id="keys" title={t('drv.keys')} span={7}><Keys all /></Section><Section id="score" title={t('drv.scoring')} span={5}><ul className="list-disc space-y-1.5 pl-5 text-sm">{[1, 2, 3, 4].map((n) => <li key={n}>{t('drv.rule' + n)}</li>)}</ul></Section><Kept /></Grid></Page>;
}
function Stations({ v }: { v: DriveView }) {
  const [mode, setMode] = useState<Mode>('practice'), [help, setHelp] = useState(2), [from, setFrom] = useState('lane'), h = mode === 'test' ? Math.min(1, help) : help, wait = v.phase === 'wait';
  return <Section id="stations" title={t('drv.choose')} span={12} hint={t('drv.chooseHint')}>
    <div className="mb-3 flex flex-wrap items-end gap-x-5 gap-y-3"><div><p className="mb-1 text-sm text-mute">{t('drv.mode')}</p><Seg<Mode> label={t('drv.mode')} value={mode} onChange={setMode} options={[{ v: 'practice', text: t('drv.practice') }, { v: 'test', text: t('drv.test') }]} /></div><div><p className="mb-1 text-sm text-mute">{t('drv.help_')}</p><Seg label={t('drv.help_')} value={String(h)} onChange={(x) => setHelp(Number(x))} options={(mode === 'test' ? [1, 0] : [2, 1, 0]).map((n) => ({ v: String(n), text: t('drv.help.' + n) }))} /></div><p className="max-w-md text-sm text-mute">{t('drv.helpHint.' + h)}</p></div>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{STATIONS.map((st) => <article key={st} className="flex flex-col rounded-lg border border-line p-3"><div className="flex items-center gap-2"><Icon name={ICON[st]} size={26} className="text-accent" /><h3 className="text-lg font-semibold">{t('drv.name.' + st)}</h3></div><p className="mt-1.5 flex-1 text-sm">{t('drv.about.' + st)}</p><p className="mt-2 text-sm text-mute">{t(`drv.task.${st}`, { n: TASK[st][mode] })}</p>{st === 'ship' && <div className="mt-2"><Seg label={t('drv.from')} value={from} onChange={setFrom} options={[{ v: 'lane', text: t('drv.fromLane') }, { v: 'basin', text: t('drv.fromBasin') }]} /></div>}<button className="btn btn-on mt-3" disabled={wait} aria-label={`${t('drv.start')}: ${t('drv.name.' + st)}`} onClick={() => void command(st.toUpperCase(), 'drive.start', { mode, help: h, from }).then((r) => { if (r.ok) void control({ seek: 'drive' }); })}>{t('drv.start')}</button></article>)}</div></Section>;
}
function Kept() { const l = useResults((s) => s.list); return l.length ? <Section id="kept" title={t('drv.yours')} span={12} hint={t('drv.kept')}><ResultTable list={l.slice(-10)} /></Section> : null; }
const KEYS: Record<'crane' | 'ship', [string, string][]> = { crane: [['W S', 'trolley'], ['A D', 'gantry'], ['↑ ↓', 'hoist'], ['Space', 'twist'], ['T', 'size'], ['Shift', 'fine']], ship: [['W S', 'engine'], ['A D', 'rudder'], ['Q E', 'bow'], ['↑ ↓', 'tugs'], ['Space', 'stop']] };
function Keys({ st, all }: { st?: Station; all?: boolean }) {
  const [pad, setPad] = useState(''); useEffect(() => { const h = setInterval(() => setPad(input.pad), 1000); return () => clearInterval(h); }, []); if (st === 'vts') return null;
  const row = (k: 'crane' | 'ship') => <div key={k}>{all && <p className="mb-1 font-semibold">{t('drv.keysOf.' + k)}</p>}<ul className={all ? 'space-y-1.5' : 'flex flex-wrap gap-x-5 gap-y-1.5'}>{KEYS[k].map(([key, what]) => <li key={what} className="flex items-center gap-2 text-sm"><span className={`flex gap-1 ${all ? 'w-16' : ''}`}>{key.split(' ').map((q) => <kbd key={q} className="rounded border border-line bg-sunk px-1.5 font-mono text-xs leading-5">{q}</kbd>)}</span>{t('drv.key.' + what)}</li>)}</ul></div>;
  return <div className={all ? '' : 'mt-3 max-sm:hidden'}><div className={all ? 'grid gap-4 sm:grid-cols-2' : ''}>{all ? (['crane', 'ship'] as const).map(row) : row(st === 'ship' ? 'ship' : 'crane')}</div><p className="mt-3 text-sm text-mute">{pad ? t('drv.pad') : t('drv.noPad')}{all && ' ' + t('drv.touch')}</p></div>;
}
