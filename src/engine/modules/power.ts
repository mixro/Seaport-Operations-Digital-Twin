import { clamp, powi } from '../core/math';
import { refuse, type Ctx, type Module } from '../core/module';
import type { SimTime } from '../core/types';
import type { Call, CallsState } from '../marine/types';
import type { Crane, TerminalState } from '../terminal/types';
import type { UserId } from '@/seed/control';
import type { ClimateState } from './climate';
import type { EnergyState } from './energy';
import { BASE, CABLES, CLASSES, HOTEL, MAST_FEED, MAST_KW, NORMAL_OPEN, POWER as P, SHORE, SHORE_NEEDS, SHORE_STEPS, SHORE_TIME, SS, subOfCrane, subOfReefer, SWITCHES, TERMINAL, type LoadClass, type ShoreId, type ShoreStep, type SubId } from '@/seed/power';

/** Where a bus gets its power from: one of the two transformers or the generators. */
export type Origin = 'T1' | 'T2' | 'G' | null;
type Side = 'A' | 'B';
export interface Gen { mode: 'auto' | 'on' | 'off'; state: 'off' | 'start' | 'ready' | 'on' | 'cool' | 'fail'; at: SimTime; mw: number; hours: number }
export interface Shore { auto: boolean; call: string | null; done: Partial<Record<ShoreStep, boolean>>; doing: ShoreStep | 'leave' | null; at: SimTime; share: number; stop: boolean; again: SimTime; told: boolean; kw: number }
export interface PowerState {
  sw: Record<string, boolean>; auto: boolean; dead: [number, number]; well: [number, number]; gens: Gen[]; fuel: number; tap: [number, number]; volt: [number, number]; hz: number;
  on: Record<string, boolean>; shed: Record<string, SimTime>; next: SimTime; over: [number, number, number]; fed: Record<SubId, Origin>; side: Record<SubId, Side>; lock: string[]; passed: string[]; cause: Record<string, number>;
  soc: number; battery: { mode: 'auto' | 'charge' | 'discharge' | 'off'; limit: number; mw: number }; ups: number; upsOn: boolean; comp: boolean; filter: boolean; rescue: string; shore: Record<ShoreId, Shore>; ships: Record<string, 'own' | 'shore' | 'dark'>; dark: Record<string, SimTime>;
  was: Record<string, [number, number, number]>; one: number[]; six: number[]; reefers: Partial<Record<SubId, number>>; cold: Partial<Record<SubId, number>>;
  meter: { grid: number; solar: number; gen: number; batIn: number; batOut: number; back: number; load: number; loss: number; stored: number }; air: { co2: number; saved: number; nox: number; money: number; shore: number };
  now: { load: number; back: number; loss: number; grid: number; solar: number; gen: number; tx: [number, number]; cab: number[]; kv: Record<string, number>; mw: Record<string, number>; pf: number; thd: number; lamps: boolean; mvar: number; by: Partial<Record<UserId, number>> };
}
const KEYS = Object.fromEntries(SS.map((q) => [q, Object.fromEntries((['short', 'essential', 'normal', 'shore'] as LoadClass[]).map((c) => [c, `${q}.${c}`]))])) as Record<SubId, Record<LoadClass, string>>;
const key = (sub: SubId, cls: LoadClass) => KEYS[sub][cls];
const FLAGS = Object.fromEntries(SS.flatMap((q) => Object.values(KEYS[q]).map((k) => [k, 'pwr.' + k])));
const GROUPS = CLASSES.filter((c) => c !== 'shore').flatMap((c) => SS.map((s) => [s, c] as const));
const SPS = Object.keys(SHORE) as ShoreId[];
const freshShore = (): Shore => ({ auto: true, call: null, done: {}, doing: null, at: 0, share: 0, stop: false, again: 0, told: false, kw: 0 });

