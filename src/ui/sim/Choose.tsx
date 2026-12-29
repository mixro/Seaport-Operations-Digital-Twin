import { useState } from 'react';
import { useNavigate } from 'react-router';
import { PRESETS } from '@/engine/modules/environment';
import { FREE, setupRun, type RunSetup } from '@/engine/scenario';
import { assetName, has, t } from '@/i18n';
import { CATALOGUE } from '@/seed/catalogue';
import { GROUPS, scenarioOf, SCENARIOS, type GroupId } from '@/seed/scenarios';
import { begin, useRun } from '@/store/run';
import { Grid, Section, Seg } from '../components/basic';
import { dayName } from '../format';
import { Icon } from '../icons';
import { useStory } from './RunBar';

const DAY0 = Date.UTC(2027, 2, 15), iso = (d: number) => new Date(DAY0 + d * 86400000).toISOString().slice(0, 10);
const FAULTS = [...CATALOGUE.faults].map((f) => ({ ...f, name: `${t('fault.' + f.type)}: ${assetName(f.target)}` })).sort((a, b) => a.name.localeCompare(b.name));
/** Keeps the seed and the wishes, and takes everything else from the new scenario. */
const fresh = (s: RunSetup, id: string): RunSetup => ({ id, seed: s.seed, ...(s.hand ? { hand: true } : {}), ...(s.hidden ? { hidden: true } : {}) });

