import { clamp } from '../core/math';
import { refuse, type Ctx, type Module } from '../core/module';
import { DRAINS, RAIN as R, SEWAGE as W, type DrainId } from '@/seed/safety';
import type { ServicesState } from './services';

/** Rain runs over the yards into pits and pipes. Outfalls work by gravity until the sea stands higher than the water inside. */
export interface Drain { id: DrainId; v: number; /** m3 in pits and pipes */ level: number; /** m above chart datum */ stand: number; /** m of water on the ground */ gate: number; /** 1 open */ mode: 'auto' | 'open' | 'shut'; pump: 'auto' | 'on' | 'off'; run: boolean; first: number; /** m3 in the tank for the first rain */ dirt: number; /** mg/l of oil in the runoff */ out: number; sea: number }
export interface DrainsState { list: Drain[]; sum: { rain: number; out: number; pump: number; treated: number; sea: number; start: number }; oil: number; oilHeld: boolean; sew: { v: number; o2: number; air: number; nh4: number; reuse: number; sum: { in: number; clean: number; reuse: number; held: number }; dirty: number }; dusty: number }
const LOW = R.sill, G = 9.81;
export const levelOf = (v: number, low: number) => { const full = (low - LOW) * R.pit; return v <= full ? LOW + v / R.pit : low + standOf(v, low); };
/** Water that finds no room in the pipes spreads over the lowest tenth of the area. */
export const standOf = (v: number, low: number, ha = 8.5) => Math.max(0, v - (low - LOW) * R.pit) / (ha * 1000);
export const drainError = (s: DrainsState) => s.sum.start + s.sum.rain + s.sum.sea - s.sum.out - s.sum.pump - s.sum.treated - s.list.reduce((a, d) => a + d.v + d.first, 0);

