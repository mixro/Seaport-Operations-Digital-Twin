import { useEffect, useState } from 'react';
import type { CraneRow, WorkRow } from '@/engine/modules/yard';
import { bays, cell, depthOf, NOSLOT, slotZ } from '@/engine/terminal/stow';
import { assetName, t } from '@/i18n';
import { PARAMS } from '@/seed/params';
import { SHIP_TYPES } from '@/seed/ships';
import { STS } from '@/seed/site';
import { LIMITS, ROW_W } from '@/seed/terminal';
import { command, shipCells, useNum, useTwin, useView } from '@/store/twin';
import { AlarmList } from '../components/Alarms';
import { Bar, Grid, Page, Section, Seg } from '../components/basic';
import { Diagram } from '../components/Diagram';
import { FaultPanel, PointTable } from '../components/Points';
import { Facts, useCalls } from '../components/Ships';
import { numberOf, See, Tile, useBoxList, useYard } from '../components/Terminal';
import { TrendChart } from '../components/TrendChart';
import { fmt, when } from '../format';
import type { CallsView } from '@/engine/modules/calls';

const TONE: Partial<Record<CraneRow['state'], string>> = { wind: 'warn', fault: 'crit', stuck: 'crit', power: 'crit', stopped: 'warn', pinned: 'warn', blocked: 'mute', idle: 'mute', wait: 'mute' };
const tone = (c: CraneRow) => `var(--${TONE[c.state] ?? 'c2'})`;

