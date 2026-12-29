import type { P2 } from './site';
/** Teaching values for climate plants, lifts, port IT, lighting, energy and maintenance. docs/SOURCES.md says which are checked. */

// Climate ---------------------------------------------------------------------------------------------------------------
export const ROOMS = [
  { id: 'AHU-CR', room: 'CRUISET', sub: 'SS-5', cls: 'normal', sp: 24, warn: 28, ua: 14, cap: 26, base: 60, max: 620, fan: 45, at: [1560, 80] as P2 },
  { id: 'AHU-POC', room: 'POC', sub: 'SS-6', cls: 'essential', sp: 22, warn: 27, ua: 1.6, cap: 2.4, base: 34, max: 90, fan: 7, at: [838, 118] as P2 },
  { id: 'AHU-SRV', room: 'SRV-1', sub: 'SS-6', cls: 'essential', sp: 23, warn: 28, ua: 0.7, cap: 1.5, base: 95, max: 170, fan: 11, at: [858, 118] as P2 },
  { id: 'AHU-SS', room: 'SS-M', sub: 'SS-6', cls: 'essential', sp: 27, warn: 35, ua: 2.2, cap: 3.5, base: 38, max: 95, fan: 6, at: [-330, 580] as P2 },
] as const;
export type RoomId = (typeof ROOMS)[number]['id'];
export const COLD = { id: 'COLD', sub: 'SS-5', cls: 'normal', sp: -20, warn: -15, ua: 1.05, cap: 55, base: 5, max: 95, cop: 1.9, at: [1180, 105] as P2 } as const; // kW for each K, kWh for each K, kW
/** Two chillers cool one water circuit. sp and design in °C, cap in kWh for each K. */
export const CHILL = { kw: 520, sp: 7, back: 12, cap: 9, cop: 4.4, pump: 9, start: 90, room: { off: 32, down: 38 }, dirty: 0.55, at: { 'CH-1': [1500, 124], 'CH-2': [1514, 124] } as Record<'CH-1' | 'CH-2', P2> } as const;

// Lifts -----------------------------------------------------------------------------------------------------------------
export const LIFTS = [
  { id: 'LIFT-1', kind: 'terminal', floors: [0, 5, 10], v: 1.6, cap: 16, at: [1480, 50.4] as P2 }, { id: 'LIFT-2', kind: 'terminal', floors: [0, 5, 10], v: 1.6, cap: 16, at: [1484, 50.4] as P2 },
  { id: 'LIFT-3', kind: 'terminal', floors: [0, 5, 10], v: 1.6, cap: 16, at: [1700, 50.4] as P2 }, { id: 'LIFT-4', kind: 'terminal', floors: [0, 5, 10], v: 1.6, cap: 16, at: [1704, 50.4] as P2 },
  { id: 'LIFT-T', kind: 'tower', floors: [0, 40, 44], v: 2.5, cap: 8, at: [856.7, 78] as P2 },
  ...Array.from({ length: 6 }, (_, i) => ({ id: `LIFT-S${i + 1}`, kind: 'crane' as const, floors: [0, 40], v: 0.7, cap: 3, at: [0, 33] as P2 })),
] as const;
export const ESCALATORS = ['ESC-1', 'ESC-2', 'ESC-3', 'ESC-4'] as const;
export const LIFT = { door: 3, dwell: 6, acc: 0.8, rescue: 900, slow: 0.25, person: 1.5 } as const; // seconds, m/s²

