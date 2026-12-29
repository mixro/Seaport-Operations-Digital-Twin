import type { P2 } from './site';

/** Teaching values for spills, fire, rescue, security, drains, dredging and the emergency plan. docs/SOURCES.md says which are checked. */

// Oil on water -----------------------------------------------------------------------------------------------------------
/** `light` is the part that evaporates, `half` the hours in which half of it is gone, `mix` how easily waves mix it into the water. */
export const OILS = { petrol: { light: 0.98, half: 0.7, mix: 0.6 }, jet: { light: 0.85, half: 3, mix: 0.5 }, diesel: { light: 0.42, half: 9, mix: 0.45 }, fuel: { light: 0.08, half: 30, mix: 0.05 } } as const;
export type Oil = keyof typeof OILS;
export const SPILL = {
  wind: 0.03, current: 1, // part of the wind speed and of the current that moves the oil
  cell: 40, parcels: 700, dt: 10,
  /** Thickness in mm where the look changes: silver, rainbow, dark. */ look: [0.0001, 0.0003, 0.1],
  escape: 0.35, waves: 0.6, // m/s across the barrier, m of waves in the basin
  report: 240, boats: 3.2, tank: 30, rate: 22, base: [2010, -70] as P2, // seconds to the first report, m/s, m3, m3/h in thick oil
} as const;
/** Floating barriers. Each has a place where it helps, and the seconds needed to lay it. */
export const BOOMS: { id: string; line: P2[]; lay: number }[] = [
  { id: 'BOOM-J', line: [[-1110, -236], [-1110, -330], [-790, -330], [-790, -236]], lay: 1200 },
  { id: 'BOOM-R', line: [[-1449, -300], [-1290, -170], [-1180, -2]], lay: 1500 },
  { id: 'BOOM-I', line: [[1885, -2], [1885, -110], [1985, -110], [1985, -2]], lay: 900 },
  { id: 'BOOM-Q', line: [[840, -2], [840, -95], [-20, -95], [-20, -2]], lay: 2400 },
];
/** Places that must stay clean. The reed bed grows in the still western corner, the water intake cools the power equipment. */
export const PROTECT = [{ id: 'REEDS', x0: -1450, x1: -1180, y0: -170, y1: 0 }, { id: 'INTAKE', x0: 1885, x1: 1985, y0: -110, y1: 0 }, { id: 'BEACH', x0: 2290, x1: 3400, y0: -160, y1: 20 }] as const;
export type Protected = (typeof PROTECT)[number]['id'];
export const SKIMMERS = ['OSR-1', 'OSR-2'] as const;

/** Service roads for the teams, besides the roads of the site. */
export const LANES: P2[][] = [[[870, 512], [1380, 512]], [[960, 512], [960, 540]], [[-1105, 520], [-1105, 250]], [[-1290, 345], [-920, 345]], [[-560, 48], [1375, 48]], [[-400, 210], [-103, 210]], [[-103, 101], [-103, 520]], [[-315, 520], [-315, 556]], [[820, 340], [1375, 340]], [[-950, 20], [-950, -215]], [[1375, 40], [1860, 40]]];

