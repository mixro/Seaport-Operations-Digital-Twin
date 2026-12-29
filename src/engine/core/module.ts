import type { Command, CommandResult, Json, Quality, ScenarioSetup, ScheduledItem, SimEvent, SimTime, Upcoming, Value } from './types';
import type { Rng } from './rng';

export interface Ctx {
  readonly time: SimTime;
  /** How this run was set up, when it is a scenario. */
  readonly scenario?: ScenarioSetup;
  /** Events after this id, oldest first. */
  eventsAfter(id: number): SimEvent[];
  rng(stream: string): Rng;
  /** Shared quantities. Reads give the value from the end of the last step, so module order cannot matter. */
  get(key: string): Value | undefined;
  num(key: string, fallback?: number): number;
  flag(key: string, fallback?: boolean): boolean;
  set(key: string, value: Value, cause?: number): void;
  point(id: string, value: Value, quality?: Quality, cause?: number): void;
  /** Another module's state, to read only. Each module changes only its own. */
  peek<T>(module: string): T | undefined;
  reading(id: string): Value | undefined;
  emit(type: string, asset: string, data?: Record<string, Json>, cause?: number): number;
  causeOf(key: string): number | undefined;
  after(delay: number, module: string, kind: string, data?: Json, cause?: number): void;
  /** Severity 0 to 1 of an active fault, 0 when there is none. */
  fault(type: string, target: string): number;
  faultEvent(type: string, target: string): number | undefined;
  /** Runs one PI loop step and returns the output, or the operator's output in manual. */
  loop(id: string, pv: number, dt: number, enabled?: boolean): number;
}

export type Handler<S> = (ctx: Ctx, state: S, cmd: Command, event: () => number) => CommandResult | void;

export interface Module<S extends object = object> {
  id: string;
  period: number;
  create(ctx: Ctx): S;
  step(ctx: Ctx, state: S, dt: number): void;
  onItem?(ctx: Ctx, state: S, item: ScheduledItem): void;
  commands?: Record<string, Handler<S>>;
  view?(ctx: Ctx, state: S): unknown;
  upcoming?(ctx: Ctx, state: S): Upcoming[];
}
export const refuse = (reason: string, vars?: Record<string, string | number>, blockedBy?: string[]): CommandResult => ({ ok: false, reason, vars, blockedBy });
