import { clamp, cos, DEG, hypot, log, sin } from '../core/math';
import type { Ctx, Module } from '../core/module';
import type { SafetyState } from './safety';
import type { TerminalState } from '../terminal/types';
import { YARD } from '@/seed/site';
import type { CallsState } from '../marine/types';
import type { PowerState } from './power';
import { localHour } from './environment';
import type { SpillState } from './spill';

/** Air, noise, water and wildlife around the port. Simple teaching formulas, no real measurements. */
export interface NatureState { no2: number; dust: number; noise: number; oxygen: number; turbid: number; birds: number; nests: number; ballast: { call: string; ship: string; m3: number; way: 'treated' | 'exchange' }[]; seen: string[]; over: { no2: number; noise: number } }
/** Where noise and dust start now. `db` is the sound level at 50 m from the source, `dust` a share of the largest dust source. Teaching values. */
function sources(ctx: Ctx) {
  const out: { x: number; y: number; db: number; dust: number }[] = [], y = ctx.peek<TerminalState>('yard'), pw = ctx.peek<PowerState>('power');
  for (const c of y?.cranes ?? []) if (c.lift) out.push({ x: Math.round(c.x), y: c.kind === 'sts' ? 10 : c.kind === 'rmg' ? 448 : YARD.y0 + c.row * YARD.dy + 9, db: c.kind === 'sts' ? 68 : 62, dust: 0 });
  const belt = Number(ctx.reading('BLK.RATE') ?? 0); if (belt > 50) out.push({ x: -290, y: 10, db: 70, dust: Math.min(1, belt / 1400) * (ctx.num('env.rain') > 0.5 ? 0.2 : 1) });
  if (ctx.num('road.trucks') > 0) out.push({ x: 542, y: 660, db: Math.round(55 + 5 * log(1 + ctx.num('road.trucks')) * 0.4343), dust: 0 });
  for (const c of ctx.peek<CallsState>('calls')?.calls ?? []) if (c.moor && pw?.ships[c.id] !== 'shore') out.push({ x: Math.round(c.x), y: Math.round(c.body?.y ?? -20), db: 64, dust: 0.08 });
  if (pw?.gens?.some((g) => g.state === 'on')) out.push({ x: -190, y: 580, db: 74, dust: 0.05 });
  if (ctx.reading('FIR.FIRE') === true) for (const q of ctx.peek<SafetyState>('safety')?.list ?? []) if (!q.end && q.size > 0) out.push({ x: Math.round(q.x), y: Math.round(q.y), db: 75, dust: Math.min(1, 0.2 + q.size) });
  return out;
}
export const STATION: [number, number] = [1100, 1150], NESTS: [number, number] = [-1300, -40];
export const nature: Module<NatureState> = {
  id: 'nature', period: 60,
  create: () => ({ no2: 18, dust: 22, noise: 48, oxygen: 6.8, turbid: 4, birds: 160, nests: 60, ballast: [], seen: [], over: { no2: 0, noise: 0 } }),
  step(ctx, s, dt) {
    const wind = Math.max(1, ctx.num('env.wind')), to = (ctx.num('env.wdir') + 180) * DEG, h = localHour(ctx.time), calls = ctx.peek<CallsState>('calls')?.calls ?? [], pw = ctx.peek<PowerState>('power'), fire = ctx.reading('FIR.FIRE') === true ? Number(ctx.reading('FIR.SIZE') ?? 0) : 0;
    let no2 = 11 + (h > 6 && h < 20 ? 8 : 2) + ctx.num('road.trucks') * 0.05; for (const c of calls) if (c.body && c.body.y > -3000) { if (pw?.ships[c.id] === 'shore') continue; const dx = STATION[0] - c.body.x, dy = STATION[1] - c.body.y, d = Math.max(200, hypot(dx, dy)), along = (dx * sin(to) + dy * cos(to)) / d; no2 += ((c.kind === 'cruise' ? 60 : c.kind === 'large' ? 40 : 16) * Math.max(0, along) * Math.max(0, along) * 900) / d / wind; }
    s.no2 += (no2 + fire * 0.6 - s.no2) * 0.08; s.dust += (14 + wind * 0.8 + Number(ctx.reading('BLK.RATE') ?? 0) * 0.006 * (ctx.num('env.rain') > 0.5 ? 0.2 : 1) + fire * 1.4 - s.dust) * 0.08;
    const busy = Number(ctx.reading('CT.CRANES') ?? 0) + Number(ctx.reading('YRD.RTG') ?? 0) * 0.03 + (Number(ctx.reading('BLK.RATE') ?? 0) > 50 ? 2 : 0) + ctx.num('road.trucks') * 0.03, noise = 41 + 4.4 * Math.sqrt(busy) + (h > 6 && h < 22 ? 4 : 0) + (ctx.reading('FIR.FIRE') === true ? 9 : 0); s.noise += (noise - s.noise) * 0.3;
    const oil = ctx.peek<SpillState>('spill'), reeds = oil ? oil.zones.REEDS : 0; s.turbid += (ctx.num('dredge.turbid') * 0.35 + 3 - s.turbid) * 0.03; s.oxygen += (7 - clamp(s.turbid / 60, 0, 2) - Math.min(2.5, reeds * 1.5) - s.oxygen) * 0.02; const calm = clamp(1 - Math.max(0, s.noise - 62) / 20 - reeds * 0.9, 0, 1), day = h > 5.5 && h < 19 ? 1 : 0.35; s.birds += (170 * calm * day * (wind > 16 ? 0.4 : 1) - s.birds) * 0.03; if (reeds > 0.05) s.nests = Math.max(0, s.nests - reeds * 0.02);
    if (s.no2 > 40) s.over.no2 += dt / 3600; if (s.noise > (h > 6 && h < 22 ? 60 : 55)) s.over.noise += dt / 3600; for (const c of calls) if (c.moor && !s.seen.includes(c.id) && (c.kind === 'bulk' || c.kind === 'tanker' || c.kind === 'large')) { s.seen.push(c.id); if (s.seen.length > 40) s.seen.shift(); const m3 = Math.round((c.work * (c.kind === 'large' ? 0.4 : 0.12)) / 10) * 10; s.ballast.push({ call: c.id, ship: c.ship, m3, way: 'treated' }); if (s.ballast.length > 8) s.ballast.shift(); }
    ctx.point('AIR.NO2', s.no2); ctx.point('AIR.DUST', s.dust); ctx.point('AIR.NOISE', s.noise); ctx.point('SEAW.OXY', s.oxygen); ctx.point('SEAW.TURB', s.turbid); ctx.point('BIRDS', Math.round(s.birds));
  },
  view: (ctx, s) => view(ctx, s),
};
function view(ctx: Ctx, s: NatureState) {
  return { no2: Math.round(s.no2), dust: Math.round(s.dust), noise: Math.round(s.noise), oxygen: Math.round(s.oxygen * 10) / 10, turbid: Math.round(s.turbid), birds: Math.round(s.birds), nests: Math.round(s.nests), ballast: s.ballast, src: sources(ctx), over: { no2: Math.round(s.over.no2 * 10) / 10, noise: Math.round(s.over.noise * 10) / 10 } };
}
export type NatureView = ReturnType<typeof view>;
