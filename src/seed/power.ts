import type { ShipKind } from './ships';
import { MASTS, type P2 } from './site';

/** Teaching values for the electrical network. docs/SOURCES.md says which are checked. */
export const POWER = {
  grid: 33, bus: 11, hz: 50,
  tx: { mva: 40, x: 0.12, noLoad: 28, copper: 190, warn: 85, trip: 125 }, // reactance per unit, losses in kW, limits in %
  cable: { mva: 30, r: 0.045, x: 0.07 }, // each section of the ring, with cables in parallel. Ohm.
  gen: { n: 3, mw: 2.5, start: [5, 7], sync: 4, cool: 300, tank: 60000, litre: 0.25 }, // seconds, litres, litres per kWh
  solar: { mwp: 6 },
  battery: { mwh: 4, mw: 2, eff: 0.94, limit: 13 }, // discharges when the grid gives more than the limit, in MW
  ups: { kw: 220, minutes: 30, charge: 60 },
  auto: { lost: 2, back: 60, step: 3, stage: 5 }, // seconds
  peak: 6, // MVA kept free for crane peaks and refrigerated containers that start again
  firm: 34, // MVA that may be planned on one transformer, 85 % of its size
  co2: { grid: 0.35, ship: 0.69, gen: 0.7 }, nox: { ship: 13.9 }, cost: { grid: 0.13, ship: 0.19 }, // kg/kWh, g/kWh, money per kWh
} as const;

/** Load classes in the order in which they get power back. The last ones are switched off first. */
export const CLASSES = ['short', 'essential', 'normal', 'shore'] as const;
export type LoadClass = (typeof CLASSES)[number];
export const SS = ['SS-1', 'SS-2', 'SS-3', 'SS-4', 'SS-5', 'SS-6'] as const;
export type SubId = (typeof SS)[number];
/** Steady loads in kW. Cranes, refrigerated containers, pumps, lamps and ships are added from what they really do. */
export const BASE: Record<SubId, Partial<Record<LoadClass, number>>> = {
  'SS-1': { short: 45, essential: 160, normal: 240 }, 'SS-2': { short: 30, essential: 60, normal: 210 }, 'SS-3': { short: 25, essential: 50, normal: 130 },
  'SS-4': { short: 25, essential: 60, normal: 150 }, 'SS-5': { short: 40, essential: 140, normal: 900 }, 'SS-6': { short: 90, essential: 240, normal: 520 },
};
/** Load of a terminal while a ship works there, kW. */
export const TERMINAL: Partial<Record<string, [SubId, number]>> = { JETTY: ['SS-1', 1500], BULK: ['SS-2', 2300], MP: ['SS-5', 420], CRUISE: ['SS-5', 1100] };
/** Where each substation stands and which part of the ring joins it to the next. CAB-1 starts at bus A, CAB-7 ends at bus B. */
export const SUB_AT: Record<SubId, P2> = { 'SS-1': [-600, 300], 'SS-2': [-470, 72], 'SS-3': [-112, 122], 'SS-4': [905, 72], 'SS-5': [1398, 92], 'SS-6': [1010, 527] };
export const CABLES = ['CAB-1', 'CAB-2', 'CAB-3', 'CAB-4', 'CAB-5', 'CAB-6', 'CAB-7'] as const;
/** Every switch in the network. Each cable has one at both ends. */
export const SWITCHES = ['Q-IN1', 'Q-IN2', 'Q-BC', 'Q-GEN', ...CABLES.flatMap((_, i) => [`Q-${i + 1}A`, `Q-${i + 1}B`])] as const;
export const NORMAL_OPEN = ['Q-BC', 'Q-GEN', 'Q-5B'];
/** STS cranes 1 to 3 hang on substation 3, the others on 4. Yard cranes and refrigerated blocks likewise. */
export const subOfCrane = (kind: 'sts' | 'rtg' | 'rmg', n: number, row: number): SubId => (kind === 'rmg' ? 'SS-6' : kind === 'sts' ? (n <= 3 ? 'SS-3' : 'SS-4') : row < 4 ? 'SS-3' : 'SS-4');
export const subOfReefer = (block: number): SubId => (block % 3 === 0 ? 'SS-3' : 'SS-4');
/** Each lighting mast has a nearest substation. One in four is essential and stays on with the generators. */
const near = (p: P2): SubId => { let best: SubId = 'SS-1', d = Infinity; for (const id of SS) { const [x, y] = SUB_AT[id], q = (x - p[0]) * (x - p[0]) + (y - p[1]) * (y - p[1]); if (q < d) { d = q; best = id; } } return best; };
export const MAST_FEED = MASTS.map((m, i): { sub: SubId; cls: 'essential' | 'normal' } => ({ sub: near(m), cls: i % 4 === 0 ? 'essential' : 'normal' }));
export const MAST_KW = 9.6;

export const SHORE = {
  'SP-C': { berth: 'CT', sub: 'SS-4' as SubId, kv: 6.6, mva: 7.5, kinds: ['large', 'medium'] as ShipKind[], cables: 2 },
  'SP-P': { berth: 'CRUISE', sub: 'SS-5' as SubId, kv: 11, mva: 16, kinds: ['cruise'] as ShipKind[], cables: 4 },
} as const;
export type ShoreId = keyof typeof SHORE;
/** Steps of a shore connection with their time in seconds, and what must be true before the breaker may close. */
export const SHORE_STEPS = ['cable', 'bond', 'plug', 'permit', 'converter', 'earth', 'close', 'transfer'] as const;
export type ShoreStep = (typeof SHORE_STEPS)[number];
export const SHORE_TIME: Record<ShoreStep, number> = { cable: 600, bond: 60, plug: 240, permit: 60, converter: 45, earth: 15, close: 60, transfer: 180 };
export const SHORE_NEEDS = ['moored', 'cable', 'bond', 'loop', 'ship', 'shore', 'earth', 'supply', 'match', 'stop', 'room'] as const;
/** Electrical load of a ship at the berth, kW. */
export const HOTEL: Record<ShipKind, number> = { large: 2600, medium: 1500, feeder: 640, bulk: 280, tanker: 900, car: 900, general: 220, cruise: 9200 };
