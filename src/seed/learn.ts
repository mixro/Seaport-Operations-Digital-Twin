import type { Cond } from './scenarios';
import type { Json, Role } from '@/engine/core/types';

/** What the Learning Center offers. All words are in i18n/en/lessons.json, quiz.json, hunts.json and so on, so another language can be added. */
export const SYSTEMS = ['calls', 'pilotage', 'weather', 'channel', 'cranes', 'yard', 'gate', 'bulk', 'liquid', 'cruise', 'power', 'services', 'water', 'fire', 'security', 'it', 'energy', 'assets'] as const;
export type SystemId = (typeof SYSTEMS)[number];
export type Level = 'beginner' | 'technician' | 'engineer';
export const LEVELS: Level[] = ['beginner', 'technician', 'engineer'];
/** Points shown with the explanation of a system: the first two for everybody, two more for a technician, all for an engineer. */
export const LIVE: Record<SystemId, string[]> = {
  calls: ['VTS.ANCHOR', 'VTS.MOVING', 'CHN.UKC', 'TUG.FREE', 'ENV.TIDE', 'PIL.FREE'], pilotage: ['TUG.FREE', 'MOOR.CT', 'PIL.FREE', 'MOOR.JETTY', 'MOOR.BULK', 'ENV.GUST'], weather: ['ENV.TIDE', 'ENV.WIND', 'ENV.GUST', 'ENV.VIS', 'ENV.HS', 'ENV.CURRENT'], channel: ['CHN.UKC', 'CHN.SILT', 'CHN.OUTER', 'CHN.INNER', 'DRG.TURB', 'QUAY.CP'],
  cranes: ['CT.RATE', 'CT.CRANES', 'CT.GM', 'CT.LIST', 'PWR.CRANES', 'PWR.BACK'], yard: ['YRD.DENS', 'YRD.TEU', 'YRD.SHIFT', 'YRD.PLUGS', 'YRD.RTG', 'YRD.RATE'], gate: ['GATE.QUEUE', 'GATE.VISIT', 'GATE.HOUR', 'GATE.LANES', 'CUS.HELD', 'RAIL.LATE'], bulk: ['BLK.RATE', 'BLK.STOCK', 'BLK.DUST', 'BELT-3.SPEED', 'BLK.HOT', 'CHUTE-1.LEVEL'],
  liquid: ['LIQ.STEP', 'LIQ.RATE', 'LIQ.BAR', 'LIQ.DRIFT', 'LIQ.PEAK', 'LIQ.GAS'], cruise: ['CRU.WAIT', 'CRU.OFF', 'CRU.ANGLE', 'RO.SLOPE', 'RO.HOT', 'CRU.KERB'], power: ['PWR.SOURCE', 'PWR.LOAD', 'PWR.BATT', 'PWR.PF', 'PWR.THD', 'PWR.HZ'], services: ['SVC.OPEN', 'SVC.BARGE', 'SVC.FLOW', 'SVC.TANK', 'SVC.SPILL', 'SVC.STOP'],
  water: ['WTR.PRESS', 'WTR.LEVEL', 'WTR.SPEED', 'WTR.OUT', 'WTR.KW', 'WTR.VALVE'], fire: ['FIR.BAR', 'FIR.READY', 'FIR.FOAM', 'FIR.FLOW', 'FIR.SIZE', 'FIR.HEAT'], security: ['SEC.LEVEL', 'SEC.OPEN', 'SEC.CAMS', 'SEC.STAFF', 'SEC.CRAFT', 'GATE.VISIT'], it: ['IT.DOWN', 'IT.TOS', 'IT.QUEUE', 'IT.SRV', 'IT.CLOCK', 'IT.GPS'],
  energy: ['NRG.KWH', 'NRG.CO2', 'PWR.SOLAR', 'LGT.LEVEL', 'NRG.BOX', 'LGT.GLARE'], assets: ['UPK.OPEN', 'UPK.LOW', 'UPK.WORK', 'UPK.SPARES', 'UPK.STOP', 'UPK.COST'],
};

/** What the app looks for: an event or reading as in the scenarios, an order of the student, a page, an object marked in 3D, a solved laboratory, or time that passes. */
export type Check = Cond | { c: string; t?: string; v?: Json } | { page: string } | { sel: string } | { lab: string } | { wait: number };
export type Cmd = readonly [target: string, action: string, value?: Json];
export interface LessonStep {
  k: 'read' | 'ask' | 'do' | 'predict';
  /** page where it happens */ page?: string; /** object or viewpoint for the 3D camera */ view?: string; see?: string[];
  /** the app gives these orders: at the start of a step, or after a prediction */ run?: Cmd[];
  /** the step is done when one of these is true */ on?: Check[];
  /** orders that solve the task, for "Show me" and for the tests */ by?: Cmd[];
  /** the longest time in the port, in seconds, until the result comes */ max?: number;
}
export interface LessonDef { id: string; system: SystemId | 'port'; level: 1 | 2 | 3; min: number; day?: number; hour?: number; /** the student answers, not the automatic system */ hand?: Cmd[]; steps: LessonStep[] }
const read = (page: string, view?: string, see?: string[]): LessonStep => ({ k: 'read', page, view, see }), ask = (page?: string): LessonStep => ({ k: 'ask', page });
const task = (page: string, on: Check | Check[], by: Cmd[], o: Partial<LessonStep> = {}): LessonStep => ({ k: 'do', page, on: Array.isArray(on) ? on : [on], by, ...o }), lab = (id: string): LessonStep => ({ k: 'do', page: `/learning?tab=labs&lab=${id}`, on: [{ lab: id }], by: [] });
const predict = (page: string, run: Cmd[], on: Check | Check[], max: number, see: string[]): LessonStep => ({ k: 'predict', page, run, on: Array.isArray(on) ? on : [on], max, see });
const E = (e: string, d?: Record<string, string | number | boolean>, a?: string): Check => ({ e, ...(d ? { d } : {}), ...(a ? { a } : {}) }), A = (code: string) => E('alarm.on', { code }), C = (c: string, t?: string, v?: Json): Check => ({ c, ...(t ? { t } : {}), ...(v !== undefined ? { v } : {}) });
const bad = (type: string, target: string, severity = 1): Cmd => [target, 'fault.inject', { type, severity }], fix = (type: string, target: string): Cmd => [`${type}|${target}`, 'fault.clear'], fixed = (type: string): Check => E('fault.cleared', { fault: type });

