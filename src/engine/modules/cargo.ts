import { angleDiff, atan2, clamp, cos, DEG, hypot, sin } from '../core/math';
import { refuse, type Ctx, type Module } from '../core/module';
import type { SimTime } from '../core/types';
import { CARGO as C, CHART, GOODS, type Goods } from '@/seed/terminals';
import { PARAMS as P } from '@/seed/params';
import { alongsideNow, freshJob, shipAt, type ShipJob } from '../terminal/job';
import { clearStart, drive, lorryView, makeLorry, type Lorry } from '../terminal/lorries';

/** What a mobile harbour crane may lift at a radius, in tonnes. */
export function capacity(r: number): number { if (r < CHART[0]![0]) return CHART[0]![1]; for (let i = 1; i < CHART.length; i++) { const [b, y] = CHART[i]!, [a, x] = CHART[i - 1]!; if (r <= b) return x + ((y - x) * (r - a)) / (b - a); } return 0; }
/** Force in each of four sling legs, in tonnes. A flat angle pulls the legs much harder. */
export const slingLoad = (t: number, deg: number) => t / (4 * sin(deg * DEG));
export interface LiftPlan { load: number; radius: number; angle: number; sling: number; wind: number }
export const liftChecks = (p: LiftPlan) => ({ chart: p.load * 1.05 <= capacity(p.radius) * 0.9, sling: slingLoad(p.load, p.angle) <= p.sling, angle: p.angle >= 45, wind: p.wind <= C.wind - 4 });

export interface Parcel { goods: Goods; total: number; left: number; hold: number }
export interface Hook { x: number; r: number; a: number; /** slew angle, 0 is north */ h: number; load: number; goods: Goods | null; step: 'idle' | 'toShip' | 'take' | 'toStack' | 'set' | 'move' | 'plan' | 'fault' | 'wait'; at: SimTime; parcel: number; stack: number; n: number; checked: boolean }
export interface Stack { goods: Goods; t: number }
export interface Fork { x: number; y: number; carry: number; stack: number; back: boolean }
export interface CargoState { job: (ShipJob & { parcels: Parcel[] }) | null; cranes: Hook[]; stacks: Stack[]; lorries: Lorry[]; forks: Fork[]; seq: number; order: SimTime; plan: LiftPlan | null; autoPlan: boolean; sum: { start: number; landed: number; trucks: number; nTrucks: number; lifts: number }; rate: number[] }
const HOLD = [-26, 22], SEA = -12.5, HOME = [1000, 1215];
const stock = (s: CargoState) => s.stacks.reduce((a, q) => a + q.t, 0);
const inside = (s: CargoState) => stock(s) + s.cranes.reduce((a, c) => a + c.load, 0) + s.forks.reduce((a, f) => a + f.carry, 0) + s.lorries.reduce((a, l) => a + l.load, 0);
export const cargoError = (s: CargoState) => s.sum.start + s.sum.landed - inside(s) - s.sum.trucks;

