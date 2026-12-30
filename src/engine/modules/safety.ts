import { clamp, cos, DEG, hypot, sin } from '../core/math';
import { refuse, type Ctx, type Module } from '../core/module';
import type { SimTime } from '../core/types';
import type { CallsState } from '../marine/types';
import { waterWay } from '../terminal/sealane';
import { follow, streetWay } from '../terminal/streets';
import { SHIP_TYPES } from '@/seed/ships';
import { STS, TANKS, type P2 } from '@/seed/site';
import { ACTS, FIRE as F, INCIDENTS, UNITS, ZONES, type Act, type IncidentKind, type UnitKind, type ZoneId } from '@/seed/safety';
import { slotAt, type RoroState } from './roro';
import { flowAt } from './spill';

export interface Unit { id: string; kind: UnitKind; x: number; y: number; h: number; way: P2[]; k: number; state: 'home' | 'ready' | 'go' | 'work' | 'back' | 'hospital'; at: SimTime; inc: string | null; load: number }
export interface Incident {
  id: string; kind: IncidentKind; zone: ZoneId | null; target: string; x: number; y: number; at: SimTime; event: number; known: SimTime; first: SimTime; held: SimTime; end: SimTime;
  size: number; most: number; cool: number; near: number; spread: boolean; hurt: number; found: number; saved: number; lost: number; stage: P2; acts: Partial<Record<Act, { ask: SimTime; ok: SimTime }>>; fit: number; ring: boolean; aboard: boolean; done: number; water: number; got: number; call?: string;
}
type PumpId = 'FP-E' | 'FP-D';
/** Guards and the patrol boat belong to the security module, so each has one place only. */
export interface SafetyState { units: Unit[]; list: Incident[]; auto: boolean; seq: number; used: number[]; pumps: Record<PumpId, { mode: 'auto' | 'on' | 'off'; run: boolean; at: SimTime }>; bar: number; flow: number; foam: number; low: number; out: Partial<Record<Act, boolean>>; drawn: number; sea: boolean; log: { n: number; answer: number[]; saved: number; lost: number } }
const KIND_OF: [string, string, IncidentKind][] = [['tank.fire', 'TK-3', 'tankFire'], ['ship.fire', 'CT', 'shipFire'], ['shed.fire', 'WAREHOUSE', 'shedFire'], ['gas.leak', 'JETTY', 'gas'], ['dg.leak', 'BLK-H1', 'dg'], ['man.over', 'CT', 'mob'], ['crane.fail', 'STS-6', 'crane'], ['ship.collision', 'CHANNEL', 'collision']];
export const isFire = (k: IncidentKind) => k.endsWith('Fire');
const zoneOf = (id: ZoneId | null) => ZONES.find((z) => z.id === id);
export const active = (s: SafetyState) => s.list.filter((q) => !q.end);
export const HOSPITAL: P2 = [2600, 750];

