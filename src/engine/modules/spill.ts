import { atan2, clamp, DEG, exp, hypot, sin, cos } from '../core/math';
import { refuse, type Ctx, type Module } from '../core/module';
import type { SimTime } from '../core/types';
import { BREAKWATERS } from '@/seed/site';
import { BOOMS, OILS, PROTECT, SKIMMERS, SPILL as S, type Oil, type Protected } from '@/seed/safety';
import type { CallsState } from '../marine/types';
import type { LiquidState } from './liquid';
import type { ServicesState } from './services';

/** Oil is followed as many small parcels. Wind and current carry them, and they spread, evaporate, mix into the water, strand or are pumped up. */
export interface Parcel { x: number; y: number; v: number; /** m3 */ oil: Oil; age: number; /** s */ light: number; /** part that can still evaporate */ }
export interface Skimmer { id: string; x: number; y: number; h: number; load: number; state: 'home' | 'go' | 'work' | 'back' | 'empty'; wait: SimTime }
export interface SpillState {
  parcels: Parcel[]; auto: boolean; booms: { id: string; state: 'store' | 'lay' | 'up' | 'take'; f: number; want: boolean }[]; boats: Skimmer[]; sent: boolean;
  sum: { spilled: number; air: number; mixed: number; shore: number; got: number }; zones: Record<Protected | 'QUAY' | 'WALL', number>; first: SimTime; seen: SimTime; area: number; was: { jetty: number; barge: number; flow: number; crash: number }; cells: [number, number, number][]; event: number; ended: boolean; peak: number;
}
const R0 = 1700, MOUTH: [number, number] = [400, -1640];
/** Current at a place, m/s. In the basin water flows to the entrance on the ebb and away from it on the flood. */
export function flowAt(x: number, y: number, along: number, rate: number): [number, number] {
  if (y < -1700) return [along, 0]; const dx = x - MOUTH[0], dy = y - MOUTH[1], r = Math.max(180, hypot(dx, dy)), v = clamp((rate * Math.max(0, R0 * R0 - r * r)) / (2 * r * 15), -0.5, 0.5); return [(dx / r) * v, (dy / r) * v];
}
type P2 = readonly [number, number];
const cross = (a: P2, b: P2, c: P2, d: P2) => { const s = (p: P2, q: P2, r: P2) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return s(a, b, c) * s(a, b, d) < 0 && s(c, d, a) * s(c, d, b) < 0; };
const WALLS = BREAKWATERS.flatMap((b) => b.line.slice(1).map((q, i) => [b.line[i]!, q] as const));
export const floating = (s: SpillState) => s.parcels.reduce((a, p) => a + p.v, 0);
export const spillError = (s: SpillState) => s.sum.spilled - floating(s) - s.sum.air - s.sum.mixed - s.sum.shore - s.sum.got;
export function look(mm: number) { return mm < S.look[0] ? -1 : mm < S.look[1] ? 0 : mm < S.look[2] ? 1 : 2; }