export const LESSONS: LessonDef[] = [
  { id: 'intro', system: 'port', level: 1, min: 12, steps: [
    read('/port3d', 'port'), task('/port3d', { sel: 'STS' }, [], { view: 'quay' }), ask(), read('/calls', undefined, ['VTS.ANCHOR', 'CT.CRANES']), predict('/cranes', [], { wait: 1800 }, 1800, ['CT.LEFT', 'CT.RATE']), task('/vts', { page: '/vts' }, []), ask(), read('/', undefined, ['YRD.TEU', 'PWR.LOAD'])] },
  { id: 'portcall', system: 'port', level: 2, min: 18, steps: [
    read('/calls'), task('/calls', C('calls.jit', undefined, true), [['$next', 'calls.jit', true]]), read('/vts', 'entrance', ['CHN.UKC', 'VTS.MOVING']), ask(), predict('/pilotage', [], E('line.all'), 3 * 3600, ['TUG.FREE', 'MOOR.CRUISE']), task('/calls', C('calls.work'), [['$CT', 'calls.work', 3]]), predict('/calls', [], E('ship.outbound'), 14 * 3600, ['TUG.FREE', 'VTS.MOVING']), ask()] },
  { id: 'stability', system: 'port', level: 3, min: 15, steps: [
    read('/cranes', undefined, ['CT.GM', 'CT.LIST']), ask(), lab('balance'), read('/port3d', 'quay', ['CT.LIST']), predict('/cranes', [], { wait: 3600 }, 3600, ['CT.LIST', 'CT.GM']), ask(), ask()] },
  { id: 'pressure', system: 'port', level: 3, min: 20, steps: [
    read('/', undefined, ['CT.RATE', 'GATE.QUEUE', 'ENV.GUST']), predict('/', [['SEA', 'weather.preset', 'squall']], A('ENV-WIND-HH'), 2 * 3600, ['ENV.GUST', 'CT.RATE', 'STS-2.STATE']), task('/alarms', C('alarm.ack'), [['*', 'alarm.ack']]), task('/pilotage', C('calls.tend'), [['$CT', 'calls.tend']], { see: ['MOOR.CT'] }), task('/calls', C('calls.channel', undefined, 'closed'), [['CHANNEL', 'calls.channel', 'closed']]), ask(), task('/weather', C('weather.preset', undefined, 'clear'), [['SEA', 'weather.preset', 'clear']]), task('/calls', C('calls.channel', undefined, 'open'), [['CHANNEL', 'calls.channel', 'open']]), predict('/cranes', [], E('alarm.off', { code: 'ENV-WIND-HH' }), 4 * 3600, ['ENV.GUST', 'CT.RATE'])] },
  { id: 'calls', system: 'calls', level: 1, min: 14, steps: [
    read('/calls'), read('/calls', undefined, ['VTS.ANCHOR', 'CHN.UKC']), ask(), task('/calls', C('calls.jit', undefined, true), [['$next', 'calls.jit', true]]), task('/calls', C('calls.channel', undefined, 'closed'), [['CHANNEL', 'calls.channel', 'closed']]), predict('/calls', [], E('ship.wait'), 24 * 3600, ['VTS.ANCHOR', 'VTS.MOVING']), task('/calls', C('calls.channel', undefined, 'open'), [['CHANNEL', 'calls.channel', 'open']])] },
  { id: 'pilotage', system: 'pilotage', level: 2, min: 15, steps: [
    read('/pilotage', 'quay'), read('/pilotage', undefined, ['TUG.FREE', 'PIL.FREE', 'MOOR.CT']), lab('mooring'), predict('/pilotage', [bad('line.break', 'CT')], E('line.parted'), 3600, ['MOOR.CT']), task('/pilotage', C('calls.tend'), [['$CT', 'calls.tend']], { see: ['MOOR.CT'] }), task('/pilotage', fixed('line.break'), [fix('line.break', 'CT')]), ask()] },
  { id: 'weather', system: 'weather', level: 1, min: 12, steps: [
    read('/weather', undefined, ['ENV.TIDE', 'ENV.CURRENT']), lab('tide'), predict('/weather', [['SEA', 'weather.preset', 'squall']], A('ENV-WIND-H'), 2 * 3600, ['ENV.WIND', 'ENV.GUST']), task('/weather', C('alarm.ack'), [['*', 'alarm.ack']]), task('/weather', C('weather.preset', undefined, 'clear'), [['SEA', 'weather.preset', 'clear']]), predict('/weather', [bad('buoy.dark', 'BUOY-G7')], A('AID-DARK'), 3600, ['AID.DARK']), task('/weather', fixed('buoy.dark'), [fix('buoy.dark', 'BUOY-G7')]), ask()] },
  { id: 'channel', system: 'channel', level: 2, min: 15, steps: [
    read('/channel', 'channel', ['CHN.UKC']), lab('squat'), task('/channel', C('calls.survey'), [['CHANNEL', 'calls.survey']]), ask(), task('/channel', C('dredge.plan'), [['DRG-1', 'dredge.plan', { from: 6, to: 7, deep: 0 }]]), predict('/channel', [], [E('dredge.start'), { p: 'DRG.TURB', gt: 10 }], 24 * 3600, ['DRG.STATE', 'DRG.TURB']), ask()] },
  { id: 'cranes', system: 'cranes', level: 1, min: 15, steps: [
    read('/port3d', 'STS-2'), read('/cranes', undefined, ['CT.RATE', 'STS-2.STATE', 'PWR.CRANES']), lab('sway'), predict('/cranes', [bad('sts.trip', 'STS-2')], A('STS-2-TRIP'), 3600, ['STS-2.STATE', 'CT.RATE']), task('/cranes', fixed('sts.trip'), [fix('sts.trip', 'STS-2')]), ask(), task('/controls', C('drive.start'), [['STS', 'drive.start', { mode: 'practice', help: 2 }]]), ask()] },
  { id: 'yard', system: 'yard', level: 2, min: 15, steps: [
    read('/port3d', 'yard'), read('/yard', undefined, ['YRD.DENS', 'YRD.SHIFT', 'YRD.PLUGS']), lab('yard'), predict('/yard', [bad('reefer.power', 'BLK-F1')], A('YRD-RFOFF'), 3600, ['YRD.RFOFF', 'YRD.RFHOT']), task('/yard', fixed('reefer.power'), [fix('reefer.power', 'BLK-F1')]), task('/yard', C('yard.track'), [['BOX-0', 'yard.track', 'next']]), ask()] },
  { id: 'gate', system: 'gate', level: 1, min: 13, steps: [
    read('/port3d', 'GATEHOUSE'), read('/gate', undefined, ['GATE.QUEUE', 'GATE.VISIT', 'GATE.HOUR']), lab('queue'), predict('/gate', [bad('gate.ocr', 'GATEHOUSE')], { wait: 9000 }, 9000, ['GATE.QUEUE', 'GATE.VISIT']), task('/gate', C('yard.lanes'), [['GATEHOUSE', 'yard.lanes', 8]], { see: ['GATE.LANES', 'GATE.QUEUE'] }), task('/gate', fixed('gate.ocr'), [fix('gate.ocr', 'GATEHOUSE')]), ask()] },
  { id: 'bulk', system: 'bulk', level: 2, min: 15, steps: [
    read('/port3d', 'bulk'), read('/bulk', undefined, ['BLK.RATE', 'BELT-1.SPEED', 'BELT-3.SPEED']), ask(), predict('/bulk', [['BELT-2', 'bulk.cord']], { p: 'BLK.STATE', is: 'line.trip' }, 600, ['BELT-1.STATE', 'BELT-2.STATE', 'BELT-3.STATE']), ask(), task('/bulk', C('bulk.reset'), [['BULK', 'bulk.reset']]), predict('/bulk', [], { p: 'BELT-1.SPEED', gt: 90 }, 1800, ['BELT-3.SPEED', 'BELT-2.SPEED', 'BELT-1.SPEED']), ask()] },
  { id: 'liquid', system: 'liquid', level: 3, min: 16, hour: 8, steps: [
    read('/port3d', 'liquid'), read('/liquid', undefined, ['LIQ.STEP', 'LIQ.RATE', 'LIQ.BAR']), ask(), lab('surge'), predict('/liquid', [['JETTY', 'liquid.stop', 1]], E('alarm.on', { code: 'LIQ-ESD1' }), 600, ['LIQ.RATE', 'LIQ.PEAK', 'LIQ.ESD']), ask(), task('/liquid', C('liquid.reset'), [['JETTY', 'liquid.reset']]), ask()] },
  { id: 'cruise', system: 'cruise', level: 2, min: 14, hour: 7, steps: [
    read('/port3d', 'cruise'), read('/cruise', undefined, ['CRU.OFF', 'CRU.QOUT', 'CRU.WAIT']), ask(), predict('/cruise', [bad('passport.down', 'CRUISET')], A('CRU-WAIT'), 3 * 3600, ['CRU.WAIT', 'CRU.QOUT']), task('/cruise', C('cruise.set', 'COUNTERS'), [['CRUISET', 'cruise.auto', false], ['COUNTERS', 'cruise.set', 16]], { see: ['CRU.WAIT'] }), task('/cruise', fixed('passport.down'), [fix('passport.down', 'CRUISET')]), ask()] },
  { id: 'power', system: 'power', level: 2, min: 16, steps: [
    read('/port3d', 'SS-M'), read('/power', undefined, ['PWR.SOURCE', 'PWR.LOAD', 'TX-1.LOAD', 'TX-2.LOAD']), predict('/power', [bad('grid.lost', 'HV-A')], { p: 'PWR.SOURCE', is: 'src.one' }, 600, ['PWR.SOURCE', 'TX-1.LOAD', 'TX-2.LOAD']), task('/power', C('power.battery'), [['SS-M', 'power.battery', { mode: 'discharge' }]], { see: ['PWR.BATT', 'PWR.SOC'] }), task('/power', fixed('grid.lost'), [fix('grid.lost', 'HV-A')]), lab('peak'), ask(), ask()] },
  { id: 'services', system: 'services', level: 2, min: 14, hour: 6, day: 2, steps: [
    read('/services'), read('/services', undefined, ['SVC.BARGE', 'SVC.TANK']), predict('/services', [], { p: 'SVC.FLOW', gt: 0 }, 3 * 3600, ['SVC.BARGE', 'SVC.FLOW']), predict('/services', [bad('hose.leak', 'BARGE-1')], E('bunker.spill'), 3600, ['SVC.FLOW', 'SVC.SPILL', 'SVC.STOP']), task('/fire?tab=oil', C('spill.boom'), [['BOOM-Q', 'spill.boom', true]], { see: ['OIL.FLOAT', 'OIL.BOOMS'] }), task('/services', fixed('hose.leak'), [fix('hose.leak', 'BARGE-1')]), ask()] },
  { id: 'water', system: 'water', level: 1, min: 12, steps: [
    read('/port3d', 'WTR'), read('/water', undefined, ['WTR.PRESS', 'WTR.SPEED', 'WTR.LEVEL']), predict('/water', [bad('pump.trip', 'WTR-P1')], E('pump.tripped'), 600, ['WTR.PRESS', 'WTR-P1.RUN', 'WTR-P2.RUN']), task('/water', C('water.lead', undefined, 2), [['WTR', 'water.lead', 2]]), task('/water', fixed('pump.trip'), [fix('pump.trip', 'WTR-P1')]), task('/water', C('loop.setpoint', 'WTR.PC'), [['WTR.PC', 'loop.setpoint', 5.5]], { see: ['WTR.PRESS', 'WTR.KW'] }), ask(), ask('/water?tab=drain')] },
  { id: 'fire', system: 'fire', level: 2, min: 15, hand: [['PORT', 'safety.auto', false]], steps: [
    read('/fire', undefined, ['FIR.BAR', 'FIR.READY', 'FIR.FOAM']), ask(), predict('/fire', [bad('shed.fire', 'WAREHOUSE')], E('inc.known'), 1800, ['Z-WARE.STATE', 'FIR.SIZE']), task('/fire', C('safety.send'), [['FIRE-1', 'safety.send'], ['FIRE-2', 'safety.send']], { see: ['FIR.READY'] }), task('/fire', [C('safety.act', 'Z-WARE', 'pumps'), C('safety.pump')], [['Z-WARE', 'safety.act', 'pumps']], { see: ['FIR.BAR', 'FIR.FLOW'] }), predict('/fire', [], [E('inc.end'), { p: 'FIR.SIZE', lt: 1 }], 6 * 3600, ['FIR.SIZE', 'FIR.BAR']), ask()] },
  { id: 'security', system: 'security', level: 1, min: 12, hand: [['PORT', 'security.auto', false]], steps: [
    read('/security', undefined, ['SEC.LEVEL', 'SEC.CAMS', 'SEC.STAFF']), ask(), predict('/security', [bad('door.forced', 'DOOR-3')], A('SEC-DOOR'), 600, ['SEC.OPEN', 'SEC.DOOR']), task('/security', C('security.step'), [['$sec', 'security.step', '$next']]), task('/security', C('security.level', undefined, 2), [['PORT', 'security.level', 2]], { see: ['SEC.LEVEL', 'GATE.VISIT'] }), ask(), task('/security', C('security.level', undefined, 1), [['PORT', 'security.level', 1]])] },
  { id: 'it', system: 'it', level: 2, min: 15, hand: [['PORT', 'it.auto', false]], steps: [
    read('/it', undefined, ['IT.DOWN', 'IT.TOS', 'IT.SRV']), ask(), predict('/it', [bad('tos.link', 'TOS')], A('IT-TOS'), 600, ['IT.TOS', 'IT.GATEIT', 'IT.RECORDS']), task('/it', fixed('tos.link'), [fix('tos.link', 'TOS')]), predict('/it', [], [{ p: 'IT.TOS', is: true }, { p: 'IT.RECORDS', lt: 1 }], 3600, ['IT.TOS', 'IT.RECORDS', 'IT.QUEUE']), ask('/it?tab=cyber'), ask()] },
  { id: 'energy', system: 'energy', level: 1, min: 12, hour: 19, steps: [
    read('/energy', undefined, ['NRG.KWH', 'NRG.CO2', 'NRG.BOX']), ask(), predict('/energy', [['PORT', 'energy.light', 'full']], { wait: 900 }, 900, ['LGT.LEVEL', 'LGT.GLARE']), task('/energy', C('energy.light', undefined, 'auto'), [['PORT', 'energy.light', 'auto']], { see: ['LGT.LEVEL'] }), task('/energy', C('energy.shield', undefined, true), [['PORT', 'energy.shield', true]], { see: ['LGT.GLARE'] }), task('/energy', C('energy.fleet'), [['PORT', 'energy.fleet', 50]]), ask()] },
  { id: 'assets', system: 'assets', level: 2, min: 13, steps: [
    read('/assets', undefined, ['UPK.OPEN', 'UPK.LOW', 'UPK.SPARES']), ask(), task('/assets?tab=parts', C('upkeep.order'), [['STS-1:rope', 'upkeep.order']], { see: ['UPK.OPEN'] }), predict('/assets', [bad('part.worn', 'BELT-2')], E('work.new'), 6 * 3600, ['UPK.OPEN', 'UPK.LOW']), ask(), task('/assets?tab=stock', C('upkeep.buy'), [['rope', 'upkeep.buy']], { see: ['UPK.SPARES'] }), ask()] },
];

