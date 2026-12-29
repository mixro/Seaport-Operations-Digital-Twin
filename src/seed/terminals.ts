import type { P2 } from './site';

/** Teaching values for the dry bulk, general cargo, liquid bulk, vehicle and cruise terminals. docs/SOURCES.md says which are checked. */
export const GRAINS = ['wheat', 'maize', 'soya'] as const;
export type Grain = (typeof GRAINS)[number];
export const BULK = {
  hatches: 7, hatchX: (i: number) => 83 - i * 25.5, /** metres along the ship from its middle to the bow, which points west */
  grab: 15, clean: 6, cycle: 54, hopper: 60, feed: 0.36, // tonnes, seconds, tonnes per second
  unloader: { v: 0.4, apart: 28, x0: -420, x1: -170 },
  belts: [{ id: 'BELT-1', L: 280 }, { id: 'BELT-2', L: 120 }, { id: 'BELT-3', L: 138 }] as const, belt: { v: 3.15, cap: 2400, slip: 0.8, run: 12 }, // m/s, t/h, part of the normal speed, seconds to reach speed
  chute: 6, silo: 8000, store: 36000, truck: 27, train: { wagons: 24, load: 66, pitch: 14 }, truckRate: 0.14, trainRate: 0.3, // tonnes, tonnes per second
  bearing: { alarm: 70, trip: 90 }, dust: { alarm: 8, trip: 12.5, explosive: 50 }, silo_: { warn: 32 }, rain: 1.5,
  perDay: { trucks: 178, trains: [1, 13] },
} as const;
/** Lifting capacity of a mobile harbour crane by outreach. Metres, tonnes. */
export const CHART: [number, number][] = [[11, 104], [18, 96], [22, 78], [26, 62], [30, 51], [35, 42], [40, 35], [48, 26]];
export const CARGO = {
  kinds: { steel: { t: 20, cycle: 190 }, timber: { t: 9, cycle: 160 }, bags: { t: 8, cycle: 145 }, project: { t: 46, cycle: 1500 } },
  stacks: 22, stackX: (i: number) => 985 + (i % 11) * 24, stackY: (i: number) => (i < 11 ? 34 : 47), stack: 1000, crane: { y: 15, v: 0.6 }, truck: 25, truckTime: 600, perDay: 150, plan: 1200, wind: 16,
} as const;
export type Goods = keyof typeof CARGO.kinds;
export const GOODS = Object.keys(CARGO.kinds) as Goods[];

export const PRODUCTS = { petrol: { rho: 745, flash: -40, color: '#d9a441' }, jet: { rho: 800, flash: 38, color: '#5b8fb9' }, diesel: { rho: 840, flash: 60, color: '#8a6d3b' } } as const;
export type Product = keyof typeof PRODUCTS;
export const TANK_PRODUCT = (i: number): Product => (i < 4 ? 'petrol' : i < 8 ? 'jet' : 'diesel');
export const LIQUID = {
  area: Math.PI * 15 * 15, high: 13.6, /** first alarm, m */ trip: 14, /** independent switch, m */ low: 0.9, height: 14.5,
  line: { L: 820, d: 0.5, a: 1000, f: 0.016 }, rate: { slow: 280, full: 2400, top: 1200 }, // m, m, m/s, friction, m3/h
  pressure: { work: 10, max: 15 }, // bar
  arms: 4, steps: { access: 600, checklist: 1500, insulation: 300, arms: 2400, leak: 600, lineup: 420, slow: 900, full: 0, topping: 0, drain: 1200, disconnect: 1500 },
  move: { warn: 1.5, esd1: 2.5, esd2: 3.5 }, // m
  truck: 35, truckRate: 0.028, perDay: 62, pipe: 132, // m3, m3/s, trucks a day, m3/h to the pipeline
  pump: 3,
} as const;
export const LIQ_STEPS = Object.keys(LIQUID.steps) as (keyof typeof LIQUID.steps)[];
export type LiqStep = (typeof LIQ_STEPS)[number];
export const CHECKS = ['moored', 'access', 'radio', 'fire', 'scuppers', 'stop', 'plan', 'smoking'] as const;

