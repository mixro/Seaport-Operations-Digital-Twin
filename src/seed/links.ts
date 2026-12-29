import { ASSETS } from './assets';
import { subOfReefer } from './power';
import { BUILDINGS, SILOS, YARD, type P2 } from './site';

/** What feeds what, as one graph. The lists on each asset give most links, the rest is written here. */
const MORE: [from: string, to: string[]][] = [
  ['GRID', ['TX-1', 'TX-2']], ['TX-1', ['SS-M']], ['TX-2', ['SS-M']], ['GEN', ['SS-M']], ['SS-M', ['SS-1', 'SS-2', 'SS-3', 'SS-4', 'SS-5', 'SS-6']],
  ['SS-1', ['LIQCTRL', 'VRU']], ['JETTY', ['VRU']], ['SS-2', ['UNL-1', 'UNL-2', 'BULKCTRL']], ['BELT-3', SILOS.map((s) => s.id)], ['SS-5', ['WAREHOUSE', 'CH-2']],
  ['SS-6', ['POC', 'VTS', 'CUSTOMS', 'WORKSHOP', 'STP', 'FIRESTN', 'RMG-1', 'RMG-2']], ['SRV-1', ['POC']], ['WTR-NET', ['POC', 'CRUISET', 'CT', 'CUSTOMS']], ['WAREHOUSE', ['MP']],
  ...Array.from({ length: 24 }, (_, i): [string, string[]] => [subOfReefer(i), ['BLK-' + YARD.block(i).id]]).filter(([, l]) => l[0]!.startsWith('BLK-F')),
];
const up = new Map<string, Set<string>>(), down = new Map<string, Set<string>>();
const link = (a: string, b: string) => { if (a === b) return; if (!down.has(a)) down.set(a, new Set()); if (!up.has(b)) up.set(b, new Set()); down.get(a)!.add(b); up.get(b)!.add(a); };
for (const a of ASSETS.values()) { for (const f of a.feeds ?? []) link(a.id, f); for (const f of a.fedBy ?? []) link(f, a.id); }
for (const [a, l] of MORE) for (const b of l) link(a, b);

export interface Edge { from: string; to: string; way: 'up' | 'down'; step: number }
/** A chain stops at a berth and at cooling units, so that it stays one story and does not run in circles. */
const ends = (id: string) => ['berth', 'ahu', 'chiller', 'room'].includes(ASSETS.get(id)?.kind ?? '');
/** Everything on the way to an asset and everything that depends on it, nearest first. */
export function pathOfAsset(id: string): Edge[] {
  const out: Edge[] = []; for (const [way, map] of [['up', up], ['down', down]] as const) { const seen = new Set([id]); let now = [id]; for (let step = 1; now.length && step < 12; step++) { const next: string[] = []; for (const a of now) if (step === 1 || !ends(a)) for (const b of map.get(a) ?? []) { out.push(way === 'up' ? { from: b, to: a, way, step } : { from: a, to: b, way, step }); if (!seen.has(b)) { seen.add(b); next.push(b); } } now = next; } }
  return out;
}
export const feedsOf = (id: string) => [...(down.get(id) ?? [])], fedByOf = (id: string) => [...(up.get(id) ?? [])];

/** Places of names that have no body of their own, such as a system or the public grid. */
const NAMED: Record<string, P2> = {
  GRID: [-340, 900], 'TX-1': [-345, 612], 'TX-2': [-295, 612], UPS: [-315, 580], 'WTR-IN': [1090, 780], 'WTR-NET': [895, 512], YARD: [410, 220], CHANNEL: [400, -6000], QUAY: [400, 0], BW: [215, -1720], AIDS: [400, -2300], PORT: [852, 118], PLAN: [852, 118],
  FP: [1075, 552], OIL: [-950, -300], INTAKE: [1935, -55], AIR: [1100, 1150], SEAW: [-1300, -85], OFFICE: [852, 118], LIFTS: [1595, 80], POS: [1100, 105], MSW: [20, 590], PCS: [858, 122], GATEIT: [542, 640], VTSS: [852, 78], CRNPLC: [400, 60], CNVPLC: [-140, 90],
};
const IT = ['TOS', 'SCADA', 'RFM', 'VHF', 'WIFI', '5G', 'NTP', 'BKP', 'NET-A', 'NET-B', 'CHW'];
/** Ground place and height of the top of an asset. */
export function placeOf(id: string): [number, number, number] | null {
  const a = ASSETS.get(id); if (a) { const b = a.building && BUILDINGS.find((q) => q.id === a.building); return [a.at[0], a.at[1], a.at[2] + (b ? Math.max(a.size[2], b.h) : a.size[2])]; }
  const n = NAMED[id] ?? (IT.includes(id) ? NAMED.PCS : undefined); return n ? [n[0], n[1], 12] : null;
}
