import { scrolls } from '@/ui/scrolls';
import { useState, type ReactNode } from 'react';
import type { PowerView } from '@/engine/modules/power';
import type { YardView } from '@/engine/modules/yard';
import { assetName, t } from '@/i18n';
import { BASE, CABLES, CLASSES, HOTEL, POWER as P, SHORE, SHORE_NEEDS, SHORE_STEPS, SHORE_TIME, SS, type LoadClass, type ShoreId, type SubId } from '@/seed/power';
import { command, useTwin, useView } from '@/store/twin';
import { AlarmList } from '../components/Alarms';
import { Bar, Grid, Page, Section, Seg } from '../components/basic';
import { FaultPanel, PointTable, Reading } from '../components/Points';
import { Facts, useCalls } from '../components/Ships';
import { Tile } from '../components/Terminal';
import { OneLine } from '../components/OneLine';
import { TrendChart } from '../components/TrendChart';
import { fmt } from '../format';

const SP = Object.keys(SHORE) as ShoreId[];
const TILES = ['PWR.SOURCE', 'PWR.LOAD', 'PWR.GRID', 'PWR.HZ', 'PWR.SOLAR', 'PWR.BATT'];
export const usePower = () => useView<PowerView>('power')!;
const Check = ({ ok, children }: { ok: boolean; children: ReactNode }) => <li className="flex gap-2"><span aria-hidden="true" className={ok ? 'text-ok' : 'text-crit'}>{ok ? '✓' : '✕'}</span><span className={ok ? '' : 'font-medium'}>{children}<span className="sr-only">: {t(ok ? 'common.yes' : 'common.no')}</span></span></li>;

