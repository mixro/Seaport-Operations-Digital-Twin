import { useCallback, useEffect, useMemo, useState } from 'react';
import { t } from '@/i18n';
import type { TrendData } from '@/source/TwinSource';
import { trend, useTwin } from '@/store/twin';
import { fmt, hhmm, pointDefs, pointName } from '../format';

const unitOf = (id: string) => { const d = pointDefs.get(id); return d?.unit || (d && !d.kind.startsWith('D') ? '' : 'on/off'); };
export function useTrend(ids: string[], hours: number): TrendData | null {
  const key = ids.join(',');
  const slot = useTwin((s) => (s.snap ? Math.floor(s.snap.time / 60) : 0));
  const [data, setData] = useState<TrendData | null>(null);
  useEffect(() => { let live = true; if (key && slot) void trend(key.split(','), slot * 60 - hours * 3600, slot * 60).then((d) => { if (live) setData(d); }); return () => { live = false; }; }, [key, hours, slot]);
  return data;
}
const DASH = ['', '7 4', '2 3', '10 3 2 3', '5 2', '1 4', '12 4', '3 2 8 2'];

/** One chart for each unit, so that a scale is never shared by different quantities. */
export function TrendChart({ ids, hours = 6, height = 150, limits }: { ids: string[]; hours?: number; height?: number; limits?: { y: number; text: string }[] }) {
  const data = useTrend(ids, hours);
  const groups = useMemo(() => {
    const g: { unit: string; size: number; ids: string[] }[] = [];
    // The same unit can still mean very different sizes, such as tide and visibility in metres.
    for (const id of ids) { const unit = unitOf(id), size = Math.max(1, ...(data?.v[id] ?? []).filter((x) => !Number.isNaN(x)).map(Math.abs)); const f = g.find((x) => x.unit === unit && x.size / size < 25 && size / x.size < 25); if (f) f.ids.push(id); else g.push({ unit, size, ids: [id] }); }
    return g;
  }, [ids, data]);
  if (!data || data.t.length < 2) return <p className="py-6 text-center text-sm text-mute">{t('trends.wait')}</p>;
  return <div className="space-y-3">{groups.map((g) => <One key={g.ids[0]} unit={g.unit} ids={g.ids} all={ids} data={data} height={height} limits={limits} />)}</div>;
}
function nice(lo: number, hi: number) {
  if (hi - lo < 1e-6) { if (lo === 0) hi = 1; else { lo -= 0.5; hi += 0.5; } }
  const raw = (hi - lo) / 3, p = Math.pow(10, Math.floor(Math.log10(raw))), s = [1, 2, 2.5, 5, 10].map((m) => m * p).find((x) => x >= raw)!;
  const a = Math.floor(lo / s) * s, out: number[] = [];
  for (let y = a; y < hi + s * 0.999; y += s) out.push(Math.round(y / s) * s);
  return { ticks: out, digits: Math.max(0, -Math.floor(Math.log10(s) + 1e-9)) };
}
function One({ unit, ids, all, data, height, limits }: { unit: string; ids: string[]; all: string[]; data: TrendData; height: number; limits?: { y: number; text: string }[] }) {
  const [at, setAt] = useState<number | null>(null);
  // The drawing is as wide as its box, so the text keeps its size on every screen.
  const [W, setW] = useState(640), box = useCallback((el: SVGSVGElement | null) => { if (!el) return; const o = new ResizeObserver(([e]) => { const w = Math.round(e!.contentRect.width); if (w > 0) setW(Math.max(280, w)); }); o.observe(el); return () => o.disconnect(); }, []);
  const H = height, L = 46, R = 10, T = 10, B = 22;
  const vals = ids.flatMap((id) => data.v[id] ?? []).filter((v) => !Number.isNaN(v)).concat(limits?.map((l) => l.y) ?? []);
  if (!vals.length) return null;
  const { ticks, digits } = nice(Math.min(...vals), Math.max(...vals));
  const lo = ticks[0]!, hi = ticks.at(-1)!, t0 = data.t[0]!, t1 = data.t.at(-1)!;
  const X = (x: number) => L + ((x - t0) / Math.max(1, t1 - t0)) * (W - L - R), Y = (y: number) => T + (1 - (y - lo) / (hi - lo)) * (H - T - B);
  const i = at === null ? data.t.length - 1 : at;
  const labels = [0, 0.25, 0.5, 0.75, 1].map((f) => t0 + f * (t1 - t0));
  return (
    <figure>
      <figcaption className="mb-1 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
        {ids.map((id) => { const n = all.indexOf(id); return <span key={id} className="num"><svg width="20" height="8" className="mr-1 inline" aria-hidden="true"><path d="M0 4h20" stroke={`var(--c${n + 1})`} strokeWidth="2.5" strokeDasharray={DASH[n]} /></svg>{pointName(id, all.some((x) => x !== id && pointName(x) === pointName(id)))} <b>{Number.isNaN(data.v[id]?.[i] ?? NaN) ? '–' : fmt(data.v[id]![i]!, pointDefs.get(id)?.digits ?? 1)}</b> {unit}</span>; })}
        <span className="num ml-auto text-mute">{hhmm(data.t[i] ?? t1)}</span>
      </figcaption>
      <svg ref={box} viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={ids.map((x) => pointName(x)).join(', ')}
        onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(), x = t0 + ((((e.clientX - r.left) / r.width) * W - L) / (W - L - R)) * (t1 - t0); let b = 0; data.t.forEach((q, k) => { if (Math.abs(q - x) < Math.abs(data.t[b]! - x)) b = k; }); setAt(b); }} onPointerLeave={() => setAt(null)}>
        {ticks.map((y) => <g key={y}><path d={`M${L} ${Y(y)}H${W - R}`} stroke="var(--line)" /><text x={L - 6} y={Y(y) + 4} textAnchor="end" fontSize="12" fill="var(--mute)">{fmt(y, digits)}</text></g>)}
        {labels.map((x, k) => <text key={k} x={X(x)} y={H - 5} textAnchor={k === 0 ? 'start' : k === 4 ? 'end' : 'middle'} fontSize="12" fill="var(--mute)">{hhmm(x)}</text>)}
        {limits?.map((l) => <g key={l.text}><path d={`M${L} ${Y(l.y)}H${W - R}`} stroke="var(--crit)" strokeDasharray="6 4" /><text x={L + 4} y={Y(l.y) - 4} fontSize="12" fill="var(--crit)">{l.text}</text></g>)}
        {ids.map((id) => { const n = all.indexOf(id); let d = '', pen = false; data.v[id]!.forEach((v, k) => { if (Number.isNaN(v)) { pen = false; return; } d += `${pen ? 'L' : 'M'}${X(data.t[k]!).toFixed(1)} ${Y(v).toFixed(1)}`; pen = true; }); return <path key={id} d={d} fill="none" stroke={`var(--c${n + 1})`} strokeWidth="2" strokeDasharray={DASH[n]} strokeLinejoin="round" />; })}
        {at !== null && <path d={`M${X(data.t[at] ?? t1)} ${T}V${H - B}`} stroke="var(--ink)" strokeWidth="1" />}
      </svg>
    </figure>
  );
}
export function Spark({ id, hours = 6 }: { id: string; hours?: number }) {
  const data = useTrend(useMemo(() => [id], [id]), hours);
  const v = data?.v[id]?.filter((x) => !Number.isNaN(x)) ?? [];
  if (v.length < 2) return <svg width="84" height="26" aria-hidden="true" />;
  const lo = Math.min(...v), hi = Math.max(...v), r = hi - lo || 1;
  return <svg width="84" height="26" viewBox="0 0 84 26" aria-hidden="true"><path d={v.map((y, i) => `${i ? 'L' : 'M'}${((i / (v.length - 1)) * 82 + 1).toFixed(1)} ${(24 - ((y - lo) / r) * 22).toFixed(1)}`).join('')} fill="none" stroke="var(--accent)" strokeWidth="1.8" /></svg>;
}
