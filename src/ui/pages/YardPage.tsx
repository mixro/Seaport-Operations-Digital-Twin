import { useState } from 'react';
import type { Box, YardView } from '@/engine/modules/yard';
import { AREA } from '@/engine/terminal/slots';
import { assetName, t } from '@/i18n';
import { YARD } from '@/seed/site';
import { V } from '@/seed/terminal';
import { command, useNum, useTwin } from '@/store/twin';
import { AlarmList } from '../components/Alarms';
import { Bar, Grid, Page, Section } from '../components/basic';
import { Diagram } from '../components/Diagram';
import { FaultPanel, PointTable, Reading } from '../components/Points';
import { Facts } from '../components/Ships';
import { boxFacts, boxPlace, numberOf, placeText, See, useBoxList, useYard } from '../components/Terminal';
import { TrendChart } from '../components/TrendChart';
import { fmt, hhmm, span, when } from '../format';

const SLOTS = YARD.bays * YARD.wide * YARD.tiers;
const USE = ['export', 'export', 'import', 'import', 'tranship', 'reefer', 'empty', 'mixed'];
const purpose = (k: number) => (AREA(k).type === 'dg' ? 'dg' : AREA(k).type === 'oog' ? 'oog' : USE[Math.floor(k / 3)]!);
/** One colour, darker when fuller. */
const shade = (f: number) => `color-mix(in oklab, var(--c1) ${Math.round(12 + Math.min(1, f) * 75)}%, var(--panel))`;

