import { hypot } from '../core/math';
import { refuse, type Ctx, type Module } from '../core/module';
import type { SimTime } from '../core/types';
import { waterWay } from '../terminal/sealane';
import { follow, streetWay } from '../terminal/streets';
import { CAMS, DOORS, FENCE, LEVELS, RESPONSE, UNITS, type SecKind } from '@/seed/safety';
import type { P2 } from '@/seed/site';

/** Security at flow level: who watches, who goes, who is told. The app teaches the answer to an event, never a way around a control. */
export interface SecEvent { id: string; kind: SecKind; target: string; at: SimTime; event: number; steps: { id: string; at: SimTime }[]; end: SimTime; x: number; y: number }
export interface Craft { id: string; x: number; y: number; h: number; way: P2[]; k: number; known: boolean; v: number }
export interface Walker { id: string; x: number; y: number; h: number; way: P2[]; k: number; state: 'home' | 'go' | 'work' | 'back' | 'round'; at: SimTime; ev: string | null }
export interface SecurityState { level: 1 | 2 | 3; since: SimTime; auto: boolean; list: SecEvent[]; used: number[]; seq: number; craft: Craft[]; teams: Walker[]; next: SimTime; round: SimTime; staff: number; doors: number[]; held: number; checks: number }
const FAULTS: [string, string, SecKind][] = [['door.forced', 'DOOR-3', 'door'], ['fence.alarm', 'FENCE-2', 'fence'], ['craft.unknown', 'BASIN', 'craft'], ['seal.missing', 'GATEHOUSE', 'seal'], ['item.left', 'CRUISET', 'item'], ['camera.out', 'CAM-4', 'camera']];
const TIME: Record<string, number> = { look: 40, send: 0, check: 420, close: 240, record: 90, call: 60, hold: 20, tell: 60, clear: 300, repair: 1500 };