export const power: Module<PowerState> = {
  id: 'power', period: 1,
  create: () => ({
    sw: Object.fromEntries(SWITCHES.map((q) => [q, !NORMAL_OPEN.includes(q)])), auto: true, dead: [0, 0], well: [999, 999], gens: Array.from({ length: P.gen.n }, () => ({ mode: 'auto', state: 'off', at: 0, mw: 0, hours: 0 })), fuel: P.gen.tank * 0.92, tap: [2, 2], volt: [1, 1], hz: P.hz,
    on: Object.fromEntries(GROUPS.map(([s, c]) => [key(s, c), true])), shed: {}, next: 0, over: [0, 0, 0], fed: Object.fromEntries(SS.map((s, i) => [s, i < 4 ? 'T1' : 'T2'])) as Record<SubId, Origin>, side: Object.fromEntries(SS.map((s, i) => [s, i < 4 ? 'A' : 'B'])) as Record<SubId, Side>, lock: [], passed: [], cause: {},
    soc: 60, battery: { mode: 'auto', limit: P.battery.limit, mw: 0 }, ups: 100, upsOn: true, comp: true, filter: true, rescue: '', shore: { 'SP-C': freshShore(), 'SP-P': freshShore() }, ships: {}, dark: {},
    was: {}, one: [], six: [], reefers: {}, cold: {}, meter: { grid: 0, solar: 0, gen: 0, batIn: 0, batOut: 0, back: 0, load: 0, loss: 0, stored: (P.battery.mwh * 1000 * 60) / 100 }, air: { co2: 0, saved: 0, nox: 0, money: 0, shore: 0 },
    now: { load: 0, back: 0, loss: 0, grid: 0, solar: 0, gen: 0, tx: [0, 0], cab: CABLES.map(() => 0), kv: {}, mw: {}, pf: 1, thd: 1, lamps: false, mvar: 0, by: {} },
  }),
  step(ctx, s) {
    supplies(ctx, s); generators(ctx, s); network(ctx, s);
    const want = demand(ctx, s); shoreAll(ctx, s); switching(ctx, s, want); solve(ctx, s, want); publish(ctx, s);
  },
  commands: {
    auto(_c, s, cmd, event) { s.auto = cmd.value === true; event(); },
    switch(ctx, s, cmd, event) {
      const q = cmd.target, close = cmd.value === true; if (!(q in s.sw)) return refuse('refuse.noAsset', { asset: q }); if (s.sw[q] === close) return refuse('refuse.pwrSame');
      const main = ['Q-IN1', 'Q-IN2', 'Q-BC', 'Q-GEN'].includes(q); if (main && s.auto) return refuse('refuse.pwrAuto');
      if (close) {
        const inn = [s.sw['Q-IN1'], s.sw['Q-IN2']];
        if (q === 'Q-BC' && inn[0] && inn[1]) return refuse('refuse.pwrBoth'); if ((q === 'Q-IN1' && s.sw['Q-BC'] && inn[1]) || (q === 'Q-IN2' && s.sw['Q-BC'] && inn[0])) return refuse('refuse.pwrBoth');
        if (main && q !== 'Q-GEN' && s.sw['Q-GEN'] && q !== 'Q-BC') return refuse('refuse.pwrGen'); if (q === 'Q-GEN') { if (!s.gens.some((g) => g.state === 'ready' || g.state === 'on')) return refuse('refuse.pwrNoGen'); if ((inn[0] && alive(ctx, 0)) || (s.sw['Q-BC'] && inn[1] && alive(ctx, 1))) return refuse('refuse.pwrGen'); }
        if (!main && CABLES.every((_, i) => ['A', 'B'].every((e) => `Q-${i + 1}${e}` === q || s.sw[`Q-${i + 1}${e}`]))) return refuse('refuse.pwrRing');
      }
      s.sw[q] = close; const e = event(); if (!close) s.cause[q] = e; s.lock = s.lock.filter((l) => l !== q); if (q === 'Q-GEN' && close) for (const g of s.gens) if (g.state === 'ready') { g.state = 'on'; g.at = ctx.time; }
      for (const id of SS) s.cause[id] = e;
    },
    /** Puts every switch of the ring back to its normal place. */
    normal(ctx, s, _cmd, event) { if (CABLES.some((c) => ctx.fault('cable.fault', c))) return refuse('refuse.pwrFault'); for (const q of SWITCHES) if (/^Q-\d/.test(q)) s.sw[q] = !NORMAL_OPEN.includes(q); s.lock = []; s.passed = []; event(); },
    gen(ctx, s, cmd, event) { const g = s.gens[Number(cmd.target.split('-')[1]) - 1]; if (!g) return refuse('refuse.noAsset', { asset: cmd.target }); const m = cmd.value; if (m !== 'auto' && m !== 'on' && m !== 'off') return refuse('refuse.unknown', { action: String(m) }); g.mode = m; event(); void ctx; },
    battery(_c, s, cmd, event) { const v = cmd.value as { mode?: PowerState['battery']['mode']; limit?: number }; if (v.mode && ['auto', 'charge', 'discharge', 'off'].includes(v.mode)) s.battery.mode = v.mode; if (v.limit !== undefined) { if (!(v.limit >= 2 && v.limit <= 40)) return refuse('refuse.range', { min: 2, max: 40 }); s.battery.limit = v.limit; } event(); },
    quality(_c, s, cmd, event) { const v = cmd.value as { comp?: boolean; filter?: boolean }; if (v.comp !== undefined) s.comp = v.comp; if (v.filter !== undefined) s.filter = v.filter; event(); },
    rescue(ctx, s, cmd, event) {
      const c = ctx.peek<TerminalState>('yard')?.cranes.find((q) => q.id === cmd.target); if (!c || c.kind !== 'sts') return refuse('refuse.notSts'); if (c.state !== 'power') return refuse('refuse.pwrHas'); if (s.rescue) return refuse('refuse.pwrOne', { asset: s.rescue });
      const g = s.gens.filter((q) => q.state === 'on').length, sub = subOfCrane('sts', c.row + 1, c.row); if (!s.fed[sub]) return refuse('refuse.pwrDead'); if (s.fed[sub] === 'G' && s.now.gen + 0.35 > g * P.gen.mw) return refuse('refuse.pwrFull'); s.rescue = c.id; event();
    },
    shore(ctx, s, cmd, event) {
      const id = cmd.target as ShoreId, h = s.shore[id]; if (!h) return refuse('refuse.noAsset', { asset: cmd.target }); const v = String(cmd.value);
      if (v === 'auto') { h.auto = true; event(); return; } if (v === 'manual') { h.auto = false; event(); return; }
      if (v === 'stop') { h.stop = true; const e = event(); trip(ctx, s, id, 'stop', e); return; } if (v === 'reset') { h.stop = false; event(); return; }
      if (h.auto) return refuse('refuse.auto'); if (h.doing) return refuse('refuse.busyStep'); if (v === 'leave') { if (!Object.values(h.done).some(Boolean)) return refuse('refuse.doneAlready'); h.doing = 'leave'; h.at = ctx.time; event(); return; }
      const st = v as ShoreStep; if (!SHORE_STEPS.includes(st)) return refuse('refuse.unknown', { action: v }); if (!h.call) return refuse('refuse.pwrNoShip'); if (h.done[st]) return refuse('refuse.doneAlready');
      const miss = missing(ctx, s, id, st); if (miss.length) return refuse('refuse.shore', {}, miss); h.doing = st; h.at = ctx.time; event();
    },
  },
  view: (ctx, s) => view(ctx, s),
};

