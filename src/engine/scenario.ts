import { CATALOGUE } from '@/seed/catalogue';
import { PARAMS } from '@/seed/params';
import { CHOICES, scenarioOf, SYSTEM_OF, type StepDef } from '@/seed/scenarios';
import { nextTurn, type Preset } from './modules/environment';
import type { SecurityState } from './modules/security';
import type { StoryState } from './modules/story';
import type { UpkeepState } from './modules/upkeep';
import type { CallsState } from './marine/types';
import type { TerminalState } from './terminal/types';
import { RESPONSE } from '@/seed/safety';
import type { Command, EngineOptions, EngineState, Json, LoggedCommand, SimEvent, SimTime } from './core/types';

/** What a person chooses before a run. Empty fields keep what the scenario says. */
export interface RunSetup { id: string; seed: number; day?: number; hour?: number; hours?: number; tide?: 'date' | 'spring' | 'neap'; traffic?: number; dens?: number; weather?: Preset; extra?: { type: string; target: string; at: number; severity: number; mute?: string[] }[]; /** orders at a minute after the start, for lessons and shifts */ plan?: { at: number; do: readonly [target: string, action: string, value?: Json] }[]; /** no storms that the seed brings by itself */ calm?: boolean; /** a person answers, not the automatic systems */ hand?: boolean; hidden?: boolean }
export const FREE = 'free', LEARN = 'learn';
const midnight = PARAMS.start - 6 * 3600;
/** Height between the next high and low water, to find springs and neaps. */
export const tideRange = (at: SimTime) => nextTurn(at, true).level - nextTurn(at, false).level;
/** The nearest day, from the chosen one on, with the largest or smallest tide of the coming two weeks. */
export function tideDay(day: number, want: 'spring' | 'neap'): number { let best = day, v = -Infinity; for (let d = day; d < day + 15; d++) { const r = tideRange(midnight + d * 86400 + 43200) * (want === 'spring' ? 1 : -1); if (r > v) { v = r; best = d; } } return best; }

export function setupRun(r: RunSetup): EngineOptions {
  const d = scenarioOf(r.id), day0 = r.day ?? d?.day ?? 0, day = r.tide === 'spring' || r.tide === 'neap' ? tideDay(day0, r.tide) : day0, from = midnight + day * 86400 + Math.round((r.hour ?? d?.hour ?? 6) * 3600), start = from - PARAMS.warmUp, commands: { after: number; cmd: Command }[] = [], faults: string[] = [];
  const add = (at: SimTime, target: string, action: string, value?: Json) => commands.push({ after: Math.max(1, Math.round(at - start)), cmd: { by: 'administrator', target, action, ...(value !== undefined ? { value } : {}), ...(r.hidden && action === 'fault.inject' ? { hidden: true } : {}) } });
  const step = (s: StepDef, mute?: string[]) => { let t = from + s.at * 60; if (s.high) { let h = nextTurn(from + 4 * 3600, true).at; if (h + s.at * 60 < from + 600) h = nextTurn(h + 3600, true).at; t = h + s.at * 60; } if (s.f) { faults.push(`${s.f[0]}|${s.f[1]}`); add(t, s.f[1], 'fault.inject', { type: s.f[0], severity: s.f[2] ?? 1, ...(mute ? { mute } : {}) }); } if (s.clear) add(t, `${s.clear[0]}|${s.clear[1]}`, 'fault.clear'); if (s.do) add(t, s.do[0], s.do[1], s.do[2]); };
  if (r.weather && r.weather !== 'auto') add(from - 1800, 'SEA', 'weather.preset', r.weather); d?.steps.filter((s) => !(r.hand && s.own)).forEach((s) => step(s)); for (const x of r.extra ?? []) step({ at: x.at, f: [x.type, x.target, x.severity] }, x.mute); for (const x of r.plan ?? []) step(x);
  if (r.hand) for (const m of d?.hand ?? ['safety', 'spill', 'security', 'it']) add(from, 'PORT', `${m}.auto`, false);
  commands.sort((a, b) => a.after - b.after); const dens = r.dens ?? d?.dens, traffic = r.traffic ?? d?.traffic;
  return { seed: r.seed, start, scenario: { id: r.id, hours: Math.min(168, Math.max(1, r.hours ?? d?.hours ?? 12)), from, setup: { ...(dens ? { dens } : {}), ...(traffic && traffic !== 1 ? { traffic } : {}), ...(d || r.calm ? { calm: true } : {}) }, faults, commands, ...(r.hand ? { hand: true } : {}) } };
}
/** The same port without the planned faults and weather, for "Compare with normal". */
export const normalOf = (o: EngineOptions): EngineOptions => ({ ...o, scenario: { ...o.scenario!, faults: [], commands: [] } });