export const safety: Module<SafetyState> = {
  id: 'safety', period: 1,
  create: () => ({ units: UNITS.filter((u) => u.kind !== 'guard' && u.kind !== 'patrol').map((u) => ({ id: u.id, kind: u.kind, x: u.home[0], y: u.home[1], h: 0, way: [], k: 0, state: 'home', at: 0, inc: null, load: 0 })), list: [], auto: true, seq: 0, used: [], pumps: { 'FP-E': { mode: 'auto', run: false, at: 0 }, 'FP-D': { mode: 'auto', run: false, at: 0 } }, bar: F.main.jockey, flow: 0, foam: F.foam.stock, low: 0, out: {}, drawn: 0, sea: false, log: { n: 0, answer: [], saved: 0, lost: 0 } }),
  step(ctx, s) {
    const now = ctx.time; if (now % 5 === 0) begin(ctx, s); const live = active(s);
    if (live.length || s.units.some((u) => u.state !== 'home')) { for (const q of live) { if (!q.known) notice(ctx, q); else { if (s.auto && now % 5 === 0) command(ctx, s, q); proofs(ctx, s, q); } develop(ctx, s, q); } for (const u of s.units) if (u.state !== 'home') run(ctx, s, u); }
    pumps(ctx, s, live); if (now % 5 === 0) publish(ctx, s, live);
  },
  commands: {
    auto(_c, s, cmd, event) { s.auto = cmd.value === true; event(); },
    send(ctx, s, cmd, event) { const u = s.units.find((q) => q.id === cmd.target); if (!u) return refuse('refuse.noAsset', { asset: cmd.target }); const q = active(s).find((i) => i.id === cmd.value) ?? active(s).find((i) => i.known); if (!q?.known) return refuse('refuse.noIncident'); if (u.inc === q.id) return refuse('refuse.doneAlready'); if (u.state === 'hospital' || u.load) return refuse('refuse.unitBusy'); send(ctx, u, q); event(); },
    recall(_c, s, cmd, event) { const u = s.units.find((q) => q.id === cmd.target); if (!u || u.state === 'home') return refuse('refuse.doneAlready'); home(u); event(); },
    act(ctx, s, cmd, event) { // one row of the cause and effect table by hand
      const [z, a] = [cmd.target as ZoneId, String(cmd.value) as Act], zone = zoneOf(z); if (!zone || !(zone.acts as readonly string[]).includes(a)) return refuse('refuse.unknown', { action: a }); const q = active(s).find((i) => i.zone === z); if (!q?.known) return refuse('refuse.noIncident'); if (q.acts[a]) return refuse('refuse.doneAlready'); ask(ctx, s, q, a); event();
    },
    pump(ctx, s, cmd, event) { const p = s.pumps[cmd.target as PumpId], v = String(cmd.value); if (!p) return refuse('refuse.noAsset', { asset: cmd.target }); if (v !== 'auto' && v !== 'on' && v !== 'off') return refuse('refuse.unknown', { action: v }); if (v === 'off' && active(s).some((q) => isFire(q.kind) && q.known)) return refuse('refuse.pumpFire'); p.mode = v; event(); void ctx; },
    ring(_c, s, cmd, event) { const q = active(s).find((i) => i.kind === 'mob'); if (!q) return refuse('refuse.noIncident'); if (q.ring) return refuse('refuse.doneAlready'); if (q.aboard) return refuse('refuse.doneAlready'); q.ring = true; event(); void cmd; },
    foam(_c, s, _cmd, event) { if (active(s).some((q) => q.kind === 'tankFire')) return refuse('refuse.pumpFire'); s.foam = F.foam.stock; event(); },
  },
  view: (ctx, s) => view(ctx, s),
};

