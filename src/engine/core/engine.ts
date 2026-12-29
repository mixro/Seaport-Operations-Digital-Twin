import { clamp } from './math';
import { Rng, seedStream } from './rng';
import type { Ctx, Module } from './module';
import { refuse } from './module';
import { stepAlarms, freshAlarm } from './alarms';
import type { AlarmDef, Command, CommandResult, EngineOptions, EngineState, FaultDef, Json, LoggedCommand, LoopDef, PointDef, Role, ScheduledItem, SimEvent, Upcoming, Value } from './types';

export interface Catalogue {
  start: number; localOffset: number;
  points: PointDef[]; alarms: AlarmDef[]; loops: LoopDef[]; faults: FaultDef[];
  roles: Record<Role, string[]>;
}
const allowed = (patterns: string[], action: string) => patterns.some((p) => p === '*' || p === action || (p.endsWith('.*') && action.startsWith(p.slice(0, -1))));

/**
 * The deterministic core. It only knows whole seconds of simulated time. The order inside a step
 * is fixed: due items, modules, shared values published together, alarms.
 */
/** Positions of levers come many times in a minute. They are kept for replay, not in the event log. */
const QUIET = new Set(['drive.sticks', 'drive.helm']);
export class Engine {
  state: EngineState;
  events: SimEvent[] = [];
  commands: LoggedCommand[] = [];
  onStep?: (e: Engine) => void;
  readonly points: Map<string, PointDef>;
  readonly loops: Map<string, LoopDef>;
  private pending = new Map<string, Value>();
  private rngs = new Map<string, Rng>();
  private faultIndex = new Map<string, EngineState['faults'][number]>();
  readonly ctx: Ctx;

  constructor(readonly cat: Catalogue, readonly modules: Module[], readonly options: EngineOptions, from?: { state: EngineState; events: SimEvent[]; commands: LoggedCommand[] }) {
    this.points = new Map(cat.points.map((p) => [p.id, p]));
    this.loops = new Map(cat.loops.map((l) => [l.id, l]));
    this.state = {
      v: 1, seed: options.seed, time: options.start ?? cat.start, steps: 0, rng: {}, bus: {}, points: {}, alarms: {}, loops: {},
      faults: [], queue: [], causes: {}, nextEvent: 1, nextSeq: 1, mod: {},
    };
    this.ctx = this.makeCtx();
    if (from) { this.restore(from.state); this.events = from.events; this.commands = from.commands; for (const m of modules) if (!(m.id in this.state.mod)) this.state.mod[m.id] = m.create(this.ctx) as Json; /* a file saved before this part existed */ return; }
    for (const l of cat.loops) this.state.loops[l.id] = { auto: true, sp: l.sp, out: l.start ?? l.outMin, i: l.start ?? 0, kp: l.kp, ti: l.ti, scheduled: !!l.schedule };
    for (const a of cat.alarms) this.state.alarms[a.code] = freshAlarm();
    this.emit('sim.start', 'PORT', { seed: options.seed, scenario: options.scenario?.id ?? 'normal' });
    for (const m of modules) this.state.mod[m.id] = m.create(this.ctx) as Json;
    this.publish();
    for (const c of options.scenario?.commands ?? []) this.ctx.after(c.after, 'core', 'command', c.cmd as unknown as Json);
  }

  restore(state: EngineState) {
    this.state = state;
    this.rngs.clear(); this.pending.clear();
    this.indexFaults();
  }

  private indexFaults() {
    this.faultIndex.clear();
    for (const f of this.state.faults) this.faultIndex.set(f.type + '|' + f.target, f);
  }

  private emit(type: string, asset: string, data?: Record<string, Json>, cause?: number): number {
    const e: SimEvent = { id: this.state.nextEvent++, at: this.state.time, type, asset };
    if (cause !== undefined) e.cause = cause;
    if (data) e.data = data;
    this.events.push(e);
    return e.id;
  }

