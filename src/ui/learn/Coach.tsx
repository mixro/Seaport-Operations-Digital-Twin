import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { assetName, t, has } from '@/i18n/learn';
import { HUNTS, JOURNEYS, LESSONS, SHIFTS } from '@/seed/learn';
import { CATALOGUE } from '@/seed/catalogue';
import { met, type Look } from '@/learn/check';
import { follow, mix } from '@/learn/score';
import { endHunt, endLesson, endShift, endTrip, enter, leave, patch, startHunt, startLesson, startShift, useBook, useNow, type HuntNow, type LessonNow, type ShiftNow, type TripNow } from '@/store/learn';
import { useScene } from '@/store/scene';
import { act, control, useTwin } from '@/store/twin';
import { Why } from '../components/Alarms';
import { hhmm, pointDefs, pointName, showValue } from '../format';
import { Icon } from '../icons';
import { show3d } from './go';
import { Live, Note, Options, Para } from './parts';
import { LevelSwitch, useRank } from './Rich';

/** The panel beside every page that leads through a lesson, an exercise, a shift or a journey. */
export default function Coach() {
  const now = useNow((s) => s.now), small = useNow((s) => s.small), box = useRef<HTMLDivElement>(null), key = now ? now.id + ('step' in now ? now.step : '') : '';
  useEffect(() => { box.current?.scrollTo(0, 0); }, [key]);
  if (!now) return null; const name = now.kind === 'lesson' ? t(`lesson.${now.id}.t`) : now.kind === 'hunt' ? (now.secret ? t('learn.secret') : t(`hunt.${now.id}.t`)) : now.kind === 'shift' ? t(`shift.${now.id}.t`) : t(`trip.${now.id}.t`);
  return <aside id="coach" aria-label={t('learn.coach')} className={`flex min-h-0 shrink-0 flex-col border-line bg-panel max-lg:order-last max-lg:border-t-2 max-lg:border-t-accent low:w-80 low:border-t-0 low:border-l-2 low:border-l-accent lg:w-88 lg:border-l ${small ? 'low:w-56' : ''}`}>
    <div className="flex items-center gap-1.5 border-b border-line py-1.5 pr-1.5 pl-3"><div className="min-w-0 flex-1"><p className="text-xs text-mute">{t('learn.now_.' + now.kind)}</p><h2 className="truncate font-semibold">{name}</h2></div><button className="btn lg:hidden" aria-expanded={!small} aria-label={t(small ? 'learn.unfold' : 'learn.foldIt')} onClick={() => useNow.setState({ small: !small })}><Icon name="down" size={16} className={small ? 'rotate-180' : ''} /></button><button className="btn" aria-label={t('learn.leave')} title={t('learn.leave')} onClick={leave}><Icon name="close" size={16} /></button></div>
    <div ref={box} className={`min-h-0 overflow-y-auto px-3 pb-4 lg:flex-1 ${small ? 'max-lg:hidden' : 'max-lg:max-h-[44dvh] low:max-h-none low:flex-1'}`}>{now.busy ? <p className="py-6 text-center text-mute" role="status">{t('learn.preparing')}</p> : now.kind === 'lesson' ? <Lesson now={now} /> : now.kind === 'hunt' ? <Hunt now={now} /> : now.kind === 'shift' ? <Shift now={now} /> : <Trip now={now} />}</div>
  </aside>;
}
const Row = ({ children }: { children: ReactNode }) => <div className="mt-3 flex flex-wrap gap-1.5">{children}</div>;
const path = (p: string) => p.split('?')[0]!;