// Supplies and switchgear ------------------------------------------------------------------------------------------------
/** True while the grid feeder and its transformer both work. */
const alive = (ctx: Ctx, i: 0 | 1) => !ctx.fault('grid.fail', 'GRID') && !ctx.fault('grid.lost', i ? 'HV-B' : 'HV-A') && !ctx.fault('tx.trip', `TX-${i + 1}`);
const whyDead = (ctx: Ctx, i: 0 | 1) => ctx.faultEvent('grid.fail', 'GRID') ?? ctx.faultEvent('grid.lost', i ? 'HV-B' : 'HV-A') ?? ctx.faultEvent('tx.trip', `TX-${i + 1}`);
function supplies(ctx: Ctx, s: PowerState) {
  for (const i of [0, 1] as const) { if (alive(ctx, i)) { s.dead[i] = 0; s.well[i]++; } else { s.well[i] = 0; if (++s.dead[i] === 1) { const e = ctx.emit('power.lost', `TX-${i + 1}`, {}, whyDead(ctx, i)); for (const id of SS) if (s.fed[id] === (i ? 'T2' : 'T1')) s.cause[id] = e; s.cause.main = e; } } }
  if (!s.auto) return; const q = s.sw, late = (i: 0 | 1) => s.dead[i] >= P.auto.lost, back = (i: 0 | 1) => s.well[i] >= P.auto.back;
  for (const i of [0, 1] as const) if (late(i)) q[`Q-IN${i + 1}`] = false;
  for (const i of [0, 1] as const) { const o = (1 - i) as 0 | 1; if (late(i) && !s.dead[o] && q[`Q-IN${o + 1}`] && !q['Q-BC'] && !q['Q-GEN']) { q['Q-BC'] = true; ctx.emit('power.transfer', 'SS-M', { n: o + 1 }, s.cause.main); } }
  if (late(0) && late(1)) q['Q-BC'] = true;
  for (const i of [0, 1] as const) if (back(i) && !q[`Q-IN${i + 1}`]) {
    q[`Q-IN${i + 1}`] = true; const o = 1 - i; if (q['Q-GEN']) { q['Q-GEN'] = false; for (const g of s.gens) if (g.state === 'on' || g.state === 'ready') { g.state = 'cool'; g.at = ctx.time; } } if (q[`Q-IN${o + 1}`]) q['Q-BC'] = false; ctx.emit('power.back', `TX-${i + 1}`, {}, s.cause.main);
  }
}
function generators(ctx: Ctx, s: PowerState) {
  const need = (s.dead[0] >= P.auto.lost && s.dead[1] >= P.auto.lost) || (s.auto && s.sw['Q-GEN']!), r = ctx.rng('power'), live = s.sw['Q-GEN'] && s.gens.some((g) => g.state === 'on');
  s.gens.forEach((g, i) => {
    const id = `GEN-${i + 1}`, bad = ctx.fault('gen.fail', id) > 0, run = g.mode === 'on' || (g.mode === 'auto' && need), age = ctx.time - g.at;
    if (bad && g.state !== 'fail') { if (g.state !== 'off' || run) { g.state = 'fail'; g.at = ctx.time; g.mw = 0; ctx.emit('gen.failed', id, {}, ctx.faultEvent('gen.fail', id)); } }
    else if (g.state === 'fail') { if (!bad) g.state = 'off'; }
    else if (g.state === 'off' && run && s.fuel > 50) { g.state = 'start'; g.at = ctx.time + r.int(P.gen.start[0], P.gen.start[1]); ctx.emit('gen.start', id, {}, s.cause.main); }
    else if (g.state === 'start' && age >= 0) { g.state = 'ready'; g.at = ctx.time; }
    else if (g.state === 'ready' && s.auto && need) { if (!live && !s.sw['Q-GEN']) { s.sw['Q-GEN'] = true; g.state = 'on'; g.at = ctx.time; ctx.emit('gen.on', id, {}, s.cause.main); } else if (s.sw['Q-GEN'] && age >= P.gen.sync) { g.state = 'on'; g.at = ctx.time; ctx.emit('gen.on', id, {}, s.cause.main); } }
    else if (g.state === 'ready' && !s.auto && s.sw['Q-GEN'] && age >= P.gen.sync) { g.state = 'on'; g.at = ctx.time; }
    else if ((g.state === 'on' || g.state === 'ready') && !run) { g.state = 'cool'; g.at = ctx.time; }
    else if (g.state === 'cool' && (age > P.gen.cool || s.fuel <= 0)) g.state = 'off'; if (s.fuel <= 0 && g.state === 'on') g.state = 'fail';
    if (g.state !== 'off' && g.state !== 'fail') { g.hours += 1 / 3600; s.fuel = Math.max(0, s.fuel - ((g.mw * 1000 + 120) * P.gen.litre) / 3600); }
  });
}
/** Finds out which substation is fed from where. A cable with a fault trips the feeder that puts it under voltage. */
function network(ctx: Ctx, s: PowerState) {
  const q = s.sw;
  for (let again = 0; again < 3; again++) {
    const g = q['Q-GEN'] && s.gens.some((x) => x.state === 'on'), a0: Origin = q['Q-IN1'] && alive(ctx, 0) ? 'T1' : g ? 'G' : null, b0: Origin = q['Q-IN2'] && alive(ctx, 1) ? 'T2' : null, a = a0 ?? (q['Q-BC'] ? b0 : null), b = b0 ?? (q['Q-BC'] ? a0 : null);
    const fed = Object.fromEntries(SS.map((id) => [id, null])) as Record<SubId, Origin>; let hit = -1, from: Side = 'A';
    const walk = (side: Side, src: Origin) => { if (!src) return; for (let k = 0; k < 7; k++) { const i = side === 'A' ? k : 6 - k, near = `Q-${i + 1}${side}`, far = `Q-${i + 1}${side === 'A' ? 'B' : 'A'}`; if (!q[near]) return; if (ctx.fault('cable.fault', CABLES[i]!)) { hit = i; from = side; return; } if (!q[far]) return; const id = SS[side === 'A' ? i : i - 1]; if (!id || fed[id]) return; fed[id] = src; s.side[id] = side; } };
    walk('A', a); if (hit < 0) walk('B', b); s.volt[0] = a ? s.volt[0] || 1 : 0; s.volt[1] = b ? s.volt[1] || 1 : 0;
    if (hit < 0) { s.fed = fed; return; }
    const f = from as Side, br = f === 'A' ? 'Q-1A' : 'Q-7B'; q[br] = false; s.lock = [...new Set([...s.lock, br])]; const cause = ctx.faultEvent('cable.fault', CABLES[hit]!); s.passed = CABLES.filter((_, i) => (f === 'A' ? i < hit : i > hit)).map((c) => c); s.passed.push(CABLES[hit]!);
    const e = ctx.emit('power.trip', br, { side: f }, cause); s.cause[br] = e; for (const id of SS) if (s.side[id] === f) s.cause[id] = e;
  }
}