export function Choose() {
  const { setup, secret, busy, set } = useRun(), [group, setGroup] = useState<GroupId | 'all'>('all'), v = useStory(), nav = useNavigate(), list = SCENARIOS.filter((s) => group === 'all' || s.group === group), d = scenarioOf(setup.id);
  const take = (id: string, hide = false) => set({ setup: { ...fresh(setup, id), ...(hide ? { hidden: true, hand: setup.hand } : {}) }, secret: hide }), go = () => void begin().then(() => nav('/simulation?tab=run'));
  return <Grid>
    <Section id="pick" title={t('sim.pick')} span={5} hint={t('sim.count', { n: SCENARIOS.length })}>
      <Seg<GroupId | 'all'> label={t('sim.pick')} value={group} onChange={setGroup} options={[{ v: 'all', text: t('sim.all') }, ...GROUPS.map((g) => ({ v: g, text: t('sgroup.' + g) }))]} />
      <div className="my-2 flex flex-wrap gap-1.5"><button className={`btn ${setup.id === FREE ? 'btn-on' : ''}`} onClick={() => take(FREE)}>{t('scn.free.t')}</button><button className={`btn ${secret ? 'btn-on' : ''}`} title={t('sim.surpriseHint')} onClick={() => { const l = SCENARIOS.filter((s) => s.id !== 'normal' && s.id !== setup.id); take(l[Math.floor(Math.random() * l.length)]!.id, true); }}>{t('sim.surprise')}</button></div>
      <ul className="max-h-[26rem] overflow-y-auto rounded-md border border-line lg:max-h-[40rem]">{list.map((s) => { const on = !secret && s.id === setup.id; return <li key={s.id} className="border-b border-line last:border-0"><button aria-pressed={on} className={`flex min-h-11 w-full cursor-pointer items-center gap-2 px-3 py-1.5 text-left ${on ? 'bg-accent-soft font-semibold' : 'hover:bg-sunk'}`} onClick={() => take(s.id)}><span className="min-w-0 flex-1">{t(`scn.${s.id}.t`)}</span><span className="num shrink-0 text-sm font-normal text-mute">{s.hours} h</span><Level n={s.level} /></button></li>; })}</ul>
    </Section>
    <Section id="set" title={secret ? t('sim.secret') : t(`scn.${setup.id}.t`)} span={7} tools={d && !secret && <Level n={d.level} text />}>
      <p>{secret ? t('sim.secretWhat') : t(`scn.${setup.id}.what`)}</p>
      {!secret && <><h3 className="mt-3 font-semibold">{t('sim.whyT')}</h3><p className="text-mute">{t(`scn.${setup.id}.why`)}</p></>}
      <div className="mt-4 flex flex-wrap items-center gap-3"><button className="btn btn-on" disabled={busy} onClick={go}><Icon name="play" size={16} />{t('sim.startThis')}</button>{v && !v.over && <span className="text-sm text-mute">{t('sim.running')}</span>}</div>
      <Wishes /><Settings />
    </Section>
  </Grid>;
}
const Level = ({ n, text }: { n: number; text?: boolean }) => <span className="shrink-0 text-sm font-normal whitespace-nowrap text-mute" title={t('sim.level.' + n)}><span aria-hidden="true" className="tracking-tighter">{'●'.repeat(n)}{'○'.repeat(3 - n)}</span>{text ? ` ${t('sim.level.' + n)}` : <span className="sr-only">{t('sim.level.' + n)}</span>}</span>;
function Wishes() {
  const { setup, compare, set, change } = useRun(), box = (on: boolean, name: string, f: (v: boolean) => void) => <label className="flex min-h-11 items-start gap-2.5 py-1.5"><input type="checkbox" className="mt-1 size-4 shrink-0 accent-(--accent)" checked={on} onChange={(e) => f(e.target.checked)} /><span>{t('sim.' + name)}<span className="block text-sm text-mute">{t(`sim.${name}Hint`)}</span></span></label>;
  return <div className="mt-4 grid gap-x-6 border-t border-line pt-2 sm:grid-cols-2">{box(!!setup.hand, 'hand', (v) => change({ hand: v }))}{box(!!setup.hidden, 'hidden', (v) => change({ hidden: v }))}{box(compare, 'compare', (v) => set({ compare: v }))}</div>;
}
function Settings() {
  const { setup: s, change } = useRun(), d = scenarioOf(s.id), day = s.day ?? d?.day ?? 0, o = setupRun(s).scenario!, extra = s.extra ?? [], at = (i: number, p: Partial<(typeof extra)[number]>) => change({ extra: extra.map((q, k) => (k === i ? { ...q, ...p } : q)) }), num = (v: string, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(Number(v) || lo)));
  const field = (name: string, el: React.ReactNode) => <label className="block text-sm text-mute">{t('sim.' + name)}{el}</label>, pick = <K extends string>(name: string, value: string, keys: K[], text: string, f: (v: K) => void) => field(name, <select className="field mt-0.5 block w-full" value={value} onChange={(e) => f(e.target.value as K)}>{keys.map((k) => <option key={k} value={k}>{t(`sim.${text}.${k}`)}</option>)}</select>), traffic = String(s.traffic ?? d?.traffic ?? 1), dens = String(s.dens ?? d?.dens ?? 0), own = (text: string, k: string, keys: string[]) => (keys.includes(k) || !has(`sim.${text}.${k}`) ? keys : [...keys, k]);
  return <div className="mt-2 border-t border-line pt-3"><h3 className="mb-2 font-semibold">{t('sim.set')}</h3>
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
      {field('date', <input type="date" className="field num mt-0.5 block w-full" min={iso(0)} max={iso(150)} value={iso(day)} onChange={(e) => { const n = Math.round((Date.parse(e.target.value) - DAY0) / 86400000); if (n >= 0 && n <= 150) change({ day: n }); }} />)}
      {field('hour', <select className="field num mt-0.5 block w-full" value={s.hour ?? d?.hour ?? 6} onChange={(e) => change({ hour: Number(e.target.value) })}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}</select>)}
      {field('hours', <input type="number" className="field num mt-0.5 block w-full" min={1} max={168} value={s.hours ?? d?.hours ?? 12} onChange={(e) => change({ hours: num(e.target.value, 1, 168) })} />)}
      {pick('tide', s.tide ?? 'date', ['date', 'spring', 'neap'], 'tides', (tide) => change({ tide }))}
      {pick('traffic', traffic, own('trafficN', traffic, ['0.6', '1', '1.4', '1.8']), 'trafficN', (x) => change({ traffic: Number(x) }))}
      {field('dens', <select className="field mt-0.5 block w-full" value={dens} onChange={(e) => change({ dens: Number(e.target.value) })}>{[...new Set(['0', '60', '72', '85', dens])].sort((a, b) => +a - +b).map((k) => <option key={k} value={k}>{has('sim.densN.' + k) ? t('sim.densN.' + k) : ''}{k !== '0' ? `${has('sim.densN.' + k) ? ', ' : ''}${k}%` : ''}</option>)}</select>)}
      {pick('weather', s.weather ?? 'auto', [...PRESETS], 'weathers', (weather) => change({ weather }))}
      {field('seed', <input type="number" className="field num mt-0.5 block w-full" title={t('sim.seedHint')} min={1} max={999999} value={s.seed} onChange={(e) => change({ seed: num(e.target.value, 1, 999999) })} />)}
    </div>
    {s.tide && s.tide !== 'date' && <p className="mt-2 text-sm text-mute">{t('sim.moved', { date: dayName(o.from) })}</p>}{(o.hours > 36) && <p className="mt-2 text-sm text-mute">{t('sim.slow', { n: o.hours })}</p>}
    <h3 className="mt-4 mb-1 font-semibold">{t('sim.extra')}</h3>
    <ul className="space-y-2">{extra.map((x, i) => { const f = FAULTS.find((q) => q.type === x.type && q.target === x.target); return <li key={i} className="flex flex-wrap items-end gap-2 border-b border-line pb-2"><label className="min-w-0 flex-1 basis-60 text-sm text-mute">{t('sim.faults')}<select className="field mt-0.5 block w-full" value={`${x.type}|${x.target}`} onChange={(e) => { const [type, target] = e.target.value.split('|'); at(i, { type: type!, target: target! }); }}>{FAULTS.map((q) => <option key={q.type + q.target} value={`${q.type}|${q.target}`}>{q.name}</option>)}</select></label><label className="text-sm text-mute">{t('sim.extraAt')}<input type="number" className="field num mt-0.5 block w-24" min={0} max={9000} value={x.at} onChange={(e) => at(i, { at: num(e.target.value, 0, 9000) })} /></label><label className="text-sm text-mute">{t('sim.extraSev')}<input type="number" className="field num mt-0.5 block w-20" disabled={!f?.severity} min={10} max={100} step={10} value={Math.round(x.severity * 100)} onChange={(e) => at(i, { severity: num(e.target.value, 10, 100) / 100 })} /></label><button className="btn" aria-label={`${t('sim.remove')}: ${f?.name ?? ''}`} onClick={() => change({ extra: extra.filter((_, k) => k !== i) })}><Icon name="close" size={16} /></button></li>; })}</ul>
    <button className="btn mt-2" disabled={extra.length >= 8} onClick={() => change({ extra: [...extra, { type: FAULTS[0]!.type, target: FAULTS[0]!.target, at: 60, severity: 1 }] })}><Icon name="plus" size={16} />{t('sim.extraAdd')}</button>
  </div>;
}
