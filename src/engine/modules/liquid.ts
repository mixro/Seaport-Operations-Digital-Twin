import { clamp } from '../core/math';
import { refuse, type Ctx, type Module } from '../core/module';
import type { SimTime } from '../core/types';
import type { Reason } from '../marine/types';
import { CHECKS, LIQUID as L, LIQ_STEPS, PRODUCTS, TANK_PRODUCT, type LiqStep, type Product } from '@/seed/terminals';
import { PARAMS as P } from '@/seed/params';
import { alongsideNow, freshJob, shipAt, type ShipJob } from '../terminal/job';
import { clearStart, drive, lorryView, makeLorry, type Lorry } from '../terminal/lorries';

const A = Math.PI * L.line.d * L.line.d / 4;
/** Speed of the product in the line, m/s, for a rate in m3/h. */
export const speedOf = (q: number) => q / 3600 / A;
/** Time that a pressure wave needs to the ship and back, s. A valve that closes faster than this gives the full shock. */
export const waveTime = (2 * L.line.L) / L.line.a;
/** Pressure rise in bar when a valve closes in T seconds. The last part of the way does most of the work, so the effective time is half. */
export const surge = (q: number, T: number, rho: number) => { const v = speedOf(q), eff = Math.max(T / 2, 0.01); return eff <= waveTime ? (rho * L.line.a * v) / 1e5 : (2 * rho * L.line.L * v) / eff / 1e5; };
/** Pressure at the jetty in bar: friction in the line and the height of the tank. */
export const linePressure = (q: number, rho: number, level: number) => { const v = speedOf(q); return (rho * (L.line.f * (L.line.L / L.line.d) * (v * v / 2) + 9.81 * Math.max(0, level - 1))) / 1e5 + 0.4; };
export interface Tank { product: Product; v: number; temp: number; seen: number; /** level that the gauge shows, m */ hold: boolean }
export interface LiqParcel { product: Product; total: number; left: number }
export interface LiquidState {
  job: (ShipJob & { parcels: LiqParcel[]; k: number; step: LiqStep; doneSteps: LiqStep[]; since: SimTime; checks: Partial<Record<(typeof CHECKS)[number], boolean>>; tpm: number }) | null;
  auto: boolean; tanks: Tank[]; to: number; autoTo: boolean; rate: number; want: number; close: number; /** seconds that the valve needs */ valve: number; peak: { bar: number; at: SimTime; T: number; q: number }; bar: number; drift: number; esd: 0 | 1 | 2; esdWhy: string; esdAt: SimTime; esdEvent: number; arms: number; /** 0 parked to 1 on the ship */ spill: number; lel: number; ligh: boolean; hot: boolean; vru: { kg: number; lost: number };
  lorries: Lorry[]; seq: number; order: SimTime; sum: { start: number; landed: number; pipe: number; trucks: number; nTrucks: number; loss: number }; pipe: number; /** m³ that ran over into the bund */ over?: number; stuck: number; cause: number | undefined;
}
const VOL = (h: number) => h * L.area; const LVL = (v: number) => v / L.area;
export const liqStock = (s: LiquidState) => s.tanks.reduce((a, t) => a + t.v, 0);
export const liqError = (s: LiquidState) => s.sum.start + s.sum.landed - liqStock(s) - s.lorries.reduce((a, l) => a + l.load, 0) - s.sum.pipe - s.sum.trucks - s.sum.loss;
const FLOW: LiqStep[] = ['slow', 'full', 'topping'];
const next = (st: LiqStep) => LIQ_STEPS[LIQ_STEPS.indexOf(st) + 1];