// Loads ------------------------------------------------------------------------------------------------------------------
const HOOK = { sts: 11, rtg: 8, rmg: 9 }, TROLLEY = { sts: 18, rtg: 9, rmg: 12 }, FRAME = { sts: 1150, rtg: 130, rmg: 250 }, AUX = { sts: [35, 75], rtg: [12, 26], rmg: [15, 32] } as const, DOWN = 0.78, UP = 0.86;
/** Power of one crane from the mass and speed of what it moves. Lowering gives power back. Tonnes, metres and seconds give kW. */
export function cranePower(c: Pick<Crane, 'kind' | 'vx' | 'vy' | 'vh' | 'state' | 'phase'>, load: number, was: readonly [number, number, number]): number {
  if (c.state === 'power') return 0; const G = 9.81, m = HOOK[c.kind] + (c.phase >= 4 ? load : 0), mt = m + TROLLEY[c.kind], mg = mt + FRAME[c.kind], [ax, ay, ah] = [c.vx - was[0], c.vy - was[1], c.vh - was[2]];
  const part = (kw: number) => (kw > 0 ? kw / UP : kw * DOWN); const busy = c.state === 'work' || c.state === 'move' || c.state === 'boom';
  return part(m * G * c.vh + m * 1.5 * ah * c.vh) + part(mt * (0.008 * G * Math.abs(c.vy) + ay * c.vy)) + part(mg * (0.01 * G * Math.abs(c.vx) + ax * c.vx)) + (c.state === 'boom' ? 180 : 0) + AUX[c.kind][busy ? 1 : 0];
}
interface Want { kw: Record<string, number>; back: Record<string, number>; drives: number; /** kW of each load group by what uses it */ by: Record<string, Partial<Record<UserId, number>>> }
function demand(ctx: Ctx, s: PowerState): Want {
  const kw: Record<string, number> = {}, back: Record<string, number> = {}, day = ctx.num('env.sun') > 0.03 && ctx.num('env.vis', 9999) > 1500, work = clamp(ctx.num('env.temp', 28) - 18, 0, 20) / 10; const by: Want['by'] = {}; let drives = 0; const add = (id: SubId, c: LoadClass, v: number, use: UserId) => { const k = KEYS[id][c], u = (by[k] ??= {}); kw[k] = (kw[k] ?? 0) + v; u[use] = (u[use] ?? 0) + v; };
  for (const id of SS) for (const c of CLASSES) { const v = BASE[id][c]; if (v) add(id, c, c === 'normal' ? v * (day ? 0.75 + 0.25 * work : 0.55) : v, 'base'); }
  const en = ctx.peek<EnergyState>('energy'); s.now.lamps = en ? en.light.some((v) => v > 0.02) : !day; if (en) MAST_FEED.forEach((m, i) => { const v = en.light[i]!; if (v > 0) add(m.sub, m.cls, MAST_KW * v, 'lights'); });
  const cl = ctx.peek<ClimateState>('climate'); if (cl) for (const k in cl.kw) { const [id, c] = k.split('.') as [SubId, LoadClass]; add(id, c, cl.kw[k]!, 'climate'); } add('SS-5', 'essential', ctx.num('load.LIFTS'), 'base'); add('SS-3', 'normal', ctx.num('load.CHARGE'), 'fleet');
  const y = ctx.peek<TerminalState>('yard');
  if (y) {
    let six = 0, first = 0; for (const c of y.cranes) {
      const id = subOfCrane(c.kind, c.kind === 'sts' ? c.row + 1 : 0, c.row), load = c.boxes.reduce((a, b) => a + (y.boxes[b]?.weight ?? 0), 0), v = cranePower(c, c.lift && (c.lift.kind === 'open' || c.lift.kind === 'close') ? 24 : load, s.was[c.id] ?? [0, 0, 0]); s.was[c.id] = [c.vx, c.vy, c.vh];
      const slow = s.rescue === c.id ? 0.3 : 1; if (v > 0) add(id, 'normal', v * slow, c.kind === 'sts' ? 'cranes' : 'yard'); else back[key(id, 'normal')] = (back[key(id, 'normal')] ?? 0) - v * slow; drives += Math.abs(v); if (c.kind === 'sts') { six += v; if (c.row === 1) first = v; }
    }
    s.one.push(Math.round(first)); s.six.push(Math.round(six)); if (s.six.length > 180) { s.one.shift(); s.six.shift(); }
    if (ctx.time % 300 === 0 || s.reefers['SS-3'] === undefined) { const n: Partial<Record<SubId, number>> = { 'SS-3': 0, 'SS-4': 0 }; for (const k in y.boxes) { const b = y.boxes[k]!; if (b.type === 'reefer' && b.at[0] === 'yard') { const id = subOfReefer(b.at[1]); n[id]!++; } } s.reefers = n; }
    const warm = 1 + (ctx.num('env.temp', 28) - 28) * 0.025; for (const id of ['SS-3', 'SS-4'] as const) { const off = !s.on[key(id, 'essential')], c = (s.cold[id] = clamp((s.cold[id] ?? 0) + (off ? 1 / 3600 : -1 / 5400), 0, 1)); add(id, 'essential', s.reefers[id]! * 4.2 * warm * (1 + 0.7 * c), 'reefers'); }
  }
  add('SS-6', 'essential', ctx.num('load.FIRE') + ctx.num('load.DRAIN'), 'water'); for (const b in TERMINAL) add(TERMINAL[b]!, 'normal', ctx.num('load.' + b), 'terminals');
  add('SS-6', 'essential', ctx.num('load.WTR'), 'water'); add('SS-6', 'short', P.ups.kw + (s.ups < 100 ? P.ups.charge : 0), 'it');
  return { kw, back, drives, by };
}
/** Gives load groups their power back one after the other, and takes some off when the source cannot carry them. */
function switching(ctx: Ctx, s: PowerState, w: Want) {
  const now = ctx.time, nG = s.gens.filter((g) => g.state === 'on').length, cap = (o: Origin) => (o === 'G' ? nG * P.gen.mw * 1000 : P.tx.mva * 950);
  const sum = (o: Origin) => GROUPS.reduce((a, [id, c]) => a + (s.fed[id] === o && s.on[key(id, c)] ? (w.kw[key(id, c)] ?? 0) : 0), 0) + SPS.reduce((a, p) => a + (s.fed[SHORE[p].sub] === o ? s.shore[p].kw : 0), 0);
  for (const [id, c] of GROUPS) { const k = key(id, c), o = s.fed[id]; if (s.on[k] && (!o || (o === 'G' && c === 'normal'))) s.on[k] = false; }
  if (now >= s.next) for (const [id, c] of GROUPS) {
    const k = key(id, c), o = s.fed[id]; if (s.on[k] || !o || (s.shed[k] && now < s.shed[k]!)) continue; if (o === 'G' && c === 'normal') continue; if (o === 'G' && sum(o) + (w.kw[k] ?? 0) > cap(o) * 0.9) continue;
    s.on[k] = true; delete s.shed[k]; s.next = now + (o === 'G' ? P.auto.step : P.auto.stage); if (c === 'normal') ctx.emit('power.on', id, {}, s.cause[id]); break;
  }
  (['T1', 'T2', 'G'] as const).forEach((o, i) => {
    const lim = o === 'G' ? 1 : 1.1, over = sum(o) > cap(o) * lim && cap(o) > 0; s.over[i] = over ? s.over[i]! + 1 : 0; if (s.over[i]! < (o === 'G' ? 2 : 20)) return; s.over[i] = 0;
    const sp = SPS.filter((p) => s.fed[SHORE[p].sub] === o && s.shore[p].done.close).sort((a, b) => s.shore[a].kw - s.shore[b].kw)[0]; if (sp) { trip(ctx, s, sp, 'load', s.cause.main); return; }
    for (const [id, c] of [...GROUPS].reverse()) { const k = key(id, c); if (s.fed[id] === o && s.on[k] && c !== 'short') { s.on[k] = false; s.shed[k] = now + 300; s.cause[id] = ctx.emit('power.shed', id, {}, s.cause.main); return; } }
  });
}