export const spill: Module<SpillState> = {
  id: 'spill', period: 1,
  create: () => ({ parcels: [], auto: true, booms: BOOMS.map((b) => ({ id: b.id, state: 'store', f: 0, want: false })), boats: SKIMMERS.map((id, i) => ({ id, x: S.base[0] - i * 34, y: S.base[1], h: -Math.PI / 2, load: 0, state: 'home', wait: 0 })), sent: false, sum: { spilled: 0, air: 0, mixed: 0, shore: 0, got: 0 }, zones: { REEDS: 0, INTAKE: 0, BEACH: 0, QUAY: 0, WALL: 0 }, first: 0, seen: 0, area: 0, was: { jetty: 0, barge: 0, flow: 0, crash: 0 }, cells: [], event: 0, ended: false, peak: 0 }),
  step(ctx, s) {
    if (ctx.time % S.dt === 0) { sources(ctx, s); if (s.parcels.length) { drift(ctx, s, S.dt); cells(s); } else { s.cells = []; s.area = 0; } response(ctx, s); publish(ctx, s); }
    if (s.boats.some((b) => b.state !== 'home') || s.sent) for (const b of s.boats) boat(ctx, s, b);
    const calm = ctx.num('env.hs') < 2.5 && ctx.num('env.gust') < 20; s.booms.forEach((b, i) => { const step = 1 / BOOMS[i]!.lay; if (b.want && b.f < 1) { if (!calm) return; b.state = 'lay'; b.f = Math.min(1, b.f + step); if (b.f === 1) { b.state = 'up'; ctx.emit('boom.up', b.id, {}, s.event || undefined); } } else if (!b.want && b.f > 0) { b.state = 'take'; b.f = Math.max(0, b.f - step * 1.4); if (b.f === 0) b.state = 'store'; } });
  },
  commands: {
    auto(_c, s, cmd, event) { s.auto = cmd.value === true; event(); },
    boom(ctx, s, cmd, event) { const b = s.booms.find((q) => q.id === cmd.target); if (!b) return refuse('refuse.noAsset', { asset: cmd.target }); if (cmd.value === true && ctx.num('env.hs') > 2.5) return refuse('refuse.oilWaves'); b.want = cmd.value === true; event(); },
    skim(ctx, s, cmd, event) { if (cmd.value === true && ctx.num('env.gust') > 17) return refuse('refuse.oilWind'); s.sent = cmd.value === true; event(); },
  },
  view: (_ctx, s) => view(s),
};