// Teams --------------------------------------------------------------------------------------------------------------------
export type UnitKind = 'fire' | 'foam' | 'med' | 'haz' | 'boat' | 'guard' | 'patrol' | 'city';
export interface UnitDef { id: string; kind: UnitKind; home: P2; crew: number; out: number; v: number; water?: number }
/** Seconds to leave, metres a second, litres a minute that the crew can put on a fire. */
export const UNITS: UnitDef[] = [
  { id: 'FIRE-1', kind: 'fire', home: [948, 542], crew: 5, out: 75, v: 13, water: 3000 }, { id: 'FIRE-2', kind: 'fire', home: [960, 542], crew: 5, out: 75, v: 13, water: 3000 }, { id: 'FOAM-1', kind: 'foam', home: [972, 542], crew: 3, out: 90, v: 11, water: 5000 },
  { id: 'MED-1', kind: 'med', home: [990, 548], crew: 2, out: 60, v: 14 }, { id: 'MED-2', kind: 'med', home: [990, 556], crew: 2, out: 60, v: 14 }, { id: 'HAZ-1', kind: 'haz', home: [990, 566], crew: 6, out: 180, v: 11 },
  { id: 'RESCUE-1', kind: 'boat', home: [2060, -34], crew: 3, out: 90, v: 12 }, { id: 'PATROL-1', kind: 'patrol', home: [2110, -34], crew: 3, out: 45, v: 13 },
  { id: 'GUARD-1', kind: 'guard', home: [600, 655], crew: 2, out: 30, v: 12 }, { id: 'GUARD-2', kind: 'guard', home: [1400, 170], crew: 2, out: 30, v: 12 },
  { id: 'CITY-1', kind: 'city', home: [2600, 750], crew: 6, out: 240, v: 15, water: 3500 }, { id: 'CITY-2', kind: 'city', home: [2640, 750], crew: 6, out: 300, v: 15, water: 3500 },
];
export const FIRE = {
  main: { set: 9, jockey: 8.2, low: 7, kw: 220 }, pump: 6000, /** l/min for each */ start: { electric: 8, diesel: 15 }, reserve: 1200, // m3 that only the fire pumps may take
  foam: { stock: 14, /** m3 of concentrate */ mix: 0.03, fixed: 4.1, mobile: 6.5, /** l/min for each m2 */ hold: 1500 },
  tank: { area: 707, full: 1500, neighbour: 5400 }, sprinkler: { rate: 12.5, area: 260 }, /** l/min that a tug puts on a ship */ tug: 2500, city: 0.35,
} as const;
/** Fire zones: detectors, and what the fire panel must do. Actions that a zone does not have stay out of the table. */
export const ZONES = [
  { id: 'Z-TANK', at: [-1105, 345], r: 330, acts: ['siren', 'stopLiquid', 'pumps', 'cooling', 'foam', 'brigade'] }, { id: 'Z-JETTY', at: [-950, -235], r: 160, acts: ['siren', 'stopLiquid', 'pumps', 'cooling', 'boat'] },
  { id: 'Z-STORE', at: [-290, 230], r: 180, acts: ['siren', 'stopBelts', 'pumps', 'vent', 'brigade'] }, { id: 'Z-SHIP', at: [400, -25], r: 420, acts: ['siren', 'stopWork', 'pumps', 'boat', 'brigade'] }, { id: 'Z-DG', at: [130, 356], r: 130, acts: ['siren', 'stopWork', 'cordon', 'brigade'] },
  { id: 'Z-WARE', at: [1100, 105], r: 130, acts: ['siren', 'stopWork', 'pumps', 'sprinkler', 'brigade'] }, { id: 'Z-CARS', at: [1098, 292], r: 210, acts: ['siren', 'stopWork', 'pumps', 'brigade'] }, { id: 'Z-CRUISE', at: [1595, 80], r: 170, acts: ['siren', 'evacuate', 'pumps', 'sprinkler', 'vent', 'brigade'] },
  { id: 'Z-POC', at: [852, 118], r: 40, acts: ['siren', 'evacuate', 'gas', 'vent', 'brigade'] }, { id: 'Z-SSM', at: [-315, 580], r: 80, acts: ['siren', 'gas', 'vent', 'brigade'] },
] as const;
export type ZoneId = (typeof ZONES)[number]['id'];
export type Act = (typeof ZONES)[number]['acts'][number];
export const ACTS = ['siren', 'stopLiquid', 'stopBelts', 'stopWork', 'evacuate', 'cordon', 'pumps', 'sprinkler', 'cooling', 'foam', 'gas', 'vent', 'boat', 'brigade'] as const satisfies readonly Act[];

