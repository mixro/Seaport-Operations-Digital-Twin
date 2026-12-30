import type { SimTime } from '../core/types';
import type { ShipKind } from '@/seed/ships';

export type BoxType = 'dry' | 'reefer' | 'dg' | 'oog' | 'empty';
export type Flow = 'import' | 'export' | 'tranship';
export type Way = 'truck' | 'rail' | 'ship';
/**
 * Exactly one place for each container on site. Yard: block 0-23, bay 0-33, row 0-5, tier 0-4.
 * Ship: call, bay, row, tier, half. Train: train, wagon, slot. A container outside the port has no record.
 */
export type Place = ['yard', number, number, number, number] | ['ship', string, number, number, number, number] | ['crane', string] | ['vehicle', string] | ['inspection', string] | ['train', string, number, number];
export interface Box {
  id: number; size: 20 | 40; type: BoxType; line: number; weight: number; flow: Flow; arrived: SimTime; at: Place;
  /** how it leaves, and when that is planned */ by: Way; out: SimTime; /** the ship call that will load it */ call?: string; port: string;
  /** customs: released, waiting for the papers, on hold, selected for inspection, inspected */ cus: 'ok' | 'wait' | 'hold' | 'select' | 'seen';
  /** verified gross mass known */ vgm: boolean; /** weight written in the papers, when it is wrong */ said?: number;
  cls?: string; set?: number; temp?: number; /** seconds without power */ off?: number; /** reserved yard slot: block, bay, row */ to?: [number, number, number]; /** a truck is on its way for it */ due?: boolean; hot?: boolean;
}
export type P = [number, number];
export type Stop =
  | { k: 'quay'; crane: number } | { k: 'strip'; strip: number; x: number; put: number[]; get: number[] }
  | { k: 'park'; lane: number } | { k: 'wait'; lane: number } | { k: 'booth'; lane: number; dir: 'in' | 'out' } | { k: 'inspect'; x: number } | { k: 'leave' };
export interface Vehicle {
  id: string; k: 'tractor' | 'truck'; way: P[]; s: number; v: number; x: number; y: number; h: number; seg: number; /** next junction on the way */ ni: number; held: [number, number][]; /** place reserved in a strip */ hx: number | null; hs: number; /** place it wants while it waits in the passing lane */ wants: number | null;
  stop: Stop; /** at the stop and standing */ here: boolean; since: SimTime; wait: number; /** container at the front and at the back; a 40 ft container uses both */ load: [number, number];
  job: 'idle' | 'dis' | 'load' | 'rail' | 'gate'; crane: number; todo: Stop[]; ship: string; /** trucks */ booked: SimTime; inAt: SimTime; pick: number; drop: number; served: boolean; until: SimTime; why: string; passed: number; turn: number;
}
/** Quay, yard and rail cranes share one set of motions. y is where the spreader is, h is its underside above the pavement. */
export interface Lift { boxes: number[]; from: Place; to: Place; veh: string | null; kind: 'dis' | 'load' | 'open' | 'close' | 'get' | 'put' | 'shift' }
export interface Crane {
  id: string; kind: 'sts' | 'rtg' | 'rmg'; row: number; x: number; vx: number; y: number; vy: number; h: number; vh: number; boom: number; phase: number; timer: number; lift: Lift | null; boxes: number[]; len: 20 | 40;
  veh: string | null; goal: number; /** part of the row this crane needs for its present work */ lo: number; hi: number; state: 'idle' | 'move' | 'work' | 'wait' | 'wind' | 'boom' | 'fault' | 'stopped' | 'pinned' | 'stuck' | 'blocked' | 'power' | 'safety' | 'service';
  call: string | null; bay: number; /** another bay to go on in, so that a neighbour gets room */ shift: number; halt: boolean; pinned: boolean; wantBoom: number | null; free: number; moves: number[]; total: number; busy: number; settle: number; event: number;
  /** a person drives: where the next container is, or goes, and how far the crane may travel */ aim?: { k: 'pick' | 'drop'; x: number; y: number; h: number } | null; range?: [number, number];
}
export interface BayWork { b: number; dis: number[]; open: number[]; close: number[]; load: number[]; n: number; crane: number; opened: number; closed: number; done: boolean }
export interface ShipWork {
  call: string; ship: string; kind: ShipKind; x: number; cells: number[]; bays: BayWork[]; list: number[]; sent: number[]; nDis: number; nLoad: number; did: number; loaded: number; left: number[]; order: 'heavyLow' | 'heavyHigh'; ready: boolean;
  T0: number; w0: number; w: number; T: number; gm: number; gmEnd: number; heel: number; trim: number; ballast: number; tank: number; begun: SimTime; cranes: number; stopped: 'gm' | null; covers: [number, number][];
}
export interface Train { id: string; track: number; due: SimTime; leave: SimTime; x: number; v: number; phase: 'due' | 'in' | 'brake' | 'work' | 'test' | 'out' | 'gone'; until: SimTime; cells: number[][]; bring: number[]; take: [number, number, number][]; late: number; loco: number; event: number; put: number; taken: number }
export interface Book { load: number; land: number; booked: number; tranship: number; got: number; empties: number }
export interface TerminalState {
  boxes: Record<string, Box>; next: number; teu: number; plugs: number; ships: Record<string, ShipWork>; books: Record<string, Book>;
  cranes: Crane[]; veh: Vehicle[]; /** vehicles inside each junction, with their direction */ nodes: Record<string, [string, number][]>; ask: Record<string, [string, number, number, number]>; nextVeh: number; trains: Train[]; nextTrain: number; crossing: { closed: boolean; until: SimTime; closes: number };
  gate: { open: number; out: number; quota: number; extended: boolean; hour: number; plan: { at: SimTime; pick: number; drop: Partial<Box> | null }[]; carry: number; visits: [SimTime, number][]; lanes: { veh: string | null; done: SimTime }[]; staff: number; turned: number };
  rail: { priority: boolean }; customs: { auto: boolean; seen: number };
  /** yard blocks that are closed now, because of a leak or of water on the ground */ shut: number[]; leak: { since: SimTime; team: SimTime; done: boolean } | null; /** a stack that has fallen over */ fallen?: { at: SimTime; event: number; block: number; n: number; left: number; done: boolean }; /** containers damaged so far */ lost?: number; stuck: number; /** steps done to free a spreader */ warm: number;
  /** the container somebody follows, with every place it has been since then */ track: { id: number; label: { line: number; size: 20 | 40; by: Way; flow: Flow; type: BoxType }; steps: [SimTime, string, string][]; gone: boolean } | null;
  log: { start: number; inShip: number; outShip: number; inTruck: number; outTruck: number; inTrain: number; outTrain: number; lifts: number; shifts: number; quay: number; twins: number; shut: number; loops: number; maxWait: number; /** times that a vehicle was waved through a junction after ten minutes */ waved: number; wrong: number };
}