/** A fault, or a battery that is too hot, becomes an incident once. */
function begin(ctx: Ctx, s: SafetyState) {
  const r = ctx.rng('safety'), calls = ctx.peek<CallsState>('calls')?.calls ?? [];
  const start = (kind: IncidentKind, target: string, x: number, y: number, cause: number, call?: string) => { const d = INCIDENTS[kind], hurt = kind === 'mob' ? 1 : r.int(d.hurt[0], d.hurt[1]); s.used.push(cause); if (s.used.length > 40) s.used.shift(); const q: Incident = { id: `INC-${++s.seq}`, kind, zone: kind === 'smokeFire' ? (target as ZoneId) : d.zone, target, x, y, at: ctx.time, event: 0, known: 0, first: 0, held: 0, end: 0, size: isFire(kind) ? 0.06 : 0, most: 0, cool: 0, near: 0, spread: false, hurt, found: 0, saved: 0, lost: 0, stage: [x, y], acts: {}, fit: 1, ring: false, aboard: false, done: 0, water: 0, got: 0, call }; q.event = ctx.emit('inc.start', target, { kind }, cause); s.list.push(q); if (s.list.length > 12) s.list.shift(); s.log.n++; };
  for (const [type, target, kind] of KIND_OF) {
    if (!ctx.fault(type, target)) continue; const e = ctx.faultEvent(type, target)!; if (s.used.includes(e)) continue;
    if (kind === 'tankFire') { const t = TANKS[2]!; start(kind, target, t.x, t.y, e); }
    else if (kind === 'shipFire') { const c = calls.find((q) => q.berth === 'CT' && q.moor); if (c) start(kind, c.ship, c.x + SHIP_TYPES[c.kind].L * 0.16, -SHIP_TYPES[c.kind].B / 2 - 3, e, c.id); }
    else if (kind === 'shedFire') start(kind, target, 1130, 105, e); else if (kind === 'gas') start(kind, target, -950, -232, e); else if (kind === 'dg') start(kind, target, 128, 357, e);
    else if (kind === 'mob') start(kind, 'CT', 850, -8, e); else if (kind === 'crane') start(kind, target, STS.x(5), 16, e); else start(kind, target, 640, -760, e);
  }
  for (const z of ZONES) { if (!ctx.fault('smoke.seen', z.id)) continue; const e = ctx.faultEvent('smoke.seen', z.id)!; if (!s.used.includes(e)) start('smokeFire', z.id, z.at[0], z.at[1], e); }
  const hot = ctx.peek<RoroState>('roro')?.hot, e = ctx.faultEvent('ev.hot', 'CARYARD'); if (hot && hot.temp > 130 && e !== undefined && !s.used.includes(e)) { const p = slotAt(hot.slot); start('carFire', 'CARYARD', p[0], p[1], e); }
}
function notice(ctx: Ctx, q: Incident) {
  const z = q.zone, blind = z !== null && ctx.fault('detector.out', z) > 0, after = q.kind === 'mob' ? 25 : q.kind === 'crane' ? 5 : q.kind === 'collision' ? 30 : blind ? 540 : 45; if (ctx.time - q.at < after) return;
  q.known = ctx.time; ctx.emit('inc.known', q.target, { kind: q.kind, by: blind || !z ? 'people' : 'detector' }, q.event); q.stage = stage(ctx, q);
}
/** The teams stand on the side where the wind comes from, so that smoke and gas move away from them. */
function stage(ctx: Ctx, q: Incident): P2 { const a = ctx.num('env.wdir') * DEG, d = q.kind === 'dg' || q.kind === 'gas' ? 75 : q.kind === 'tankFire' ? 60 : q.kind === 'crane' ? 30 : 42, x = q.x + sin(a) * d, y = q.y + cos(a) * d; if (q.kind === 'gas') return [-950, 12]; if (q.kind === 'shipFire' || q.kind === 'mob' || q.kind === 'crane') return [q.x + sin(a) * 25, 42]; if (q.kind === 'shedFire' || q.zone === 'Z-WARE') return [clamp(x, 975, 1225), y < q.y ? 62 : 148]; return [x, Math.max(14, y)]; }
function send(ctx: Ctx, u: Unit, q: Incident) {
  const idle = u.state === 'home'; u.inc = q.id; u.at = ctx.time; u.state = idle ? 'ready' : 'go'; const d = INCIDENTS[q.kind], i = UNITS.findIndex((x) => x.id === u.id);
  if (u.kind === 'boat') u.way = waterWay([u.x, u.y], q.kind === 'gas' || q.kind === 'tankFire' ? [q.x + 60, -300] : q.kind === 'shipFire' ? [q.x, q.y - 60] : [q.x, q.y - 6]);
  else { const side = ((i % 5) - 2) * 9, a = ctx.num('env.wdir') * DEG, to: P2 = [q.stage[0] + cos(a) * side, q.kind === 'shipFire' || q.kind === 'crane' || q.kind === 'mob' ? q.stage[1] : q.stage[1] - sin(a) * side]; if (q.kind === 'shipFire' || q.kind === 'crane' || q.kind === 'mob') to[0] = q.stage[0] + side; if (q.kind === 'collision') { to[0] = 2010 + side; to[1] = 30; } u.way = streetWay([u.x, u.y], to, d.r ? { x: q.x, y: q.y, r: Math.min(d.r, 90) } : undefined); }
  u.k = 1;
}
function home(u: Unit) { const d = UNITS.find((x) => x.id === u.id)!; u.inc = null; u.way = u.kind === 'boat' ? waterWay([u.x, u.y], d.home) : streetWay([u.x, u.y], d.home); u.k = 1; u.state = 'back'; }
/** What the officer on duty orders: teams first, then every row of the table. */
function command(ctx: Ctx, s: SafetyState, q: Incident) {
  const d = INCIDENTS[q.kind], age = ctx.time - q.known, z = zoneOf(q.zone); if (age > 10) for (const [k, n] of Object.entries(d.need) as [UnitKind, number][]) { if (k === 'city' && age < 60) continue; const have = s.units.filter((u) => u.kind === k && u.inc === q.id).length, free = s.units.filter((u) => u.kind === k && (u.state === 'home' || (u.state === 'back' && !u.load))); for (let i = have; i < n && free[i - have]; i++) if (k !== 'med' || q.hurt - q.saved - q.lost - s.units.filter((u) => u.kind === 'med' && u.inc === q.id && u.load).length > 0 || q.kind === 'mob' || isFire(q.kind) || q.kind === 'dg') send(ctx, free[i - have]!, q); }
  if (z) z.acts.forEach((a, i) => { if (!q.acts[a] && age > 8 + i * 6) ask(ctx, s, q, a); }); if (q.kind === 'mob' && age > 40) q.ring = true;
}
function ask(ctx: Ctx, _s: SafetyState, q: Incident, a: Act) { q.acts[a] = { ask: ctx.time, ok: 0 }; ctx.emit('inc.act', q.zone ?? q.target, { act: a }, q.event); }
/** An order counts only when the plant answers. */
function proofs(ctx: Ctx, s: SafetyState, q: Incident) {
  for (const a of ACTS) { const o = q.acts[a]; if (!o || o.ok) continue; const age = ctx.time - o.ask; let ok = false;
    if (a === 'siren') ok = age > 3; else if (a === 'stopLiquid') ok = Number(ctx.reading('LIQ.RATE') ?? 0) < 1; else if (a === 'stopBelts') ok = age > 5 && ctx.reading('BLK.STATE') !== 'line.run'; else if (a === 'stopWork') ok = age > 60 && !ctx.flag('safe.moving.' + q.zone); else if (a === 'evacuate') ok = age > 240; else if (a === 'cordon') ok = age > 90;
    else if (a === 'pumps') ok = (s.pumps['FP-E'].run || s.pumps['FP-D'].run) && s.bar > F.main.low; else if (a === 'sprinkler') ok = age > 10 && !ctx.fault('sprinkler.shut', 'WAREHOUSE') && s.bar > 4; else if (a === 'cooling') ok = age > 15 && s.bar > 5; else if (a === 'foam') ok = age > 40 && s.foam > 0.2 && s.bar > 5; else if (a === 'gas') ok = age > 30; else if (a === 'vent') ok = age > 6; else if (a === 'boat') ok = s.units.some((u) => u.kind === 'boat' && u.inc === q.id && u.state !== 'ready'); else ok = s.units.some((u) => u.kind === 'city' && u.inc === q.id) || age > 30;
    if (ok) { o.ok = ctx.time; ctx.emit('inc.proof', q.zone ?? q.target, { act: a }, q.event); }
  }
}
const proved = (q: Incident, a: Act) => (q.acts[a]?.ok ?? 0) > 0;
const here = (s: SafetyState, q: Incident, k?: UnitKind) => s.units.filter((u) => u.inc === q.id && u.state === 'work' && (!k || u.kind === k));
function develop(ctx: Ctx, s: SafetyState, q: Incident) {
  const d = INCIDENTS[q.kind], now = ctx.time, push = clamp(s.bar / F.main.low, 0, 1), men = here(s, q);
  if (men.length && !q.first) { q.first = now; s.log.answer.push(now - q.known); if (s.log.answer.length > 20) s.log.answer.shift(); }
  if (isFire(q.kind)) {
    if (q.kind === 'tankFire') { // only foam covers a burning liquid. Water keeps the next tanks cool.
      const fixed = proved(q, 'foam') && s.foam > 0 && !ctx.fault('foam.out', 'TK-3') ? push : 0, truck = s.foam > 0 && here(s, q, 'fire').length ? here(s, q, 'foam').length * push : 0, area = F.tank.area * Math.max(0.1, q.size), cover = (fixed * F.foam.fixed * F.tank.area) / (F.foam.fixed * area) + (truck * 5000) / (F.foam.mobile * area);
      q.water = fixed * F.foam.fixed * F.tank.area + truck * 5000 + (proved(q, 'cooling') ? 3200 * push : 0); s.foam = Math.max(0, s.foam - ((fixed * F.foam.fixed * F.tank.area + truck * 5000) * F.foam.mix) / 60000); q.got = clamp(cover, 0, 9.9);
      if (cover >= 1) { q.cool++; if (!q.held && q.cool > 300) hold(ctx, q); if (q.cool > F.foam.hold * 0.35) q.size = Math.max(0, q.size - 1 / (F.foam.hold * 0.65)); } else { q.cool = Math.max(0, q.cool - 2); q.size = Math.min(1, q.size + 1 / d.grow); q.held = 0; }
      const wet = proved(q, 'cooling') ? push : 0; q.near = clamp(q.near + q.size * (1 / F.tank.neighbour) - wet / 1800, 0, 1); if (q.near >= 1 && !q.spread) { q.spread = true; ctx.emit('inc.spread', 'TK-2', {}, q.event); }
    } else {
      const sp = proved(q, 'sprinkler') ? F.sprinkler.rate * F.sprinkler.area : 0; let w = sp * push; for (const u of men) w += (UNITS.find((x) => x.id === u.id)!.water ?? (u.kind === 'boat' ? 1200 : 0)) * (u.kind === 'boat' ? 1 : push); if ((q.zone === 'Z-SHIP' || q.zone === 'Z-JETTY') && ctx.flag('mar.fireTug')) w += F.tug; q.water = w; const need = d.water * Math.max(0.12, q.size); q.got = clamp(w / need, 0, 9.9);
      if (w >= need) { q.cool++; q.size = Math.max(0, q.size - 1 / d.work); if (!q.held && q.cool > 180) hold(ctx, q); } else { q.size = Math.min(1, q.size + (1 / d.grow) * (1 - w / need)); if (w < need * 0.8) q.held = 0; }
    }
    q.most = Math.max(q.most, q.size); if (q.size <= 0) q.done += 1 / 600; // people stay and watch for new flames
  } else if (q.kind === 'mob') {
    if (!q.aboard) { const [cx, cy] = flowAt(q.x, q.y, 0, ctx.num('env.current') / 2600), a = (ctx.num('env.wdir') + 180) * DEG, w = ctx.num('env.wind') * 0.012; q.x += cx + sin(a) * w; q.y = Math.min(-2, q.y + cy + cos(a) * w); q.fit = Math.max(0, q.fit - 1 / (q.ring ? 9000 : 2100) / Math.max(0.4, 1 - ctx.num('env.hsin') * 0.3)); const b = s.units.find((u) => u.inc === q.id && u.kind === 'boat' && u.state !== 'ready'); if (b && hypot(b.x - q.x, b.y - q.y) < 14) { q.done += 1 / d.work; if (q.done >= 1) { q.aboard = true; ctx.emit('mob.up', q.target, { min: Math.round((now - q.at) / 60) }, q.event); b.load = 1; b.way = waterWay([b.x, b.y], [2060, -20]); b.k = 1; b.state = 'go'; if (!q.held) q.held = now; } } }
  } else { const team = q.kind === 'dg' || q.kind === 'gas' ? here(s, q, 'haz').length > 0 : q.kind === 'crane' ? here(s, q, 'fire').length > 0 : men.length > 0; if (team) { q.done = Math.min(1, q.done + 1 / d.work); if (!q.held && q.done > 0.4) hold(ctx, q); } q.size = clamp(q.size + (q.held ? -1 / 600 : 1 / Math.max(300, d.grow)), 0, 1); }
  // Injured people: first aid at the place, then to hospital.
  const out = q.saved + q.lost + s.units.filter((u) => u.inc === q.id && u.kind === 'med' && u.load).length + (q.kind === 'mob' && q.fit <= 0 && !q.aboard ? 1 : 0); q.found = q.kind === 'mob' ? (q.aboard ? 1 : 0) : q.hurt; if (q.kind === 'mob' && q.fit <= 0 && !q.aboard && !q.lost) { q.lost = 1; s.log.lost++; ctx.emit('mob.late', q.target, {}, q.event); q.held ||= now; }
  void out; const calm = isFire(q.kind) ? q.done >= 1 : q.kind === 'mob' ? q.lost > 0 : q.done >= 1; if (calm && q.saved + q.lost >= q.hurt) close(ctx, s, q); else if (q.kind === 'mob' && q.saved) close(ctx, s, q);
}
function hold(ctx: Ctx, q: Incident) { q.held = ctx.time; ctx.emit('inc.held', q.target, { min: Math.round((ctx.time - q.known) / 60) }, q.event); }
function close(ctx: Ctx, s: SafetyState, q: Incident) { q.end = ctx.time; ctx.emit('inc.end', q.target, { min: Math.round((ctx.time - q.at) / 60), saved: q.saved }, q.event); for (const u of s.units) if (u.inc === q.id && u.state !== 'hospital') home(u); }

