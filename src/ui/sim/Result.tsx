import { scrolls } from '@/ui/scrolls';
import { useNavigate } from 'react-router';
import type { Answer } from '@/engine/scenario';
import { assetName, has, t } from '@/i18n';
import { FIGURES, scenarioOf } from '@/seed/scenarios';
import { begin, compareWith, goBack, useRun } from '@/store/run';
import { useTwin } from '@/store/twin';
import { Grid, Section } from '../components/basic';
import { download } from '../download';
import { eventText, fmt, hhmm, span, when } from '../format';
import { Icon } from '../icons';
import { CompareChart, Diff, useDebrief, valueAt } from './parts';
import { clock, useStory } from './RunBar';

const TONE: Record<Answer['state'], [string, string]> = { good: ['✓', 'text-ok'], late: ['▲', 'text-warn'], missed: ['✕', 'text-crit'], before: ['◆', 'text-warn'], none: ['–', 'text-mute'] };
/** The debrief: what happened, why, what the student did, how fast, and what would be better. */
export function Result() {
  const v = useStory(), d = useDebrief(), { normal, tries, count, busy, secret } = useRun(), nav = useNavigate(), options = useTwin((s) => s.options), hand = !!options?.scenario?.hand;
  if (!v || !d) return <p className="py-10 text-center text-mute">{t('sim.nothing')}</p>;
  if (secret && !v.over) return <p className="py-10 text-center text-mute">{t('sim.secretWhat')}</p>;
  const need = d.answers.filter((a) => a.state !== 'none'), good = need.filter((a) => a.state === 'good').length, last = v.rows.at(-1) ?? [0], min = v.over ? last[0]! : Math.min(last[0]!, normal?.rows.at(-1)?.[0] ?? 0) || last[0]!, base = FIGURES.map((_, i) => (normal ? valueAt(normal.rows, min, i + 1) : null)), def = scenarioOf(v.id);
  const save = () => download(`meridian-${v.id}-${options?.seed}.json`, JSON.stringify({ format: 'meridian-result', version: 1, simulated: true, scenario: v.id, title: t(`scn.${v.id}.t`), seed: options?.seed, start: v.from, end: v.over || null, stages: v.marks, figures: Object.fromEntries(FIGURES.map((f, i) => [f.id, { run: v.now[f.id], normal: base[i] }])), answers: d.answers, orders: d.orders.map((o) => ({ at: o.at, by: o.by, target: o.target, action: o.action })) }, null, 1), 'application/json');
  const back = (at: number) => void goBack(at, false).then(() => nav('/simulation?tab=run'));
  return <Grid>
    <Section id="sum" title={t(`scn.${v.id}.t`)} span={12}>
      <p>{t(`scn.${v.id}.what`)}</p>{!v.over && <p className="mt-2 font-semibold text-accent">{t('sim.notOver')}</p>}
      {(hand || d.orders.length > 0 || !need.length) && <p className="mt-2 text-lg font-semibold">{need.length ? t('sim.sum.good', { n: good, all: need.length }) : t('sim.sum.none')}</p>}
      {!d.orders.length && need.length > 0 && <p className="mt-1 text-mute">{t(hand ? 'sim.didNone' : 'sim.watched')}</p>}
      <div className="mt-3 flex flex-wrap gap-2"><button className="btn btn-on" disabled={busy} onClick={() => void begin().then(() => nav('/simulation?tab=run'))}><Icon name="reset" size={16} />{t('sim.newTry')}</button><button className="btn" onClick={save}><Icon name="down" size={16} />{t('sim.saveR')}</button></div>
    </Section>
    <Section id="what" title={t('sim.what')} span={6} hint={t('sim.chain')}>{d.chain.length ? <ol className="max-h-[28rem] overflow-y-auto">{d.chain.slice(0, 60).map((e, i) => <li key={e.id} className="relative flex gap-3 pb-3"><span className="num w-11 shrink-0 text-sm text-mute" title={when(e.at)}>{hhmm(e.at)}</span><span className={`relative z-1 mt-1.5 size-3 shrink-0 rounded-full ${i === 0 ? 'bg-accent' : 'border-2 border-accent bg-panel'}`} />{i < Math.min(60, d.chain.length) - 1 && <span className="absolute top-4 bottom-0 left-[3.8rem] w-0.5 bg-line" />}<span className="min-w-0">{eventText(e, false)}</span></li>)}</ol> : <p className="text-mute">{t('sim.chainNone')}</p>}</Section>
    <div className="grid gap-3 lg:col-span-6">
      <Section id="why" title={t('sim.whyT')} span={12}><p>{t(`scn.${v.id}.why`)}</p></Section>
      <Section id="better" title={t('sim.better')} span={12}><p>{t(`scn.${v.id}.best`)}</p><ul className="mt-2 space-y-2">{d.answers.filter((a) => a.state === 'missed' || a.state === 'late' || a.state === 'before').map((a) => <li key={a.k} className="rounded-md bg-sunk px-3 py-2"><b className="font-semibold">{t(`pick.${a.k}.t`)}.</b> {t(`pick.${a.k}.why`)} {t('sim.stateHint.' + a.state)}</li>)}{d.traps.map((a) => <li key={a.k} className="rounded-md bg-warn-soft px-3 py-2">{t('sim.trap', { what: t(`pick.${a.k}.t`) })} {t(`pick.${a.k}.why`)}</li>)}</ul></Section>
    </div>
    {def && def.picks.length > 0 && <Section id="answers" title={t('sim.answers')} span={12}><ul className="num divide-y divide-line">{d.answers.map((a) => { const m = TONE[a.state], you = a.at === null ? '' : a.from !== null && a.at >= a.from ? t('sim.youAfter', { n: span(a.at - a.from) }) : t('sim.youAt', { time: hhmm(a.at) }); return <li key={a.k} className="grid gap-x-4 gap-y-1 py-2 sm:grid-cols-[1fr_9rem_11rem] sm:items-center"><div><b className="font-semibold">{t(`pick.${a.k}.t`)}</b><p className="text-sm text-mute">{a.stage === 'start' ? t('sim.st0') : t(`scn.${v.id}.s.${a.stage}`)}{a.from !== null && `, ${hhmm(a.from)}`}. {t('sim.goodTime', { n: span(a.goal * 60) })} {you}</p></div><span className={`font-semibold ${m[1]}`}><span aria-hidden="true">{m[0]}</span> {t('sim.state.' + a.state)}</span>{a.from !== null && a.state !== 'good' ? <button className="btn justify-self-start sm:justify-self-end" disabled={busy} onClick={() => back(a.from!)}>{t('sim.fromStage')}</button> : <span className="max-sm:hidden" />}</li>; })}</ul></Section>}
    <Section id="did" title={t('sim.did')} span={4}>{d.orders.length ? <>{d.first !== null && <p className="mb-2">{t('sim.first', { n: span(d.first) })}</p>}<ul className="max-h-72 divide-y divide-line overflow-y-auto text-sm">{d.orders.map((o, i) => <li key={i} className="flex gap-3 py-1.5"><span className="num shrink-0 text-mute">{hhmm(o.at)}</span><span>{t('action.' + o.action)}{o.target !== '*' && `: ${assetName(o.target)}`}{typeof o.value === 'string' && has(`action.${o.action}.${o.value}`) ? `, ${t(`action.${o.action}.${o.value}`)}` : ''}</span></li>)}</ul></> : <p className="text-mute">{t('sim.didNone')}</p>}</Section>
    <Section id="compare" title={t('sim.results')} span={8} tools={!normal && options?.scenario && <button className="btn" onClick={() => compareWith(options)}>{t('sim.compare')}</button>}><div className="overflow-x-auto" ref={scrolls}><table className="num w-full text-sm"><thead><tr className="text-mute"><th className="cell pl-0 text-left font-medium">{t('sim.after', { n: clock(min * 60) })}</th><th className="cell text-right font-medium">{t('sim.normal')}</th>{tries.map((q) => <th key={q.n} className="cell text-right font-medium">{t('sim.try', { n: q.n })}</th>)}<th className="cell text-right font-medium">{tries.length ? t('sim.try', { n: count }) : t('sim.now')}</th><th className="cell pr-0 text-right font-medium">{t('sim.diff')}</th></tr></thead><tbody>{FIGURES.map((f, i) => { const b = base[i]!, now = valueAt(v.rows, min, i + 1) ?? v.now[f.id]; return <tr key={f.id} title={t('figHint.' + f.id)}><td className="cell pl-0">{t('fig.' + f.id)}{f.unit && <span className="text-mute">, {f.unit}</span>}</td><td className="cell text-right">{b === null ? '–' : fmt(b, f.digits)}</td>{tries.map((q) => { const x = valueAt(q.rows, min, i + 1); return <td key={q.n} className="cell text-right">{x === null ? '–' : fmt(x, f.digits)}</td>; })}<td className="cell text-right font-semibold">{fmt(now, f.digits)}</td><td className="cell pr-0 text-right">{b === null ? '–' : <Diff f={f} d={now - b} />}</td></tr>; })}</tbody></table></div>{normal && !normal.done && base[0] === null && <p className="num mt-2 text-sm text-mute">{t('sim.calc', { n: clock((normal.rows.at(-1)?.[0] ?? 0) * 60), all: `${(v.until - v.from) / 3600}:00` })}</p>}<div className="mt-4 border-t border-line pt-3"><CompareChart /></div></Section>
    <p className="text-sm text-mute lg:col-span-12">{t('sim.limits')}</p>
  </Grid>;
}
