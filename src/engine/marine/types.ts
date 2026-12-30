import type { SimTime } from '../core/types';
import type { ShipKind } from '@/seed/ships';
import type { Body, Leg } from './motion';

export type Status = 'announced' | 'inbound' | 'anchor' | 'waitPilot' | 'channel' | 'turning' | 'berthing' | 'alongside' | 'working' | 'complete' | 'waitSail' | 'unberthing' | 'outbound' | 'departed' | 'emergency' | 'refused';
export type Reason = 'berth' | 'tide' | 'fog' | 'wave' | 'wind' | 'channel' | 'pilot' | 'tug' | 'hold' | 'closed' | 'cranes' | 'power' | 'rain' | 'store' | 'line' | 'safety' | 'people' | 'service' | 'barge' | 'dredge' | 'storm';
export const STEPS = ['pbp', 'berth', 'start', 'end', 'depart'] as const;
export type Step = (typeof STEPS)[number];
/** The four times of the port call standard: estimated by the ship, requested by the terminal, planned by both, actual. */
export type Times = Record<Step, { e?: SimTime; r?: SimTime; p?: SimTime; a?: SimTime }>;
export interface Mooring { lines: number; load: number; /** highest line load, part of breaking load */ surge: number; tended: number; /** level when last adjusted */ parted: number; vb: number; /** speed at first contact */ first?: number; /** when lines broke by a fault */ snap?: SimTime }
export interface Call {
  id: string; ship: string; kind: ShipKind; berth: string; /** centre of the ship along the quay */ x: number; status: Status; due: SimTime; /** first schedule */ eta: SimTime; start: SimTime; dur: number; pin: boolean;
  work: number; done: number; cranes: number; tin: number; tout: number; T: number; times: Times; wait: Reason | null; waited: Partial<Record<Reason, number>>; hold: boolean; jit: boolean; saved: number; extra: number; anchor: number; prio: number;
  body: Body | null; legs: Leg[]; leg: number; granted: boolean; pilot: boolean; tugs: string[]; dead: boolean; /** touched the seabed: when and at which water level */ ground?: { at: SimTime; tide: number }; slow: boolean; moor: Mooring | null; event: number; ready: SimTime; /** a person steers this ship */ hand?: boolean; hours: { anchor: number; berth: number }; fuel: number;
}
export type Job = { kind: 'home' } | { kind: 'ship'; call: string; slot: number } | { kind: 'board' | 'fetch'; call: string; since: number } | { kind: 'fire'; x: number; y: number };
export interface Boat { id: string; type: 'tug' | 'pilot'; home: [number, number]; body: Body; job: Job; push: number; out: boolean }
export interface CallsState { calls: Call[]; boats: Boat[]; pilots: { id: string; call: string | null; free: SimTime }[]; next: number; until: SimTime; closed: boolean; region: 'A' | 'B'; silt: number[]; /** what the sea brought, before dredging */ mud: number[]; surveyed: number[]; surveyAt: SimTime; log: { moves: number; departed: number; late: number; waited: Partial<Record<Reason, number>>; minUkc: number; minGap: number }; seq: number; stuck: string | null; /** faults that have done their work already */ grounded?: number; broken?: number; /** the order that closed or opened the channel */ shut?: number }
