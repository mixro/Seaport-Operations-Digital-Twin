import type { AlarmDef, FaultDef, LoopDef, PointDef, PointKind, Role, Source } from '@/engine/core/types';
import type { Catalogue } from '@/engine/core/engine';
import { BERTHS } from './site';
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
  ...points('vts', 'VTS', [
    ['VTS.MOVING', 'moving', '', 'AV', 0, { source: 'calculated' }], ['VTS.ANCHOR', 'anchored', '', 'AV', 0, { source: 'calculated' }], ['VTS.GAP', 'gap', 'm', 'AV', 0, { source: 'calculated' }],
    ['VTS.STATE', 'channelState', '', 'AV', 0, { source: 'calculated', trend: false }], ['VTS.STUCK', 'stuck', '', 'DI', 0, { labels: { true: 'common.yes', false: 'common.no' } }],
  ], 'VTS-SYS'),
  ...points('channel', 'CHANNEL', [['CHN.UKC', 'ukc', 'm', 'AV', 2, { source: 'calculated' }], ['CHN.OUTER', 'outerDepth', 'm', 'AV', 2, { source: 'calculated' }], ['CHN.INNER', 'innerDepth', 'm', 'AV', 2, { source: 'calculated' }], ['CHN.SILT', 'silt', 'm', 'AV', 2, { source: 'calculated' }]], 'VTS-SYS'),
  ...points('pilot', 'TUGBASE', [['TUG.FREE', 'tugsFree', '', 'AV', 0, { source: 'calculated' }], ['PIL.FREE', 'pilotsFree', '', 'AV', 0, { source: 'calculated' }]], 'VTS-SYS'),
  ...BERTHS.flatMap((b) => points('pilot', b.id, [[`MOOR.${b.id}`, 'lineLoad', '%', 'AI', 0]], 'HOOK-SYS')),
  ...points('sea', 'AIDS', [['AID.DARK', 'aidsDark', '', 'AV', 0, { source: 'calculated' }], ['AID.OFF', 'aidsOff', '', 'AV', 0, { source: 'calculated' }], ['AID.BATT', 'aidsBattery', '%', 'AI', 0]], 'AID-SYS'),
  ...points('yard', 'YARD', [['YRD.TEU', 'yardTeu', 'TEU', 'AV', 0, { source: 'calculated', staleAfter: 200 }], ['YRD.DENS', 'yardDensity', '%', 'AV', 1, { source: 'calculated', staleAfter: 200 }], ['YRD.PLUGS', 'plugs', '', 'AV', 0, { source: 'calculated', staleAfter: 200 }]], 'YARD-SYS'),
];
const ALARMS: AlarmDef[] = [
  alarm('ENV-WIND-H', 'sea', 'SEA', 3, 'ENV.GUST', 'above', L.craneWarn, 10, 2),
  alarm('ENV-WIND-HH', 'sea', 'SEA', 1, 'ENV.GUST', 'above', L.craneStop, 5, 2),
  alarm('ENV-FOG', 'sea', 'SEA', 2, 'ENV.VIS', 'below', L.fogStop, 60, 300),
  alarm('ENV-WAVE', 'sea', 'SEA', 2, 'ENV.HS', 'above', L.pilotWave, 60, 0.3),
  alarm('AID-DARK', 'sea', 'AIDS', 3, 'AID.DARK', 'above', 0.5, 30), alarm('AID-OFF', 'sea', 'AIDS', 2, 'AID.OFF', 'above', 0.5, 30),
  alarm('CHN-UKC', 'channel', 'CHANNEL', 1, 'CHN.UKC', 'below', 0.5, 10, 0.2),
  alarm('CHN-SILT', 'channel', 'CHANNEL', 3, 'CHN.SILT', 'above', 0.8, 60, 0.05),
  alarm('VTS-STUCK', 'vts', 'CHANNEL', 1, 'VTS.STUCK', 'is', true, 5),
  alarm('VTS-GAP', 'vts', 'VTS', 2, 'VTS.GAP', 'below', 260, 10, 40),
  alarm('TUG-NONE', 'pilot', 'TUGBASE', 3, 'TUG.FREE', 'below', 1, 1800),
  ...BERTHS.map((b) => alarm(`MOOR-${b.id}-H`, 'pilot', b.id, 2, `MOOR.${b.id}`, 'above', 50, 60, 6)),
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
  ...['BUOY-G7', 'BUOY-R12'].map((target) => ({ type: 'buoy.dark', target, system: 'sea', severity: false })), { type: 'buoy.adrift', target: 'BUOY-G9', system: 'sea', severity: false },
  { type: 'ship.engine', target: 'CHANNEL', system: 'vts', severity: false }, { type: 'silt.shoal', target: 'CHANNEL', system: 'channel', severity: true },
  { type: 'tug.out', target: 'TUG-1', system: 'pilot', severity: false }, { type: 'tug.out', target: 'TUG-2', system: 'pilot', severity: false }, { type: 'boat.out', target: 'PILOT-1', system: 'pilot', severity: false }, { type: 'boat.out', target: 'PILOT-2', system: 'pilot', severity: false }, { type: 'mooring.untended', target: 'CT', system: 'pilot', severity: false },
  { type: 'pump.trip', target: 'WTR-P1', system: 'water', severity: false }, { type: 'pump.trip', target: 'WTR-P2', system: 'water', severity: false },
  { type: 'supply.lost', target: 'WTR-IN', system: 'water', severity: false }, { type: 'pipe.burst', target: 'WTR-NET', system: 'water', severity: true },
];
const see = ['alarm.comment'];
export const ROLES: Record<Role, string[]> = {
  administrator: ['*'],
  duty: ['alarm.*', 'loop.*', 'weather.*', 'fault.*', 'water.*', 'calls.*'],
  vts: ['alarm.*', 'calls.*'],
  planner: ['alarm.ack', 'calls.move', 'calls.unpin', 'calls.jit', 'calls.hold', 'calls.work', ...see],
  engineer: ['alarm.*', 'loop.*', 'water.*', 'fault.*'],
  safety: ['alarm.*', 'fault.*'],
  student: ['*'],
  viewer: [],
};
export const CATALOGUE: Catalogue = { start: PARAMS.start - PARAMS.warmUp, localOffset: PARAMS.localOffset, points: POINTS, alarms: ALARMS, loops: LOOPS, faults: FAULTS, roles: ROLES };
