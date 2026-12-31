import { NavLink, useNavigate } from 'react-router';
import type { StoryView } from '@/engine/modules/story';
import { t } from '@/i18n';
import { scenarioOf } from '@/seed/scenarios';
import { begin, reset, useRun } from '@/store/run';
import { command, control, useTwin, useView } from '@/store/twin';
import { fmt } from '../format';
import { Contents } from '../components/Contents';
import { Icon } from '../icons';
import { COMPACT, LOW, useMedia, WIDE } from '../media';

/** Lessons, exercises and shifts are not scenarios of the Simulation Center. */
export const useStory = () => { const v = useView<StoryView | null>('story'); return !v || v.id === 'learn' ? null : v; };
/** Name of the scenario, unless the person wants to find it out. */
export const useName = () => { const v = useStory(), secret = useRun((s) => s.secret); return !v ? '' : secret && !v.over ? t('sim.secret') : t(`scn.${v.id}.t`); };
export const clock = (s: number) => { const m = Math.max(0, Math.floor(s / 60)); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
const SPEEDS = [1, 10, 50, 100, 300];

/** The control bar of the Simulation Center. It takes the place of the speed bar and stays on the screen. */
export function RunBar() {
  const v = useStory(), name = useName(), nav = useNavigate(), { guided, busy, set } = useRun(), time = useTwin((s) => s.snap?.time ?? 0), running = useTwin((s) => s.snap?.running ?? false), speed = useTwin((s) => s.snap?.speed ?? 1), staging = useTwin((s) => !!s.snap?.staging), seeking = useTwin((s) => s.snap?.seeking != null), replaying = useTwin((s) => !!s.snap?.replaying);
  const small = useMedia(COMPACT), low = useMedia(LOW), wide = useMedia(WIDE);
  const on = v && !v.over, all = v ? scenarioOf(v.id)?.stages.length ?? 0 : 0, done = v ? v.marks.length - 1 : 0, last = v?.marks.at(-1), stopped = on && !running && !staging && guided && last && last.k !== 'start' && time - last.at < 60, go = running || seeking;
  const main = () => { if (on) return void control({ running: !go }); void begin().then(() => nav('/simulation?tab=run')); };
  const word = (k: string) => <span className="max-md:sr-only low:sr-only">{t(k)}</span>, mode = <select className="field" aria-label={t('sim.mode')} title={t('sim.guidedHint')} value={guided ? 'g' : 'a'} onChange={(e) => { const g = e.target.value === 'g'; set({ guided: g }); void control({ guided: g }); }}><option value="a">{t('sim.auto')}</option><option value="g">{t('sim.guided')}</option></select>;
  return <div className="flex min-w-0 flex-col gap-1.5 border-b border-line bg-panel px-3 py-1.5 low:pr-[max(0.75rem,env(safe-area-inset-right))]">
    <div className="noscroll flex min-w-0 items-center gap-1.5 overflow-x-auto" role="toolbar" aria-label={t('sim.bar')}>
      <button className={`btn shrink-0 ${go && on ? '' : 'btn-on'}`} disabled={busy} onClick={main}><Icon name={on && go ? 'pause' : 'play'} size={16} />{t(!on ? 'sim.start' : go ? 'sim.pause' : time > v.from + 60 ? 'sim.go' : 'sim.start')}</button>
      <button className="btn shrink-0" disabled={!on || busy || staging} onClick={() => void control({ stage: true })}><Icon name="step" size={16} />{word('sim.next')}</button>
      <button className="btn shrink-0" disabled={!on || busy || !v.marks.length} onClick={() => void command('PORT', 'story.end').then((r) => { if (r.ok) { void control({ step: 1 }); nav('/simulation?tab=result'); } })}><Icon name="check" size={16} />{word('sim.end')}</button>
      <button className="btn shrink-0" disabled={!v || busy} onClick={() => void reset().then(() => nav('/simulation?tab=run'))}><Icon name="reset" size={16} />{word('sim.reset')}</button>
      {small && <SpeedPick list={SPEEDS} speed={speed} onPick={(s) => void control({ speed: s })} />}{low && <>{mode}<Contents /></>}
      {!small && <><span className="mx-1 h-6 w-px shrink-0 bg-line" />
      <div role="group" aria-label={t('sim.speed')} className="flex shrink-0 gap-1">{SPEEDS.map((s) => <button key={s} aria-pressed={speed === s} className={`btn num min-w-11 shrink-0 px-2 ${speed === s ? 'btn-on' : ''}`} onClick={() => void control({ speed: s })}>×{s}</button>)}</div>
      <span className="mx-1 h-6 w-px shrink-0 bg-line" />
      <div role="group" aria-label={t('sim.mode')} title={t('sim.guidedHint')} className="flex shrink-0 gap-1">{[false, true].map((g) => <button key={String(g)} aria-pressed={guided === g} className={`btn shrink-0 ${guided === g ? 'btn-on' : ''}`} onClick={() => { set({ guided: g }); void control({ guided: g }); }}>{t(g ? 'sim.guided' : 'sim.auto')}</button>)}</div></>}
      {!small && !wide && <span className="ml-auto"><Contents /></span>}
    </div>
    <div className="num flex min-w-0 items-center gap-3 text-sm low:hidden" role="status">
      <b className="truncate">{v ? name : t('sim.noRun')}</b>
      {v && <><span className="shrink-0 text-mute">{t('sim.of', { a: clock((v.over || time) - v.from), b: clock(v.until - v.from) })}</span>{all > 0 && <span className="shrink-0 text-mute max-sm:hidden">{t('sim.stageOf', { n: done, all })}</span>}
        <span className="truncate text-accent">{v.over ? t('sim.isOver') : staging ? t('sim.toStage') : stopped ? t('sim.stopped', { stage: t(`scn.${v.id}.s.${last.k}`) }) : replaying ? t('sim.replaying') : ''}</span>
        <span className="ml-auto h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-sunk max-sm:hidden" aria-hidden="true"><span className="block h-full bg-accent" style={{ width: `${Math.min(100, (((v.over || time) - v.from) / (v.until - v.from)) * 100)}%` }} /></span></>}
      {small && !low && <span className="ml-auto flex shrink-0 gap-1.5">{mode}<Contents /></span>}
    </div>
  </div>;
}
/** One field in place of the row of speed buttons, for a narrow bar. */
export const SpeedPick = ({ list, speed, onPick }: { list: number[]; speed: number; onPick: (s: number) => void }) => <select className="field num shrink-0 font-semibold" aria-label={t('bar.speed')} value={speed} onChange={(e) => onPick(Number(e.target.value))}>{[...new Set([...list, speed])].sort((a, b) => a - b).map((s) => <option key={s} value={s}>×{s}</option>)}</select>;
/** On the other pages: the way back to the scenario. */
export function RunLink() {
  const v = useStory(), name = useName(), all = v ? scenarioOf(v.id)?.stages.length ?? 0 : 0; if (!v) return null;
  return <NavLink to="/simulation?tab=run" className="btn shrink-0 border-accent" title={t('sim.link', { name })}><Icon name="simulation" size={16} /><span className="max-w-40 truncate max-md:max-w-16">{name}</span>{all > 0 && <span className="num text-mute">{fmt(v.marks.length - 1)}/{all}</span>}</NavLink>;
}