function Lesson({ now }: { now: LessonNow }) {
  const d = LESSONS.find((l) => l.id === now.id)!, s = d.steps[now.step]!, base = `lesson.${d.id}.steps.${now.step}`, rank = useRank(), nav = useNavigate(), loc = useLocation(), sel = useScene((q) => q.selected), labs = useBook((b) => b.book.labs), snap = useTwin((q) => q.snap), events = useTwin((q) => q.events), sent = useRef(''), [help, setHelp] = useState(false);
  useEffect(() => { const k = d.id + now.step; if (sent.current === k || now.end) return; sent.current = k; setHelp(false); if (s.view) show3d(nav, s.view); else if (s.page && !(s.on?.some((c) => 'page' in c))) { const [p, q] = s.page.split('?'); if (p !== location.pathname || (q && !location.search.includes(q))) void nav(s.page); } }, [now.step, now.end]); // eslint-disable-line react-hooks/exhaustive-deps
  const look: Look | null = snap && { time: snap.time, points: snap.points, events: events.filter((e) => e.id > now.first), since: now.since, page: loc.pathname, sel, labs };
  const hit = !!look && (s.k === 'do' ? met(s.on, look) : s.k === 'predict' ? now.phase === 'run' && met(s.on, look) : false), late = s.k === 'predict' && now.phase === 'run' && !!look && look.time - now.since > (s.max ?? 3600) * 1.5;
  useEffect(() => { if (s.k === 'predict' && (hit || late)) { patch({ phase: 'done' }); void control({ running: true, speed: 1 }); } else if (s.k === 'do' && hit && now.phase !== 'done') { patch({ phase: 'done' }); if (s.max) void control({ speed: 1 }); } }, [hit, late]); // eslint-disable-line react-hooks/exhaustive-deps
  // hours of waiting pass in jumps of 20 minutes, so that the student waits seconds
  const far = s.k === 'predict' && now.phase === 'run' && (s.max ?? 0) > 7200 && !hit && snap?.seeking === null; useEffect(() => { if (far) void control({ skipTo: { at: useTwin.getState().snap!.time + 1200 } }); }, [far, snap?.time]);
  if (now.end) return <End now={now} />;
  const last = now.step === d.steps.length - 1, next = () => (last ? endLesson({ ...now }) : enter(now.step + 1)), done = s.k === 'read' || (s.k === 'ask' ? now.pick !== null : now.phase === 'done');
  const answer = (i: number) => { if (s.k === 'ask') patch({ pick: i, right: now.right + (i === 0 ? 1 : 0), asked: now.asked + 1 }); else patch({ pick: i }); };
  const go = async () => { const pts = useTwin.getState().snap!.points; patch({ phase: 'run', before: Object.fromEntries((s.see ?? []).map((p) => [p, showValue(p, pts[p]?.v)])), right: now.right + (now.pick === 0 ? 1 : 0), asked: now.asked + 1, since: useTwin.getState().snap!.time, first: useTwin.getState().events.at(-1)?.id ?? 0 }); if (s.run?.length) await act([...s.run]); await control({ running: true, speed: (s.max ?? 0) > 2400 ? 300 : (s.max ?? 0) > 1200 ? 100 : (s.max ?? 0) > 300 ? 50 : 20 }); };
  const show = async () => { patch({ helped: now.helped + 1 }); const c = s.on?.find((q) => 'page' in q || 'sel' in q || 'lab' in q); if (c && 'page' in c) void nav(c.page); else if (c && 'sel' in c) useScene.getState().set({ selected: c.sel + '-3' }); else if (c && 'lab' in c) { setHelp(true); void nav(`/learning?tab=labs&lab=${c.lab}&show=1`); } else for (const q of s.by ?? []) await act([q]); };
  const away = s.page && path(s.page) !== loc.pathname && !s.on?.some((c) => 'page' in c);
  return <>
    <ol className="mt-3 flex gap-1" aria-label={t('learn.stepN', { n: now.step + 1, all: d.steps.length })}>{d.steps.map((_, i) => <li key={i} className={`h-1.5 flex-1 rounded-full ${i < now.step ? 'bg-ok' : i === now.step ? 'bg-accent' : 'bg-line'}`} />)}</ol>
    <p className="num mt-2 text-sm text-mute">{t('learn.stepN', { n: now.step + 1, all: d.steps.length })} · {t('learn.step.' + s.k)}</p><h3 className="text-lg font-semibold text-balance">{t(base + '.h')}</h3>
    <Para>{t(base + '.p')}</Para>{rank > 0 && has(base + '.t') && <Para tone="border-l-2 border-line pl-2">{t(base + '.t')}</Para>}{rank > 1 && has(base + '.e') && <Para tone="border-l-2 border-accent pl-2">{t(base + '.e')}</Para>}
    {(s.k === 'ask' || s.k === 'predict') && <Options base={base + '.a'} pick={now.pick} onPick={answer} shown={s.k === 'ask' ? now.pick !== null : now.phase === 'done'} />}
    {s.k === 'predict' && now.phase === 'open' && <Row><button className="btn btn-on" disabled={now.pick === null} onClick={() => void go()}><Icon name="play" size={16} />{t('learn.runIt')}</button></Row>}
    {s.k === 'predict' && now.phase === 'run' && <p className="mt-3 text-mute" role="status">{t('learn.running')}</p>}
    {s.k === 'do' && (now.phase === 'done' ? <Note good>{t(s.on?.some((c) => 'lab' in c) ? 'learn.labDone' : 'learn.done')}</Note> : <Note>{t(help ? 'learn.labHelp' : s.on?.some((c) => 'lab' in c) ? 'learn.labDo' : 'learn.todo')}</Note>)}
    {!!s.see?.length && <Live ids={s.see} before={now.before} />}
    {(s.k === 'ask' ? now.pick !== null : s.k === 'predict' && now.phase === 'done') && <Note good={now.pick === 0}><b>{t(now.pick === 0 ? (s.k === 'ask' ? 'learn.right' : 'learn.guessed') : s.k === 'ask' ? 'learn.wrong' : 'learn.surprise')}.</b> {late ? t('learn.tooLong') + ' ' : ''}{t(base + '.r')}</Note>}
    <Row>{done && <button className="btn btn-on" onClick={next}>{t(last ? 'learn.finish' : 'common.next')}<Icon name="right" size={16} /></button>}{away && <button className="btn" onClick={() => void nav(s.page!)}>{t('learn.toPage')}</button>}{s.view && <button className="btn" onClick={() => show3d(nav, s.view!)}>{t('learn.see3d')}</button>}{s.k === 'do' && now.phase !== 'done' && <button className="btn" onClick={() => void show()}>{t('learn.showMe')}</button>}{now.step > 0 && <button className="btn" onClick={() => enter(now.step - 1)}><Icon name="left" size={16} />{t('common.back')}</button>}</Row>
    <div className="mt-4 border-t border-line pt-3"><LevelSwitch /></div>
  </>;
}
function End({ now }: { now: LessonNow }) {
  const nav = useNavigate(), d = LESSONS.find((l) => l.id === now.id)!; return <><h3 className="mt-4 text-lg font-semibold">{t('learn.ended')}</h3><Para>{t(`lesson.${d.id}.s`)}</Para>
    <dl className="num mt-3 grid grid-cols-[1fr_auto] gap-y-1"><dt className="text-mute">{t('learn.rightOf')}</dt><dd className="font-semibold">{now.right} / {now.asked}</dd><dt className="text-mute">{t('learn.helped')}</dt><dd className="font-semibold">{now.helped}</dd></dl>
    <Row>{d.system !== 'port' && <button className="btn btn-on" onClick={() => { leave(); void nav(`/learning?tab=quiz&of=${d.system}`); }}>{t('learn.toQuiz')}</button>}<button className={`btn ${d.system === 'port' ? 'btn-on' : ''}`} onClick={() => { leave(); void nav('/learning'); }}>{t('learn.toStart')}</button><button className="btn" onClick={() => void startLesson(d)}>{t('learn.again')}</button></Row></>;
}

