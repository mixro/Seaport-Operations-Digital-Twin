import { clamp } from '../core/math';
import { refuse, type Ctx, type Module } from '../core/module';
import { CHILL as C, COLD, ROOMS } from '@/seed/control';
import type { CruiseState } from './cruise';
import { localHour } from './environment';

/** Cooling of buildings: air handling units take heat out of the rooms, cold water carries it to two chillers. Heat in kWh always balances. */
export interface Room { T: number; valve: number; air: number; dirt: number; q: number; gain: number; stored: number; run: boolean }
type ChId = 'CH-1' | 'CH-2';
export interface ClimateState { rooms: Record<string, Room>; cold: Room; ch: Record<ChId, { mode: 'auto' | 'on' | 'off'; run: boolean; at: number; q: number; kw: number; hours: number }>; lead: ChId; water: number; sum: { gain: number; out: number; start: number }; kw: Record<string, number>; load: number }
const CH: ChId[] = ['CH-1', 'CH-2'];
const store = (s: ClimateState) => ROOMS.reduce((a, r) => a + r.cap * s.rooms[r.id]!.T, 0) + COLD.cap * s.cold.T + C.cap * s.water;
/** Heat that came in, less heat that left, less what is stored. Zero when the model is right. */
export const heatError = (s: ClimateState) => s.sum.gain - s.sum.out - (store(s) - s.sum.start);
const room = (T: number, q: number): Room => ({ T, valve: 50, air: 1, dirt: 0.08, q, gain: q, stored: 0, run: true });
export const roomTemp = (s: ClimateState | undefined, id: string) => s?.rooms[id]?.T ?? 22;

