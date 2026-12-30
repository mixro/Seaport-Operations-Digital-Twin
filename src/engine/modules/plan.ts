import { clamp, sin, TAU } from '../core/math';
import { refuse, type Ctx, type Module } from '../core/module';
import type { SimTime, Upcoming } from '../core/types';
import { PLAN, WAVE as T, type PlanItem } from '@/seed/safety';
import { PARAMS as P } from '@/seed/params';
import type { EnvState } from './environment';

/** Storm plan and tsunami plan: what must be ready, when, and what goes wrong when it is not. */
export interface PlanState { auto: boolean; state: 'calm' | 'prepare' | 'storm' | 'after'; at: SimTime; /** expected top of the storm */ due: SimTime; wind: number; items: Record<PlanItem, { want: boolean; f: number; at: SimTime }>; hit: { what: string; n: number }[]; checked: number; best: number; event: number; peak: number; last: { at: SimTime; ready: number; peak: number; hit: { what: string; n: number }[] } | null;
  wave: { state: 'none' | 'warned' | 'waves' | 'clear'; at: SimTime; due: SimTime; done: Partial<Record<(typeof T.need)[number], number>>; want: Partial<Record<(typeof T.need)[number], boolean>>; h: number; event: number; top: number; seen: number } }
const MIN: Record<(typeof T.need)[number], number> = { stop: 8, crews: 18, ships: 40, gates: 12, ground: 30 };
const fresh = () => Object.fromEntries(PLAN.map((p) => [p.id, { want: false, f: 0, at: 0 }])) as PlanState['items'];
export const stormAhead = (ctx: Ctx): { at: SimTime; wind: number } | null => { const e = ctx.peek<EnvState>('weather'); if (!e) return null; if (e.preset === 'storm' || e.preset === 'squall') return { at: ctx.time, wind: 26 }; if (e.preset !== 'auto') return null; const q = e.storms.filter((x) => x.at + x.half * 1.2 > ctx.time && x.wind > P.limits.craneStop).sort((a, b) => a.at - b.at)[0]; return q ? { at: q.at - q.half * 0.8 + q.bias * 1800, wind: q.wind } : null; };