export const security: Module<SecurityState> = {
  id: 'security', period: 1,
  create: (ctx) => ({ level: 1, since: ctx.time, auto: true, list: [], used: [], seq: 0, craft: [], teams: UNITS.filter((u) => u.kind === 'guard' || u.kind === 'patrol').map((u) => ({ id: u.id, x: u.home[0], y: u.home[1], h: 0, way: [], k: 0, state: 'home', at: 0, ev: null })), next: ctx.time + 1800, round: ctx.time + 2400, staff: LEVELS[0].guards, doors: DOORS.map(() => 0), held: 0, checks: 0 }),
  step(ctx, s) {
    const now = ctx.time; if (now % 5 === 0) { begin(ctx, s); for (const e of s.list) if (!e.end) answer(ctx, s, e); traffic(ctx, s); publish(ctx, s); } for (const c of s.craft) follow(c, c.v); if (s.craft.some((c) => c.k >= c.way.length)) s.craft = s.craft.filter((c) => c.k < c.way.length || c.id === 'CRAFT-X'); for (const t of s.teams) if (t.state !== 'home') move(ctx, s, t);
  },
  commands: {
    auto(_c, s, cmd, event) { s.auto = cmd.value === true; event(); },
    level(ctx, s, cmd, event) { const v = Number(cmd.value); if (v !== 1 && v !== 2 && v !== 3) return refuse('refuse.range', { min: 1, max: 3 }); if (v === s.level) return refuse('refuse.doneAlready'); s.level = v; s.since = ctx.time; const e = ctx.emit('sec.level', 'PORT', { level: v }, event()); ctx.set('sec.level', v, e); },
    step(ctx, s, cmd, event) { // the next step of the answer to an event
      const e = s.list.find((q) => q.id === cmd.target && !q.end); if (!e) return refuse('refuse.noIncident'); const want = RESPONSE[e.kind][e.steps.length], v = String(cmd.value); if (v !== want) return refuse('refuse.secOrder', {}, [`sec.step.${want}`]); const last = e.steps.at(-1); if (last && !ready(ctx, s, e)) return refuse('refuse.secWait'); if (v === 'send' && !s.teams.some((t) => !t.ev && t.id.startsWith(e.kind === 'craft' ? 'PATROL' : 'GUARD'))) return refuse('refuse.unitBusy'); go(ctx, s, e, v, event());
    },
  },
  view: (ctx, s) => ({ level: s.level, since: s.since, auto: s.auto, list: s.list.map((e) => ({ ...e, steps: [...e.steps], next: e.end ? null : RESPONSE[e.kind][e.steps.length] ?? null, wait: !e.end && e.steps.length > 0 && !ready(ctx, s, e) })), craft: s.craft.map((c) => ({ id: c.id, x: Math.round(c.x * 10) / 10, y: Math.round(c.y * 10) / 10, h: Math.round(c.h * 100) / 100, known: c.known })), teams: s.teams.map((t) => ({ id: t.id, x: Math.round(t.x * 10) / 10, y: Math.round(t.y * 10) / 10, h: Math.round(t.h * 100) / 100, state: t.state, ev: t.ev })), staff: s.staff, held: s.held, checks: s.checks, cams: CAMS.map((c) => !ctx.fault('camera.out', c.id)), doors: DOORS.map((d) => (ctx.fault('door.forced', d.id) && !fixed(s, d.id) ? 'forced' : 'shut')), fence: FENCE.map((f) => ctx.fault('fence.alarm', f.id) > 0 && !fixed(s, f.id)) }),
};
const fixed = (s: SecurityState, id: string) => { const e = [...s.list].reverse().find((q) => q.target === id); return !!e && (e.end > 0 || e.steps.some((q) => q.id === 'close' || q.id === 'record')); };
function begin(ctx: Ctx, s: SecurityState) {
  for (const [type, target, kind] of FAULTS) { if (!ctx.fault(type, target)) continue; const c = ctx.faultEvent(type, target)!; if (s.used.includes(c)) continue; s.used.push(c); if (s.used.length > 30) s.used.shift(); let x = 0, y = 0;
    if (kind === 'door') [x, y] = DOORS.find((d) => d.id === target)!.at; else if (kind === 'fence') { const l = FENCE.find((f) => f.id === target)!.line; x = (l[0]![0] + l[1]![0]) / 2; y = l[0]![1]; } else if (kind === 'camera') [x, y] = CAMS.find((q) => q.id === target)!.at; else if (kind === 'seal') { x = 584; y = 625; s.held++; } else if (kind === 'item') { x = 1560; y = 84; } else { x = 900; y = -560; s.craft.push({ id: 'CRAFT-X', x: 420, y: -2300, h: 0, way: [[410, -1500], [900, -560]], k: 0, known: false, v: 3.2 }); }
    const e: SecEvent = { id: `SEC-${++s.seq}`, kind, target, at: ctx.time, event: 0, steps: [], end: 0, x, y }; e.event = ctx.emit('sec.start', target, { kind }, c); s.list.push(e); if (s.list.length > 12) s.list.shift(); }
}
/** The step before must be finished: somebody arrived, or enough time has passed. */
function ready(ctx: Ctx, s: SecurityState, e: SecEvent) { const l = e.steps.at(-1); if (!l) return true; if (l.id === 'send') return s.teams.some((t) => t.ev === e.id && t.state === 'work'); return ctx.time - l.at >= (TIME[l.id] ?? 60); }
function go(ctx: Ctx, s: SecurityState, e: SecEvent, id: string, cause?: number) {
  if (id === 'send') { // all teams may be busy, then the event waits for the next free one
    const sea = e.kind === 'craft', t = s.teams.filter((q) => q.id.startsWith(sea ? 'PATROL' : 'GUARD') && !q.ev).sort((a, b) => hypot(a.x - e.x, a.y - e.y) - hypot(b.x - e.x, b.y - e.y))[0]; if (!t) return;
    t.ev = e.id; t.way = sea ? waterWay([t.x, t.y], [e.x + 14, e.y]) : streetWay([t.x, t.y], [e.x + 4, e.y + (e.kind === 'item' ? 30 : 4)]); t.k = 1; t.state = 'go'; t.at = ctx.time;
  }
  e.steps.push({ id, at: ctx.time }); ctx.emit('sec.step', e.target, { step: id }, cause ?? e.event);
}
function answer(ctx: Ctx, s: SecurityState, e: SecEvent) {
  const all = RESPONSE[e.kind]; if (e.steps.length === all.length) { if (ready(ctx, s, e)) { e.end = ctx.time; ctx.emit('sec.end', e.target, { min: Math.round((ctx.time - e.at) / 60) }, e.event); for (const t of s.teams) if (t.ev === e.id) back(t); if (e.kind === 'craft') for (const c of s.craft) if (c.id === 'CRAFT-X') { c.id = 'CRAFT-Y'; c.known = true; c.way = [[420, -1450], [400, -1900], [-1500, -3500]]; c.k = 0; c.v = 4; } } return; }
  if (s.auto && ctx.time - e.at > 20 && ready(ctx, s, e)) go(ctx, s, e, all[e.steps.length]!);
}
function back(t: Walker) { const h = UNITS.find((u) => u.id === t.id)!.home; t.ev = null; t.way = t.id.startsWith('PATROL') ? waterWay([t.x, t.y], h) : streetWay([t.x, t.y], h); t.k = 1; t.state = 'back'; }
function move(ctx: Ctx, s: SecurityState, t: Walker) { if (t.state === 'work') { if (!t.ev || s.list.find((e) => e.id === t.ev)?.end) back(t); return; } const v = UNITS.find((u) => u.id === t.id)!.v * (t.state === 'go' ? 1 : 0.5); if (!follow(t, v)) return; if (t.state === 'go') { t.state = 'work'; t.at = ctx.time; } else if (t.state === 'round') back(t); else { t.state = 'home'; const h = UNITS.find((u) => u.id === t.id)!.home; t.x = h[0]; t.y = h[1]; } }
/** Fishing boats pass outside the port, and guards and the patrol boat make their rounds. */
function traffic(ctx: Ctx, s: SecurityState) {
  const now = ctx.time, r = ctx.rng('security'), rough = ctx.num('env.hs') > 1.8 || ctx.num('env.vis') < 1500; if (now >= s.next) { s.next = now + r.int(2400, 7200); const h = (((now + 10800) % 86400) + 86400) % 86400 / 3600; if (!rough && h > 5 && h < 20 && s.craft.length < 4) { const e = r.chance(0.5), y = r.range(-5200, -2300); s.craft.push({ id: `CRAFT-${s.seq + 100 + Math.floor(now / 60) % 900}`, x: e ? 4200 : -4200, y, h: 0, way: [[e ? 1500 : -1500, y - r.range(-300, 600)], [e ? -4300 : 4300, y - r.range(-800, 800)]], k: 0, known: true, v: r.range(2.5, 5) }); } }
  if (now >= s.round) { s.round = now + LEVELS[s.level - 1]!.patrol; const g = s.teams.find((t) => t.state === 'home' && t.id === (r.chance(0.5) ? 'PATROL-1' : 'GUARD-1')); if (g && !rough) { g.way = g.id === 'PATROL-1' ? [[g.x, g.y], [2110, -300], [1500, -360], [-600, -360], [-1300, -600], [100, -1300], [1700, -700], [2100, -300]] : streetWay([g.x, g.y], [-1100, 520]); g.k = 1; g.state = 'round'; } }
  const want = LEVELS[s.level - 1]!.guards; if (now % 300 === 0 && s.staff !== want) s.staff += s.staff < want ? 1 : -1; // more people come over some time, not at once
}
function publish(ctx: Ctx, s: SecurityState) {
  const open = s.list.filter((e) => !e.end), L = LEVELS[s.level - 1]!, e = ctx.causeOf('sec.level'), pt = (id: string, v: number | boolean | string, c?: number) => ctx.point(id, v, 'good', c ?? open[0]?.event); pt('SEC.LEVEL', s.level, e); pt('SEC.OPEN', open.length); pt('SEC.STAFF', s.staff, e); pt('SEC.CRAFT', s.craft.filter((c) => !c.known).length); pt('SEC.CAMS', CAMS.filter((c) => !ctx.fault('camera.out', c.id)).length);
  const has = (k: SecKind) => open.some((q) => q.kind === k); pt('SEC.DOOR', has('door')); pt('SEC.FENCE', has('fence')); pt('SEC.ITEM', has('item')); pt('SEC.SEAL', has('seal'));
  const short = L.guards > s.staff ? 1 + (L.guards - s.staff) * 0.03 : 1; ctx.set('sec.lane', L.lane * short, e); ctx.set('sec.ship', L.ship, e); ctx.set('sec.visitors', L.visitors); ctx.set('sec.hall', open.some((q) => q.kind === 'item' && q.steps.some((x) => x.id === 'clear') && !q.steps.some((x) => x.id === 'record')), open.find((q) => q.kind === 'item')?.event); ctx.set('sec.craft', s.craft.some((c) => c.id === 'CRAFT-X' && c.y > -1700), open.find((q) => q.kind === 'craft')?.event); if (ctx.time % 60 === 0) s.checks += L.check * 1.2;
}
