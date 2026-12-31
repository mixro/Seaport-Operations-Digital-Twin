import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { t } from '@/i18n';
import { usePrefs } from '@/store/prefs';
import { portStatus } from '@/store/status';
import { control, useTwin } from '@/store/twin';
import { dayName, fmt, hhmm, span, utcTime } from './format';
import { Icon } from './icons';
import { RunBar, RunLink, SpeedPick, useStory } from './sim/RunBar';
import { COMPACT, useMedia, WIDE } from './media';
import { NAV, PAGES, pathOf } from './nav';
import { Contents } from './components/Contents';
import { InstallHint, UpdateBar } from './components/Install';
import { scrolls } from './scrolls';
import { Priority } from './components/Alarms';
import { useNow } from '@/store/learn';

const Coach = lazy(() => import('./learn/Coach'));

export function Shell() {
  const [menu, setMenu] = useState(false);
  const small = usePrefs((s) => s.menuSmall), big = usePrefs((s) => s.big), coach = useNow((s) => !!s.now), theme = usePrefs((s) => s.theme);
  const ready = useTwin((s) => !!s.snap); const loc = useLocation(); const main = useRef<HTMLElement>(null);
  useEffect(() => { setMenu(false); main.current?.scrollTo(0, 0); }, [loc.pathname]);
  useEffect(() => { const q = matchMedia('(prefers-color-scheme: dark)'); const f = () => document.documentElement.classList.toggle('dark', theme === 'auto' ? q.matches : theme === 'dark'); f(); q.addEventListener('change', f); return () => q.removeEventListener('change', f); }, [theme]);
  useEffect(() => { document.documentElement.classList.toggle('big', big); }, [big]);
  useEffect(() => { if (!menu) return; const f = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false); }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, [menu]);
  return (
    <div className="grid h-dvh grid-cols-[minmax(0,1fr)] grid-rows-[auto_auto_minmax(0,1fr)_auto] low:grid-cols-[auto_auto_minmax(0,1fr)] low:grid-rows-[auto_minmax(0,1fr)] low:[&>header]:col-span-2 lg:grid-cols-[auto_minmax(0,1fr)] lg:grid-rows-[auto_auto_minmax(0,1fr)]">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-panel focus:p-2">{t('app.skip')}</a>
      <Header onMenu={() => setMenu(true)} />
      <nav aria-label={t('bar.menu')} className={`noscroll hidden overflow-y-auto border-r border-line bg-panel lg:row-span-2 lg:block ${small ? 'w-14' : 'w-60'}`}><Menu small={small} /></nav>
      {loc.pathname === '/simulation' ? <RunBar /> : <SpeedBar />}
      <div className="flex min-h-0 min-w-0 flex-col low:order-last low:col-span-2 low:flex-row low:pr-[env(safe-area-inset-right)] lg:flex-row"><main id="main" ref={main} tabIndex={-1} className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden p-3 outline-none lg:p-4">{ready ? <>{loc.pathname === '/' && <InstallHint />}<Outlet /></> : <p className="grid h-full place-items-center text-mute">{t('app.loading')}</p>}</main>{ready && coach && <Suspense fallback={null}><Coach /></Suspense>}</div>
      <PhoneBar onMore={() => setMenu(true)} />
      {menu && <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={() => setMenu(false)}><nav aria-label={t('bar.menu')} className="drawer h-full w-76 max-w-[86vw] overflow-y-auto bg-panel pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]" onClick={(e) => e.stopPropagation()}><div className="sticky top-0 z-1 flex items-center justify-between border-b border-line bg-panel p-2 pl-4"><b>{t('app.full')}</b><button autoFocus className="btn" aria-label={t('common.close')} onClick={() => setMenu(false)}><Icon name="close" /></button></div><Menu small={false} /></nav></div>}
      <Toast />
      <UpdateBar />
    </div>
  );
}
function Menu({ small }: { small: boolean }) {
  const set = usePrefs((s) => s.set);
  return <div className="pb-4">
    {NAV.map((g) => <div key={g.group}>{small ? <hr className="mx-3 my-1 border-line" /> : <div className="px-4 pt-3 pb-1 text-sm text-mute">{t('group.' + g.group)}</div>}
      {g.pages.map((p) => <NavLink key={p} to={pathOf(p)} end title={small ? t('page.' + p) : undefined} className={({ isActive }) => `mx-2 flex min-h-9 items-center gap-2.5 rounded-md px-2.5 text-sm max-lg:min-h-11 ${isActive ? 'bg-accent-soft font-semibold text-ink' : 'text-ink hover:bg-sunk'}`}><Icon name={p} size={18} />{small ? <span className="sr-only">{t('page.' + p)}</span> : t('page.' + p)}</NavLink>)}</div>)}
    <button className="mx-2 mt-2 hidden min-h-9 items-center gap-2.5 rounded-md px-2.5 text-sm text-mute hover:bg-sunk lg:flex" onClick={() => set({ menuSmall: !small })}><Icon name={small ? 'right' : 'left'} size={18} /><span className={small ? 'sr-only' : ''}>{t(small ? 'bar.big' : 'bar.small')}</span></button>
    {!small && <p className="mx-4 mt-3 text-xs text-mute">{t('app.limits')}</p>}
  </div>;
}
function Header({ onMenu }: { onMenu: () => void }) {
  const snap = useTwin((s) => s.snap);
  const st = snap && portStatus(snap);
  const view = snap?.views.weather as { rising: boolean; hw: { at: number } } | undefined;
  const wide = useMedia(WIDE), loc = useLocation(), [open, setOpen] = useState(false); useEffect(() => { setOpen(false); }, [loc.pathname]);
  useEffect(() => { if (!open) return; const f = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, [open]);
  const item = 'flex shrink-0 items-baseline gap-1.5 whitespace-nowrap', warn = 'text-[#ffc46b]';
  const state = (v: 'open' | 'restricted' | 'closed') => <b className={v === 'open' ? '' : warn}>{v !== 'open' && '▲ '}{t('bar.' + v)}</b>;
  const alarms = st && <NavLink to="/alarms" className={`${item} rounded bg-white/10 px-2 ${wide ? 'py-1' : 'min-h-9 items-center rounded-full px-3 text-sm'}`}>{st.counts.every((c) => !c) ? <>{t('bar.alarms')} <b>{t('bar.none')}</b></> : <><span className="sr-only">{t('bar.alarms')}</span>{st.counts.map((c, i) => c > 0 && <span key={i} className="flex gap-1 [&_*]:!text-[#ffd28f]"><Priority p={i + 1} text={false} /><b>{c}</b></span>)}</>}</NavLink>;
  const power = st && <b className={st.power === 'src.grid' ? '' : warn}>{st.power !== 'src.grid' && '▲ '}{t(st.power)}</b>, security = st && <b className={st.security > 1 ? warn : ''}>{st.security > 1 && '▲ '}{st.security}</b>;
  const tide = st && <><b>{fmt(st.tide, 1)} m</b>{view && <span className="text-bar-mute">{t(view.rising ? 'bar.rising' : 'bar.falling')}, {t('bar.hw').toLowerCase()} {hhmm(view.hw.at)}</span>}</>, vis = st && <b>{st.vis >= 1000 ? `${fmt(st.vis / 1000, 0)} km` : `${fmt(st.vis, 0)} m`}</b>;
  if (!wide) { // one line that always fits: time, state, alarms. The rest opens below it.
    const bad = st && (st.port !== 'open' || st.channel !== 'open' || st.security > 1 || st.power !== 'src.grid'), tile = 'rounded-md bg-white/8 px-3 py-1.5', fact = (k: string, v: ReactNode, to?: string) => { const x = <><span className="block text-xs text-bar-mute">{t(k)}</span><span className="flex flex-wrap items-baseline gap-x-1.5">{v}</span></>; return to ? <NavLink key={k} to={to} className={tile}>{x}</NavLink> : <div key={k} className={tile}>{x}</div>; };
    return <header className="relative z-30 flex min-h-12 items-center gap-1 bg-bar pt-[env(safe-area-inset-top)] pr-[max(0.5rem,env(safe-area-inset-right))] pl-[max(0.25rem,env(safe-area-inset-left))] text-bar-ink low:pr-2">
      <button className="grid size-11 shrink-0 place-items-center rounded" onClick={onMenu} aria-label={t('bar.menu')}><Icon name="menu" /></button>
      {st && snap && <><button className="num flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded px-1 text-left" aria-expanded={open} aria-controls="port-now" title={t('bar.portNow')} onClick={() => setOpen(!open)}>
        <b className="text-lg">{hhmm(snap.time)}</b><span className="truncate text-sm text-bar-mute">{dayName(snap.time)}</span>{bad && <span className={`text-sm font-semibold whitespace-nowrap ${warn}`}><span aria-hidden="true">▲</span><span className="sr-only">{t('bar.look')}</span></span>}<Icon name="down" size={16} className={`text-bar-mute transition-transform ${open ? 'rotate-180' : ''}`} /></button>{alarms}</>}
      {open && st && snap && <><button className="fixed inset-0 -z-1 cursor-default bg-black/40" aria-label={t('common.close')} tabIndex={-1} onClick={() => setOpen(false)} /><div id="port-now" role="region" aria-label={t('bar.portNow')} className="num fixed inset-x-0 top-[calc(3rem+env(safe-area-inset-top))] grid max-h-[calc(100dvh-7rem)] grid-cols-2 gap-1.5 overflow-y-auto rounded-b-xl bg-bar p-3 text-[0.94rem] shadow-xl sm:grid-cols-4">
        {fact('bar.port', state(st.port))}{fact('bar.channel', state(st.channel))}{fact('bar.power', power, '/power')}{fact('bar.security', security, '/security')}{fact('bar.wind', <b>{fmt(st.wind, 0)} m/s</b>, '/weather')}{fact('bar.vis', vis, '/weather')}{fact('bar.tide', tide)}{fact('bar.utc', <b>{utcTime(snap.time)}</b>)}
      </div></>}
    </header>;
  }
  return (
    <header className="flex min-h-12 items-center gap-3 bg-bar px-3 pt-[env(safe-area-inset-top)] text-bar-ink lg:col-span-2">
      <NavLink to="/" className="shrink-0 font-semibold">{t('app.name')}</NavLink>
      {st && snap && <div className="noscroll num flex min-w-0 flex-1 items-center gap-x-5 overflow-x-auto text-sm" tabIndex={0} role="region" aria-label={t('page.overview')}>
        <span className={item}><b className="text-base">{hhmm(snap.time)}</b><span className="text-bar-mute">{t('bar.local')} · {utcTime(snap.time)} {t('bar.utc')} · {dayName(snap.time)}</span></span>
        {alarms}
        <span className={item}><span className="text-bar-mute">{t('bar.port')}</span>{state(st.port)}</span>
        <NavLink to="/security" className={item}><span className="text-bar-mute">{t('bar.security')}</span>{security}</NavLink>
        <NavLink to="/power" className={item}><span className="text-bar-mute">{t('bar.power')}</span>{power}</NavLink>
        <span className={item}><span className="text-bar-mute">{t('bar.channel')}</span>{state(st.channel)}</span>
        <span className={item}><span className="text-bar-mute">{t('bar.tide')}</span>{tide}</span>
        <span className={item}><span className="text-bar-mute">{t('bar.wind')}</span><b>{fmt(st.wind, 0)} m/s</b></span>
        <span className={item}><span className="text-bar-mute">{t('bar.vis')}</span>{vis}</span>
      </div>}
    </header>
  );
}
const SPEEDS = [1, 2, 5, 10, 20, 50, 100, 300];
export function SpeedBar() {
  const small = useMedia(COMPACT), wide = useMedia(WIDE), loc = useLocation(), story = !!useStory();
  const running = useTwin((s) => s.snap?.running ?? false), speed = useTwin((s) => s.snap?.speed ?? 1), seeking = useTwin((s) => s.snap?.seeking ?? null), achieved = useTwin((s) => s.snap?.achieved ?? 0), waiting = useTwin((s) => !!s.snap?.waiting);
  const up = useTwin((s) => s.snap?.upcoming); const time = useTwin((s) => s.snap?.time ?? 0);
  const kinds = [...new Map((up ?? []).map((u) => [u.kind, u])).values()].filter((u) => u.at > time);
  // Only a real shortfall is shown, not the first second after a speed change.
  const [slow, setSlow] = useState(0);
  useEffect(() => { const bad = running && seeking === null && achieved > 0 && achieved < speed * 0.7; if (!bad) { setSlow(0); return; } const h = setTimeout(() => setSlow(achieved), 2500); return () => clearTimeout(h); }, [running, seeking, achieved, speed]);
  return (
    <div className="noscroll flex min-w-0 items-center gap-1.5 overflow-x-auto border-b border-line bg-panel px-3 py-1.5 low:pr-[max(0.75rem,env(safe-area-inset-right))]" role="toolbar" aria-label={t('bar.speed')}>
      <RunLink />
      <button className={`btn shrink-0 ${running ? '' : 'btn-on'}`} onClick={() => void control({ running: !running })}><Icon name={running ? 'pause' : 'play'} size={16} /><span className={story ? 'max-md:sr-only' : 'max-[429px]:sr-only'}>{t(running ? 'bar.pause' : 'bar.play')}</span></button>
      <button className="btn shrink-0" onClick={() => void control({ step: 1 })} aria-label={t('bar.step')} title={t('bar.step')}><Icon name="step" size={16} /></button>
      {small ? <SpeedPick list={SPEEDS} speed={speed} onPick={(s) => void control({ speed: s, running: true })} /> : <><span className="mx-1 h-6 w-px shrink-0 bg-line" />
      {SPEEDS.map((s) => <button key={s} aria-pressed={speed === s} className={`btn num min-w-11 shrink-0 px-2 ${speed === s ? 'btn-on' : ''}`} onClick={() => void control({ speed: s, running: true })}>×{s}</button>)}
      <span className="mx-1 h-6 w-px shrink-0 bg-line" /></>}
      {seeking !== null ? <span className="num text-sm whitespace-nowrap text-mute max-lg:min-w-0 max-lg:flex-1 max-lg:truncate" role="status">{waiting ? t('drv.seeking') : t('bar.skipping', { time: hhmm(seeking) })}</span>
        : <label className="flex items-center gap-1.5 text-sm whitespace-nowrap text-mute max-lg:min-w-20 max-lg:flex-1 lg:shrink-0"><span className={small ? 'sr-only' : ''}>{t('bar.skip')}</span><select className="field max-w-60 max-lg:w-full max-lg:max-w-none max-lg:min-w-0" value="" onChange={(e) => { const at = Number(e.target.value); if (at) void control({ skipTo: { at } }); }}><option value="">{small ? `${t('bar.skip')} …` : '…'}</option>{kinds.map((u) => <option key={u.kind} value={u.at}>{t('skip.' + u.kind)}{u.kind.endsWith('Water') ? '' : ` ${u.label}`}, {span(u.at - time)}</option>)}{[1, 6, 24].map((h) => <option key={h} value={time + h * 3600}>+{h} h</option>)}</select></label>}
      {slow > 0 && <span className="num text-sm whitespace-nowrap text-warn" title={t('bar.slow', { n: fmt(slow) })}>{small ? `▲ ×${fmt(slow)}` : t('bar.slow', { n: fmt(slow) })}</span>}
      {!wide && loc.pathname !== '/port3d' && <Contents />}
    </div>
  );
}
function PhoneBar({ onMore }: { onMore: () => void }) {
  const loc = useLocation(); const box = useRef<HTMLDivElement | null>(null);
  useEffect(() => { box.current?.querySelector('[aria-current=page]')?.scrollIntoView({ inline: 'center', block: 'nearest' }); }, [loc.pathname]);
  return (
    <nav aria-label={t('short.more')} className="flex min-h-0 border-t border-line bg-panel pb-[env(safe-area-inset-bottom)] low:flex-col low:border-t-0 low:border-r low:pb-0 low:pl-[env(safe-area-inset-left)] lg:hidden">
      <div ref={(e) => { box.current = e; return scrolls(e); }} className="noscroll flex min-w-0 flex-1 overflow-x-auto low:min-h-0 low:flex-col low:overflow-x-hidden low:overflow-y-auto">{PAGES.map((p) => <NavLink key={p} to={pathOf(p)} end className={({ isActive }) => `flex h-14 w-[4.4rem] shrink-0 flex-col items-center justify-center gap-0.5 text-xs low:h-13 ${isActive ? 'font-semibold text-accent' : 'text-mute'}`}>{({ isActive }) => <><span className={`grid h-7 w-12 place-items-center rounded-full ${isActive ? 'bg-accent-soft' : ''}`}><Icon name={p} /></span>{t('short.' + p)}</>}</NavLink>)}</div>
      <button className="flex h-14 w-16 shrink-0 flex-col items-center justify-center gap-0.5 border-l border-line text-xs font-medium low:h-12 low:w-full low:border-t low:border-l-0" onClick={onMore}><Icon name="more" />{t('short.more')}</button>
    </nav>
  );
}
function Toast() {
  const toast = useTwin((s) => s.toast);
  useEffect(() => { if (!toast) return; const h = setTimeout(() => useTwin.setState({ toast: null }), 7000); return () => clearTimeout(h); }, [toast]);
  return <div className="pointer-events-none fixed top-[calc(7rem+env(safe-area-inset-top))] right-3 left-3 low:top-16 z-50 flex justify-center" role="status" aria-live="polite">{toast && <div className={`pointer-events-auto flex max-w-lg items-center gap-3 rounded-lg border px-4 py-2 shadow-lg ${toast.bad ? 'border-warn bg-warn-soft' : 'border-line bg-panel'}`}>{t(toast.key, { ...toast.vars, role: toast.vars?.role ? t('role.' + toast.vars.role) : undefined })}<button className="btn" aria-label={t('common.close')} onClick={() => useTwin.setState({ toast: null })}><Icon name="close" size={16} /></button></div>}</div>;
}
