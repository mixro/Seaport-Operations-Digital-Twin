import { create } from 'zustand';
import type { Command, CommandResult, EngineOptions, Json, Reading, SimEvent, Snapshot } from '@/engine/core/types';
import type { SavedSession } from '@/engine/core/recorder';
import type { BoxFilter, Cmd, NormalRun, RunControl, TwinSource } from '@/source/TwinSource';
import { createSimulatedSource } from '@/source/SimulatedSource';
import { t } from '@/i18n';
import { usePrefs } from './prefs';

interface TwinStore { snap: Snapshot | null; events: SimEvent[]; /** settings of the present run */ options: EngineOptions | null; toast: { key: string; vars?: Record<string, string | number>; bad: boolean; n: number } | null }
export const useTwin = create<TwinStore>(() => ({ snap: null, events: [], options: null, toast: null }));

let source: TwinSource | null = null;
export function connect() {
  if (source) return;
  source = createSimulatedSource();
  source.subscribe((snap) => useTwin.setState((s) => ({
    snap, options: snap.options ?? s.options,
    events: snap.full ? snap.events : snap.events.length ? [...s.events, ...snap.events].slice(-4000) : s.events,
  })));
}
const src = () => { connect(); return source!; };
let toastN = 0;
export const say = (key: string, vars?: Record<string, string | number>, bad = false) => useTwin.setState({ toast: { key, vars, bad, n: ++toastN } });

export async function command(target: string, action: string, value?: Json, extra?: Partial<Command>): Promise<CommandResult> {
  const r = await src().command({ by: usePrefs.getState().role, target, action, value, ...extra });
  if (!r.ok) say(r.reason, r.blockedBy?.length ? { ...r.vars, missing: r.blockedBy.map((k) => t(k)).join(', ') } : r.vars, true);
  return r;
}
/** Lever positions: sent often, and a refusal is not worth a message. */
export const quiet = (target: string, action: string, value: Json) => src().command({ by: usePrefs.getState().role, target, action, value });
export const control = (c: RunControl) => src().control(c);
export const trend = (ids: string[], from: number, to: number) => src().trend(ids, from, to);
export const eventsBetween = (from: number, to: number) => src().events(from, to);
export const startRun = (o: EngineOptions) => src().start(o);
export const allBoxes = () => src().boxes();
export const findBoxes = (f: BoxFilter) => src().find(f);
export const shipCells = (call: string) => src().cells(call);
/** Simulated time at this exact moment, between two snapshots. */
export function simNow(): number {
  const s = useTwin.getState().snap; if (!s) return 0;
  if (!s.running || s.seeking !== null) return s.time;
  const rate = s.achieved > 0 ? Math.min(s.speed, Math.max(1, s.achieved)) : s.speed;
  return s.time + Math.min(0.6, Math.max(0, (performance.timeOrigin + performance.now() - s.wall) / 1000)) * rate;
}
export const order = async (k: string): Promise<CommandResult> => { const r = await src().order(k, usePrefs.getState().role); if (r.ok) say('sim.sent', { what: t(`pick.${k}.t`) }); else say(r.reason, r.vars, true); return r; };
export const act = async (cmds: Cmd[], loud = true): Promise<CommandResult> => { const r = await src().act(cmds, 'administrator'); if (!r.ok && loud) say(r.reason, r.vars, true); return r; };
export const whyOf = (key: string) => src().why(key);
export const debriefNow = () => src().debrief();
export const normalRun = (o: EngineOptions, on: (n: NormalRun) => void) => src().normal(o, on);
export const saveRun = () => src().save();
export const loadRun = (s: SavedSession) => src().load(s);

export const usePoint = (id: string): Reading | undefined => {
  const v = useTwin((s) => s.snap?.points[id]?.v), q = useTwin((s) => s.snap?.points[id]?.q), at = useTwin((s) => s.snap?.points[id]?.at);
  return v === undefined ? undefined : { v, q: q!, at: at! };
};
export const useNum = (id: string, d = 0) => { const v = useTwin((s) => s.snap?.points[id]?.v); return typeof v === 'number' ? v : d; };
export const useView = <T>(id: string) => useTwin((s) => s.snap?.views[id]) as T | undefined;