// Port IT ---------------------------------------------------------------------------------------------------------------
/** What each system needs. `room` is the server room of the main copy; `spare` tells whether a second copy waits in the other room. */
export const SYSTEMS = [
  { id: 'TOS', needs: ['NET', 'NTP'], room: 1, spare: true, zone: 'office', ctl: ['YARD-SYS', 'CRANE-SYS', 'RAIL-SYS'] },
  { id: 'PCS', needs: ['NET'], room: 1, spare: true, zone: 'office', ctl: ['CUS-SYS'] },
  { id: 'MSW', needs: ['PCS'], room: 1, spare: true, zone: 'office', ctl: [] },
  { id: 'GATEIT', needs: ['NET', 'TOS'], room: 1, spare: false, zone: 'office', ctl: ['GATE-SYS'] },
  { id: 'VTSS', needs: ['NET', 'NTP'], room: 2, spare: true, zone: 'control', ctl: ['VTS-SYS'] },
  { id: 'SCADA', needs: ['NET', 'NTP'], room: 2, spare: true, zone: 'control', ctl: ['SCADA-E', 'PLC-WTR', 'PLC-DRN', 'DDC-CR', 'DDC-POC', 'DDC-SRV', 'DDC-SS', 'DDC-CHW', 'DDC-COLD'] },
  { id: 'CRNPLC', needs: ['5G'], room: 0, spare: false, zone: 'control', ctl: [] },
  { id: 'CNVPLC', needs: [], room: 0, spare: false, zone: 'control', ctl: [] },
  { id: 'POS', needs: ['5G', 'NTP'], room: 1, spare: false, zone: 'control', ctl: [] },
  { id: 'RFM', needs: ['5G'], room: 1, spare: false, zone: 'control', ctl: [] },
  { id: 'VHF', needs: [], room: 0, spare: true, zone: 'radio', ctl: [] },
  { id: 'WIFI', needs: ['NET'], room: 0, spare: false, zone: 'radio', ctl: [] },
  { id: '5G', needs: ['NET'], room: 2, spare: false, zone: 'radio', ctl: [] },
  { id: 'NTP', needs: ['NET'], room: 1, spare: true, zone: 'control', ctl: [] },
  { id: 'BKP', needs: [], room: 2, spare: false, zone: 'backup', ctl: [] },
] as const;
export type SysId = (typeof SYSTEMS)[number]['id'];
export const SWITCHES_IT = ['NET-A', 'NET-B'] as const;
export const IT = {
  failover: 75, boot: 240, warm: 32, hot: 38, // seconds, °C in the server room
  paper: 45, gate: 2.4, wrong: 0.045, fix: 6, // more seconds for each lift by radio and paper, factor at the gate, share of wrong boxes, records corrected each minute
  drift: 0.004, driftMax: 0.5, driftGps: 6, // seconds of clock error each second, limit in s, metres of position error
} as const;
/** One container move and the systems it passes. ms is the usual time for each message. */
export const HOPS = [
  { id: 'book', sys: 'PCS', ms: 900 }, { id: 'slot', sys: 'TOS', ms: 220 }, { id: 'gate', sys: 'GATEIT', ms: 640 }, { id: 'radio', sys: '5G', ms: 24 }, { id: 'job', sys: 'POS', ms: 60 },
  { id: 'lift', sys: 'CRNPLC', ms: 12 }, { id: 'done', sys: 'TOS', ms: 180 }, { id: 'papers', sys: 'MSW', ms: 1500 },
] as const;
/** Answer to harmful software: only defence and safe recovery, in this order. */
export const CYBER = ['isolate', 'manual', 'clean', 'restore', 'access', 'open'] as const;
export type CyberStep = (typeof CYBER)[number];
export const CYBER_TIME: Record<CyberStep, number> = { isolate: 60, manual: 120, clean: 3600, restore: 2400, access: 900, open: 300 };

// Lighting and energy ---------------------------------------------------------------------------------------------------
export const LIGHT = { low: 0.3, work: 1, lux: { rest: 8, work: 50 }, sun: 0.03, step: 1 / 240 } as const;
export const ENERGY = {
  diesel: 2.68, petrol: 0, price: { day: 0.14, night: 0.09, diesel: 1.15 }, // kg CO₂ for each litre, money for each kWh and litre
  tractor: { busy: 14, idle: 3, kwh: 42, charger: 0.92 }, truck: { idle: 2.2, busy: 9 }, tug: { idle: 25, busy: 260 }, mhc: { busy: 40, idle: 6 }, loader: 8, // litres an hour; an electric tractor needs kWh for each busy hour
  ship: { sea: 0.63, moor: 0.69, boiler: 0.08 }, day: 24, normal: 9.6,
} as const;
export const USERS = ['cranes', 'yard', 'reefers', 'lights', 'climate', 'terminals', 'water', 'it', 'base', 'fleet', 'shore'] as const;
export type UserId = (typeof USERS)[number];

