import { cos, hypot, sin } from '../core/math';
import type { Module } from '../core/module';
import { BUOYS } from '@/seed/site';

/** Aids to navigation: every buoy has a solar panel, a battery, a lantern and a position that is watched. */
export interface AidsState { list: { id: string; battery: number; lit: boolean; dx: number; dy: number }[]; served: number }
const DT = 10, OFF = 25; // metres from its place at which a buoy counts as off station
export const aids: Module<AidsState> = {
  id: 'aids', period: DT,
  create: (ctx) => { const r = ctx.rng('aids'); return { list: BUOYS.map((b) => ({ id: b.id, battery: r.range(82, 97), lit: true, dx: 0, dy: 0 })), served: 0 }; },
  step(ctx, s) {
    const sun = ctx.num('env.sun') * (1 - 0.75 * ctx.num('env.cloud')), night = ctx.num('env.sun') < 0.08 || ctx.num('env.vis', 9999) < 2000; let dark = 0, off = 0, low = 100, dc: number | undefined, oc: number | undefined;
    for (const b of s.list) {
      const id = 'BUOY-' + b.id, out = ctx.fault('buoy.dark', id) > 0, loose = ctx.fault('buoy.adrift', id) > 0;
      // The panel fills the battery by day, the lantern uses about 1% an hour at night.
      b.battery = Math.min(100, Math.max(0, b.battery + ((out ? 0 : sun * 4.2) - (night && !out ? 1.1 : 0.05)) * (DT / 3600)));
      const lit = !out && b.battery > 5; if (lit !== b.lit) { b.lit = lit; ctx.emit(lit ? 'aid.lit' : 'aid.dark', id, {}, ctx.faultEvent('buoy.dark', id)); }
      if (loose) { const cur = ctx.num('env.current'), w = ctx.num('env.wind') * 0.012, to = ctx.num('env.wdir') * 0.0174533 + Math.PI; b.dx += (cur + w * sin(to)) * DT * 0.35; b.dy += (w * cos(to)) * DT * 0.35; } // it drags its sinker
      else { const d = hypot(b.dx, b.dy); if (d > 0) { const k = Math.max(0, 1 - (0.6 * DT) / d); b.dx *= k; b.dy *= k; if (k === 0) { s.served++; ctx.emit('aid.back', id, {}); } } } // the buoy tender tows it back
      if (!b.lit) { dark++; dc = ctx.faultEvent('buoy.dark', id); } if (hypot(b.dx, b.dy) > OFF) { off++; oc = ctx.faultEvent('buoy.adrift', id); } low = Math.min(low, b.battery);
    }
    ctx.point('AID.DARK', dark, 'good', dc); ctx.point('AID.OFF', off, 'good', oc); ctx.point('AID.BATT', low);
  },
  view: (_ctx, s) => ({ list: s.list.map((b) => ({ id: b.id, lit: b.lit, battery: Math.round(b.battery), dx: Math.round(b.dx * 10) / 10, dy: Math.round(b.dy * 10) / 10 })), served: s.served }),
};
export type AidsView = { list: { id: string; lit: boolean; battery: number; dx: number; dy: number }[]; served: number };