function run(ctx: Ctx, s: SafetyState, u: Unit) {
  const d = UNITS.find((x) => x.id === u.id)!, now = ctx.time, q = s.list.find((i) => i.id === u.inc), sea = u.kind === 'boat';
  if (u.state === 'ready') { if (now - u.at >= d.out) { u.state = 'go'; ctx.emit('unit.go', u.id, {}, q?.event); } return; }
  if (u.state === 'go' || u.state === 'back' || u.state === 'hospital') {
    if (u.kind === 'boat' && q?.kind === 'mob' && !q.aboard && u.state === 'go') { u.way[u.way.length - 1] = [q.x, q.y - 4]; }
    const left = u.way.length - u.k, corner = left > 0 && hypot(u.way[u.k]![0] - u.x, u.way[u.k]![1] - u.y) < 25 ? 0.55 : 1, v = d.v * corner * (sea && ctx.num('env.hsin') > 0.5 ? 0.7 : 1) * (u.state === 'back' ? 0.6 : 1); if (!follow(u, v)) return;
    if (u.state === 'back') { u.state = 'home'; u.x = d.home[0]; u.y = d.home[1]; u.h = 0; return; }
    if (u.state === 'hospital') { if (q) { q.saved++; s.log.saved++; } u.load = 0; if (q && !q.end && q.hurt > q.saved + q.lost + s.units.filter((x) => x !== u && x.kind === 'med' && x.inc === q.id && x.state !== 'home').length) send(ctx, u, q); else home(u); return; }
    u.state = 'work'; u.at = now; ctx.emit('unit.there', u.id, {}, q?.event); return;
  }
  if (!q) { home(u); return; }
  if (u.kind === 'med') { const wait = q.kind === 'mob' ? s.units.some((x) => x.kind === 'boat' && x.inc === q.id && x.load && x.state === 'work') : isFire(q.kind) ? q.size < 0.9 || now - u.at > 900 : true, taken = q.saved + q.lost + s.units.filter((x) => x.inc === q.id && x.kind === 'med' && x.load).length; if (q.hurt > taken && wait && now - u.at > 420) { u.load = 1; u.way = streetWay([u.x, u.y], HOSPITAL); u.k = 1; u.state = 'hospital'; if (q.kind === 'mob') for (const x of s.units) if (x.kind === 'boat' && x.inc === q.id) { x.load = 0; } } else if (q.hurt <= taken && !isFire(q.kind) && q.kind !== 'dg') home(u); }
  if (q.kind === 'mob' && u.kind === 'boat' && !u.load && q.aboard && now - u.at > 60) { if (s.units.some((x) => x.kind === 'med' && x.state === 'hospital' && x.inc === q.id)) home(u); }
}
/** Two fire pumps feed one ring. The electric pump starts first, the diesel pump takes over when the pressure stays low. */
function pumps(ctx: Ctx, s: SafetyState, live: Incident[]) {
  const now = ctx.time, e = s.pumps['FP-E'], x = s.pumps['FP-D'], power = ctx.flag('pwr.SS-6.essential', true); let want = 0; for (const q of live) want += q.water; const call = live.some((q) => q.acts.pumps); s.flow = 0;
  s.low = s.bar < 7.5 || call ? s.low + 1 : 0; const okE = power && !ctx.fault('firepump.out', 'FP-E'), okD = !ctx.fault('firepump.out', 'FP-D');
  const set = (p: typeof e, ok: boolean, on: boolean) => { const r = ok && (p.mode === 'on' || (p.mode === 'auto' && on)); if (r !== p.run) { p.run = r; p.at = now; if (r) ctx.emit('firepump.on', p === e ? 'FP-E' : 'FP-D', {}, live[0]?.event); } };
  set(e, okE, e.run ? call || want > 0 : s.low > F.start.electric); const wet = ctx.num('water.volume', 4000); set(x, okD, x.run ? call || want > 0 : s.low > F.start.electric + F.start.diesel && (s.bar < 7.5 || want > F.pump * 0.9));
  const n = +e.run + +x.run, cap = n * F.pump, goal = n ? (want <= cap ? F.main.set : F.main.set * (cap / want)) : want > 0 ? 1 : power ? F.main.jockey : 5.5; s.bar += (goal - s.bar) * 0.12; s.flow = n ? Math.min(want, cap) : 0; s.sea = wet < 120; ctx.set('fire.draw', s.sea ? 0 : s.flow); s.drawn += s.flow / 60000; ctx.set('load.FIRE', e.run ? F.main.kw : 4);
}
function publish(ctx: Ctx, s: SafetyState, live: Incident[]) {
  const top = live.find((q) => q.known), e = top?.event, pt = (id: string, v: number | boolean | string, c = e) => ctx.point(id, v, 'good', c), fire = live.filter((q) => isFire(q.kind) && q.known);
  pt('FIR.BAR', s.bar); pt('FIR.FLOW', s.flow); pt('FIR.FOAM', s.foam); pt('FIR.E', s.pumps['FP-E'].run); pt('FIR.D', s.pumps['FP-D'].run); pt('FIR.READY', s.units.filter((u) => u.state === 'home').length); pt('FIR.INC', live.filter((q) => q.known).length); pt('FIR.FIRE', fire.length > 0); pt('FIR.SIZE', fire.length ? Math.max(...fire.map((q) => q.size)) * 100 : 0); pt('FIR.HEAT', live.length ? Math.max(...live.map((q) => q.near)) * 100 : 0); pt('FIR.HURT', live.some((q) => (q.kind === 'mob' || q.kind === 'crane' || q.kind === 'collision') && q.known));
  for (const z of ZONES) { const q = live.find((i) => i.zone === z.id && i.known); pt(`${z.id}.STATE`, q ? 'zone.alarm' : ctx.fault('detector.out', z.id) ? 'zone.fault' : 'zone.normal', q?.event ?? ctx.faultEvent('detector.out', z.id)); }
  // What the other systems must know.
  const on = (a: Act, z: ZoneId) => live.some((q) => q.acts[a] && q.zone === z), set = (k: string, v: boolean) => { if (ctx.flag(k) !== v || ctx.get(k) === undefined) ctx.set(k, v, v ? e : undefined); };
  set('safe.liquid', on('stopLiquid', 'Z-TANK') || on('stopLiquid', 'Z-JETTY')); set('safe.belts', on('stopBelts', 'Z-STORE')); set('safe.cruise', on('evacuate', 'Z-CRUISE')); set('safe.cars', on('stopWork', 'Z-CARS')); set('safe.ware', on('stopWork', 'Z-WARE')); set('safe.dg', live.some((q) => q.kind === 'dg' && !!q.known)); set('safe.dgTeam', live.some((q) => q.kind === 'dg' && here(s, q, 'haz').length > 0));
  const wet = live.find((q) => q.known && (q.kind === 'shipFire' || (q.kind === 'gas' && q.acts.boat))); if (ctx.num('safe.fireX') !== (wet ? Math.round(wet.x + 40) : 0)) { ctx.set('safe.fireY', wet ? Math.round(wet.y - 75) : 0); ctx.set('safe.fireX', wet ? Math.round(wet.x + 40) : 0, wet?.event); }
  const ship = live.find((q) => q.kind === 'shipFire' && q.acts.stopWork)?.call ?? ''; ctx.set('safe.ship', ship); set('safe.basin', live.some((q) => (q.kind === 'mob' && !q.aboard) || (q.kind === 'collision' && !q.held))); set('safe.gasShut', s.list.some((q) => q.kind === 'gas' && q.done > 0.4)); set('safe.carCool', s.list.some((q) => q.kind === 'carFire' && q.held > 0)); set('safe.gate', live.some((q) => q.kind === 'tankFire' && q.size > 0.5));
}
const r1 = (n: number) => Math.round(n * 10) / 10, r2 = (n: number) => Math.round(n * 100) / 100;
function view(ctx: Ctx, s: SafetyState) {
  const left = (u: Unit) => { let d = 0, x = u.x, y = u.y; for (let i = u.k; i < u.way.length; i++) { d += hypot(u.way[i]![0] - x, u.way[i]![1] - y); [x, y] = u.way[i]!; } return d; };
  return { auto: s.auto, units: s.units.map((u) => { const d = UNITS.find((x) => x.id === u.id)!; return { id: u.id, kind: u.kind, x: r1(u.x), y: r1(u.y), h: r2(u.h), state: u.state, inc: u.inc, load: u.load, crew: d.crew, eta: u.state === 'ready' ? Math.round(d.out - (ctx.time - u.at) + left(u) / d.v) : u.state === 'go' || u.state === 'hospital' ? Math.round(left(u) / d.v) : 0, way: u.state === 'go' || u.state === 'ready' || u.state === 'hospital' ? u.way.slice(Math.max(0, u.k - 1)).map((p) => [Math.round(p[0]), Math.round(p[1])] as [number, number]) : [] }; }),
    list: s.list.map((q) => ({ ...q, x: r1(q.x), y: r1(q.y), size: r2(q.size), most: r2(q.most), near: r2(q.near), cool: q.cool, done: r2(q.done), fit: r2(q.fit), water: Math.round(q.water), got: r2(q.got), acts: { ...q.acts }, r: INCIDENTS[q.kind].r })), pumps: { 'FP-E': { ...s.pumps['FP-E'] }, 'FP-D': { ...s.pumps['FP-D'] } }, bar: r1(s.bar), flow: Math.round(s.flow), foam: r2(s.foam), sea: s.sea, drawn: Math.round(s.drawn), wdir: ctx.num('env.wdir'), log: { ...s.log, answer: [...s.log.answer] } };
}
export type SafetyView = ReturnType<typeof view>;
export type IncidentRow = SafetyView['list'][number];
export type UnitRow = SafetyView['units'][number];