export const liquid: Module<LiquidState> = {
  id: 'liquid', period: 1,
  create(ctx) {
    const r = ctx.rng('liquid'), tanks: Tank[] = Array.from({ length: 12 }, (_, i) => { const v = Math.round(VOL(r.range(i % 4 === 0 ? 7 : 2, i % 4 === 0 ? 12 : 8))); return { product: TANK_PRODUCT(i), v, temp: r.range(27, 30), seen: LVL(v), hold: false }; });
    const s: LiquidState = { job: null, auto: true, tanks, to: 1, autoTo: true, rate: 0, want: L.rate.full, close: 15, valve: 0, peak: { bar: 0, at: 0, T: 15, q: 0 }, bar: 0, drift: 0.1, esd: 0, esdWhy: '', esdAt: 0, esdEvent: 0, arms: 0, spill: 0, lel: 0, ligh: false, hot: false, vru: { kg: 0, lost: 0 }, lorries: [], seq: 0, order: ctx.time, sum: { start: 0, landed: 0, pipe: 0, trucks: 0, nTrucks: 0, loss: 0 }, pipe: 0, stuck: -1, cause: undefined };
    s.sum.start = liqStock(s); return s;
  },
  step(ctx, s) { safety(ctx, s); ship(ctx, s); tanks(ctx, s); delivery(ctx, s); if (ctx.time % 2 === 0) publish(ctx, s); },
  commands: {
    auto(_c, s, cmd, event) { s.auto = cmd.value === true; event(); },
    /** Starts the next step of the connection by hand. */
    step(ctx, s, cmd, event) {
      const j = s.job; if (!j) return refuse('refuse.liqNoShip'); if (s.auto) return refuse('refuse.auto'); const st = String(cmd.value) as LiqStep, nx = next(j.step); if (st !== nx) return refuse('refuse.liqOrder'); const miss = missing(ctx, s, st); if (miss.length) return refuse('refuse.liq', {}, miss); enter(ctx, s, st); event();
    },
    check(_c, s, cmd, event) { const j = s.job; if (!j) return refuse('refuse.liqNoShip'); const v = String(cmd.value) as (typeof CHECKS)[number]; if (!CHECKS.includes(v)) return refuse('refuse.unknown', { action: v }); if (j.step !== 'checklist') return refuse('refuse.liqCheck'); if (v === 'smoking' && s.hot) return refuse('refuse.liqHot'); j.checks[v] = !j.checks[v]; event(); },
    rate(_c, s, cmd, event) { const v = Number(cmd.value); if (!(v >= 200 && v <= 3200)) return refuse('refuse.range', { min: 200, max: 3200 }); s.want = v; event(); },
    valve(_c, s, cmd, event) { const v = Number(cmd.value); if (!(v >= 1 && v <= 40)) return refuse('refuse.range', { min: 1, max: 40 }); s.close = v; event(); },
    tank(_c, s, cmd, event) { if (cmd.value === 'auto') { s.autoTo = true; event(); return; } const i = Number(cmd.target.split('-')[1]) - 1, q = s.tanks[i]; if (!q) return refuse('refuse.noAsset', { asset: cmd.target }); const p = s.job?.parcels[s.job.k]; if (p && q.product !== p.product) return refuse('refuse.liqProduct'); if (q.seen > L.high * 0.97) return refuse('refuse.liqFull'); s.autoTo = false; s.to = i; event(); },
    stop(ctx, s, cmd, event) { const v = Number(cmd.value); if (v === 2) { if (!s.job) return refuse('refuse.liqNoShip'); esd(ctx, s, 2, 'hand', event()); } else esd(ctx, s, 1, 'hand', event()); },
    reset(ctx, s, _cmd, event) { if (!s.esd) return refuse('refuse.doneAlready'); const why = holds(ctx, s); if (why) return refuse('refuse.liqStill', {}, [why]); const two = s.esd === 2; s.esd = 0; s.esdWhy = ''; const j = s.job; if (j && FLOW.concat('lineup').includes(j.step)) enter(ctx, s, two ? 'arms' : 'lineup'); event(); },
    hot(_c, s, cmd, event) { if (cmd.value === true && s.job && s.rate > 1) return refuse('refuse.liqHotNow'); s.hot = cmd.value === true; event(); },
  },
  view: (ctx, s) => view(ctx, s),
};

