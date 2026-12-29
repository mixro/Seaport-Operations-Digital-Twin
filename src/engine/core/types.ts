import type { Box } from '../terminal/types';
export type SimTime = number; // whole UTC seconds
export type Quality = 'good' | 'uncertain' | 'bad' | 'stale';
export type Source = 'simulated' | 'calculated' | 'manual';
export type PointKind = 'AI' | 'AO' | 'DI' | 'DO' | 'AV';
export type Value = number | boolean | string;
export type Json = null | boolean | number | string | Json[] | { [k: string]: Json | undefined };

export interface PointDef {
  id: string; name: string; unit: string; kind: PointKind; system: string; asset: string;
  source: Source; digits: number; staleAfter: number; trend: boolean; controller?: string; role?: string;
  labels?: Record<string, string>;
}
export interface Reading { v: Value; q: Quality; at: SimTime }

export interface SimEvent { id: number; at: SimTime; type: string; asset: string; cause?: number; data?: Record<string, Json> }

export type Role = 'administrator' | 'duty' | 'vts' | 'planner' | 'engineer' | 'safety' | 'student' | 'viewer';
export interface Command { by: Role; target: string; action: string; value?: Json; hidden?: boolean }
export interface LoggedCommand extends Command { at: SimTime; n: number }
export type CommandResult = { ok: true; event: number } | { ok: false; reason: string; vars?: Record<string, string | number>; blockedBy?: string[] };

export interface AlarmDef {
  code: string; asset: string; system: string; priority: 1 | 2 | 3 | 4;
  point: string; when: 'above' | 'below' | 'is' | 'isNot'; limit: Value; deadband: number; delay: number;
  /** Alarms with the same root are shown under it while the root is active. */
  root?: string;
}
export interface AlarmState {
  active: boolean; since: SimTime; pendingSince: SimTime; acked: boolean; ackedBy?: Role;
  shelvedUntil: SimTime; comment: string; event: number; cleared: SimTime;
}

export interface LoopDef {
  id: string; name: string; system: string; asset: string; controller: string;
  pv: string; unit: string; sp: number; min: number; max: number; outMin: number; outMax: number;
  kp: number; ti: number; direct: boolean; /** Output at the start of a run, near the balance point. */ start?: number; schedule?: { from: number; to: number; sp: number }[];
}
export interface LoopState { auto: boolean; sp: number; out: number; i: number; kp: number; ti: number; scheduled: boolean }

export interface FaultDef { type: string; target: string; system: string; severity: boolean; quiet?: boolean }
export interface FaultState { id: string; type: string; target: string; severity: number; at: SimTime; event: number; hidden: boolean; /** alarms that do not come while this fault is there, for exercises: the student has to look for the evidence */ mute?: string[] }

export interface ScheduledItem { at: SimTime; seq: number; module: string; kind: string; data?: Json; cause?: number }
export interface Upcoming { at: SimTime; kind: string; asset: string; label: string }

/** Everything that decides the future. Plain data only, so a snapshot is a copy of it. */
export interface EngineState {
  v: 1; seed: number; time: SimTime; steps: number;
  rng: Record<string, { s: number }>;
  bus: Record<string, Value>;
  points: Record<string, Reading>;
  alarms: Record<string, AlarmState>;
  loops: Record<string, LoopState>;
  faults: FaultState[];
  queue: ScheduledItem[];
  /** The event that last changed a bus key, point or asset. The Why? button follows it. */
  causes: Record<string, number>;
  nextEvent: number; nextSeq: number;
  mod: Record<string, Json>;
}
export interface EngineOptions { seed: number; start?: SimTime; scenario?: ScenarioSetup }
/** What a run starts with. `from` is the end of the warm-up, `hours` the planned length after it. */
export interface ScenarioSetup { id: string; hours: number; from: SimTime; setup: { /** part of the usual ship traffic */ traffic?: number; /** yard filling in % at the start, when higher than usual */ dens?: number; /** no storms of its own during the run */ calm?: boolean }; /** a person answers, not the automatic systems */ hand?: boolean; faults: string[]; commands: { after: number; cmd: Command }[] }

export interface Snapshot {
  time: SimTime; seed: number; running: boolean; speed: number; achieved: number; seeking: SimTime | null; /** looks for work for a hands-on station */ waiting?: boolean;
  wall: number;
  points: Record<string, Reading>;
  alarms: Record<string, AlarmState>;
  loops: Record<string, LoopState>;
  faults: FaultState[];
  events: SimEvent[]; // new since the last snapshot, or the whole tail when full is true
  full: boolean;
  upcoming: Upcoming[];
  views: Record<string, unknown>;
  history: { from: SimTime; to: SimTime };
  /** Containers that got a new place since the last snapshot, and those that left the port. Empty when full is true. */
  /** the settings of this run, sent with a full snapshot */ options?: EngineOptions; guided?: boolean; staging?: boolean; replaying?: boolean; cargo: { put: Box[]; gone: number[] };
}