export const drains: Module<DrainsState> = {
  id: 'drains', period: 1,
  create: () => ({ list: DRAINS.map((d) => ({ id: d.id, v: 40, level: LOW + 40 / R.pit, stand: 0, gate: 1, mode: 'auto', pump: 'auto', run: false, first: 0, dirt: 14, out: 0, sea: 0 })), sum: { rain: 0, out: 0, pump: 0, treated: 0, sea: 0, start: 40 * DRAINS.length }, oil: 0.6, oilHeld: false, sew: { v: 320, o2: 2, air: 45, nh4: 1.2, reuse: 180, sum: { in: 0, clean: 0, reuse: 0, held: 0 }, dirty: 0 }, dusty: 0 }),
  step(ctx, s) {
    if (ctx.time % 5) return; const dt = 5, tide = ctx.num('env.tide'), rain = ctx.num('env.rain'), power = ctx.flag('pwr.SS-6.essential', true), ready = ctx.flag('plan.drains') ? 1.25 : 1; let kw = 0, oil = 0, flow = 0;
    s.list.forEach((d, i) => {
      const q = DRAINS[i]!, area = q.ha * 10000; let inn = ((rain * R.runoff) / 1000 / 3600) * area * dt; s.sum.rain += inn; d.dirt = Math.max(2, d.dirt - inn / 90); if (rain < 0.1) d.dirt = Math.min(16, d.dirt + dt / 40000);
      if (d.first < R.first && inn > 0 && d.v < 260) { const t = Math.min(inn, R.first - d.first); d.first += t; inn -= t; } // the first rain takes the oil and dust with it
      d.v += inn; const treat = Math.min(d.first, rain < 1 ? (R.treat / 3600) * dt : 0); if (!s.oilHeld) { d.first -= treat; s.sum.treated += treat; if (treat) oil = Math.max(oil, R.limit * 0.35 + (ctx.fault('separator.full', 'SEP') ? 9 : 0)); }
      d.level = levelOf(d.v, q.low); const stuck = ctx.fault('outfall.stuck', q.id) > 0, want = stuck ? 0 : d.mode === 'auto' ? (tide < d.level - 0.02 ? 1 : 0) : d.mode === 'open' ? 1 : 0; d.gate = clamp(d.gate + (want > d.gate ? 1 : -1) * Math.min(Math.abs(want - d.gate), dt / 40), 0, 1);
      const head = d.level - Math.max(tide, LOW + 0.4), Q = 0.62 * R.pipe * ready * d.gate * Math.sqrt(2 * G * Math.min(3, Math.abs(head))); d.out = 0; d.sea = 0; if (head > 0.01) { const o = Math.min(d.v, Q * dt); d.v -= o; s.sum.out += o; d.out = o / dt; } else if (head < -0.01 && d.gate > 0) { const o = Q * dt; d.v += o; s.sum.sea += o; d.sea = o / dt; }
      const bad = ctx.fault('drain.pump', q.id) > 0; d.run = power && !bad && (d.pump === 'on' || (d.pump === 'auto' && (d.run ? d.level > 1.4 && (head < 1.2 || d.level > 3.2) : d.level > 2.4 && (d.gate < 0.5 || d.level > 3.6)))) && d.v > 20; if (d.run) { const o = Math.min(d.v, R.pump * dt); d.v -= o; s.sum.pump += o; d.out += o / dt; kw += R.pumpKw; }
      // A very high sea runs over the quay.
      if (tide > 5) { const o = (tide - 5) * area * 0.004 * dt; d.v += o; s.sum.sea += o; } const top = (q.low - LOW) * R.pit + R.edge * q.ha * 1000; if (d.v > top && tide < 5) { const o = (d.v - top) * 0.1; d.v -= o; s.sum.out += o; } // deep water finds its way over the quay edge
      d.level = levelOf(d.v, q.low); const was = d.stand; d.stand = standOf(d.v, q.low, q.ha); flow += d.out;
      if (was < 0.02 && d.stand >= 0.02) ctx.emit('flood.start', q.id, {}, ctx.faultEvent('outfall.stuck', q.id) ?? ctx.faultEvent('drain.pump', q.id) ?? ctx.causeOf('env.cause')); if (was >= 0.02 && d.stand < 0.02) ctx.emit('flood.end', q.id, {});
    });
    if (!(s.oilHeld && ctx.fault('separator.full', 'SEP'))) s.oil += ((oil || 0.6) - s.oil) * 0.02; /* held water keeps its oil until the separator is empty */ const high = s.oil > R.limit; if (high && !s.oilHeld) { s.oilHeld = true; ctx.emit('separator.stop', 'SEP', { mg: Math.round(s.oil) }, ctx.faultEvent('separator.full', 'SEP')); } if (s.oilHeld && !ctx.fault('separator.full', 'SEP') && s.oil < 2) s.oilHeld = false;
    sewage(ctx, s, dt); ctx.set('load.DRAIN', kw + s.sew.air * 0.55); if (ctx.time % 10 === 0) publish(ctx, s, flow);
  },
  commands: {
    gate(_c, s, cmd, event) { const d = s.list.find((q) => q.id === cmd.target), v = String(cmd.value); if (!d) return refuse('refuse.noAsset', { asset: cmd.target }); if (v !== 'auto' && v !== 'open' && v !== 'shut') return refuse('refuse.unknown', { action: v }); d.mode = v; event(); },
    pump(ctx, s, cmd, event) { const d = s.list.find((q) => q.id === cmd.target), v = String(cmd.value); if (!d) return refuse('refuse.noAsset', { asset: cmd.target }); if (v !== 'auto' && v !== 'on' && v !== 'off') return refuse('refuse.unknown', { action: v }); if (v === 'on' && ctx.fault('drain.pump', d.id)) return refuse('refuse.faultStays'); d.pump = v; event(); },
  },
  view: (ctx, s) => ({ list: s.list.map((d) => ({ ...d, v: Math.round(d.v), level: r2(d.level), stand: Math.round(d.stand * 1000) / 1000, gate: r2(d.gate), first: Math.round(d.first), dirt: r2(d.dirt), out: r2(d.out), sea: r2(d.sea) })), oil: r2(s.oil), oilHeld: s.oilHeld, sum: s.sum, error: drainError(s), sew: { ...s.sew, v: Math.round(s.sew.v), o2: r2(s.sew.o2), air: Math.round(s.sew.air), nh4: r2(s.sew.nh4), reuse: Math.round(s.sew.reuse) }, tide: r2(ctx.num('env.tide')), rain: r2(ctx.num('env.rain')) }),
};
/** Sewage from the buildings and the ships. Bacteria need oxygen, and a blower with a control loop gives it. */
function sewage(ctx: Ctx, s: DrainsState, dt: number) {
  const w = s.sew, svc = ctx.peek<ServicesState>('services'), ships = svc && svc.tank > 0 ? 12 : 0, h = (((ctx.time + 10800) % 86400) + 86400) % 86400 / 3600, inn = W.people * (h > 6 && h < 20 ? 1.3 : 0.5) + ships, power = ctx.flag('pwr.SS-6.essential', true), broken = ctx.fault('blower.out', 'STP') > 0;
  w.air = ctx.loop('STP.DO', w.o2, dt, power && !broken); const load = W.flow * clamp((w.v - 60) / 260, 0, 1), eat = 0.012 * (load / W.flow) * (w.o2 / (w.o2 + 0.5)); w.o2 = clamp(w.o2 + dt * ((w.air / 100) * 0.0042 * (8 - w.o2) - eat), 0, 8);
  const goal = 1.2 + 45 * Math.max(0, 0.7 - w.o2 / (w.o2 + 0.7)); w.nh4 += ((goal - w.nh4) * dt) / 5400; const fit = w.nh4 < 5, q = Math.min(w.v, (load * dt) / 3600);
  w.v += (inn * dt) / 3600; w.sum.in += (inn * dt) / 3600; if (fit && w.v > 60) { w.v -= q; w.sum.clean += q; const r = Math.min(q * 0.6, W.reuse - w.reuse); w.reuse += r; } else w.sum.held += q; w.v = Math.min(w.v, W.tank); const use = Math.min(w.reuse, (W.use * (ctx.num('env.rain') > 1 ? 0 : 1) * (h > 7 && h < 19 ? 1.6 : 0.4) * dt) / 3600); w.reuse -= use; w.sum.reuse += use;
}
function publish(ctx: Ctx, s: DrainsState, flow: number) {
  const env = ctx.causeOf('env.cause'); for (const d of s.list) { const e = ctx.faultEvent('outfall.stuck', d.id) ?? ctx.faultEvent('drain.pump', d.id) ?? env; ctx.point(`${d.id}.LEVEL`, d.level, 'good', e); ctx.point(`${d.id}.STAND`, d.stand * 100, 'good', e); ctx.point(`${d.id}.GATE`, d.gate * 100, 'good', e); ctx.point(`${d.id}.PUMP`, d.run, 'good', e); }
  DRAINS.forEach((q, i) => { if (q.col >= 0) { const v = s.list[i]!.stand, k = `flood.${q.col}`, on = ctx.num(k) > 0 ? v > R.socket * 0.5 : v > R.socket; ctx.set(k, on ? v : 0, on ? env : undefined); } }); const e = ctx.faultEvent('separator.full', 'SEP');
  ctx.point('DRN.OUT', flow * 3600); ctx.point('DRN.OIL', s.oil, 'good', e); ctx.point('DRN.FIRST', s.list.reduce((a, d) => a + d.first, 0)); ctx.point('DRN.ERR', Math.abs(drainError(s)) < 0.001 ? 0 : drainError(s)); const b = ctx.faultEvent('blower.out', 'STP');
  ctx.point('STP.O2', s.sew.o2, 'good', b); ctx.point('STP.AIR', s.sew.air, 'good', b); ctx.point('STP.NH4', s.sew.nh4, 'good', b); ctx.point('STP.LEVEL', (s.sew.v / W.tank) * 100, 'good', b); ctx.point('STP.REUSE', s.sew.reuse); ctx.set('water.reuse', s.sew.reuse > 5);
}
const r2 = (n: number) => Math.round(n * 100) / 100;