export const cargo: Module<CargoState> = {
  id: 'cargo', period: 1,
  create(ctx) {
    const r = ctx.rng('cargo'), stacks: Stack[] = Array.from({ length: C.stacks }, (_, i) => ({ goods: (['steel', 'timber', 'bags'] as Goods[])[(i + Math.floor(i / 11)) % 3]!, t: i === 3 || i === 8 ? 46 : r.chance(0.35) ? 0 : Math.round(r.range(100, 700)) })); stacks[3]!.goods = stacks[8]!.goods = 'project';
    const s: CargoState = { job: null, cranes: HOME.map((x) => ({ x, r: 20, a: 0, h: 24, load: 0, goods: null, step: 'idle', at: 0, parcel: -1, stack: -1, n: 0, checked: false })), stacks, lorries: [], forks: [1240, 1160, 1080, 1000].map((x) => ({ x, y: 60, carry: 0, stack: -1, back: false })), seq: 0, order: ctx.time, plan: null, autoPlan: true, sum: { start: 0, landed: 0, trucks: 0, nTrucks: 0, lifts: 0 }, rate: [] };
    s.sum.start = stock(s); return s;
  },
  step(ctx, s) { work(ctx, s); trucks(ctx, s); if (ctx.time % 60 === 0) { s.rate.push(s.sum.landed); if (s.rate.length > 61) s.rate.shift(); } if (ctx.time % 5 === 0) publish(ctx, s); },
  commands: {
    /** The plan for the heavy piece. The crane does not lift it before every check is right. */
    plan(_c, s, cmd, event) { const v = cmd.value as unknown as LiftPlan; if (![v?.load, v?.radius, v?.angle, v?.sling, v?.wind].every((q) => Number.isFinite(q))) return refuse('refuse.unknown', { action: 'cargo.plan' }); const ch = liftChecks(v), bad = Object.entries(ch).filter(([, ok]) => !ok).map(([k]) => 'lift.' + k); if (bad.length) return refuse('refuse.lift', {}, bad); s.plan = { load: v.load, radius: v.radius, angle: v.angle, sling: v.sling, wind: v.wind }; event(); },
    planner(_c, s, cmd, event) { s.autoPlan = cmd.value === true; event(); },
  },
  view: (ctx, s) => view(ctx, s),
};

