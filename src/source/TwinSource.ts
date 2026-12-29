import type { Command, CommandResult, EngineOptions, SimEvent, Snapshot } from '@/engine/core/types';
import type { Box } from '@/engine/modules/yard';
import type { SavedSession } from '@/engine/core/recorder';

export interface RunControl { running?: boolean; speed?: number; step?: number; skipTo?: { at?: number; kind?: string }; /** runs at full speed until the hands-on station has something to do, then at ×1 */ seek?: 'drive'; rewind?: { to: number; keep: boolean } }
export interface BoxFilter { ids?: number[]; block?: number; ship?: string; bay?: number; digits?: string; want?: 'held' | 'noWeight' | 'reefer' | 'dg'; max?: number }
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
  save(): Promise<SavedSession>;
  load(s: SavedSession): Promise<void>;
  dispose(): void;
}
export type Call = { [K in Exclude<keyof TwinSource, 'subscribe' | 'dispose'>]: { id: number; fn: K; args: Parameters<TwinSource[K]> } }[Exclude<keyof TwinSource, 'subscribe' | 'dispose'>];
export type Reply = { id: number; ok: true; value: unknown } | { id: number; ok: false; error: string } | { snap: Snapshot };