// Find the fault ------------------------------------------------------------------------------------------------------------
/** One hidden fault. `see` is the evidence: these readings are different from a normal run at the moment of the call. */
export interface HuntDef { id: string; system: SystemId; level: 1 | 2 | 3; f: readonly [type: string, target: string]; /** minutes from the fault to the call */ call: number; severity?: number; see: Cond[]; /** alarms that stay silent */ mute?: string[]; where: string[]; what: string[]; pages: string[] }
const P = (p: string, gt?: number, lt?: number): Cond => ({ p, ...(gt !== undefined ? { gt } : {}), ...(lt !== undefined ? { lt } : {}) }), is = (p: string, v: string | number | boolean): Cond => ({ p, is: v });
export const HUNTS: HuntDef[] = [
  { id: 'crane', system: 'cranes', level: 1, f: ['sts.trip', 'STS-2'], call: 30, see: [is('STS-2.STATE', 'crane.fault')], where: ['STS-1', 'STS-4', 'SS-3'], what: ['sts.spreader', 'grid.fail', 'rtg.out'], pages: ['/cranes', '/power'] },
  { id: 'buoy', system: 'weather', level: 1, f: ['buoy.dark', 'BUOY-G7'], call: 30, see: [P('AID.DARK', 0)], where: ['BUOY-R12', 'BUOY-G9', 'VTSS'], what: ['buoy.adrift', 'vtss.out', 'vhf.out'], pages: ['/weather', '/vts'] },
  { id: 'belt', system: 'bulk', level: 1, f: ['belt.slip', 'BELT-2'], call: 30, see: [is('BELT-2.STATE', 'belt.trip')], where: ['BELT-1', 'BELT-3', 'UNL-1'], what: ['belt.align', 'chute.block', 'unloader.out'], pages: ['/bulk'] },
  { id: 'customs', system: 'gate', level: 1, f: ['customs.system', 'CUSTOMS'], call: 30, see: [is('CUS.UP', false)], where: ['GATEHOUSE', 'TOS', 'RAIL'], what: ['gate.ocr', 'tos.link', 'rail.late'], pages: ['/gate', '/it'] },
  { id: 'lift', system: 'cruise', level: 1, f: ['lift.stuck', 'LIFT-T'], call: 30, see: [P('LFT.OUT', 0)], where: ['LIFT-2', 'ESC-1', 'CRUISET'], what: ['esc.stop', 'bag.belt', 'fan.fail'], pages: ['/water?tab=lifts', '/cruise'] },
  { id: 'reefer', system: 'yard', level: 1, f: ['reefer.power', 'BLK-F1'], call: 30, see: [P('YRD.RFOFF', 0)], where: ['BLK-F2', 'BLK-H1', 'RTG-5'], what: ['rtg.out', 'dg.leak', 'rfm.out'], pages: ['/yard', '/power'] },
  { id: 'grid', system: 'power', level: 1, f: ['grid.lost', 'HV-A'], call: 30, see: [is('PWR.SOURCE', 'src.one'), P('TX-1.LOAD', undefined, 1)], where: ['HV-B', 'GEN-1', 'CAB-3'], what: ['cable.fault', 'gen.fail', 'grid.fail'], pages: ['/power'] },
  { id: 'sewage', system: 'water', level: 1, f: ['blower.out', 'STP'], call: 60, see: [P('STP.O2', undefined, 0.5)], where: ['SEP', 'DR-1', 'WTR-P1'], what: ['separator.full', 'drain.pump', 'pump.trip'], pages: ['/water?tab=sewage'] },
  { id: 'pump', system: 'water', level: 2, f: ['pump.trip', 'WTR-P1'], call: 30, see: [is('WTR-P1.RUN', false), is('WTR-P2.RUN', true)], where: ['WTR-P2', 'WTR-NET', 'WTR-IN'], what: ['pipe.burst', 'supply.lost', 'ups.fail'], pages: ['/water'] },
  { id: 'passport', system: 'cruise', level: 2, f: ['passport.down', 'CRUISET'], call: 100, see: [P('CRU.WAIT', 30)], where: ['GW-1', 'ESC-1', 'LIFT-T'], what: ['bag.belt', 'gangway.out', 'esc.stop'], pages: ['/cruise', '/it'] },
  { id: 'filter', system: 'water', level: 2, f: ['filter.dirty', 'AHU-CR'], call: 90, see: [P('AHU-CR.AIR', undefined, 70)], where: ['AHU-POC', 'CH-1', 'COLD'], what: ['fan.fail', 'valve.stuck', 'chiller.trip'], pages: ['/water?tab=climate'] },
  { id: 'coldTrip', system: 'water', level: 2, f: ['cold.trip', 'COLD'], call: 120, see: [P('COLD.OUT', undefined, 1)], where: ['CH-1', 'AHU-SS', 'BLK-F1'], what: ['cold.door', 'chiller.trip', 'reefer.power'], pages: ['/water?tab=climate'] },
  { id: 'chiller', system: 'water', level: 2, f: ['chiller.trip', 'CH-1'], call: 60, see: [is('CH-1.RUN', false), is('CH-2.RUN', true)], where: ['CH-2', 'AHU-CR', 'AHU-SRV'], what: ['fan.fail', 'valve.stuck', 'filter.dirty'], pages: ['/water?tab=climate'] },
  { id: 'supply', system: 'water', level: 2, f: ['supply.lost', 'WTR-IN'], call: 90, see: [P('WTR.IN', undefined, 1), P('WTR.VALVE', 95)], where: ['WTR-P1', 'WTR-NET', 'FP-E'], what: ['pipe.burst', 'pump.trip', 'firepump.out'], pages: ['/water'] },
  { id: 'ocr', system: 'gate', level: 2, f: ['gate.ocr', 'GATEHOUSE'], call: 180, see: [P('GATE.QUEUE', 45)], where: ['CUSTOMS', 'TOS', 'RMG-1'], what: ['customs.system', 'tos.link', 'staff.short'], pages: ['/gate', '/it'] },
  { id: 'dust', system: 'bulk', level: 2, f: ['dust.filter', 'DUST-1'], call: 25, see: [P('BLK.DUST', 6)], mute: ['BLK-DUST', 'BLK-DUST-HH'], where: ['CHUTE-1', 'SILO-2', 'UNL-1'], what: ['chute.block', 'silo.heat', 'unloader.out'], pages: ['/bulk'] },
  { id: 'burst', system: 'water', level: 3, f: ['pipe.burst', 'WTR-NET'], call: 90, see: [P('WTR.OUT', 380), P('WTR.VALVE', 95)], where: ['WTR-IN', 'WTR-P1', 'STP'], what: ['supply.lost', 'pump.trip', 'blower.out'], pages: ['/water'] },
  { id: 'gauge', system: 'water', level: 3, f: ['sensor.drift', 'WTR.PRESS'], call: 40, see: [P('WTR.PRESS', 6)], where: ['WTR-P1', 'WTR-NET', 'WTR.LEVEL'], what: ['pump.trip', 'pipe.burst', 'supply.lost'], pages: ['/water', '/trends'] },
  { id: 'rail', system: 'channel', level: 3, f: ['rail.move', 'CT'], call: 90, see: [P('QUAY.RAIL', 5)], mute: ['QUAY-RAIL'], where: ['QUAY', 'STS-4', 'CHANNEL'], what: ['cp.out', 'part.worn', 'silt.shoal'], pages: ['/channel', '/cranes'] },
  { id: 'bags', system: 'cruise', level: 3, f: ['bag.belt', 'CRUISET'], call: 180, see: [P('CRU.OFF', undefined, 10), P('CRU.BAGS', 2500)], where: ['GW-1', 'ESC-1', 'LIFT-T'], what: ['passport.down', 'gangway.out', 'lift.stuck'], pages: ['/cruise'] },
  { id: 'tank', system: 'liquid', level: 3, f: ['gauge.stuck', 'TK-FILL'], call: 120, see: [P('LIQ.RATE', 1000), P('TK-2.LEVEL', undefined, 8)], where: ['JETTY', 'VRU', 'TK-3'], what: ['valve.shut', 'gas.leak', 'vru.out'], pages: ['/liquid', '/trends'] },
  { id: 'lines', system: 'pilotage', level: 3, f: ['mooring.untended', 'CT'], call: 180, see: [P('MOOR.CT', 32)], where: ['TUG-1', 'JETTY', 'QUAY'], what: ['line.break', 'tug.out', 'berth.fast'], pages: ['/pilotage', '/weather'] },
  { id: 'coldDoor', system: 'water', level: 3, f: ['cold.door', 'COLD'], call: 90, see: [P('COLD.OUT', 95)], where: ['CH-1', 'AHU-SS', 'BLK-F1'], what: ['cold.trip', 'chiller.trip', 'valve.stuck'], pages: ['/water?tab=climate'] },
  { id: 'silo', system: 'bulk', level: 3, f: ['silo.heat', 'SILO-2'], call: 130, see: [P('BLK.HOT', 30)], mute: ['BLK-HOT'], where: ['SILO-3', 'BELT-3', 'DUST-1'], what: ['bearing.hot', 'dust.filter', 'smoke.seen'], pages: ['/bulk'] },
];
/** Safe repair: the steps are in their right order in repairs.json. */
export const REPAIRS: { id: string; system: SystemId; f: readonly [string, string] }[] = [
  { id: 'crane', system: 'cranes', f: ['sts.trip', 'STS-2'] }, { id: 'belt', system: 'bulk', f: ['bearing.hot', 'BELT-3'] }, { id: 'pump', system: 'water', f: ['pump.trip', 'WTR-P1'] }, { id: 'feeder', system: 'power', f: ['cable.fault', 'CAB-3'] }, { id: 'arm', system: 'liquid', f: ['gas.leak', 'JETTY'] },
  { id: 'shore', system: 'power', f: ['sp.bond', 'SP-C'] }, { id: 'lift', system: 'cruise', f: ['lift.stuck', 'LIFT-T'] }, { id: 'reefer', system: 'yard', f: ['reefer.power', 'BLK-F1'] },
];

