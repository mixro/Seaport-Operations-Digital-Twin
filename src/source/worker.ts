/// <reference lib="webworker" />
import { createSession } from '@/engine';
import { PARAMS } from '@/seed/params';
import type { Session, SavedSession } from '@/engine/core/recorder';
import type { Command, CommandResult, SimEvent, Snapshot } from '@/engine/core/types';
import type { Box, Place, YardState } from '@/engine/modules/yard';
import type { DriveState } from '@/engine/modules/drive';
import { debrief, ordersFor, ordersOf, type Order } from '@/engine/scenario';
import type { StoryState } from '@/engine/modules/story';
import type { BoxFilter, Call, Reply, RunControl } from './TwinSource';

const post = (m: Reply) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m);
const TICK = 40, BUDGET = 32, SNAP = 200;
let session: Session, running = true, speed = 1, goal: number | null = null, hunt = false, guided = false, staging = false, seen = 0, over = false;
let owed = 0, last = performance.now(), lastSnap = 0, sentEvent = 0, full = true, achieved = 0, doneSteps = 0, meter = performance.now();

const yardOf = () => session.engine.state.mod.yard as unknown as YardState;
/** The student at a hands-on station can do something now. */
const called = () => { const d = session.engine.state.mod.drive as unknown as DriveState; return d.phase === 'idle' || d.phase === 'done' || (d.phase === 'live' && (d.station === 'ship' || (d.station === 'vts' ? d.asks.some((a) => !a.done) : d.active))); };
/** The scenario: a run stops by itself when it is over, and in guided mode at each stage. */
const storyOf = () => session.engine.state.mod.story as unknown as StoryState | undefined;
const settle = () => { const s = storyOf(); seen = s?.marks.length ?? 0; over = !!s?.over; staging = false; };
/** One second of the port. True when a scenario wants to stop here. */
function step(): boolean {
  session.step(); const s = storyOf(); if (!s?.id || (s.marks.length === seen && !!s.over === over)) return false;
  const stop = (s.over && !over) || (s.marks.length > seen && s.marks.at(-1)!.k !== 'start' && (guided || staging)); seen = s.marks.length; over = !!s.over; if (!stop) return false; running = false; goal = null; owed = 0; staging = false; hunt = false; return true;
}
/** The place of each container as the app knows it. The engine writes a new place as a new list, so comparing them is quick. */
const known = new Map<number, Place>();
function cargo(all: boolean): Snapshot['cargo'] {
  const boxes = yardOf().boxes, put: Box[] = [], gone: number[] = []; let n = 0; if (all) known.clear();
  for (const id in boxes) { const b = boxes[id]!; n++; if (known.get(b.id) !== b.at) { known.set(b.id, b.at); if (!all) put.push(b); } }
  if (known.size !== n) for (const id of known.keys()) if (!boxes[id]) { known.delete(id); gone.push(id); }
  return { put, gone };
}
function findBoxes(f: BoxFilter): Box[] {
  const all = yardOf().boxes; if (f.ids) return f.ids.flatMap((i) => all[i] ?? []); const out: Box[] = [], max = f.max ?? 400;
  for (const id in all) { const b = all[id]!; if (f.block !== undefined ? b.at[0] === 'yard' && b.at[1] === f.block : f.ship !== undefined ? b.at[0] === 'ship' && b.at[1] === f.ship && b.at[2] === f.bay : f.digits !== undefined ? id.includes(f.digits) : f.want === 'held' ? b.cus === 'hold' : f.want === 'noWeight' ? !b.vgm : f.want === 'reefer' ? b.type === 'reefer' && b.at[0] === 'yard' : f.want === 'dg' && b.type === 'dg' && b.at[0] === 'yard') { out.push(b); if (out.length >= max) break; } }
  return out;
}
function begin(s: Session) { session = s; owed = 0; goal = null; hunt = false; full = true; settle(); }
function snap(now = performance.now()) {
  const e = session.engine, st = e.state;
  const fresh = full ? e.events.slice(-1500) : e.events.filter((_, i, a) => i >= a.length - 400 && a[i]!.id > sentEvent);
  sentEvent = st.nextEvent - 1;
  const s: Snapshot = {
    time: st.time, seed: st.seed, running, speed, achieved, seeking: goal, waiting: hunt, wall: performance.timeOrigin + now,
    points: st.points, alarms: st.alarms, loops: st.loops, faults: st.faults, events: fresh, full,
    upcoming: e.upcoming(), views: e.views(), history: { from: session.earliest, to: st.time }, cargo: cargo(full), guided, staging, replaying: session.replaying, ...(full ? { options: session.options } : {}),
  };
  full = false; lastSnap = now; post({ snap: s });
}
function tick() {
  const now = performance.now(), wall = Math.min(0.5, (now - last) / 1000);
  last = now;
  if (goal !== null) {
    while (session.engine.state.time < goal && !(hunt && called()) && performance.now() - now < BUDGET * 2) { doneSteps++; if (step()) { snap(); break; } }
    if (goal === null) { /* stopped at a stage */ } else if (hunt && called()) { hunt = false; speed = 1; running = true; goal = null; owed = 0; snap(); } else if (session.engine.state.time >= goal) { hunt = false; goal = null; snap(); }
  } else if (running) {
    owed += wall * speed;
    while (owed >= 1 && performance.now() - now < BUDGET) { owed--; doneSteps++; if (step()) { snap(); break; } }
    if (owed > speed) owed = speed; // a slow computer runs slower, it never skips steps
  }
  if (now - meter > 1000) { achieved = doneSteps / ((now - meter) / 1000); doneSteps = 0; meter = now; }
  if (now - lastSnap >= SNAP && (running || goal !== null)) snap(now);
  setTimeout(tick, goal !== null ? 0 : TICK);
}
function control(c: RunControl) {
  if (c.running !== undefined) { running = c.running; goal = null; owed = 0; }
  if (c.speed !== undefined) { speed = Math.max(0.1, Math.min(300, c.speed)); owed = Math.min(owed, 1); }
  if (c.step) { running = false; for (let i = 0; i < c.step; i++) if (step()) break; }
  if (c.seek) { hunt = true; goal = session.engine.state.time + 5 * 86400; }
  if (c.running !== undefined || c.skipTo || c.rewind) { hunt = false; staging = false; } if (c.guided !== undefined) guided = c.guided; if (c.stage) { const s = storyOf(); if (s?.id && !s.over) { goal = s.until + 60; staging = true; } } if (c.skipTo) goal = c.skipTo.at ?? session.engine.upcoming().find((u) => !c.skipTo!.kind || u.kind === c.skipTo!.kind)?.at ?? null;
  if (c.rewind) { session.rewind(c.rewind.to, c.rewind.keep); running = false; full = true; owed = 0; goal = null; settle(); }
  snap();
}
function give(list: Order[], by: Command['by']): CommandResult { let last: CommandResult = { ok: false, reason: 'refuse.noScenario' }; for (const o of list) { const r = session.command({ by, ...o }); if (r.ok || !last.ok) last = r; } snap(); return last; }
/** From the last known cause of a reading or a machine back to the first cause. */
function chain(key: string): SimEvent[] {
  const { events, state } = session.engine, find = (id?: number) => { if (!id) return undefined; let lo = 0, hi = events.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1, d = events[m]!.id - id; if (!d) return events[m]; if (d < 0) lo = m + 1; else hi = m - 1; } return undefined; };
  const out: SimEvent[] = []; let e = find(state.causes[key]) ?? find(state.faults.find((f) => f.target === key)?.event); while (e && out.length < 12) { out.push(e); e = find(e.cause); } return out;
}
function call(m: Call): unknown {
  switch (m.fn) {
    case 'command': { const r = session.command(m.args[0]); snap(); return r; }
    case 'control': return control(m.args[0]);
    case 'trend': return session.trends.query(...m.args);
    case 'events': return session.engine.events.filter((e) => e.at >= m.args[0] && e.at <= m.args[1]).slice(-5000);
    case 'boxes': return Object.values(yardOf().boxes);
    case 'find': return findBoxes(m.args[0]);
    case 'cells': { const w = yardOf().ships[m.args[0]]; return w ? Int32Array.from(w.cells) : null; }
    case 'start': begin(createSession(m.args[0])); session.engine.runTo(m.args[0].scenario?.from ?? PARAMS.start); settle(); running = true; snap(); return;
    case 'order': return give(ordersOf(m.args[0], session.engine.state), m.args[1]);
    case 'act': return give(ordersFor(m.args[0], session.engine.state), m.args[1]);
    case 'why': return chain(m.args[0]);
    case 'debrief': { const s = storyOf(); return s?.id ? debrief(session.engine.events, session.engine.commands, s, session.options) : null; }
    case 'save': return session.save();
    case 'load': { const s = m.args[0] as SavedSession; if (s.format !== 'meridian-session' || s.version !== 1) throw new Error('format'); begin(createSession(s.options, s)); running = false; snap(); }
  }
}
self.onmessage = (ev: MessageEvent<Call>) => {
  const m = ev.data;
  try { post({ id: m.id, ok: true, value: call(m) }); } catch (e) { post({ id: m.id, ok: false, error: e instanceof Error ? e.message : String(e) }); }
};
begin(createSession({ seed: 2027 }));
session!.engine.runTo(PARAMS.start);
snap();
tick();