  private makeCtx(): Ctx {
    const self = this;
    return {
      get time() { return self.state.time; },
      scenario: self.options.scenario,
      eventsAfter: (id) => { let i = self.events.length; while (i > 0 && self.events[i - 1]!.id > id) i--; return self.events.slice(i); },
      rng(name) {
        let r = self.rngs.get(name);
        if (!r) { r = new Rng((self.state.rng[name] ??= seedStream(self.state.seed, name))); self.rngs.set(name, r); }
        return r;
      },
      get: (k) => self.state.bus[k],
      num: (k, d = 0) => { const v = self.state.bus[k]; return typeof v === 'number' ? v : d; },
      flag: (k, d = false) => { const v = self.state.bus[k]; return typeof v === 'boolean' ? v : d; },
      set: (k, v, cause) => { if (self.state.bus[k] !== v || self.pending.has(k)) self.pending.set(k, v); if (cause !== undefined) self.state.causes[k] = cause; },
      point(id, value, quality = 'good', cause) {
        const st = self.state;
        const old = st.points[id], via = old && self.points.get(id)?.controller;
        if (via && st.bus['ctl.' + via] === false) return; // its system is down: screens keep the last value, which becomes stale
        if (cause !== undefined) st.causes[id] = cause;
        if (self.faultIndex.size) {
          if (self.faultIndex.has('sensor.lost|' + id)) return; // the last value stays and becomes stale
          if (old && self.faultIndex.has('sensor.stuck|' + id)) { old.at = st.time; return; }
          const drift = self.faultIndex.get('sensor.drift|' + id);
          if (drift && typeof value === 'number') value = value * (1 + 0.3 * drift.severity);
        }
        if (old) { old.v = value; old.q = quality; old.at = st.time; } else st.points[id] = { v: value, q: quality, at: st.time };
      },
      peek: <T,>(id: string) => self.state.mod[id] as unknown as T | undefined,
      reading: (id) => self.state.points[id]?.v,
      emit: (t, a, d, c) => self.emit(t, a, d, c),
      causeOf: (k) => self.state.causes[k],
      after(delay, module, kind, data, cause) {
        const it: ScheduledItem = { at: self.state.time + Math.max(1, Math.round(delay)), seq: self.state.nextSeq++, module, kind };
        if (data !== undefined) it.data = data;
        if (cause !== undefined) it.cause = cause;
        const q = self.state.queue; // kept sorted by time, then by order of request
        let lo = 0, hi = q.length;
        while (lo < hi) { const mid = (lo + hi) >> 1; if (q[mid]!.at <= it.at) lo = mid + 1; else hi = mid; }
        q.splice(lo, 0, it);
      },
      fault: (t, a) => (self.faultIndex.size ? self.faultIndex.get(t + '|' + a)?.severity ?? 0 : 0),
      faultEvent: (t, a) => (self.faultIndex.size ? self.faultIndex.get(t + '|' + a)?.event : undefined),
      loop(id, pv, dt, enabled = true) {
        const def = self.loops.get(id)!, st = self.state.loops[id]!;
        if (st.scheduled && def.schedule) {
          const h = (((self.state.time + self.cat.localOffset) % 86400) + 86400) % 86400 / 3600;
          const slot = def.schedule.find((s) => (s.from <= s.to ? h >= s.from && h < s.to : h >= s.from || h < s.to));
          st.sp = slot ? slot.sp : def.sp;
        }
        if (!st.auto) return st.out;
        if (!enabled) { st.i = 0; st.out = def.outMin; return st.out; }
        const err = def.direct ? pv - st.sp : st.sp - pv;
        const p = st.kp * err;
        const next = st.i + (st.ti > 0 ? (st.kp * err * dt) / st.ti : 0);
        const raw = p + next;
        st.out = clamp(raw, def.outMin, def.outMax);
        if (raw === st.out || (raw > def.outMax && err < 0) || (raw < def.outMin && err > 0)) st.i = next; // no wind-up at the limits
        return st.out;
      },
    };
  }

  private publish() {
    for (const [k, v] of this.pending) this.state.bus[k] = v;
    this.pending.clear();
  }

  step() {
    const st = this.state;
    st.time++; st.steps++;
    while (st.queue.length && st.queue[0]!.at <= st.time) {
      const it = st.queue.shift()!;
      if (it.module === 'core') { this.applyCommand(it.data as unknown as Command, false); continue; }
      const m = this.modules.find((x) => x.id === it.module);
      m?.onItem?.(this.ctx, st.mod[m.id] as object, it);
    }
    for (const m of this.modules) if (st.time % m.period === 0) m.step(this.ctx, st.mod[m.id] as object, m.period);
    this.publish();
    if (st.time % 5 === 0) for (const id in st.points) {
      const r = st.points[id]!, d = this.points.get(id);
      if (d && r.q !== 'stale' && st.time - r.at > d.staleAfter) r.q = 'stale';
    }
    stepAlarms(this.cat.alarms, st, this.emitFn);
    this.onStep?.(this);
  }
  private emitFn = (t: string, a: string, d?: Record<string, Json>, c?: number) => this.emit(t, a, d, c);

  runTo(time: number) { while (this.state.time < time) this.step(); }

  /** Commands from a person. They act between two steps and are logged with their time for exact replay. */
  command(cmd: Command): CommandResult {
    const res = this.applyCommand(cmd, true);
    if (res.ok) this.commands.push({ ...cmd, at: this.state.time, n: this.commands.length });
    return res;
  }

