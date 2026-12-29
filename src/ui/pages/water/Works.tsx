import { scrolls } from '@/ui/scrolls';
import { useState } from 'react';
import type { dredge } from '@/engine/modules/dredge';
import type { CallsView } from '@/engine/modules/calls';
import { assetName, t } from '@/i18n';
import { DREDGE, WORKS } from '@/seed/safety';
import { command, useTwin, useView } from '@/store/twin';
import { Bar, Section, Seg } from '../../components/basic';
import { Facts } from '../../components/Ships';
import { Dial, See, Tile } from '../../components/Terminal';
import { TrendChart } from '../../components/TrendChart';
import { fmt, span } from '../../format';

type V = ReturnType<NonNullable<typeof dredge.view>> & { ship: { state: string; load: number }; quay: Record<string, { scour: number; cp: number; settle: number; rail: number; fender: number; repair: number; what: string }>; wall: Record<'BW-W' | 'BW-E', { cond: number; over: number }>; jobs: { from: number; to: number; deep: number; done: boolean }[]; sum: { m3: number; loads: number; cost: number }; turbid: number; held: boolean; overflow: boolean; at: number };
/** Sections of the channel page: the dredger, and the condition of quays and breakwaters. */
export function Works({ calls }: { calls: CallsView }) {
  const v = useView<V>('dredge')!, now = useTwin((s) => s.snap!.time), worst = calls.surveyed.indexOf(Math.max(...calls.surveyed)), [a, setA] = useState(Math.max(0, worst - 1)), [b, setB] = useState(Math.min(23, worst + 1)), [deep, setDeep] = useState(0.2), jobs = v.jobs.filter((j) => !j.done);
  return <><Section id="dredge" title={t('chd.dredge')} span={7} hint={t('chd.dredgeHint')}><div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4"><Tile k={t('chd.state')} v={t('drg.' + (v.held ? 'held' : v.ship.state))} sub={v.at >= 0 ? t('chd.sec', { n: v.at + 1 }) : ''} /><Tile k={t('chd.turb')} v={`${fmt(v.turbid)} NTU`} sub={`${t('fr.limit')} ${DREDGE.turbid.limit}`} tone={v.turbid > DREDGE.turbid.limit ? 'text-crit' : ''} /><Tile k={t('chd.m3')} v={`${fmt(v.sum.m3)} m³`} sub={`${t('chd.loads')}: ${v.sum.loads}`} /><Tile k={t('chd.cost')} v={fmt(v.sum.cost)} /></div>
      <div><div className="num flex justify-between text-sm"><span>{t('chd.load')}</span><b>{fmt(v.ship.load)} / {fmt(DREDGE.hopper)} m³</b></div><Bar f={v.ship.load / DREDGE.hopper} tone="ok" /></div>
      <div className="grid gap-x-4 sm:grid-cols-3"><Dial label={t('chd.from')} value={a + 1} min={1} max={24} send={(n) => { setA(n - 1); setB(Math.max(b, n - 1)); }} /><Dial label={t('chd.to')} value={b + 1} min={1} max={24} send={(n) => { setB(n - 1); setA(Math.min(a, n - 1)); }} /><Dial label={t('chd.deep')} value={Math.round(deep * 100)} min={0} max={50} step={5} unit=" cm" send={(n) => setDeep(n / 100)} /></div>
      <div className="flex flex-wrap gap-2"><button className="btn btn-on" onClick={() => void command('DRG-1', 'dredge.plan', { from: a, to: b, deep })}>{t('chd.plan')}</button><button className="btn" disabled={!jobs.length} onClick={() => void command('DRG-1', 'dredge.cancel')}>{t('chd.cancel')}</button><See id="DRG-1" /></div>
      <p className="num text-sm">{t('chd.jobs')}: {jobs.length ? jobs.map((j) => t('chd.job', { a: j.from + 1, b: j.to + 1 })).join(', ') : t('chd.none')}</p>
      <div className="flex flex-wrap items-center gap-2"><span className="mr-auto">{t('chd.over')}</span><Seg label={t('chd.over')} value={v.overflow ? 'y' : 'n'} options={[{ v: 'y', text: t('chd.overOn') }, { v: 'n', text: t('chd.overOff') }]} onChange={(x) => void command('DRG-1', 'dredge.overflow', x === 'y')} /></div><p className="text-sm text-mute">{t('chd.overHint')}</p><TrendChart ids={['DRG.LOAD', 'DRG.TURB', 'CHN.SILT']} hours={12} height={90} /></div></Section>
    <Section id="works" title={t('chd.works')} span={5} hint={t('chd.worksHint')}><div className="overflow-x-auto" ref={scrolls}><table className="num w-full border-collapse text-sm"><thead><tr>{['quay', 'scour', 'cp', 'settle', 'rail', 'fender', 'repair'].map((k) => <th key={k} className="cell px-1">{t('chd.' + k)}</th>)}</tr></thead><tbody>{Object.entries(v.quay).map(([id, q]) => <tr key={id}><th scope="row" className="cell px-1 font-medium">{assetName(id)}</th><td className={`cell px-1 ${q.scour > WORKS.scour.warn ? 'text-crit' : ''}`}>{fmt(q.scour, 2)} m</td><td className={`cell px-1 ${q.cp > -0.8 ? 'text-crit' : ''}`}>{fmt(q.cp * 1000)} mV</td><td className="cell px-1">{fmt(q.settle, 1)} mm</td><td className={`cell px-1 ${id === 'CT' && q.rail > WORKS.rail.warn ? 'text-crit' : ''}`}>{id === 'CT' ? `${fmt(q.rail, 1)} mm` : '–'}</td><td className="cell px-1">{fmt(q.fender)} %</td>
      <td className="cell px-1">{q.repair ? `${t('chd.busy')}, ${span(q.repair - now)}` : (['scour', ...(id === 'CT' ? ['rail'] : [])] as const).filter((w) => (w === 'scour' ? q.scour > 0.4 : q.rail > 4)).map((w) => <button key={w} className="btn mb-1 min-h-8 px-2" onClick={() => void command(id, 'dredge.repair', w)}>{t('chd.part.' + w)}</button>)}</td></tr>)}</tbody></table></div>
      <div className="mt-3"><Facts rows={(['BW-W', 'BW-E'] as const).flatMap((k) => [[t(k === 'BW-W' ? 'chd.west' : 'chd.east'), `${t('chd.cond')} ${fmt(v.wall[k].cond)} %`], [t('chd.run'), `${fmt(v.wall[k].over, 1)} l/s·m`]] as [string, string][])} /></div></Section></>;
}
