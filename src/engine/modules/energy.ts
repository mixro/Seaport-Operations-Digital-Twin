import { clamp, hypot } from '../core/math';
import { refuse, type Ctx, type Module } from '../core/module';
import type { SimTime } from '../core/types';
import type { Call, CallsState } from '../marine/types';
import type { TerminalState } from '../terminal/types';
import { ENERGY as E, LIGHT, USERS, type UserId } from '@/seed/control';
import { MASTS } from '@/seed/site';
import { HOTEL as HOTEL_KW, POWER } from '@/seed/power';
import { localHour } from './environment';
import type { CargoState } from './cargo';
import type { PowerState } from './power';

/** Light of every mast, and what the port uses: electricity by user, diesel by group, money and CO₂. Electricity comes from the same sums as the power network. */
type Phase = 'sea' | 'anchor' | 'moving' | 'berth';
interface Sum { kwh: Record<UserId, number>; diesel: Record<'tractors' | 'trucks' | 'tugs' | 'machines' | 'gens', number>; ship: Record<Phase, number>; cost: number; moves: number }
export interface CallUse { call: string; ship: string; kind: string; co2: Record<Phase, number>; kwh: number; moves: number; done: boolean }
export interface EnergyState { mode: 'auto' | 'full' | 'off'; shield: boolean; light: number[]; want: number[]; fleet: number; now: Sum; days: { at: SimTime; s: Sum; peak: number }[]; hours: number[]; usual: number[]; from: { kwh: number; n: number }; peak: number; calls: CallUse[]; fuel: Record<string, number>; aux: Record<string, number>; lifts: number; gen: number; glare: number }
const zero = (): Sum => ({ kwh: Object.fromEntries(USERS.map((u) => [u, 0])) as Record<UserId, number>, diesel: { tractors: 0, trucks: 0, tugs: 0, machines: 0, gens: 0 }, ship: { sea: 0, anchor: 0, moving: 0, berth: 0 }, cost: 0, moves: 0 });
export const kwhOf = (s: Sum) => USERS.reduce((a, u) => a + s.kwh[u], 0), litresOf = (s: Sum) => Object.values(s.diesel).reduce((a, v) => a + v, 0);
/** kg of CO₂ from the port itself: electricity and diesel. Ships are counted apart. */
export const co2Of = (s: Sum) => kwhOf(s) * POWER.co2.grid + litresOf(s) * E.diesel;
const phase = (c: Call): Phase | null => (!c.body ? null : c.moor ? 'berth' : c.status === 'anchor' ? 'anchor' : c.body.y > -12000 ? 'moving' : 'sea');