export default function CranesPage() {
  const v = useYard(), calls = useCalls(), sts = v.cranes.filter((c) => c.kind === 'sts'), [pick, setPick] = useState<string | null>(null), c = sts.find((q) => q.id === pick) ?? sts.find((q) => q.state === 'work') ?? sts[0]!;
  const ships = v.ships.filter((w) => w.ready), [which, setWhich] = useState<string | null>(null), w = ships.find((q) => q.call === which) ?? ships.find((q) => q.call === c.call) ?? ships[0]; const [bay, setBay] = useState<{ call: string; b: number } | null>(null);
  const b = w && bay?.call === w.call ? bay.b : (sts.find((q) => q.call === w?.call && q.bay >= 0)?.bay ?? w?.bays[0]?.b ?? 0), call = calls.calls.find((q) => q.id === w?.call);
  return <Page id="cranes" title={t('page.cranes')}>
    <Grid>
      <Section id="quay" title={t('cranes.quay')} span={12} hint={t('cranes.quayHint')}><Quay cranes={sts} pick={c.id} onPick={setPick} /></Section>
      <Section id="crane" title={assetName(c.id)} span={5}><OneCrane key={c.id} c={c} all={sts} onPick={setPick} /></Section>
      <Section id="side" title={t('cranes.side')} span={7} hint={t('cranes.sideHint')}><Side c={c} w={v.ships.find((q) => q.call === c.call)} /></Section>
      <Section id="work" title={t('cranes.work')} span={8} hint={t('cranes.workHint')}>{w ? <div className="space-y-3">
        {ships.length > 1 && <Seg label={t('cranes.ship')} value={w.call} onChange={setWhich} options={ships.map((q) => ({ v: q.call, text: assetName(q.ship) }))} />}
        <Profile w={w} cranes={sts.filter((q) => q.call === w.call)} bay={b} onBay={(n) => setBay({ call: w.call, b: n })} />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4"><Tile k={t('cranes.off')} v={fmt(w.nDis - w.did)} sub={`${t('cranes.done')} ${fmt(w.did)}`} /><Tile k={t('cranes.on')} v={fmt(w.nLoad - w.loaded)} sub={`${t('cranes.done')} ${fmt(w.loaded)}`} /><Tile k={t('cranes.ends')} v={w.end ? when(w.end).split(' ').slice(-1)[0]! : ''} sub={w.end ? when(w.end).split(' ').slice(0, -1).join(' ') : ''} /><div className="rounded-md bg-sunk px-3 py-2"><p className="text-sm text-mute">{t('cranes.cranesOn')}</p><div className="mt-1 flex gap-1" role="group" aria-label={t('cranes.cranesOn')}>{[1, 2, 3, 4].map((n) => <button key={n} className={`btn min-w-0 px-2.5 ${call?.cranes === n ? 'btn-on' : ''}`} aria-pressed={call?.cranes === n} onClick={() => void command(w.ship, 'calls.work', n)}>{n}</button>)}</div></div></div>
        {w.left > 0 && <p className="num text-sm text-warn">{t('cranes.left_', { n: w.left })}</p>}
      </div> : <p className="text-mute">{t('cranes.none')}</p>}</Section>
      <Section id="section" title={t('cranes.section')} span={4} hint={t('cranes.sectionHint')}>{w ? <BaySection w={w} bay={b} /> : <p className="text-mute">{t('cranes.none')}</p>}</Section>
      <Section id="stab" title={t('cranes.stab')} span={6} hint={t('cranes.stabHint')}>{w ? <Stability w={w} /> : <p className="text-mute">{t('cranes.none')}</p>}</Section>
      <Section id="pace" title={t('cranes.pace')} span={6} hint={t('cranes.paceHint')}><Pace cranes={sts} /></Section>
      <Section id="alarms" title={t('cranes.alarms')} span={6}><AlarmList system="cranes" /></Section>
      <Section id="faults" title={t('cranes.faults')} span={6}><FaultPanel system="cranes" /></Section>
      <Section id="trend" title={t('cranes.trend')} span={12}><TrendChart ids={['CT.RATE', 'CT.TRACT', 'CT.CRANES']} hours={12} /></Section>
      <Section id="points" title={t('cranes.points')} span={12}><PointTable ids={['CT.CRANES', 'CT.RATE', 'CT.TRACT', 'CT.TWAIT', 'CT.GM', 'CT.LIST', 'CT.LEFT', ...sts.flatMap((q) => [`${q.id}.STATE`, `${q.id}.MPH`, `${q.id}.LOAD`])]} /></Section>
    </Grid>
  </Page>;
}
/** The quay from above in site metres. East is to the right, the sea is below. */
function Quay({ cranes, pick, onPick }: { cranes: CraneRow[]; pick: string; onPick: (id: string) => void }) {
  const v = useYard(), calls = useView<CallsView>('calls')!, Y = (y: number) => 72 - y; const near = v.veh.filter((q) => q.x > -70 && q.x < 860 && q.y < 72);
  return <Diagram w={920} h={150} label={t('cranes.quay')} minWidth={760}><g transform="translate(60 0)">
    <rect x="-60" y="0" width="920" height="72" fill="var(--sunk)" /><rect x="-60" y="72" width="920" height="78" fill="var(--water)" /><path d="M-60 72H860" stroke="var(--ink)" strokeWidth="2" />{[STS.seaRail, STS.landRail].map((y) => <path key={y} d={`M0 ${Y(y)}H800`} stroke="var(--dead)" strokeWidth="1" />)}{[0, 200, 400, 600, 800].map((x) => <text key={x} x={x} y="146" fontSize="11" textAnchor="middle" fill="var(--mute)" className="num">{x} m</text>)}
    {calls.ships.filter((s) => s.x > -200 && s.x < 1000 && s.y > -75 && s.y < 5).map((s) => { const q = SHIP_TYPES[s.kind], L = q.L / 2, B = q.B / 2; return <g key={s.id} transform={`translate(${s.x} ${Y(s.y)}) rotate(${(s.psi * 180) / Math.PI - 90})`}><path d={`M${-L} ${-B}H${L * 0.75}Q${L * 0.95} ${-B * 0.7} ${L} 0Q${L * 0.95} ${B * 0.7} ${L * 0.75} ${B}H${-L}Z`} fill="var(--panel)" stroke="var(--ink)" /><text y="4" textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--ink)">{assetName(s.id)}</text></g>; })}
    {near.map((q) => <rect key={q.id} x={-7} y={-1.8} width="14" height="3.6" rx="1" fill={q.load[0] || q.load[1] ? 'var(--c1)' : 'var(--mute)'} transform={`translate(${q.x} ${Y(q.y)}) rotate(${(q.h * 180) / Math.PI - 90})`} />)}
    {cranes.map((c) => { const out = c.boom < 0.5 ? STS.outreach * (1 - c.boom) : 6, on = c.id === pick; return <g key={c.id} role="button" tabIndex={0} aria-label={`${assetName(c.id)}, ${t('crane.' + c.state)}`} aria-pressed={on} className="cursor-pointer" transform={`translate(${c.x} 0)`} onClick={() => onPick(c.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(c.id); } }}>
      <rect x="-15" y={Y(52)} width="30" height="122" fill="transparent" /><path d={`M-3 ${Y(48)}V${Y(-out)}M3 ${Y(48)}V${Y(-out)}`} stroke={tone(c)} strokeWidth="2" /><path d={`M-11 ${Y(4)}H11M-11 ${Y(34)}H11M-11 ${Y(4)}V${Y(34)}M11 ${Y(4)}V${Y(34)}`} stroke={tone(c)} strokeWidth={on ? 4 : 2.5} fill="none" /><rect x="-6" y={Y(c.y) - 1.8} width="12" height="3.6" fill={c.boxes.length ? 'var(--c1)' : 'var(--ink)'} /><text y="12" textAnchor="middle" fontSize="13" fontWeight={on ? 700 : 500} fill={on ? 'var(--accent)' : 'var(--ink)'}>{c.id.slice(4)}</text></g>; })}
  </g></Diagram>;
}
const STEPS = ['stop', 'clear', 'secure', 'release', 'test'];
function OneCrane({ c, all, onPick }: { c: CraneRow; all: CraneRow[]; onPick: (id: string) => void }) {
  const load = useNum(`${c.id}.LOAD`), [x, setX] = useState(() => String(Math.round(c.x))), v = useYard(), ship = v.ships.find((w) => w.call === c.call), go = (value: string) => void command(c.id, 'yard.crane', value);
  return <div className="space-y-3"><Seg label={t('cranes.crane')} value={c.id} onChange={onPick} options={all.map((q) => ({ v: q.id, text: q.id.slice(4) }))} />
    <Facts rows={[[t('cranes.state'), t('crane.' + c.state), { warn: 'text-warn', crit: 'text-crit' }[TONE[c.state] ?? ''] ?? ''], [t('cranes.ship'), ship ? assetName(ship.ship) : t('cranes.noShip')], [t('cranes.bay'), c.bay >= 0 ? c.bay + 1 : null], [t('cranes.rate'), fmt(c.mph)], [t('cranes.total'), fmt(c.total)], [t('cranes.load'), `${fmt(load, 1)} t`], [t('cranes.height'), `${fmt(c.h, 1)} m`], [t('cranes.out'), t(c.y < 0 ? 'cranes.overShip' : 'cranes.overQuay', { n: fmt(Math.abs(c.y), 1) })]]} />
    <div className="flex flex-wrap gap-1.5"><button className="btn" aria-pressed={c.halt} onClick={() => go(c.halt ? 'go' : 'stop')}>{t(c.halt ? 'cranes.go' : 'cranes.stop')}</button><button className="btn" onClick={() => go(c.boom > 0.5 ? 'down' : 'up')}>{t(c.boom > 0.5 ? 'cranes.down' : 'cranes.up')}</button><button className="btn" onClick={() => go(c.pinned ? 'unpin' : 'pin')}>{t(c.pinned ? 'cranes.unpin' : 'cranes.pin')}</button><See id={c.id} mode="cabin" text={t('cranes.cabin')} /><See id={c.id} /></div>
    {!c.call && <form className="flex items-end gap-1.5" onSubmit={(e) => { e.preventDefault(); void command(c.id, 'yard.move', Number(x)); }}><label className="text-sm"><span className="block text-mute">{t('cranes.drive')}</span><input className="field num w-24" type="number" min={6} max={794} value={x} onChange={(e) => setX(e.target.value)} /></label><button className="btn">{t('cranes.go')}</button></form>}
    {c.state === 'stuck' && <div className="rounded-md border border-crit p-3"><h3 className="font-semibold">{t('cranes.recover')}</h3><div className="mt-2 flex flex-col gap-1.5">{STEPS.map((k, i) => <button key={k} className={`btn justify-start ${i < c.step ? 'opacity-60' : ''}`} disabled={i < c.step} onClick={() => void command(c.id, 'yard.recover', k)}>{t('cranes.steps.' + k)}{i < c.step && ' ✓'}</button>)}</div></div>}
  </div>;
}
/** Section through quay, crane and ship. 1 m is 5 units, seen towards the east: the land is on the left. */
function Side({ c, w }: { c: CraneRow; w?: WorkRow }) {
  const tide = useNum('ENV.TIDE', 1.9), S = 5, X = (y: number) => 340 - y * S, Z = (z: number) => 334 - z * S, Q = 5, kind = w?.kind, q = kind && SHIP_TYPES[kind], b = kind && bays(kind), a = c.boom * 1.38, hx = X(-3), hz = Z(Q + 47), L = 58 * S, sway = -c.vy * 1.2;
  const D = kind ? depthOf(kind) : 0, keel = tide - (w?.T ?? 0), mid = q ? -1.9 - q.B / 2 : 0, hang = Z(Q + c.h), tx = X(c.y);
  return <Diagram w={640} h={394} label={t('cranes.side')}>
    <rect width="640" height="394" fill="var(--panel)" /><rect y={Z(Q)} width={X(0)} height={394 - Z(Q)} fill="var(--dead)" opacity=".45" /><rect x={X(0)} y={Z(tide)} width={640 - X(0)} height={394 - Z(tide)} fill="var(--water)" />
    {q && b && <g><path d={`M${X(mid + q.B / 2)} ${Z(keel + D)}V${Z(keel + 3)}Q${X(mid + q.B / 2)} ${Z(keel)} ${X(mid + q.B / 2 - 3)} ${Z(keel)}H${X(mid - q.B / 2 + 3)}Q${X(mid - q.B / 2)} ${Z(keel)} ${X(mid - q.B / 2)} ${Z(keel + 3)}V${Z(keel + D)}`} fill="var(--sunk)" stroke="var(--ink)" strokeWidth="2.5" /><Cells w={w!} bay={c.bay >= 0 ? c.bay : (w!.bays[0]?.b ?? 0)} place={(row, tier) => [X(mid + ((b.rows - 1) / 2 - row) * ROW_W + ROW_W / 2), Z(keel + slotZ(b, D, tier) + 2.59)]} sw={ROW_W * S - 1} sh={2.59 * S - 1} /></g>}
    <g stroke={tone(c)} fill="none" strokeWidth="6"><path d={`M${X(4)} ${Z(Q)}V${Z(Q + 47)}M${X(34)} ${Z(Q)}V${Z(Q + 47)}M${X(4)} ${Z(Q + 17)}H${X(34)}`} /><path d={`M${X(50)} ${Z(Q + 47)}H${hx}`} /><path d={`M${hx} ${hz}l${L * Math.cos(a)} ${-L * Math.sin(a)}`} /><path d={`M${X(4)} ${Z(Q + 47)}L${X(7)} ${Z(Q + 60)}L${X(34)} ${Z(Q + 47)}`} strokeWidth="3" /><path d={`M${X(7)} ${Z(Q + 60)}L${hx + L * 0.7 * Math.cos(a)} ${hz - L * 0.7 * Math.sin(a)}`} strokeWidth="1.5" /></g>
    <rect x={tx - 14} y={Z(Q + 47) + 2} width="28" height="8" fill="var(--ink)" /><path d={`M${tx - 5} ${Z(Q + 47) + 10}L${tx - 5 + sway} ${hang - 5}M${tx + 5} ${Z(Q + 47) + 10}L${tx + 5 + sway} ${hang - 5}`} stroke="var(--ink)" strokeWidth="1" /><rect x={tx - 7 + sway} y={hang - 5} width="14" height="5" fill="var(--warn)" />{c.boxes.length > 0 && <rect x={tx - 6 + sway} y={hang} width="12" height={2.59 * S} fill="var(--c1)" />}
    {c.veh && <g transform={`translate(${X(8.5 + 4 * c.row)} ${Z(Q)})`}><rect x="-6" y="-6" width="12" height="6" fill="var(--mute)" /></g>}
    <text x={X(20)} y={Z(Q) + 18} fontSize="13" textAnchor="middle" fill="var(--ink)">{t('crane.' + c.state)}</text>{w && <text x={X(mid)} y={Z(keel) + 15} textAnchor="middle" fontSize="13" fill="var(--ink)" className="num">{t('cranes.draught')} {fmt(w.T, 2)} m</text>}
  </Diagram>;
}
/** The plan of a ship, fetched again while its cargo changes. */
function useCells(w: WorkRow | undefined) {
  const [got, setGot] = useState<{ call: string; cells: Int32Array } | null>(null), call = w?.call, at = w ? Math.floor(w.stowed / 7919) + (w.stowed % 7919) : 0;
  useEffect(() => { if (!call) return; let live = true; void shipCells(call).then((cells) => { if (live && cells) setGot({ call, cells }); }); return () => { live = false; }; }, [call, at]);
  return got && got.call === call ? got.cells : null;
}
function Cells({ w, bay, place, sw, sh }: { w: WorkRow; bay: number; place: (row: number, tier: number) => [number, number]; sw: number; sh: number }) {
  const cells = useCells(w), mine = useBoxList({ ship: w.call, bay }, 2000), b = bays(w.kind), by = new Map(mine?.map((x) => [x.id, x])); if (!cells) return null; const out = [];
  for (let row = 0; row < b.rows; row++) for (let tier = 0; tier < b.hold + b.deck; tier++) { const i = cell(b, bay, row, tier, 0), v = cells[i]!, u = cells[i + 1]!, any = v > NOSLOT ? v : u; if (v === NOSLOT) continue; const [x, y] = place(row, tier), box = by.get(any), t0 = v < 0 ? Math.floor(-v / 10) : box ? (box.size === 40 ? box.weight : box.weight * 2) : 0; if (v === 0 && u === 0) { out.push(<rect key={i} x={x} y={y} width={sw} height={sh} fill="none" stroke="var(--line)" strokeWidth=".6" />); continue; } const color = v < 0 ? 'var(--mute)' : box?.flow === 'import' || (box?.flow === 'tranship' && box.call !== w.call) ? 'var(--c2)' : 'var(--c1)'; out.push(<rect key={i} x={x} y={y} width={sw} height={sh} fill={color} opacity={0.25 + Math.min(0.75, t0 / 34)}>{box && <title>{`${numberOf(box)}, ${fmt(box.weight, 1)} t`}</title>}</rect>); }
  return <>{out}</>;
}
function BaySection({ w, bay }: { w: WorkRow; bay: number }) {
  const b = bays(w.kind), W = 320, k = (W - 20) / b.rows, h = Math.min(k, 17), T = b.hold + b.deck, H = T * h + 60;
  return <div><h3 className="num mb-1 font-medium">{t('cranes.bayN', { n: bay + 1 })}</h3><svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label={t('cranes.section')}><Cells w={w} bay={bay} place={(row, tier) => [10 + row * k, H - 30 - (tier + 1) * h - (tier >= b.hold ? 10 : 0)]} sw={k - 1.2} sh={h - 1.2} /><path d={`M6 ${H - 30 - b.hold * h - 5}H${W - 6}`} stroke={w.open.includes(bay) ? 'var(--warn)' : 'var(--ink)'} strokeWidth="4" strokeDasharray={w.open.includes(bay) ? '8 10' : undefined} /><path d={`M5 ${H - 30 - b.hold * h - 24}V${H - 44}Q5 ${H - 24} 25 ${H - 24}H${W - 25}Q${W - 5} ${H - 24} ${W - 5} ${H - 44}V${H - 30 - b.hold * h - 24}`} fill="none" stroke="var(--ink)" strokeWidth="2.5" /></svg>
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">{([['c2', 'off'], ['c1', 'on'], ['mute', 'stay']] as const).map(([c, s]) => <li key={s} className="flex items-center gap-1.5"><span className="size-3 rounded-sm" style={{ background: `var(--${c})` }} />{t('cranes.' + s)}</li>)}</ul><p className="mt-1 text-sm text-mute">{t('cranes.weight')}</p></div>;
}
/** Work left in each bay, on the outline of the ship. The bow is on the right, as at the quay. */
function Profile({ w, cranes, bay, onBay }: { w: WorkRow; cranes: CraneRow[]; bay: number; onBay: (b: number) => void }) {
  const q = SHIP_TYPES[w.kind], b = bays(w.kind), s = 640 / q.L, X = (a: number) => 340 + a * s, max = Math.max(30, ...w.bays.map((z) => z.n)), wide = 11.6 * s;
  return <Diagram w={680} h={210} label={t('cranes.work')} minWidth={460}>
    <path d={`M${X(-q.L / 2)} 120H${X(q.L / 2)}L${X(q.L * 0.46)} 178Q${X(q.L * 0.455)} 186 ${X(q.L * 0.44)} 186H${X(-q.L * 0.46)}Q${X(-q.L / 2)} 180 ${X(-q.L / 2)} 150Z`} fill="var(--sunk)" stroke="var(--ink)" strokeWidth="2" />
    {b.a.map((a, i) => { const z = w.bays.find((o) => o.b === i), hd = z ? (z.dis / max) * 88 : 0, hl = z ? (z.load / max) * 88 : 0, on = i === bay; return <g key={i} role="button" tabIndex={0} aria-pressed={on} aria-label={`${t('cranes.bayN', { n: i + 1 })}: ${z ? `${z.dis} ${t('cranes.off')}, ${z.load} ${t('cranes.on')}` : t('cranes.stay')}`} className="cursor-pointer" onClick={() => onBay(i)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onBay(i); } }}>
      <rect x={X(a) - wide / 2 - 1} y="26" width={wide + 2} height="178" fill="transparent" /><rect x={X(a) - wide / 2} y="124" width={wide} height="54" fill={on ? 'var(--accent-soft)' : 'var(--panel)'} stroke={on ? 'var(--accent)' : 'var(--line)'} strokeWidth={on ? 2 : 1} /><rect x={X(a) - wide / 2} y={118 - hd} width={wide * 0.48} height={hd} fill="var(--c2)" /><rect x={X(a) + wide * 0.02} y={118 - hl} width={wide * 0.48} height={hl} fill="var(--c1)" />
      <text x={X(a)} y="156" textAnchor="middle" fontSize="12" fill="var(--ink)" className="num">{i + 1}</text>{z?.done && <text x={X(a)} y="173" textAnchor="middle" fontSize="12" fill="var(--ok)">✓</text>}{w.open.includes(i) && <path d={`M${X(a) - wide / 2} 121h${wide}`} stroke="var(--warn)" strokeWidth="3" strokeDasharray="4 4" />}</g>; })}
    {cranes.map((c) => <g key={c.id} transform={`translate(${X(c.x - w.x)} 0)`}><path d="M0 26l-7 -10h14z" fill={tone(c)} /><text y="12" textAnchor="middle" fontSize="13" fontWeight="600" fill="var(--ink)">{c.id.slice(4)}</text></g>)}
  </Diagram>;
}
function Stability({ w }: { w: WorkRow }) {
  const q = SHIP_TYPES[w.kind], S = 170 / q.B, D = depthOf(w.kind) * S, B = q.B * S, low = w.gm < LIMITS.gm + 0.3, gm = Math.min(70, w.gm * 14), g = -D * 0.86, m = g - gm;
  return <div className="grid gap-4 sm:grid-cols-2"><svg viewBox="-130 -185 260 235" className="w-full" role="img" aria-label={`${t('cranes.gm')} ${fmt(w.gm, 2)} m`}><rect x="-130" y={-w.T * S} width="260" height="100" fill="var(--water)" /><g transform={`rotate(${w.heel * 2})`}><path d={`M${-B / 2} ${-D}V-14Q${-B / 2} 0 ${-B / 2 + 14} 0H${B / 2 - 14}Q${B / 2} 0 ${B / 2} -14V${-D}Z`} fill="var(--sunk)" stroke="var(--ink)" strokeWidth="2.5" /><rect x={-B / 2 + 8} y={-D - 42} width={B - 16} height="42" fill="var(--c1)" opacity=".18" /><path d={`M0 0V${m - 14}`} stroke="var(--mute)" strokeDasharray="4 4" /><path d={`M0 ${g}V${m}`} stroke={low ? 'var(--crit)' : 'var(--ok)'} strokeWidth="5" /><circle cy={g} r="7" fill="var(--c2)" /><circle cy={m} r="7" fill="var(--c1)" /><text x="14" y={g + 6} fontSize="17" fontWeight="700" fill="var(--ink)">G</text><text x="14" y={m + 4} fontSize="17" fontWeight="700" fill="var(--ink)">M</text></g></svg>
    <div className="space-y-3"><Facts rows={[[t('cranes.gm'), `${fmt(w.gm, 2)} m`, low ? 'text-crit' : ''], [t('cranes.gmEnd'), `${fmt(w.gmEnd, 2)} m`], [t('cranes.heel'), `${fmt(Math.abs(w.heel), 1)}°`, Math.abs(w.heel) > LIMITS.list ? 'text-crit' : ''], [t('cranes.draught'), `${fmt(w.T, 2)} m`]]} /><div><p className="mb-1 text-sm text-mute">{t('cranes.order')}</p><Seg label={t('cranes.order')} value={w.order} onChange={(o) => void command(w.call, 'yard.order', o)} options={[{ v: 'heavyLow', text: t('cranes.heavyLow') }, { v: 'heavyHigh', text: t('cranes.heavyHigh') }]} /></div><p className="text-sm text-mute">{t('cranes.limitGm', { n: LIMITS.gm, m: LIMITS.plan })}</p></div></div>;
}
function Pace({ cranes }: { cranes: CraneRow[] }) {
  const wait = useNum('CT.TWAIT'), tr = useNum('CT.TRACT'), rtg = useNum('YRD.RTG'), gust = useNum('ENV.GUST'), on = cranes.filter((c) => c.call && c.state !== 'idle'), late = on.filter((c) => c.state === 'wait').length, L = PARAMS.limits; useTwin((s) => s.snap?.time);
  const row = (k: string, v: string, f: number) => <div key={k}><div className="flex justify-between gap-3 text-sm"><span>{k}</span><b className="num">{v}</b></div><Bar f={f} tone="ok" /></div>;
  return <div className="space-y-3">{row(t('cranes.waitTract'), `${late} / ${on.length}`, on.length ? late / on.length : 0)}{row(t('cranes.waitCrane'), `${fmt(wait)} / ${fmt(tr)}`, tr ? wait / tr : 0)}{row(t('cranes.yardBusy'), `${fmt(rtg)} %`, rtg / 100)}<div><div className="flex justify-between gap-3 text-sm"><span>{t('cranes.wind')}</span><b className="num">{fmt(gust, 1)} m/s</b></div><Bar f={gust / L.craneStop} tone={gust > L.craneStop ? 'crit' : gust > L.craneWarn ? 'warn' : 'ok'} /><p className="mt-1 text-sm text-mute">{t('cranes.windLimits', { a: L.craneWarn, b: L.craneStop })}</p></div></div>;
}
