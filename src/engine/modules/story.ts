import type { Ctx, Module } from '../core/module';
import type { SimEvent, SimTime } from '../core/types';
import type { CallsState } from '../marine/types';
import type { TerminalState } from '../terminal/types';
import { FIGURES, PRICE, SAFETY_EVENTS, scenarioOf, type Cond, type FigureId, type StageDef } from '@/seed/scenarios';
import { co2Of, kwhOf, type EnergyState } from './energy';
import type { DredgeState } from './dredge';
import type { SafetyState } from './safety';
import type { UpkeepState } from './upkeep';

/** Follows a scenario: which stage the port has reached, and the key figures since the start. It changes nothing in the port. */
export interface StoryState { id: string; from: SimTime; until: SimTime; seen: number; marks: { k: string; at: SimTime; event: number }[]; over: SimTime; ended: boolean; acc: { mwh: number; co2: number; cost: number }; last: { mwh: number; co2: number; cost: number }; events: number; broken: number; /** cold containers that are too warm now, and all that ever were */ hot: number; spoilt: number; base: Partial<Record<FigureId, number>>; now: Record<FigureId, number>; rows: number[][] }
export const STORY_EVERY = 600;
const zero = () => ({ mwh: 0, co2: 0, cost: 0 }), none = () => Object.fromEntries(FIGURES.map((f) => [f.id, 0])) as Record<FigureId, number>;
/** Every scenario begins with its first planned event and ends with the end of the run. A free run marks each planned fault. */
export function stagesOf(id: string): StageDef[] { return [{ k: 'start', on: [] }, ...(scenarioOf(id)?.stages ?? [])]; }

