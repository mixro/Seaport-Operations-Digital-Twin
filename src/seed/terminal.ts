import { RAIL, YARD } from './site';
import type { ShipKind } from './ships';

/** Everything about the container terminal that is a number. Lengths in metres, times in seconds, speeds in m/s. */
export const V = [-60, 270, 532, 820] as const; // roads between the yard columns, west to east
export const LANE = 3.2; // from the middle of a road to the middle of its lane
export const QR = 58, TOP = 402; // quay road and top road
export const quayLane = (i: number) => 8.5 + 4 * i; // each quay crane has its own lane under its portal
export const PARK = { x: (k: number) => -76 - 6.5 * k, lanes: 4, from: 392, head: 122, out: 101 };
export const GATE = { x: 621, w: 4.1, booth: 666, entry: { n: 8, x0: 589 }, exit: { n: 6, x0: 632 }, inX: 621.8, outX: 628.2, road: 750, city: 5000, /** truck park in front of the gate: drive-through bays between two lanes */ wait: { n: 24, x: (k: number) => 449 + 5 * k, top: 729, y: 712, out: 695 } };
export const CUSTOMS_BAYS = [-20, 15, 50, 85];

/** A strip is a place where a crane serves vehicles: a truck lane H beside a passing lane B, driven from west to east. */
export interface Strip { x0: number; x1: number; from: number; to: number; yH: number; yB: number }
export const STRIPS: Strip[] = [
  ...Array.from({ length: 24 }, (_, i) => { const b = YARD.block(i), c = i % 3; return { x0: b.x, x1: b.x + YARD.length, from: V[c]!, to: V[c + 1]!, yH: b.y + 18.6, yB: b.y + 26 }; }),
  { x0: 30, x1: 795, from: V[0], to: V[3], yH: 423, yB: 414.5 }, // under the rail cranes
  { x0: -40, x1: 95, from: -55, to: 98, yH: 557, yB: 549.5 }, // customs inspection bays
];
export const RAIL_STRIP = 24, CUSTOMS_STRIP = 25;

/** Yard cranes in each row of blocks, from the quay to the rail. */
export const RTG_ROWS = [2, 2, 3, 3, 2, 2, 2, 2];
export const RTG_ROW: number[] = RTG_ROWS.flatMap((n, r) => Array<number>(n).fill(r));
export const RMG = { n: 2, south: 418.6, north: 477, height: 14, track: (t: number) => RAIL.y[t]! };

/** Speeds are from manufacturers' data sheets, see docs/SOURCES.md. The accelerations are teaching values. */
export const DRIVE = {
  sts: { hoist: 1.5, hoistEmpty: 3, trolley: 4, gantry: 0.75, aHoist: 0.6, aTrolley: 0.6, top: 39, clear: 3.2, boom: 300 },
  rtg: { hoist: 0.47, hoistEmpty: 0.93, trolley: 1.17, gantry: 2.17, aHoist: 0.4, aTrolley: 0.35, top: 16.4, clear: 1.2, rail: 2.2 },
  rmg: { hoist: 0.6, hoistEmpty: 1.1, trolley: 2, gantry: 2, aHoist: 0.4, aTrolley: 0.4, top: 10, clear: 2 },
  lock: 4, land: 1.45, /** height of a container floor on a vehicle */
};
export const VEHICLE = { len: 17, gap: 3, tractor: { v: 7.5, a: 0.8, b: 1.2 }, truck: { v: 7.5, a: 0.7, b: 1.2 }, road: 16, tractors: 36 };
export const TRAIN = { wagons: 32, pitch: 19.8, front: 788, loco: 20, speed: 4, perDay: [2, 8, 14, 20], stay: 5.2 * 3600, far: -1500, crossing: 820 };
export const wagonX = (w: number) => TRAIN.front - 10 - w * TRAIN.pitch;
export const slotX = (slot: number, size: number) => (size === 40 ? 3.15 : 6.3) - slot * 6.3;

/** Cargo space of the container ships. `a` is metres forward of the middle, tiers count upwards from the tank top. */
export interface Bays { a: number[]; rows: number; hold: number; deck: number; panels: number; floor: number }
export const ROW_W = 2.5;
export const BAYS: Partial<Record<ShipKind, Bays>> = {
  large: { a: [...Array.from({ length: 4 }, (_, i) => -155.5 + i * 14.2), ...Array.from({ length: 10 }, (_, i) => -76 + i * 14.2), ...Array.from({ length: 5 }, (_, i) => 92 + i * 14.2)], rows: 20, hold: 9, deck: 7, panels: 4, floor: 2.4 },
  medium: { a: [...Array.from({ length: 3 }, (_, i) => -128.5 + i * 14), ...Array.from({ length: 13 }, (_, i) => -48 + i * 14)], rows: 12, hold: 7, deck: 5, panels: 3, floor: 2.2 },
  feeder: { a: Array.from({ length: 8 }, (_, i) => -36 + i * 13.4), rows: 8, hold: 4, deck: 4, panels: 2, floor: 1.8 },
};
export const COVER = 1.2; // top of the hatch covers above the deck edge

export const TRADE_MIX = { tranship: 1 / 3, rail: 0.25, forty: 0.6, empty: 0.22, reefer: 0.055, dg: 0.012, oog: 0.004, select: 0.05, noVgm: 0.012, cutoff: 12 * 3600, early: 6 * 86400 };
/** Truck arrivals over the day, local hours. The peaks are in the morning and in the afternoon. */
export const HOURS = [0, 0, 0, 0, 0, 0, 0.6, 1, 1.4, 1.5, 1.3, 1, 0.8, 1, 1.4, 1.5, 1.3, 1, 0.7, 0.5, 0.4, 0.3, 0, 0], NIGHT = 0.35;
export const LIMITS = { gm: 0.7, /** a loading plan needs this much */ plan: 1.6, list: 3, trim: 2.5, density: 80, unplugged: 3 };
/** Simplified classes of dangerous goods. The real rules are in the IMDG Code of the International Maritime Organization. */
export const DG_CLASSES = ['2.1', '3', '4.1', '5.1', '6.1', '8', '9'] as const;
const APART: Record<string, string[]> = { '2.1': ['5.1', '3', '4.1', '8'], '3': ['5.1', '2.1', '8'], '4.1': ['5.1', '2.1', '8'], '5.1': ['2.1', '3', '4.1', '8'], '8': ['2.1', '3', '4.1', '5.1'] };
export const mustPart = (a: string, b: string) => (APART[a]?.includes(b) ?? false) || (APART[b]?.includes(a) ?? false);
export const PORTS = ['NORV', 'SANT', 'ELMA', 'CALD', 'TARO', 'WEST'] as const;