// Safety -----------------------------------------------------------------------------------------------------------------
function holds(ctx: Ctx, s: LiquidState): string | null { return s.drift > L.move.warn ? 'liqw.drift' : s.lel > 20 ? 'liqw.gas' : s.tanks.some((t) => LVL(t.v) >= L.trip) ? 'liqw.level' : ctx.fault('esd.hand', 'JETTY') ? 'liqw.hand' : ctx.flag('safe.liquid') ? 'liqw.fire' : null; }
function esd(ctx: Ctx, s: LiquidState, level: 1 | 2, why: string, cause?: number) {
  if (s.esd >= level) return; const q = s.rate; if (s.esd === 0 && q > 1) { const rho = PRODUCTS[s.job!.parcels[s.job!.k]!.product].rho; s.peak = { bar: s.bar + surge(q, s.close, rho), at: ctx.time, T: s.close, q: Math.round(q) }; }
  s.esd = level; s.esdWhy = why; s.esdAt = ctx.time; s.esdEvent = ctx.emit(level === 1 ? 'esd.one' : 'esd.two', 'JETTY', { why }, cause); s.cause = s.esdEvent;
  if (s.peak.at === ctx.time && s.peak.bar > L.pressure.max) { ctx.emit('surge.high', 'JETTY', { bar: Math.round(s.peak.bar), max: L.pressure.max }, s.esdEvent); s.spill += 0.4; ctx.set('spill.JETTY', true, s.esdEvent); }
  if (level === 2 && s.arms > 0.9) { s.spill += 0.02; } // what is between the two valves of the coupler
}
function safety(ctx: Ctx, s: LiquidState) {
  const f = ctx.fault('ship.drift', 'JETTY'), here = s.job ? alongsideNow(ctx, s.job.call) : undefined, load = here?.moor?.load ?? 0; const goal = f && here ? 4.4 : here ? 0.1 + load * 1.1 : 0; s.drift += clamp(goal - s.drift, -0.02, f ? 0.012 : 0.02);
  const why = ctx.faultEvent('ship.drift', 'JETTY') ?? ctx.causeOf('env.cause'); if (s.arms > 0.9) { if (s.drift > L.move.esd2) esd(ctx, s, 2, 'drift', why); else if (s.drift > L.move.esd1) esd(ctx, s, 1, 'drift', why); }
  const g = ctx.fault('gas.leak', 'JETTY') && !ctx.flag('safe.gasShut') ? 1 : 0; if (ctx.flag('safe.liquid') && !s.esd) esd(ctx, s, 1, 'fire', ctx.causeOf('safe.liquid')); s.lel += ((g ? 55 : 0) - s.lel) * 0.012; if (g && s.lel > 40) esd(ctx, s, 1, 'gas', ctx.faultEvent('gas.leak', 'JETTY'));
  const gauge = ctx.fault('gauge.stuck', 'TK-FILL') > 0; if (gauge && s.stuck < 0) s.stuck = s.to; if (!gauge) s.stuck = -1;
  if (s.rate > 0) s.tanks.forEach((t, i) => { if (LVL(t.v) >= L.trip && !ctx.fault('trip.fail', 'TK-FILL')) esd(ctx, s, 1, 'level', ctx.faultEvent('gauge.stuck', 'TK-FILL') ?? undefined); void i; });
  const storm = ctx.num('env.rain') > 18 && ctx.num('env.gust') > 13; s.ligh = storm || ctx.fault('lightning.near', 'JETTY') > 0; if (ctx.fault('valve.shut', 'JETTY') && s.rate > 1) { s.close = Math.min(s.close, 2); esd(ctx, s, 1, 'valve', ctx.faultEvent('valve.shut', 'JETTY')); }
  if (!ctx.flag('pwr.SS-1.essential', true) && s.rate > 1) esd(ctx, s, 1, 'power', ctx.causeOf('pwr.SS-1.essential'));
  if (s.esd && s.auto) { const age = ctx.time - s.esdAt; if (age > 1800 && !holds(ctx, s)) { const two = s.esd === 2, j = s.job; s.esd = 0; s.esdWhy = ''; if (j && [...FLOW, 'lineup'].includes(j.step)) enter(ctx, s, two ? 'arms' : 'lineup'); } }
}
// The ship at the jetty ---------------------------------------------------------------------------------------------------
function missing(ctx: Ctx, s: LiquidState, st: LiqStep): string[] {
  const j = s.job!, out: string[] = []; const took = ctx.time - j.since, need = L.steps[j.step]; if (!['full', 'topping'].includes(j.step) && took < need) out.push('liqn.wait');
  if (st === 'insulation' && !CHECKS.every((c) => j.checks[c])) out.push('liqn.checks'); if (st === 'arms' && ctx.num('env.gust') > P.limits.tankerConnect) out.push('liqn.wind'); if (st === 'slow' && s.esd) out.push('liqn.esd'); if (st === 'slow' && s.ligh) out.push('liqn.light'); if (st === 'slow' && s.hot) out.push('liqn.hot'); if (st === 'slow' && ctx.fault('vru.out', 'VRU')) out.push('liqn.vru'); if (st === 'full' && ctx.fault('quality.off', 'JETTY')) out.push('liqn.quality'); if (st === 'drain' && j.parcels.some((p) => p.left > 0.01)) out.push('liqn.left'); if (st === 'topping') out.push('liqn.auto'); return out;
}
function enter(ctx: Ctx, s: LiquidState, st: LiqStep) { const j = s.job!; const at = LIQ_STEPS.indexOf(st); j.doneSteps = LIQ_STEPS.slice(0, at); j.step = st; j.since = ctx.time; ctx.emit('liq.step', j.ship, { step: st }, s.cause); s.cause = undefined; if (st === 'arms') { /* the arms swing out */ } }
function pick(s: LiquidState, p: Product): number { let best = -1, v = 0; s.tanks.forEach((t, i) => { if (t.product !== p || t.hold) return; const room = L.high * 0.985 - LVL(t.v), k = room + (i === s.to && room > 0.05 ? 20 : 0); if (room > 0.4 || (i === s.to && room > 0.01)) if (k > v) { v = k; best = i; } }); return best; }
function ship(ctx: Ctx, s: LiquidState) {
  const c = shipAt(ctx, 'tanker'), now = ctx.time;
  if (c && s.job?.call !== c.id) {
    // The cargo is in cubic metres here, but the port counts tonnes.
    const kinds = Object.keys(PRODUCTS) as Product[], room = kinds.map((p) => s.tanks.reduce((a, t) => a + (t.product === p ? VOL(L.high * 0.96) - t.v : 0), 0) + 4000), sum = room.reduce((a, v) => a + v, 0); const share = kinds.map((_, i) => room[i]! / sum), tpm = kinds.reduce((a, p, i) => a + (share[i]! * PRODUCTS[p].rho) / 1000, 0), V = c.work / tpm;
    const parcels = kinds.map((product, i) => ({ product, total: V * share[i]!, left: V * share[i]! })); let gone = c.done / tpm; for (const p of parcels) { const t = Math.min(gone, p.left); p.left -= t; gone -= t; } const mid = c.done > c.work * 0.015, k = Math.max(0, parcels.findIndex((p) => p.left > 0));
    s.job = { ...freshJob(c, now), parcels, k, step: mid ? 'full' : 'access', doneSteps: mid ? LIQ_STEPS.slice(0, LIQ_STEPS.indexOf('full')) : [], since: now, checks: mid ? Object.fromEntries(CHECKS.map((q) => [q, true])) : {}, tpm }; s.arms = mid ? 1 : 0; s.esd = 0; s.autoTo = true;
  }
  const j = s.job, here = j ? alongsideNow(ctx, j.call) : undefined; if (j && !here) { s.job = null; s.arms = 0; s.rate = 0; return; } if (!j || !here) { s.rate = 0; s.bar = Math.max(0, s.bar - 0.05); return; }
  const gust = ctx.num('env.gust'), away = gust > P.limits.tankerDisconnect; if (away && s.arms > 0.5 && LIQ_STEPS.indexOf(j.step) >= 3 && LIQ_STEPS.indexOf(j.step) < 9 && s.rate < 1) { enter(ctx, s, 'arms'); }
  // Arms move to the ship while they are connected, and back when they are taken off or released.
  const on = LIQ_STEPS.indexOf(j.step) >= 3 && j.step !== 'disconnect' && s.esd !== 2 && !(away && j.step === 'arms') && !(j.step === 'arms' && gust > P.limits.tankerConnect && s.arms < 0.05); s.arms = clamp(s.arms + (on ? 1 / 1800 : s.esd === 2 ? -1 / 25 : -1 / 900), 0, 1);
  if (s.auto) { if (j.step === 'checklist') CHECKS.forEach((q, i) => { if (now - j.since > 120 + i * 160 && !(q === 'smoking' && s.hot)) j.checks[q] = true; }); const nx = next(j.step); if (nx && nx !== 'topping' && !s.esd && !(FLOW.includes(j.step) && nx === 'drain' && j.parcels.some((p) => p.left > 0.01)) && !missing(ctx, s, nx).length) enter(ctx, s, nx); }
  if (j.step === 'topping' && j.parcels.every((p) => p.left <= 0.01) && (s.auto) && !s.esd) enter(ctx, s, 'drain');
  if (j.step === 'disconnect' && now - j.since >= L.steps.disconnect && s.arms <= 0) { j.done = j.work; j.end = true; }
  const p = j.parcels[j.k]!; if (s.autoTo || s.tanks[s.to]!.product !== p.product || LVL(s.tanks[s.to]!.v) >= L.high) { const old = s.to, t = s.stuck >= 0 && s.stuck === s.to && s.tanks[s.to]!.product === p.product ? s.to : pick(s, p.product); if (t >= 0) s.to = t; else s.to = old; if (t < 0) s.valve = 0; else if (t !== old && FLOW.includes(j.step)) ctx.emit('tank.change', `TK-${t + 1}`, { from: old + 1 }); s.autoTo = true; }
  const T = s.tanks[s.to]!, room = T.product === p.product && (LVL(T.v) < L.high * 0.99 || s.stuck === s.to), hold = here.wait === 'hold', flow = FLOW.includes(j.step) && !s.esd && !s.ligh && room && !hold && !away && s.arms > 0.99 && p.left > 0 && !ctx.fault('vru.out', 'VRU');
  const seen = s.stuck === s.to ? T.seen : LVL(T.v), top = seen > L.high * 0.96 || p.left < 500; if (j.step === 'full' && top) enter(ctx, s, 'topping'); else if (j.step === 'topping' && !top && p.left > 0) { j.step = 'full'; j.doneSteps = LIQ_STEPS.slice(0, LIQ_STEPS.indexOf('full')); }
  const goal = !flow ? 0 : j.step === 'slow' ? L.rate.slow : j.step === 'topping' ? Math.min(L.rate.top, s.want) : s.want; const dq = s.esd ? L.rate.full / Math.max(1, s.close) : 12; s.rate = s.rate < goal ? Math.min(goal, s.rate + 6) : Math.max(goal, s.rate - dq); s.valve = clamp(s.valve + (flow ? 1 / 20 : -1 / Math.max(1, s.close)), 0, 1);
  const m = Math.min(s.rate / 3600, p.left, VOL(L.height) - T.v); if (m > 0) { p.left = p.left - m < 0.0005 ? 0 : p.left - m; const real = p.left === 0 && m > 0 ? m : m; T.temp = (T.temp * T.v + 29.5 * real) / (T.v + real); T.v += real; s.sum.landed += real; if (T.product === 'diesel') s.vru.kg += real * 0.05; }
  if (p.left <= 0.0005 && j.k < j.parcels.length - 1) { s.sum.landed += 0; p.left = 0; j.k++; s.rate = 0; enter(ctx, s, 'lineup'); }
  if (T.v >= VOL(L.height) - 0.01 && s.rate > 1 && p.left > 0) { // the tank runs over into its bund
    const o = Math.min(s.rate / 3600, p.left); p.left -= o; s.sum.landed += o; s.sum.loss += o; if (!s.over) ctx.emit('tank.over', `TK-${s.to + 1}`, {}, ctx.faultEvent('trip.fail', 'TK-FILL') ?? ctx.faultEvent('gauge.stuck', 'TK-FILL')); s.over = (s.over ?? 0) + o; if (s.over > 45) esd(ctx, s, 1, 'gas', ctx.faultEvent('trip.fail', 'TK-FILL')); // the gas detectors in the bund
  }
  s.bar += ((s.rate > 0 ? linePressure(s.rate, PRODUCTS[p.product].rho, LVL(T.v)) : s.arms > 0.9 ? 1.2 : 0) - s.bar) * 0.3;
  const vol = j.parcels.reduce((a, q) => a + q.total - q.left, 0); if (!j.end) j.done = Math.max(j.done, Math.min(j.work * 0.9995, vol * j.tpm));
  const stop: Reason | null = hold ? 'hold' : j.end ? null : away || (j.step === 'leak' && false) ? 'wind' : s.esd || s.ligh || ctx.fault('vru.out', 'VRU') || (j.step === 'slow' && ctx.fault('quality.off', 'JETTY')) ? 'safety' : FLOW.includes(j.step) && !room ? 'store' : j.step === 'checklist' && gust > P.limits.tankerConnect ? 'wind' : null; j.stop = stop; j.cause = stop === 'wind' ? ctx.causeOf('env.cause') : s.esdEvent || ctx.faultEvent('vru.out', 'VRU') || ctx.causeOf('env.cause');
}
function tanks(ctx: Ctx, s: LiquidState) { const air = ctx.num('env.temp', 28) + 3 * ctx.num('env.sun'); s.tanks.forEach((t, i) => { if (s.stuck !== i) t.seen = LVL(t.v); if (ctx.time % 60 === 0) t.temp += (air - t.temp) * 0.00025; }); s.tanks.forEach((t) => { if (ctx.time % 60 === 0 && t.v > 100) { const l = t.product === 'petrol' ? 0.0006 : 0.0001; t.v -= l; s.sum.loss += l; } }); }
/** Products leave by pipeline and by truck. */
function delivery(ctx: Ctx, s: LiquidState) {
  const now = ctx.time, r = ctx.rng('liquid'), h = ((now + P.localOffset) % 86400) / 3600, total = liqStock(s), k = clamp((total / (12 * VOL(L.high)) - 0.08) / 0.42, 0, 1.45), power = ctx.flag('pwr.SS-1.normal', true);
  const from = (min: number, p?: Product) => { let best = -1, v = min; s.tanks.forEach((t, i) => { if ((p && t.product !== p) || (i === s.to && s.rate > 0)) return; if (t.v - VOL(L.low) > v) { v = t.v - VOL(L.low); best = i; } }); return best; };
  if (now % 7200 === 0 || s.pipe < 0) s.pipe = from(400); s.pipe = s.pipe >= 0 && s.tanks[s.pipe]!.v < VOL(L.low) + 5 ? -1 : s.pipe; if (power && s.pipe >= 0 && s.pipe !== (s.rate > 0 ? s.to : -1)) { const m = (L.pipe * k) / 3600; s.tanks[s.pipe]!.v -= m; s.sum.pipe += m; }
  if (now >= s.order) { s.order = now + clamp(r.exp(86400 / L.perDay) / (h > 5 && h < 21 ? 1.3 : 0.4) / Math.max(0.1, k), 90, 7200); if (s.lorries.length < 9 && total > 9000 && clearStart(s.lorries, 'fuel')) { const l = makeLorry(`FT-${++s.seq}`, 'tank', 'fuel', L.truck, now); l.note = r.pick(['petrol', 'jet', 'diesel', 'diesel']); s.lorries.push(l); } }
  for (const l of s.lorries) if (l.state === 'bay' && l.load < l.want && power && !s.ligh && !(l.note === 'petrol' && ctx.fault('vru.out', 'VRU'))) { const i = from(L.truck, l.note as Product); if (i < 0) { if (l.load <= 0 || from(1, l.note as Product) < 0) l.want = l.load; continue; } const m = Math.min(L.truckRate, l.want - l.load); s.tanks[i]!.v -= m; l.load += m; if (l.note === 'petrol') s.vru.kg += m * 1.1; }
  for (const l of drive(s.lorries, (q) => q.load >= q.want - 1e-6)) { s.sum.trucks += l.load; if (l.load) s.sum.nTrucks++; }
}
function publish(ctx: Ctx, s: LiquidState) {
  const e = s.esdEvent || ctx.causeOf('env.cause'), pt = (id: string, v: number | boolean | string, c: number | undefined = e) => ctx.point(id, v, 'good', c), top = s.tanks[s.to]!;
  pt('LIQ.STEP', s.job ? 'lstep.' + s.job.step : 'lstep.none'); pt('LIQ.RATE', s.rate); pt('LIQ.BAR', s.bar); pt('LIQ.PEAK', ctx.time - s.peak.at < 600 ? s.peak.bar : s.bar); pt('LIQ.DRIFT', s.drift, ctx.faultEvent('ship.drift', 'JETTY') ?? ctx.causeOf('env.cause')); pt('LIQ.ESD', s.esd ? `esd.${s.esd}` : 'esd.0'); pt('LIQ.GAS', s.lel, ctx.faultEvent('gas.leak', 'JETTY')); pt('LIQ.LEFT', s.job ? s.job.parcels.reduce((a, p) => a + p.left, 0) : 0); pt('LIQ.STOCK', liqStock(s)); pt('LIQ.LIGHT', s.ligh, ctx.faultEvent('lightning.near', 'JETTY') ?? ctx.causeOf('env.cause')); pt('LIQ.ERR', liqError(s)); pt('LIQ.SPILL', s.spill * 1000); pt('LIQ.HIGH', s.tanks.some((t) => LVL(t.v) >= L.trip), ctx.faultEvent('gauge.stuck', 'TK-FILL')); pt('LIQ.VRU', !ctx.fault('vru.out', 'VRU'), ctx.faultEvent('vru.out', 'VRU')); void top;
  s.tanks.forEach((t, i) => { pt(`TK-${i + 1}.LEVEL`, t.seen, ctx.faultEvent('gauge.stuck', 'TK-FILL')); if (i === s.stuck) return; }); ctx.set('load.JETTY', Math.round(60 + (s.rate > 0 ? 120 : 0) + (s.pipe >= 0 ? 380 : 0) + s.lorries.filter((l) => l.state === 'bay').length * 45)); ctx.set('spill.JETTY', s.spill > 0.1);
}
const r1 = (v: number) => Math.round(v * 10) / 10, r2 = (v: number) => Math.round(v * 100) / 100, r3 = (v: number) => Math.round(v * 1000) / 1000;
function view(ctx: Ctx, s: LiquidState) {
  const j = s.job, p = j?.parcels[j.k];
  return {
    job: j ? { call: j.call, ship: j.ship, step: j.step, doneSteps: j.doneSteps, since: j.since, took: ctx.time - j.since, need: L.steps[j.step], checks: { ...j.checks }, parcels: j.parcels.map((q) => ({ product: q.product, total: Math.round(q.total), left: Math.round(q.left) })), k: j.k, stop: j.stop, end: j.end, done: r1(j.done), work: j.work, next: next(j.step) ?? null, missing: next(j.step) ? missing(ctx, s, next(j.step)!) : [] } : null, auto: s.auto, rho: p ? PRODUCTS[p.product].rho : 800, product: p?.product ?? null,
    tanks: s.tanks.map((t, i) => ({ product: t.product, v: Math.round(t.v), level: r3(LVL(t.v)), seen: r3(t.seen), temp: r1(t.temp), stuck: i === s.stuck })), to: s.to, autoTo: s.autoTo, rate: Math.round(s.rate), want: s.want, close: s.close, valve: r2(s.valve), peak: { ...s.peak, bar: r1(s.peak.bar) }, bar: r2(s.bar), drift: r2(s.drift), esd: s.esd, esdWhy: s.esdWhy, esdAt: s.esdAt, arms: r3(s.arms), spill: Math.round(s.spill * 1000), lel: Math.round(s.lel), light: s.ligh, hot: s.hot, vru: { kg: Math.round(s.vru.kg), on: !ctx.fault('vru.out', 'VRU') }, pipe: s.pipe, holds: holds(ctx, s),
    lorries: s.lorries.map(lorryView), sum: Object.fromEntries(Object.entries(s.sum).map(([k, v]) => [k, r1(v)])) as unknown as LiquidState['sum'], stock: Math.round(liqStock(s)), error: r2(liqError(s)),
  };
}
export type LiquidView = ReturnType<typeof view>;