/** Orders of a choice, with the ship, crane or event that they mean at this moment. */
export type Order = { target: string; action: string; value?: Json };
/** Targets that begin with $ are looked up when the order is given: the ship at the container berth, the next ship, and so on. */
export function ordersFor(cmds: readonly (readonly [target: string, action: string, value?: Json])[], st: EngineState): Order[] {
  const calls = (st.mod.calls as unknown as CallsState).calls, yard = st.mod.yard as unknown as TerminalState, sec = (st.mod.security as unknown as SecurityState).list.find((e) => !e.end), work = (st.mod.upkeep as unknown as UpkeepState | undefined)?.orders, by = (f: (c: CallsState['calls'][number]) => boolean) => calls.filter(f).sort((a, b) => a.start - b.start)[0]?.id;
  const spot: Record<string, () => string | undefined> = {
    $CT: () => by((c) => c.berth === 'CT' && !!c.moor && c.status === 'working') ?? by((c) => c.berth === 'CT' && !!c.moor), $in: () => by((c) => ['anchor', 'inbound'].includes(c.status) && !c.granted) ?? by((c) => c.status === 'announced'), $next: () => by((c) => c.status === 'announced'),
    $tanker: () => by((c) => c.berth === 'JETTY' && !!c.moor), $dark: () => yard.cranes.find((c) => c.kind === 'sts' && c.state === 'power')?.id, $sec: () => sec?.id, $work: () => work?.find((w) => w.step === 'permit')?.id ?? work?.[0]?.id,
  };
  return cmds.map(([t, action, v]) => { const value = v === '$next' && sec ? RESPONSE[sec.kind][sec.steps.length] : v; return { target: spot[t]?.() ?? t, action, ...(value !== undefined ? { value } : {}) }; });
}
export const ordersOf = (k: string, st: EngineState) => ordersFor(CHOICES[k]?.cmd ?? [], st);

// Debrief ------------------------------------------------------------------------------------------------------------------
export interface Answer { k: string; stage: string; from: SimTime | null; goal: number; at: SimTime | null; state: 'good' | 'late' | 'missed' | 'before' | 'none' }
export interface Debrief { /** events that follow from the planned faults, the first of each kind */ chain: SimEvent[]; systems: { id: string; at: SimTime; n: number }[]; answers: Answer[]; traps: { k: string; at: SimTime }[]; orders: LoggedCommand[]; first: number | null; effects: number }
const alarmSystem = new Map(CATALOGUE.alarms.map((a) => [a.code, a.system])), faultSystem = new Map(CATALOGUE.faults.map((f) => [f.type, f.system]));
export const systemOf = (e: SimEvent): string | undefined => (e.type.startsWith('alarm.') ? alarmSystem.get(String(e.data?.code)) : e.type.startsWith('fault.') ? faultSystem.get(String(e.data?.fault)) : e.type === 'ship.wait' && ['fog', 'wind', 'wave'].includes(String(e.data?.reason)) ? 'vts' : SYSTEM_OF[e.type.split('.')[0]!]);
const DULL = new Set(['sim.stage', 'sim.over', 'sim.start', 'tide.high', 'tide.low', 'command', 'alarm.off']);

/** Explains a run: the chain from the first fault to the last effect, and what a person did about it. */
export function debrief(events: SimEvent[], commands: LoggedCommand[], s: StoryState, options: EngineOptions): Debrief {
  const from = s.marks[0]?.at ?? s.from, until = s.over || Infinity, planned = new Set((options.scenario?.commands ?? []).map((c) => c.cmd.action + '|' + c.cmd.target)), tree = new Set<number>(), chain: SimEvent[] = [], kinds = new Set<string>(), sys = new Map<string, { at: SimTime; n: number }>(); let effects = 0;
  for (const e of events) {
    if (e.at < from - 3600) continue; const root = (e.type === 'command' && e.data?.by === 'administrator' && planned.has(`${String(e.data.action)}|${e.asset}`)) || (e.type === 'fault.start' && !!options.scenario?.faults.includes(`${String(e.data?.fault)}|${e.asset}`));
    if (!root && !(e.cause !== undefined && tree.has(e.cause))) continue; tree.add(e.id); if (e.at > until || DULL.has(e.type)) continue; effects++; const y = systemOf(e); if (y) { const q = sys.get(y); if (q) q.n++; else sys.set(y, { at: e.at, n: 1 }); }
    const key = e.type + '|' + (e.type === 'alarm.on' ? String(e.data?.code) : e.type === 'ship.wait' ? String(e.data?.reason) : e.type === 'fault.start' || e.type === 'fault.cleared' ? String(e.data?.fault) + e.asset : e.type === 'inc.act' || e.type === 'inc.proof' ? 'x' : e.type.startsWith('it.') ? e.asset : ''); if (!kinds.has(key)) { kinds.add(key); chain.push(e); }
  }
  const orders = commands.filter((c) => c.at >= from && c.at <= until && c.action !== 'story.end' && !c.action.startsWith('drive.')), d = scenarioOf(s.id), stage = (k: string) => s.marks.find((m) => m.k === k)?.at ?? null;
  const match = (k: string, c: LoggedCommand) => { const o = CHOICES[k]; if (!o) return false; const [t, a, v] = o.cmd.at(-1)!; return (c.action === a && (t.startsWith('$') || t === c.target) && (v === undefined || typeof v === 'object' || v === '$next' || c.value === v)) || !!o.same?.includes(c.action); };
  const answers = (d?.picks ?? []).map(([k, at, min]): Answer => { const t = stage(at), hit = orders.find((c) => match(k, c) && (t === null || c.at >= t)), early = orders.find((c) => match(k, c)); return { k, stage: at, from: t, goal: min, at: (hit ?? early)?.at ?? null, state: hit && t !== null ? (hit.at - t <= min * 60 ? 'good' : 'late') : early ? 'before' : t === null ? 'none' : 'missed' }; });
  const traps = (d?.traps ?? []).flatMap((k) => { const c = orders.find((q) => match(k, q)); return c ? [{ k, at: c.at }] : []; }), t0 = s.marks[1]?.at; const f = t0 === undefined ? undefined : orders.find((c) => c.at >= t0);
  return { chain, systems: [...sys].map(([id, q]) => ({ id, ...q })).sort((a, b) => a.at - b.at), answers, traps, orders, first: f && t0 !== undefined ? f.at - t0 : null, effects };
}