export default function YardPage() {
  const v = useYard(), [k, setK] = useState(6), [stack, setStack] = useState<[number, number] | null>(null), [ask, setAsk] = useState(''); const boxes = useBoxList({ block: k, max: 2000 });
  return <Page id="yard" title={t('page.yard')}>
    <Grid>
      <Section id="map" title={t('yard.map')} span={8} hint={t('yard.mapHint')}><YardMap v={v} pick={k} onPick={(n) => { setK(n); setStack(null); }} /></Section>
      <Section id="follow" title={t('yard.follow')} span={4} hint={t('yard.followHint')}><Follow v={v} ask={ask} setAsk={setAsk} /></Section>
      <Section id="block" title={t('yard.block', { n: YARD.block(k).id })} span={8} hint={t('yard.rowsHint')}><Block k={k} boxes={boxes} stack={stack} onStack={setStack} v={v} /></Section>
      <Section id="dig" title={t('yard.dig')} span={4} hint={t('yard.digHint')}><Dig /></Section>
      <Section id="reefer" title={t('yard.reefer')} span={6} hint={t('yard.reeferHint')}><Reefers /></Section>
      <Section id="dg" title={t('yard.dg')} span={6} hint={t('yard.dgHint')}><Danger v={v} /></Section>
      <Section id="alarms" title={t('yard.alarms')} span={6}><AlarmList system="yard" /></Section>
      <Section id="faults" title={t('yard.faults')} span={6}><FaultPanel system="yard" /></Section>
      <Section id="trend" title={t('yard.trend')} span={12}><TrendChart ids={['YRD.DENS', 'YRD.SHIFT', 'YRD.RTG']} hours={24} /></Section>
      <Section id="points" title={t('yard.points')} span={12}><PointTable ids={['YRD.TEU', 'YRD.DENS', 'YRD.PLUGS', 'YRD.RTG', 'YRD.RATE', 'YRD.SHIFT', 'YRD.RFOFF', 'YRD.RFHOT', 'YRD.LEAK']} /></Section>
    </Grid>
  </Page>;
}
function YardMap({ v, pick, onPick }: { v: YardView; pick: number; onPick: (k: number) => void }) {
  const Y = (y: number) => 410 - y, inside = v.veh.filter((q) => q.x > -100 && q.x < 845 && q.y > 45 && q.y < 415);
  return <Diagram w={960} h={370} label={t('yard.map')} minWidth={620}><g transform="translate(110 0)">
    <rect x="-110" width="960" height="370" fill="var(--sunk)" />{V.map((x) => <rect key={x} x={x - 6} y="0" width="12" height="360" fill="var(--line)" />)}<rect x="-66" y={Y(64)} width="892" height="12" fill="var(--line)" /><rect x="-66" y={Y(408)} width="892" height="12" fill="var(--line)" />
    {v.fill.map((n, k) => { const b = YARD.block(k), f = n / SLOTS, on = k === pick; return <g key={k} role="button" tabIndex={0} aria-pressed={on} aria-label={`${t('yard.block', { n: b.id })}, ${t('yard.uses.' + purpose(k))}, ${t('yard.full', { n: Math.round(f * 100) })}`} className="cursor-pointer" onClick={() => onPick(k)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(k); } }}>
      <rect x={b.x} y={Y(b.y + 17)} width={YARD.length} height="17" fill={shade(f)} stroke={on ? 'var(--accent)' : 'var(--mute)'} strokeWidth={on ? 3.5 : 0.8} /><text x={b.x + 5} y={Y(b.y + 3.5)} fontSize="13" fontWeight="700" fill={f > 0.7 ? 'var(--panel)' : 'var(--ink)'}>{b.id}</text><text x={b.x + YARD.length - 5} y={Y(b.y + 3.5)} textAnchor="end" fontSize="13" className="num" fill={f > 0.7 ? 'var(--panel)' : 'var(--ink)'}>{Math.round(f * 100)} %</text><text x={b.x + YARD.length / 2} y={Y(b.y + 3.5)} textAnchor="middle" fontSize="12" fill={f > 0.7 ? 'var(--panel)' : 'var(--ink)'}>{t('yard.uses.' + purpose(k))}</text></g>; })}
    {v.cranes.filter((c) => c.kind === 'rtg').map((c) => { const y = YARD.block(c.row * 3).y; return <g key={c.id} transform={`translate(${c.x} 0)`} pointerEvents="none"><rect x="-4.5" y={Y(y + 21.5)} width="9" height="24" fill="none" stroke={c.state === 'fault' || c.state === 'power' ? 'var(--crit)' : 'var(--c2)'} strokeWidth="2.4" /><rect x="-4" y={Y(c.y) - 1.5} width="8" height="3" fill={c.boxes.length ? 'var(--ink)' : 'var(--c2)'} /></g>; })}
    {inside.map((q) => <rect key={q.id} x="-7" y="-1.7" width="14" height="3.4" fill={q.k === 'truck' ? 'var(--c4)' : 'var(--c3)'} pointerEvents="none" transform={`translate(${q.x} ${Y(q.y)}) rotate(${(q.h * 180) / Math.PI - 90})`} />)}
  </g></Diagram>;
}
function Follow({ v, ask, setAsk }: { v: YardView; ask: string; setAsk: (s: string) => void }) {
  const digits = /\d{3,}/.exec(ask)?.[0], found = useBoxList(digits ? { digits, max: 6 } : null), k = v.track, now = useTwin((s) => s.snap?.time ?? 0), live = useBoxList(k && !k.gone ? { ids: [k.id] } : null, 2000)?.[0]; const track = (id: number) => { setAsk(''); void command('BOX-' + id, 'yard.track'); };
  return <div className="space-y-3"><button className="btn w-full" onClick={() => void command('BOX-0', 'yard.track', 'next')}>{t('yard.next')}</button>
    <input className="field w-full" type="search" value={ask} onChange={(e) => setAsk(e.target.value)} placeholder={t('yard.find')} aria-label={t('yard.find')} />{found && <ul className="divide-y divide-line">{found.map((b) => <li key={b.id} className="flex items-center gap-2 py-1"><span className="num min-w-0 flex-1 text-sm"><b className="font-medium">{numberOf(b)}</b><span className="block text-mute">{boxPlace(b, v)}</span></span><button className="btn" onClick={() => track(b.id)}>{t('yard.track')}</button></li>)}{!found.length && <li className="py-1 text-mute">{t('scene.noMatch')}</li>}</ul>}
    {k ? <div className="space-y-2"><div><p className="num text-lg font-semibold">{numberOf({ id: k.id, line: k.label.line })}</p><p className="text-sm text-mute">{t('scene.box.feet', { n: k.label.size })}, {t('scene.box.' + k.label.type).toLowerCase()}. {t('yard.goes')} {t('yard.by.' + k.label.by)}{live && !k.gone && live.out > now ? ` (${when(live.out)})` : ''}.</p></div>
      <ol className="relative ml-2 max-h-72 space-y-2 overflow-y-auto border-l-2 border-line pl-4">{k.steps.map(([at, kind, d], i) => { const last = i === k.steps.length - 1; return <li key={at + kind} className="relative text-sm"><span className={`absolute top-1 -left-[1.4rem] size-2.5 rounded-full ${last ? 'bg-accent' : 'bg-mute'}`} /><span className={last ? 'font-semibold' : ''}>{placeText(kind, d)}</span><span className="num block text-mute">{when(at)}{i ? ` (${span(at - k.steps[i - 1]![0])})` : ''}</span></li>; })}</ol>
      <div className="flex flex-wrap gap-1.5">{!k.gone && live && <See id={live.at[0] === 'ship' ? (v.ships.find((w) => w.call === live.at[1])?.ship ?? 'BOX-' + k.id) : 'BOX-' + k.id} />}<button className="btn" onClick={() => void command('BOX-' + k.id, 'yard.track', 'stop')}>{t('yard.end')}</button></div></div> : <p className="text-mute">{t('yard.noTrack')}</p>}</div>;
}
function Block({ k, boxes, stack, onStack, v }: { k: number; boxes: Box[] | null; stack: [number, number] | null; onStack: (s: [number, number]) => void; v: YardView }) {
  const high = new Map<string, Box[]>(); for (const b of boxes ?? []) { const [, , bay, row] = b.at as ['yard', number, number, number, number]; for (const q of b.size === 40 ? [bay, bay + 1] : [bay]) { const key = q + '.' + row, l = high.get(key) ?? []; l.push(b); high.set(key, l); } }
  const list = stack ? (high.get(stack.join('.')) ?? []).sort((a, b) => (b.at[4] as number) - (a.at[4] as number)) : [];
  return <div className="space-y-3"><p className="num text-sm"><b className="font-medium">{t('yard.uses.' + purpose(k))}</b>, {t('yard.full', { n: Math.round((v.fill[k]! / SLOTS) * 100) })}</p>
    <Diagram w={820} h={170} label={t('yard.block', { n: YARD.block(k).id })} minWidth={620}>{Array.from({ length: YARD.wide }, (_, row) => <text key={row} x="12" y={row * 24 + 20} fontSize="13" fill="var(--mute)" className="num">{YARD.wide - row}</text>)}{Array.from({ length: YARD.bays }, (_, bay) => bay % 2 === 0 && <text key={bay} x={30 + bay * 23 + 23} y="164" fontSize="12" textAnchor="middle" fill="var(--mute)" className="num">{bay + 1}</text>)}
      {Array.from({ length: YARD.bays * YARD.wide }, (_, i) => { const bay = i % YARD.bays, r = Math.floor(i / YARD.bays), row = YARD.wide - 1 - r, l = high.get(bay + '.' + row) ?? [], on = stack?.[0] === bay && stack[1] === row, low = l.some((b) => b.size === 40 && b.at[2] === bay); return <g key={i} className="cursor-pointer" onClick={() => onStack([bay, row])}><rect x={30 + bay * 23} y={r * 24 + 4} width={low ? 23.5 : 21} height="21" fill={l.length ? shade(l.length / YARD.tiers) : 'var(--panel)'} stroke={on ? 'var(--accent)' : 'var(--line)'} strokeWidth={on ? 3 : 0.7} />{l.length > 0 && <text x={30 + bay * 23 + 10.5} y={r * 24 + 19} textAnchor="middle" fontSize="12" fill={l.length > 3 ? 'var(--panel)' : 'var(--ink)'} className="num" pointerEvents="none">{l.length}</text>}</g>; })}
    </Diagram>
    {stack && <div><h3 className="num mb-1 font-semibold">{t('yard.stack', { bay: stack[0] + 1, row: stack[1] + 1 })}</h3>{list.length ? <ul className="grid gap-3 sm:grid-cols-2">{list.map((b) => <li key={b.id} className="rounded-md bg-sunk p-3"><p className="num font-semibold">{numberOf(b)}</p><Facts rows={boxFacts(b, v)} /><div className="mt-2 flex flex-wrap gap-1.5"><See id={'BOX-' + b.id} /><button className="btn" onClick={() => void command('BOX-' + b.id, 'yard.track')}>{t('yard.track')}</button></div></li>)}</ul> : <p className="text-mute">{t('yard.empty')}</p>}</div>}</div>;
}
function Dig() {
  const d = useNum('YRD.DENS'), s = useNum('YRD.SHIFT'), r = useNum('YRD.RTG'); const row = (id: string, k: string, f: number, warn = 2) => <div key={id}><div className="flex justify-between gap-3 text-sm"><span>{k}</span><Reading id={id} /></div><Bar f={f} tone={f > warn ? 'warn' : 'ok'} /></div>;
  return <div className="space-y-3">{row('YRD.DENS', t('point.yardDensity'), d / 100, 0.8)}{row('YRD.SHIFT', t('point.shifts'), s / 100)}{row('YRD.RTG', t('point.rtgBusy'), r / 100, 0.9)}<div className="flex justify-between gap-3 text-sm"><span>{t('point.rtgMoves')}</span><Reading id="YRD.RATE" /></div></div>;
}
function Reefers() {
  const list = useBoxList({ want: 'reefer', max: 900 }), now = useTwin((s) => s.snap?.time ?? 0), off = (list ?? []).filter((b) => (b.off ?? 0) > 600), hot = off.filter((b) => b.hot).length, worst = [...off].sort((a, b) => b.temp! - b.set! - (a.temp! - a.set!)).slice(0, 6);
  return <div className="space-y-2"><div className="grid grid-cols-3 gap-2 text-center">{([['plugged', (list?.length ?? 0) - off.length, ''], ['off', off.length, off.length ? 'text-warn' : ''], ['hot', hot, hot ? 'text-crit' : '']] as const).map(([k, n, c]) => <div key={k} className="rounded-md bg-sunk p-2"><p className={`num text-lg font-semibold ${c}`}>{fmt(n)}</p><p className="text-sm text-mute">{t('yard.' + k)}</p></div>)}</div>
    {worst.length ? <><h3 className="font-semibold">{t('yard.worst')}</h3><ul className="num divide-y divide-line text-sm">{worst.map((b) => <li key={b.id} className="flex flex-wrap justify-between gap-x-3 py-1.5"><span>{numberOf(b)}</span><span>{t('yard.set')} {fmt(b.set!, 0)} °C, {t('yard.now')} <b className={b.hot ? 'text-crit' : 'text-warn'}>{fmt(b.temp!, 1)} °C</b> <span className="text-mute">({span(b.off ?? 0)})</span></span></li>)}</ul></> : <p className="text-mute">{t('yard.none')}</p>}<p className="sr-only">{hhmm(now)}</p></div>;
}
function Danger({ v }: { v: YardView }) {
  const list = useBoxList({ want: 'dg', max: 500 }) ?? [], by = new Map<string, number>(); for (const b of list) by.set(b.cls!, (by.get(b.cls!) ?? 0) + 1); const l = v.leak;
  return <div className="space-y-3"><ul className="flex flex-wrap gap-1.5">{[...by].sort().map(([c, n]) => <li key={c} className="num rounded-md bg-sunk px-3 py-1.5 text-sm">{t('yard.class', { n: c })}: <b>{n}</b></li>)}</ul>
    <div className={`rounded-md p-3 ${l && !l.done ? 'bg-crit-soft' : 'bg-sunk'}`}><p className={l && !l.done ? 'font-semibold text-crit' : ''}>{t(!l ? 'yard.leakNone' : l.done ? 'yard.leakDone' : l.team ? 'yard.leakTeam' : 'yard.leakOn')}</p>{l && !l.done && !l.team && <button className="btn mt-2" onClick={() => void command('BLK-H1', 'yard.leak')}>{t('yard.team')}</button>}</div><p className="text-sm text-mute">{assetName('BLK-H1')}</p></div>;
}
