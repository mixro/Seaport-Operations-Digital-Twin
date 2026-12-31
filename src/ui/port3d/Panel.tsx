import { useMemo, useState } from 'react';
import { NavLink } from 'react-router';
import type { Box } from '@/engine/modules/yard';
import { PRESETS } from '@/engine/modules/environment';
import { assetName, t } from '@/i18n';
import { ASSETS } from '@/seed/assets';
import { CATALOGUE } from '@/seed/catalogue';
import { boxNumber } from '@/seed/lines';
import { PARAMS } from '@/seed/params';
import { BERTHS, BUILDINGS, SILOS, TANKS, YARD } from '@/seed/site';
import { camNow, useScene, useScenePrefs, type LayerId, type QualityChoice } from '@/store/scene';
import { command, control, useTwin, useView } from '@/store/twin';
import { INSIDE } from '@/three/rig';
import { AlarmList } from '../components/Alarms';
import { Seg, SoundSwitch } from '../components/basic';
import { Reading } from '../components/Points';
import { fmt, pointName, span } from '../format';
import { Icon } from '../icons';
import { pathOf } from '../nav';
import { pathOfAsset } from '@/seed/links';
import { TONE } from '@/three/models/overlay';
import { Facts as Rows, kindName, KN, ShipFacts, statusOf } from '../components/Ships';
import { isShip, moving, world } from './Scene';
import type { SafetyView } from '@/engine/modules/safety';
import type { SpillView } from '@/engine/modules/spill';
import type { CallsView } from '@/engine/modules/calls';
import type { LorryRow } from '@/engine/terminal/lorries';
import type { YardView } from '@/engine/modules/yard';
import { boxFacts } from '../components/Terminal';
import { CRAFT, FLEET, PILOT_BOATS, TUGS } from '@/seed/ships';

export type Tab = 'info' | 'find' | 'layers' | 'views';
const KIND: Record<string, string> = { TT: 'tractor', TRK: 'truck', TRN: 'rail', GT: 'lorry', LT: 'lorry', FT: 'lorry', CC: 'lorry', BUS: 'lorry', GTR: 'grainTrain' };
const UNIT: Record<string, string> = { GT: ' t', LT: ' t', FT: ' m³', CC: '', BUS: '' };
const kindOf = (id: string) => (isShip(id) ? 'ship' : id.startsWith('BOX-') ? 'box' : (ASSETS.get(id)?.kind ?? KIND[id.split('-')[0]!] ?? 'building'));
const nameOf = (id: string) => { if (!id.startsWith('BOX-')) return assetName(id); const b = world?.containers.boxes.get(Number(id.slice(4))); return b ? boxNumber(b.id, b.line) : id; };
const Row = ({ k, v }: { k: string; v: string }) => <div className="flex justify-between gap-3 border-b border-line py-1 last:border-0"><dt className="text-mute">{k}</dt><dd className="num text-right font-medium">{v}</dd></div>;