// Maintenance -----------------------------------------------------------------------------------------------------------
export type Trade = 'mech' | 'elec' | 'marine';
export type Permit = 'height' | 'water' | 'closed' | 'hot' | 'electric';
export interface PartDef { part: string; asset: string; trade: Trade; men: number; hours: number; spare: string; permits: Permit[]; per: 'moves' | 'hours' | 'berth' | 'time'; life: number; stop: number; warn: number }
const each = (ids: readonly string[], d: Omit<PartDef, 'asset'>): PartDef[] => ids.map((asset) => ({ asset, ...d }));
const seq = (p: string, n: number) => Array.from({ length: n }, (_, i) => `${p}-${i + 1}`);
/** life: moves, running hours, berthings or days from 100 to 0 %. */
export const PARTS: PartDef[] = [
  ...each(seq('STS', 6), { part: 'rope', trade: 'mech', men: 4, hours: 5, spare: 'rope', permits: ['height', 'electric'], per: 'moves', life: 9000, warn: 30, stop: 12 }),
  ...each(seq('STS', 6), { part: 'spreader', trade: 'elec', men: 2, hours: 2.5, spare: 'spreader', permits: ['electric'], per: 'moves', life: 14000, warn: 28, stop: 8 }),
  ...each(seq('RTG', 18), { part: 'tyre', trade: 'mech', men: 2, hours: 3, spare: 'tyre', permits: ['electric'], per: 'moves', life: 11000, warn: 25, stop: 8 }),
  ...each(seq('BELT', 3), { part: 'belt', trade: 'mech', men: 3, hours: 6, spare: 'belt', permits: ['closed', 'electric'], per: 'hours', life: 900, warn: 25, stop: 8 }),
  ...each(['WTR-P1', 'WTR-P2'], { part: 'seal', trade: 'mech', men: 1, hours: 2, spare: 'seal', permits: ['electric'], per: 'hours', life: 1400, warn: 25, stop: 8 }),
  ...each(['CH-1', 'CH-2'], { part: 'compressor', trade: 'elec', men: 2, hours: 4, spare: 'filter', permits: ['electric'], per: 'hours', life: 1100, warn: 25, stop: 6 }),
  ...each(['LIFT-1', 'LIFT-2', 'LIFT-3', 'LIFT-4', 'LIFT-T'], { part: 'door', trade: 'elec', men: 1, hours: 1.5, spare: 'door', permits: ['electric', 'height'], per: 'moves', life: 6000, warn: 25, stop: 8 }),
  ...each(['CT', 'BULK', 'MP', 'JETTY', 'CRUISE'], { part: 'fender', trade: 'marine', men: 3, hours: 5, spare: 'fender', permits: ['water', 'hot'], per: 'berth', life: 120, warn: 30, stop: 0 }),
  ...each(['BUOY-R6', 'BUOY-G11'], { part: 'lamp', trade: 'marine', men: 2, hours: 2, spare: 'lamp', permits: ['water'], per: 'time', life: 60, warn: 30, stop: 0 }),
];
export const partId = (p: Pick<PartDef, 'asset' | 'part'>) => `${p.asset}:${p.part}`;
export const CREWS: Record<Trade, { day: number; night: number }> = { mech: { day: 10, night: 4 }, elec: { day: 6, night: 3 }, marine: { day: 4, night: 0 } };
export const STOCK: Record<string, { have: number; min: number; days: number; cost: number }> = { rope: { have: 3, min: 2, days: 3, cost: 21000 }, spreader: { have: 2, min: 1, days: 5, cost: 46000 }, tyre: { have: 8, min: 4, days: 2, cost: 5200 }, belt: { have: 1, min: 1, days: 4, cost: 18000 }, seal: { have: 4, min: 2, days: 1, cost: 600 }, filter: { have: 4, min: 2, days: 1, cost: 900 }, door: { have: 3, min: 1, days: 2, cost: 1400 }, fender: { have: 2, min: 1, days: 6, cost: 32000 }, lamp: { have: 4, min: 2, days: 2, cost: 1100 } };
/** What must be true before work under each permit may start. */
export const CHECKS: Record<Permit, readonly string[]> = { height: ['harness', 'wind', 'zone'], water: ['jacket', 'boat', 'daylight'], closed: ['air', 'guard', 'zone'], hot: ['nogas', 'extinguisher', 'watch'], electric: ['lock', 'dead', 'zone'] };
export const WORK = { windMax: 12, travel: 600, permit: 420, isolate: 300, test: 600, rate: 48 } as const; // m/s, seconds, money an hour
