import type { AlarmDef, FaultDef, LoopDef, PointDef, PointKind, Role, Source } from '@/engine/core/types';
import type { Catalogue } from '@/engine/core/engine';
import { BERTHS, STS } from './site';
import { LIMITS } from './terminal';
import { PARAMS } from './params';
import { BULK, CRUISE, LIQUID, RORO } from './terminals';
import { POWER, SHORE, SS } from './power';

/** Short form for one point: id, text key, unit, kind, digits. */
export function points(system: string, asset: string, rows: [id: string, name: string, unit: string, kind: PointKind, digits?: number, extra?: Partial<PointDef>][], controller?: string): PointDef[] {
  return rows.map(([id, name, unit, kind, digits = 1, extra]) => ({ id, name, unit, kind, digits, system, asset, source: 'simulated' as Source, staleAfter: 30, trend: kind !== 'DO', controller, ...extra }));
}
export const alarm = (code: string, system: string, asset: string, priority: 1 | 2 | 3 | 4, point: string, when: AlarmDef['when'], limit: AlarmDef['limit'], delay = 5, deadband = 0, root?: string): AlarmDef => ({ code, system, asset, priority, point, when, limit, delay, deadband, root });

const L = PARAMS.limits, CALC = { source: 'calculated' as Source }, YES = { true: 'common.yes', false: 'common.no' }, STSS = Array.from({ length: STS.count }, (_, i) => `STS-${i + 1}`);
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
  ...points('yard', 'YARD', [['YRD.RTG', 'rtgBusy', '%', 'AV', 0, CALC], ['YRD.RATE', 'rtgMoves', '/h', 'AV', 0, CALC], ['YRD.SHIFT', 'shifts', '%', 'AV', 1, CALC], ['YRD.RFOFF', 'reefersOff', '', 'AV', 0, { ...CALC, staleAfter: 700 }], ['YRD.RFHOT', 'reefersHot', '', 'AV', 0, { ...CALC, staleAfter: 700 }]], 'YARD-SYS'),
  ...points('yard', 'BLK-H1', [['YRD.LEAK', 'leak', '', 'DI', 0, { labels: YES }]], 'YARD-SYS'),
  ...points('cranes', 'CT', [
    ['CT.CRANES', 'cranesBusy', '', 'AV', 0, CALC], ['CT.RATE', 'craneRate', '/h', 'AV', 1, CALC], ['CT.TRACT', 'tractors', '', 'AV', 0, CALC], ['CT.TWAIT', 'tractorsWait', '', 'AV', 0, CALC],
    ['CT.GM', 'gm', 'm', 'AV', 2, CALC], ['CT.LIST', 'list', '°', 'AI', 2], ['CT.LEFT', 'movesLeft', '', 'AV', 0, CALC],
  ], 'CRANE-SYS'),
  ...STSS.flatMap((id) => points('cranes', id, [[`${id}.MPH`, 'craneMoves', '/h', 'AV', 0, CALC], [`${id}.LOAD`, 'craneLoad', 't', 'AI', 1], [`${id}.STATE`, 'craneState', '', 'AV', 0, { ...CALC, trend: false }]], 'CRANE-SYS')),
  ...points('gate', 'GATEHOUSE', [['GATE.QUEUE', 'gateQueue', '', 'AV', 0, CALC], ['GATE.INSIDE', 'trucksInside', '', 'AV', 0, CALC], ['GATE.VISIT', 'visit', 'min', 'AV', 0, CALC], ['GATE.HOUR', 'trucksHour', '/h', 'AV', 0, CALC], ['GATE.LANES', 'lanesOpen', '', 'AV', 0]], 'GATE-SYS'),
  ...points('gate', 'RAIL', [['RAIL.TRAINS', 'trains', '', 'AV', 0, CALC], ['RAIL.CROSS', 'crossing', '', 'DI', 0, { labels: { true: 'gate.crossClosed', false: 'gate.crossOpen' } }], ['RAIL.LATE', 'trainLate', 'min', 'AV', 0, CALC]], 'RAIL-SYS'),
  ...points('gate', 'CUSTOMS', [['CUS.HELD', 'held', '', 'AV', 0, { ...CALC, staleAfter: 700 }], ['CUS.WAIT', 'papers', '', 'AV', 0, { ...CALC, staleAfter: 700 }], ['CUS.UP', 'customsUp', '', 'DI', 0, { labels: YES }]], 'CUS-SYS'),
  ...points('power', 'SS-M', [
    ['PWR.SOURCE', 'source', '', 'AV', 0, { ...CALC, trend: false }], ['PWR.LOAD', 'totalLoad', 'MW', 'AI', 2], ['PWR.GRID', 'gridPower', 'MW', 'AI', 2], ['PWR.HZ', 'frequency', 'Hz', 'AI', 2], ['PWR.PF', 'powerFactor', '', 'AV', 3, CALC], ['PWR.THD', 'harmonics', '%', 'AI', 1],
    ['PWR.VA', 'busA', 'kV', 'AI', 2], ['PWR.VB', 'busB', 'kV', 'AI', 2], ['PWR.LOSS', 'losses', 'kW', 'AV', 0, CALC], ['PWR.BACK', 'returned', 'kW', 'AV', 0, CALC], ['PWR.CRANES', 'cranePower', 'kW', 'AI', 0], ['PWR.OFF', 'groupsOff', '', 'AV', 0, CALC], ['PWR.RING', 'feederTrip', '', 'AV', 0, CALC],
    ['PWR.BATT', 'battery', 'MW', 'AI', 2], ['PWR.SOC', 'batteryCharge', '%', 'AI', 0], ['PWR.UPS', 'upsCharge', '%', 'AI', 0],
  ], 'SCADA-E'),
  ...points('power', 'SOLAR', [['PWR.SOLAR', 'solarPower', 'MW', 'AI', 2]], 'SCADA-E'), ...points('power', 'GEN', [['PWR.GEN', 'genPower', 'MW', 'AI', 2], ['PWR.FUEL', 'genFuel', '%', 'AI', 0]], 'SCADA-E'),
  ...[1, 2].flatMap((n) => points('power', `TX-${n}`, [[`TX-${n}.LOAD`, 'txLoad', '%', 'AI', 0]], 'SCADA-E')), ...Array.from({ length: POWER.gen.n }, (_, i) => `GEN-${i + 1}`).flatMap((id) => points('power', id, [[`${id}.STATE`, 'genState', '', 'AV', 0, { trend: false }]], 'SCADA-E')),
  ...SS.flatMap((id) => points('power', id, [[`${id}.KV`, 'subVoltage', 'kV', 'AI', 2], [`${id}.MW`, 'subLoad', 'MW', 'AI', 2]], 'SCADA-E')),
  ...Object.keys(SHORE).flatMap((id) => points('power', id, [[`${id}.MW`, 'shoreLoad', 'MW', 'AI', 2], [`${id}.STATE`, 'shoreState', '', 'AV', 0, { trend: false }]], 'SCADA-E')),
  ...points('bulk', 'BULK', [
    ['BLK.STATE', 'lineState', '', 'AV', 0, { ...CALC, trend: false }], ['BLK.RATE', 'beltRate', 't/h', 'AI', 0], ['BLK.LEFT', 'cargoLeft', 't', 'AV', 0, CALC], ['BLK.STOCK', 'grainStock', 't', 'AV', 0, CALC], ['BLK.DUST', 'dust', 'g/m³', 'AI', 1], ['BLK.HOT', 'siloHot', '°C', 'AI', 1], ['BLK.HATCH', 'hatchState', '', 'AV', 0, { trend: false }], ['BLK.TRUCKS', 'grainTrucks', '', 'AV', 0, CALC], ['BLK.ERR', 'balance', 't', 'AV', 2, CALC],
  ], 'PLC-BLK'),
  ...[1, 2, 3].map((n) => `BELT-${n}`).flatMap((id) => points('bulk', id, [[`${id}.STATE`, 'beltState', '', 'AV', 0, { trend: false }], [`${id}.SPEED`, 'beltSpeed', '%', 'AI', 0], [`${id}.TEMP`, 'bearing', '°C', 'AI', 0], [`${id}.ALIGN`, 'align', 'mm', 'AI', 0]], 'PLC-BLK')),
  ...[1, 2].flatMap((n) => [...points('bulk', `CHUTE-${n}`, [[`CHUTE-${n}.LEVEL`, 'chuteLevel', '%', 'AI', 0]], 'PLC-BLK'), ...points('bulk', `UNL-${n}`, [[`UNL-${n}.STATE`, 'unlState', '', 'AV', 0, { trend: false }], [`UNL-${n}.HOPPER`, 'hopper', '%', 'AI', 0]], 'PLC-BLK')]),
  ...points('bulk', 'CARGO', [['GEN.STOCK', 'cargoStock', 't', 'AV', 0, CALC], ['GEN.LEFT', 'generalLeft', 't', 'AV', 0, CALC], ['GEN.RATE', 'cargoRate', 't/h', 'AV', 0, CALC], ['GEN.TRUCKS', 'cargoTrucks', '', 'AV', 0, CALC], ['GEN.ERR', 'balance', 't', 'AV', 2, CALC]], 'CARGO-SYS'),
  ...[1, 2].flatMap((n) => points('bulk', `MHC-${n}`, [[`MHC-${n}.STATE`, 'mhcState', '', 'AV', 0, { trend: false }], [`MHC-${n}.LOAD`, 'mhcLoad', 't', 'AI', 1], [`MHC-${n}.USE`, 'mhcUse', '%', 'AI', 0]], 'CARGO-SYS')),
  ...points('liquid', 'JETTY', [
    ['LIQ.STEP', 'transferStep', '', 'AV', 0, { trend: false }], ['LIQ.RATE', 'liquidRate', 'm³/h', 'AI', 0], ['LIQ.BAR', 'linePressure', 'bar', 'AI', 1], ['LIQ.PEAK', 'peakPressure', 'bar', 'AI', 1], ['LIQ.DRIFT', 'shipMoved', 'm', 'AI', 2], ['LIQ.ESD', 'esdState', '', 'DI', 0, { trend: false }], ['LIQ.GAS', 'gas', '% LEL', 'AI', 0], ['LIQ.LIGHT', 'lightning', '', 'DI', 0, { labels: YES }], ['LIQ.LEFT', 'liquidLeft', 'm³', 'AV', 0, CALC], ['LIQ.STOCK', 'liquidStock', 'm³', 'AV', 0, CALC], ['LIQ.HIGH', 'highSwitch', '', 'DI', 0, { labels: YES }], ['LIQ.VRU', 'vapour', '', 'DI', 0, { labels: YES }], ['LIQ.SPILL', 'spilled', 'l', 'AV', 0, CALC], ['LIQ.ERR', 'balance', 'm³', 'AV', 2, CALC],
  ], 'DCS-LIQ'),
  ...Array.from({ length: 12 }, (_, i) => `TK-${i + 1}`).flatMap((id) => points('liquid', id, [[`${id}.LEVEL`, 'tankM', 'm', 'AI', 2]], 'DCS-LIQ')),
  ...points('cruise', 'CARYARD', [['RO.CARS', 'cars', '', 'AV', 0, CALC], ['RO.RATE', 'carRate', '/h', 'AV', 0, CALC], ['RO.LEFT', 'carsLeft', '', 'AV', 0, CALC], ['RO.LASH', 'unlashed', '', 'AV', 0, CALC], ['RO.HOT', 'batteryTemp', '°C', 'AI', 0], ['RO.DAMAGE', 'damaged', '', 'AV', 0, CALC], ['RO.ERR', 'balanceCars', '', 'AV', 0, CALC]], 'RORO-SYS'),
  ...points('cruise', 'RAMP-1', [['RO.SLOPE', 'rampSlope', '%', 'AI', 1], ['RO.RAMP', 'rampState', '', 'AV', 0, { trend: false }]], 'RORO-SYS'),
  ...points('cruise', 'CRUISET', [['CRU.WAIT', 'paxWait', 'min', 'AV', 0, CALC], ['CRU.QOUT', 'queueOut', '', 'AV', 0, CALC], ['CRU.QIN', 'queueIn', '', 'AV', 0, CALC], ['CRU.KERB', 'kerb', '', 'AV', 0, CALC], ['CRU.BAGS', 'bags', '', 'AV', 0, CALC], ['CRU.OFF', 'paxLeft', '', 'AV', 0, CALC], ['CRU.ON', 'paxOn', '', 'AV', 0, CALC], ['CRU.ANGLE', 'gangwaySlope', '%', 'AI', 1], ['CRU.OPEN', 'gangwayState', '', 'AV', 0, { trend: false }], ['CRU.ERR', 'balancePax', '', 'AV', 0, CALC]], 'PAX-SYS'),
  ...points('services', 'SERVICES', [['SVC.OPEN', 'orders', '', 'AV', 0, CALC], ['SVC.TANK', 'dirtyTank', 'm³', 'AI', 0]], 'SVC-SYS'), ...points('services', 'BARGE-1', [['SVC.BARGE', 'bargeState', '', 'AV', 0, { trend: false }], ['SVC.FLOW', 'bunkerFlow', 't/h', 'AI', 0], ['SVC.SPILL', 'fuelSpilled', 'l', 'AV', 0, CALC], ['SVC.STOP', 'bunkerStop', '', 'DI', 0, { labels: YES }]], 'SVC-SYS'),
];
const ALARMS: AlarmDef[] = [
  alarm('BLK-TRIP', 'bulk', 'BULK', 2, 'BLK.STATE', 'is', 'line.trip', 2), ...[1, 2, 3].flatMap((n) => [alarm(`BELT-${n}-TRIP`, 'bulk', `BELT-${n}`, 3, `BELT-${n}.STATE`, 'is', 'belt.trip', 2, 0, 'BLK-TRIP'), alarm(`BELT-${n}-HOT`, 'bulk', `BELT-${n}`, 2, `BELT-${n}.TEMP`, 'above', BULK.bearing.alarm, 10, 4)]),
  alarm('BLK-DUST', 'bulk', 'BULK', 2, 'BLK.DUST', 'above', BULK.dust.alarm, 20, 1), alarm('BLK-DUST-HH', 'bulk', 'BULK', 1, 'BLK.DUST', 'above', BULK.dust.trip, 5, 2), alarm('BLK-HOT', 'bulk', 'BULK', 2, 'BLK.HOT', 'above', BULK.silo_.warn, 60, 1), ...[1, 2].flatMap((n) => [alarm(`UNL-${n}-OUT`, 'bulk', `UNL-${n}`, 2, `UNL-${n}.STATE`, 'is', 'unl.fault', 5), alarm(`MHC-${n}-OUT`, 'bulk', `MHC-${n}`, 2, `MHC-${n}.STATE`, 'is', 'mhc.fault', 5)]),
  alarm('LIQ-DRIFT', 'liquid', 'JETTY', 1, 'LIQ.DRIFT', 'above', LIQUID.move.warn, 2, 0.3), alarm('LIQ-ESD1', 'liquid', 'JETTY', 1, 'LIQ.ESD', 'is', 'esd.1', 0), alarm('LIQ-ESD2', 'liquid', 'JETTY', 1, 'LIQ.ESD', 'is', 'esd.2', 0), alarm('LIQ-SURGE', 'liquid', 'JETTY', 1, 'LIQ.PEAK', 'above', LIQUID.pressure.max, 0, 1), alarm('LIQ-GAS', 'liquid', 'JETTY', 1, 'LIQ.GAS', 'above', 20, 3, 4), alarm('LIQ-LIGHT', 'liquid', 'JETTY', 2, 'LIQ.LIGHT', 'is', true, 5), alarm('LIQ-HIGH', 'liquid', 'JETTY', 1, 'LIQ.HIGH', 'is', true, 0), alarm('LIQ-VRU', 'liquid', 'JETTY', 3, 'LIQ.VRU', 'is', false, 10), alarm('LIQ-SPILL', 'liquid', 'JETTY', 1, 'LIQ.SPILL', 'above', 100, 5), ...Array.from({ length: 12 }, (_, i) => alarm(`TK-${i + 1}-H`, 'liquid', `TK-${i + 1}`, 2, `TK-${i + 1}.LEVEL`, 'above', LIQUID.high, 10, 0.1)),
  alarm('RO-HOT', 'cruise', 'CARYARD', 1, 'RO.HOT', 'above', 45, 5, 5), alarm('RO-SLOPE', 'cruise', 'RAMP-1', 2, 'RO.SLOPE', 'above', RORO.ramp.warn, 60, 0.5), alarm('RO-RAMP', 'cruise', 'RAMP-1', 2, 'RO.RAMP', 'is', 'ramp.fault', 5), alarm('CRU-WAIT', 'cruise', 'CRUISET', 3, 'CRU.WAIT', 'above', 30, 120, 5), alarm('CRU-ANGLE', 'cruise', 'CRUISET', 2, 'CRU.ANGLE', 'above', CRUISE.slope.warn, 60, 1),
  alarm('SVC-SPILL', 'services', 'BARGE-1', 1, 'SVC.STOP', 'is', true, 0),
  alarm('PWR-DEAD', 'power', 'SS-M', 1, 'PWR.SOURCE', 'is', 'src.dark', 2), alarm('PWR-GEN', 'power', 'SS-M', 1, 'PWR.SOURCE', 'is', 'src.gen', 2), alarm('PWR-ONE', 'power', 'SS-M', 2, 'PWR.SOURCE', 'is', 'src.one', 5), alarm('PWR-RING', 'power', 'SS-M', 2, 'PWR.RING', 'above', 0.5, 2),
  ...[1, 2].map((n) => alarm(`TX-${n}-OVER`, 'power', `TX-${n}`, 2, `TX-${n}.LOAD`, 'above', POWER.tx.warn, 30, 5)), alarm('PWR-UPS', 'power', 'UPS', 1, 'PWR.UPS', 'below', 40, 5, 5), alarm('PWR-FUEL', 'power', 'GEN', 2, 'PWR.FUEL', 'below', 25, 60, 3), alarm('PWR-THD', 'power', 'SS-M', 3, 'PWR.THD', 'above', 5, 60, 0.5), alarm('PWR-PF', 'power', 'SS-M', 4, 'PWR.PF', 'below', 0.9, 600, 0.01),
  ...SS.map((id) => alarm(`${id}-DEAD`, 'power', id, 2, `${id}.KV`, 'below', 9, 5, 0.5, 'PWR-DEAD')), ...Object.keys(SHORE).map((id) => alarm(`${id}-STOP`, 'power', id, 2, `${id}.STATE`, 'is', 'shore.stopped', 3)),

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
  ...STSS.flatMap((id) => [alarm(`${id}-TRIP`, 'cranes', id, 2, `${id}.STATE`, 'is', 'crane.fault', 5), alarm(`${id}-STUCK`, 'cranes', id, 1, `${id}.STATE`, 'is', 'crane.stuck', 5)]),
  alarm('CT-GM', 'cranes', 'CT', 1, 'CT.GM', 'below', LIMITS.gm, 20, 0.2), alarm('CT-LIST', 'cranes', 'CT', 2, 'CT.LIST', 'above', LIMITS.list, 60, 0.5),
  alarm('YRD-LEAK', 'yard', 'BLK-H1', 1, 'YRD.LEAK', 'is', true, 5), alarm('YRD-RFOFF', 'yard', 'YARD', 2, 'YRD.RFOFF', 'above', 0.5, 300), alarm('YRD-RFHOT', 'yard', 'YARD', 1, 'YRD.RFHOT', 'above', 0.5, 60),
  alarm('GATE-QUEUE', 'gate', 'GATEHOUSE', 3, 'GATE.QUEUE', 'above', 60, 900, 15), alarm('RAIL-LATE', 'gate', 'RAIL', 3, 'RAIL.LATE', 'above', 30, 60, 5), alarm('CUS-DOWN', 'gate', 'CUSTOMS', 2, 'CUS.UP', 'is', false, 30),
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
  ...['STS-1', 'STS-2', 'STS-4', 'STS-5'].map((target) => ({ type: 'sts.trip', target, system: 'cranes', severity: false })), ...['STS-2', 'STS-4', 'STS-5'].map((target) => ({ type: 'sts.spreader', target, system: 'cranes', severity: false })),
  ...['RTG-5', 'RTG-8'].map((target) => ({ type: 'rtg.out', target, system: 'yard', severity: false })), ...['BLK-F1', 'BLK-F2'].map((target) => ({ type: 'reefer.power', target, system: 'yard', severity: false })), { type: 'dg.leak', target: 'BLK-H1', system: 'yard', severity: false },
  { type: 'gate.ocr', target: 'GATEHOUSE', system: 'gate', severity: false }, { type: 'customs.system', target: 'CUSTOMS', system: 'gate', severity: false }, { type: 'rail.late', target: 'RAIL', system: 'gate', severity: true }, { type: 'rmg.out', target: 'RMG-1', system: 'gate', severity: false },
];
const phase6: [string, string, string[]][] = [
  ['bulk', 'belt.slip', ['BELT-2']], ['bulk', 'belt.align', ['BELT-1']], ['bulk', 'bearing.hot', ['BELT-3']], ['bulk', 'chute.block', ['CHUTE-1']], ['bulk', 'unloader.out', ['UNL-1', 'UNL-2']], ['bulk', 'dust.filter', ['DUST-1']], ['bulk', 'silo.heat', ['SILO-2']], ['bulk', 'mhc.out', ['MHC-1', 'MHC-2']], ['bulk', 'sling.bad', ['MHC-2']],
  ['liquid', 'ship.drift', ['JETTY']], ['liquid', 'gauge.stuck', ['TK-FILL']], ['liquid', 'gas.leak', ['JETTY']], ['liquid', 'valve.shut', ['JETTY']], ['liquid', 'lightning.near', ['JETTY']], ['liquid', 'vru.out', ['VRU']], ['liquid', 'quality.off', ['JETTY']],
  ['cruise', 'ramp.fail', ['RAMP-1']], ['cruise', 'ev.hot', ['CARYARD']], ['cruise', 'gangway.out', ['GW-1', 'GW-2']], ['cruise', 'passport.down', ['CRUISET']], ['cruise', 'bag.belt', ['CRUISET']], ['services', 'hose.leak', ['BARGE-1']],
];
FAULTS.push(...phase6.flatMap(([system, type, l]) => l.map((target) => ({ type, target, system, severity: false }))));
const powerFaults: [string, string[]][] = [['grid.fail', ['GRID']], ['grid.lost', ['HV-A', 'HV-B']], ['tx.trip', ['TX-1', 'TX-2']], ['cable.fault', ['CAB-2', 'CAB-3', 'CAB-6']], ['gen.fail', ['GEN-1', 'GEN-2']], ['sp.bond', ['SP-C', 'SP-P']], ['ups.fail', ['UPS']]];
FAULTS.push(...powerFaults.flatMap(([type, l]) => l.map((target) => ({ type, target, system: 'power', severity: false }))));
const see = ['alarm.comment'], NEW = ['bulk.*', 'cargo.*', 'liquid.*', 'roro.*', 'cruise.*', 'services.*'];
export const ROLES: Record<Role, string[]> = {
  administrator: ['*'],
  duty: ['alarm.*', 'loop.*', 'weather.*', 'fault.*', 'water.*', 'calls.*', 'yard.*', 'power.*', ...NEW],
  vts: ['alarm.*', 'calls.*', 'yard.track'],
  planner: ['alarm.ack', 'calls.move', 'calls.unpin', 'calls.jit', 'calls.hold', 'calls.work', 'yard.order', 'yard.move', 'yard.lanes', 'yard.quota', 'yard.hours', 'yard.train', 'yard.weigh', 'yard.release', 'yard.track', 'cargo.*', 'roro.*', 'cruise.*', 'services.*', 'bulk.dest', 'bulk.from', 'liquid.tank', ...see],
  engineer: ['alarm.*', 'loop.*', 'water.*', 'fault.*', 'power.*', 'yard.crane', 'yard.recover', 'yard.track', 'bulk.*', 'cargo.*', 'liquid.*'],
  safety: ['alarm.*', 'fault.*', 'power.*', 'yard.crane', 'yard.recover', 'yard.leak', 'yard.track', 'bulk.cord', 'bulk.hatches', 'liquid.stop', 'liquid.hot', 'roro.isolate', 'cruise.apart', 'services.stop'],
  student: ['*'],
  viewer: [],
};
export const CATALOGUE: Catalogue = { start: PARAMS.start - PARAMS.warmUp, localOffset: PARAMS.localOffset, points: POINTS, alarms: ALARMS, loops: LOOPS, faults: FAULTS, roles: ROLES };