const RATE = { slew: 0.026, reach: 0.9, hoist: 1.1 };
/** Turns, reaches and hoists one crane towards a place. True when it is there. */
function reach(c: Hook, x: number, y: number, h: number): boolean {
  const dx = x - c.x, dy = y - C.crane.y, a = atan2(dx, dy), r = hypot(dx, dy), da = angleDiff(a, c.a), near = Math.abs(da) < 0.5; const up = near ? h : Math.max(h, 24);
  c.h += clamp(up - c.h, -RATE.hoist, RATE.hoist); if (c.h > 13 || near) { c.a += clamp(da, -RATE.slew, RATE.slew); c.r += clamp(r - c.r, -RATE.reach, RATE.reach); } return Math.abs(da) < 0.01 && Math.abs(r - c.r) < 0.2 && Math.abs(c.h - h) < 0.3;
}
const slot = (i: number) => [C.stackX(i), C.stackY(i)] as const;
function pickStack(s: CargoState, x: number, goods: Goods, t: number): number { let best = -1, v = -99; s.stacks.forEach((q, i) => { if ((q.goods !== goods && q.t > 0.01) || q.t + t > C.stack || s.cranes.some((c) => c.x !== x && c.stack === i && c.load > 0)) return; const r = hypot(C.stackX(i) - x, slot(i)[1] - C.crane.y); if (t * 1.05 > capacity(r) * 0.9 || r > 47) return; const k = (q.goods === goods && q.t > 0 ? 20 : 0) - r; if (k > v) { v = k; best = i; } }); return best; }
function work(ctx: Ctx, s: CargoState) {
  const c = shipAt(ctx, 'general'), now = ctx.time, r = ctx.rng('cargo');
  if (c && s.job?.call !== c.id) {
    const heavy = r.chance(0.5) ? 1 + r.int(0, 1) : 0, kinds = (['steel', 'timber', 'bags'] as Goods[]).map((goods) => ({ goods, w: r.range(0.6, 1.4) })), sum = kinds.reduce((a, k) => a + k.w, 0); const parcels: Parcel[] = []; let left = c.work; if (heavy) { const t = heavy * C.kinds.project.t; parcels.push({ goods: 'project', total: t, left: t, hold: 1 }); left -= t; }
    kinds.forEach((k, i) => { const t = i === 2 ? left : Math.round((c.work * k.w) / sum); left -= t; parcels.push({ goods: k.goods, total: t / 2, left: t / 2, hold: 0 }, { goods: k.goods, total: t / 2, left: t / 2, hold: 1 }); });
    let gone = c.done; for (const p of parcels) { const t = Math.min(gone, p.left); p.left -= t; gone -= t; } s.job = { ...freshJob(c, now), parcels }; s.plan = null; for (const k of s.cranes) { k.parcel = -1; k.checked = false; if (!k.load) k.step = 'idle'; }
  }
  const j = s.job, here = j ? alongsideNow(ctx, j.call) : undefined; if (j && !here && s.cranes.every((k) => !k.load)) { s.job = null; }
  const fire = ctx.flag('safe.ware') || ctx.flag('plan.people'), hold = here?.wait === 'hold' || fire, wind = ctx.num('env.gust') > C.wind, rain = ctx.num('env.rain') > 1.5; let blocked = 0, noRoom = 0;
  s.cranes.forEach((k, i) => {
    const id = `MHC-${i + 1}`; if (ctx.fault('mhc.out', id)) { k.step = 'fault'; blocked++; return; } if (k.step === 'fault') k.step = k.load ? 'toStack' : 'idle';
    if (wind && !k.load) { k.step = 'wait'; blocked++; return; } if (k.step === 'wait') k.step = 'idle';
    if (k.step === 'idle') {
      if (!j || j.end || !here || hold) { k.h += clamp(24 - k.h, -1, 1); const d = HOME[i]! - k.x; if (Math.abs(d) > 0.5 && !j) k.x += clamp(d, -C.crane.v, C.crane.v); return; }
      if (k.parcel < 0 || j.parcels[k.parcel]!.left <= 0 || (j.parcels[k.parcel]!.goods === 'bags' && rain)) { k.parcel = j.parcels.findIndex((p, q) => p.left > 0.001 && (p.hold === i || (j.parcels.every((z) => z.hold !== i || z.left <= 0.001) && s.cranes[1 - i]!.step === 'fault')) && !(p.goods === 'bags' && rain) && !s.cranes.some((o, m) => m !== i && o.parcel === q)); k.checked = false; }
      if (k.parcel < 0) { blocked++; return; } const p = j.parcels[k.parcel]!, gone = s.cranes[1 - i]!.step === 'fault', to = here.x + HOLD[p.hold]!, ox = s.cranes[1 - i]!.x, gx = gone && Math.abs(to - ox) < 22 ? ox + (i ? 22 : -22) : to; if (Math.abs(gx - k.x) > 0.6) { k.x += clamp(gx - k.x, -C.crane.v, C.crane.v); return; }
      const t = Math.min(C.kinds[p.goods].t, p.left); k.stack = pickStack(s, k.x, p.goods, t); if (k.stack < 0) { noRoom++; const q = j.parcels.findIndex((z, m) => m !== k.parcel && z.left > 0.001 && z.hold === p.hold && !(z.goods === 'bags' && rain) && !s.cranes.some((o, m2) => m2 !== i && o.parcel === m) && pickStack(s, k.x, z.goods, Math.min(C.kinds[z.goods].t, z.left)) >= 0); if (q >= 0) k.parcel = q; return; }
      if (p.goods === 'project') { if (!s.plan) { if (!s.autoPlan) { k.step = 'idle'; blocked++; return; } if (!k.checked) { k.checked = true; k.at = now; } if (now - k.at < C.plan) return; s.plan = { load: C.kinds.project.t, radius: 28, angle: 60, sling: 20, wind: 9 }; ctx.emit('cargo.planned', id, { t: C.kinds.project.t }); } }
      else if (ctx.fault('sling.bad', id) && !k.checked) { k.step = 'plan'; k.at = now; k.checked = true; ctx.emit('cargo.sling', id, {}, ctx.faultEvent('sling.bad', id)); return; }
      k.step = 'toShip';
    } else if (k.step === 'plan') { if (now - k.at > 900) k.step = 'idle'; blocked++; }
    else if (k.step === 'toShip') { if (!j || !here) { k.step = 'idle'; return; } const p = j.parcels[k.parcel]!; if (reach(k, here.x + HOLD[p.hold]! + ((k.n % 3) - 1) * 6, SEA, 2)) { k.step = 'take'; k.at = now; } }
    else if (k.step === 'take') { const p = j!.parcels[k.parcel]!, f = C.kinds[p.goods]; if (now - k.at >= f.cycle * 0.3) { const t = Math.min(f.t, p.left); p.left = p.left - t < 0.001 ? 0 : p.left - t; k.load = t; k.goods = p.goods; s.sum.landed += t; s.sum.lifts++; k.n++; k.step = 'toStack'; } }
    else if (k.step === 'toStack') { const [x, y] = slot(k.stack); if (reach(k, x, y, 2 + (s.stacks[k.stack]!.t / C.stack) * 5)) { k.step = 'set'; k.at = now; } }
    else if (k.step === 'set' && now - k.at >= C.kinds[k.goods!].cycle * 0.25) { const q = s.stacks[k.stack]!; q.goods = k.goods!; q.t += k.load; k.load = 0; k.step = 'idle'; k.goods = null; }
  });
  if (j) { j.done = j.parcels.reduce((a, p) => a + p.total - p.left, 0); const out = s.cranes.every((_, i) => ctx.fault('mhc.out', `MHC-${i + 1}`)); j.stop = fire ? 'safety' : hold ? 'hold' : wind ? 'wind' : out ? 'cranes' : rain && blocked === 2 ? 'rain' : noRoom && noRoom + blocked === 2 ? 'store' : blocked === 2 ? 'cranes' : null; j.cause = fire ? ctx.causeOf('safe.ware') ?? ctx.causeOf('plan.people') : j.stop === 'wind' || j.stop === 'rain' ? ctx.causeOf('env.cause') : out ? ctx.faultEvent('mhc.out', 'MHC-1') : undefined; if (j.work - j.done < 0.01 && s.cranes.every((k) => !k.load)) { j.done = j.work; j.stop = null; j.end = true; } }
}
/** Fork-lifts drive along the front of the stacks and then into the gap beside one. */
const lane = (f: Fork, x: number, y: number, go: (x: number, y: number) => boolean) => (Math.abs(f.x - x) < 0.1 ? go(x, y) : f.y > 60 && f.y < 62 ? go(x, 61) && false : go(f.x, 61) && false);
function trucks(ctx: Ctx, s: CargoState) {
  const now = ctx.time, r = ctx.rng('cargo'), h = ((now + P.localOffset) % 86400) / 3600, total = stock(s);
  if (now >= s.order) { s.order = now + clamp(r.exp(86400 / C.perDay) / (h > 5 && h < 21 ? 1.3 : 0.4) / clamp(total / 6000, 0.1, 2.2), 60, 7200); if (total > 300 && s.lorries.length < 14 && clearStart(s.lorries, 'cargo')) s.lorries.push(makeLorry(`LT-${++s.seq}`, 'flat', 'cargo', C.truck, now)); }
  // Heavy pieces leave on a low loader, one at a time.
  if (now % 21600 === 0 && s.stacks.some((q) => q.goods === 'project' && q.t > 0) && !s.lorries.some((l) => l.k === 'low') && clearStart(s.lorries, 'cargo')) { const l = makeLorry(`LT-${++s.seq}`, 'low', 'cargo', C.kinds.project.t, now); l.note = 'project'; s.lorries.push(l); }
  // A fork-lift brings the cargo from the stack to the truck, a few tonnes at a time.
  s.forks.forEach((f, b) => {
    const l = s.lorries.find((q) => q.state === 'bay' && q.bay === b), go = (x: number, y: number) => { const d = hypot(x - f.x, y - f.y), v = f.carry ? 2.2 : 3; if (d <= v) { f.x = x; f.y = y; return true; } f.x += ((x - f.x) / d) * v; f.y += ((y - f.y) / d) * v; return false; }; const bx = 1240 - b * 80;
    if (!l) { if (!f.carry && (f.y > 60 || go(f.x, 61))) go(bx, 61); return; }
    if (f.carry) { if ((f.y > 60 || go(f.x, 61)) && go(bx - 6, 67.2)) { const t = f.carry; l.load += t; f.carry = 0; f.stack = -1; } return; }
    if (l.load >= l.want - 0.01) return; if (f.stack < 0 || s.stacks[f.stack]!.t <= 0) { let v = Infinity; f.stack = -1; s.stacks.forEach((q, i) => { const d = Math.abs(C.stackX(i) - bx) * 3 + q.t; if (q.t > 0.01 && (l.note === 'project') === (q.goods === 'project') && (!l.note || q.goods === l.note) && d < v) { v = d; f.stack = i; } }); if (f.stack < 0 && l.k !== 'low') { let bestT = 0; s.stacks.forEach((q, i) => { if (q.t > bestT && q.goods !== 'project') { bestT = q.t; f.stack = i; } }); }  if (f.stack < 0) { if (l.load > 0 || l.k === 'low') l.want = l.load; return; } l.note = s.stacks[f.stack]!.goods; }
    const q = s.stacks[f.stack]!; if (lane(f, C.stackX(f.stack) + 12, C.stackY(f.stack), go)) { const t = Math.min(q.goods === 'project' ? 46 : q.goods === 'steel' ? 8 : 5, q.t, l.want - l.load); q.t = q.t - t < 0.001 ? 0 : q.t - t; f.carry = t; }
  });
  for (const l of drive(s.lorries, (q) => q.load >= q.want - 0.01)) { s.sum.trucks += l.load; s.sum.nTrucks++; }
}
function publish(ctx: Ctx, s: CargoState) {
  const e = ctx.faultEvent('mhc.out', 'MHC-1') ?? ctx.causeOf('env.cause'), pt = (id: string, v: number | boolean | string, c = e) => ctx.point(id, v, 'good', c); pt('GEN.STOCK', stock(s)); pt('GEN.LEFT', s.job ? s.job.work - s.job.done : 0); pt('GEN.RATE', rateOf(s)); pt('GEN.TRUCKS', s.lorries.length); pt('GEN.ERR', cargoError(s));
  s.cranes.forEach((c, i) => { const id = `MHC-${i + 1}`, q = ctx.faultEvent('mhc.out', id) ?? ctx.faultEvent('sling.bad', id) ?? e; pt(`${id}.STATE`, 'mhc.' + c.step, q); pt(`${id}.LOAD`, c.load, q); pt(`${id}.USE`, (c.load / Math.max(1, capacity(c.r))) * 100, q); }); ctx.set('safe.moving.Z-WARE', !!s.cranes.find((c) => c.load > 0)); ctx.set('load.MP', s.job ? 160 : 60);
}
const rateOf = (s: CargoState) => (s.rate.length > 1 ? ((s.rate.at(-1)! - s.rate[0]!) / (s.rate.length - 1)) * 60 : 0);
const r1 = (v: number) => Math.round(v * 10) / 10, r2 = (v: number) => Math.round(v * 100) / 100;
function view(ctx: Ctx, s: CargoState) {
  void ctx; return {
    job: s.job ? { call: s.job.call, ship: s.job.ship, work: s.job.work, done: r1(s.job.done), stop: s.job.stop, end: s.job.end, parcels: s.job.parcels.map((p) => ({ ...p, total: r1(p.total), left: r1(p.left) })) } : null,
    cranes: s.cranes.map((c) => ({ x: r2(c.x), r: r2(c.r), a: Math.round(c.a * 1000) / 1000, h: r2(c.h), hx: r2(c.x + sin(c.a) * c.r), hy: r2(C.crane.y + cos(c.a) * c.r), load: r1(c.load), goods: c.goods, step: c.step, stack: c.stack, n: c.n, cap: r1(capacity(c.r)), parcel: c.parcel })),
    stacks: s.stacks.map((q) => ({ goods: q.goods, t: r1(q.t), f: r2(q.t / C.stack) })), lorries: s.lorries.map(lorryView), forks: s.forks.map((f) => ({ x: r2(f.x), y: r2(f.y), carry: r1(f.carry) })), plan: s.plan, autoPlan: s.autoPlan, sum: Object.fromEntries(Object.entries(s.sum).map(([k, v]) => [k, r1(v)])) as unknown as CargoState['sum'], inside: r1(inside(s)), error: r2(cargoError(s)), rate: Math.round(rateOf(s)),
  };
}
export type CargoView = ReturnType<typeof view>;
export { GOODS };