export const climate: Module<ClimateState> = {
  id: 'climate', period: 5,
  create: () => { const s: ClimateState = { rooms: Object.fromEntries(ROOMS.map((r) => [r.id, room(r.sp, r.base)])), cold: room(COLD.sp, 45), ch: { 'CH-1': { mode: 'auto', run: true, at: 0, q: 300, kw: 70, hours: 4100 }, 'CH-2': { mode: 'auto', run: false, at: 0, q: 0, kw: 0, hours: 3720 } }, lead: 'CH-1', water: C.sp, sum: { gain: 0, out: 0, start: 0 }, kw: {}, load: 300 }; s.sum.start = store(s); return s; },
  step(ctx, s, dt) {
    const air = ctx.num('env.temp', 28), sun = ctx.num('env.sun'), hour = localHour(ctx.time), H = dt / 3600, cr = ctx.peek<CruiseState>('cruise'), people = cr?.job ? Object.entries(cr.n).reduce((a, [k, n]) => a + (k === 'o.ship' || k === 'o.gangway' || k === 'o.kerb' ? 0 : n), 0) : 0, kw: Record<string, number> = {}, draw = (sub: string, cls: string, v: number) => { const k = `${sub}.${cls}`; kw[k] = (kw[k] ?? 0) + v; };
    const servers = ctx.num('it.heat', 1); let toWater = 0;
    for (const r of ROOMS) {
      const q = s.rooms[r.id]!, on = ctx.flag(`pwr.${r.sub}.${r.cls}`, true), fan = on && !ctx.fault('fan.fail', r.id) && !ctx.flag('stop.' + r.id); const inside = r.id === 'AHU-CR' ? r.base * (hour > 5 && hour < 22 ? 1 : 0.4) + people * 0.12 + sun * 90 : r.id === 'AHU-SRV' ? r.base * servers : r.id === 'AHU-SS' ? r.base * (0.4 + Number(ctx.reading('PWR.LOAD') ?? 10) / 16) : r.base;
      q.dirt = Math.min(0.9, q.dirt + dt / (3600 * 24 * 60)); const dirt = Math.max(q.dirt, ctx.fault('filter.dirty', r.id) ? C.dirty : 0); q.air += ((fan ? 1 - dirt * 0.8 : 0) - q.air) * Math.min(1, dt / 20); q.run = fan;
      const want = ctx.loop(`${r.id}.TC`, q.T, dt, fan); q.valve = ctx.fault('valve.stuck', r.id) ? q.valve : want; q.q = Math.max(0, r.max * (q.valve / 100) * q.air * clamp((q.T - s.water) / (r.sp - C.sp), 0, 1.6)); q.gain = inside + r.ua * (air - q.T) + (fan ? r.fan * 0.8 : 0); q.T += ((q.gain - q.q) * H) / r.cap; s.sum.gain += q.gain * H; toWater += q.q; if (fan) draw(r.sub, r.cls, r.fan * (0.5 + 0.5 * q.air));
    }
    // The cold store has its own machine with its own outdoor unit.
    const c = s.cold, on = ctx.flag(`pwr.${COLD.sub}.${COLD.cls}`, true) && !ctx.fault('cold.trip', 'COLD'), open = ctx.fault('cold.door', 'COLD') > 0; const out = ctx.loop('COLD.TC', c.T, dt, on); c.run = on; c.valve = out; c.q = on ? (COLD.max * out) / 100 : 0; c.gain = COLD.base + (COLD.ua + (open ? 1.6 : 0)) * (air - c.T); c.T += ((c.gain - c.q) * H) / COLD.cap; s.sum.gain += c.gain * H; s.sum.out += c.q * H; draw(COLD.sub, COLD.cls, c.q / COLD.cop + (on ? 1.5 : 0));
    // Chillers: the lead one runs, the second one helps when the water gets too warm.
    const pumps = ctx.flag('pwr.SS-6.essential', true); s.load = toWater; const lead = usable(ctx, s, s.lead) ? s.lead : s.lead === 'CH-1' ? 'CH-2' : 'CH-1'; const n = CH.filter((id) => s.ch[id].run).length, part = ctx.loop('CHW.TC', s.water, dt, n > 0) / 100;
    for (const id of CH) { const h = s.ch[id], ok = usable(ctx, s, id), need = h.mode === 'on' || (h.mode === 'auto' && (id === lead || s.water > C.sp + 2.5 || (h.run && toWater > C.kw * 0.72))), want = ok && need && pumps; if (want !== h.run && (!want || ctx.time - h.at > C.start)) { h.run = want; h.at = ctx.time; ctx.emit(want ? 'chiller.on' : 'chiller.off', id, {}, ctx.faultEvent('chiller.trip', id === 'CH-1' ? 'CH-1' : 'CH-2') ?? ctx.faultEvent('chiller.trip', 'CH-1') ?? ctx.causeOf('pwr.SS-6.essential')); } const cop = C.cop * clamp(1 - (air - 25) * 0.018, 0.6, 1.25); h.q = h.run ? C.kw * part * clamp((s.water - 2) / 3, 0, 1) : 0; h.kw = h.run ? h.q / cop + 12 : 0; if (h.run) { h.hours += H; } draw(id === 'CH-1' ? 'SS-6' : 'SS-5', id === 'CH-1' ? 'essential' : 'normal', h.kw); }
    const cool = CH.reduce((a, id) => a + s.ch[id].q, 0); s.water += ((toWater - cool) * H) / C.cap; s.sum.out += cool * H; if (pumps && n) draw('SS-6', 'essential', C.pump * 2); s.kw = kw; publish(ctx, s);
  },
  commands: {
    unit(ctx, s, cmd, event) { const h = s.ch[cmd.target as ChId], v = String(cmd.value); if (!h) return refuse('refuse.noAsset', { asset: cmd.target }); if (v !== 'auto' && v !== 'on' && v !== 'off') return refuse('refuse.unknown', { action: v }); if (v === 'on' && !usable(ctx, s, cmd.target as ChId)) return refuse('refuse.noSupply'); h.mode = v; event(); },
    lead(_c, s, cmd, event) { if (!s.ch[cmd.value as ChId]) return refuse('refuse.noAsset', { asset: String(cmd.value) }); s.lead = cmd.value as ChId; event(); },
    filter(ctx, s, cmd, event) { const r = s.rooms[cmd.target]; if (!r) return refuse('refuse.noAsset', { asset: cmd.target }); if (ctx.fault('filter.dirty', cmd.target)) return refuse('refuse.fault'); r.dirt = 0.03; event(); },
  },
  view: (_c, s) => ({ rooms: Object.fromEntries(Object.entries(s.rooms).map(([k, r]) => [k, look(r)])), cold: look(s.cold), ch: Object.fromEntries(CH.map((id) => [id, { ...s.ch[id], q: Math.round(s.ch[id].q), kw: Math.round(s.ch[id].kw), hours: Math.round(s.ch[id].hours) }])) as ClimateState['ch'], lead: s.lead, water: r1(s.water), load: Math.round(s.load), kw: Math.round(Object.values(s.kw).reduce((a, v) => a + v, 0)), error: r1(heatError(s)) }),
};
const r1 = (v: number) => Math.round(v * 10) / 10, look = (r: Room) => ({ T: r1(r.T), valve: Math.round(r.valve), air: Math.round(r.air * 100), dirt: Math.round(r.dirt * 100), q: Math.round(r.q), gain: Math.round(r.gain), run: r.run });
const usable = (ctx: Ctx, _s: ClimateState, id: ChId) => !ctx.fault('chiller.trip', id) && !ctx.flag('stop.' + id) && ctx.flag(id === 'CH-1' ? 'pwr.SS-6.essential' : 'pwr.SS-5.normal', true);
function publish(ctx: Ctx, s: ClimateState) {
  const hot = ctx.faultEvent('chiller.trip', 'CH-1') ?? ctx.faultEvent('chiller.trip', 'CH-2') ?? ctx.causeOf('pwr.SS-6.essential'); for (const r of ROOMS) { const q = s.rooms[r.id]!, e = ctx.faultEvent('fan.fail', r.id) ?? ctx.faultEvent('valve.stuck', r.id) ?? ctx.faultEvent('filter.dirty', r.id) ?? hot; ctx.point(`${r.id}.TEMP`, q.T, 'good', e); ctx.point(`${r.id}.VALVE`, q.valve); ctx.point(`${r.id}.FAN`, q.run, 'good', e); ctx.point(`${r.id}.AIR`, q.air * 100, 'good', e); }
  ctx.point('COLD.TEMP', s.cold.T, 'good', ctx.faultEvent('cold.trip', 'COLD') ?? ctx.faultEvent('cold.door', 'COLD') ?? ctx.causeOf('pwr.SS-5.normal')); ctx.point('COLD.OUT', s.cold.valve); ctx.point('CHW.TEMP', s.water, 'good', hot); ctx.point('CHW.LOAD', s.load); ctx.point('CHW.OUT', ctx.reading('CHW.OUT') === undefined ? 50 : CH.reduce((a, id) => a + s.ch[id].q, 0) / (C.kw * 2) * 100); for (const id of CH) { ctx.point(`${id}.RUN`, s.ch[id].run, 'good', ctx.faultEvent('chiller.trip', id)); ctx.point(`${id}.KW`, s.ch[id].kw); }
  ctx.point('HVAC.KW', Object.values(s.kw).reduce((a, v) => a + v, 0)); for (const id of CH) ctx.set('run.' + id, s.ch[id].run); ctx.set('room.SRV', Math.round(s.rooms['AHU-SRV']!.T * 10) / 10, ctx.faultEvent('fan.fail', 'AHU-SRV') ?? hot); ctx.set('room.CRUISE', Math.round(s.rooms['AHU-CR']!.T * 10) / 10);
}
