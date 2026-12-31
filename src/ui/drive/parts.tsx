import { scrolls } from '@/ui/scrolls';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Result } from '@/engine/modules/drive';
import { assetName, t } from '@/i18n';
import { LOSS, WEIGHT } from '@/seed/drive';
import { hand, input } from '@/store/hand';
import { Icon } from '../icons';
import { fmt, when } from '../format';
import { LOW, PHONE, useMedia } from '../media';

export const coarse = () => matchMedia('(pointer: coarse)').matches;
/** Writes into the page at each picture, without React. */
export function useEach(f: () => void) { const g = useRef(f); useEffect(() => { g.current = f; }); useEffect(() => { const h = () => g.current(); hand.listeners.add(h); return () => { hand.listeners.delete(h); }; }, []); }
/** A short bar and small readouts: a phone in any position. */
export const useSmall = () => useMedia(`${PHONE}, ${LOW}`);
/** Look of one readout over the picture. */
export const READ = 'min-w-0 rounded-md bg-panel/90 px-2 py-1 leading-tight shadow-sm max-sm:px-1.5 low:px-1.5 [&>b]:text-base max-sm:[&>b]:text-sm low:[&>b]:text-sm [&>span]:block [&>span]:truncate [&>span]:text-xs [&>span]:text-mute low:max-w-19';
/** A number that changes many times a second. */
export function Live({ name, get, tone }: { name: string; get: () => string; tone?: () => string }) {
  const el = useRef<HTMLElement>(null); useEach(() => { const e = el.current; if (!e) return; const s = get(); if (e.textContent !== s) e.textContent = s; const c = tone?.() ?? ''; if (e.style.color !== c) e.style.color = c; });
  return <div className={READ}><span>{name}</span><b ref={el} className="num whitespace-nowrap" /></div>;
}
/** A stick for a thumb or the mouse. It springs back to the middle. */
export function Stick({ side, label, x, y }: { side: 'l' | 'r'; label: string; x?: [string, string]; y?: [string, string] }) {
  const knob = useRef<HTMLDivElement>(null), R = 46;
  const set = (a: number, b: number) => { input[side] = { x: x ? a : 0, y: y ? b : 0 }; if (knob.current) knob.current.style.transform = `translate(${(x ? a : 0) * R}px, ${(y ? -b : 0) * R}px)`; };
  const move = (e: React.PointerEvent<HTMLDivElement>) => { if (!e.currentTarget.hasPointerCapture(e.pointerId)) return; const b = e.currentTarget.getBoundingClientRect(), dx = (e.clientX - b.left - b.width / 2) / R, dy = -(e.clientY - b.top - b.height / 2) / R, l = Math.max(1, Math.hypot(dx, dy)), z = (v: number) => (Math.abs(v) < 0.1 ? 0 : v); set(z(dx / l), z(dy / l)); };
  useEffect(() => () => { input[side] = { x: 0, y: 0 }; }, [side]); const word = 'pointer-events-none absolute text-[11px] font-medium text-ink';
  return <div data-stick={side} role="group" aria-label={label} className="relative h-36 w-36 shrink-0 low:h-34 low:w-34 touch-none rounded-full border-2 border-accent bg-panel/80 shadow select-none" onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); move(e); }} onPointerMove={move} onPointerUp={() => set(0, 0)} onPointerCancel={() => set(0, 0)}>
    {y && <><span className={`${word} inset-x-0 top-1 text-center`}>{y[0]}</span><span className={`${word} inset-x-0 bottom-1 text-center`}>{y[1]}</span></>}{x && <><span className={`${word} top-1/2 left-1.5 -translate-y-1/2`}>{x[0]}</span><span className={`${word} top-1/2 right-1.5 -translate-y-1/2`}>{x[1]}</span></>}
    <div ref={knob} className="absolute top-1/2 left-1/2 -mt-6 -ml-6 h-12 w-12 rounded-full border border-accent bg-accent/80 shadow" />
  </div>;
}
/** The frame of a station. On a phone it fills the screen and asks for the wide position. */
export function Cockpit({ name, tools, children, any }: { name: string; tools: ReactNode; children: ReactNode; /** works in any position of the phone */ any?: boolean }) {
  const [full, setFull] = useState(() => coarse() || innerWidth < 900), [tall, setTall] = useState(() => innerHeight > innerWidth && innerWidth < 700), [ok, setOk] = useState(false);
  useEffect(() => { const f = () => setTall(innerHeight > innerWidth && innerWidth < 700); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);
  return <section aria-label={name} className={full ? 'fixed inset-0 z-40 flex flex-col bg-bg pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]' : 'relative flex h-[calc(100dvh-13rem)] min-h-[30rem] flex-col overflow-hidden rounded-lg border border-line bg-panel'}>
    <div className="noscroll flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-line bg-panel px-2 py-1"><h2 className="mr-auto pr-2 font-semibold whitespace-nowrap max-sm:sr-only sm:shrink-0">{name}</h2>{tools}<button className="btn shrink-0" onClick={() => setFull(!full)} aria-label={t(full ? 'common.close' : 'common.fullView')} title={t(full ? 'common.close' : 'common.fullView')}><Icon name={full ? 'close' : 'full'} size={18} /></button></div>
    {tall && full && !ok && !any ? <div className="grid flex-1 place-items-center p-6 text-center"><div className="space-y-3"><svg viewBox="0 0 80 60" className="mx-auto h-24" fill="none" stroke="var(--accent)" strokeWidth="2.5"><rect x="8" y="6" width="26" height="46" rx="4" strokeDasharray="4 3" /><rect x="30" y="24" width="46" height="26" rx="4" fill="var(--panel)" /><path d="M44 10a16 16 0 0 1 14 8M58 10v8h-8" /></svg><p className="text-lg font-semibold">{t('drv.turn')}</p><p className="text-mute">{t('drv.turnWhy')}</p><button className="btn" onClick={() => setOk(true)}>{t('drv.turnNo')}</button></div></div> : children}
  </section>;
}
export function ResultCard({ r }: { r: Result }) {
  const parts = (['safety', 'accuracy', 'time'] as const), lost = Object.entries(r.loss) as [keyof typeof LOSS, number][];
  return <div className="grid gap-4 md:grid-cols-[10rem_1fr_1fr]"><div className="rounded-lg bg-sunk p-3 text-center"><p className="text-sm text-mute">{t('drv.total')}</p><p className="num text-5xl font-semibold">{r.total}</p><p className="text-sm text-mute">{t('drv.of100')}</p></div>
    <ul className="space-y-2">{parts.map((k) => <li key={k}><div className="flex justify-between text-sm"><span>{t('drv.' + k)} <span className="text-mute">{t('drv.weight', { n: WEIGHT[k] * 100 })}</span></span><b className="num">{r[k]}</b></div><div className="mt-1 h-2 overflow-hidden rounded bg-sunk"><div className={`h-full ${r[k] >= 80 ? 'bg-ok' : r[k] >= 50 ? 'bg-warn' : 'bg-crit'}`} style={{ width: `${r[k]}%` }} /></div></li>)}</ul>
    <div className="text-sm"><p className="font-semibold">{t('drv.happened')}</p><ul className="mt-1 list-disc space-y-1 pl-5">{lost.map(([k, n]) => <li key={k}>{t('drv.loss.' + k, { n })} <span className="num text-crit">−{Math.round(LOSS[k] * n)}</span></li>)}{r.extra > 0 && <li>{t('drv.extra', { n: r.extra })}</li>}{!lost.length && !r.extra && <li>{t('drv.clean')}</li>}{r.ended && <li>{t('drv.endedBy')}</li>}</ul><p className="mt-2 text-mute">{t('drv.back.' + r.station, { asset: r.asset ? assetName(r.asset) : '' })}</p></div></div>;
}
export function ResultTable({ list }: { list: (Result & { key?: string })[] }) {
  return <div className="overflow-x-auto" ref={scrolls}><table className="num w-full text-sm"><thead><tr className="text-mute">{['when', 'station', 'mode', 'help_', 'safety', 'accuracy', 'time', 'total'].map((k) => <th key={k} className="cell font-medium">{t('drv.' + k)}</th>)}</tr></thead><tbody>{[...list].reverse().map((r) => <tr key={r.key ?? r.id}><td className="cell whitespace-nowrap">{when(r.at)}</td><td className="cell">{t('drv.name.' + r.station)}{r.asset && <span className="block text-xs text-mute">{assetName(r.asset)}</span>}</td><td className="cell">{t('drv.' + r.mode)}</td><td className="cell">{t('drv.help.' + r.help)}</td><td className="cell">{fmt(r.safety)}</td><td className="cell">{fmt(r.accuracy)}</td><td className="cell">{fmt(r.time)}</td><td className="cell font-semibold">{fmt(r.total)}</td></tr>)}</tbody></table></div>;
}