export default function PowerPage() {
  const v = usePower();
  return <Page id="power" title={t('page.power')}>
    <Grid>
      <Section id="line" title={t('pwr.line')} span={12} hint={t('pwr.lineHint')}>
        <dl className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">{TILES.map((id) => <div key={id} className="rounded-md bg-sunk px-3 py-2"><dt className="text-sm text-mute">{t('point.' + { 'PWR.SOURCE': 'source', 'PWR.LOAD': 'totalLoad', 'PWR.GRID': 'gridPower', 'PWR.HZ': 'frequency', 'PWR.SOLAR': 'solarPower', 'PWR.BATT': 'battery' }[id])}</dt><dd><Reading id={id} /></dd></div>)}</dl>
        <OneLine v={v} />
      </Section>
      <Section id="ctrl" title={t('pwr.ctrl')} span={4}><Controls v={v} /></Section>
      <Section id="gen" title={t('pwr.gen')} span={4} hint={t('pwr.genHint')}><Gens v={v} /></Section>
      <Section id="ring" title={t('pwr.ring')} span={4} hint={t('pwr.ringHint')}><Ring v={v} /></Section>
      {SP.map((id) => <Section key={id} id={id} title={assetName(id)} span={6} hint={id === 'SP-C' ? t('pwr.shoreHint') : undefined}><ShorePanel key={id} id={id} v={v} /></Section>)}
      <Section id="cranes" title={t('pwr.cranes')} span={7} hint={t('pwr.cranesHint')}><CranePower v={v} /></Section>
      <Section id="compare" title={t('pwr.compare')} span={5} hint={t('pwr.compareHint')}><Compare v={v} /></Section>
      <Section id="classes" title={t('pwr.classes')} span={7} hint={t('pwr.classesHint')}><Classes v={v} /></Section>
      <Section id="rescue" title={t('pwr.rescue')} span={5} hint={t('pwr.rescueHint')}><Rescue v={v} /></Section>
      <Section id="quality" title={t('pwr.quality')} span={4} hint={t('pwr.qualityHint')}><Quality v={v} /></Section>
      <Section id="energy" title={t('pwr.energy')} span={4} hint={t('pwr.energyHint')}><Energy v={v} /></Section>
      <Section id="protect" title={t('pwr.protect')} span={4}><ol className="list-decimal space-y-2 pl-5">{[1, 2, 3, 4].map((n) => <li key={n}>{t('pwr.p' + n)}</li>)}</ol></Section>
      <Section id="alarms" title={t('pwr.alarms')} span={6}><AlarmList system="power" /></Section>
      <Section id="faults" title={t('pwr.faults')} span={6}><FaultPanel system="power" /></Section>
      <Section id="trend" title={t('pwr.trend')} span={12}><TrendChart ids={['PWR.LOAD', 'PWR.GRID', 'PWR.SOLAR', 'TX-1.LOAD', 'TX-2.LOAD', 'PWR.SOC']} hours={12} /></Section>
      <Section id="points" title={t('pwr.points')} span={12}><PointTable ids={['PWR.SOURCE', 'PWR.LOAD', 'PWR.GRID', 'PWR.HZ', 'PWR.PF', 'PWR.THD', 'PWR.VA', 'PWR.VB', 'PWR.LOSS', 'PWR.BACK', 'PWR.CRANES', 'PWR.OFF', 'PWR.RING', 'PWR.BATT', 'PWR.SOC', 'PWR.UPS', 'PWR.SOLAR', 'PWR.GEN', 'PWR.FUEL', 'TX-1.LOAD', 'TX-2.LOAD', 'GEN-1.STATE', 'GEN-2.STATE', 'GEN-3.STATE', ...SS.flatMap((id) => [`${id}.KV`, `${id}.MW`]), ...SP.flatMap((id) => [`${id}.STATE`, `${id}.MW`])]} /></Section>
    </Grid>
  </Page>;
}
const onOff = [{ v: 'on' as const, text: t('pwr.on') }, { v: 'off' as const, text: t('pwr.off') }];
const Line = ({ k, children }: { k: string; children: ReactNode }) => <div className="flex flex-wrap items-center gap-2"><span className="mr-auto">{k}</span>{children}</div>;
function Controls({ v }: { v: PowerView }) {
  const [lim, setLim] = useState<string | null>(null), b = v.battery;
  return <div className="space-y-3">
    <Line k={t('pwr.gear')}><Seg label={t('pwr.gear')} value={v.auto ? 'auto' : 'manual'} options={[{ v: 'auto', text: t('common.auto') }, { v: 'manual', text: t('common.manual') }]} onChange={(x) => void command('SS-M', 'power.auto', x === 'auto')} /></Line>
    <button className="btn w-full" onClick={() => void command('SS-M', 'power.normal')}>{t('pwr.normal')}</button>
    <Line k={`${t('pwr.batt')}, ${fmt(b.mw, 1)} MW`}><Seg label={t('pwr.batt')} value={b.mode} options={(['auto', 'charge', 'discharge', 'off'] as const).map((m) => ({ v: m, text: t('pwr.mode.' + m) }))} onChange={(mode) => void command('SS-M', 'power.battery', { mode })} /></Line>
    <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (lim !== null) void command('SS-M', 'power.battery', { limit: Number(lim) }); setLim(null); }}><label className="flex-1 text-sm text-mute">{t('pwr.limit')}<input className="field num block w-full" type="number" min={2} max={40} step={0.5} value={lim ?? b.limit} onChange={(e) => setLim(e.target.value)} /></label><button className="btn" disabled={lim === null}>{t('common.apply')}</button></form>
    <Line k={t('pwr.comp')}><Seg label={t('pwr.comp')} value={v.comp ? 'on' : 'off'} options={onOff} onChange={(x) => void command('SS-M', 'power.quality', { comp: x === 'on' })} /></Line>
    <Line k={t('pwr.filter')}><Seg label={t('pwr.filter')} value={v.filter ? 'on' : 'off'} options={onOff} onChange={(x) => void command('SS-M', 'power.quality', { filter: x === 'on' })} /></Line>
  </div>;
}
function Gens({ v }: { v: PowerView }) {
  const st = v.gens.map((g) => g.state), n = st.filter((x) => x === 'on').length, dead = !v.alive[0] && !v.alive[1], fuel = useTwin((s) => Number(s.snap?.points['PWR.FUEL']?.v ?? 0)), mw = v.gens.reduce((a, g) => a + g.mw, 0);
  const seq: [string, boolean][] = [['s1', dead], ['s2', dead && st.some((x) => x === 'ready' || x === 'on')], ['s3', dead && n > 0], ['s4', dead && n === st.filter((x) => x !== 'fail').length && n > 0], ['s5', dead && n > 0 && SS.every((id) => !v.fed[id] || v.on[`${id}.essential`]!)]];
  return <div className="space-y-3">
    <ul className="space-y-2">{v.gens.map((g, i) => <li key={i} className="space-y-1 rounded-md border border-line p-2"><div className="flex flex-wrap items-center gap-2"><b>{assetName(`GEN-${i + 1}`)}</b><span className={`mr-auto text-sm ${g.state === 'fail' ? 'text-crit' : g.state === 'on' ? 'text-ok' : 'text-mute'}`}>{t('gen.' + g.state)}</span><Seg label={assetName(`GEN-${i + 1}`)} value={g.mode} options={(['auto', 'on', 'off'] as const).map((m) => ({ v: m, text: t('pwr.genMode.' + m) }))} onChange={(m) => void command(`GEN-${i + 1}`, 'power.gen', m)} /></div><div className="num flex items-center gap-2 text-sm"><div className="flex-1"><Bar f={g.mw / P.gen.mw} /></div>{fmt(g.mw, 1)} / {P.gen.mw} MW</div></li>)}</ul>
    <div><b className="text-sm">{t('pwr.seq')}</b><ol className="mt-1 space-y-1 text-sm">{seq.map(([k, ok], i) => <li key={k} className={`flex gap-2 ${ok ? '' : 'text-mute'}`}><span className={ok ? 'text-ok' : ''} aria-hidden="true">{ok ? '✓' : i + 1}</span>{t('pwr.' + k)}</li>)}</ol></div>
    {mw > 0.05 && <p className="num text-sm">{t('pwr.fuel')} <b>{fmt((fuel / 100) * P.gen.tank / (mw * 1000 * P.gen.litre + 90), 0)} {t('pwr.hours')}</b></p>}
  </div>;
}
function Ring({ v }: { v: PowerView }) {
  const [show, setShow] = useState(false); const bad = v.passed.at(-1), n = bad ? CABLES.indexOf(bad as (typeof CABLES)[number]) + 1 : 0, br = v.lock[0] ?? (v.passed[0] === 'CAB-1' ? 'Q-1A' : 'Q-7B');
  const hit = useTwin((s) => s.snap?.faults.some((f) => f.type === 'cable.fault') ?? false), away = !!bad && !v.sw[`Q-${n}A`] && !v.sw[`Q-${n}B`], back = away && !!v.sw[br], all = SS.every((id) => v.fed[id]), openPoint = CABLES.flatMap((_, i) => [`Q-${i + 1}A`, `Q-${i + 1}B`]).find((q) => !v.sw[q] && !(n && q.startsWith(`Q-${n}`)) && q !== br) ?? 'Q-5B';
  const steps: [string, boolean][] = [['r1', !!bad], ['r2', away], ['r3', away], ['r4', back || (away && all)], ['r5', away && all], ['r6', false]]; const now = steps.findIndex(([, ok]) => !ok);
  return <div className="space-y-3">
    {!hit && <button className="btn btn-on w-full" onClick={() => { setShow(false); void command('SS-M', 'power.normal'); const l = ['CAB-2', 'CAB-3', 'CAB-6']; void command(l[Math.floor(performance.now()) % 3]!, 'fault.inject', { type: 'cable.fault' }); }}>{t('pwr.ringStart')}</button>}
    <ol className="space-y-1.5">{steps.map(([k, ok], i) => <li key={k} className={`flex gap-2 rounded px-2 py-1 ${hit && i === now ? 'bg-accent-soft font-medium' : ok && hit ? '' : 'text-mute'}`}><span aria-hidden="true" className={ok && hit ? 'text-ok' : ''}>{ok && hit ? '✓' : i + 1}</span><span>{t('pwr.' + k, { q: openPoint.slice(2) })}</span></li>)}</ol>
    {bad && hit && <p className="text-sm"><b>{t('pwr.ringSaw')}:</b> {[...v.passed].sort().map((c) => c.slice(4)).join(', ') || t('pwr.ringNone')}</p>}
    {hit && <div className="flex flex-wrap gap-2"><button className="btn" onClick={() => setShow(!show)} aria-expanded={show}>{t('pwr.answer')}</button><button className="btn" onClick={() => void command('*', 'fault.clear', undefined).then(() => command('SS-M', 'power.normal'))}>{t('pwr.ringRepair')}</button></div>}
    {hit && show && bad && <p role="status">{t('pwr.answerIs', { asset: assetName(bad) })}</p>}
  </div>;
}
function ShorePanel({ id, v }: { id: ShoreId; v: PowerView }) {
  const h = v.shore[id], q = SHORE[id], calls = useCalls().calls, c = calls.find((x) => x.id === h.call), time = useTwin((s) => s.snap?.time ?? 0), ship = c ? v.ships[c.id] : undefined, live = h.done.close, src = v.fed[q.sub] && v.fed[q.sub] !== 'G' && v.on[`${q.sub}.normal`];
  const next = SHORE_STEPS.find((k) => !h.done[k]);
  const Node = ({ x, w, title, sub, on }: { x: number; w: number; title: string; sub: string; on: boolean }) => <g transform={`translate(${x} 26)`}><rect width={w} height="54" rx="5" fill="var(--panel)" stroke={on ? 'var(--accent)' : 'var(--dead)'} strokeWidth="2" /><text x={w / 2} y="22" textAnchor="middle" fontSize="13" fontWeight="600" fill="var(--ink)">{title}</text><text x={w / 2} y="41" textAnchor="middle" fontSize="13" fill="var(--mute)" className="num">{sub}</text></g>;
  const wire = (x: number, w: number, on: boolean) => <path d={`M${x} 53H${x + w}`} stroke={on ? 'var(--pipe)' : 'var(--dead)'} strokeWidth="4" fill="none" className={on && h.kw > 0 ? 'flow' : ''} strokeDasharray={on ? undefined : '3 5'} />;
  return <div className="space-y-3">
    <div className="flex flex-wrap items-center gap-2"><div className="mr-auto"><b>{c ? assetName(c.ship) : t('pwr.noShip')}</b>{ship && <span className={`block text-sm ${ship === 'dark' ? 'text-crit' : ship === 'shore' ? 'text-ok' : 'text-mute'}`}>{t(ship === 'shore' ? 'pwr.onShore' : ship === 'dark' ? 'pwr.darkShip' : 'pwr.own')}</span>}</div>
      <Seg label={assetName(id)} value={h.auto ? 'auto' : 'manual'} options={[{ v: 'auto', text: t('common.auto') }, { v: 'manual', text: t('common.manual') }]} onChange={(x) => void command(id, 'power.shore', x)} />
      {h.stop ? <button className="btn border-crit text-crit" onClick={() => void command(id, 'power.shore', 'reset')}>{t('pwr.reset')}</button> : <button className="btn border-crit text-crit" onClick={() => void command(id, 'power.shore', 'stop')}>{t('pwr.stop')}</button>}</div>
    <div className="noscroll overflow-x-auto" ref={scrolls}><svg viewBox="0 0 640 100" className="block h-auto w-full min-w-[520px]" role="img" aria-label={`${assetName(id)}: ${t(live ? 'pwr.closed' : 'pwr.open')}`}>
      <Node x={2} w={106} title={assetName(q.sub)} sub="11 kV" on={!!src} />{wire(108, 18, !!src)}<Node x={126} w={140} title={t('pwr.conv')} sub={t('pwr.hz')} on={!!h.done.converter} />{wire(266, 14, !!h.done.converter)}<Node x={280} w={142} title={t('pwr.iso')} sub={`${q.kv} kV, ${q.mva} MVA`} on={!!h.done.converter} />
      {wire(422, 20, !!h.done.converter)}<rect x="442" y="41" width="24" height="24" rx="3" fill={live ? 'var(--accent)' : 'var(--panel)'} stroke="var(--ink)" strokeWidth="2" /><text x="454" y="34" textAnchor="middle" fontSize="13" fill="var(--ink)">{t(live ? 'pwr.closed' : 'pwr.open')}</text>{h.done.cable ? wire(466, 60, !!live) : <path d="M526 53q-14 26 -28 26" stroke="var(--dead)" strokeWidth="3" fill="none" />}<text x="496" y="88" textAnchor="middle" fontSize="13" fill="var(--mute)">{t('pwr.cables', { n: q.cables })}</text>
      <Node x={526} w={112} title={t('pwr.ship')} sub={`${fmt(h.kw / 1000, 1)} MW`} on={!!live} /></svg></div>
    {h.doing && <div role="status"><p className="num mb-1 text-sm">{h.doing === 'leave' ? t('pwr.leaving') : t('pwr.doing', { step: t('pwr.steps.' + h.doing), n: Math.max(0, SHORE_TIME[h.doing] - (time - h.at)) })}</p>{h.doing !== 'leave' && <Bar f={Math.min(0.79, (0.79 * (time - h.at)) / SHORE_TIME[h.doing])} tone="ok" />}</div>}
    <div className="grid gap-3 sm:grid-cols-2"><ol className="space-y-1.5">{SHORE_STEPS.map((k, i) => <li key={k}><button className={`btn w-full justify-start ${h.done[k] ? 'border-ok' : ''} ${!h.auto && k === next && c ? 'btn-on' : ''}`} disabled={h.auto || !!h.done[k] || !c} onClick={() => void command(id, 'power.shore', k)}><span className={`w-4 ${h.done[k] ? 'text-ok' : ''}`} aria-hidden="true">{h.done[k] ? '✓' : i + 1}</span>{t('pwr.steps.' + k)}</button></li>)}<li><button className="btn w-full" disabled={h.auto || !c || !Object.values(h.done).some(Boolean)} onClick={() => void command(id, 'power.shore', 'leave')}>{t('pwr.leave')}</button></li></ol>
      <div><p className="mb-1 font-medium">{t('pwr.cond')}</p><ul className="space-y-1 text-sm">{SHORE_NEEDS.map((k) => <Check key={k} ok={h.needs[k]}>{t('need.' + k)}</Check>)}</ul></div></div>
  </div>;
}
function Rescue({ v }: { v: PowerView }) {
  const y = useView<YardView>('yard')!, l = y.cranes.filter((c) => c.kind === 'sts' && c.state === 'power');
  return <div className="space-y-2">{v.rescue && <p role="status">{t('pwr.rescueNow', { asset: assetName(v.rescue) })}</p>}{l.length ? <div className="flex flex-wrap gap-2">{l.map((c) => <button key={c.id} className="btn" onClick={() => void command(c.id, 'power.rescue')}>{t('pwr.rescueBtn', { asset: assetName(c.id) })}</button>)}</div> : !v.rescue && <p className="text-mute">{t('pwr.rescueNone')}</p>}</div>;
}
function Classes({ v }: { v: PowerView }) {
  const rows: ('nobreak' | LoadClass)[] = ['nobreak', ...CLASSES];
  return <div className="overflow-x-auto" ref={scrolls}><table className="w-full text-sm"><thead><tr className="text-mute"><th className="cell font-medium">{t('pwr.classes')}</th>{SS.map((id) => <th key={id} className="cell text-center font-medium" title={t('pwr.subs.' + id)}><span className="sr-only">{assetName(id)}</span><span aria-hidden="true">{id}</span></th>)}</tr></thead><tbody>{rows.map((k) => <tr key={k}><td className="cell"><b>{t('pwr.class.' + k)}</b><p className="text-mute max-sm:min-w-48">{t('pwr.loads.' + k)}</p></td>{SS.map((id) => { const sp = SP.find((p) => SHORE[p].sub === id), on = k === 'nobreak' ? (id === 'SS-6' ? v.ups : null) : k === 'shore' ? (sp ? !!v.shore[sp].done.close : null) : BASE[id][k] ? !!v.on[`${id}.${k}`] : null; return <td key={id} className="cell text-center">{on === null ? <span className="text-mute">·</span> : <span className={on ? 'text-ok' : k === 'shore' ? 'text-mute' : 'text-crit'} title={t(on ? 'pwr.on' : 'pwr.off')}><span aria-hidden="true">{on ? '●' : '○'}</span><span className="sr-only">{t(on ? 'pwr.on' : 'pwr.off')}</span></span>}</td>; })}</tr>)}</tbody></table></div>;
}
/** The power of crane 1 and of all six over the last three minutes. */
function CranePower({ v }: { v: PowerView }) {
  const one = v.one, six = v.six, p1 = Math.max(0, ...one), p6 = Math.max(0, ...six), top = Math.max(2000, Math.ceil(Math.max(p1, p6) / 1000) * 1000), low = Math.min(-1000, Math.floor(Math.min(0, ...one, ...six) / 1000) * 1000), W = 640, H = 220, X = (i: number) => 52 + ((i + 180 - six.length) / 179) * (W - 60), Y = (k: number) => 12 + ((top - k) / (top - low)) * (H - 40);
  const path = (l: number[]) => l.map((k, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(k).toFixed(1)}`).join(''); const ticks = []; for (let k = low; k <= top; k += (top - low) > 5000 ? 2000 : 1000) ticks.push(k);
  return <div className="space-y-3"><svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={`${t('pwr.peak1')} ${fmt(p1 / 1000, 1)} MW, ${t('pwr.peak6')} ${fmt(p6 / 1000, 1)} MW`}>{ticks.map((k) => <g key={k}><path d={`M52 ${Y(k)}H${W - 8}`} stroke={k ? 'var(--line)' : 'var(--mute)'} /><text x="46" y={Y(k) + 5} textAnchor="end" fontSize="13" fill="var(--mute)" className="num">{fmt(k / 1000)} MW</text></g>)}<path d={path(six)} fill="none" stroke="var(--c1)" strokeWidth="2.5" /><path d={path(one)} fill="none" stroke="var(--c2)" strokeWidth="2.5" strokeDasharray="7 4" />{[180, 120, 60, 0].map((s) => <text key={s} x={X(six.length - 1 - (s * 179) / 180)} y={H - 6} textAnchor={s ? (s === 180 ? 'start' : 'middle') : 'end'} fontSize="13" fill="var(--mute)" className="num">{s ? `−${s} s` : '0 s'}</text>)}</svg>
    <div className="flex flex-wrap gap-4 text-sm"><span className="flex items-center gap-2"><svg width="28" height="6" aria-hidden="true"><path d="M0 3H28" stroke="var(--c1)" strokeWidth="3" /></svg>{t('pwr.six')}</span><span className="flex items-center gap-2"><svg width="28" height="6" aria-hidden="true"><path d="M0 3H28" stroke="var(--c2)" strokeWidth="3" strokeDasharray="7 4" /></svg>{t('pwr.one')}</span></div>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4"><Tile k={t('pwr.peak1')} v={`${fmt(p1 / 1000, 1)} MW`} /><Tile k={t('pwr.sum6')} v={`${fmt((p1 * 6) / 1000, 1)} MW`} /><Tile k={t('pwr.peak6')} v={`${fmt(p6 / 1000, 1)} MW`} /><Tile k={t('pwr.backNow')} v={`${fmt(v.meter.back / 1000, 1)} MWh`} /></div></div>;
}
function Compare({ v }: { v: PowerView }) {
  const calls = useCalls().calls, kw = SP.reduce((a, id) => { const c = calls.find((x) => x.id === v.shore[id].call); return a + (c ? HOTEL[c.kind] : 0); }, 0);
  const rows: [string, string, string][] = [[t('pwr.co2'), fmt(kw * P.co2.ship), fmt(kw * P.co2.grid)], [t('pwr.noxT'), fmt((kw * P.nox.ship) / 1000), '0'], [t('pwr.cost'), fmt(kw * P.cost.ship), fmt(kw * P.cost.grid)], [t('pwr.noise'), t('pwr.noiseShip'), t('pwr.noiseShore')]];
  return <div className="space-y-3">{kw ? <table className="num w-full text-sm"><thead><tr className="text-mute"><th className="cell font-medium">{fmt(kw / 1000, 1)} MW, {t('pwr.perHour')}</th><th className="cell text-right font-medium">{t('pwr.own')}</th><th className="cell text-right font-medium">{t('pwr.onShore')}</th></tr></thead><tbody>{rows.map(([k, a, b]) => <tr key={k}><td className="cell">{k}</td><td className="cell text-right">{a}</td><td className="cell text-right font-semibold">{b}</td></tr>)}</tbody></table> : <p className="text-mute">{t('pwr.noShip')}</p>}<p className="num text-sm">{t('pwr.sofar', { mwh: fmt(v.air.shore / 1000, 1), t: fmt(v.air.saved / 1000, 1), n: fmt(v.air.nox) })}</p></div>;
}
function Quality({ v }: { v: PowerView }) {
  const live = SS.filter((id) => v.fed[id]) as SubId[], low = live.length ? Math.min(...live.map((id) => v.kv[id]!)) : 0;
  return <ul className="space-y-3">{([['pf', <Reading key="1" id="PWR.PF" />], ['thd', <Reading key="2" id="PWR.THD" />], ['drop', <b key="3" className="num">{fmt(low, 2)} kV</b>]] as const).map(([k, r]) => <li key={k}><div className="flex justify-between gap-2"><b>{t('pwr.' + k)}</b>{r}</div><p className="text-sm text-mute">{t(`pwr.${k}Text`)}</p></li>)}</ul>;
}
function Energy({ v }: { v: PowerView }) {
  const m = v.meter, r = (k: keyof typeof m): [string, string] => [t('pwr.m.' + k), `${fmt(m[k] / 1000, 1)} MWh`]; const into: [string, string][] = [r('grid'), r('solar'), r('gen'), r('batOut'), r('back')], out: [string, string][] = [r('load'), r('loss'), r('batIn')];
  return <div><Facts rows={into} /><div className="my-1 border-t-2 border-ink" /><Facts rows={out} /><p className="num mt-2 flex justify-between font-semibold"><span>{t('pwr.m.error')}</span><span>{fmt(Math.abs(v.error), 1)} kWh</span></p></div>;
}