const COST = { hint: 10, wrong: 15 };
/** For a fault that a teacher chose, the other answers come from the list of all faults, always the same for one exercise. */
function choices(now: HuntNow): { where: string[]; what: string[]; f: readonly [string, string] } {
  const d = HUNTS.find((h) => h.id === now.id); if (d && !now.secret) return { where: [d.f[1], ...d.where], what: [d.f[0], ...d.what], f: d.f }; const s = now.secret!, k = CATALOGUE.faults, o = mix(k.length, s.type + s.target + s.seed).map((i) => k[i]!); const sys = k.find((q) => q.type === s.type && q.target === s.target)?.system, near = [...o.filter((q) => q.system === sys), ...o], pick = (f: (q: (typeof k)[number]) => string, mine: string) => [mine, ...[...new Set(near.map(f))].filter((v) => v !== mine).slice(0, 3)]; return { where: pick((q) => q.target, s.target), what: pick((q) => q.type, s.type), f: [s.type, s.target] };
}
const place = (id: string) => (pointDefs.has(id) ? pointName(id, true) : assetName(id));
function Hunt({ now }: { now: HuntNow }) {
  const nav = useNavigate(), time = useTwin((s) => s.snap?.time ?? 0), faults = useTwin((s) => s.snap?.faults), c = useMemo(() => choices(now), [now.id, now.seed, now.secret]), d = now.secret ? undefined : HUNTS.find((h) => h.id === now.id), base = `hunt.${now.id}`; // eslint-disable-line react-hooks/exhaustive-deps
  const [a, setA] = useState<{ where?: string; what?: string; first?: string }>({}), [why, setWhy] = useState<number | null>(null), called = time >= now.call; const mine = faults?.find((f) => f.type === c.f[0] && f.target === c.f[1]), event = useRef(0); if (mine) event.current = mine.event;
  if (!called) return <p className="py-6 text-center text-mute" role="status">{t('learn.waitCall')}</p>;
  const order = (n: number, k: string) => mix(n, now.id + now.seed + k), ask = (k: 'where' | 'what' | 'first', list: [string, string][]) => <fieldset className="mt-3"><legend className="font-semibold">{t('learn.ask.' + k)}</legend><select aria-label={t('learn.ask.' + k)} className={`field mt-1 w-full ${now.wrong.includes(k) ? 'border-crit' : ''}`} value={a[k] ?? ''} disabled={now.score !== null} onChange={(e) => { setA({ ...a, [k]: e.target.value }); patch({ wrong: now.wrong.filter((w) => w !== k) }); }}><option value="">{t('learn.choose')}</option>{order(list.length, k).map((i) => <option key={list[i]![0]} value={list[i]![0]}>{list[i]![1]}</option>)}</select>{now.wrong.includes(k) && <p className="mt-1 text-sm text-crit">{t('learn.notRight')}</p>}</fieldset>;
  const full = a.where && a.what && (a.first || !d), check = () => { const wrong = [a.where !== c.f[1] && 'where', a.what !== c.f[0] && 'what', d && a.first !== '0' && 'first'].filter(Boolean) as string[], tries = now.tries + (wrong.length ? 1 : 0); patch({ wrong, tries }); if (!wrong.length || tries >= 3) endHunt({ ...now, tries }, wrong.length ? 0 : Math.max(10, 100 - now.hints * COST.hint - tries * COST.wrong)); };
  return <>
    <blockquote className="mt-3 rounded-lg rounded-bl-none bg-accent-soft px-3 py-2"><Para>{now.secret ? t('learn.secretCall') : t(base + '.call')}</Para></blockquote>{now.score === null && <p className="mt-2 text-sm text-mute">{t('learn.huntHow')}</p>}
    {ask('where', c.where.map((w) => [w, place(w)]))}{ask('what', c.what.map((w) => [w, t('fault.' + w)]))}{d && ask('first', [0, 1, 2, 3].map((i) => [String(i), t(`${base}.first.${i}`)]))}
    {now.score === null ? <><Row><button className="btn btn-on" disabled={!full} onClick={check}>{t('learn.check')}</button>{d && now.hints < 3 && <button className="btn" onClick={() => patch({ hints: now.hints + 1 })}>{t('learn.hint', { n: COST.hint })}</button>}</Row>{d && now.hints > 0 && <ol className="mt-3 list-decimal space-y-1 pl-5">{Array.from({ length: now.hints }, (_, i) => <li key={i}>{t(`${base}.h.${i}`)}</li>)}</ol>}<div className="mt-4 border-t border-line pt-3"><p className="text-sm text-mute">{t('learn.places')}</p><Row>{(d?.pages ?? ['/alarms', '/trends', '/']).map((p) => <button key={p} className="btn" onClick={() => void nav(p)}>{t('page.' + (path(p).slice(1) || 'overview'))}</button>)}</Row></div></>
      : <><Note good={now.score > 0}><b className="num">{now.score > 0 ? t('learn.found', { n: now.score }) : t('learn.notFound')}</b><p className="mt-1">{t('learn.itWas', { what: t('fault.' + c.f[0]).toLowerCase(), where: place(c.f[1]) })}</p>{d && <Para>{t(base + '.why')}</Para>}</Note><Row><button className="btn" onClick={() => setWhy(event.current)}>{t('common.why')}</button><button className="btn" onClick={() => show3d(nav, c.f[1])}>{t('learn.see3d')}</button>{mine && <button className="btn" onClick={() => void act([[`${c.f[0]}|${c.f[1]}`, 'fault.clear']])}>{t('learn.repair')}</button>}<button className="btn btn-on" onClick={() => { leave(); void nav('/learning?tab=faults'); }}>{t('learn.more')}</button><button className="btn" onClick={() => void startHunt(now.id, now.seed, now.secret)}>{t('learn.again')}</button></Row></>}
    {why !== null && <Why id={why} onClose={() => setWhy(null)} />}
  </>;
}

