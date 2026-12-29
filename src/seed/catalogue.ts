import type { AlarmDef, FaultDef, LoopDef, PointDef, PointKind, Role, Source } from '@/engine/core/types';
import type { Catalogue } from '@/engine/core/engine';
import { BERTHS, STS } from './site';
import { LIMITS } from './terminal';
import { PARAMS } from './params';
import { BULK, CRUISE, LIQUID, RORO } from './terminals';
import { DRAINS, RAIN, SEWAGE, WORKS, ZONES, DREDGE } from './safety';
import { POWER, SHORE, SS } from './power';
import { CHILL, COLD, IT, ROOMS, SWITCHES_IT, SYSTEMS } from './control';

/** Short form for one point: id, text key, unit, kind, digits. */
export function points(system: string, asset: string, rows: [id: string, name: string, unit: string, kind: PointKind, digits?: number, extra?: Partial<PointDef>][], controller?: string): PointDef[] {
  return rows.map(([id, name, unit, kind, digits = 1, extra]) => ({ id, name, unit, kind, digits, system, asset, source: 'simulated' as Source, staleAfter: 30, trend: kind !== 'DO', controller, ...extra }));
}
export const alarm = (code: string, system: string, asset: string, priority: 1 | 2 | 3 | 4, point: string, when: AlarmDef['when'], limit: AlarmDef['limit'], delay = 5, deadband = 0, root?: string): AlarmDef => ({ code, system, asset, priority, point, when, limit, delay, deadband, root });