export const RORO = {
  gangs: 3, drivers: 9, cycle: 520, /** seconds for one car and the ride back */ ramp: { L: 38, sill: 13, warn: 9, stop: 12 }, // m, m above the keel line, percent
  yard: { rows: 12, cols: 148, x0: 906.3, dx: 2.6, y0: 165, dy: 21, deep: 3 }, cap: 5000, damage: 0.015, ev: 0.25, transporter: 8, load: 1500, perDay: 51,
} as const;
export const CRUISE = {
  gangway: 560, /** people an hour for each */ slope: { warn: 14, stop: 18 }, passport: 75, /** people an hour for each counter */ security: 170, /** people an hour for each lane */ luggage: 14, /** pieces a minute for each crew */
  counters: 16, lanes: 6, gates: 2, bus: 45, taxi: 3, pax: [2300, 3200], shop: 0.35,
} as const;

/** Roads of the terminals, one way each. Trucks appear and leave far outside the port. */
export interface RoadWay { line: P2[]; bays: P2[] }
export const WAYS = {
  grain: { line: [[-3200, 516.8], [-718.2, 516.8], [-718.2, 106.8], [-556.8, 106.8], [-556.8, 233.2], [-711.8, 233.2], [-711.8, 523.2], [-3200, 523.2]], bays: [[-556.8, 188], [-556.8, 160]] },
  fuel: { line: [[-3200, 474.8], [-801.2, 474.8], [-801.2, 208], [-794.8, 201], [-788.4, 208], [-788.4, 481.2], [-3200, 481.2]], bays: [[-801.2, 252], [-801.2, 276]] },
  cargo: { line: [[1368.4, 1150], [1368.4, 145], [966, 145], [966, 70], [1381.6, 70], [1381.6, 1150]], bays: [[1240, 70], [1160, 70], [1080, 70], [1000, 70]] },
  cars: { line: [[1368.4, 1150], [1368.4, 153], [958, 153], [958, 70], [1381.6, 70], [1381.6, 1150]], bays: [[1110, 153], [1190, 153]] },
  bus: { line: [[1371.8, 1150], [1371.8, 136], [1762, 136], [1762, 200], [1378.2, 200], [1378.2, 1150]], bays: [[1690, 136], [1666, 136], [1642, 136], [1618, 136], [1594, 136], [1570, 136], [1546, 136], [1522, 136]] },
} satisfies Record<string, RoadWay>;
export type WayId = keyof typeof WAYS;
/** Siding for grain trains. The engine pushes the train in, and each wagon stops under the loading spout. */
export const SIDING: P2[] = [[-3000, 694], [-905, 634], [-640, 522], [-525, 455], [-525, 84]];
export const SPOUT = 424;
/** Services that a ship can order. */
export const SERVICES = ['bunker', 'water', 'stores', 'waste', 'sewage', 'oily', 'crew'] as const;
export type Service = (typeof SERVICES)[number];
export const BUNKER_CHECKS = ['quantity', 'space', 'hose', 'scuppers', 'stopTest', 'talk', 'fire', 'weather'] as const;
export const SERVE = { rate: { bunker: 380, water: 55, stores: 26, waste: 18, sewage: 50, oily: 20, crew: 12 } satisfies Record<Service, number>, /** units an hour */ barge: { L: 62, B: 12, cap: 2600, speed: 2.6, home: [1880, -46] as P2 }, wind: 13, wave: 1.2 } as const;
/** Fuels for ships, for comparison only. Energy MJ/kg, density t/m3, carbon dioxide from the funnel in g/MJ. */
export const FUELS = [
  { id: 'vlsfo', mj: 41.2, rho: 0.95, temp: 45, co2: 77 }, { id: 'lng', mj: 48, rho: 0.45, temp: -162, co2: 57 }, { id: 'methanol', mj: 19.9, rho: 0.79, temp: 15, co2: 69 }, { id: 'ammonia', mj: 18.6, rho: 0.68, temp: -33, co2: 0 },
] as const;