function Shift({ now }: { now: ShiftNow }) {
  const d = SHIFTS.find((s) => s.id === now.id)!, nav = useNavigate(), snap = useTwin((s) => s.snap), events = useTwin((s) => s.events), seen = useRef(0), end = now.from + d.hours * 3600, time = snap?.time ?? now.from, come = d.tasks.filter((q) => time >= now.from + q.at * 60), [open, setOpen] = useState('');
  useEffect(() => { if (!snap || now.score) return; const m = follow(d, now.marks, { time: snap.time, points: snap.points, events: events.filter((e) => e.at >= now.from), since: now.from }, now.from); if (m !== now.marks) patch({ marks: m }); }, [snap, events]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (come.length > seen.current) { seen.current = come.length; if (!now.score) { setOpen(come.at(-1)!.k); useNow.setState({ small: false }); } } }, [come.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!now.score && time >= end) endShift(useNow.getState().now as ShiftNow); }, [time >= end]); // eslint-disable-line react-hooks/exhaustive-deps
  const mark = (k: string, p: object) => patch({ marks: { ...now.marks, [k]: { ...now.marks[k], ...p } } }), base = `shift.${d.id}`;
  return <>
    <Para>{t(base + '.p')}</Para><p className="num mt-2 text-sm text-mute">{now.score ? '' : t('learn.shiftLeft', { from: hhmm(time), to: hhmm(end) })}</p>
    {now.score && <Note good={now.score.total >= 60}><b className="num text-lg">{t('learn.points', { n: now.score.total })}</b><dl className="num mt-1 grid grid-cols-[1fr_auto] gap-y-0.5">{Object.entries(now.score.parts).map(([k, v]) => <div key={k} className="contents"><dt>{t('learn.score.' + k)}</dt><dd className="font-semibold">{v}</dd></div>)}</dl></Note>}
    {!come.length && <p className="mt-3 text-mute" role="status">{t('learn.quiet')}</p>}
    <ul className="mt-3 space-y-2">{[...come].reverse().map((q) => { const m = now.marks[q.k] ?? {}, k = `${base}.k.${q.k}`, on = open === q.k, done = m.done !== undefined, all = done && m.reply !== undefined && m.prio !== undefined, mins = Math.floor(((m.done ?? time) - now.from) / 60 - q.at); return <li key={q.k} className={`rounded-lg border ${all || now.score ? 'border-line' : 'border-warn'}`}>
      <button className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left" aria-expanded={on} onClick={() => setOpen(on ? '' : q.k)}><Icon name={all ? 'check' : 'alarms'} size={18} className={all ? 'text-ok' : 'text-warn'} /><span className="min-w-0 flex-1"><b>{t(k + '.t')}</b><span className="num block text-sm text-mute">{hhmm(now.from + q.at * 60)}, {t(k + '.from')}{!now.score && !done ? `, ${t('learn.open', { n: mins })}` : ''}</span></span></button>
      {on && <div className="border-t border-line px-3 pb-3"><Para>{t(k + '.m')}</Para>
        <p className="mt-3 text-sm font-semibold">1. {t('learn.urgent')}</p><div role="group" aria-label={t('learn.urgent')} className="mt-1 flex gap-1.5">{[1, 2, 3].map((v) => <button key={v} disabled={m.prio !== undefined} aria-pressed={m.prio === v} className={`btn flex-1 ${m.prio === v ? 'btn-on !opacity-100' : ''}`} onClick={() => mark(q.k, { prio: v })}>{t('learn.prio.' + v)}</button>)}</div>
        <p className="mt-3 text-sm font-semibold">2. {t('learn.reply')}</p><Options base={k + '.a'} n={3} pick={m.reply ?? null} onPick={(i) => mark(q.k, { reply: i })} shown={m.reply !== undefined} />
        <p className="mt-3 text-sm font-semibold">3. {t('learn.actNow')}</p>{done ? <Note good={mins <= q.in}>{t(mins <= q.in ? 'learn.inTime' : 'learn.late', { n: mins, good: q.in })}</Note> : <Row><button className="btn" onClick={() => void nav(q.page)}>{t('learn.goTo', { page: t('page.' + path(q.page).slice(1)) })}</button></Row>}
        {(now.score || (all && m.reply !== undefined)) && <Para tone="text-sm">{t(k + '.w')}</Para>}</div>}</li>; })}</ul>
    <Row>{now.score ? <><button className="btn btn-on" onClick={() => { leave(); void nav('/learning?tab=shifts'); }}>{t('learn.more')}</button><button className="btn" onClick={() => void startShift(now.id, now.seed)}>{t('learn.again')}</button></> : <button className="btn" onClick={() => endShift(now)}>{t('learn.endShift')}</button>}</Row>
  </>;
}
function Trip({ now }: { now: TripNow }) {
  const d = JOURNEYS.find((j) => j.id === now.id)!, s = d.stops[now.step]!, nav = useNavigate(), last = now.step === d.stops.length - 1, base = `trip.${d.id}.s.${now.step}`, sent = useRef(-1);
  useEffect(() => { if (sent.current === now.step) return; sent.current = now.step; show3d(nav, s.view); }, [now.step]); // eslint-disable-line react-hooks/exhaustive-deps
  return <><ol className="mt-3 flex gap-1" aria-label={t('learn.stopN', { n: now.step + 1, all: d.stops.length })}>{d.stops.map((_, i) => <li key={i} className={`h-1.5 flex-1 rounded-full ${i <= now.step ? 'bg-accent' : 'bg-line'}`} />)}</ol><p className="num mt-2 text-sm text-mute">{t('learn.stopN', { n: now.step + 1, all: d.stops.length })}</p><h3 className="text-lg font-semibold">{t(base + '.h')}</h3><Para>{t(base + '.p')}</Para><Live ids={s.see} />
    <Row><button className="btn btn-on" onClick={() => { if (last) { endTrip(d.id); void nav('/learning?tab=trips'); } else patch({ step: now.step + 1 }); }}>{t(last ? 'learn.finish' : 'learn.nextStop')}<Icon name="right" size={16} /></button>{now.step > 0 && <button className="btn" onClick={() => patch({ step: now.step - 1 })}><Icon name="left" size={16} />{t('common.back')}</button>}<button className="btn" onClick={() => show3d(nav, s.view)}>{t('learn.see3d')}</button></Row></>;
}