const L = PARAMS.limits, CALC = { source: 'calculated' as Source }, YES = { true: 'common.yes', false: 'common.no' }, STSS = Array.from({ length: STS.count }, (_, i) => `STS-${i + 1}`);
const DDC: Record<string, string> = { 'AHU-CR': 'DDC-CR', 'AHU-POC': 'DDC-POC', 'AHU-SRV': 'DDC-SRV', 'AHU-SS': 'DDC-SS' };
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
  ...points('yard', 'YARD', [['YRD.RTG', 'rtgBusy', '%', 'AV', 0, CALC], ['YRD.RATE', 'rtgMoves', '/h', 'AV', 0, CALC], ['YRD.SHIFT', 'shifts', '%', 'AV', 1, CALC]], 'YARD-SYS'), ...points('yard', 'YARD', [['YRD.RFOFF', 'reefersOff', '', 'AV', 0, { ...CALC, staleAfter: 700 }], ['YRD.RFHOT', 'reefersHot', '', 'AV', 0, { ...CALC, staleAfter: 700 }]], 'RFM-SYS'),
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
  ...points('fire', 'FP', [['FIR.BAR', 'fireBar', 'bar', 'AI', 1], ['FIR.FLOW', 'fireFlow', 'l/min', 'AI', 0], ['FIR.FOAM', 'foamStock', 'm³', 'AI', 1], ['FIR.READY', 'teamsReady', '', 'AV', 0, CALC], ['FIR.INC', 'incidents', '', 'AV', 0, CALC], ['FIR.FIRE', 'fireSeen', '', 'DI', 0, { labels: YES }], ['FIR.SIZE', 'fireSize', '%', 'AV', 0, CALC], ['FIR.HEAT', 'tankHeat', '%', 'AV', 0, CALC], ['FIR.HURT', 'peopleInDanger', '', 'DI', 0, { labels: YES }]], 'FIRE-SYS'),
  ...points('fire', 'FP-E', [['FIR.E', 'running', '', 'DI', 0]], 'FIRE-SYS'), ...points('fire', 'FP-D', [['FIR.D', 'running', '', 'DI', 0]], 'FIRE-SYS'), ...ZONES.flatMap((z) => points('fire', z.id, [[`${z.id}.STATE`, 'zoneState', '', 'AV', 0, { trend: false }]], 'FIRE-SYS')),
  ...points('spill', 'OIL', [['OIL.FLOAT', 'oilFloat', 'm³', 'AV', 2, CALC], ['OIL.AREA', 'oilArea', 'ha', 'AV', 1, CALC], ['OIL.AIR', 'oilAir', 'm³', 'AV', 2, CALC], ['OIL.GOT', 'oilGot', 'm³', 'AV', 2, CALC], ['OIL.SHORE', 'oilShore', 'm³', 'AV', 2, CALC], ['OIL.SEEN', 'oilSeen', '', 'DI', 0, { labels: YES }], ['OIL.REEDS', 'oilReeds', 'l', 'AV', 0, CALC], ['OIL.INTAKE', 'oilIntake', 'l', 'AV', 0, CALC], ['OIL.BOOMS', 'boomsUp', '', 'AV', 0, CALC], ['OIL.ERR', 'balance', 'm³', 'AV', 3, CALC]], 'FIRE-SYS'),
  ...DRAINS.flatMap((d) => points('drains', d.id, [[`${d.id}.LEVEL`, 'drainLevel', 'm', 'AI', 2], [`${d.id}.STAND`, 'standing', 'cm', 'AI', 0], [`${d.id}.GATE`, 'gateOpen', '%', 'AI', 0], [`${d.id}.PUMP`, 'running', '', 'DI', 0]], 'PLC-DRN')),
  ...points('drains', 'SEP', [['DRN.OUT', 'drainOut', 'm³/h', 'AV', 0, CALC], ['DRN.OIL', 'oilInWater', 'mg/l', 'AI', 1], ['DRN.FIRST', 'firstFlush', 'm³', 'AI', 0], ['DRN.ERR', 'balance', 'm³', 'AV', 2, CALC]], 'PLC-DRN'),
  ...points('drains', 'STP', [['STP.O2', 'oxygen', 'mg/l', 'AI', 1], ['STP.AIR', 'blower', '%', 'AO', 0], ['STP.NH4', 'ammonium', 'mg/l', 'AI', 1], ['STP.LEVEL', 'sewageLevel', '%', 'AI', 0], ['STP.REUSE', 'reuse', 'm³', 'AI', 0]], 'PLC-DRN'),
  ...points('channel', 'DRG-1', [['DRG.STATE', 'dredger', '', 'AV', 0, { trend: false }], ['DRG.LOAD', 'hopperLoad', 'm³', 'AI', 0], ['DRG.TURB', 'turbidity', 'NTU', 'AI', 0]], 'VTS-SYS'),
  ...points('channel', 'QUAY', [['QUAY.SCOUR', 'scour', 'm', 'AI', 2], ['QUAY.CP', 'potential', 'mV', 'AI', 0], ['QUAY.RAIL', 'railShift', 'mm', 'AI', 1]], 'VTS-SYS'), ...points('channel', 'BW', [['BW.OVER', 'overtop', 'l/s·m', 'AV', 1, CALC], ['BW.COND', 'wallCondition', '%', 'AV', 0, CALC]], 'VTS-SYS'),
  ...points('security', 'PORT', [['SEC.LEVEL', 'secLevel', '', 'AV', 0], ['SEC.OPEN', 'secOpen', '', 'AV', 0, CALC], ['SEC.STAFF', 'guards', '', 'AV', 0], ['SEC.CRAFT', 'unknownCraft', '', 'AV', 0, CALC], ['SEC.CAMS', 'camerasUp', '', 'AV', 0, CALC], ['SEC.DOOR', 'doorEvent', '', 'DI', 0, { labels: YES }], ['SEC.FENCE', 'fenceEvent', '', 'DI', 0, { labels: YES }], ['SEC.ITEM', 'itemEvent', '', 'DI', 0, { labels: YES }], ['SEC.SEAL', 'sealEvent', '', 'DI', 0, { labels: YES }]], 'SEC-SYS'),
  ...points('fire', 'PLAN', [['PLAN.STATE', 'planState', '', 'AV', 0, { ...CALC, trend: false }], ['PLAN.READY', 'planReady', '%', 'AV', 0, CALC], ['PLAN.HIT', 'stormDamage', '', 'AV', 0, CALC], ['PLAN.WAVE', 'waveWarning', '', 'DI', 0, { labels: YES }]], 'FIRE-SYS'),
  ...points('nature', 'AIR', [['AIR.NO2', 'no2', 'µg/m³', 'AI', 0, { staleAfter: 200 }], ['AIR.DUST', 'pm10', 'µg/m³', 'AI', 0, { staleAfter: 200 }], ['AIR.NOISE', 'noise', 'dB', 'AI', 0, { staleAfter: 200 }]], 'ENV-SYS'), ...points('nature', 'SEAW', [['SEAW.OXY', 'seaOxygen', 'mg/l', 'AI', 1, { staleAfter: 200 }], ['SEAW.TURB', 'turbidity', 'NTU', 'AI', 0, { staleAfter: 200 }], ['BIRDS', 'birds', '', 'AV', 0, { staleAfter: 200 }]], 'ENV-SYS'),
  ...ROOMS.flatMap((r) => points('climate', r.id, [[`${r.id}.TEMP`, 'roomTemp', '°C', 'AI', 1], [`${r.id}.VALVE`, 'coolValve', '%', 'AO', 0], [`${r.id}.FAN`, 'fan', '', 'DI', 0, { labels: YES }], [`${r.id}.AIR`, 'airflow', '%', 'AI', 0]], DDC[r.id])),
  ...points('climate', 'COLD', [['COLD.TEMP', 'coldTemp', '°C', 'AI', 1], ['COLD.OUT', 'coldOut', '%', 'AO', 0]], 'DDC-COLD'), ...points('climate', 'CHW', [['CHW.TEMP', 'chillTemp', '°C', 'AI', 1], ['CHW.LOAD', 'coolLoad', 'kW', 'AV', 0, CALC], ['CHW.OUT', 'coolOut', '%', 'AV', 0, CALC], ['HVAC.KW', 'climateKw', 'kW', 'AV', 0, CALC]], 'DDC-CHW'),
  ...['CH-1', 'CH-2'].flatMap((id) => points('climate', id, [[`${id}.RUN`, 'running', '', 'DO', 0, { labels: YES }], [`${id}.KW`, 'power', 'kW', 'AI', 0]], 'DDC-CHW')),
  ...points('climate', 'LIFTS', [['LFT.WAIT', 'liftWait', 's', 'AV', 0, CALC], ['LFT.STUCK', 'liftStuck', '', 'AV', 0], ['LFT.OUT', 'liftOut', '', 'AV', 0], ['LFT.ESC', 'escRun', '', 'AV', 0]], 'LIFT-SYS'),
  ...SYSTEMS.flatMap((q) => points('it', q.id, [[`IT.${q.id}`, 'sysUp', '', 'DI', 0, { labels: YES }]], 'IT-MON')), ...SWITCHES_IT.flatMap((id) => points('it', id, [[`IT.${id}`, 'sysUp', '', 'DI', 0, { labels: YES }]], 'IT-MON')),
  ...points('it', 'SRV-1', [['IT.SRV', 'serverTemp', '°C', 'AI', 1], ['IT.HOT', 'serverHot', '', 'DI', 0, { labels: YES }]], 'IT-MON'), ...points('it', 'OFFICE', [['IT.DOWN', 'sysDown', '', 'AV', 0, CALC], ['IT.QUEUE', 'msgQueue', '', 'AV', 0, CALC], ['IT.RECORDS', 'records', '', 'AV', 0, CALC], ['IT.CLOCK', 'clockError', 'ms', 'AI', 0], ['IT.GPS', 'gpsError', 'm', 'AI', 1], ['IT.CYBER', 'cyber', '', 'DI', 0, { labels: YES }]], 'IT-MON'),
  ...points('energy', 'PORT', [['NRG.KWH', 'energyDay', 'MWh', 'AV', 1, CALC], ['NRG.CO2', 'co2Day', 't', 'AV', 1, CALC], ['NRG.SHIP', 'co2Ships', 't', 'AV', 1, CALC], ['NRG.COST', 'costDay', '', 'AV', 0, CALC], ['NRG.DIESEL', 'dieselDay', 'l', 'AV', 0, CALC], ['NRG.BOX', 'kwhBox', 'kWh', 'AV', 1, CALC], ['LGT.LEVEL', 'lightLevel', '%', 'AO', 0], ['LGT.GLARE', 'glare', '%', 'AV', 0, CALC]], 'EMS'),
  ...points('upkeep', 'WORKSHOP', [['UPK.OPEN', 'ordersOpen', '', 'AV', 0, CALC], ['UPK.WORK', 'ordersWork', '', 'AV', 0, CALC], ['UPK.LOW', 'worstPart', '%', 'AV', 0, CALC], ['UPK.STOP', 'machinesHeld', '', 'AV', 0, CALC], ['UPK.SPARES', 'sparesOut', '', 'AV', 0, CALC], ['UPK.COST', 'upkeepCost', '', 'AV', 0, CALC]], 'CMMS'),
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
  alarm('FIR-INC', 'fire', 'FP', 1, 'FIR.FIRE', 'is', true, 0), alarm('FIR-HURT', 'fire', 'FP', 1, 'FIR.HURT', 'is', true, 0), alarm('FIR-BAR', 'fire', 'FP', 1, 'FIR.BAR', 'below', 6, 15, 0.5), alarm('FIR-FOAM', 'fire', 'FP', 2, 'FIR.FOAM', 'below', 4, 5, 0.5), alarm('FIR-HEAT', 'fire', 'TK-2', 1, 'FIR.HEAT', 'above', 40, 5, 10),
  ...ZONES.flatMap((z) => [alarm(`${z.id}-ALM`, 'fire', z.id, 1, `${z.id}.STATE`, 'is', 'zone.alarm', 0), alarm(`${z.id}-BAD`, 'fire', z.id, 3, `${z.id}.STATE`, 'is', 'zone.fault', 5)]),
  alarm('OIL-SEEN', 'spill', 'OIL', 1, 'OIL.SEEN', 'is', true, 0), alarm('OIL-REEDS', 'spill', 'REEDS', 1, 'OIL.REEDS', 'above', 20, 10), alarm('OIL-INTAKE', 'spill', 'INTAKE', 1, 'OIL.INTAKE', 'above', 20, 10),
  ...DRAINS.map((d) => alarm(`${d.id}-FLOOD`, 'drains', d.id, 2, `${d.id}.STAND`, 'above', RAIN.socket * 100, 30, 3)), alarm('DRN-OIL', 'drains', 'SEP', 2, 'DRN.OIL', 'above', RAIN.limit, 60, 1), alarm('STP-O2', 'drains', 'STP', 3, 'STP.O2', 'below', SEWAGE.oxygen / 2, 600, 0.3), alarm('STP-FULL', 'drains', 'STP', 2, 'STP.LEVEL', 'above', 85, 60, 4),
  alarm('DRG-TURB', 'channel', 'DRG-1', 3, 'DRG.TURB', 'above', DREDGE.turbid.limit, 60, 10), alarm('QUAY-SCOUR', 'channel', 'QUAY', 3, 'QUAY.SCOUR', 'above', WORKS.scour.warn, 300, 0.1), alarm('QUAY-CP', 'channel', 'QUAY', 3, 'QUAY.CP', 'above', WORKS.cp.good * 1000 + 50, 600, 20), alarm('QUAY-RAIL', 'channel', 'CT', 2, 'QUAY.RAIL', 'above', WORKS.rail.warn, 60, 1), alarm('BW-OVER', 'channel', 'BW', 3, 'BW.OVER', 'above', 10, 300, 3),
  alarm('SEC-DOOR', 'security', 'PORT', 2, 'SEC.DOOR', 'is', true, 0), alarm('SEC-FENCE', 'security', 'PORT', 2, 'SEC.FENCE', 'is', true, 0), alarm('SEC-ITEM', 'security', 'CRUISET', 1, 'SEC.ITEM', 'is', true, 0), alarm('SEC-SEAL', 'security', 'GATEHOUSE', 3, 'SEC.SEAL', 'is', true, 0), alarm('SEC-CRAFT', 'security', 'PORT', 2, 'SEC.CRAFT', 'above', 0.5, 5), alarm('SEC-CAMS', 'security', 'PORT', 3, 'SEC.CAMS', 'below', 7.5, 10, 0.4),
  alarm('PLAN-WAVE', 'fire', 'PLAN', 1, 'PLAN.WAVE', 'is', true, 0), alarm('PLAN-STORM', 'fire', 'PLAN', 2, 'PLAN.STATE', 'is', 'plan.near', 0), alarm('AIR-NO2', 'nature', 'AIR', 4, 'AIR.NO2', 'above', 60, 1800, 8), alarm('AIR-DUST', 'nature', 'AIR', 3, 'AIR.DUST', 'above', 80, 600, 8), alarm('SEAW-OXY', 'nature', 'SEAW', 3, 'SEAW.OXY', 'below', 4.5, 600, 0.3),
  ...ROOMS.map((r) => alarm(`${r.id}-HOT`, 'climate', r.id, r.id === 'AHU-SRV' ? 1 : 3, `${r.id}.TEMP`, 'above', r.warn, 60, 1)), alarm('COLD-WARM', 'climate', 'COLD', 2, 'COLD.TEMP', 'above', COLD.warn, 120, 1), alarm('CHW-WARM', 'climate', 'CHW', 2, 'CHW.TEMP', 'above', 12, 120, 1), alarm('LFT-STUCK', 'climate', 'LIFTS', 1, 'LFT.STUCK', 'above', 0.5, 0), alarm('LFT-OUT', 'climate', 'LIFTS', 3, 'LFT.OUT', 'above', 0.5, 60),
  ...SYSTEMS.map((q) => alarm(`IT-${q.id}`, 'it', q.id, ({ TOS: 1, VTSS: 1, SCADA: 1, '5G': 2, VHF: 2 } as Record<string, 1 | 2>)[q.id] ?? 3, `IT.${q.id}`, 'is', false, 0, 0, q.id !== 'TOS' && (q.needs as readonly string[]).includes('TOS') ? 'IT-TOS' : (q.needs as readonly string[]).includes('5G') ? 'IT-5G' : undefined)), ...SWITCHES_IT.map((id) => alarm(`IT-${id}`, 'it', id, 3, `IT.${id}`, 'is', false, 0)),
  alarm('IT-HOT', 'it', 'SRV-1', 1, 'IT.SRV', 'above', IT.warm, 30, 1), alarm('IT-CLOCK', 'it', 'NTP', 3, 'IT.CLOCK', 'above', IT.driftMax * 1000, 10, 50), alarm('IT-GPS', 'it', 'POS', 2, 'IT.GPS', 'above', IT.driftGps, 30, 1), alarm('IT-CYBER', 'it', 'OFFICE', 1, 'IT.CYBER', 'is', true, 0), alarm('IT-RECORDS', 'it', 'OFFICE', 3, 'IT.RECORDS', 'above', 100, 30, 60),
  alarm('LGT-GLARE', 'energy', 'PORT', 3, 'LGT.GLARE', 'above', 50, 300, 10), alarm('UPK-STOP', 'upkeep', 'WORKSHOP', 2, 'UPK.STOP', 'above', 0.5, 30), alarm('UPK-SPARES', 'upkeep', 'WORKSHOP', 3, 'UPK.SPARES', 'above', 0.5, 300),
];
const LOOPS: LoopDef[] = [
  { id: 'WTR.PC', name: 'waterPressure', system: 'water', asset: 'WTR', controller: 'PLC-WTR', pv: 'WTR.PRESS', unit: 'bar', sp: PARAMS.water.sp, min: 2, max: 6.5, outMin: 0, outMax: 100, kp: 6, ti: 9, direct: false, start: 84 },
  { id: 'WTR.LC', name: 'waterLevel', system: 'water', asset: 'WTR', controller: 'PLC-WTR', pv: 'WTR.LEVEL', unit: '%', sp: PARAMS.water.levelSp, min: 20, max: 92, outMin: 0, outMax: 100, kp: 14, ti: 1800, direct: false, start: 22 },
  { id: 'STP.DO', name: 'sewageOxygen', system: 'drains', asset: 'STP', controller: 'PLC-DRN', pv: 'STP.O2', unit: 'mg/l', sp: SEWAGE.oxygen, min: 0.5, max: 5, outMin: 0, outMax: 100, kp: 9, ti: 900, direct: false, start: 45 },
  ...ROOMS.map((r): LoopDef => ({ id: `${r.id}.TC`, name: 'roomTemp', system: 'climate', asset: r.id, controller: DDC[r.id]!, pv: `${r.id}.TEMP`, unit: '°C', sp: r.sp, min: 16, max: 32, outMin: 0, outMax: 100, kp: 16, ti: 900, direct: true, start: 50, ...(r.id === 'AHU-CR' ? { schedule: [{ from: 22, to: 5, sp: 26 }] } : {}) })),
  { id: 'CHW.TC', name: 'chillTemp', system: 'climate', asset: 'CHW', controller: 'DDC-CHW', pv: 'CHW.TEMP', unit: '°C', sp: CHILL.sp, min: 5, max: 14, outMin: 15, outMax: 100, kp: 18, ti: 400, direct: true, start: 60 },
  { id: 'COLD.TC', name: 'coldTemp', system: 'climate', asset: 'COLD', controller: 'DDC-COLD', pv: 'COLD.TEMP', unit: '°C', sp: COLD.sp, min: -28, max: -10, outMin: 0, outMax: 100, kp: 22, ti: 3600, direct: true, start: 60 },
];
const FAULTS: FaultDef[] = [
  ...['BUOY-G7', 'BUOY-R12'].map((target) => ({ type: 'buoy.dark', target, system: 'sea', severity: false })), { type: 'buoy.adrift', target: 'BUOY-G9', system: 'sea', severity: false },
  { type: 'ship.engine', target: 'CHANNEL', system: 'vts', severity: false }, { type: 'silt.shoal', target: 'CHANNEL', system: 'channel', severity: true }, { type: 'ship.ground', target: 'CHANNEL', system: 'channel', severity: false },
  { type: 'berth.fast', target: 'CT', system: 'pilot', severity: false }, { type: 'line.break', target: 'CT', system: 'pilot', severity: false }, { type: 'stack.fall', target: 'BLK-D2', system: 'yard', severity: false }, { type: 'staff.short', target: 'PORT', system: 'yard', severity: true }, { type: 'rail.closed', target: 'RAIL', system: 'gate', severity: false }, { type: 'trip.fail', target: 'TK-FILL', system: 'liquid', severity: false },
  { type: 'tug.out', target: 'TUG-1', system: 'pilot', severity: false }, { type: 'tug.out', target: 'TUG-2', system: 'pilot', severity: false }, { type: 'boat.out', target: 'PILOT-1', system: 'pilot', severity: false }, { type: 'boat.out', target: 'PILOT-2', system: 'pilot', severity: false }, { type: 'mooring.untended', target: 'CT', system: 'pilot', severity: false }, { type: 'mooring.untended', target: 'JETTY', system: 'pilot', severity: false },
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
const phase7: [string, string, string[]][] = [
  ['fire', 'tank.fire', ['TK-3']], ['fire', 'ship.fire', ['CT']], ['fire', 'shed.fire', ['WAREHOUSE']], ['fire', 'smoke.seen', ['Z-STORE', 'Z-CRUISE', 'Z-POC', 'Z-SSM']], ['fire', 'man.over', ['CT']], ['fire', 'crane.fail', ['STS-6']], ['fire', 'detector.out', ['Z-TANK', 'Z-WARE']], ['fire', 'foam.out', ['TK-3']], ['fire', 'sprinkler.shut', ['WAREHOUSE']], ['fire', 'firepump.out', ['FP-E', 'FP-D']], ['fire', 'wave.warn', ['SEA']],
  ['spill', 'hull.leak', ['JETTY']], ['spill', 'ship.collision', ['CHANNEL']], ['drains', 'outfall.stuck', DRAINS.map((d) => d.id)], ['drains', 'drain.pump', DRAINS.map((d) => d.id)], ['drains', 'separator.full', ['SEP']], ['drains', 'blower.out', ['STP']],
  ['security', 'door.forced', ['DOOR-3']], ['security', 'fence.alarm', ['FENCE-2']], ['security', 'craft.unknown', ['BASIN']], ['security', 'seal.missing', ['GATEHOUSE']], ['security', 'item.left', ['CRUISET']], ['security', 'camera.out', ['CAM-4']],
  ['channel', 'cp.out', ['QUAY']], ['channel', 'rail.move', ['CT']], ['channel', 'scour.deep', ['CT', 'BULK']],
];
FAULTS.push(...phase7.flatMap(([system, type, l]) => l.map((target) => ({ type, target, system, severity: false }))));
const phase8: [string, string, string[]][] = [
  ['climate', 'chiller.trip', ['CH-1', 'CH-2']], ['climate', 'fan.fail', ['AHU-SRV', 'AHU-CR']], ['climate', 'filter.dirty', ['AHU-CR']], ['climate', 'valve.stuck', ['AHU-POC']], ['climate', 'cold.trip', ['COLD']], ['climate', 'cold.door', ['COLD']], ['climate', 'lift.stuck', ['LIFT-2', 'LIFT-T', 'LIFT-S3']], ['climate', 'esc.stop', ['ESC-1', 'ESC-2']],
  ['it', 'tos.link', ['TOS']], ['it', 'server.out', ['SRV-1']], ['it', 'switch.out', ['NET-A', 'NET-B']], ['it', 'radio.out', ['5G']], ['it', 'pcs.out', ['PCS']], ['it', 'vtss.out', ['VTSS']], ['it', 'scada.out', ['SCADA']], ['it', 'rfm.out', ['RFM']], ['it', 'vhf.out', ['VHF']], ['it', 'gps.drift', ['POS']], ['it', 'clock.drift', ['NTP']], ['it', 'malware', ['OFFICE']],
  ['upkeep', 'part.worn', ['STS-4', 'BELT-2', 'WTR-P1', 'CH-1']], ['upkeep', 'spare.missing', ['rope', 'seal']],
];
FAULTS.push(...phase8.flatMap(([system, type, l]) => l.map((target) => ({ type, target, system, severity: false }))));
const powerFaults: [string, string[]][] = [['grid.fail', ['GRID']], ['grid.lost', ['HV-A', 'HV-B']], ['tx.trip', ['TX-1', 'TX-2']], ['cable.fault', ['CAB-2', 'CAB-3', 'CAB-6']], ['gen.fail', ['GEN-1', 'GEN-2']], ['sp.bond', ['SP-C', 'SP-P']], ['ups.fail', ['UPS']]];
FAULTS.push(...powerFaults.flatMap(([type, l]) => l.map((target) => ({ type, target, system: 'power', severity: false }))));
const see = ['alarm.comment'], NEW = ['bulk.*', 'cargo.*', 'liquid.*', 'roro.*', 'cruise.*', 'services.*'], P7 = ['safety.*', 'spill.*', 'drains.*', 'security.*', 'dredge.*', 'plan.*'], P8 = ['climate.*', 'lifts.*', 'it.*', 'energy.*', 'upkeep.*'];
export const ROLES: Record<Role, string[]> = {
  administrator: ['*'],
  duty: ['drive.*', 'alarm.*', 'loop.*', 'weather.*', 'fault.*', 'water.*', 'calls.*', 'yard.*', 'power.*', ...NEW, ...P7, ...P8],
  vts: ['drive.*', 'alarm.*', 'calls.*', 'yard.track', 'dredge.*', 'spill.boom', 'spill.skim', 'plan.wave', 'safety.ring'],
  planner: ['drive.*', 'alarm.ack', 'calls.move', 'calls.unpin', 'calls.jit', 'calls.hold', 'calls.work', 'yard.order', 'yard.move', 'yard.lanes', 'yard.quota', 'yard.hours', 'yard.train', 'yard.weigh', 'yard.release', 'yard.track', 'cargo.*', 'roro.*', 'cruise.*', 'services.*', 'bulk.dest', 'bulk.from', 'liquid.tank', ...see],
  engineer: ['drive.*', 'alarm.*', 'loop.*', 'water.*', 'fault.*', 'power.*', 'yard.crane', 'yard.recover', 'yard.track', 'bulk.*', 'cargo.*', 'liquid.*', 'drains.*', 'dredge.*', 'safety.pump', ...P8],
  safety: ['alarm.*', 'fault.*', 'power.*', 'yard.crane', 'yard.recover', 'yard.leak', 'yard.track', 'bulk.cord', 'bulk.hatches', 'liquid.stop', 'liquid.hot', 'roro.isolate', 'cruise.apart', 'services.stop', 'upkeep.permit', 'upkeep.check', 'lifts.rescue', ...P7],
  student: ['*'],
  viewer: [],
};
export const CATALOGUE: Catalogue = { start: PARAMS.start - PARAMS.warmUp, localOffset: PARAMS.localOffset, points: POINTS, alarms: ALARMS, loops: LOOPS, faults: FAULTS, roles: ROLES };