// Shore power --------------------------------------------------------------------------------------------------------------
const fast = (c: Call) => !!c.moor && ['alongside', 'working', 'complete', 'waitSail'].includes(c.status) && c.moor.lines >= 4;
/** What is still missing before a step may start. The breaker needs everything. */
export function needs(ctx: Ctx, s: PowerState, id: ShoreId): Record<(typeof SHORE_NEEDS)[number], boolean> {
  const h = s.shore[id], q = SHORE[id], c = ctx.peek<CallsState>('calls')?.calls.find((x) => x.id === h.call), o = s.fed[q.sub];
  const others = SPS.reduce((a, p) => a + (p !== id && s.shore[p].done.close && s.fed[SHORE[p].sub] === o ? SHORE[p].mva - s.shore[p].kw / 950 : 0), 0), used = SS.reduce((a, x) => a + (s.fed[x] === o ? (s.now.mw[x] ?? 0) : 0), 0) + P.peak; // without solar power, which a cloud can take away
  return { moored: !!c && fast(c), cable: !!h.done.cable, bond: !!h.done.bond && !ctx.fault('sp.bond', id), loop: !!h.done.plug && !h.stop, ship: !!h.done.permit, shore: !!h.done.permit, earth: !!h.done.earth, supply: o !== null && o !== 'G' && s.on[key(q.sub, 'normal')]!, match: !!h.done.converter, stop: !h.stop, room: h.done.close || used + others + q.mva <= P.firm };
}
const BEFORE: Record<ShoreStep, readonly (typeof SHORE_NEEDS)[number][]> = { cable: ['moored', 'stop'], bond: ['cable', 'stop'], plug: ['cable', 'bond', 'stop'], permit: ['loop', 'bond', 'stop'], converter: ['supply', 'stop'], earth: ['loop', 'bond', 'ship', 'shore', 'stop'], close: SHORE_NEEDS, transfer: [] };
function missing(ctx: Ctx, s: PowerState, id: ShoreId, st: ShoreStep): string[] { const n = needs(ctx, s, id), l = BEFORE[st].filter((k) => !(st === 'bond' && k === 'bond') && !n[k]).map((k) => 'need.' + k); if (st === 'transfer' && !s.shore[id].done.close) l.push('need.closed'); return l; }
function trip(ctx: Ctx, s: PowerState, id: ShoreId, why: string, cause?: number) {
  const h = s.shore[id], was = h.done.close; for (const k of ['close', 'transfer', 'converter', 'earth'] as const) delete h.done[k]; if (h.doing && h.doing !== 'cable' && h.doing !== 'leave') h.doing = null; h.again = ctx.time + 300; h.share = 0; if (!was) return;
  const e = ctx.emit('shore.trip', id, { why }, cause); s.cause[id] = e; if (h.call) { s.ships[h.call] = 'dark'; s.dark[h.call] = ctx.time + 45; }
}
function shoreAll(ctx: Ctx, s: PowerState) {
  const now = ctx.time, list = ctx.peek<CallsState>('calls')?.calls ?? [];
  for (const id of SPS) {
    const h = s.shore[id], q = SHORE[id]; let c = list.find((x) => x.id === h.call); if (!c || !fast(c)) { if (h.done.close) trip(ctx, s, id, 'ship'); h.call = null; h.done = {}; h.doing = null; h.share = 0; h.told = false; h.stop = false; c = list.find((x) => x.berth === q.berth && q.kinds.includes(x.kind) && fast(x) && x.status !== 'complete' && x.status !== 'waitSail'); if (c) { h.call = c.id; h.again = now + 60; } }
    if (c) {
      const n = needs(ctx, s, id); if (h.done.close && !(n.moored && n.supply && n.bond && n.loop && n.stop)) trip(ctx, s, id, !n.supply ? 'supply' : !n.bond ? 'bond' : !n.stop ? 'stop' : 'loop', !n.supply ? s.cause[q.sub] : ctx.faultEvent('sp.bond', id));
      const go = (c.status === 'complete' || c.status === 'waitSail') && Object.values(h.done).some(Boolean); if (go && h.doing !== 'leave') { h.doing = 'leave'; h.at = now; }
      if (h.auto && !h.doing && !go && c.status !== 'complete' && c.status !== 'waitSail' && now >= h.again) { const st = SHORE_STEPS.find((k) => !h.done[k]); if (st) { const miss = missing(ctx, s, id, st); if (!miss.length) { h.doing = st; h.at = now; h.told = false; } else if (!h.told && st === 'close') { h.told = true; ctx.emit('shore.wait', id, { ship: c.ship, why: miss[0]! }, s.cause.main); } } }
      if (h.doing === 'leave') { h.share = Math.max(0, h.share - 1 / 120); if (h.share <= 0) { if (h.done.close) ctx.emit('shore.off', id, { ship: c.ship }, c.event); s.ships[c.id] = 'own'; for (const k of ['close', 'transfer', 'converter', 'earth', 'permit'] as const) delete h.done[k]; if (now - h.at > 420) { h.done = {}; h.doing = null; } } }
      else if (h.doing === 'transfer') { h.share = Math.min(1, h.share + 1 / SHORE_TIME.transfer); if (h.share >= 1) { h.done.transfer = true; h.doing = null; s.ships[c.id] = 'shore'; ctx.emit('shore.on', id, { ship: c.ship }, c.event); } }
      else if (h.doing && now - h.at >= SHORE_TIME[h.doing]) { const st = h.doing; h.doing = null; if (!missing(ctx, s, id, st).length) h.done[st] = true; }
    }
    h.kw = c && h.done.close ? (HOTEL[c.kind] * h.share * (c.kind === 'cruise' ? 0.92 + 0.08 * clamp((ctx.num('env.temp', 28) - 22) / 10, 0, 1) : 1)) / 0.95 : 0; if (h.done.close && !h.share) h.kw = 60;
  }
  for (const c of list) { if (!c.body) { delete s.ships[c.id]; continue; } if (s.ships[c.id] === 'dark' && now > (s.dark[c.id] ?? 0)) { s.ships[c.id] = 'own'; delete s.dark[c.id]; } s.ships[c.id] ??= 'own'; } for (const k in s.ships) if (now % 60 === 0 && !list.some((c) => c.id === k)) delete s.ships[k];
  for (const c of list) if (fast(c)) { const sp = SPS.find((p) => s.shore[p].call === c.id), sh = sp ? s.shore[sp].share : 0, kw = HOTEL[c.kind]; if (s.ships[c.id] === 'dark') continue; s.air.co2 += (kw * (1 - sh) * P.co2.ship) / 3600; s.air.saved += (kw * sh * (P.co2.ship - P.co2.grid)) / 3600; s.air.nox += (kw * sh * P.nox.ship) / 3.6e6; s.air.money += (kw * sh * (P.cost.ship - P.cost.grid)) / 3600; s.air.shore += (kw * sh) / 3600; }
}

