import { useState, type ReactNode } from 'react';
import type { Ask, DriveView } from '@/engine/modules/drive';
import { assetName, t } from '@/i18n';
import { MARKERS, type Marker } from '@/seed/drive';
import { command, useTwin } from '@/store/twin';
import { useCalls } from '../components/Ships';
import { fmt, hhmm } from '../format';
import { Picture } from '../pages/VtsPage';
import { Cockpit } from './parts';

const opt = (a: Ask, o: string) => (a.kind === 'cpa' ? t('drv.cpa', { d: o.replace('-', ' to ').replace('+', ' or more') }) : a.kind === 'info' ? t('drv.windIs', { n: o }) : t(`drv.say.${a.kind}.${o}`));
/** What the ship hears: marker first, then who, then one clear thing. */
const spoken = (a: Ask, pick: string, marker: string) => `${marker ? t('drv.marker.' + marker) + '. ' : ''}${assetName(a.ship)}, ${t('drv.vtsName')}. ${opt(a, pick)}`;
export function VtsStation({ v, tools }: { v: DriveView; tools: ReactNode }) {
  const calls = useCalls(), seeking = useTwin((s) => s.snap!.seeking !== null), open = v.asks.filter((a) => !a.done), done = v.asks.filter((a) => a.done).slice(-4).reverse(), [pick, setPick] = useState<number | null>(null), a = open.find((q) => q.id === pick) ?? open[0], [own, setOwn] = useState<string | null>(null);
  return <Cockpit any name={t('drv.name.vts')} tools={<><span className="num shrink-0 px-2 text-sm">{t('drv.answered', { n: v.handled, all: v.goal })}</span>{tools}</>}>
    <div className="grid min-h-0 flex-1 grid-cols-1 content-start gap-3 overflow-auto p-3 lg:grid-cols-12">
      <div className="min-w-0 lg:col-span-12"><Picture v={calls} show="both" pick={own ?? a?.ship} other={a?.other} onPick={setOwn} /></div>
      <div className="min-w-0 space-y-2 lg:col-span-7">{a ? <Desk key={a.id} a={a} help={v.help} /> : <div className="rounded-md bg-sunk p-4"><p className="font-semibold">{t(seeking ? 'drv.quietFast' : 'drv.quiet')}</p><p className="mt-1 text-sm text-mute">{t('drv.quietHint')}</p></div>}{open.length > 1 && <div className="flex flex-wrap gap-1.5">{open.map((q) => <button key={q.id} className={`btn ${q === a ? 'btn-on' : ''}`} onClick={() => { setPick(q.id); setOwn(null); }}>{assetName(q.ship)}</button>)}</div>}</div>
      <div className="lg:col-span-5"><h3 className="mb-1 font-semibold">{t('drv.log')}</h3>{done.length ? <ul className="space-y-2 text-sm">{done.map((q) => <li key={q.id} className="rounded-md border border-line p-2"><p className="flex gap-2"><span className="num text-mute">{hhmm(q.done)}</span><b>{assetName(q.ship)}</b><span className={`ml-auto font-medium ${q.good ? 'text-ok' : 'text-crit'}`}>{t(q.good ? 'drv.right' : q.said ? 'drv.wrong' : 'drv.lateA')}</span></p>{q.said && <p className="mt-1">{spoken(q, q.said, q.marker)}</p>}{!q.good && <p className="mt-1 text-mute">{t('drv.better')} {opt(q, q.right)}</p>}{q.good && q.marks.length > 0 && !q.marks.includes(q.marker as Marker) && <p className="mt-1 text-warn">{t('drv.badMarker')}</p>}{(q.kind === 'enter' || q.kind === 'leave') && q.right !== 'clear' && q.right && <p className="mt-1 text-mute">{t('drv.whyNot.' + q.right)}</p>}</li>)}</ul> : <p className="text-sm text-mute">{t('drv.noLog')}</p>}</div>
    </div>
  </Cockpit>;
}
function Desk({ a, help }: { a: Ask; help: number }) {
  const now = useTwin((s) => s.snap!.time), calls = useCalls(), [marker, setMarker] = useState(''), [say, setSay] = useState(''), f = a.facts, all = [...calls.ships, ...calls.boats], pair = [a.ship, a.other].map((id) => all.find((q) => q.id === id)).filter((q) => !!q), sure = say && (a.kind === 'cpa' || marker);
  const facts: [string, string, boolean?][] = a.kind === 'enter' || a.kind === 'leave' ? [...(a.kind === 'enter' ? [[t('drv.f.berth'), t(f.berth ? 'drv.f.free' : 'drv.f.taken'), !f.berth] as [string, string, boolean]] : []), [t('drv.f.moving'), fmt(Number(f.moving)), Number(f.moving) > 0], [t('drv.f.wind'), `${fmt(Number(f.wind), 1)} m/s`], [t('drv.f.vis'), `${fmt(Number(f.vis))} m`], [t('drv.f.wave'), `${fmt(Number(f.wave), 1)} m`], [t('drv.f.tide'), `${fmt(Number(f.tide), 1)} m`], [t('drv.f.draught'), `${fmt(Number(f.draught), 1)} m`]] : a.kind === 'speed' ? [[t('drv.f.speed'), `${fmt(Number(f.speed), 1)} kn`, true], [t('drv.f.limit'), `${fmt(Number(f.limit), 1)} kn`]] : a.kind === 'info' ? [[t('drv.f.wind'), `${fmt(Number(f.wind), 1)} m/s`]] : [];
  return <div className="rounded-lg border-2 border-accent p-3"><p className="flex gap-2 text-sm text-mute"><span className="num">{hhmm(a.at)}</span><span>{t('drv.channel')}</span><span className="num ml-auto">{t('drv.waited', { n: fmt((now - a.at) / 60, 0) })}</span></p>
    <p className="mt-1 text-lg font-semibold">{t('drv.ask.' + a.kind, { ship: assetName(a.ship), other: a.other ? assetName(a.other) : '' })}</p>
    {facts.length > 0 && <dl className="mt-2 flex flex-wrap gap-1.5">{facts.map(([k, x, bad]) => <div key={k} className="rounded bg-sunk px-2 py-1"><dt className="text-xs text-mute">{k}</dt><dd className={`num font-semibold ${bad ? 'text-warn' : ''}`}>{x}</dd></div>)}</dl>}
    {a.kind === 'cpa' && <table className="num mt-2 text-sm"><tbody>{pair.map((q) => <tr key={q.id}><td className="cell font-medium">{assetName(q.id)}</td><td className="cell">{fmt(q.u * 1.944, 1)} kn</td><td className="cell">{t('drv.course', { n: Math.round((q.psi * 180) / Math.PI + 360) % 360 })}</td></tr>)}{pair.length === 2 && <tr><td className="cell">{t('drv.apart')}</td><td className="cell" colSpan={2}>{fmt(Math.hypot(pair[0]!.x - pair[1]!.x, pair[0]!.y - pair[1]!.y))} m</td></tr>}</tbody></table>}
    {help === 2 && a.tip && <p className="mt-2 rounded bg-accent-soft px-2 py-1.5 text-sm">{t('drv.tipIs')} <b>{opt(a, a.tip)}</b></p>}
    <fieldset className="mt-3"><legend className="text-sm text-mute">{t('drv.answerQ')}</legend><div className="mt-1 grid gap-1.5 sm:grid-cols-2">{a.opts.map((o) => <button key={o} className={`btn min-h-11 justify-start text-left ${say === o ? 'btn-on' : ''}`} aria-pressed={say === o} onClick={() => setSay(o)}>{opt(a, o)}</button>)}</div></fieldset>
    {a.kind !== 'cpa' && <fieldset className="mt-3"><legend className="text-sm text-mute">{t('drv.markerQ')}</legend><div className="mt-1 flex flex-wrap gap-1.5">{MARKERS.map((m) => <button key={m} className={`btn ${marker === m ? 'btn-on' : ''}`} aria-pressed={marker === m} title={t('drv.markerHint.' + m)} onClick={() => setMarker(m)}>{t('drv.marker.' + m)}</button>)}</div>{marker && <p className="mt-1 text-sm text-mute">{t('drv.markerHint.' + marker)}</p>}</fieldset>}
    {say && <p className="mt-3 border-l-4 border-accent pl-3 italic">{spoken(a, say, marker)}</p>}
    <button className="btn btn-on mt-3" disabled={!sure} onClick={() => void command('VTS', 'drive.say', { id: a.id, pick: say, marker })}>{t(a.kind === 'cpa' ? 'drv.check' : 'drv.send')}</button>
  </div>;
}