  private applyCommand(cmd: Command, check: boolean): CommandResult {
    if (check && !allowed(this.cat.roles[cmd.by] ?? [], cmd.action)) return refuse('refuse.role', { role: cmd.by });
    let id = 0;
    const event = () => (id ||= this.emit('command', cmd.target, { action: cmd.action, by: cmd.by, value: cmd.value ?? null, ...(cmd.hidden ? { hidden: true } : {}) }));
    const [group = '', verb = ''] = cmd.action.split('.');
    let res: CommandResult | void;
    if (group === 'alarm') res = this.alarmCommand(verb, cmd, event);
    else if (group === 'loop') res = this.loopCommand(verb, cmd, event);
    else if (group === 'fault') res = this.faultCommand(verb, cmd, event);
    else {
      const m = this.modules.find((x) => x.id === group);
      const h = m?.commands?.[verb];
      if (!m || !h) return refuse('refuse.unknown', { action: cmd.action });
      res = h(this.ctx, this.state.mod[m.id] as object, cmd, event);
    }
    this.publish();
    if (res && !res.ok) { this.emit('command.refused', cmd.target, { action: cmd.action, by: cmd.by, reason: res.reason }); return res; }
    return { ok: true, event: QUIET.has(cmd.action) ? 0 : event() };
  }

  private alarmCommand(verb: string, cmd: Command, event: () => number): CommandResult | void {
    const codes = cmd.target === '*' ? Object.keys(this.state.alarms).filter((c) => this.state.alarms[c]!.since > 0) : [cmd.target];
    for (const c of codes) {
      const a = this.state.alarms[c];
      if (!a) return refuse('refuse.noAlarm', { code: c });
      if (verb === 'ack') { a.acked = true; a.ackedBy = cmd.by; if (!a.active) a.since = 0; }
      else if (verb === 'shelve') { a.shelvedUntil = this.state.time + clamp(Number(cmd.value) || 0, 0, 8 * 3600); }
      else if (verb === 'comment') { a.comment = String(cmd.value ?? '').slice(0, 300); }
      else return refuse('refuse.unknown', { action: cmd.action });
    }
    event();
  }

  private loopCommand(verb: string, cmd: Command, event: () => number): CommandResult | void {
    const l = this.state.loops[cmd.target], d = this.loops.get(cmd.target);
    if (!l || !d) return refuse('refuse.noAsset', { asset: cmd.target });
    const v = Number(cmd.value);
    if (verb === 'mode') { l.auto = cmd.value === 'auto'; l.i = l.out; }
    else if (verb === 'setpoint') { if (!(v >= d.min && v <= d.max)) return refuse('refuse.range', { min: d.min, max: d.max }); l.sp = v; l.scheduled = false; }
    else if (verb === 'output') { if (l.auto) return refuse('refuse.auto'); if (!(v >= d.outMin && v <= d.outMax)) return refuse('refuse.range', { min: d.outMin, max: d.outMax }); l.out = v; }
    else if (verb === 'schedule') l.scheduled = cmd.value === true;
    else if (verb === 'tune') {
      const t = cmd.value as { kp?: number; ti?: number };
      if (t?.kp !== undefined) l.kp = clamp(Number(t.kp) || 0, 0, d.kp * 20);
      if (t?.ti !== undefined) l.ti = clamp(Number(t.ti) || 0, 0, 36000);
    } else return refuse('refuse.unknown', { action: cmd.action });
    this.state.causes[d.pv] = event();
  }

  private faultCommand(verb: string, cmd: Command, event: () => number): CommandResult | void {
    if (verb === 'clear') {
      const gone = this.state.faults.filter((f) => cmd.target === '*' || f.id === cmd.target || `${f.type}|${f.target}` === cmd.target);
      this.state.faults = this.state.faults.filter((f) => !gone.includes(f));
      const c = event();
      for (const f of gone) { this.emit('fault.cleared', f.target, { fault: f.type }, c); }
    } else if (verb === 'inject') {
      const v = cmd.value as { type: string; severity?: number; mute?: string[] };
      const sensor = v.type.startsWith('sensor.') && this.points.has(cmd.target);
      if (!sensor && !this.cat.faults.some((f) => f.type === v.type && f.target === cmd.target)) return refuse('refuse.noFault', { fault: String(v.type) });
      if (this.state.faults.some((f) => f.type === v.type && f.target === cmd.target)) return refuse('refuse.already');
      const c = event();
      const id = this.emit('fault.start', cmd.target, { fault: v.type, ...(cmd.hidden ? { hidden: true } : {}) }, c);
      this.state.faults.push({ id: `F${id}`, type: v.type, target: cmd.target, severity: clamp(v.severity ?? 1, 0.05, 1), at: this.state.time, event: id, hidden: !!cmd.hidden, ...(v.mute ? { mute: v.mute } : {}) });
      this.state.causes[cmd.target] = id;
    } else return refuse('refuse.unknown', { action: cmd.action });
    this.indexFaults();
  }

  views(): Record<string, unknown> {
    const v: Record<string, unknown> = {};
    for (const m of this.modules) if (m.view) v[m.id] = m.view(this.ctx, this.state.mod[m.id] as object);
    return v;
  }
  upcoming(): Upcoming[] {
    return this.modules.flatMap((m) => m.upcoming?.(this.ctx, this.state.mod[m.id] as object) ?? []).filter((u) => u.at > this.state.time).sort((a, b) => a.at - b.at || (a.kind < b.kind ? -1 : 1));
  }
}