// Power flow ---------------------------------------------------------------------------------------------------------------
function solve(ctx: Ctx, s: PowerState, w: Want) {
  const n = s.now, r = ctx.rng('power'), mw: Record<string, number> = {}, q: Record<string, number> = {}; const use: Partial<Record<UserId, number>> = {}; let load = 0, back = 0, conv = 0;
  for (const id of SS) { let p = 0, v = 0; for (const c of CLASSES) { const k = key(id, c), on = s.on[k] || (c === 'normal' && s.rescue && s.fed[id] && subOfCrane('sts', Number(s.rescue.split('-')[1]), 0) === id); if (!on || c === 'shore') continue; const a = s.on[k] ? (w.kw[k] ?? 0) : 350, b = s.on[k] ? (w.back[k] ?? 0) : 0; load += a; back += b; p += a - b; if (s.on[k]) for (const u in w.by[k]) use[u as UserId] = (use[u as UserId] ?? 0) + w.by[k]![u as UserId]!; else use.cranes = (use.cranes ?? 0) + a; v += a * (c === 'normal' ? 0.42 : 0.5); } for (const sp of SPS) if (SHORE[sp].sub === id) { load += s.shore[sp].kw; use.shore = (use.shore ?? 0) + s.shore[sp].kw; p += s.shore[sp].kw; conv += s.shore[sp].kw; v += s.shore[sp].kw * 0.1; } mw[id] = p / 1000; q[id] = v / 1000; }
  // Cables carry the load of every substation behind them.
  let loss = 0; const cab = CABLES.map(() => 0), kv: Record<string, number> = {}, tot = { A: [0, 0], B: [0, 0] };
  for (const side of ['A', 'B'] as const) {
    const l = SS.filter((id) => s.fed[id] && s.side[id] === side); if (side === 'B') l.reverse(); let v = s.volt[side === 'A' ? 0 : 1] * P.bus;
    l.forEach((id, i) => { const rest = l.slice(i), p = rest.reduce((a, x) => a + mw[x]!, 0), qq = rest.reduce((a, x) => a + q[x]!, 0), k = side === 'A' ? i : 6 - i; cab[k] = Math.sqrt(p * p + qq * qq); loss += ((cab[k]! * cab[k]!) / (P.bus * P.bus)) * P.cable.r * 1000; v -= (p * P.cable.r + qq * P.cable.x) / P.bus; kv[id] = Math.max(0, v); });
    tot[side] = [l.reduce((a, x) => a + mw[x]!, 0), l.reduce((a, x) => a + q[x]!, 0)];
  }
  for (const id of SS) if (!s.fed[id]) kv[id] = 0;
  const main = (side: Side): Origin => { const own = side === 'A' ? 'T1' : 'T2', i = side === 'A' ? 0 : 1; if (s.sw[`Q-IN${i + 1}`] && alive(ctx, i as 0 | 1)) return own; if (side === 'A' && s.sw['Q-GEN'] && s.gens.some((g) => g.state === 'on')) return 'G'; if (!s.sw['Q-BC']) return null; const o = 1 - i; if (s.sw[`Q-IN${o + 1}`] && alive(ctx, o as 0 | 1)) return side === 'A' ? 'T2' : 'T1'; return side === 'B' && s.sw['Q-GEN'] && s.gens.some((g) => g.state === 'on') ? 'G' : null; };
  const by: Record<'T1' | 'T2' | 'G', [number, number]> = { T1: [0, 0], T2: [0, 0], G: [0, 0] }, src = { A: main('A'), B: main('B') }; for (const side of ['A', 'B'] as const) { const o = src[side]; if (o) { by[o][0] += tot[side][0]!; by[o][1] += tot[side][1]!; } }
  const grid = src.A === 'T1' || src.A === 'T2' || src.B === 'T2' || src.B === 'T1', sun = grid ? P.solar.mwp * ctx.num('env.sun') * (1 - 0.72 * ctx.num('env.cloud')) * 0.9 : 0, host = src.A === 'T1' || src.A === 'T2' ? src.A : (src.B as 'T1' | 'T2');
  // The battery cuts the peaks: it gives power above the limit and takes it back when there is room.
  const b = s.battery, net = load / 1000 - back / 1000 + loss / 1000 - sun; let give = 0; const m = P.battery.mw;
  if (grid) { if (b.mode === 'discharge') give = m; else if (b.mode === 'charge') give = -m; else if (b.mode === 'auto') give = net > b.limit ? Math.min(m, net - b.limit) : net < b.limit - 1 && s.soc < 90 ? -Math.min(m, b.limit - 1 - net, 1.2) : 0; } if ((give > 0 && s.soc <= 10) || (give < 0 && s.soc >= 95)) give = 0; b.mw += clamp(give - b.mw, -0.5, 0.5); if (!grid) b.mw = 0; if ((b.mw > 0 && s.soc <= 5) || (b.mw < 0 && s.soc >= 100)) b.mw = 0;
  const stored = -b.mw * (b.mw > 0 ? 1 / P.battery.eff : P.battery.eff); s.soc = clamp(s.soc + (stored / P.battery.mwh / 3600) * 100, 0, 100);
  if (grid) { by[host][0] -= sun + b.mw; }
  n.mvar = 0; const S: [number, number] = [0, 0]; let pq = 0, pp = 0;
  (['T1', 'T2'] as const).forEach((o, i) => { let [p, v] = by[o]; const cut = s.comp ? Math.min(v * 0.85, 5) : 0; v -= cut; n.mvar += cut; S[i] = Math.sqrt(p * p + v * v); const lo = alive(ctx, i as 0 | 1) && s.sw[`Q-IN${i + 1}`] ? P.tx.noLoad + P.tx.copper * powi(S[i]! / P.tx.mva, 2) : 0; loss += lo; p += lo / 1000; pp += Math.abs(p); pq += v; if (!s.dead[i]) { const drop = (p * 0.006 + v * P.tx.x) / P.tx.mva; const V = 1 + s.tap[i]! * 0.00625 - drop; if (ctx.time % 30 === 0) { if (V < 0.99 && s.tap[i]! < 12) s.tap[i]!++; else if (V > 1.01 && s.tap[i]! > -8) s.tap[i]!--; } if (src[i ? 'B' : 'A'] === o) s.volt[i] = V; if (s.sw['Q-BC'] && src[i ? 'A' : 'B'] === o) s.volt[1 - i] = V; } });
  for (const [side, i] of [['A', 0], ['B', 1]] as const) if (src[side] === 'G') s.volt[i] = 1; else if (!src[side]) s.volt[i] = 0;
  const gen = by.G[0], on = s.gens.filter((g) => g.state === 'on'), capG = on.length * P.gen.mw, jump = capG ? (gen - n.gen) / capG : 0; for (const g of s.gens) g.mw = g.state === 'on' && s.sw['Q-GEN'] ? Math.max(0, gen) / on.length : 0;
  s.hz = grid ? P.hz + 0.012 * r.normal() : capG && s.sw['Q-GEN'] ? clamp((s.hz || P.hz) + (P.hz - (s.hz || P.hz)) * 0.35 - Math.max(0, jump) * 3.2, 44, 52) : 0;
  const S2 = Math.max(1, grid ? 40 : 7.5); n.thd = grid || capG ? 1 + ((w.drives * (load ? 1 : 0) + conv) / 1000 / S2) * (s.filter ? 6 : 28) : 0; n.pf = pp > 0.02 && grid ? pp / Math.sqrt(pp * pp + pq * pq) : gen > 0.02 ? gen / Math.sqrt(gen * gen + by.G[1] * by.G[1]) : 1;
  n.by = use; n.load = load; n.back = back; n.loss = loss; n.solar = sun * 1000; n.gen = Math.max(0, gen); n.grid = grid ? load - back + loss - sun * 1000 - b.mw * 1000 : 0; n.tx = S; n.cab = cab; n.kv = kv; n.mw = mw;
  const t = s.meter, H = 3600; t.grid += n.grid / H; t.solar += n.solar / H; t.gen += (gen * 1000) / H; if (b.mw > 0) t.batOut += (b.mw * 1000) / H; else t.batIn -= (b.mw * 1000) / H; t.back += back / H; t.load += load / H; t.loss += loss / H; if (!grid && capG) t.gen += loss / H;
  // The UPS carries the control rooms, radio, VTS and data network when its own supply is gone.
  if (s.on[key('SS-6', 'short')]) s.ups = Math.min(100, s.ups + (P.ups.charge / (P.ups.kw * P.ups.minutes * 60)) * 100); else s.ups = Math.max(0, s.ups - 100 / (P.ups.minutes * 60)); const ok = !ctx.fault('ups.fail', 'UPS') || s.on[key('SS-6', 'short')]!; const was = s.upsOn; s.upsOn = ok && (s.ups > 0 || s.on[key('SS-6', 'short')]!); if (was && !s.upsOn) ctx.emit('ups.empty', 'UPS', {}, ctx.faultEvent('ups.fail', 'UPS') ?? s.cause['SS-6']);
  const rc = s.rescue && ctx.peek<TerminalState>('yard')?.cranes.find((c) => c.id === s.rescue); if (s.rescue && (!rc || (!rc.lift && rc.boom >= 1) || !s.fed[subOfCrane('sts', rc.row + 1, rc.row)] || s.on[key(subOfCrane('sts', rc.row + 1, rc.row), 'normal')])) s.rescue = '';
}