export const plan: Module<PlanState> = {
  id: 'plan', period: 10,
  create: () => ({ auto: true, state: 'calm', at: 0, due: 0, wind: 0, items: fresh(), hit: [], checked: 0, best: 0, event: 0, peak: 0, last: null, wave: { state: 'none', at: 0, due: 0, done: {}, want: {}, h: 0, event: 0, top: 0, seen: 0 } }),
  step(ctx, s, dt) { storm(ctx, s, dt); wave(ctx, s, dt); publish(ctx, s); },
  commands: {
    auto(_c, s, cmd, event) { s.auto = cmd.value === true; event(); },
    item(ctx, s, cmd, event) { const [id, on] = [String(cmd.target).toLowerCase().replace('plan-', '') as PlanItem, cmd.value === true], q = s.items[id]; if (!q) return refuse('refuse.unknown', { action: cmd.target }); if (s.state === 'storm' && on && q.f === 0 && (id === 'cranes' || id === 'stacks' || id === 'lines') && ctx.num('env.gust') > 24) return refuse('refuse.planLate'); q.want = on; if (on && !q.at) q.at = ctx.time; event(); },
    wave(_c, s, cmd, event) { const k = String(cmd.value) as (typeof T.need)[number]; if (s.wave.state !== 'warned') return refuse('refuse.noWave'); if (!T.need.includes(k)) return refuse('refuse.unknown', { action: k }); if (s.wave.want[k]) return refuse('refuse.doneAlready'); s.wave.want[k] = true; event(); },
    inspect(ctx, s, _cmd, event) { if (s.state !== 'after') return refuse('refuse.noStorm'); s.checked = Math.max(s.checked, 0.01); event(); void ctx; },
  },
  upcoming(ctx, s): Upcoming[] { const n = stormAhead(ctx), out: Upcoming[] = []; if (n && n.at > ctx.time && n.at < ctx.time + 36 * 3600) out.push({ at: Math.round(n.at), kind: 'storm', asset: 'SEA', label: `${Math.round(n.wind)} m/s` }); if (s.wave.state === 'warned') out.push({ at: Math.round(s.wave.due), kind: 'wave', asset: 'SEA', label: '' }); return out; },
  view: (ctx, s) => { const n = stormAhead(ctx); return { auto: s.auto, state: s.state, due: s.state === 'calm' ? (n?.at ?? 0) : s.due, wind: Math.round(n?.wind ?? s.wind), items: s.items, hit: s.hit, checked: s.checked, ready: ready(s), peak: Math.round(s.peak), last: s.last, wave: { ...s.wave, h: Math.round(s.wave.h * 100) / 100 } }; },
};
const ready = (s: PlanState) => PLAN.reduce((a, p) => a + s.items[p.id].f, 0) / PLAN.length;
function storm(ctx: Ctx, s: PlanState, dt: number) {
  const next = stormAhead(ctx), gust = ctx.num('env.gust'), now = ctx.time, cause = ctx.causeOf('env.cause');
  if (s.state === 'calm') { if (next && next.at - now < PLAN[0].h * 3600 && (next.at > now - 600 || gust > P.limits.craneStop)) { s.state = 'prepare'; s.at = now; s.due = next.at; s.wind = next.wind; s.items = fresh(); s.hit = []; s.peak = 0; s.event = ctx.emit('storm.plan', 'SEA', { h: Math.max(0, Math.round((next.at - now) / 3600)) }, cause); } }
  else if (s.state === 'prepare') { /* a storm that came weaker than the forecast is over: the cranes go back to work before the next one */ const other = !!next && next.at - s.due > 3 * 3600; if (next && !other) { s.due = next.at; s.wind = next.wind; } if (gust > 20) { s.state = 'storm'; s.at = now; ctx.emit('storm.here', 'SEA', { ready: Math.round(ready(s) * 100) }, s.event); } else if (!next || other || next.at - now > 30 * 3600) { s.state = 'after'; s.at = now; s.checked = 0; } }
  else if (s.state === 'storm') { s.peak = Math.max(s.peak, gust); if (gust < 14 && now - s.at > 1800) { s.state = 'after'; s.at = now; s.checked = 0; ctx.emit('storm.over', 'SEA', { v: Math.round(s.peak) }, s.event); } }
  else { if (s.auto || s.checked) s.checked += dt / 2700; for (const p of PLAN) s.items[p.id].want = false; if (s.checked >= 1) { s.state = 'calm'; s.last = { at: now, ready: s.best, peak: Math.round(s.peak), hit: s.hit }; ctx.emit('storm.end', 'SEA', { n: s.hit.reduce((a, h) => a + h.n, 0) }, s.event); s.items = fresh(); s.checked = 0; s.best = 0; } }
  const left = (s.due - now) / 3600; for (const p of PLAN) { const q = s.items[p.id]; if (s.auto && (s.state === 'prepare' || (s.state === 'storm' && now - s.at < 1800)) && left < p.h && !q.want) { q.want = true; q.at = now; } const can = gust < 24 || !['cranes', 'stacks', 'lines'].includes(p.id); if (q.want && can) q.f = Math.min(1, q.f + dt / (p.min * 60)); else if (!q.want) q.f = Math.max(0, q.f - dt / 1800); } if (s.state === 'prepare' || s.state === 'storm') s.best = Math.max(s.best, Math.round(ready(s) * 100) / 100);
  // Without preparation the storm does damage.
  if (s.state === 'storm' && now % 600 === 0 && gust > 20) { const r = ctx.rng('plan'), over = (gust - 20) / 10, no = (id: PlanItem) => 1 - s.items[id].f, add = (what: string, n: number, p: number) => { if (!r.chance(p)) return; const h = s.hit.find((q) => q.what === what); if (h) h.n += n; else s.hit.push({ what, n }); ctx.emit('storm.hit', 'YARD', { what, n }, s.event); }; add('stacks', r.int(1, 4), over * 0.5 * no('stacks')); add('cranes', 1, over * 0.05 * no('cranes')); add('lines', r.int(1, 2), over * 0.4 * no('lines')); add('people', 1, over * 0.02 * no('people')); }
}
function wave(ctx: Ctx, s: PlanState, dt: number) {
  const w = s.wave, now = ctx.time, f = ctx.fault('wave.warn', 'SEA'); if (f && w.state === 'none') { w.state = 'warned'; w.at = now; w.due = now + T.lead; w.h = 0; w.done = {}; w.want = {}; w.top = 0; w.seen = 0; w.event = ctx.emit('wave.warn', 'SEA', { min: Math.round(T.lead / 60) }, ctx.faultEvent('wave.warn', 'SEA')); }
  if (w.state === 'none') return; if (s.auto && w.state === 'warned') T.need.forEach((k, i) => { if (now - w.at > 60 + i * 45) w.want[k] = true; }); for (const k of T.need) if (w.want[k] && (w.state === 'warned' || w.state === 'waves')) w.done[k] = Math.min(1, (w.done[k] ?? 0) + dt / (MIN[k] * 60));
  if (w.state === 'warned' && now >= w.due) { w.state = 'waves'; ctx.emit('wave.here', 'SEA', { ready: Math.round((T.need.reduce((a, k) => a + (w.done[k] ?? 0), 0) / T.need.length) * 100) }, w.event); }
  if (w.state === 'waves') { const t = now - w.due, n = t / T.period; w.h = n < T.waves ? T.height * f * sin(n * TAU + 0.0001) * clamp(n * 3, 0, 1) * (n < 1 ? -0.7 : n < 2 ? -1 : -1.15 + 0.35 * (n - 2)) : w.h * 0.9; w.top = Math.max(w.top, w.h); if (n > T.waves + 0.4) { w.state = 'clear'; w.at = now; w.h = 0; ctx.emit('wave.clear', 'SEA', { m: Math.round(w.top * 10) / 10 }, w.event); } }
  if (w.state === 'clear' && now - w.at > 1800) { for (const k of T.need) w.want[k] = false; if (!f) { w.state = 'none'; w.h = 0; } }
}
function publish(ctx: Ctx, s: PlanState) {
  const w = s.wave, i = s.items, warn = w.state === 'warned' || w.state === 'waves', ev = warn ? w.event : s.event || undefined, set = (k: string, v: boolean | number) => { if (ctx.get(k) !== v) ctx.set(k, v, v ? ev : undefined); };
  ctx.point('PLAN.STATE', 'plan.' + (w.state === 'warned' || w.state === 'waves' ? w.state : s.state === 'prepare' && s.due - ctx.time < 43200 ? 'near' : s.state), 'good', ev); ctx.point('PLAN.READY', (warn ? T.need.reduce((a, k) => a + (w.done[k] ?? 0), 0) / T.need.length : ready(s)) * 100, 'good', ev); ctx.point('PLAN.HIT', s.hit.reduce((a, h) => a + h.n, 0), 'good', ev); ctx.point('PLAN.WAVE', warn, 'good', ev);
  set('plan.cranes', (i.cranes.want && s.state !== 'calm') || warn); set('plan.stacks', i.stacks.f > 0.5); set('plan.drains', i.drains.f > 0.9); set('plan.lines', i.lines.f > 0.9 || (w.done.ships ?? 0) >= 1); set('plan.ships', i.ships.want || warn); set('plan.people', (i.people.want && i.people.f > 0.5) || !!w.want.crews); set('env.wave', w.h);
}