export const story: Module<StoryState> = {
  id: 'story', period: 10,
  create: (ctx) => { const s = ctx.scenario; return { id: s?.id ?? '', from: s?.from ?? ctx.time, until: s ? s.from + s.hours * 3600 : 0, seen: 0, marks: [], over: 0, ended: false, acc: zero(), last: zero(), events: 0, broken: 0, hot: 0, spoilt: 0, base: {}, now: none(), rows: [] }; },
  step(ctx, s) {
    if (!s.id || ctx.time < s.from) return; const now = ctx.time, news = ctx.eventsAfter(s.seen); s.seen = news.at(-1)?.id ?? s.seen; if (s.over) return; // the port goes on, the result stays
    if (!s.marks.length) { s.marks.push({ k: 'start', at: now, event: 0 }); s.last = daily(ctx); s.base = raw(ctx, s); s.rows = [[0, ...FIGURES.map(() => 0)]]; return; }
    for (const e of news) { if (SAFETY_EVENTS.has(e.type)) s.events++; s.broken += lost(e); }
    if (now % 60 === 0) { const d = daily(ctx); for (const k of ['mwh', 'co2', 'cost'] as const) { s.acc[k] += d[k] >= s.last[k] ? d[k] - s.last[k] : d[k]; } s.last = d; } // the daily counters start again at midnight
    for (const d of scenarioOf(s.id)?.stages ?? []) { if (s.marks.some((m) => m.k === d.k)) continue; const a = d.after ? s.marks.find((m) => m.k === d.after) : s.marks[0]; if (!a) continue; const hit = find(ctx, d.on, news.filter((e) => e.at >= a.at && e.id > a.event), d.after ? a.at : 0); if (hit !== undefined) { s.marks.push({ k: d.k, at: now, event: hit }); ctx.emit('sim.stage', 'PORT', { stage: d.k, id: s.id }, hit || undefined); } }
    if (now % 60 && now < s.until) return; const r = raw(ctx, s); for (const f of FIGURES) s.now[f.id] = Math.round((r[f.id]! - (s.base[f.id] ?? 0)) * 100) / 100; const t = now - s.marks[0]!.at; if (t - (s.rows.at(-1)?.[0] ?? 0) * 60 >= STORY_EVERY && s.rows.length < 900) s.rows.push([Math.round(t / 60), ...FIGURES.map((f) => s.now[f.id])]);
    if (!s.over && now >= s.until) finish(ctx, s, false);
  },
  commands: { end(ctx, s, _cmd, event) { if (s.over || !s.marks.length) return { ok: false, reason: 'refuse.noScenario' }; event(); finish(ctx, s, true); } },
  view: (_ctx, s) => s.id ? { id: s.id, from: s.from, until: s.until, marks: s.marks, over: s.over, ended: s.ended, now: s.now, rows: s.rows } : null,
};
export type StoryView = Pick<StoryState, 'id' | 'from' | 'until' | 'marks' | 'over' | 'ended' | 'now' | 'rows'>;
function finish(ctx: Ctx, s: StoryState, hand: boolean) { s.over = ctx.time; s.ended = hand; const row = [Math.round((ctx.time - s.marks[0]!.at) / 60), ...FIGURES.map((f) => s.now[f.id])]; if (s.rows.at(-1)?.[0] !== row[0]) s.rows.push(row); ctx.emit('sim.over', 'PORT', { id: s.id }); }
/** The event that fulfils a condition, 0 when a reading does it, or undefined. */
function find(ctx: Ctx, on: Cond[], news: SimEvent[], since: SimTime): number | undefined {
  for (const c of on) {
    if ('e' in c) { const e = news.find((q) => q.type === c.e && (!c.a || q.asset === c.a) && (!c.d || Object.entries(c.d).every(([k, v]) => q.data?.[k] === v))); if (e) return e.id; }
    else { if (since && ctx.time - since < 60) continue; const v = ctx.reading(c.p); if (c.is !== undefined ? v === c.is : typeof v === 'number' && ((c.gt !== undefined && v > c.gt) || (c.lt !== undefined && v < c.lt))) return ctx.causeOf(c.p) ?? 0; }
  } return undefined;
}
const daily = (ctx: Ctx) => { const e = ctx.peek<EnergyState>('energy')?.now; return e ? { mwh: kwhOf(e) / 1000, co2: (co2Of(e) + Object.values(e.ship).reduce((a, x) => a + x, 0)) / 1000, cost: e.cost } : zero(); };
/** Things that an event damages: containers and cars. */
const lost = (e: SimEvent) => (e.type === 'stack.fall' || (e.type === 'storm.hit' && e.data?.what === 'stacks') ? Number(e.data?.n ?? 0) : e.type === 'car.damage' ? 1 : 0);
function raw(ctx: Ctx, s: StoryState): Record<FigureId, number> {
  const c = ctx.peek<CallsState>('calls'), y = ctx.peek<TerminalState>('yard'), f = ctx.peek<SafetyState>('safety'), u = ctx.peek<UpkeepState>('upkeep'), d = ctx.peek<DredgeState>('dredge'), sum = (o: Partial<Record<string, number>>) => Object.values(o).reduce<number>((a, x) => a + (x ?? 0), 0);
  const wait = ((c ? sum(c.log.waited) + c.calls.reduce((a, q) => a + (q.status === 'departed' ? 0 : sum(q.waited)), 0) : 0)) / 3600; let hot = 0; if (y) for (const id in y.boxes) if (y.boxes[id]!.hot) hot++; s.spoilt += Math.max(0, hot - s.hot); s.hot = hot;
  const burnt = f ? f.list.reduce((a, q) => a + (q.kind === 'shipFire' ? Math.ceil(q.most * 45) : q.kind === 'shedFire' ? Math.ceil(q.most * 60) : q.kind === 'carFire' ? 1 + Math.floor(q.most * 9) : q.kind === 'crane' || q.kind === 'dg' ? 1 : 0), 0) : 0, damage = s.broken + s.spoilt + burnt;
  return { wait, moves: y?.log.quay ?? 0, trucks: y ? y.log.inTruck + y.log.outTruck : 0, damage, mwh: s.acc.mwh, co2: s.acc.co2, events: s.events, cost: s.acc.cost + (u?.cost ?? 0) + (d?.sum.cost ?? 0) + wait * PRICE.shipHour + damage * PRICE.item + s.events * PRICE.event };
}