// Shift challenge -----------------------------------------------------------------------------------------------------------
export const SCORES = ['safety', 'nature', 'delay', 'cost', 'talk'] as const;
export type ScoreId = (typeof SCORES)[number];
/** One thing that happens in a shift. The student says how urgent it is, answers the caller, and acts in the port. */
export interface TaskDef { k: string; /** minutes after the start */ at: number; f?: readonly [type: string, target: string]; run?: Cmd[]; /** 1 = at once, 2 = soon, 3 = later */ prio: 1 | 2 | 3; /** minutes of port time that are a good time */ in: number; page: string; on: Check[]; by: Cmd[]; score: ScoreId }
export interface ShiftDef { id: string; role: Role; day?: number; hour?: number; hours: number; hand: Cmd[]; tasks: TaskDef[] }
const T = (k: string, at: number, prio: 1 | 2 | 3, min: number, score: ScoreId, page: string, on: Check | Check[], by: Cmd[], o: Partial<TaskDef> = {}): TaskDef => ({ k, at, prio, in: min, score, page, on: Array.isArray(on) ? on : [on], by, ...o });
const auto = (...m: string[]): Cmd[] => m.map((q) => ['PORT', `${q}.auto`, false] as const);
export const SHIFTS: ShiftDef[] = [
  { id: 'duty', role: 'duty', hours: 3, hand: auto('safety', 'security', 'it'), tasks: [
    T('grid', 10, 1, 15, 'delay', '/power', C('power.battery'), [['SS-M', 'power.battery', { mode: 'discharge' }]], { f: ['grid.lost', 'HV-A'] }), T('squall', 35, 1, 20, 'safety', '/pilotage', C('calls.tend'), [['$CT', 'calls.tend']], { run: [['SEA', 'weather.preset', 'squall']] }), T('door', 60, 2, 20, 'safety', '/security', C('security.step'), [['$sec', 'security.step', '$next']], { f: ['door.forced', 'DOOR-3'] }),
    T('jit', 85, 3, 60, 'cost', '/calls', C('calls.jit', undefined, true), [['$next', 'calls.jit', true]]), T('gate', 110, 2, 30, 'delay', '/gate', [C('yard.lanes'), C('yard.quota')], [['GATEHOUSE', 'yard.lanes', 8]], { f: ['gate.ocr', 'GATEHOUSE'] })] },
  { id: 'vts', role: 'vts', day: 2, hours: 3, hand: auto('it'), tasks: [
    T('haze', 8, 1, 15, 'safety', '/calls', C('calls.channel', undefined, 'closed'), [['CHANNEL', 'calls.channel', 'closed']], { run: [['SEA', 'weather.preset', 'fog']] }), T('buoy', 30, 2, 30, 'safety', '/weather', [C('alarm.ack')], [['*', 'alarm.ack']], { f: ['buoy.adrift', 'BUOY-G9'] }), T('radar', 55, 1, 15, 'safety', '/it', C('it.copy', 'VTSS'), [['VTSS', 'it.copy']], { f: ['vtss.out', 'VTSS'] }),
    T('clear', 85, 2, 20, 'delay', '/calls', C('calls.channel', undefined, 'open'), [['CHANNEL', 'calls.channel', 'open']], { run: [['SEA', 'weather.preset', 'clear']] }), T('slow', 120, 3, 60, 'nature', '/calls', C('calls.jit', undefined, true), [['$next', 'calls.jit', true]])] },
  { id: 'berth', role: 'planner', day: 1, hours: 3, hand: [], tasks: [
    T('jit', 5, 3, 60, 'cost', '/calls', C('calls.jit', undefined, true), [['$next', 'calls.jit', true]]), T('line', 25, 1, 15, 'safety', '/pilotage', C('calls.tend'), [['$tanker', 'calls.tend']], { f: ['mooring.untended', 'JETTY'] }), T('silt', 55, 2, 45, 'delay', '/channel', C('calls.survey'), [['CHANNEL', 'calls.survey']], { f: ['silt.shoal', 'CHANNEL'] }),
    T('dredge', 80, 2, 60, 'delay', '/channel', C('dredge.plan'), [['DRG-1', 'dredge.plan', { from: 6, to: 7, deep: 0 }]]), T('hold', 120, 2, 30, 'delay', '/calls', C('calls.hold'), [['$in', 'calls.hold', true]], { f: ['tug.out', 'TUG-1'] })] },
  { id: 'yard', role: 'planner', hours: 3, hand: auto('safety'), tasks: [
    T('reefer', 5, 1, 20, 'cost', '/yard', C('fault.clear'), [['reefer.power|BLK-F1', 'fault.clear']], { f: ['reefer.power', 'BLK-F1'] }), T('stuck', 30, 1, 15, 'safety', '/cranes', C('yard.recover'), [['STS-2', 'yard.recover', 'stop']], { f: ['sts.spreader', 'STS-2'] }), T('quota', 60, 3, 45, 'delay', '/gate', C('yard.quota'), [['GATEHOUSE', 'yard.quota', 60]]),
    T('leak', 85, 1, 10, 'nature', '/yard', [C('yard.leak'), C('safety.send')], [['BLK-H1', 'yard.leak']], { f: ['dg.leak', 'BLK-H1'] }), T('rope', 125, 3, 60, 'cost', '/assets?tab=parts', C('upkeep.order'), [['STS-1:rope', 'upkeep.order']])] },
  { id: 'electric', role: 'engineer', hours: 3, hand: [], tasks: [
    T('feeder', 5, 1, 15, 'delay', '/power', C('power.battery'), [['SS-M', 'power.battery', { mode: 'discharge' }]], { f: ['grid.lost', 'HV-A'] }), T('back', 35, 2, 30, 'cost', '/power', [E('fault.cleared', { fault: 'grid.lost' })], [['grid.lost|HV-A', 'fault.clear']]), T('chiller', 60, 2, 30, 'delay', '/water?tab=climate', C('climate.lead'), [['CHW', 'climate.lead', 'CH-2']], { f: ['chiller.trip', 'CH-1'] }),
    T('pump', 90, 2, 30, 'delay', '/water', C('water.lead', undefined, 2), [['WTR', 'water.lead', 2]], { f: ['pump.trip', 'WTR-P1'] }), T('light', 125, 3, 45, 'nature', '/energy', C('energy.shield', undefined, true), [['PORT', 'energy.shield', true]])] },
  { id: 'tanker', role: 'safety', hour: 8, hours: 3, hand: auto('liquid', 'spill'), tasks: [
    T('light', 10, 1, 8, 'safety', '/liquid', C('liquid.stop'), [['JETTY', 'liquid.stop', 1]], { f: ['lightning.near', 'JETTY'] }), T('clear', 40, 3, 60, 'delay', '/liquid', C('liquid.reset'), [['lightning.near|JETTY', 'fault.clear'], ['JETTY', 'liquid.reset']], { run: [['lightning.near|JETTY', 'fault.clear']] }), T('gas', 70, 1, 8, 'safety', '/fire', C('safety.send'), [['FOAM-1', 'safety.send']], { f: ['gas.leak', 'JETTY'] }),
    T('boom', 95, 1, 15, 'nature', '/fire?tab=oil', C('spill.boom', 'BOOM-J', true), [['BOOM-J', 'spill.boom', true]], { f: ['hull.leak', 'JETTY'] }), T('skim', 120, 2, 30, 'nature', '/fire?tab=oil', C('spill.skim', undefined, true), [['OIL', 'spill.skim', true]])] },
  { id: 'emergency', role: 'safety', hours: 3, hand: auto('safety', 'spill', 'security'), tasks: [
    T('fire', 5, 1, 8, 'safety', '/fire', C('safety.send'), [['FIRE-1', 'safety.send'], ['FIRE-2', 'safety.send']], { f: ['shed.fire', 'WAREHOUSE'] }), T('stop', 14, 1, 12, 'safety', '/fire', C('safety.act', 'Z-WARE'), [['Z-WARE', 'safety.act', 'stopWork']]), T('water', 60, 1, 8, 'safety', '/fire', C('safety.ring'), [['CT', 'safety.ring']], { f: ['man.over', 'CT'] }),
    T('item', 95, 2, 15, 'safety', '/security', C('security.step'), [['$sec', 'security.step', '$next']], { f: ['item.left', 'CRUISET'] }), T('storm', 130, 3, 45, 'cost', '/fire?tab=storm', C('plan.item'), [['PLAN-cranes', 'plan.item', true]])] },
];
/** Team exercise: each role knows something that the others do not know. The team agrees on one order of answers for a scenario. */
export const TEAMS: { id: string; scenario: string; stage: string; roles: string[]; /** answers in a good order */ plan: string[]; /** answers that do not help */ extra: string[] }[] = [
  { id: 'blackout', scenario: 'grid', stage: '', roles: ['duty', 'engineer', 'planner', 'safety'], plan: ['battery', 'gen', 'rescueCrane', 'quota'], extra: ['fire', 'close', 'level2'] },
  { id: 'warehouse', scenario: 'shedFire', stage: '', roles: ['safety', 'duty', 'engineer', 'planner'], plan: ['wareStop', 'fire', 'warePump', 'med'], extra: ['foam', 'battery', 'goWork'] },
  { id: 'spill', scenario: 'oil', stage: '', roles: ['safety', 'vts', 'duty', 'planner'], plan: ['boomJ', 'close', 'boomI', 'skim'], extra: ['warePump', 'more', 'jit'] },
  { id: 'gale', scenario: 'wind', stage: '', roles: ['vts', 'planner', 'duty', 'safety'], plan: ['close', 'stopWork', 'cranes', 'tend'], extra: ['jit', 'dredge', 'more'] },
];
/** Journeys: the camera follows one thing through the port. Each stop is a place in 3D and the readings there. */
export const JOURNEYS: { id: string; stops: { view: string; see: string[]; page?: string }[] }[] = [
  { id: 'import', stops: [{ view: 'entrance', see: ['VTS.MOVING', 'CHN.UKC'] }, { view: 'STS-3', see: ['STS-3.STATE', 'STS-3.MPH'], page: '/cranes' }, { view: 'yard', see: ['YRD.DENS', 'YRD.SHIFT'], page: '/yard' }, { view: 'CUSTOMS', see: ['CUS.HELD', 'CUS.WAIT'], page: '/gate' }, { view: 'RTG-5', see: ['YRD.RTG'], page: '/yard' }, { view: 'GATEHOUSE', see: ['GATE.VISIT', 'GATE.HOUR'], page: '/gate' }] },
  { id: 'export', stops: [{ view: 'GATEHOUSE', see: ['GATE.QUEUE', 'GATE.LANES'], page: '/gate' }, { view: 'yard', see: ['YRD.DENS'], page: '/yard' }, { view: 'RMG-1', see: ['RAIL.TRAINS', 'RAIL.LATE'], page: '/gate' }, { view: 'STS-2', see: ['STS-2.STATE', 'CT.TRACT'], page: '/cranes' }, { view: 'quay', see: ['CT.GM', 'CT.LIST'], page: '/cranes' }, { view: 'entrance', see: ['VTS.MOVING'], page: '/vts' }] },
  { id: 'ship', stops: [{ view: 'channel', see: ['CHN.OUTER', 'ENV.TIDE'], page: '/vts' }, { view: 'entrance', see: ['PIL.FREE', 'ENV.HS'], page: '/pilotage' }, { view: 'TUG-1', see: ['TUG.FREE'], page: '/pilotage' }, { view: 'quay', see: ['MOOR.CT', 'CT.LEFT'], page: '/pilotage' }, { view: 'SP-C', see: ['SP-C.STATE'], page: '/power' }, { view: 'port', see: ['VTS.MOVING', 'VTS.ANCHOR'], page: '/calls' }] },
  { id: 'grain', stops: [{ view: 'bulk', see: ['BLK.LEFT', 'UNL-1.STATE'], page: '/bulk' }, { view: 'UNL-1', see: ['UNL-1.HOPPER', 'BLK.RATE'], page: '/bulk' }, { view: 'BELT-1', see: ['BELT-1.SPEED', 'BLK.DUST'], page: '/bulk' }, { view: 'SILO-2', see: ['BLK.HOT', 'BLK.STOCK'], page: '/bulk' }, { view: 'RAIL', see: ['BLK.TRUCKS', 'RAIL.TRAINS'], page: '/gate' }] },
  { id: 'fuel', stops: [{ view: 'JETTY', see: ['LIQ.STEP', 'LIQ.LEFT'], page: '/liquid' }, { view: 'liquid', see: ['LIQ.RATE', 'LIQ.BAR'], page: '/liquid' }, { view: 'TK-2', see: ['TK-2.LEVEL', 'LIQ.HIGH'], page: '/liquid' }, { view: 'VRU', see: ['LIQ.VRU', 'LIQ.GAS'], page: '/liquid' }, { view: 'BARGE-1', see: ['SVC.BARGE', 'SVC.FLOW'], page: '/services' }] },
  { id: 'guest', stops: [{ view: 'cruise', see: ['CRU.ANGLE', 'CRU.OPEN'], page: '/cruise' }, { view: 'GW-1', see: ['CRU.QOUT', 'CRU.OFF'], page: '/cruise' }, { view: 'CRUISET', see: ['CRU.WAIT', 'AHU-CR.TEMP'], page: '/cruise' }, { view: 'LIFT-T', see: ['LFT.WAIT', 'LFT.ESC'], page: '/water?tab=lifts' }, { view: 'CRUISE', see: ['CRU.KERB', 'CRU.BAGS'], page: '/cruise' }] },
  { id: 'kwh', stops: [{ view: 'SS-M', see: ['PWR.GRID', 'PWR.SOURCE'], page: '/power' }, { view: 'SS-M', see: ['TX-1.LOAD', 'PWR.PF'], page: '/power' }, { view: 'SS-3', see: ['SS-3.MW', 'SS-3.KV'], page: '/power' }, { view: 'STS-4', see: ['PWR.CRANES', 'PWR.BACK'], page: '/cranes' }, { view: 'BLK-F1', see: ['YRD.PLUGS'], page: '/yard' }, { view: 'SP-P', see: ['SP-P.STATE', 'SP-P.MW'], page: '/power' }] },
];
export const LABS = ['tide', 'squat', 'sway', 'balance', 'mooring', 'yard', 'queue', 'surge', 'peak'] as const;
export type LabId = (typeof LABS)[number];
export const LAB_OF: Record<LabId, SystemId> = { tide: 'weather', squat: 'channel', sway: 'cranes', balance: 'cranes', mooring: 'pilotage', yard: 'yard', queue: 'gate', surge: 'liquid', peak: 'power' };
/** A quiz takes this many questions, first those that were wrong before. */
export const QUIZ = { ask: 6, pass: 0.7 };
