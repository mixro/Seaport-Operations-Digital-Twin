import { refuse, type Ctx, type Module } from '../core/module';
import type { SimTime } from '../core/types';
import type { TerminalState } from '../terminal/types';
import { CYBER, CYBER_TIME, IT, SWITCHES_IT, SYSTEMS, type CyberStep, type SysId } from '@/seed/control';

/** Port IT: networks, server rooms and the systems that depend on them. A system that is down sends no new values, so the screens keep the last ones. */
export interface Sys { up: boolean; state: 'up' | 'switch' | 'boot' | 'down' | 'locked'; copy: 1 | 2; at: SimTime; event: number }
interface Cyber { id: string; at: SimTime; event: number; steps: { id: CyberStep; at: SimTime }[]; end: SimTime; hit: SysId[] }
export interface ItState { sys: Record<SysId, Sys>; net: Record<string, boolean>; hot: boolean; boot: SimTime; clock: number; gps: number; queue: number; records: number; fixed: number; paper: number; lifts: number; backup: SimTime; since: number; auto: boolean; cyber: Cyber | null; past: Cyber[]; used: number[]; msg: number; down: Record<string, number> }
const FAULT: Partial<Record<SysId, string>> = { TOS: 'tos.link', PCS: 'pcs.out', VTSS: 'vtss.out', SCADA: 'scada.out', RFM: 'rfm.out', VHF: 'vhf.out', '5G': 'radio.out' };
const def = (id: SysId) => SYSTEMS.find((s) => s.id === id)!;

