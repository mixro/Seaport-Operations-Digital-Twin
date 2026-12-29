import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { stagesOf } from '@/engine/modules/story';
import type { Debrief } from '@/engine/scenario';
import { assetName, t } from '@/i18n';
import { PAGE_OF, scenarioOf, VIEW_OF } from '@/seed/scenarios';
import { VIEWPOINTS } from '@/seed/site';
import { goBack, useRun } from '@/store/run';
import { useScene } from '@/store/scene';
import { order, useTwin } from '@/store/twin';
import { Grid, Section } from '../components/basic';
import { TrendChart } from '../components/TrendChart';
import { eventText, hhmm } from '../format';
import { Icon } from '../icons';
import { camOf, hasGl } from './gl';
import { CompareChart, Figures, useDebrief } from './parts';
import { clock, useName, useStory } from './RunBar';

const Scene = lazy(() => import('../port3d/Scene')), Labels = lazy(() => import('../port3d/Labels').then((m) => ({ default: m.Labels })));
export function Live() {
  const v = useStory(), d = useDebrief(), name = useName(), secret = useRun((s) => s.secret), hidden = useRun((s) => !!s.setup.hidden); if (!v) return <p className="py-10 text-center text-mute">{t('sim.nothing')}</p>;
  const def = scenarioOf(v.id), blind = (secret || hidden) && !v.over, hours = Math.min(24, Math.max(2, Math.ceil((v.until - v.from) / 3600)));
  return <Grid>
    {v.over > 0 && <div className="flex flex-wrap items-center gap-3 rounded-lg border border-accent bg-accent-soft p-3 lg:col-span-12" role="status"><b>{t('sim.over')}</b><span className="mr-auto">{t('sim.overHint')}</span><Link className="btn btn-on" to="/simulation?tab=result">{t('sim.toResult')}</Link></div>}
    <Section id="stages" title={t('sim.stages')} span={3}><Stages blind={blind} /></Section>
    <Section id="view" title={t('sim.view')} span={5}><View3D start={def?.view ?? (def ? VIEW_OF[def.group] : 'port')} /></Section>
    <Section id="figures" title={t('sim.figures')} span={4}><Figures /></Section>
    <Section id="orders" title={t('sim.orders')} span={4} hint={def?.picks.length ? t('sim.ordersHint') : undefined}><Orders d={d} /></Section>
    <Section id="line" title={t('sim.line')} span={8} hint={t('sim.lineHint')}><Line d={d} blind={blind} /></Section>
    <Section id="systems" title={t('sim.systems')} span={4}><Systems d={d} blind={blind} /></Section>
    <Section id="results" title={t('sim.results')} span={8}><CompareChart /></Section>
    <Section id="events" title={t('sim.events')} span={5}><Events d={d} blind={blind} /></Section>
    {def && !blind && <Section id="watch" title={t('sim.watch')} span={7}><TrendChart ids={def.watch} hours={hours} height={110} /></Section>}
    <p className="text-sm text-mute lg:col-span-12">{name && t('sim.limits')}</p>
  </Grid>;
}
function Stages({ blind }: { blind: boolean }) {
  const v = useStory()!, list = stagesOf(v.id), last = v.marks.at(-1)?.k;
  return <ol className="relative">{list.map((s, i) => { const m = v.marks.find((q) => q.k === s.k), name = s.k === 'start' ? t('sim.st0') : m || !blind ? t(`scn.${v.id}.s.${s.k}`) : t('sim.unknown'); return <li key={s.k} aria-current={s.k === last && !v.over ? 'step' : undefined} className="relative flex gap-3 pb-3 last:pb-0">{i < list.length - 1 && <span className={`absolute top-6 bottom-0 left-[0.68rem] w-0.5 ${m ? 'bg-accent' : 'bg-line'}`} />}<span className={`z-1 mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold ${m ? 'bg-accent text-accent-ink' : 'border-2 border-line bg-panel text-mute'}`}>{m ? '✓' : i}</span><span className={`min-w-0 ${s.k === last && !v.over ? 'font-semibold' : m ? '' : 'text-mute'}`}>{name}<span className="num block text-sm font-normal text-mute">{m ? `${hhmm(m.at)}, ${t('sim.after', { n: clock(m.at - v.marks[0]!.at) })}` : t('sim.waiting')}</span></span></li>; })}</ol>;
}
function View3D({ start }: { start: string }) {
  const ready = useScene((s) => s.ready), set = useScene((s) => s.set), fly = useScene((s) => s.fly), [ok] = useState(hasGl), small = innerWidth < 1024, [view, setView] = useState(start), cam = useMemo(() => camOf(start), [start]);
  useEffect(() => { set({ mode: 'orbit', goto: null, selected: null, place: '', auto: small ? 'low' : 'medium' }); return () => set({ goto: null, mode: 'orbit' }); }, [set, small]);
  return <><div className="relative h-64 overflow-hidden rounded-md bg-sunk lg:h-[22rem]" role="group" aria-label={t('sim.view')}>{ok ? <Suspense fallback={null}><Scene quality={small ? 'low' : 'medium'} dpr={small ? 1 : Math.min(devicePixelRatio, 1.5)} start={cam} /><Labels /></Suspense> : <p className="grid h-full place-items-center p-6 text-center">{t('scene.noGl')}</p>}{ok && !ready && <span className="absolute bottom-2 left-2 rounded bg-panel/90 px-2 py-1 text-sm" role="status">{t('scene.loading')}</span>}</div>
    <div className="mt-2 flex flex-wrap gap-1.5"><select className="field" aria-label={t('scene.goView')} value={view} onChange={(e) => { setView(e.target.value); fly({ cam: camOf(e.target.value) }); }}>{VIEWPOINTS.map((p) => <option key={p.id} value={p.id}>{t('scene.view.' + p.id)}</option>)}</select><Link className="btn" to={`/port3d?view=${view}`}><Icon name="full" size={16} />{t('page.port3d')}</Link></div></>;
}
function Orders({ d }: { d: Debrief | null }) {
  const v = useStory()!, def = scenarioOf(v.id), hand = useTwin((s) => !!s.options?.scenario?.hand), keys = [...new Set([...(def?.picks.map((p) => p[0]) ?? []), ...(def?.traps ?? [])])].sort((a, b) => t(`pick.${a}.t`).localeCompare(t(`pick.${b}.t`)));
  if (!keys.length) return <p className="text-mute">{t('sim.ordersFree')}</p>; const at = (k: string) => { const a = d?.answers.find((q) => q.k === k)?.at ?? d?.traps.find((q) => q.k === k)?.at; return a ? t('sim.given', { n: clock(a - (v.marks[0]?.at ?? v.from)) }) : null; };
  return <><ul className="space-y-1.5">{keys.map((k) => { const g = at(k); return <li key={k}><button className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-md border border-line px-3 py-1.5 text-left hover:bg-sunk disabled:cursor-default disabled:opacity-60" disabled={!!v.over} onClick={() => void order(k)}><span className="min-w-0 flex-1 font-medium">{t(`pick.${k}.t`)}</span>{g && <span className="num shrink-0 text-sm text-ok">✓ {g}</span>}</button></li>; })}</ul><p className="mt-2 text-sm text-mute">{t(hand ? 'sim.handHint' : 'sim.ordersAuto')}</p></>;
}
function Systems({ d, blind }: { d: Debrief | null; blind: boolean }) {
  if (!d?.systems.length || blind) return <p className="text-mute">{t(blind ? 'sim.hiddenHint' : 'sim.systemsNone')}</p>; const v = useTwin.getState().snap!.views.story as { from: number };
  return <ul className="divide-y divide-line">{d.systems.map((s) => <li key={s.id}><Link to={'/' + PAGE_OF[s.id]} className="flex min-h-11 items-center gap-2 py-1.5 hover:underline"><Icon name={PAGE_OF[s.id]!} size={18} className="shrink-0 text-accent" /><span className="min-w-0 flex-1">{t('system.' + s.id)}</span><span className="num shrink-0 text-sm text-mute">{t('sim.after', { n: clock(s.at - v.from) })} · {t(s.n === 1 ? 'sim.effect' : 'sim.effects', { n: s.n })}</span></Link></li>)}</ul>;
}
/** Stages, effects and orders along the time of the run. The handle chooses a moment to go back to. */
function Line({ d, blind }: { d: Debrief | null; blind: boolean }) {
  const v = useStory()!, time = useTwin((s) => s.snap!.time), first = useTwin((s) => s.snap!.history.from), busy = useRun((s) => s.busy), [pick, setPick] = useState<number | null>(null), from = v.marks[0]?.at ?? v.from, now = Math.max(from, time), lo = Math.max(first, v.from), at = Math.min(now, Math.max(lo, pick ?? now)), end = Math.max(v.until, now), X = (q: number) => ((q - from) / (end - from)) * 1000;
  const stage = [...v.marks].reverse().find((m) => m.at <= at);
  return <div>
    <div className="relative h-24" aria-hidden="true"><svg viewBox="0 0 1000 96" preserveAspectRatio="none" className="absolute inset-0 h-full w-full"><path d="M0 34H1000" stroke="var(--line)" strokeWidth="6" vectorEffect="non-scaling-stroke" /><path d={`M0 34H${X(now)}`} stroke="var(--accent)" strokeWidth="6" vectorEffect="non-scaling-stroke" />{!blind && d?.chain.map((e) => <path key={e.id} d={`M${X(e.at)} 56v12`} stroke="var(--warn)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />)}{d?.orders.map((c, i) => <path key={i} d={`M${X(c.at)} 76v12`} stroke="var(--ok)" strokeWidth="3" vectorEffect="non-scaling-stroke" />)}<path d={`M${X(at)} 4V92`} stroke="var(--ink)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" /></svg>
      {v.marks.slice(1).map((m) => <span key={m.k} className="num absolute top-[1.35rem] -ml-2.5 grid size-5 place-items-center rounded-full bg-accent text-xs font-semibold text-accent-ink ring-2 ring-panel" style={{ left: `${X(m.at) / 10}%` }}>{stagesOf(v.id).findIndex((s) => s.k === m.k)}</span>)}</div>
    <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-mute"><li><span className="mr-1.5 inline-block size-3 rounded-full bg-accent align-[-1px]" />{t('sim.stages')}</li>{!blind && <li><span className="mr-1.5 inline-block h-3 w-1 bg-warn align-[-1px]" />{t('sim.legendEffect')}</li>}<li><span className="mr-1.5 inline-block h-3 w-1 bg-ok align-[-1px]" />{t('sim.legendOrder')}</li></ul>
    <label className="mt-2 block text-sm text-mute">{t('sim.moment')}: <b className="num text-ink">{hhmm(at)}</b>, {t('sim.after', { n: clock(at - from) })}{stage && stage.k !== 'start' && `, ${t(`scn.${v.id}.s.${stage.k}`).toLowerCase()}`}<input type="range" className="block h-8 w-full accent-(--accent)" min={lo} max={now} step={60} value={at} disabled={busy} onChange={(e) => setPick(Number(e.target.value))} /></label>
    <div className="flex flex-wrap items-center gap-2"><button className="btn" disabled={busy || at > now - 30} onClick={() => void goBack(at, true).then(() => setPick(null))}><Icon name="play" size={16} />{t('sim.again')}</button><button className="btn" disabled={busy || at > now - 30} onClick={() => void goBack(at, false).then(() => setPick(null))}><Icon name="reset" size={16} />{t('sim.differ')}</button><span className="text-sm text-mute" role="status">{busy ? t('sim.going') : ''}</span></div>
    <p className="mt-1.5 text-sm text-mute">{t('sim.again')}: {t('sim.againHint')} {t('sim.differ')}: {t('sim.differHint')}</p></div>;
}
const SKIP = /^(alarm\.off|box\.|tide\.|drive\.)/;
function Events({ d, blind }: { d: Debrief | null; blind: boolean }) {
  const v = useStory()!, events = useTwin((s) => s.events), [only, setOnly] = useState(false), list = (only && d ? d.chain : events.filter((e) => e.at >= v.from && !SKIP.test(e.type) && !(e.type === 'command' && (e.data?.by === 'administrator' || e.data?.action === 'alarm.ack') && blind))).slice(-60).reverse();
  return <>{!blind && <label className="flex min-h-9 items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-(--accent)" checked={only} onChange={(e) => setOnly(e.target.checked)} />{t('sim.onlyEffects')}</label>}{list.length ? <ul className="mt-1 max-h-80 divide-y divide-line overflow-y-auto text-sm">{list.map((e) => <li key={e.id} className={`flex gap-3 py-1.5 ${e.type.startsWith('sim.') ? 'font-semibold' : ''}`}><span className="num shrink-0 text-mute">{hhmm(e.at)}</span><span className="min-w-0">{blind && e.type === 'sim.stage' ? t(`scn.${v.id}.s.${e.data?.stage}`) : eventText(e)}{e.type.startsWith('alarm.') && <span className="text-mute"> {assetName(e.asset)}</span>}</span></li>)}</ul> : <p className="mt-2 text-mute">{t('sim.noEvents')}</p>}</>;
}