function publish(ctx: Ctx, s: PowerState) {
  const n = s.now, c = s.cause.main; for (const [id, k] of GROUPS) ctx.set(FLAGS[key(id, k)]!, s.on[key(id, k)]!, s.cause[id]); ctx.set('pwr.rescue', s.rescue); ctx.set('pwr.ups', s.upsOn, s.cause['SS-6']); ctx.set('power.WTR', s.on['SS-6.essential']!, s.cause['SS-6']);
  const src = !s.volt[0] && !s.volt[1] ? 'dark' : s.sw['Q-GEN'] && s.gens.some((g) => g.state === 'on') ? 'gen' : s.dead[0] || s.dead[1] || !s.sw['Q-IN1'] || !s.sw['Q-IN2'] ? 'one' : 'grid'; ctx.set('pwr.source', src, c);
  const pt = (id: string, v: number | boolean | string, cause?: number) => ctx.point(id, v, 'good', cause); pt('PWR.SOURCE', 'src.' + src, c); pt('PWR.LOAD', n.load / 1000, c); pt('PWR.GRID', n.grid / 1000, c); pt('PWR.HZ', s.hz, c); pt('PWR.PF', n.pf); pt('PWR.THD', n.thd); pt('PWR.LOSS', n.loss); pt('PWR.BACK', n.back); pt('PWR.CRANES', s.six.at(-1) ?? 0, c);
  for (const i of [0, 1] as const) { pt(`TX-${i + 1}.LOAD`, (n.tx[i] / P.tx.mva) * 100, c); pt(`PWR.V${i ? 'B' : 'A'}`, s.volt[i] * P.bus, c); } pt('PWR.SOLAR', n.solar / 1000); pt('PWR.BATT', s.battery.mw); pt('PWR.SOC', s.soc); pt('PWR.UPS', s.ups, s.cause['SS-6']); pt('PWR.GEN', n.gen, c); pt('PWR.FUEL', (s.fuel / P.gen.tank) * 100, c);
  s.gens.forEach((g, i) => pt(`GEN-${i + 1}.STATE`, 'gen.' + g.state, ctx.faultEvent('gen.fail', `GEN-${i + 1}`) ?? c)); for (const id of SS) { pt(`${id}.KV`, n.kv[id] ?? 0, s.cause[id]); pt(`${id}.MW`, n.mw[id] ?? 0, s.cause[id]); } pt('PWR.RING', s.lock.length, s.lock[0] ? s.cause[s.lock[0]] : undefined);
  pt('PWR.OFF', GROUPS.filter(([id, k]) => !s.on[key(id, k)]).length, c); for (const id of SPS) { const h = s.shore[id]; pt(`${id}.MW`, h.kw / 1000, s.cause[id]); pt(`${id}.STATE`, h.done.transfer ? 'shore.on' : h.done.close ? 'shore.closed' : h.stop ? 'shore.stopped' : h.call ? 'shore.busy' : 'shore.free', s.cause[id]); }
}
const r1 = (v: number) => Math.round(v * 10) / 10, r2 = (v: number) => Math.round(v * 100) / 100;
function view(ctx: Ctx, s: PowerState) {
  const n = s.now, map = <T,>(o: Record<string, number>, f: (v: number) => T) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v)]));
  return {
    sw: { ...s.sw }, auto: s.auto, alive: [alive(ctx, 0), alive(ctx, 1)], feed: [!ctx.fault('grid.fail', 'GRID') && !ctx.fault('grid.lost', 'HV-A'), !ctx.fault('grid.fail', 'GRID') && !ctx.fault('grid.lost', 'HV-B')], volt: s.volt.map(r2), fed: { ...s.fed }, side: { ...s.side }, on: { ...s.on }, gens: s.gens.map((g) => ({ mode: g.mode, state: g.state, mw: r2(g.mw), hours: r1(g.hours) })), lock: s.lock, passed: s.passed, tap: s.tap,
    tx: n.tx.map(r1), cab: n.cab.map(r1), kv: map(n.kv, r2), mw: map(n.mw, r2), battery: { ...s.battery, mw: r2(s.battery.mw) }, comp: s.comp, filter: s.filter, mvar: r1(n.mvar), rescue: s.rescue, lamps: n.lamps, soc: r1(s.soc), ups: s.upsOn, solar: Math.round(n.solar), one: s.one, six: s.six,
    by: map(n.by as Record<string, number>, Math.round) as Partial<Record<UserId, number>>,
    shore: Object.fromEntries(SPS.map((id) => { const h = s.shore[id]; return [id, { auto: h.auto, call: h.call, done: { ...h.done }, doing: h.doing, at: h.at, share: r2(h.share), stop: h.stop, kw: Math.round(h.kw), needs: needs(ctx, s, id) }]; })) as Record<ShoreId, { auto: boolean; call: string | null; done: Shore['done']; doing: Shore['doing']; at: SimTime; share: number; stop: boolean; kw: number; needs: ReturnType<typeof needs> }>,
    ships: { ...s.ships }, meter: map(s.meter, Math.round) as unknown as PowerState['meter'], error: r2(s.meter.grid + s.meter.solar + s.meter.gen + s.meter.batOut + s.meter.back - s.meter.batIn - s.meter.load - s.meter.loss), air: { co2: Math.round(s.air.co2), saved: Math.round(s.air.saved), nox: r1(s.air.nox), money: Math.round(s.air.money), shore: Math.round(s.air.shore) },
  };
}
export type PowerView = ReturnType<typeof view>;