export function Info() {
  const id = useScene((s) => s.selected), fly = useScene((s) => s.fly), set = useScene((s) => s.set), opened = useScene((s) => s.opened);
  if (!id) return <p className="text-mute">{t('scene.pick')}</p>;
  if (isShip(id)) return <ShipInfo id={id} />;
  const a = ASSETS.get(id), kind = kindOf(id), b = BUILDINGS.find((x) => x.id === id), box = kind === 'box' ? world?.containers.boxes.get(Number(id.slice(4))) : undefined;
  const pts = CATALOGUE.points.filter((p) => p.asset === id || (id === 'WTR-B' && p.asset.startsWith('WTR')) || (id === 'GEN' && p.asset.startsWith('GEN')) || (kind === 'block' && p.asset === 'YARD')).map((p) => p.id), text = ['kind.' + id, 'kind.' + kind].map((k) => 'scene.' + k).find((k) => t(k) !== k);
  return <div className="space-y-3">
    <div><h2 className="text-lg font-semibold">{nameOf(id)}</h2>{!id.startsWith('BOX-') && <p className="font-mono text-xs text-mute">{id}</p>}</div>
    {text && <p>{t(text)}</p>}
    <dl className="text-sm">{box ? <BoxRows b={box} /> : <Facts id={id} />}{moving(id) && !box && <Mover id={id} />}</dl>
    <div className="flex flex-wrap gap-1.5">
      <button className="btn" onClick={() => fly({ asset: id })}>{t('scene.flyTo')}</button>
      {b?.inside && <><button className="btn" onClick={() => set({ mode: 'inside', place: id })}>{t('scene.goIn')}</button><button className="btn" aria-pressed={!!opened[id]} onClick={() => set({ opened: { ...opened, [id]: !opened[id] } })}>{t(opened[id] ? 'scene.closeRoof' : 'scene.openRoof')}</button></>}
      {moving(id) && <button className="btn" onClick={() => set({ mode: 'follow', place: id })}>{t('ship.follow')}</button>}
      {kind === 'sts' && <button className="btn" onClick={() => set({ mode: 'cabin', place: id })}>{t('scene.mode.cabin')}</button>}
      {a && <NavLink className="btn" to={pathOf(a.page)}>{t('page.' + a.page)}</NavLink>}
    </div>
    {pts.length > 0 && <div><h3 className="mb-1 font-semibold">{t('scene.live')}</h3><dl className="text-sm">{pts.map((p) => <div key={p} className="flex justify-between gap-3 border-b border-line py-1 last:border-0"><dt className="text-mute">{pointName(p, id === 'GEN' && !p.startsWith('PWR'))}</dt><dd><Reading id={p} /></dd></div>)}</dl></div>}
    {a && ['WTR', 'SEA'].includes(id.split('-')[0]!) && <div><h3 className="font-semibold">{t('overview.alarms')}</h3><AlarmList short system={id === 'SEA' ? 'sea' : 'water'} /></div>}
    <Chain id={id} />
  </div>;
}
const SHOW = 8;
/** The whole way from the first source to this asset, and everything that stops when this asset stops. */
function Chain({ id }: { id: string }) {
  const set = useScene((s) => s.set), fly = useScene((s) => s.fly), on = useScene((s) => s.layers.path), layer = useScene((s) => s.layer), [more, setMore] = useState(''); const edges = useMemo(() => pathOfAsset(id), [id]); if (!edges.length) return null;
  const list = (way: 'up' | 'down') => { const seen = new Map<string, number>(); for (const e of edges) if (e.way === way) { const x = way === 'up' ? e.from : e.to; if (!seen.has(x)) seen.set(x, e.step); } return [...seen]; };
  return <div className="space-y-1.5 text-sm">{(['up', 'down'] as const).map((w) => { const l = list(w), all = more === id + w; return l.length > 0 && <p key={w}><span aria-hidden="true" className="mr-1.5 inline-block h-1.5 w-5 rounded-sm align-middle" style={{ background: TONE[w] }} /><span className="text-mute">{t(w === 'up' ? 'scene.fedBy' : 'scene.feeds')}: </span>{l.slice(0, all ? 99 : SHOW).map(([x, step], i) => <span key={x}>{i > 0 && ', '}{ASSETS.has(x) ? <button className={`cursor-pointer rounded text-accent underline underline-offset-2 ${step === 1 ? 'font-semibold' : ''}`} onClick={() => { set({ selected: x }); fly({ asset: x }); }}>{assetName(x)}</button> : <span className={step === 1 ? 'font-semibold' : ''}>{assetName(x)}</span>}</span>)}{l.length > SHOW && !all && <> <button className="btn ml-1 min-h-0 px-1.5 py-0 text-xs" onClick={() => setMore(id + w)}>{t('scene.moreN', { n: l.length - SHOW })}</button></>}</p>; })}
    <label className="flex min-h-9 cursor-pointer items-center gap-2"><input type="checkbox" className="size-4 accent-(--accent)" checked={on} onChange={() => layer('path')} />{t('scene.layer.path')}</label><p className="text-mute">{t('scene.chainHint')}</p></div>;
}
function ShipInfo({ id }: { id: string }) {
  const v = useView<CallsView>('calls'), set = useScene((s) => s.set), fly = useScene((s) => s.fly), s = v?.ships.find((x) => x.id === id), b = v?.boats.find((x) => x.id === id), c = v?.calls.find((x) => x.ship === id && x.status !== 'departed');
  const craft = b && CRAFT[b.type], with_ = b?.call && v?.calls.find((x) => x.id === b.call);
  return <div className="space-y-3"><div><h2 className="text-lg font-semibold">{assetName(id)}</h2><p className="font-mono text-xs text-mute">{id}</p></div>
    {s && <ShipFacts s={s} c={c} />}{b && <Rows rows={[[t('ship.job'), t('ship.jobs.' + (b.out ? 'out' : b.job), { ship: with_ ? assetName(with_.ship) : '' })], [t('ship.speed'), `${fmt(b.u * KN, 1)} kn`], [t('ship.length'), `${craft!.L} m`], [t('ship.maxSpeed'), `${fmt(craft!.speed * KN)} kn`], [t('ship.pull'), b.type === 'tug' ? `${CRAFT.tug.pull} t` : null]]} />}
    {!s && !b && c && <p>{kindName(c.kind)}. {statusOf(c)}.</p>}
    <div className="flex flex-wrap gap-1.5">{(s || b) && <><button className="btn" onClick={() => fly({ asset: id })}>{t('scene.flyTo')}</button><button className="btn" onClick={() => set({ mode: 'follow', place: id })}>{t('ship.follow')}</button></>}{s && <button className="btn" onClick={() => set({ mode: 'bridge', place: id })}>{t('ship.bridge')}</button>}<NavLink className="btn" to={s ? '/calls' : '/pilotage'}>{t(s ? 'page.calls' : 'page.pilotage')}</NavLink></div></div>;
}
function BoxRows({ b }: { b: Box }) {
  const now = useTwin((s) => s.snap?.time ?? 0), v = useView<YardView>('yard');
  return <>{boxFacts(b, v).map(([k, x]) => x !== null && <Row key={k} k={k} v={x} />)}{b.at[0] === 'yard' && <Row k={t('scene.box.stay')} v={span(now - b.arrived)} />}</>;
}
/** A truck, bus or taxi of the other terminals. */
function useLorry(id: string): LorryRow | undefined { return useTwin((s) => { const v = s.snap?.views as Record<string, { lorries?: LorryRow[] }> | undefined; if (!v || !/^(GT|LT|FT|CC|BUS)-/.test(id)) return undefined; for (const k of ['bulk', 'cargo', 'liquid', 'roro', 'cruise']) { const l = v[k]?.lorries?.find((q) => q.id === id); if (l) return l; } return undefined; }); }
/** A crane, vehicle or train of the container terminal: what it does now and what it carries. */
function Mover({ id }: { id: string }) {
  const v = useView<YardView>('yard'), set = useScene((s) => s.set), c = v?.cranes.find((x) => x.id === id), q = v?.veh.find((x) => x.id === id), tr = v?.trains.find((x) => x.id === id), load = [...new Set(c?.boxes ?? q?.load.filter(Boolean) ?? [])], lo = useLorry(id), name = (n: number) => { const b = world?.containers.boxes.get(n); return b ? boxNumber(b.id, b.line) : String(n); };
  const sf = useView<SafetyView>('safety')?.units.find((u) => u.id === id), gd = useView<{ teams: { id: string; state: string }[] }>('security')?.teams.find((u) => u.id === id), sk = useView<SpillView>('spill')?.boats.find((u) => u.id === id), dg = useView<{ ship: { state: string; load: number }; held: boolean }>('dredge');
  const lf = useView<{ cabins: { id: string; state: string; n: number }[] }>('lifts')?.cabins.find((u) => u.id === id), up = useView<{ vans: { id: string; order: string }[]; orders: { id: string; asset: string; step: string }[] }>('upkeep'), wo = up?.orders.find((o) => o.id === up.vans.find((q) => q.id === id)?.order);
  const say = lf ? `${t('lft.state.' + lf.state)}, ${t('lft.inside', { n: lf.n })}` : wo ? `${t('upk.onway', { asset: assetName(wo.asset) })}, ${t('upk.step.' + wo.step).toLowerCase()}` : id.startsWith('VAN') ? t('upk.home') : gd ? t('fr.st.' + gd.state) : sf ? t('fr.st.' + sf.state) : sk ? t('fr.skim.' + sk.state) : id === 'DRG-1' && dg ? t('drg.' + (dg.held ? 'held' : dg.ship.state)) : '';
  return <>{say && <Row k={t('cranes.state')} v={say} />}{sk && <Row k={t('scene.lorry.load')} v={`${fmt(sk.load, 1)} m³`} />}{id === 'DRG-1' && dg && <Row k={t('scene.lorry.load')} v={`${fmt(dg.ship.load)} m³`} />}{lo && <><Row k={t('cranes.state')} v={t('scene.lorry.' + lo.state)} /><Row k={t('ship.speed')} v={`${fmt(lo.v * 3.6)} km/h`} /><Row k={t('scene.lorry.load')} v={`${fmt(lo.load, UNIT[id.split('-')[0]!] ? 1 : 0)}${UNIT[id.split('-')[0]!] ?? ''}`} /></>}{c && <><Row k={t('cranes.state')} v={t('crane.' + c.state)} /><Row k={t('cranes.rate')} v={fmt(c.mph)} /><Row k={t('cranes.height')} v={`${fmt(c.h, 1)} m`} /></>}{q && <Row k={t('ship.speed')} v={`${fmt(q.v * 3.6)} km/h`} />}{tr && <><Row k={t('cranes.state')} v={t('gate.phase.' + tr.phase)} /><Row k={t('gate.rail')} v={t('gate.track', { n: tr.track + 1 })} /><Row k={t('yard.goes')} v={t('gate.loaded', { n: tr.put, m: tr.take })} /></>}
    {load.map((n) => <div key={n} className="flex justify-between gap-3 border-b border-line py-1 last:border-0"><dt className="text-mute">{t('cranes.load')}</dt><dd><button className="num cursor-pointer rounded font-medium text-accent underline underline-offset-2" onClick={() => set({ selected: 'BOX-' + n })}>{name(n)}</button></dd></div>)}</>;
}
function Facts({ id }: { id: string }) {
  const b = BERTHS.find((x) => x.id === id), tk = TANKS.find((x) => x.id === id), si = SILOS.find((x) => x.id === id), bl = BUILDINGS.find((x) => x.id === id), m = (n: number) => `${fmt(n, n % 1 ? 1 : 0)} m`;
  if (b) return <><Row k={t('scene.fact.length')} v={m(b.x1 - b.x0)} /><Row k={t('scene.fact.depth')} v={t('scene.fact.belowDatum', { n: fmt(b.depth, 1) })} /></>;
  if (tk || si) { const q = (tk ?? si)!; return <><Row k={t('scene.fact.diameter')} v={m(q.r * 2)} /><Row k={t('scene.fact.height')} v={m(q.h)} /><Row k={t('scene.fact.volume')} v={`${fmt(Math.round((Math.PI * q.r * q.r * q.h) / 100) * 100)} m³`} />{tk && <Row k={t('scene.fact.roof')} v={t(tk.floating ? 'scene.fact.floating' : 'scene.fact.fixed')} />}</>; }
  if (bl) return <><Row k={t('scene.fact.size')} v={`${fmt(bl.w)} × ${fmt(bl.d)} m`} /><Row k={t('scene.fact.height')} v={m(bl.h)} /></>;
  if (id.startsWith('STS')) return <><Row k={t('scene.fact.outreach')} v="60 m" /><Row k={t('scene.fact.lift')} v="45 m" /><Row k={t('scene.fact.gauge')} v="30 m" /></>;
  if (id.startsWith('BLK')) return <><Row k={t('scene.fact.ground')} v={t('scene.fact.slots', { bays: YARD.bays, rows: YARD.wide, tiers: YARD.tiers })} /></>;
  return null;
}
export function Find() {
  const [q, setQ] = useState(''), fly = useScene((s) => s.fly), set = useScene((s) => s.set), ready = useScene((s) => s.ready);
  const v = useView<CallsView>('calls'), here = v ? v.ships.map((s) => s.id).join() : ''; const all = useMemo(() => [...FLEET.filter((s) => here.includes(s.id)).map((s) => ({ id: s.id, name: s.name, kind: 'ship' })), ...[...TUGS, ...PILOT_BOATS].map((id) => ({ id: id as string, name: assetName(id), kind: 'ship' })), ...[...ASSETS.values()].map((a) => ({ id: a.id, name: assetName(a.id), kind: a.kind }))], [here]);
  const f = q.trim().toLowerCase(); const list = all.filter((a) => !f || a.name.toLowerCase().includes(f) || a.id.toLowerCase().includes(f));
  const boxes = useMemo(() => { const d = f.replace(/\s/g, ''); if (!ready || !/\d{3,}/.test(d) || !world) return []; const out: { id: string; name: string; kind: string }[] = []; for (const b of world.containers.boxes.values()) { const n = boxNumber(b.id, b.line); if (n.replace(' ', '').toLowerCase().includes(d)) { out.push({ id: 'BOX-' + b.id, name: n, kind: 'box' }); if (out.length > 20) break; } } return out; }, [f, ready]);
  return <div className="space-y-2"><input className="field w-full" type="search" autoFocus={!matchMedia('(pointer: coarse)').matches} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('common.search')} placeholder={t('scene.findHint')} />
    <ul className="divide-y divide-line">{[...boxes, ...list].slice(0, 60).map((a) => <li key={a.id}><button className="flex min-h-10 w-full cursor-pointer items-center justify-between gap-2 rounded px-1 text-left hover:bg-sunk" onClick={() => { fly({ asset: a.id }); set({ selected: a.id }); }}><span>{a.name}</span><span className="font-mono text-xs text-mute">{a.id.startsWith('BOX') ? '' : a.id}</span></button></li>)}</ul>{!boxes.length && !list.length && <p className="text-mute">{t('scene.noMatch')}</p>}{list.length > 60 && <p className="text-sm text-mute">{t('scene.more', { n: list.length - 60 })}</p>}</div>;
}
const GROUPS: [string, LayerId[]][] = [['view', ['labels', 'xray', 'path', 'status']], ['net', ['power', 'water', 'drain', 'product']], ['sea', ['depth', 'arrows', 'trails']], ['work', ['density', 'wait']], ['safe', ['danger', 'zones', 'air']]];
const KEYS: Partial<Record<LayerId, [string, string][]>> = {
  status: [[TONE.ok, 'ok'], [TONE.p1, 'p1'], [TONE.p2, 'p2'], [TONE.p3, 'p3'], [TONE.p4, 'p4']], density: [['#35c46f', 'd0'], ['#a8d04a', 'd1'], ['#ffd84d', 'd2'], ['#ff9f1c', 'd3'], ['#ff3b30', 'd4'], ['#6b7780', 'dx']],
  wait: [['#a8d04a', 'w0'], ['#ffd84d', 'w1'], ['#ff9f1c', 'w2'], ['#ff3b30', 'w3']], danger: [[TONE.p1, 'g0'], [TONE.p2, 'g1']], zones: [[TONE.land, 'z0'], [TONE.sea, 'z1'], [TONE.p1, 'z2']], air: [[TONE.noise, 'a0'], [TONE.dust, 'a1'], [TONE.ok, 'a2']], trails: [['#ffffff', 't0'], ['#9ee7ff', 't1']], path: [[TONE.up, 'up'], [TONE.down, 'down']],
};
const DEPTHS = [['#d95933', '< 5'], ['#f2b84d', '5–10'], ['#80bf8c', '10–14'], ['#338cbf', '14–16.2'], ['#1a4d99', '> 16.2']] as const;
export function Layers() {
  const layers = useScene((s) => s.layers), layer = useScene((s) => s.layer), auto = useScene((s) => s.auto), quality = useScenePrefs((s) => s.quality), setP = useScenePrefs((s) => s.set);
  const w = useView<{ preset: string }>('weather'), time = useTwin((s) => s.snap?.time ?? 0);
  const skip = (h: number) => { const l = (time + PARAMS.localOffset) % 86400, d = (h * 3600 - l + 86400) % 86400 || 86400; void control({ skipTo: { at: Math.round(time + d) } }); };
  return <div className="space-y-4">
    <h3 className="font-semibold">{t('scene.layers')}</h3>
    {GROUPS.map(([g, ids]) => <fieldset key={g}><legend className="text-sm font-semibold text-mute">{t('scene.group.' + g)}</legend>{ids.map((l) => <div key={l}><label className="flex min-h-9 cursor-pointer items-start gap-2 py-1.5 max-lg:min-h-11"><input type="checkbox" className="mt-1 size-4 accent-(--accent)" checked={layers[l]} onChange={() => layer(l)} /><span>{t('scene.layer.' + l)}{l === 'power' && layers[l] && <span className="block text-sm">{(['grid', 'gen', 'dead', 'fault'] as const).map((k) => <span key={k} className="flex items-center gap-2"><span aria-hidden="true" className="h-1.5 w-7 rounded-sm" style={{ background: { grid: '#f2cf3a', gen: '#ff7a1c', dead: '#77838a', fault: '#ff3b2a' }[k] }} />{t('pwr.key.' + k)}</span>)}</span>}</span></label>
      {layers[l] && KEYS[l] && <div className="mb-1.5 ml-6 text-sm"><ul>{KEYS[l].map(([c, k]) => <li key={k} className="flex items-center gap-1.5"><span aria-hidden="true" className="size-3 shrink-0 rounded-sm border border-line" style={{ background: c }} />{t('scene.key.' + k)}</li>)}</ul>{l !== 'path' && <p className="mt-0.5 text-mute">{t('scene.about.' + l)}</p>}</div>}</div>)}</fieldset>)}
    {layers.depth && <div><h3 className="mb-1 text-sm font-semibold">{t('scene.depthKey')}</h3><ul className="num flex flex-wrap gap-x-3 gap-y-1 text-sm">{DEPTHS.map(([c, k]) => <li key={k} className="flex items-center gap-1.5"><span className="size-3 rounded-sm" style={{ background: c }} />{k} m</li>)}</ul></div>}
    <div><h3 className="mb-1.5 font-semibold">{t('scene.hour')}</h3><div className="flex flex-wrap gap-1.5">{[6, 12, 18, 22].map((h) => <button key={h} className="btn num" onClick={() => skip(h)}>{String(h).padStart(2, '0')}:00</button>)}</div><p className="mt-1 text-sm text-mute">{t('scene.hourHint')}</p></div>
    <div><h3 className="mb-1.5 font-semibold">{t('weather.choose')}</h3><select className="field w-full" aria-label={t('weather.choose')} value={w?.preset} onChange={(e) => void command('SEA', 'weather.preset', e.target.value)}>{PRESETS.map((p) => <option key={p} value={p}>{t('weather.' + p)}</option>)}</select><p className="mt-1 text-sm text-mute">{t('weather.chooseHint')}</p></div>
    <div><h3 className="mb-1.5 font-semibold">{t('scene.quality')}</h3><Seg<QualityChoice> label={t('scene.quality')} value={quality} onChange={(q) => setP({ quality: q })} options={(['auto', 'low', 'medium', 'high'] as const).map((v) => ({ v, text: v === 'auto' && quality === 'auto' ? `${t('scene.q.auto')} (${t('scene.q.' + auto).toLowerCase()})` : t('scene.q.' + v) }))} /><p className="mt-1 text-sm text-mute">{t('scene.qualityHint')}</p></div>
    <div><h3 className="mb-1.5 font-semibold">{t('sound.name')}</h3><SoundSwitch /></div>
  </div>;
}
export function Views({ link }: { link: () => string }) {
  const views = useScenePrefs((s) => s.views), setP = useScenePrefs((s) => s.set), fly = useScene((s) => s.fly); const [name, setName] = useState(''), [done, setDone] = useState(false);
  return <div className="space-y-3"><form className="flex gap-1.5" onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; setP({ views: [...views.filter((v) => v.name !== name.trim()), { name: name.trim(), cam: camNow.cam.map((n) => Math.round(n * 10) / 10) as typeof camNow.cam }].slice(-20) }); setName(''); }}><input className="field min-w-0 flex-1" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder={t('scene.viewName')} aria-label={t('scene.viewName')} /><button className="btn" disabled={!name.trim()}>{t('common.save')}</button></form>
    {views.length ? <ul className="divide-y divide-line">{views.map((v) => <li key={v.name} className="flex items-center gap-1.5 py-1"><button className="min-h-9 flex-1 cursor-pointer rounded text-left hover:bg-sunk" onClick={() => fly({ cam: v.cam })}>{v.name}</button><button className="btn" aria-label={`${t('scene.remove')} ${v.name}`} onClick={() => setP({ views: views.filter((x) => x !== v) })}><Icon name="close" size={16} /></button></li>)}</ul> : <p className="text-mute">{t('scene.noViews')}</p>}
    <button className="btn w-full" onClick={() => { void navigator.clipboard?.writeText(link()).then(() => { setDone(true); setTimeout(() => setDone(false), 2500); }); }}><Icon name={done ? 'check' : 'trace'} size={16} />{t(done ? 'scene.copied' : 'scene.copy')}</button><p className="text-sm text-mute">{t('scene.copyHint')}</p></div>;
}
export { INSIDE };