export const energy: Module<EnergyState> = {
  id: 'energy', period: 10,
  create: () => ({ mode: 'auto', shield: true, light: MASTS.map(() => 0), want: MASTS.map(() => 0), fleet: 0, now: zero(), days: [], hours: [], usual: Array.from({ length: 24 }, (_, h) => E.normal + (h > 7 && h < 20 ? 1.6 : 0)), from: { kwh: 0, n: 0 }, peak: 0, calls: [], fuel: {}, aux: {}, lifts: 0, gen: -1, glare: 0 }),
  step(ctx, s, dt) { if (ctx.time % 60 === 0 || !s.want.length) lamps(ctx, s); const k = LIGHT.step * dt; s.light = s.light.map((v, i) => clamp(s.want[i]!, v - k * 4, v + k * 4)); count(ctx, s, dt); publish(ctx, s); },
  commands: {
    light(_c, s, cmd, event) { const v = String(cmd.value); if (v !== 'auto' && v !== 'full' && v !== 'off') return refuse('refuse.unknown', { action: v }); s.mode = v; event(); },
    shield(_c, s, cmd, event) { s.shield = cmd.value === true; event(); },
    fleet(_c, s, cmd, event) { const v = Number(cmd.value); if (!(v >= 0 && v <= 100)) return refuse('refuse.range', { min: 0, max: 100 }); s.fleet = v; event(); },
  },
  view: (_c, s) => ({ mode: s.mode, shield: s.shield, light: s.light.map((v) => Math.round(v * 100)), fleet: s.fleet, now: tidy(s.now), days: s.days.map((d) => ({ at: d.at, s: tidy(d.s), kwh: Math.round(kwhOf(d.s)), co2: Math.round(co2Of(d.s)) })), kwh: Math.round(kwhOf(s.now)), litres: Math.round(litresOf(s.now)), co2: Math.round(co2Of(s.now)), hours: s.hours.map(r2), usual: s.usual.map(r2), peak: r2(s.peak), calls: s.calls.map((c) => ({ ...c, kwh: Math.round(c.kwh), co2: round(c.co2) })), glare: Math.round(s.glare) }),
};
const r2 = (v: number) => Math.round(v * 100) / 100, round = <T extends Record<string, number>>(o: T) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v)])) as T, tidy = (s: Sum): Sum => ({ kwh: round(s.kwh), diesel: round(s.diesel), ship: round(s.ship), cost: Math.round(s.cost), moves: s.moves });
/** A mast gives full light where people and machines work, and little light where nobody is. */
function lamps(ctx: Ctx, s: EnergyState) {
  const dark = ctx.num('env.sun') <= LIGHT.sun || ctx.num('env.vis', 9999) <= 1500, y = ctx.peek<TerminalState>('yard'), calls = ctx.peek<CallsState>('calls')?.calls ?? []; const busy: [number, number][] = []; if (y) { for (const c of y.cranes) if (c.state === 'work' || c.state === 'move' || c.state === 'boom' || c.state === 'service') busy.push([c.x, c.y]); for (const v of y.veh) if (v.v > 1) busy.push([v.x, v.y]); } for (const c of calls) if (c.moor) busy.push([c.x, 40]); const alarm = ctx.reading('FIR.FIRE') === true;
  s.want = MASTS.map(([x, yy], i) => { if (!dark && s.mode !== 'full') return 0; if (s.mode === 'off') return i % 4 === 0 ? LIGHT.low : 0; if (s.mode === 'full' || alarm) return 1; return busy.some(([a, b]) => hypot(a - x, b - yy) < 115) ? LIGHT.work : LIGHT.low; }); if (!s.light.some((v) => v > 0) && ctx.time % 86400 !== 0 && !s.hours.length) s.light = [...s.want];
}
function count(ctx: Ctx, s: EnergyState, dt: number) {
  const H = dt / 3600, p = ctx.peek<PowerState>('power'), y = ctx.peek<TerminalState>('yard'), m = ctx.peek<CallsState>('calls'), n = s.now, h = localHour(ctx.time); if (!p) return; let load = 0; for (const u of USERS) { const v = p.now.by?.[u] ?? 0; n.kwh[u] += v * H; load += v; } n.cost += Math.max(0, p.now.grid) * H * (h >= 7 && h < 22 ? E.price.day : E.price.night);
  s.from.kwh += (load / 1000) * dt; s.from.n += dt; s.peak = Math.max(s.peak, load / 1000); const burn = (k: keyof Sum['diesel'], l: number) => { n.diesel[k] += l; n.cost += k === 'trucks' ? 0 : l * E.price.diesel; }; let run = 0;
  if (y) { for (const v of y.veh) { const go = v.v > 0.5; if (v.k === 'tractor') { if (v.job !== 'idle' || go) { if (go) run++; burn('tractors', (go ? E.tractor.busy : E.tractor.idle) * H * (1 - s.fleet / 100)); } } else burn('trucks', (go ? E.truck.busy : E.truck.idle) * H); } const k = y.log.quay - s.lifts; if (s.lifts > 0) n.moves += k; const at = m?.calls.filter((c) => c.moor && (c.kind === 'large' || c.kind === 'medium' || c.kind === 'feeder')) ?? []; for (const c of y.cranes) if (c.kind === 'sts' && c.call && c.state === 'work') { const u = s.calls.find((q) => q.call === c.call); if (u) u.kwh += 130 * H; } void at; s.lifts = y.log.quay; }
  ctx.set('load.CHARGE', (run * E.tractor.kwh * (s.fleet / 100)) / E.tractor.charger);
  if (m) { for (const b of m.boats) burn('tugs', (b.job.kind === 'home' && b.body.u < 0.3 ? 0 : b.push > 0.05 ? E.tug.busy * clamp(b.push, 0.3, 1) : b.body.u > 0.5 ? E.tug.busy * 0.45 : E.tug.idle) * H * (b.type === 'pilot' ? 0.4 : 1));
    for (const c of m.calls) { const f = phase(c); if (!f) continue; let u = s.calls.find((q) => q.call === c.id); if (!u) { u = { call: c.id, ship: c.ship, kind: c.kind, co2: { sea: 0, anchor: 0, moving: 0, berth: 0 }, kwh: 0, moves: 0, done: false }; s.calls.push(u); if (s.calls.length > 24) s.calls.splice(s.calls.findIndex((q) => q.done), 1); s.fuel[c.id] = c.fuel; } const sh = p.ships[c.id] === 'shore', kg = f === 'berth' ? (sh ? 0 : (HOTEL(c.kind) * H * POWER.co2.ship)) : Math.max(0, c.fuel - (s.fuel[c.id] ?? c.fuel)) * 3110; s.fuel[c.id] = c.fuel; u.co2[f] += kg; n.ship[f] += kg; if (sh) u.kwh += HOTEL(c.kind) * H; u.moves = Math.round(c.done); if (c.status === 'outbound') u.done = true; } if (ctx.time % 3600 === 0) for (const k in s.fuel) if (!m.calls.some((c) => c.id === k)) delete s.fuel[k]; }
  const g = ctx.peek<CargoState>('cargo'); if (g) burn('machines', (g.cranes.reduce((a, c) => a + (c.step !== 'idle' ? E.mhc.busy : E.mhc.idle * 0.3), 0) + g.forks.length * E.loader * 0.3) * H); if (s.gen >= 0) burn('gens', Math.max(0, p.meter.gen - s.gen) * POWER.gen.litre); s.gen = p.meter.gen;
  if (ctx.time % 3600 < dt && s.from.n > 1800) { const mw = s.from.kwh / s.from.n, k = Math.floor((h + 23.99) % 24); s.hours.push(mw); if (s.hours.length > 24) s.hours.shift(); s.usual[k] = s.usual[k]! * 0.8 + mw * 0.2; s.from = { kwh: 0, n: 0 }; }
  if (h * 3600 < dt) { s.days.push({ at: ctx.time, s: s.now, peak: s.peak }); if (s.days.length > 14) s.days.shift(); s.now = zero(); s.peak = 0; }
  const near = s.light.reduce((a, v, i) => a + (MASTS[i]![1] < 70 ? v : 0), 0) / Math.max(1, MASTS.filter((q) => q[1] < 70).length); s.glare = near * (s.shield ? 18 : 85);
}
const HOTEL = (k: string) => HOTEL_KW[k as keyof typeof HOTEL_KW];
function publish(ctx: Ctx, s: EnergyState) { const n = s.now, kwh = kwhOf(n); ctx.point('NRG.KWH', kwh / 1000); ctx.point('NRG.CO2', co2Of(n) / 1000); ctx.point('NRG.SHIP', (n.ship.sea + n.ship.anchor + n.ship.moving + n.ship.berth) / 1000); ctx.point('NRG.COST', n.cost); ctx.point('NRG.DIESEL', litresOf(n)); ctx.point('NRG.BOX', n.moves > 20 ? (n.kwh.cranes + n.kwh.yard) / n.moves : 0); ctx.point('LGT.LEVEL', (s.light.reduce((a, v) => a + v, 0) / s.light.length) * 100); ctx.point('LGT.GLARE', s.glare); }