export const it: Module<ItState> = {
  id: 'it', period: 5,
  create: (ctx) => ({ sys: Object.fromEntries(SYSTEMS.map((q) => [q.id, { up: true, state: 'up', copy: q.room === 2 ? 2 : 1, at: 0, event: 0 }])) as unknown as ItState['sys'], net: { 'NET-A': true, 'NET-B': true }, hot: false, boot: 0, clock: 0, gps: 1.2, queue: 0, records: 0, fixed: 0, paper: 0, lifts: 0, backup: ctx.time - 5400, since: 0, auto: true, cyber: null, past: [], used: [], msg: 0, down: {} }),
  step(ctx, s, dt) { network(ctx, s); harm(ctx, s); systems(ctx, s, dt); traffic(ctx, s, dt); publish(ctx, s); },
  commands: {
    auto(_c, s, cmd, event) { s.auto = cmd.value === true; event(); },
    copy(ctx, s, cmd, event) { const q = s.sys[cmd.target as SysId]; if (!q) return refuse('refuse.noAsset', { asset: cmd.target }); if (!def(cmd.target as SysId).spare) return refuse('refuse.noSpare'); if (q.state === 'switch' || q.state === 'boot') return refuse('refuse.busyStep'); if (q.state === 'locked') return refuse('refuse.locked'); q.copy = q.copy === 1 ? 2 : 1; q.state = 'switch'; q.up = false; q.at = ctx.time; event(); },
    step(ctx, s, cmd, event) { const c = s.cyber; if (!c) return refuse('refuse.noIncident'); const want = CYBER[c.steps.length], v = String(cmd.value) as CyberStep; if (!want || v !== want) return refuse('refuse.secOrder', {}, want ? [`it.step.${want}`] : []); if (!ready(ctx, c)) return refuse('refuse.secWait'); go(ctx, c, v); event(); },
    backup(ctx, s, _cmd, event) { if (s.cyber || !s.sys.BKP.up) return refuse('refuse.locked'); s.backup = ctx.time; s.since = 0; event(); },
    records(ctx, s, _cmd, event) { if (!s.sys.TOS.up) return refuse('refuse.tosDown'); if (s.records < 1) return refuse('refuse.doneAlready'); s.paper = ctx.time + 1800; event(); },
  },
  view: (_c, s) => ({ sys: Object.fromEntries(SYSTEMS.map((q) => { const v = s.sys[q.id]; return [q.id, { up: v.up, state: v.state, copy: v.copy, at: v.at }]; })) as Record<SysId, { up: boolean; state: Sys['state']; copy: 1 | 2; at: number }>, net: { ...s.net }, hot: s.hot, clock: Math.round(s.clock * 1000), gps: Math.round(s.gps * 10) / 10, queue: Math.round(s.queue), records: Math.ceil(s.records), fixed: Math.floor(s.fixed), helping: s.paper, backup: s.backup, since: Math.round(s.since), auto: s.auto, msg: Math.round(s.msg), cyber: s.cyber ? { ...s.cyber, steps: s.cyber.steps, next: CYBER[s.cyber.steps.length] ?? null } : null, past: s.past, down: s.down }),
};
export type ItView = ReturnType<NonNullable<typeof it.view>> & object;
function network(ctx: Ctx, s: ItState) {
  const power = ctx.flag('pwr.ups', true); for (const id of SWITCHES_IT) { const up = power && !ctx.fault('switch.out', id); if (up !== s.net[id]) { s.net[id] = up; ctx.emit(up ? 'net.up' : 'net.down', id, {}, ctx.faultEvent('switch.out', id) ?? ctx.causeOf('pwr.ups')); } }
  // Servers switch themselves off before the heat damages them, and start again when the room is cool.
  const T = ctx.num('room.SRV', 23); if (!s.hot && T > IT.hot) { s.hot = true; ctx.emit('server.hot', 'SRV-1', { t: Math.round(T) }, ctx.causeOf('room.SRV')); } else if (s.hot && T < IT.warm - 2) { s.hot = false; s.boot = ctx.time + IT.boot; ctx.emit('server.boot', 'SRV-1', {}, ctx.causeOf('room.SRV')); }
}
const roomUp = (ctx: Ctx, s: ItState, room: number) => room === 0 || (ctx.flag('pwr.ups', true) && (room === 2 || (!s.hot && ctx.time >= s.boot && !ctx.fault('server.out', 'SRV-1'))));
const need = (s: ItState, k: string): boolean => (k === 'NET' ? s.net['NET-A']! || s.net['NET-B']! : s.sys[k as SysId].up);
function why(ctx: Ctx, s: ItState, id: SysId): number | undefined { const f = FAULT[id]; const own = f ? ctx.faultEvent(f, id) : undefined; if (own !== undefined) return own; if (s.cyber) return s.cyber.event; for (const k of def(id).needs) if (!need(s, k)) return k === 'NET' ? ctx.faultEvent('switch.out', 'NET-A') ?? ctx.causeOf('pwr.ups') : s.sys[k as SysId].event || undefined; return ctx.faultEvent('server.out', 'SRV-1') ?? (s.hot ? ctx.causeOf('room.SRV') : ctx.causeOf('pwr.ups')); }
function systems(ctx: Ctx, s: ItState, dt: number) {
  const now = ctx.time; for (const q of SYSTEMS) {
    const v = s.sys[q.id], cut = !!s.cyber && q.zone === 'office' && !s.cyber.steps.some((x) => x.id === 'open' && now - x.at >= CYBER_TIME.open) && (s.cyber.hit.includes(q.id) || (s.cyber.steps.length > 0 && q.id !== 'TOS') || (q.id === 'TOS' && s.cyber.steps.some((x) => x.id === 'clean')) ) && !(q.id === 'TOS' && s.cyber.steps.some((x) => x.id === 'restore' && now - x.at >= CYBER_TIME.restore));
    const f = FAULT[q.id], broken = f ? ctx.fault(f, q.id) > 0 : false, base = !broken && q.needs.every((k) => need(s, k)), here = q.room === 0 ? true : roomUp(ctx, s, v.copy), other = q.spare && q.room !== 0 && roomUp(ctx, s, 3 - v.copy); const was = v.up;
    if (cut) { v.state = 'locked'; v.up = false; } else if (v.state === 'locked') { v.state = 'boot'; v.at = now; }
    else if (v.state === 'switch' || v.state === 'boot') { if (now - v.at >= (v.state === 'boot' ? IT.boot : IT.failover)) { v.up = base && here; v.state = v.up ? 'up' : 'down'; } }
    else if (!here && other) { v.copy = (3 - v.copy) as 1 | 2; v.state = 'switch'; v.up = false; v.at = now; } else { v.up = base && here; v.state = v.up ? 'up' : 'down'; }
    if (was && !v.up) { v.event = ctx.emit('it.down', q.id, {}, why(ctx, s, q.id)); } else if (!was && v.up) ctx.emit('it.up', q.id, {}, v.event || undefined); if (!v.up) s.down[q.id] = (s.down[q.id] ?? 0) + dt;
  }
  const drift = ctx.fault('clock.drift', 'NTP') > 0; s.clock = drift ? s.clock + IT.drift * dt : s.clock * (s.sys.NTP.up ? 0.8 : 1); const far = ctx.fault('gps.drift', 'POS') ? 18 : 1.2 + (s.clock > IT.driftMax ? 6 : 0); s.gps += (far - s.gps) * 0.02;
}
/** Work goes on by radio and paper. What was done without the system must be entered later. */
function traffic(ctx: Ctx, s: ItState, dt: number) {
  const y = ctx.peek<TerminalState>('yard'), n = y ? y.log.lifts - s.lifts : 0; if (y) s.lifts = y.log.lifts; const first = s.msg === 0 && n > 500; if (first) return; s.since += n; s.msg += n * 8; if (ctx.time - s.backup >= 4 * 3600 && s.sys.BKP.up && !s.cyber) { s.backup = ctx.time; s.since = 0; }
  if (!s.sys.TOS.up) { s.records += n; s.queue += n * 3 + dt * 0.4; } else { s.queue = Math.max(0, s.queue - dt * 6); if (s.records > 0) { const k = Math.min(s.records, (IT.fix * (ctx.time < s.paper ? 3 : 1) * dt) / 60); s.records -= k; s.fixed += k; if (s.records < 0.001) { s.records = 0; ctx.emit('records.done', 'TOS', { n: Math.round(s.fixed) }, s.sys.TOS.event || undefined); s.fixed = 0; } } }
}
/** Harmful software reaches the office network. Separate networks keep cranes, traffic service and power safe. Shows defence and recovery only. */
function harm(ctx: Ctx, s: ItState) {
  const e = ctx.faultEvent('malware', 'OFFICE'), now = ctx.time; if (e !== undefined && !s.used.includes(e) && !s.cyber) { s.used.push(e); s.cyber = { id: `CYB-${s.used.length}`, at: now, event: e, steps: [], end: 0, hit: ['PCS'] }; ctx.emit('cyber.start', 'OFFICE', {}, e); } const c = s.cyber; if (!c) return;
  if (!c.steps.length) { if (now - c.at > 420 && !c.hit.includes('GATEIT')) c.hit.push('GATEIT', 'MSW'); if (now - c.at > 900 && !c.hit.includes('TOS')) c.hit.push('TOS'); }
  if (c.steps.length === CYBER.length) { if (ready(ctx, c)) { c.end = now; ctx.emit('cyber.end', 'OFFICE', { min: Math.round((now - c.at) / 60) }, c.event); s.records += s.since; s.past.push(c); if (s.past.length > 5) s.past.shift(); s.cyber = null; } return; } if (s.auto && now - c.at > 60 && ready(ctx, c)) go(ctx, c, CYBER[c.steps.length]!);
}
const ready = (ctx: Ctx, c: Cyber) => { const l = c.steps.at(-1); return !l || ctx.time - l.at >= CYBER_TIME[l.id]; };
function go(ctx: Ctx, c: Cyber, id: CyberStep) { c.steps.push({ id, at: ctx.time }); ctx.emit('cyber.step', 'OFFICE', { step: id }, c.event); }
function publish(ctx: Ctx, s: ItState) {
  const tos = s.sys.TOS, air = s.sys['5G'], blind = !tos.up || !air.up, e = !tos.up ? tos.event : !air.up ? air.event : undefined; ctx.set('it.paper', blind ? IT.paper : 0, e); ctx.set('it.wrong', blind ? IT.wrong : s.gps > IT.driftGps ? IT.wrong * 0.6 : 0, e ?? ctx.faultEvent('gps.drift', 'POS') ?? ctx.faultEvent('clock.drift', 'NTP')); ctx.set('it.gate', s.sys.GATEIT.up ? 1 : IT.gate, s.sys.GATEIT.event || undefined); ctx.set('it.vts', s.sys.VTSS.up, s.sys.VTSS.event || undefined); ctx.set('it.pcs', s.sys.PCS.up, s.sys.PCS.event || undefined);
  ctx.set('it.heat', s.hot || !roomUp(ctx, s, 1) ? 0.12 : 1); for (const q of SYSTEMS) { for (const k of q.ctl) ctx.set('ctl.' + k, s.sys[q.id].up, s.sys[q.id].event || undefined); ctx.point(`IT.${q.id}`, s.sys[q.id].up, 'good', s.sys[q.id].event || undefined); } ctx.set('ctl.RFM-SYS', s.sys.RFM.up);
  for (const id of SWITCHES_IT) ctx.point(`IT.${id}`, s.net[id]!, 'good', ctx.faultEvent('switch.out', id)); ctx.point('IT.DOWN', SYSTEMS.filter((q) => !s.sys[q.id].up).length); ctx.point('IT.QUEUE', s.queue, 'good', tos.event || undefined); ctx.point('IT.RECORDS', Math.ceil(s.records), 'good', tos.event || undefined); ctx.point('IT.CLOCK', s.clock * 1000, 'good', ctx.faultEvent('clock.drift', 'NTP')); ctx.point('IT.GPS', s.gps, 'good', ctx.faultEvent('gps.drift', 'POS') ?? ctx.faultEvent('clock.drift', 'NTP')); ctx.point('IT.SRV', ctx.num('room.SRV', 23), 'good', ctx.causeOf('room.SRV')); ctx.point('IT.CYBER', !!s.cyber, 'good', s.cyber?.event); ctx.point('IT.HOT', s.hot, 'good', ctx.causeOf('room.SRV'));
}
