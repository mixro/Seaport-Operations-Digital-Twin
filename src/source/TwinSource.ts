import type { Command, CommandResult, EngineOptions, Json, SimEvent, Snapshot } from '@/engine/core/types';
import type { Box } from '@/engine/modules/yard';
import type { SavedSession } from '@/engine/core/recorder';
import type { Debrief } from '@/engine/scenario';

export type Cmd = readonly [target: string, action: string, value?: Json];
export interface RunControl { running?: boolean; speed?: number; step?: number; skipTo?: { at?: number; kind?: string }; /** runs at full speed until the hands-on station has something to do, then at ×1 */ seek?: 'drive'; /** stops at each stage of the scenario */ guided?: boolean; /** runs at full speed to the next stage */ stage?: true; rewind?: { to: number; keep: boolean } }
export interface BoxFilter { ids?: number[]; block?: number; ship?: string; bay?: number; digits?: string; want?: 'held' | 'noWeight' | 'reefer' | 'dg'; max?: number }
/** Rows are [minutes after the start, then one value for each figure]. */
export interface NormalRun { rows: number[][]; done: boolean }
export interface TrendData { t: number[]; v: Record<string, number[]> }

/** The only door between the app and the port. A real server can replace the simulated source later. */
export interface TwinSource {
  subscribe(on: (s: Snapshot) => void): () => void;
  command(c: Command): Promise<CommandResult>;
  control(c: RunControl): Promise<void>;
  trend(ids: string[], from: number, to: number): Promise<TrendData>;
  events(from: number, to: number): Promise<SimEvent[]>;
  start(o: EngineOptions): Promise<void>;
  /** All containers on site. The 3D scene reads it once, then follows the changes. */
  boxes(): Promise<Box[]>;
  /** Some containers: those with these ids, in one block, in one bay of a ship, with these digits, or that need attention. */
  find(f: BoxFilter): Promise<Box[]>;
  /** The cargo plan of a ship at the port, one number for each half slot. See terminal/stow.ts. */
  cells(call: string): Promise<Int32Array | null>;
  /** Gives the orders behind one button of the Simulation Center. */
  order(k: string, by: Command['by']): Promise<CommandResult>;
  /** Gives several orders, whose targets may be looked up, see ordersFor. */
  act(cmds: Cmd[], by: Command['by']): Promise<CommandResult>;
  /** The event behind a reading or a machine: the last known cause of its value. */
  why(key: string): Promise<SimEvent[]>;
  /** What happened in the run so far, or null without a scenario. */
  debrief(): Promise<Debrief | null>;
  /** Calculates the same run without its planned events, beside the port on the screen. Returns a function that stops it. */
  normal(o: EngineOptions, on: (n: NormalRun) => void): () => void;
  save(): Promise<SavedSession>;
  load(s: SavedSession): Promise<void>;
  dispose(): void;
}
export type Call = { [K in Exclude<keyof TwinSource, 'subscribe' | 'dispose' | 'normal'>]: { id: number; fn: K; args: Parameters<TwinSource[K]> } }[Exclude<keyof TwinSource, 'subscribe' | 'dispose' | 'normal'>];
export type Reply = { id: number; ok: true; value: unknown } | { id: number; ok: false; error: string } | { snap: Snapshot };
