import { Engine, type Catalogue } from './engine';
import type { Module } from './module';
import { Trends } from './telemetry';
import type { Command, CommandResult, EngineOptions, EngineState, LoggedCommand, SimEvent } from './types';

const EVERY = 900;
export interface SavedSession { format: 'meridian-session'; version: 1; options: EngineOptions; state: EngineState; events: SimEvent[]; commands: LoggedCommand[] }

/** An engine with its memory: snapshots for rewind, the command log for replay, and trends. */
export class Session {
  engine: Engine;
  trends: Trends;
  private shots: { time: number; json: string; events: number; commands: number }[] = [];
  /** Commands still to be repeated while watching a replay. */
  private replay: LoggedCommand[] = [];

  constructor(private cat: Catalogue, private modules: Module[], public options: EngineOptions, saved?: SavedSession) {
    this.engine = saved ? new Engine(cat, modules, options, saved) : new Engine(cat, modules, options);
    this.trends = new Trends(cat.points.filter((p) => p.trend).map((p) => p.id));
    this.shoot();
    this.engine.onStep = (e) => { this.trends.sample(e); if (e.state.time % EVERY === 0) this.shoot(); };
  }
  private shoot() {
    const e = this.engine;
    this.shots.push({ time: e.state.time, json: JSON.stringify(e.state), events: e.events.length, commands: e.commands.length });
    // Every 15 min for 6 h, one for each 3 h for two days, then one for each 12 h, because each takes 2 to 3 MB. Any moment in between is reached by running forward again.
    this.shots = this.shots.filter((s, i) => i === 0 || e.state.time - s.time < 6 * 3600 || s.time % (e.state.time - s.time < 172800 ? 10800 : 43200) === 0);
  }
  get earliest() { return this.shots[0]!.time; }
  get replaying() { return this.replay.length > 0; }

  step() {
    while (this.replay.length && this.replay[0]!.at <= this.engine.state.time) { const { at: _a, n: _n, ...cmd } = this.replay.shift()!; this.engine.command(cmd); }
    this.engine.step();
  }
  command(cmd: Command): CommandResult {
    this.replay = []; // a new decision starts a new future
    return this.engine.command(cmd);
  }
  /** Goes back to a time. With `keep`, the later commands are repeated, so the same story plays again. */
  rewind(time: number, keep: boolean) {
    const e = this.engine;
    const target = Math.max(this.earliest, Math.min(Math.round(time), e.state.time));
    const future = [...e.commands, ...this.replay];
    let i = this.shots.length - 1;
    while (i > 0 && this.shots[i]!.time > target) i--;
    const s = this.shots[i]!;
    this.shots.length = i + 1;
    e.restore(JSON.parse(s.json) as EngineState);
    e.events.length = s.events;
    this.replay = future.slice(s.commands);
    e.commands.length = s.commands;
    this.trends.cut(s.time);
    while (e.state.time < target) this.step();
    if (!keep) this.replay = this.replay.filter((c) => c.at < target);
  }
  save(): SavedSession {
    const e = this.engine;
    return { format: 'meridian-session', version: 1, options: this.options, state: JSON.parse(JSON.stringify(e.state)) as EngineState, events: e.events.slice(-4000), commands: e.commands };
  }
  /** A second engine from the same seed without the student's commands and faults, for "Compare with normal". */
  twin(options: EngineOptions) { return new Session(this.cat, this.modules, options); }
}