/** Kinds of incident: which teams go, how many, and the work in seconds after they arrive. */
export type IncidentKind = 'tankFire' | 'shipFire' | 'shedFire' | 'carFire' | 'gas' | 'dg' | 'mob' | 'crane' | 'collision' | 'smokeFire';
export const INCIDENTS: Record<IncidentKind, { zone: ZoneId | null; need: Partial<Record<UnitKind, number>>; water: number; /** l/min to win */ grow: number; /** seconds from small to full */ work: number; hurt: [number, number]; r: number }> = {
  tankFire: { zone: 'Z-TANK', need: { foam: 1, fire: 2, city: 2, med: 1 }, water: 4600, grow: 900, work: 1800, hurt: [0, 1], r: 220 },
  shipFire: { zone: 'Z-SHIP', need: { fire: 2, city: 1, med: 1, boat: 1 }, water: 5200, grow: 2700, work: 3600, hurt: [0, 2], r: 130 },
  shedFire: { zone: 'Z-WARE', need: { fire: 2, city: 1, med: 1 }, water: 3500, grow: 1100, work: 1500, hurt: [0, 1], r: 120 },
  carFire: { zone: 'Z-CARS', need: { fire: 1 }, water: 1500, grow: 1500, work: 2700, hurt: [0, 0], r: 60 },
  smokeFire: { zone: null, need: { fire: 1 }, water: 900, grow: 2400, work: 700, hurt: [0, 0], r: 40 },
  gas: { zone: 'Z-JETTY', need: { fire: 1, haz: 1 }, water: 0, grow: 600, work: 900, hurt: [0, 0], r: 250 },
  dg: { zone: 'Z-DG', need: { haz: 1, fire: 1, med: 1 }, water: 0, grow: 600, work: 2400, hurt: [0, 0], r: 100 },
  mob: { zone: null, need: { boat: 1, med: 1 }, water: 0, grow: 0, work: 120, hurt: [1, 1], r: 0 },
  crane: { zone: null, need: { fire: 2, med: 2 }, water: 0, grow: 0, work: 3000, hurt: [1, 2], r: 90 },
  collision: { zone: null, need: { boat: 1, med: 1 }, water: 0, grow: 0, work: 900, hurt: [1, 2], r: 250 },
};

// Rain, drains and used water ----------------------------------------------------------------------------------------------
/** Areas that drain together. `low` is the level in m at which water stands on the ground, `sill` the bottom of the outfall. */
export const DRAINS = [
  { id: 'DR-1', ha: 8.6, x: 262, low: 4.72, col: 0 }, { id: 'DR-2', ha: 8.6, x: 524, low: 4.78, col: 1 }, { id: 'DR-3', ha: 8.2, x: 890, low: 4.8, col: 2 },
  { id: 'DR-4', ha: 7.5, x: -470, low: 4.85, col: -1 }, { id: 'DR-5', ha: 9.5, x: -1210, low: 4.7, col: -1 }, { id: 'DR-6', ha: 8.8, x: 1345, low: 4.82, col: -1 },
] as const;
export type DrainId = (typeof DRAINS)[number]['id'];
export const RAIN = { runoff: 0.9, sill: 0.6, pit: 520, /** m3 for each metre of water level in pits and pipes */ pipe: 0.15, /** m2 */ pump: 0.24, /** m3/s */ pumpKw: 45, first: 260, /** m3 of the first dirty rain */ treat: 30, /** m3/h */ limit: 5, /** mg/l of oil that may go out */ edge: 0.35, /** m of water that stays behind the quay edge */ socket: 0.04, stop: 0.12 } as const; // m of water for sockets and machines
export const SEWAGE = { tank: 900, flow: 26, /** m3/h that the plant can clean */ people: 7, oxygen: 2, air: 60, reuse: 400, use: 9 } as const;

