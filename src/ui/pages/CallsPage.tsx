import { scrolls } from '@/ui/scrolls';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { CallRow } from '@/engine/modules/calls';
import { STEPS } from '@/engine/marine/types';
import { assetName, t } from '@/i18n';
import { SHIP_TYPES } from '@/seed/ships';
import { BERTHS } from '@/seed/site';
import { PARAMS } from '@/seed/params';
import { command, useTwin } from '@/store/twin';
import { Bar, Grid, Page, Section, Seg } from '../components/basic';
import { Why } from '../components/Alarms';
import { Facts, In3D, kindName, statusOf, useCalls, waitText } from '../components/Ships';
import { dayName, fmt, hhmm, span, when } from '../format';

const LANES = [{ id: 'CT', h: 200 }, { id: 'MP', h: 44 }, { id: 'CRUISE', h: 44 }, { id: 'BULK', h: 44 }, { id: 'JETTY', h: 44 }];
export const TONE: Record<string, string> = { large: 'var(--c7)', medium: 'var(--c1)', feeder: 'var(--c3)', bulk: 'var(--c8)', tanker: 'var(--c5)', car: 'var(--c4)', general: 'var(--c6)', cruise: 'var(--c2)' };
export default function CallsPage() {
  const v = useCalls(), now = useTwin((s) => s.snap!.time); const [pick, setPick] = useState<string | null>(null), [days, setDays] = useState<'2' | '5' | '14'>(() => (matchMedia('(min-width: 640px)').matches ? '5' : '2'));
  const c = v.calls.find((x) => x.id === pick) ?? v.calls.find((x) => ['channel', 'turning', 'berthing', 'inbound', 'anchor'].includes(x.status)) ?? v.calls[0];
  const list = v.calls.filter((x) => x.status !== 'departed' && x.eta < now + 36 * 3600).sort((a, b) => a.start - b.start);
  return <Page id="calls" title={t('page.calls')}>
    <Grid>
      <Section id="plan" title={t('calls.plan')} span={12} hint={t('calls.planHint')} tools={<Seg label={t('calls.range')} value={days} onChange={setDays} options={(['2', '5', '14'] as const).map((d) => ({ v: d, text: t('calls.days', { n: d }) }))} />}><Plan calls={v.calls} now={now} days={Number(days)} pick={c?.id} onPick={setPick} /></Section>
      <Section id="call" title={c ? assetName(c.ship) : t('calls.times')} span={7}>{c ? <Detail c={c} now={now} /> : <p>{t('calls.choose')}</p>}</Section>
      <Section id="delays" title={t('calls.delays')} span={5} hint={t('calls.delaysHint')}><Delays calls={v.calls} log={v.log} /></Section>
      <Section id="ships" title={t('calls.list')} span={12}><div className="overflow-x-auto" ref={scrolls}><table className="w-full text-sm"><thead><tr className="text-mute">{['asset', 'type'].map((k) => <th key={k} className={`cell font-medium ${k === 'type' ? 'max-md:hidden' : ''}`}>{t(k === 'asset' ? 'common.name' : 'ship.type')}</th>)}<th className="cell font-medium">{t('ship.status_')}</th><th className="cell font-medium max-sm:hidden">{t('ship.berth')}</th><th className="cell font-medium">{t('calls.steps.berth')}</th><th className="cell font-medium max-sm:hidden">{t('calls.steps.depart')}</th></tr></thead>
        <tbody>{list.map((x) => <tr key={x.id} className={x.id === c?.id ? 'bg-accent-soft' : ''}><td className="cell"><button className="cursor-pointer rounded text-left font-medium text-accent underline underline-offset-2" onClick={() => { setPick(x.id); document.getElementById('call')?.scrollIntoView({ block: 'nearest' }); }}>{assetName(x.ship)}</button></td><td className="cell max-md:hidden">{kindName(x.kind)}</td><td className="cell">{statusOf(x)}{x.wait && <span className="block text-warn">{waitText(x)}</span>}</td><td className="cell max-sm:hidden">{assetName(x.berth)}</td><td className="cell num">{when(x.start)}</td><td className="cell num max-sm:hidden">{when(x.end)}</td></tr>)}</tbody></table></div></Section>
    </Grid>
  </Page>;
}
export function Plan({ calls, now, days, pick, onPick }: { calls: CallRow[]; now: number; days: number; pick?: string; onPick: (id: string) => void }) {
  const svg = useRef<SVGSVGElement>(null), box = useRef<HTMLDivElement>(null), [drag, setDrag] = useState<{ id: string; dx: number; dy: number; x: number; y: number } | null>(null); const [W, setW] = useState(1000);
  useEffect(() => { const o = new ResizeObserver(([e]) => setW(Math.max(320, Math.round(e!.contentRect.width)))); o.observe(box.current!); return () => o.disconnect(); }, []);
  const left = W < 600 ? 58 : 128, from = Math.floor((now - (days > 3 ? 12 : 4) * 3600) / 3600) * 3600, k = (W - left - 6) / (days * 86400), X = (time: number) => left + (time - from) * k; let y = 34; const lanes = LANES.map((l) => { const o = { ...l, y, b: BERTHS.find((b) => b.id === l.id)! }; y += l.h + 6; return o; }); const H = y + 4;
  const local0 = Math.ceil((from + PARAMS.localOffset) / 86400) * 86400 - PARAMS.localOffset, marks = Array.from({ length: days * 4 + 2 }, (_, i) => local0 - 86400 + i * 21600).filter((m) => m > from && X(m) < W - 4);
  const place = (c: CallRow) => { const l = lanes.find((q) => q.id === c.berth)!, L = SHIP_TYPES[c.kind].L, one = c.berth !== 'CT'; return { x: X(c.start), w: Math.max(4, (c.end - c.start) * k), y: one ? l.y + 4 : l.y + ((c.x - L / 2) / 800) * l.h, h: one ? l.h - 8 : (L / 800) * l.h }; };
  const pt = (e: PointerEvent) => { const m = svg.current!.getScreenCTM()!; return { x: (e.clientX - m.e) / m.a, y: (e.clientY - m.f) / m.d }; };
  const end = (e: PointerEvent, c: CallRow) => { const d = drag; setDrag(null); if (!d || d.id !== c.id) return; const p = pt(e), dx = p.x - d.x, dy = p.y - d.y; if (Math.hypot(dx, dy) < 5 || !c.planned) return; void command(c.ship, 'calls.move', { start: Math.round((c.start + dx / k) / 900) * 900, x: c.berth === 'CT' ? Math.round((c.x + (dy / 200) * 800) / 5) * 5 : c.x }); };
  return <div ref={box}><svg ref={svg} viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block max-w-full select-none" role="group" aria-label={t('calls.plan')}>
    {lanes.map((l) => <g key={l.id}><rect x={left} y={l.y} width={W - left - 6} height={l.h} fill="var(--sunk)" /><text x="0" y={l.y + (l.id === 'CT' ? 16 : l.h / 2 + 5)} fontSize={W < 600 ? 11 : 13} fill="var(--ink)">{W < 600 ? t('short.berth.' + l.id) : assetName(l.id)}</text>{l.id === 'CT' && [0, 200, 400, 600, 800].map((m) => <g key={m}><path d={`M${left} ${l.y + (m / 800) * l.h}H${W - 6}`} stroke="var(--line)" /><text x={left - 4} y={l.y + (m / 800) * l.h + (m ? 4 : 10)} textAnchor="end" fontSize="11" fill="var(--mute)">{W < 600 && !m ? '' : m}</text></g>)}</g>)}
    {marks.map((m) => { const mid = (m + PARAMS.localOffset) % 86400 === 0; if (days > 7 && !mid) return null; const day = 86400 * k; return <g key={m}><path d={`M${X(m)} ${mid ? 14 : 24}V${H - 8}`} stroke="var(--line)" strokeWidth={mid ? 2 : 1} />{mid && (day > 62 || (m - local0) % 172800 === 0) && <text x={X(m) + 4} y="13" fontSize="12" fill="var(--ink)">{days > 7 ? dayName(m).split(' ').slice(1).join(' ') : dayName(m)}</text>}{day > 170 && <text x={X(m) + 3} y="29" fontSize="11" fill="var(--mute)">{hhmm(m)}</text>}</g>; })}
    <svg x={left} y="0" width={W - left - 6} height={H} viewBox={`${left} 0 ${W - left - 6} ${H}`}>
      {calls.filter((c) => X(c.end) > left && X(c.start) < W).map((c) => { const p = place(c), on = c.id === pick, d = drag?.id === c.id ? drag : null, wait = c.start - 5400 > c.eta + 1800 && c.planned; return <g key={c.id}>
        {on && wait && <path d={`M${X(c.eta + 5400)} ${p.y + p.h / 2}H${p.x}`} stroke="var(--warn)" strokeWidth="2" strokeDasharray="4 3" />}
        <g role="button" tabIndex={0} aria-label={`${assetName(c.ship)}, ${assetName(c.berth)}, ${when(c.start)}`} transform={d ? `translate(${d.dx} ${c.berth === 'CT' ? d.dy : 0})` : undefined} style={{ cursor: c.planned ? 'grab' : 'pointer', touchAction: on && c.planned ? 'none' : 'pan-x pan-y' }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(c.id); } }}
          onPointerDown={(e) => { onPick(c.id); if (!c.planned) return; e.currentTarget.setPointerCapture(e.pointerId); const q = pt(e); setDrag({ id: c.id, dx: 0, dy: 0, ...q }); }} onPointerMove={(e) => { if (drag?.id === c.id) { const q = pt(e); setDrag({ ...drag, dx: q.x - drag.x, dy: q.y - drag.y }); } }} onPointerUp={(e) => end(e, c)} onPointerCancel={() => setDrag(null)}>
          <rect x={p.x} y={p.y} width={p.w} height={p.h} rx="3" fill={TONE[c.kind]} opacity={c.planned ? 0.55 : 0.92} stroke={on ? 'var(--ink)' : TONE[c.kind]} strokeWidth={on ? 2.5 : 1} />{!c.planned && c.progress > 0 && <rect x={p.x} y={p.y + p.h - 4} width={p.w * c.progress} height="4" fill="var(--ink)" opacity=".55" />}
          {p.w > 46 && <text x={Math.max(p.x, left) + 5} y={p.y + Math.min(p.h / 2 + 4, 20)} fontSize="12" fontWeight="600" fill="var(--on)" pointerEvents="none" style={{ ['--on' as string]: c.planned ? 'var(--ink)' : 'var(--accent-ink)' }}>{fit(assetName(c.ship), (p.w - Math.max(0, left - p.x) - 8) / 6.6)}{c.pin ? ' ●' : ''}</text>}
        </g></g>; })}
      <path d={`M${X(now)} 20V${H - 6}`} stroke="var(--crit)" strokeWidth="2" /></svg>
  </svg></div>;
}
const fit = (s: string, n: number) => (s.length <= n ? s : n < 4 ? '' : s.slice(0, Math.floor(n) - 1) + '…');
function Detail({ c, now }: { c: CallRow; now: number }) {
  const [why, setWhy] = useState(false); const mv = (dh: number, dx: number) => void command(c.ship, 'calls.move', { start: c.start + dh * 3600, x: c.x + dx }); const late = Math.max(c.start, c.times.berth.a ?? 0) - (c.due + 5400);
  return <div className="space-y-3">
    <p>{kindName(c.kind)}, {assetName(c.berth)}. <b>{statusOf(c)}</b>{c.wait && <>. <span className="text-warn">{t('ship.wait')}: {waitText(c).toLowerCase()}</span></>}. <span className={late > 3600 ? 'text-warn' : 'text-mute'}>{late > 1800 ? t('calls.late', { t: span(late) }) : t('calls.onTime')}</span></p>
    <div className="overflow-x-auto" ref={scrolls}><table className="num w-full text-sm" aria-label={t('calls.times')}><thead><tr className="text-mute"><th className="cell max-sm:px-1 font-medium" />{(['e', 'r', 'p', 'a'] as const).map((k) => <th key={k} className="cell max-sm:px-1 font-medium">{t('calls.kinds.' + k)}</th>)}</tr></thead><tbody>{STEPS.map((s) => <tr key={s}><td className="cell max-sm:px-1">{t('calls.steps.' + s)}</td>{(['e', 'r', 'p', 'a'] as const).map((k) => { const x = c.times[s][k]; return <td key={k} className={`cell max-sm:px-1 whitespace-nowrap ${k === 'a' ? 'font-semibold' : ''}`}>{x ? <><span className="max-sm:hidden">{dayName(x).split(' ')[0]} </span>{hhmm(x)}</> : '–'}</td>; })}</tr>)}</tbody></table></div><p className="text-sm text-mute">{t('calls.timesHint')}</p>
    <div className="flex flex-wrap gap-1.5"><In3D id={c.ship} moving={!['announced', 'anchor', 'alongside', 'working', 'complete', 'departed'].includes(c.status)} />{c.event > 0 && <button className="btn" onClick={() => setWhy(true)}>{t('common.why')}</button>}{!['departed', 'outbound'].includes(c.status) && <button className="btn" aria-pressed={c.hold} onClick={() => void command(c.ship, 'calls.hold', !c.hold)}>{t(c.hold ? 'calls.release' : 'calls.hold')}</button>}{c.status === 'working' && <button className="btn" onClick={() => void command(c.ship, 'calls.work', c.wait === 'hold')}>{t(c.wait === 'hold' ? 'calls.go' : 'calls.stop')}</button>}</div>
    {c.planned ? <div className="space-y-2 rounded-md bg-sunk p-3"><b className="text-sm">{t('calls.move')}</b><div className="flex flex-wrap gap-1.5">{[-6, -1].map((h) => <button key={h} className="btn" onClick={() => mv(h, 0)}>{t('calls.earlier', { n: -h })}</button>)}{[1, 6].map((h) => <button key={h} className="btn" onClick={() => mv(h, 0)}>{t('calls.later', { n: h })}</button>)}{c.berth === 'CT' && <><button className="btn" onClick={() => mv(0, -25)}>{t('calls.west')}</button><button className="btn" onClick={() => mv(0, 25)}>{t('calls.east')}</button></>}{c.pin && <button className="btn btn-on" onClick={() => void command(c.ship, 'calls.unpin')}>{t('calls.pin')}: {t('calls.unpin').toLowerCase()}</button>}</div>
      {c.status === 'announced' && c.eta > now && <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5 size-4 accent-(--accent)" checked={c.jit} onChange={(e) => void command(c.ship, 'calls.jit', e.target.checked)} /><span>{t('calls.jit')}<span className="block text-mute">{t('calls.jitHint')}{c.saved > 0 && <b className="text-ink"> {t('calls.saved', { n: fmt(c.saved, 1) })}</b>}</span></span></label>}</div> : <p className="text-sm text-mute">{t('calls.locked')}</p>}
    {why && <Why id={c.event} onClose={() => setWhy(false)} />}
  </div>;
}
export function Delays({ calls, log }: { calls: CallRow[]; log: { departed: number; late: number; waited: Record<string, number | undefined> } }) {
  const sum: Record<string, number> = {}; for (const [k, s] of Object.entries(log.waited)) sum[k] = s ?? 0; for (const c of calls) if (c.status !== 'departed') for (const [k, s] of Object.entries(c.waited)) sum[k] = (sum[k] ?? 0) + (s ?? 0);
  const rows = Object.entries(sum).filter((r) => r[1] >= 60).sort((a, b) => b[1] - a[1]), top = rows[0]?.[1] ?? 1;
  return <div className="space-y-3">{rows.length ? <ul className="space-y-2">{rows.map(([k, s]) => <li key={k}><div className="num mb-1 flex justify-between text-sm"><span>{t('ship.reason.' + k)}</span><b>{fmt(s / 3600, 1)} h</b></div><Bar f={(s / top) * 0.79} tone="ok" /></li>)}</ul> : <p className="text-mute">{t('calls.noDelay')}</p>}<Facts rows={[[t('calls.departed'), fmt(log.departed)], [t('calls.lateCount'), fmt(log.late)]]} /></div>;
}
