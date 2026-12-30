import { useCallback, useEffect, useState } from 'react';
import type { Debrief } from '@/engine/scenario';
import { t } from '@/i18n';
import { FIGURES, type FigureId } from '@/seed/scenarios';
import { useRun } from '@/store/run';
import { debriefNow, useTwin } from '@/store/twin';
import { Seg } from '../components/basic';
import { fmt } from '../format';
import { clock, useStory } from './RunBar';

/** The story of the run so far, asked for again every two seconds while something changes. */
export function useDebrief(): Debrief | null {
  const [d, setD] = useState<Debrief | null>(null), slot = useTwin((s) => (s.snap ? Math.floor(s.snap.wall / 2000) + ':' + Math.floor(s.snap.time / 10) + s.snap.running : ''));
  const key = slot.split(':')[0] + (slot.endsWith('true') ? '' : slot); useEffect(() => { let live = true; void debriefNow().then((x) => { if (live) setD(x); }); return () => { live = false; }; }, [key]); return d;
}
/** Value of a figure at a number of minutes after the start, between two rows. */
export function valueAt(rows: number[][], min: number, col: number): number | null {
  if (rows.length < 2 || rows.at(-1)![0]! < min - 1) return null; let i = rows.findIndex((r) => r[0]! >= min); if (i < 0) i = rows.length - 1; if (i === 0) return rows[0]![col]!;
  const a = rows[i - 1]!, b = rows[i]!, f = Math.min(1, (min - a[0]!) / Math.max(1, b[0]! - a[0]!)); return a[col]! + (b[col]! - a[col]!) * f;
}
export const minutesOf = (v: { from: number; over: number; marks: { at: number }[] }, time: number) => ((v.over || time) - (v.marks[0]?.at ?? v.from)) / 60;
export function Figures() {
  const v = useStory(), normal = useRun((s) => s.normal), time = useTwin((s) => s.snap!.time); if (!v) return null; const min = Math.max(0, minutesOf(v, time)), base = FIGURES.map((_, i) => (normal ? valueAt(normal.rows, min, i + 1) : null)), hours = (v.until - v.from) / 3600;
  return <><table className="num w-full text-sm"><thead><tr className="text-mute"><th className="cell pl-0 text-left font-medium"><span className="sr-only">{t('sim.chart')}</span></th><th className="cell text-right font-medium">{t('sim.now')}</th><th className="cell text-right font-medium">{t('sim.normal')}</th><th className="cell pr-0 text-right font-medium">{t('sim.diff')}</th></tr></thead><tbody>{FIGURES.map((f, i) => { const now = v.now[f.id], b = base[i]!; return <tr key={f.id} title={t('figHint.' + f.id)}><td className="cell pl-0">{t('fig.' + f.id)}{f.unit && <span className="text-mute">, {f.unit}</span>}</td><td className="cell text-right font-semibold">{fmt(now, f.digits)}</td><td className="cell text-right text-mute">{b === null ? '–' : fmt(b, f.digits)}</td><td className="cell pr-0 text-right">{b === null ? '–' : <Diff f={f} d={now - b} />}</td></tr>; })}</tbody></table>
    <p className="num mt-2 text-sm text-mute">{!normal ? t('sim.noNormal') : normal.done || base[0] !== null ? t('sim.sameTime') : t('sim.calc', { n: clock((normal.rows.at(-1)?.[0] ?? 0) * 60), all: `${hours}:00` })}</p></>;
}
/** A difference with its sign. The arrow shows the direction, the colour and a hidden word say if it is good. */
export function Diff({ f, d }: { f: (typeof FIGURES)[number]; d: number }) {
  const s = fmt(Math.abs(d), f.digits); if (Number(s.replace(/,/g, '')) === 0) return <span className="text-mute">{t('sim.same')}</span>; const bad = d > 0 === (f.better === 'low');
  return <span className={`whitespace-nowrap ${bad ? 'text-crit' : 'text-ok'}`} title={t(bad ? 'sim.worse' : 'sim.finer')}><span aria-hidden="true">{d > 0 ? '▲ ' : '▼ '}</span><span className="sr-only">{t(bad ? 'sim.worse' : 'sim.finer')} </span>{d > 0 ? '+' : '−'}{s}</span>;
}
interface Line { name: string; rows: number[][]; stroke: string; dash?: string; w?: number }
/** One figure over the run: this run, the normal run and earlier tries, on the same scale. */
export function CompareChart({ height = 190 }: { height?: number }) {
  const v = useStory(), { normal, tries, count } = useRun(), [id, setId] = useState<FigureId>('wait'), [at, setAt] = useState<number | null>(null), [W, setW] = useState(560), box = useCallback((el: SVGSVGElement | null) => { if (!el) return; const o = new ResizeObserver(([e]) => { const w = Math.round(e!.contentRect.width); if (w > 0) setW(Math.max(260, w)); }); o.observe(el); return () => o.disconnect(); }, []);
  if (!v) return null; const f = FIGURES.find((q) => q.id === id)!, col = FIGURES.indexOf(f) + 1, end = Math.max(10, (v.until - v.from) / 60);
  const lines: Line[] = [...(normal ? [{ name: t('sim.normal'), rows: normal.rows, stroke: 'var(--mute)', dash: '6 4' }] : []), ...tries.map((q, i) => ({ name: t('sim.try', { n: q.n }), rows: q.rows, stroke: `var(--c${(i % 4) + 2})`, dash: ['2 3', '10 3 2 3', '8 3', '4 2'][i % 4]! })), { name: tries.length ? `${t('sim.now')} (${t('sim.try', { n: count }).toLowerCase()})` : t('sim.now'), rows: v.rows, stroke: 'var(--accent)', w: 2.6 }];
  const max = Math.max(f.digits ? 0.5 : 2, ...lines.flatMap((l) => l.rows.map((r) => r[col]!))), p = Math.pow(10, Math.floor(Math.log10(max / 3))), step = [1, 2, 5, 10].map((m) => m * p).find((x) => x >= max / 3)!, top = Math.ceil(max / step) * step, L = 50, R = 8, T = 8, B = 22, H = height, X = (m: number) => L + (m / end) * (W - L - R), Y = (y: number) => T + (1 - y / top) * (H - T - B), here = at ?? minutesOf(v, v.now ? v.rows.at(-1)?.[0] ?? 0 : 0);
  const read = at ?? v.rows.at(-1)?.[0] ?? 0;
  return <div><Seg<FigureId> label={t('sim.chart')} value={id} onChange={setId} options={FIGURES.map((q) => ({ v: q.id, text: t('fig.' + q.id) }))} />
    {v.rows.length < 2 && !normal?.rows.length ? <p className="py-8 text-center text-mute">{t('sim.noRows')}</p> : <figure className="mt-3"><figcaption className="num mb-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">{lines.map((l) => { const y = valueAt(l.rows, read, col); return <span key={l.name}><svg width="22" height="8" className="mr-1 inline" aria-hidden="true"><path d="M0 4h22" stroke={l.stroke} strokeWidth={l.w ?? 2} strokeDasharray={l.dash} /></svg>{l.name} <b>{y === null ? '–' : fmt(y, f.digits)}</b> {f.unit}</span>; })}<span className="ml-auto text-mute">{t('sim.after', { n: clock(read * 60) })}</span></figcaption>
      <svg ref={box} viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={`${t('fig.' + id)}: ${lines.map((l) => l.name).join(', ')}`} onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setAt(Math.min(end, Math.max(0, ((((e.clientX - r.left) / r.width) * W - L) / (W - L - R)) * end))); }} onPointerLeave={() => setAt(null)}>
        {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step).map((y) => <g key={y}><path d={`M${L} ${Y(y)}H${W - R}`} stroke="var(--line)" /><text x={L - 6} y={Y(y) + 4} textAnchor="end" fontSize="12" fill="var(--mute)">{fmt(y, step < 1 ? 1 : 0)}</text></g>)}
        {[0, 0.25, 0.5, 0.75, 1].map((q) => <text key={q} x={X(q * end)} y={H - 5} textAnchor={q === 0 ? 'start' : q === 1 ? 'end' : 'middle'} fontSize="12" fill="var(--mute)">{clock(q * end * 60)}</text>)}
        {v.marks.slice(1).map((m) => <path key={m.k} d={`M${X((m.at - v.marks[0]!.at) / 60)} ${T}V${H - B}`} stroke="var(--line)" strokeDasharray="2 3" />)}
        {lines.map((l) => <path key={l.name} d={l.rows.map((r, i) => `${i ? 'L' : 'M'}${X(r[0]!).toFixed(1)} ${Y(r[col]!).toFixed(1)}`).join('')} fill="none" stroke={l.stroke} strokeWidth={l.w ?? 2} strokeDasharray={l.dash} strokeLinejoin="round" />)}
        {at !== null && <path d={`M${X(here)} ${T}V${H - B}`} stroke="var(--ink)" />}
      </svg></figure>}
    <p className="mt-1 text-sm text-mute">{t('figHint.' + id)}</p></div>;
}