function add(ctx: Ctx, s: SpillState, x: number, y: number, v: number, oil: Oil, cause?: number) {
  const r = ctx.rng('spill'); if (!s.first || (s.ended && !s.parcels.length)) { s.first = ctx.time; s.seen = 0; s.ended = false; s.peak = 0; s.event = ctx.emit('oil.start', 'SEA', { oil }, cause); }
  const n = clamp(Math.ceil(v / 0.05), 1, 12); for (let i = 0; i < n; i++) s.parcels.push({ x: x + r.normal(0, 8), y: Math.min(-2, y + r.normal(0, 8)), v: v / n, oil, age: 0, light: 1 }); s.sum.spilled += v;
  // Keep the number of parcels small: the two smallest neighbours in the list become one.
  while (s.parcels.length > S.parcels) { let k = 1, best = Infinity; for (let i = 1; i < s.parcels.length; i++) { const a = s.parcels[i - 1]!, b = s.parcels[i]!; if (a.oil !== b.oil) continue; const q = (a.v + b.v) * (1 + hypot(a.x - b.x, a.y - b.y) / 30); if (q < best) { best = q; k = i; } } const a = s.parcels[k - 1]!, b = s.parcels[k]!, m = a.v + b.v || 1; a.x = (a.x * a.v + b.x * b.v) / m; a.y = (a.y * a.v + b.y * b.v) / m; a.light = (a.light * a.v + b.light * b.v) / m; a.age = Math.min(a.age, b.age); a.v += b.v; s.parcels.splice(k, 1); }
}
/** Where oil can come from: the tanker jetty, the bunker hose, the hull of a ship, and a collision. */
function sources(ctx: Ctx, s: SpillState) {
  const liq = ctx.peek<LiquidState>('liquid'), svc = ctx.peek<ServicesState>('services'), calls = ctx.peek<CallsState>('calls')?.calls ?? [];
  if (liq) { const d = liq.spill - s.was.jetty; if (d > 0.001) add(ctx, s, -950, -262, d, (liq.job?.parcels[liq.job.k]?.product ?? 'diesel') as Oil, ctx.causeOf('spill.JETTY')); s.was.jetty = liq.spill; }
  if (svc) { const d = (svc.spill - s.was.barge) / 1000; if (d > 0.0001) { const b = svc.barge; add(ctx, s, b.x, b.y, d, 'fuel', ctx.causeOf('spill.BARGE')); } s.was.barge = svc.spill; }
  const f = ctx.fault('hull.leak', 'JETTY'); if (f) { const total = 10 + 50 * f; if (s.was.flow < total) { const t = calls.find((c) => c.berth === 'JETTY' && c.moor), q = Math.min(total - s.was.flow, (total / 900) * S.dt); add(ctx, s, t ? t.x - 30 : -980, -285, q, 'diesel', ctx.faultEvent('hull.leak', 'JETTY')); s.was.flow += q; } } else s.was.flow = 0;
  const x = ctx.fault('ship.collision', 'CHANNEL'); if (x) { const total = 4 + 26 * x; if (s.was.crash < total) { const q = Math.min(total - s.was.crash, (total / 1200) * S.dt); add(ctx, s, 640, -760, q, 'fuel', ctx.faultEvent('ship.collision', 'CHANNEL')); s.was.crash += q; } } else s.was.crash = 0;
}
function drift(ctx: Ctx, s: SpillState, dt: number) {
  const r = ctx.rng('spill'), w = ctx.num('env.wind') * S.wind, to = (ctx.num('env.wdir') + 180) * DEG, wx = sin(to) * w, wy = cos(to) * w, along = ctx.num('env.current'), rate = along / 2600, hs = ctx.num('env.hs'), hin = ctx.num('env.hsin');
  const thick = new Map<number, number>(); for (const [x, y, mm] of s.cells) thick.set(x * 10000 + y, mm);
  const up = s.booms.flatMap((b, i) => (b.f > 0.02 ? BOOMS[i]!.line.slice(1).map((q, k) => ({ a: BOOMS[i]!.line[k]!, b: q, f: b.f, k, n: BOOMS[i]!.line.length - 1 })) : [])).filter((q) => (q.k + 1) / q.n <= q.f + 1e-6);
  for (const p of s.parcels) {
    p.age += dt; const o = OILS[p.oil], [cx, cy] = flowAt(p.x, p.y, along, rate), mm = thick.get(Math.round(p.x / S.cell) * 10000 + Math.round(p.y / S.cell)) ?? 0, sd = Math.sqrt(2 * (0.12 + 1.6 * Math.min(1, mm)) * dt);
    let nx = p.x + (cx + wx) * dt + r.normal(0, sd), ny = p.y + (cy + wy) * dt + r.normal(0, sd);
    for (const q of up) if (cross([p.x, p.y], [nx, ny], q.a, q.b)) { const L = hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]), px = -(q.b[1] - q.a[1]) / L, py = (q.b[0] - q.a[0]) / L, push = Math.abs((cx + wx) * px + (cy + wy) * py); if (push < S.escape && hin < S.waves ? r.chance(0.997) : r.chance(0.35)) { nx = p.x; ny = p.y; } } // oil dives under a barrier in fast water and is thrown over it by waves
    // Rock walls and the quay catch a part of what touches them. The rest slides along.
    let shore = 0, where: keyof SpillState['zones'] = 'WALL'; if (ny > -1) { ny = -1 - r.next() * 3; shore = 0.004; where = nx > 2280 ? 'BEACH' : nx < -1180 ? 'REEDS' : 'QUAY'; if (nx > 2280 || nx < -1180) shore = 0.05; } else for (const [a, b] of WALLS) if (cross([p.x, p.y], [nx, ny], a, b)) { nx = p.x; ny = p.y; shore = 0.012; break; }
    if (ny < -21000 || Math.abs(nx) > 9000) { s.sum.mixed += p.v; p.v = 0; continue; }
    p.x = nx; p.y = ny; if (shore) { const q = p.v * shore; p.v -= q; s.sum.shore += q; s.zones[where] += q; }
    for (const z of PROTECT) if (nx > z.x0 && nx < z.x1 && ny > z.y0 && ny < z.y1 && z.id !== 'BEACH') { const q = p.v * 0.003; p.v -= q; s.sum.shore += q; s.zones[z.id] += q; }
    const k = 1 - exp((-0.693 * dt * (1 + ctx.num('env.wind') * 0.06)) / (o.half * 3600)), part = p.light * o.light, air = p.v * part * k; p.v -= air; p.light *= 1 - k; s.sum.air += air;
    const mix = p.v * o.mix * (hs * hs + ctx.num('env.wind') * 0.02) * 0.0000022 * dt * (ny < -1700 ? 4 : 1); p.v -= mix; s.sum.mixed += mix;
    if (p.v < 0.0002) { s.sum.mixed += p.v; p.v = 0; }
  }
  if (s.parcels.some((p) => p.v <= 0)) s.parcels = s.parcels.filter((p) => p.v > 0);
}
/** Volume in squares of 40 m gives the thickness and the area. */
function cells(s: SpillState) { const m = new Map<number, [number, number, number]>(); for (const p of s.parcels) { const x = Math.round(p.x / S.cell), y = Math.round(p.y / S.cell), k = x * 10000 + y, c = m.get(k); const mm = (p.v / (S.cell * S.cell)) * 1000; if (c) c[2] += mm; else m.set(k, [x, y, mm]); } s.cells = [...m.values()].sort((a, b) => b[2] - a[2]); s.area = (s.cells.filter((c) => c[2] >= S.look[0]).length * S.cell * S.cell) / 10000; }
function response(ctx: Ctx, s: SpillState) {
  const v = floating(s); s.peak = Math.max(s.peak, v); if (v > 0.02 && !s.seen && ctx.time - s.first >= S.report) { s.seen = ctx.time; s.event = ctx.emit('oil.seen', 'SEA', { m3: Math.round(v * 10) / 10 }, s.event || undefined); }
  if (s.auto && s.seen && !s.ended) { // the usual plan: the barrier nearest to the oil first, then those that protect
    const c = s.cells.slice(0, 12), cx = c.reduce((a, q) => a + q[0] * S.cell, 0) / (c.length || 1), cy = c.reduce((a, q) => a + q[1] * S.cell, 0) / (c.length || 1), age = ctx.time - s.seen; if (cx < -500 && cy > -500) { s.booms[0]!.want = true; if (age > 300) s.booms[1]!.want = true; } if (cx > 1000 && cy > -900 && age > 60) s.booms[2]!.want = true; if (cx > -200 && cx < 1000 && cy > -400) { s.booms[3]!.want = true; } if (age > 120 && v > 0.05 && ctx.num('env.gust') < 17) s.sent = true;
  }
  if (s.seen && !s.ended && (v < 0.02 || !s.cells.length || (s.cells[0]![2] < 0.0015 && ctx.time - s.seen > 3600))) { s.ended = true; ctx.emit('oil.end', 'SEA', { got: Math.round(s.sum.got * 10) / 10, shore: Math.round(s.sum.shore * 10) / 10 }, s.event || undefined); s.sum.mixed += v; s.parcels = []; s.cells = []; s.area = 0; if (s.auto) { s.sent = false; for (const b of s.booms) b.want = false; } }
}
/** A skimmer goes to the thickest oil that no other skimmer works on. Thin film cannot be pumped up well. */
function boat(ctx: Ctx, s: SpillState, b: Skimmer) {
  const i = s.boats.indexOf(b), other = s.boats[1 - i]!, go = (x: number, y: number, stop: number) => { const lane = y > -200 && b.y > -200 && Math.abs(x - b.x) > 260, gx = lane ? b.x + Math.sign(x - b.x) * 160 : x, gy = lane ? -330 : b.y < -240 && Math.abs(x - b.x) > 260 ? Math.min(-330, y) : y, dx = gx - b.x, dy = gy - b.y, d = hypot(dx, dy); if (hypot(x - b.x, y - b.y) <= stop) return true; const v = Math.min(S.boats, 0.4 + hypot(x - b.x, y - b.y) / 20); b.x += (dx / d) * v; b.y += (dy / d) * v; const a = atan2(dx, dy); let e = a - b.h; while (e > Math.PI) e -= 2 * Math.PI; while (e < -Math.PI) e += 2 * Math.PI; b.h += clamp(e, -0.12, 0.12); return false; };
  const home: [number, number] = [S.base[0] - i * 34, S.base[1]];
  if (b.state === 'empty') { b.load = Math.max(0, b.load - 60 / 3600); if (b.load <= 0) b.state = s.sent ? 'go' : 'home'; return; }
  if (b.state === 'home') { if (s.sent && s.cells.length) b.state = 'go'; return; }
  if (b.load >= S.tank || !s.sent || !s.cells.length) b.state = 'back'; if (b.state === 'back') { if (go(home[0], home[1], 3)) { b.state = b.load > 0.01 ? 'empty' : 'home'; b.h = -Math.PI / 2; } return; }
  const c = s.cells.find((q) => q[2] > 0.0005 && hypot(q[0] * S.cell - other.x, q[1] * S.cell - other.y) > (i ? 70 : 0)) ?? s.cells[0]!; const x = c[0] * S.cell, y = Math.min(-14, c[1] * S.cell); if (!go(x, y, 22)) { b.state = 'go'; if (hypot(x - b.x, y - b.y) > 60) return; } b.state = 'work';
  // What the skimmer takes in depends on the thickness around it.
  if (ctx.time % 10 === i) { let near = 0; const l: Parcel[] = []; for (const p of s.parcels) if (hypot(p.x - b.x, p.y - b.y) < 48) { near += p.v; l.push(p); } const mm = (near / (Math.PI * 48 * 48)) * 1000, q = Math.min(near * 0.12, (S.rate / 360) * clamp(mm / 0.6, 0.004, 1), S.tank - b.load); if (q > 0 && near > 0) { const f = q / near; for (const p of l) p.v *= 1 - f; b.load += q; s.sum.got += q; } }
}
function publish(ctx: Ctx, s: SpillState) {
  const e = s.event || undefined, pt = (id: string, v: number | boolean) => ctx.point(id, v, 'good', e), v = floating(s); pt('OIL.FLOAT', v); pt('OIL.AREA', s.area); pt('OIL.AIR', s.sum.air); pt('OIL.GOT', s.sum.got); pt('OIL.SHORE', s.sum.shore); pt('OIL.SEEN', s.seen > 0 && !s.ended); pt('OIL.REEDS', s.zones.REEDS * 1000); pt('OIL.INTAKE', s.zones.INTAKE * 1000); pt('OIL.BOOMS', s.booms.filter((b) => b.f === 1).length); pt('OIL.ERR', Math.abs(spillError(s)) < 1e-6 ? 0 : spillError(s));
  ctx.set('oil.float', v); ctx.set('oil.seen', s.seen > 0 && !s.ended);
}
const r1 = (n: number) => Math.round(n * 10) / 10, r3 = (n: number) => Math.round(n * 1000) / 1000;
function view(s: SpillState) { return { cells: s.cells.slice(0, 900).map(([x, y, mm]) => [x * S.cell, y * S.cell, mm < 0.01 ? Math.round(mm * 1e5) / 1e5 : r3(mm)] as [number, number, number]), auto: s.auto, sent: s.sent, booms: s.booms.map((b) => ({ ...b, f: r3(b.f) })), boats: s.boats.map((b) => ({ id: b.id, x: r1(b.x), y: r1(b.y), h: r3(b.h), load: r1(b.load), state: b.state })), sum: Object.fromEntries(Object.entries(s.sum).map(([k, v]) => [k, r3(v)])) as SpillState['sum'], floating: r3(floating(s)), zones: Object.fromEntries(Object.entries(s.zones).map(([k, v]) => [k, r3(v)])) as SpillState['zones'], first: s.first, seen: s.seen, area: r1(s.area), ended: s.ended, peak: r1(s.peak), oil: s.parcels[0]?.oil ?? null }; }
export type SpillView = ReturnType<typeof view>;
