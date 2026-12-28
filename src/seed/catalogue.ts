import type { AlarmDef, FaultDef, LoopDef, PointDef, PointKind, Role, Source } from '@/engine/core/types';
import type { Catalogue } from '@/engine/core/engine';
import { PARAMS } from './params';

/** Short form for one point: id, text key, unit, kind, digits. */
export function points(system: string, asset: string, rows: [id: string, name: string, unit: string, kind: PointKind, digits?: number, extra?: Partial<PointDef>][], controller?: string): PointDef[] {
  return rows.map(([id, name, unit, kind, digits = 1, extra]) => ({ id, name, unit, kind, digits, system, asset, source: 'simulated' as Source, staleAfter: 30, trend: kind !== 'DO', controller, ...extra }));
}
export const alarm = (code: string, system: string, asset: string, priority: 1 | 2 | 3 | 4, point: string, when: AlarmDef['when'], limit: AlarmDef['limit'], delay = 5, deadband = 0, root?: string): AlarmDef => ({ code, system, asset, priority, point, when, limit, delay, deadband, root });

const L = PARAMS.limits;
const POINTS: PointDef[] = [
  ...points('sea', 'SEA', [
    ['ENV.TIDE', 'tide', 'm', 'AI', 2], ['ENV.WIND', 'wind', 'm/s', 'AI', 1], ['ENV.GUST', 'gust', 'm/s', 'AI', 1], ['ENV.WDIR', 'wdir', '°', 'AI', 0],
    ['ENV.VIS', 'vis', 'm', 'AI', 0], ['ENV.RAIN', 'rain', 'mm/h', 'AI', 1], ['ENV.HS', 'hs', 'm', 'AI', 2], ['ENV.HSIN', 'hsin', 'm', 'AI', 2, { source: 'calculated' }],
    ['ENV.TEMP', 'airtemp', '°C', 'AI', 1], ['ENV.CURRENT', 'current', 'm/s', 'AI', 2],
  ], 'MET-1'),
  ...points('water', 'WTR', [
    ['WTR.LEVEL', 'tankLevel', '%', 'AI', 1], ['WTR.PRESS', 'pressure', 'bar', 'AI', 2], ['WTR.IN', 'inflow', 'm³/h', 'AI', 0], ['WTR.OUT', 'outflow', 'm³/h', 'AI', 0],
    ['WTR.SPEED', 'pumpSpeed', '%', 'AO', 0], ['WTR.VALVE', 'valve', '%', 'AO', 0], ['WTR.KW', 'power', 'kW', 'AV', 0, { source: 'calculated' }],
  ], 'PLC-WTR'),
  ...points('water', 'WTR-P1', [['WTR-P1.RUN', 'running', '', 'DI', 0]], 'PLC-WTR'),
  ...points('water', 'WTR-P2', [['WTR-P2.RUN', 'running', '', 'DI', 0]], 'PLC-WTR'),
  ...points('yard', 'YARD', [['YRD.TEU', 'yardTeu', 'TEU', 'AV', 0, { source: 'calculated', staleAfter: 200 }], ['YRD.DENS', 'yardDensity', '%', 'AV', 1, { source: 'calculated', staleAfter: 200 }], ['YRD.PLUGS', 'plugs', '', 'AV', 0, { source: 'calculated', staleAfter: 200 }]], 'YARD-SYS'),
];
const ALARMS: AlarmDef[] = [
  alarm('ENV-WIND-H', 'sea', 'SEA', 3, 'ENV.GUST', 'above', L.craneWarn, 10, 2),
  alarm('ENV-WIND-HH', 'sea', 'SEA', 1, 'ENV.GUST', 'above', L.craneStop, 5, 2),
  alarm('ENV-FOG', 'sea', 'SEA', 2, 'ENV.VIS', 'below', L.fogStop, 60, 300),
  alarm('ENV-WAVE', 'sea', 'SEA', 2, 'ENV.HS', 'above', L.pilotWave, 60, 0.3),
  alarm('WTR-LEVEL-L', 'water', 'WTR', 2, 'WTR.LEVEL', 'below', 35, 30, 3),
  alarm('WTR-LEVEL-H', 'water', 'WTR', 3, 'WTR.LEVEL', 'above', 96, 30, 2),
  alarm('YRD-DENS-H', 'yard', 'YARD', 3, 'YRD.DENS', 'above', 80, 60, 1),
  alarm('WTR-PRESS-L', 'water', 'WTR', 2, 'WTR.PRESS', 'below', 3.2, 20, 0.4),
];
const LOOPS: LoopDef[] = [
  { id: 'WTR.PC', name: 'waterPressure', system: 'water', asset: 'WTR', controller: 'PLC-WTR', pv: 'WTR.PRESS', unit: 'bar', sp: PARAMS.water.sp, min: 2, max: 6.5, outMin: 0, outMax: 100, kp: 6, ti: 9, direct: false, start: 84 },
  { id: 'WTR.LC', name: 'waterLevel', system: 'water', asset: 'WTR', controller: 'PLC-WTR', pv: 'WTR.LEVEL', unit: '%', sp: PARAMS.water.levelSp, min: 20, max: 92, outMin: 0, outMax: 100, kp: 14, ti: 1800, direct: false, start: 22 },
];
const FAULTS: FaultDef[] = [
  { type: 'pump.trip', target: 'WTR-P1', system: 'water', severity: false }, { type: 'pump.trip', target: 'WTR-P2', system: 'water', severity: false },
  { type: 'supply.lost', target: 'WTR-IN', system: 'water', severity: false }, { type: 'pipe.burst', target: 'WTR-NET', system: 'water', severity: true },
];
const see = ['alarm.comment'];
export const ROLES: Record<Role, string[]> = {
  administrator: ['*'],
  duty: ['alarm.*', 'loop.*', 'weather.*', 'fault.*', 'water.*'],
  vts: ['alarm.*'],
  planner: ['alarm.ack', ...see],
  engineer: ['alarm.*', 'loop.*', 'water.*', 'fault.*'],
  safety: ['alarm.*', 'fault.*'],
  student: ['*'],
  viewer: [],
};
export const CATALOGUE: Catalogue = { start: PARAMS.start - PARAMS.warmUp, localOffset: PARAMS.localOffset, points: POINTS, alarms: ALARMS, loops: LOOPS, faults: FAULTS, roles: ROLES };
