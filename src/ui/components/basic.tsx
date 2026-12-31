import { createContext, lazy, Suspense, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Quality } from '@/engine/core/types';
import { t } from '@/i18n';
import { usePrefs } from '@/store/prefs';
import { useSound } from '@/store/sound';
import { Icon } from '../icons';
import { scrolls } from '../scrolls';

/** Pages of the 18 systems: each ends with an explanation in three levels. */
const SYSTEM = new Set(['calls', 'pilotage', 'weather', 'channel', 'cranes', 'yard', 'gate', 'bulk', 'liquid', 'cruise', 'power', 'services', 'water', 'fire', 'security', 'it', 'energy', 'assets']), Know = lazy(() => import('../learn/Know'));
const PageCtx = createContext<{ id: string; add: (s: string) => void }>({ id: '', add: () => {} });

export function Page({ id, title, children, tools }: { id: string; title: string; children: ReactNode; tools?: ReactNode }) {
  const [list] = useState(() => new Set<string>());
  const closeAll = usePrefs((s) => s.closeAll);
  useEffect(() => { document.title = `${title} · ${t('app.name')}`; }, [title]);
  return (
    <PageCtx.Provider value={{ id, add: (s) => list.add(s) }}>
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <h1 className="mr-auto text-xl font-semibold text-balance">{title}</h1>
        {tools}
        {([[true, 'collapseAll', 'fold'], [false, 'expandAll', 'unfold']] as const).map(([v, k, icon]) => <button key={k} className="btn max-lg:hidden" title={t('common.' + k)} onClick={() => closeAll([...list], v)}><Icon name={icon} size={16} />{t('common.' + k)}</button>)}
      </div>
      {children}
      {SYSTEM.has(id) && <div className="mt-3"><Section id="know" title={t('common.howItWorks')} span={12}><Suspense fallback={null}><Know id={id as 'calls'} /></Suspense></Section></div>}
      <p className="mt-4 text-sm text-mute">{t('app.limits')}</p>
    </PageCtx.Provider>
  );
}
export const Grid = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-12 md:max-lg:grid-flow-dense">{children}</div>;
const SPANS: Record<number, string> = { 3: 'md:col-span-6 lg:col-span-3', 4: 'md:col-span-6 lg:col-span-4', 5: 'md:col-span-6 lg:col-span-5', 6: 'md:col-span-6', 7: 'md:col-span-6 lg:col-span-7', 8: 'md:col-span-12 lg:col-span-8', 9: 'md:col-span-12 lg:col-span-9', 12: 'md:col-span-12' };

export function Section({ id, title, children, span = 6, tools, hint }: { id: string; title: string; children: ReactNode; span?: number; tools?: ReactNode; hint?: string }) {
  const page = useContext(PageCtx);
  const key = `${page.id}.${id}`;
  page.add(key);
  const closed = usePrefs((s) => !!s.closed[key]), toggle = usePrefs((s) => s.toggle);
  return (
    <section id={id} data-key={key} className={`relative min-w-0 scroll-mt-2 rounded-lg border border-line bg-panel ${SPANS[span]}`}>
      <div className="flex min-h-11 items-center gap-x-2 pr-2 pl-1 max-lg:flex-wrap max-lg:py-1.5">
        <h2 className="min-w-0 flex-1 max-lg:flex-auto">
          <button className="flex w-full cursor-pointer items-center gap-1.5 rounded px-2 py-2 text-left font-semibold" aria-expanded={!closed} onClick={() => toggle(key)}>
            <Icon name="down" size={16} className={`text-mute transition-transform ${closed ? '-rotate-90' : ''}`} /><span className="min-w-0">{title}</span>
          </button>
        </h2>
        {!closed && tools && <div className="flex max-w-full items-center gap-2 max-lg:pl-2">{tools}</div>}
      </div>
      {!closed && <div className="px-3 pb-3">{hint && <p className="mb-2 text-sm text-mute">{hint}</p>}{children}</div>}
    </section>
  );
}
const MARK: Record<Quality, [string, string]> = { good: ['●', 'text-ok'], uncertain: ['◐', 'text-warn'], bad: ['✕', 'text-crit'], stale: ['◌', 'text-warn'] };
export const QualityMark = ({ q, text = false }: { q: Quality; text?: boolean }) => <span className={`${MARK[q][1]} whitespace-nowrap`} title={t('quality.' + q)}><span aria-hidden="true">{MARK[q][0]}</span>{text ? <span className="ml-1">{t('quality.' + q)}</span> : <span className="sr-only">{t('quality.' + q)}</span>}</span>;

export function Dialog({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return (
    <dialog ref={ref} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }} className={`sheet m-auto max-w-none rounded-xl border border-line bg-panel p-0 text-ink backdrop:bg-black/50 max-sm:mb-0 max-sm:rounded-b-none max-sm:border-x-0 max-sm:border-b-0 ${wide ? 'w-[min(94vw,72rem)]' : 'w-[min(94vw,40rem)]'} max-sm:w-full`}>
      <div className="flex max-h-[88dvh] flex-col">
        <div className="flex items-center gap-2 border-b border-line px-4 py-2"><h2 className="flex-1 text-lg font-semibold">{title}</h2><button className="btn" onClick={onClose} aria-label={t('common.close')}><Icon name="close" /></button></div>
        <div className="overflow-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{children}</div>
      </div>
    </dialog>
  );
}
const near = (e: HTMLElement | null) => { const p = e?.parentElement; if (e && p && p.scrollWidth > p.clientWidth) p.scrollLeft = e.offsetLeft - (p.clientWidth - e.offsetWidth) / 2; };
export const Seg = <T extends string>({ options, value, onChange, label, row }: { options: { v: T; text: string }[]; value: T; onChange: (v: T) => void; label: string; /** one row that slides sideways on a phone */ row?: boolean }) => (
  <div role="group" aria-label={label} ref={row ? scrolls : undefined} className={`flex gap-1.5 ${row ? 'max-lg:noscroll max-lg:-mx-3 max-lg:overflow-x-auto max-lg:px-3 max-lg:py-0.5 lg:flex-wrap' : `flex-wrap ${options.length < 5 ? 'seg' : ''}`}`}>{options.map((o) => <button key={o.v} aria-pressed={value === o.v} ref={row && value === o.v ? near : undefined} className={`btn ${row ? 'shrink-0' : ''} ${value === o.v ? 'btn-on' : ''}`} onClick={() => onChange(o.v)}>{o.text}</button>)}</div>
);
export function Bar({ f, tone }: { f: number; tone?: 'ok' | 'warn' | 'crit' }) {
  const c = tone ?? (f >= 1 ? 'crit' : f >= 0.8 ? 'warn' : 'ok');
  return <div className="h-2 overflow-hidden rounded-full bg-sunk ring-1 ring-line"><div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.max(0, f * 100))}%`, background: `var(--${c === 'ok' ? 'accent' : c})` }} /></div>;
}

/** The switch and the volume of the optional sound. */
export function SoundSwitch() {
  const { on, volume, set } = useSound();
  return <div className="space-y-1.5"><Seg label={t('sound.name')} value={on ? 'on' : 'off'} onChange={(v) => set({ on: v === 'on' })} options={[{ v: 'off', text: t('sound.off') }, { v: 'on', text: t('sound.on') }]} />{on && <label className="flex items-center gap-2 text-sm">{t('sound.volume')}<input type="range" className="min-h-8 flex-1 accent-(--accent)" min={0} max={1} step={0.05} value={volume} onChange={(e) => set({ volume: Number(e.target.value) })} /></label>}<p className="text-sm text-mute">{t('sound.hint')}</p></div>;
}
