import { useState } from 'react';
import type { CallsView, ShipRow } from '@/engine/modules/calls';
import { energy, FENDER, LINES, tugsFor } from '@/engine/marine/mooring';
import { assetName, t } from '@/i18n';
import { BERTHS } from '@/seed/site';
import { CRAFT, SHIP_TYPES } from '@/seed/ships';
import { command, useNum } from '@/store/twin';
import { AlarmList } from '../components/Alarms';
import { Bar, Grid, Page, Section, Seg } from '../components/basic';
import { Diagram } from '../components/Diagram';
import { FaultPanel, PointTable } from '../components/Points';
import { Facts, In3D, KN, statusOf, useCalls } from '../components/Ships';
import { fmt, when } from '../format';

export default function PilotagePage() {
  const v = useCalls(), wind = useNum('ENV.WIND'); const moored = v.ships.filter((s) => s.moor); const [pick, setPick] = useState<string | null>(null); const s = moored.find((x) => x.id === pick) ?? moored[0], c = v.calls.find((x) => x.id === s?.call);
  const next = v.calls.filter((x) => !['departed', 'outbound', 'working', 'alongside'].includes(x.status)).sort((a, b) => a.start - b.start).slice(0, 5); const name = (id: string | null) => { const x = v.calls.find((q) => q.id === id); return x ? assetName(x.ship) : ''; };
  return <Page id="pilotage" title={t('page.pilotage')}>
    <Grid>
      <Section id="moor" title={t('pilotage.moor')} span={8} hint={t('pilotage.moorHint')}>{s && c ? <div className="space-y-3"><Seg label={t('pilotage.moor')} value={s.id} onChange={setPick} options={moored.map((x) => ({ v: x.id, text: assetName(x.id) }))} /><Moored s={s} />
        <div className="grid gap-4 sm:grid-cols-2"><Load s={s} /><div className="space-y-2"><p className="text-sm text-mute">{t('pilotage.tendHint')}</p><div className="flex flex-wrap gap-1.5"><button className="btn" onClick={() => void command(s.id, 'calls.tend')}>{t('pilotage.tend')}</button><In3D id={s.id} moving={false} /></div></div></div></div> : <p className="text-mute">{t('pilotage.none')}</p>}</Section>
      <Section id="alarms" title={t('pilotage.alarms')} span={4}><AlarmList system="pilot" /></Section>
      <Section id="craft" title={t('pilotage.craft')} span={6}><Craft v={v} name={name} /></Section>
      <Section id="next" title={t('pilotage.next')} span={6} hint={t('pilotage.nextHint')}><ul className="divide-y divide-line">{next.map((x) => { const base = tugsFor(SHIP_TYPES[x.kind].L, wind); return <li key={x.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2"><span className="min-w-36 flex-1"><b className="font-medium">{assetName(x.ship)}</b><span className="num block text-sm text-mute">{statusOf(x)}, {when(x.start)}</span></span><span className="num">{t('pilotage.needs', { n: base + x.extra })}</span><span className="flex gap-1" role="group" aria-label={`${t('pilotage.extra')} ${assetName(x.ship)}`}>{[0, 1, 2].map((n) => <button key={n} className={`btn px-2.5 ${x.extra === n ? 'btn-on' : ''}`} aria-pressed={x.extra === n} onClick={() => void command(x.ship, 'calls.tug', n)}>+{n}</button>)}</span></li>; })}</ul></Section>
      <Section id="rules" title={t('pilotage.rules')} span={6}><p>{t('pilotage.rule1')}</p><p className="mt-2">{t('pilotage.rule2')}</p></Section>
      <Section id="faults" title={t('pilotage.faults')} span={6}><FaultPanel system="pilot" /></Section>
      <Section id="points" title={t('pilotage.points')} span={12}><PointTable ids={['TUG.FREE', 'PIL.FREE', ...BERTHS.map((b) => `MOOR.${b.id}`)]} /></Section>
    </Grid>
  </Page>;
}
const tone = (l: number) => (l > LINES.brake ? 'crit' : l > 0.5 ? 'warn' : 'ok');
function Load({ s }: { s: ShipRow }) {
  const m = s.moor!, E = energy(SHIP_TYPES[s.kind], s.T, m.vb);
  return <div className="space-y-2"><div className="num flex justify-between text-sm"><span>{t('pilotage.load')}</span><b>{fmt(m.load * 100)} %</b></div><Bar f={m.load / LINES.brake} tone={tone(m.load)} /><div className="num flex justify-between text-sm"><span>{t('pilotage.energy')}</span><b>{fmt(E)} {t('pilotage.limit', { n: fmt(FENDER.energy) })}</b></div><Bar f={E / FENDER.energy} /><Facts rows={[[t('pilotage.contact'), `${fmt(m.vb * 100, 0)} cm/s`], [t('pilotage.count'), m.lines], [t('pilotage.level'), `${fmt(m.surge, 1)} m`, m.surge > 0.4 ? 'text-warn' : ''], [t('pilotage.parted'), m.parted, m.parted ? 'text-crit' : '']]} /></div>;
}
/** The ship from above. The bow points the way it really does. */
function Moored({ s }: { s: ShipRow }) {
  const wind = useNum('ENV.WIND'), dir = useNum('ENV.WDIR'), m = s.moor!, q = SHIP_TYPES[s.kind], sc = 520 / 366, L = q.L * sc, B = Math.max(22, q.B * sc), east = Math.sin(s.psi) > 0, cx = 330, y0 = 92, d = east ? 1 : -1, col = `var(--${tone(m.load) === 'ok' ? 'ink' : tone(m.load)})`;
  const set = [[0.47, 0.62], [-0.47, -0.62], [0.36, 0.2], [-0.36, -0.2], [0.47, 0.57], [-0.47, -0.57], [0.42, 0.44], [-0.42, -0.44], [0.33, 0.17], [-0.33, -0.17], [0.46, 0.53], [-0.46, -0.53], [0.4, 0.42], [-0.4, -0.42], [0.44, 0.5], [-0.44, -0.5]] as const;
  return <Diagram w={660} h={210} label={t('pilotage.moor')} minWidth={480}>
    <rect width="660" height="210" fill="var(--water)" /><rect width="660" height="70" fill="var(--sunk)" /><path d="M0 70H660" stroke="var(--ink)" strokeWidth="3" />{Array.from({ length: 21 }, (_, i) => <g key={i}><rect x={8 + i * 32} y="70" width="6" height="12" fill="var(--ink)" /><circle cx={24 + i * 32} cy="58" r="3" fill="var(--mute)" /></g>)}
    <g transform={`translate(${cx} ${y0}) scale(${d} 1)`}><path d={`M${-L / 2} 0H${L * 0.36}Q${L * 0.47} ${B * 0.1} ${L / 2} ${B / 2}Q${L * 0.47} ${B * 0.9} ${L * 0.36} ${B}H${-L / 2 + 6}Q${-L / 2} ${B} ${-L / 2} ${B - 6}Z`} fill="var(--panel)" stroke="var(--ink)" strokeWidth="2" /></g>
    {set.slice(0, m.lines).map(([a, b], i) => <path key={i} d={`M${cx + a * L} ${y0 + (Math.abs(a) > 0.45 ? 8 : 1)}L${cx + b * L} 58`} stroke={col} strokeWidth={tone(m.load) === 'ok' ? 1.5 : 2.6} />)}
    <text x={cx} y={y0 + B / 2 + 5} textAnchor="middle" fontSize="15" fontWeight="600" fill="var(--ink)">{assetName(s.id)}</text><text x={cx + d * (L / 2 + 10)} y={y0 + B / 2 + 5} textAnchor={east ? 'start' : 'end'} fontSize="13" fill="var(--mute)">{t('pilotage.bow')}</text>
    <g transform="translate(40 172)"><g transform={`rotate(${dir + 180})`}><path d={`M0 ${8 + wind * 0.6}V-16M-6 -8L0 -18L6 -8`} fill="none" stroke="var(--accent)" strokeWidth={2 + Math.min(4, wind / 6)} strokeLinecap="round" /></g></g><text x="70" y="178" fontSize="14" fill="var(--ink)" className="num">{t('pilotage.wind', { n: fmt(wind, 1) })}</text>
  </Diagram>;
}
function Craft({ v, name }: { v: CallsView; name: (id: string | null) => string }) {
  return <><ul className="divide-y divide-line">{v.boats.map((b) => <li key={b.id} className="flex items-center gap-3 py-2"><span className={`size-2.5 shrink-0 rounded-full ${b.out ? 'bg-crit' : b.job === 'home' ? 'bg-ok' : 'bg-accent'}`} /><b className="w-28 font-medium">{assetName(b.id)}</b><span className="min-w-0 flex-1 text-sm">{t('ship.jobs.' + (b.out ? 'out' : b.job), { ship: name(b.call) })}</span><span className="num text-sm text-mute">{fmt(b.u * KN, 1)} kn</span></li>)}</ul><p className="num mt-1 text-sm text-mute">{t('ship.pull')}: {CRAFT.tug.pull} t. {t('ship.maxSpeed')}: {fmt(CRAFT.tug.speed * KN)} / {fmt(CRAFT.pilot.speed * KN)} kn.</p>
    <h3 className="mt-3 font-semibold">{t('pilotage.pilots')}</h3><ul className="mt-1 grid gap-x-4 text-sm sm:grid-cols-2">{v.pilots.map((p, i) => <li key={p.id} className="flex justify-between border-b border-line py-1.5"><span>{t('pilotage.pilot', { n: i + 1 })}</span><span className="text-mute">{p.call ? t('pilotage.with', { ship: name(p.call) }) : t(p.rest ? 'pilotage.resting' : 'pilotage.free')}</span></li>)}</ul></>;
}
