import { atan2, clamp, hypot } from '../core/math';
import { refuse, type Ctx, type Module } from '../core/module';
import type { SimTime } from '../core/types';
import type { Call, CallsState } from '../marine/types';
import { BUNKER_CHECKS, SERVE as V, SERVICES, type Service } from '@/seed/terminals';
import { SHIP_TYPES, type ShipKind } from '@/seed/ships';

export interface Order { id: string; call: string; ship: string; kind: ShipKind; what: Service; need: number; done: number; state: 'wait' | 'checks' | 'run' | 'stopped' | 'done' | 'missed'; at: SimTime; why: string }
export interface Barge { x: number; y: number; h: number; v: number; state: 'home' | 'go' | 'side' | 'back'; order: string | null; load: number; hose: number; path: [number, number][]; k: number }
export interface ServicesState { orders: Order[]; seen: string[]; seq: number; barge: Barge; auto: boolean; checks: Partial<Record<(typeof BUNKER_CHECKS)[number], boolean>>; spill: number; esd: boolean; sum: Record<Service, number>; ships: number; tank: number; cause?: number }
type Need = Partial<Record<Service, [number, number, number]>>; // chance, least, most
const big: Need = { bunker: [0.35, 500, 1200], water: [0.5, 80, 200], stores: [0.6, 6, 18], waste: [0.8, 4, 14], oily: [0.35, 10, 35], crew: [0.35, 4, 9] };
const NEEDS: Record<ShipKind, Need> = {
  large: { ...big, bunker: [0.5, 900, 1900] }, medium: big, feeder: { water: [0.4, 30, 80], stores: [0.3, 2, 6], waste: [0.5, 1, 4], bunker: [0.2, 120, 300], crew: [0.2, 2, 6] }, bulk: big, tanker: { water: [0.7, 60, 150], stores: [0.7, 4, 12], waste: [0.8, 3, 8], crew: [0.5, 4, 9] },
  car: { water: [0.5, 60, 150], stores: [0.5, 4, 10], waste: [0.7, 4, 10], bunker: [0.3, 400, 900], crew: [0.3, 3, 8] }, general: { water: [0.5, 20, 60], stores: [0.4, 2, 5], waste: [0.6, 1, 4], oily: [0.25, 4, 12] }, cruise: { water: [1, 420, 560], stores: [1, 120, 190], waste: [1, 35, 65], sewage: [1, 180, 330], crew: [1, 40, 90] },
};
const lying = (c: Call | undefined) => !!c?.moor && ['alongside', 'working', 'complete', 'waitSail'].includes(c.status) && c.moor.lines >= 4 && !c.granted;
const LANE = -215;

