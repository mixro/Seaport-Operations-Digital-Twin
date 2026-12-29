import type { ReactNode } from 'react';
import type { PowerView } from '@/engine/modules/power';
import { assetName, t } from '@/i18n';
import { CABLES, POWER as P, SHORE, SS, type ShoreId } from '@/seed/power';
import { command } from '@/store/twin';
import { fmt } from '../format';
import { Diagram, Flow } from './Diagram';

type Tone = 'pipe' | 'warn' | 'crit' | 'dead';
const X = (i: number) => 172 + i * 172, W = 92, BUS = 250, RING = 400, SP = Object.keys(SHORE) as ShoreId[];
/** The whole network from the two grid feeders to the load classes. Every line shows the state of the engine. */
export function OneLine({ v }: { v: PowerView }) {
  const g = v.gens.some((q) => q.state === 'on') && v.sw['Q-GEN']!, own = [v.alive[0]! && v.sw['Q-IN1']!, v.alive[1]! && v.sw['Q-IN2']!], liveA = v.volt[0]! > 0, liveB = v.volt[1]! > 0, tone = (gen: boolean): Tone => (gen ? 'warn' : 'pipe'), gA = g && !own[0], gB = g && !own[1];
  const busTone = (live: boolean, gen: boolean) => (live ? `var(--${tone(gen)})` : 'var(--dead)');
  const Sw = ({ id, x, y, dx = 0, dy = -16, a = 'middle' }: { id: string; x: number; y: number; dx?: number; dy?: number; a?: 'start' | 'middle' | 'end' }) => {
    const on = v.sw[id]!, trip = v.lock.includes(id), go = () => void command(id, 'power.switch', !on);
    return <g role="button" tabIndex={0} aria-label={`${assetName(id)}: ${t(trip ? 'pwr.tripped' : on ? 'pwr.closed' : 'pwr.open')}`} className="cursor-pointer" onClick={go} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }}>
      <rect x={x - 17} y={y - 17} width="34" height="34" fill="transparent" /><rect x={x - 9} y={y - 9} width="18" height="18" rx="2" fill={on ? 'var(--ink)' : 'var(--panel)'} stroke={trip ? 'var(--crit)' : 'var(--ink)'} strokeWidth={trip ? 3.5 : 2} />{!on && <path d={`M${x - 5} ${y + 5}L${x + 5} ${y - 5}`} stroke={trip ? 'var(--crit)' : 'var(--ink)'} strokeWidth="2" />}
      <text x={x + dx} y={y + dy} textAnchor={a} fontSize="13" fontWeight={trip ? 700 : 400} fill={trip ? 'var(--crit)' : 'var(--mute)'}>{id.slice(2)}</text></g>;
  };
  const Txt = ({ x, y, children, a = 'start', b = false, tone: c = 'ink', s = 14 }: { x: number; y: number; children: ReactNode; a?: 'start' | 'middle' | 'end'; b?: boolean; tone?: string; s?: number }) => <text x={x} y={y} textAnchor={a} fontSize={s} fontWeight={b ? 600 : 400} fill={`var(--${c})`} className="num">{children}</text>;
  const feeder = (i: 0 | 1, x: number) => { const up = v.feed[i]!, ok = v.alive[i]!, S = v.tx[i]!, r = S / 12; return <g key={i}>
    <path d={`M${x - 26} 24H${x + 26}`} stroke={up ? 'var(--ink)' : 'var(--dead)'} strokeWidth="5" /><Txt x={x + 36} y={29} b>{assetName(i ? 'HV-B' : 'HV-A')}</Txt>{!up && <Txt x={x - 36} y={29} a="end" b tone="crit">✕ 0 kV</Txt>}
    <Flow d={`M${x} 26V94`} on={up && ok} rate={own[i] ? r : 0.15} /><circle cx={x} cy="112" r="20" fill="none" stroke={ok ? 'var(--ink)' : 'var(--crit)'} strokeWidth="2.5" /><circle cx={x} cy="138" r="20" fill="none" stroke={ok ? 'var(--ink)' : 'var(--crit)'} strokeWidth="2.5" />
    <Txt x={x + 32} y={112} b>{assetName(`TX-${i + 1}`)}</Txt><Txt x={x + 32} y={131} tone={S / P.tx.mva > P.tx.warn / 100 ? 'crit' : 'ink'}>{fmt(S, 1)} / {P.tx.mva} MVA</Txt><Txt x={x + 32} y={149} tone="mute">{t('pwr.tap', { n: v.tap[i]! })}</Txt>
    <Flow d={`M${x} 158V${BUS}`} on={own[i]!} rate={r} /><Sw id={`Q-IN${i + 1}`} x={x} y={200} dx={16} dy={5} a="start" /></g>; };
  const cable = (i: number) => {
    const id = CABLES[i]!, sideA = i === 0 ? v.sw['Q-1A']! : !!v.fed[SS[i - 1]!] && v.side[SS[i - 1]!] === 'A' && v.sw[`Q-${i + 1}A`]!, sideB = i === 6 ? v.sw['Q-7B']! : !!v.fed[SS[i]!] && v.side[SS[i]!] === 'B' && v.sw[`Q-${i + 1}B`]!;
    const fromA = sideA && (i === 0 ? liveA : true), fromB = sideB && (i === 6 ? liveB : true), on = fromA || fromB, bad = v.passed.includes(id), gen = fromA ? gA : gB, S = v.cab[i]!, x0 = i === 0 ? 60 : X(i - 1) + W / 2, x1 = i === 6 ? 1150 : X(i) - W / 2;
    const d = i === 0 ? (fromA || !fromB ? `M60 ${BUS}V${RING}H${x1}` : `M${x1} ${RING}H60V${BUS}`) : i === 6 ? (fromB ? `M1150 ${BUS}V${RING}H${x0}` : `M${x0} ${RING}H1150V${BUS}`) : fromB && !fromA ? `M${x1} ${RING}H${x0}` : `M${x0} ${RING}H${x1}`;
    return <g key={id}><Flow d={d} on={on} rate={Math.max(0.12, S / 9)} tone={on ? tone(gen) : 'dead'} />{bad && <path d={d} fill="none" stroke="var(--crit)" strokeWidth="3" strokeDasharray="2 5" />}{i === 0 ? <><Sw id="Q-1A" x={60} y={300} dx={-16} dy={5} a="end" /><Sw id="Q-1B" x={x1 - 18} y={RING} /></> : i === 6 ? <><Sw id="Q-7A" x={x0 + 18} y={RING} /><Sw id="Q-7B" x={1150} y={300} dx={16} dy={5} a="start" /></> : <><Sw id={`Q-${i + 1}A`} x={x0 + 18} y={RING} /><Sw id={`Q-${i + 1}B`} x={x1 - 18} y={RING} /></>}
      <Txt x={i === 0 ? 80 : i === 6 ? 1130 : (x0 + x1) / 2} y={i === 0 || i === 6 ? 302 : RING + 30} a={i === 0 ? 'start' : i === 6 ? 'end' : 'middle'} tone={bad ? 'crit' : 'mute'} b={bad} s={13}>{bad ? '▲ ' : ''}{id}</Txt>{S > 0.05 && <Txt x={i === 0 ? 80 : i === 6 ? 1130 : (x0 + x1) / 2} y={i === 0 || i === 6 ? 319 : RING + 46} a={i === 0 ? 'start' : i === 6 ? 'end' : 'middle'} s={13}>{fmt(S, 1)} MVA</Txt>}</g>;
  };
  return <><Diagram w={1210} h={690} label={t('pwr.diagram')} minWidth={980}>
    {feeder(0, 430)}{feeder(1, 790)}
    <path d={`M40 ${BUS}H590`} stroke={busTone(liveA, gA)} strokeWidth="9" /><path d={`M630 ${BUS}H1170`} stroke={busTone(liveB, gB)} strokeWidth="9" /><path d={`M590 ${BUS}H630`} stroke={v.sw['Q-BC'] ? 'var(--ink)' : 'var(--line)'} strokeWidth="4" strokeDasharray={v.sw['Q-BC'] ? undefined : '3 5'} /><Sw id="Q-BC" x={610} y={BUS} dy={30} />
    <Txt x={250} y={BUS + 24} b>{t('pwr.busA')}: {fmt(v.volt[0]! * P.bus, 2)} kV</Txt><Txt x={760} y={BUS + 24} b>{t('pwr.busB')}: {fmt(v.volt[1]! * P.bus, 2)} kV</Txt>
    {/* Generators on bus A */}
    <Txt x={30} y={30} b>{t('pwr.gens')}</Txt>{v.gens.map((q, i) => { const x = 60 + i * 74, on = q.state === 'on'; return <g key={i}><Flow d={`M${x} 100V136`} on={on || q.state === 'ready'} rate={Math.max(0.1, q.mw)} tone="warn" /><circle cx={x} cy="78" r="22" fill="var(--panel)" stroke={q.state === 'fail' ? 'var(--crit)' : on || q.state === 'ready' ? 'var(--warn)' : 'var(--dead)'} strokeWidth="3" /><Txt x={x} y={83} a="middle" b>G{i + 1}</Txt><Txt x={x} y={52} a="middle" s={13} tone={q.state === 'fail' ? 'crit' : 'mute'}>{q.state === 'fail' ? '✕' : on ? `${fmt(q.mw, 1)} MW` : q.state === 'off' ? '0' : '…'}</Txt></g>; })}
    <path d="M52 138H216" stroke={v.gens.some((q) => q.state === 'on' || q.state === 'ready') ? 'var(--warn)' : 'var(--dead)'} strokeWidth="6" /><Flow d={`M134 138V${BUS}`} on={g} rate={1} tone="warn" /><Sw id="Q-GEN" x={134} y={200} dx={16} dy={5} a="start" />
    {/* Solar field and battery */}
    <Txt x={1050} y={30} b>{t('pwr.solar')}</Txt><g transform="translate(1050 44)"><rect width="54" height="36" fill="var(--sunk)" stroke="var(--ink)" strokeWidth="2" /><path d="M18 0V36M36 0V36M0 18H54" stroke="var(--ink)" /></g><Txt x={1112} y={68}>{fmt(v.solar / 1000, 1)} MW</Txt>
    <Txt x={1050} y={126} b>{t('pwr.battery')}</Txt><g transform="translate(1050 136)"><rect width="54" height="28" rx="3" fill="var(--sunk)" stroke="var(--ink)" strokeWidth="2" /><rect x="3" y="3" width={(48 * v.soc) / 100} height="22" fill="var(--accent)" /><rect x="54" y="8" width="5" height="12" fill="var(--ink)" /></g><Txt x={1118} y={148}>{fmt(v.soc)} %</Txt><Txt x={1118} y={165} tone="mute">{fmt(v.battery.mw, 1)} MW</Txt>
    <Flow d={`M1050 62H1010V${BUS}`} on={v.solar > 20} rate={v.solar / 2500} />{v.battery.mw < 0 ? <Flow d={`M1030 ${BUS}V150H1050`} on={v.battery.mw < -0.03} rate={-v.battery.mw} /> : <Flow d={`M1050 150H1030V${BUS}`} on={v.battery.mw > 0.03} rate={v.battery.mw} />}
    {CABLES.map((_, i) => cable(i))}
    {SS.map((id, i) => { const x = X(i), live = !!v.fed[id], gen = v.fed[id] === 'G', sp = SP.find((p) => SHORE[p].sub === id), h = sp && v.shore[sp]; return <g key={id}>
      <rect x={x - W / 2} y={RING - 32} width={W} height="64" rx="6" fill="var(--sunk)" stroke={live ? `var(--${tone(gen)})` : 'var(--dead)'} strokeWidth="3" /><Txt x={x} y={RING - 11} a="middle" b>{id}</Txt><Txt x={x} y={RING + 7} a="middle" tone={live ? 'ink' : 'crit'}>{fmt(v.kv[id]!, 2)} kV</Txt><Txt x={x} y={RING + 24} a="middle">{fmt(v.mw[id]!, 1)} MW</Txt><Txt x={x} y={RING - 44} a="middle" tone="mute" s={13}>{t('pwr.subs.' + id)}</Txt>
      {(['short', 'essential', 'normal'] as const).map((c, k) => { const on = v.on[`${id}.${c}`]!, y = 478 + k * 32; return <g key={c}><Flow d={k ? `M${x - 52} ${y - 32}V${y}H${x - 38}` : `M${x - 30} ${RING + 34}V456H${x - 52}V${y}H${x - 38}`} on={on} rate={0.6} width={4} tone={on ? tone(gen) : 'dead'} /><rect x={x - 38} y={y - 7} width="14" height="14" rx="2" fill={on ? 'var(--ink)' : 'var(--panel)'} stroke={on ? 'var(--ink)' : 'var(--crit)'} strokeWidth="2" /><Txt x={x - 16} y={y + 5} s={13} tone={on ? 'ink' : 'crit'}>{t('pwr.class.' + c)}{on ? '' : `, ${t('pwr.off_')}`}</Txt></g>; })}
      {sp && h && <g><Flow d={`M${x - 52} 542V578H${x - 38}`} on={!!h.done.close} rate={h.kw / 3000} width={4} tone={h.done.close ? 'pipe' : 'dead'} /><rect x={x - 38} y="571" width="14" height="14" rx="2" fill={h.done.close ? 'var(--ink)' : 'var(--panel)'} stroke="var(--ink)" strokeWidth="2" /><Txt x={x - 16} y={583} s={13} b={!!h.done.close}>{t('pwr.class.shore')}</Txt><Txt x={x - 16} y={601} s={13} tone="mute">{h.done.close ? `${fmt(h.kw / 1000, 1)} MW` : t(h.stop ? 'shore.stopped' : h.call ? 'shore.busy' : 'shore.free')}</Txt></g>}
      {id === 'SS-6' && <g><rect x={x - 38} y="566" width="90" height="26" rx="4" fill="var(--panel)" stroke={v.ups ? 'var(--ok)' : 'var(--crit)'} strokeWidth="2.5" /><Txt x={x + 7} y={584} a="middle" s={13} b>UPS {v.ups ? '●' : '✕'}</Txt><Txt x={x - 38} y={610} s={13} tone="mute">{t('pwr.class.nobreak')}</Txt></g>}
    </g>; })}
    {([['grid', 'pipe', ''], ['gen', 'warn', ''], ['dead', 'dead', '3 5'], ['fault', 'crit', '2 5']] as const).map(([k, c, dash], i) => <g key={k} transform={`translate(${60 + i * 250} 662)`}><path d="M0 0H40" stroke={`var(--${c})`} strokeWidth="6" strokeDasharray={dash || undefined} /><Txt x={50} y={5} tone="mute">{t('pwr.key.' + k)}</Txt></g>)}
  </Diagram></>;
}
