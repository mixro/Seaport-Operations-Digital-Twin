import { clamp, cos, TAU } from '../core/math';
import { refuse, type Module } from '../core/module';
import { PARAMS } from '@/seed/params';
import { FIRE as F } from '@/seed/safety';
import { localHour } from './environment';

const W = PARAMS.water;
/** Drinking water: city main, inlet valve, ground tank, two variable-speed pumps, port network. All volumes in m³. */
export interface WaterState { volume: number; speed: number; run: [boolean, boolean]; ready: [boolean, boolean]; lead: 0 | 1; valve: number; inTotal: number; outTotal: number; lossTotal: number; fireTotal: number; start: number; pressure: number; want: number }

export const water: Module<WaterState> = {
  id: 'water', period: 1,
  create: () => { const v = W.tank * 0.8; return { volume: v, speed: 60, run: [true, false], ready: [true, true], lead: 0, valve: 40, inTotal: 0, outTotal: 0, lossTotal: 0, fireTotal: 0, start: v, pressure: W.sp, want: 0 }; },
  step(ctx, s, dt) {
    const r = ctx.rng('water');
    const powered = ctx.flag('power.WTR', true);
    for (const i of [0, 1] as const) {
      const id = `WTR-P${i + 1}`;
      const trip = ctx.fault('pump.trip', id) > 0 || ctx.flag('stop.' + id) || ctx.flag('work.' + id);
      if (trip && s.ready[i]) { s.ready[i] = false; s.run[i] = false; const e = ctx.emit('pump.tripped', id, {}, ctx.faultEvent('pump.trip', id) ?? ctx.causeOf('stop.' + id)); ctx.point(`${id}.RUN`, false, 'good', e); ctx.point('WTR.PRESS', s.pressure, 'good', e); }
      if (!trip && !s.ready[i]) s.ready[i] = true;
    }
    // Duty and standby: the healthy lead pump runs, the second helps when the first is not enough.
    // The lower part of the tank belongs to the fire pumps, so the drinking water pumps stop above it.
    const keep = F.reserve;
    const lead = s.ready[s.lead] ? s.lead : ((1 - s.lead) as 0 | 1);
    const other = (1 - lead) as 0 | 1;
    s.run[lead] = powered && s.ready[lead] && s.volume > keep;
    s.run[other] = powered && s.ready[other] && s.volume > keep && (s.run[other] ? s.speed > 45 : s.speed > 97);
    const running = +s.run[0] + +s.run[1];

    const h = localHour(ctx.time);
    if (ctx.time % 10 === 0) s.want = W.baseDemand * (1 + 0.45 * cos(((h - 11) / 24) * TAU)) * (1 + 0.04 * r.normal()) + ctx.num('water.ships');
    const burst = ctx.fault('pipe.burst', 'WTR-NET') * 180;
    const factor = Math.sqrt(clamp(s.pressure / W.sp, 0, 1.3));
    const served = s.want * factor, lost = burst * factor;
    // Static network balance: pump curve against demand, with a short lag from pipe elasticity.
    const n = s.speed / 100;
    const each = running ? (served + lost) / running : 0;
    const head = running ? Math.max(0, W.pumpHead * n * n - 2.6 * (each / W.pumpMax) * (each / W.pumpMax)) : 0;
    s.pressure += (head - s.pressure) * Math.min(1, dt / 8);
    s.speed = ctx.loop('WTR.PC', s.pressure, dt, running > 0);

    const main = ctx.fault('supply.lost', 'WTR-IN') ? 0 : 1;
    s.valve = ctx.loop('WTR.LC', (s.volume / W.tank) * 100, dt);
    const inflow = (s.valve / 100) * W.intakeMax * main;
    const move = running || (s.pressure > 0.2 && s.volume > 40) ? 1 : 0;
    const out = Math.min(served * move, (s.volume * 3600) / dt), leak = Math.min(lost * move, Math.max(0, (s.volume * 3600) / dt - out));
    const fire = Math.min((ctx.num('fire.draw') / 60000) * dt, s.volume); // litres a minute that the fire pumps take
    s.volume += ((inflow - out - leak) * dt) / 3600 - fire; s.fireTotal += fire;
    s.inTotal += (inflow * dt) / 3600; s.outTotal += (out * dt) / 3600; s.lossTotal += (leak * dt) / 3600;
    const kw = running * W.pumpKw * n * n * n;
    ctx.set('load.WTR', powered ? kw + 12 : 0);
    ctx.set('water.pressure', s.pressure); ctx.set('water.volume', s.volume);
    if (burst) ctx.point('WTR.OUT', out + leak, 'good', ctx.faultEvent('pipe.burst', 'WTR-NET'));
    ctx.point('WTR.LEVEL', (s.volume / W.tank) * 100, 'good', main ? undefined : ctx.faultEvent('supply.lost', 'WTR-IN')); ctx.point('WTR.PRESS', s.pressure); ctx.point('WTR.IN', inflow); ctx.point('WTR.OUT', out + leak);
    ctx.point('WTR.SPEED', running ? s.speed : 0); ctx.point('WTR.VALVE', s.valve); ctx.point('WTR.KW', kw);
    ctx.point('WTR-P1.RUN', s.run[0]); ctx.point('WTR-P2.RUN', s.run[1]);
  },
  commands: {
    lead(_ctx, s, cmd, event) {
      if (cmd.value !== 1 && cmd.value !== 2) return refuse('refuse.range', { min: 1, max: 2 });
      s.lead = (cmd.value - 1) as 0 | 1; event();
    },
  },
  view: (_ctx, s) => ({ volume: s.volume, tank: W.tank, run: s.run, ready: s.ready, lead: s.lead, balance: s.volume - (s.start + s.inTotal - s.outTotal - s.lossTotal - s.fireTotal), inTotal: s.inTotal, outTotal: s.outTotal, lossTotal: s.lossTotal, fireTotal: s.fireTotal, reserve: F.reserve }),
};