export const services: Module<ServicesState> = {
  id: 'services', period: 1,
  create: () => ({ orders: [], seen: [], seq: 0, barge: { x: V.barge.home[0], y: V.barge.home[1], h: -Math.PI / 2, v: 0, state: 'home', order: null, load: 2200, hose: 0, path: [], k: 0 }, auto: true, checks: {}, spill: 0, esd: false, sum: { bunker: 0, water: 0, stores: 0, waste: 0, sewage: 0, oily: 0, crew: 0 }, ships: 0, tank: 0 }),
  step(ctx, s) { if (ctx.time % 10 === 0) plan(ctx, s); bunker(ctx, s); if (ctx.time % 10 === 0) supply(ctx, s, 10); if (ctx.time % 5 === 0) publish(ctx, s); },
  commands: {
    auto(_c, s, cmd, event) { s.auto = cmd.value === true; event(); },
    check(_c, s, cmd, event) { const v = String(cmd.value) as (typeof BUNKER_CHECKS)[number]; if (!BUNKER_CHECKS.includes(v)) return refuse('refuse.unknown', { action: v }); const o = current(s); if (!o || o.state !== 'checks') return refuse('refuse.svcNoCheck'); s.checks[v] = !s.checks[v]; event(); },
    start(ctx, s, _cmd, event) { const o = current(s); if (!o || (o.state !== 'checks' && o.state !== 'stopped')) return refuse('refuse.svcNoCheck'); const miss = lacks(ctx, s); if (miss.length) return refuse('refuse.svcCheck', {}, miss); if (ctx.fault('hose.leak', 'BARGE-1')) return refuse('refuse.svcLeak'); o.state = 'run'; s.esd = false; event(); },
    stop(ctx, s, _cmd, event) { const o = current(s); if (o?.state !== 'run') return refuse('refuse.svcIdle'); stop(ctx, s, o, 'hand', event()); },
    order(ctx, s, cmd, event) { // one more service for a ship at a berth
      const c = ctx.peek<CallsState>('calls')?.calls.find((q) => q.id === cmd.target || q.ship === cmd.target), what = String(cmd.value) as Service; if (!lying(c)) return refuse('refuse.notMoored'); if (!SERVICES.includes(what)) return refuse('refuse.unknown', { action: what }); if (what === 'bunker' && c!.kind === 'tanker') return refuse('refuse.svcTanker'); if (s.orders.some((o) => o.call === c!.id && o.what === what && o.state !== 'done' && o.state !== 'missed')) return refuse('refuse.svcTwice');
      const n = NEEDS[c!.kind][what] ?? big[what] ?? [1, 10, 20]; add(ctx, s, c!, what, Math.round((n[1] + n[2]) / 2)); event();
    },
  },
  view: (ctx, s) => view(ctx, s),
};
const current = (s: ServicesState) => s.orders.find((o) => o.id === s.barge.order);
const lacks = (ctx: Ctx, s: ServicesState) => [...BUNKER_CHECKS.filter((c) => !s.checks[c]).map((c) => 'bunk.' + c), ...(ctx.num('env.gust') > V.wind ? ['bunk.windNow'] : [])];
function add(ctx: Ctx, s: ServicesState, c: Call, what: Service, need: number) { s.orders.push({ id: `SVC-${++s.seq}`, call: c.id, ship: c.ship, kind: c.kind, what, need, done: 0, state: 'wait', at: ctx.time, why: '' }); }
function stop(ctx: Ctx, s: ServicesState, o: Order, why: string, cause?: number) { o.state = 'stopped'; o.why = why; o.at = ctx.time; s.esd = true; s.cause = ctx.emit('bunker.stop', o.ship, { why }, cause); }
function plan(ctx: Ctx, s: ServicesState) {
  const list = ctx.peek<CallsState>('calls')?.calls ?? [], r = ctx.rng('services'), now = ctx.time;
  for (const c of list) if (lying(c) && c.status !== 'complete' && c.status !== 'waitSail' && !s.seen.includes(c.id)) { s.seen.push(c.id); s.ships++; const f = c.done / Math.max(1, c.work); for (const w of SERVICES) { const n = NEEDS[c.kind][w]; if (n && r.chance(n[0]) && f < 0.6) add(ctx, s, c, w, Math.round(r.range(n[1], n[2]))); } if (s.seen.length > 60) s.seen.shift(); }
  // A ship that has finished its work waits only for what is already under way.
  const alive = new Map(list.filter(lying).map((c) => [c.id, c])); for (const o of s.orders) if (o.state !== 'done' && o.state !== 'missed') { const c = alive.get(o.call); if (!c || ((c.status === 'complete' || c.status === 'waitSail') && !['run', 'checks'].includes(o.state))) { if (o.what === 'bunker' && s.barge.order === o.id && s.barge.state !== 'side') continue; o.state = o.done > 0 ? 'done' : 'missed'; o.why = o.done > 0 ? '' : 'late'; o.at = now; } }
  s.orders = s.orders.filter((o) => (o.state !== 'done' && o.state !== 'missed') || now - o.at < 8 * 3600);
  const busy = new Set(s.orders.filter((o) => ['run', 'checks'].includes(o.state) && o.need - o.done > 0).map((o) => o.call)); for (const c of list) if (c.moor) ctx.set('svc.busy.' + c.id, busy.has(c.id));
}
/** Water, supplies, waste and crew. A ship gets water and one more service at the same time. */
function supply(ctx: Ctx, s: ServicesState, dt: number) {
  let water = 0; const press = ctx.num('water.pressure', 5), h = ((ctx.time + 3 * 3600) % 86400) / 3600; const ships = new Set(s.orders.map((o) => o.call));
  for (const id of ships) { const mine = s.orders.filter((o) => o.call === id && o.what !== 'bunker' && ['wait', 'run', 'stopped'].includes(o.state)); let other = false;
    for (const o of mine) { if (o.what !== 'water') { if (other) { if (o.state === 'run') o.state = 'wait'; continue; } other = true; } const cruise = o.kind === 'cruise' ? (o.what === 'crew' ? 3 : 1.6) : 1, night = (o.what === 'stores' || o.what === 'waste') && (h < 6 || h > 20) && o.kind !== 'cruise'; const block = o.what === 'water' && press < 2.5 ? 'pressure' : night ? 'night' : ctx.num('env.gust') > 18 ? 'wind' : '';
      if (block) { o.state = o.done ? 'stopped' : 'wait'; o.why = block; if (o.what !== 'water') other = false; continue; } if (o.state !== 'run') { o.state = 'run'; o.why = ''; }
      const q = Math.min(o.need - o.done, (V.rate[o.what] * cruise * dt) / 3600); o.done += q; s.sum[o.what] += q; if (o.what === 'water') water += (q * 3600) / dt; if (o.what === 'oily' || o.what === 'sewage') s.tank += q; if (o.done >= o.need - 1e-6) { o.done = o.need; o.state = 'done'; o.at = ctx.time; ctx.emit('service.done', o.ship, { what: o.what }); } } }
  s.tank = Math.max(0, s.tank - (12 * dt) / 3600); ctx.set('water.ships', Math.round(water) + ctx.peek<CallsState>('calls')!.calls.filter((c) => c.moor).length * 2);
}
/** The bunker barge crosses the basin only when no ship moves there. */
function bunker(ctx: Ctx, s: ServicesState) {
  const b = s.barge, now = ctx.time, list = ctx.peek<CallsState>('calls')?.calls ?? [], clear = !ctx.flag('mar.busy') && ctx.num('env.vis', 9999) > 1500 && ctx.num('env.gust') < V.wind; const move = b.state === 'go' || b.state === 'back'; let o = current(s);
  if (move) {
    const [x, y] = b.path[b.k]!, d = hypot(x - b.x, y - b.y), last = b.k === b.path.length - 1, lim = last ? Math.min(V.barge.speed, 0.25 + d / 60) : V.barge.speed; b.v = Math.min(lim, b.v + 0.02); const aim = last ? -Math.PI / 2 : atan2(x - b.x, y - b.y); let t = aim - b.h; while (t > Math.PI) t -= 2 * Math.PI; while (t < -Math.PI) t += 2 * Math.PI; b.h += clamp(t, -0.02, 0.02);
    if (d <= b.v) { b.x = x; b.y = y; if (last) { b.v = 0; if (b.state === 'go') { b.state = 'side'; if (o) { o.state = 'checks'; o.at = now; s.checks = {}; } } else { b.state = 'home'; b.load = V.barge.cap; } } else b.k++; } else { b.x += ((x - b.x) / d) * b.v; b.y += ((y - b.y) / d) * b.v; }
  } else if (b.state === 'home') {
    b.order = null; const c0 = s.orders.filter((q) => q.what === 'bunker' && q.state === 'wait').map((q) => ({ q, c: list.find((c) => c.id === q.call) })).find(({ c }) => lying(c) && c!.status === 'working' && c!.done / Math.max(1, c!.work) < 0.75);
    if (c0 && clear && now % 60 === 0) { const c = c0.c!, y = c.body!.y - SHIP_TYPES[c.kind].B / 2 - V.barge.B / 2 - 2.5; b.order = c0.q.id; b.state = 'go'; b.k = 0; b.path = [[1862, -150], [1800, LANE], [c.x + 60, LANE], [c.x + 10, y - 30], [c.x, y]]; b.load = Math.max(b.load, c0.q.need + 100); }
  } else {
    o = current(s); const c = o ? list.find((q) => q.id === o!.call) : undefined, leak = ctx.fault('hose.leak', 'BARGE-1') > 0;
    if (o && c && o.state === 'checks') { if (s.auto) { const k = Math.floor((now - o.at) / 150); BUNKER_CHECKS.forEach((q, i) => { if (i < k) s.checks[q] = true; }); if (!lacks(ctx, s).length && !leak) o.state = 'run'; } }
    else if (o && c && o.state === 'run') { b.hose = Math.min(1, b.hose + 1 / 120); if (leak) { s.spill += 0.35; if (now % 45 === 0) { const e = ctx.emit('bunker.spill', o.ship, {}, ctx.faultEvent('hose.leak', 'BARGE-1')); stop(ctx, s, o, 'leak', e); ctx.set('spill.BARGE', true, e); } } else if (ctx.num('env.gust') > V.wind + 3) stop(ctx, s, o, 'wind', ctx.causeOf('env.cause')); else if (b.hose >= 1) { const left = o.need - o.done, q = Math.min(left, ((left < 40 || o.done < 15 ? 0.35 : 1) * V.rate.bunker) / 3600); o.done += q; b.load -= q; s.sum.bunker += q; if (left - q < 1e-6) { o.done = o.need; o.state = 'done'; o.at = now; ctx.emit('service.done', o.ship, { what: 'bunker' }); } } }
    else if (o && c && o.state === 'stopped') { if (s.auto && !leak && now - o.at > 900 && ctx.num('env.gust') < V.wind) { o.state = 'checks'; o.at = now; s.checks = {}; s.esd = false; ctx.set('spill.BARGE', false); } }
    if (!o || !c || ['done', 'missed'].includes(o.state)) { b.hose = Math.max(0, b.hose - 1 / 120); if (b.hose <= 0 && (clear || !c?.moor)) { if (clear) { b.state = 'back'; b.k = 0; b.path = [[b.x + 25, b.y - 28], [b.x + 90, LANE], [1800, LANE], [1862, -150], [V.barge.home[0], V.barge.home[1]]]; s.esd = false; } } }
  }
  const mv = b.state === 'go' || b.state === 'back'; ctx.set('svc.barge', mv && b.x < 1780);
  // The ship does not leave while the barge still lies beside it.
  if (b.state === 'side' && o && now % 10 === 0) ctx.set('svc.busy.' + o.call, true);
}
function publish(ctx: Ctx, s: ServicesState) { const o = current(s), e = ctx.faultEvent('hose.leak', 'BARGE-1') ?? s.cause, pt = (id: string, v: number | boolean | string) => ctx.point(id, v, 'good', e); pt('SVC.OPEN', s.orders.filter((q) => q.state !== 'done' && q.state !== 'missed').length); pt('SVC.BARGE', 'barge.' + (s.barge.state === 'side' ? (o?.state ?? 'done') : s.barge.state)); pt('SVC.FLOW', o?.state === 'run' && s.barge.hose >= 1 ? V.rate.bunker * (o.need - o.done < 40 || o.done < 15 ? 0.35 : 1) : 0); pt('SVC.SPILL', s.spill); pt('SVC.TANK', s.tank); pt('SVC.STOP', s.esd); }
const r1 = (v: number) => Math.round(v * 10) / 10, r2 = (v: number) => Math.round(v * 100) / 100;
function view(ctx: Ctx, s: ServicesState) {
  const o = current(s); return { orders: s.orders.map((q) => ({ ...q, done: r1(q.done) })), barge: { x: r2(s.barge.x), y: r2(s.barge.y), h: Math.round(s.barge.h * 1000) / 1000, v: r2(s.barge.v), state: s.barge.state, order: s.barge.order, load: Math.round(s.barge.load), hose: r2(s.barge.hose), ship: o?.ship ?? null, call: o?.call ?? null }, auto: s.auto, checks: { ...s.checks }, missing: o && o.state === 'checks' ? lacks(ctx, s) : [], spill: Math.round(s.spill), esd: s.esd, sum: Object.fromEntries(Object.entries(s.sum).map(([k, v]) => [k, Math.round(v)])) as Record<Service, number>, ships: s.ships, tank: Math.round(s.tank) };
}
export type ServicesView = ReturnType<typeof view>;