// Dredging and structures ----------------------------------------------------------------------------------------------------
export const DREDGE = { hopper: 3000, bulk: 1.5, /** m3 in the hopper for each m3 of seabed */ load: 4500, /** s */ v: 6, dump: 900, area: 250 * 363, clear: 600, turbid: { limit: 100, reach: 0.35 }, cost: 5.5, home: [2212, -78] as P2, ground: [-3200, -7600] as P2 } as const;
export const WORKS = { scour: { warn: 1, repair: 21600 }, cp: { good: -0.85, off: -0.55 }, rail: { warn: 10, repair: 14400 }, overtop: 0.4 } as const;

// Security -------------------------------------------------------------------------------------------------------------------
export const LEVELS = [{ guards: 8, check: 0.1, lane: 1, ship: 0, patrol: 7200, visitors: true }, { guards: 14, check: 0.3, lane: 1.7, ship: 600, patrol: 3600, visitors: true }, { guards: 22, check: 1, lane: 3.2, ship: 1800, patrol: 1200, visitors: false }] as const;
export const DOORS = [{ id: 'DOOR-1', at: [852, 104], zone: 'POC' }, { id: 'DOOR-2', at: [852, 72], zone: 'VTS' }, { id: 'DOOR-3', at: [-315, 556], zone: 'SS-M' }, { id: 'DOOR-4', at: [1500, 109], zone: 'CRUISET' }, { id: 'DOOR-5', at: [-760, 320], zone: 'LIQCTRL' }, { id: 'DOOR-6', at: [1090, 531], zone: 'WTR-B' }] as const;
export const FENCE: { id: string; line: P2[] }[] = [
  { id: 'FENCE-1', line: [[-1450, 0], [-1450, 725]] }, { id: 'FENCE-2', line: [[-1450, 725], [-700, 725]] }, { id: 'FENCE-3', line: [[-700, 725], [60, 725]] }, { id: 'FENCE-4', line: [[60, 725], [395, 725]] },
  { id: 'FENCE-5', line: [[700, 725], [1400, 725]] }, { id: 'FENCE-6', line: [[1400, 725], [2280, 725]] }, { id: 'FENCE-7', line: [[2280, 725], [2280, 0]] },
];
export const CAMS = [{ id: 'CAM-1', at: [621, 690], look: [560, 640] }, { id: 'CAM-2', at: [820, 62], look: [400, 20] }, { id: 'CAM-3', at: [-940, 20], look: [-950, -240] }, { id: 'CAM-4', at: [1410, 150], look: [1595, 80] }, { id: 'CAM-5', at: [2200, 110], look: [2060, -40] }, { id: 'CAM-6', at: [-1420, 460], look: [-1450, 725] }, { id: 'CAM-7', at: [98, 553], look: [20, 590] }, { id: 'CAM-8', at: [1375, 610], look: [1400, 725] }] as const;
export type SecKind = 'door' | 'fence' | 'craft' | 'seal' | 'item' | 'camera';
/** The right order of the answer. The point is to look, tell and protect people, and to write it down. */
export const RESPONSE: Record<SecKind, readonly string[]> = { door: ['look', 'send', 'check', 'close', 'record'], fence: ['look', 'send', 'check', 'close', 'record'], craft: ['look', 'call', 'send', 'check', 'record'], seal: ['hold', 'tell', 'check', 'record'], item: ['clear', 'tell', 'send', 'check', 'record'], camera: ['send', 'repair', 'record'] };

// Storm and tsunami plan -------------------------------------------------------------------------------------------------------
/** Hours before the storm, minutes of work. */
export const PLAN = [{ id: 'watch', h: 24, min: 10 }, { id: 'stacks', h: 12, min: 240 }, { id: 'drains', h: 10, min: 90 }, { id: 'ships', h: 8, min: 60 }, { id: 'lines', h: 5, min: 60 }, { id: 'cranes', h: 3, min: 50 }, { id: 'people', h: 1.5, min: 30 }] as const;
export type PlanItem = (typeof PLAN)[number]['id'];
export const WAVE = { lead: 5400, height: 2.2, period: 1080, waves: 4, need: ['stop', 'crews', 'ships', 'gates', 'ground'] } as const;
