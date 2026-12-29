import { BERTHS, BREAKWATERS, BUILDINGS, BUOYS, LIGHTHOUSE, MASTS, QUAY, SILOS, STS, TANKS, YARD } from './site';
import { MAST_FEED, SS, SUB_AT } from './power';
import { BOOMS, CAMS, DOORS, DRAINS, FENCE, PROTECT, SKIMMERS, SPILL, UNITS, ZONES, DREDGE, RAIN } from './safety';
import { CHILL, COLD, LIFTS, ROOMS } from './control';
import type { PageId } from '@/ui/nav';

/** One entry for each thing a student can select. The ID is the same in 3D, diagrams, alarms and lessons. */
export interface Asset { id: string; kind: string; page: PageId; at: [number, number, number]; size: [number, number, number]; feeds?: string[]; fedBy?: string[]; building?: string }
const box = (id: string, kind: string, page: PageId, at: Asset['at'], size: Asset['size'], extra: Partial<Asset> = {}): Asset => ({ id, kind, page, at, size, ...extra });
const PAGE_OF: Record<string, PageId> = { POC: 'overview', VTS: 'vts', 'SS-M': 'power', GEN: 'power', CUSTOMS: 'gate', GATEHOUSE: 'gate', WORKSHOP: 'assets', BULKSTORE: 'bulk', WAREHOUSE: 'bulk', CRUISET: 'cruise', 'WTR-B': 'water', STP: 'water', FIRESTN: 'fire', TUGBASE: 'pilotage', MARSHOP: 'assets', LIQCTRL: 'liquid', BULKCTRL: 'bulk' };

export const RTG_COUNT = 18;
export const STATIC_ASSETS: Asset[] = [
  ...BUILDINGS.map((b) => box(b.id, 'building', PAGE_OF[b.id]!, [b.x, b.y, QUAY], [b.w, b.d, b.h], { building: b.id })),
  ...Array.from({ length: STS.count }, (_, i) => box(`STS-${i + 1}`, 'sts', 'cranes', [STS.x(i), 5, QUAY], [28, 110, 78], { fedBy: [i < 3 ? 'SS-3' : 'SS-4'], feeds: ['CT'] })),
  ...Array.from({ length: 24 }, (_, i) => { const b = YARD.block(i); return box(`BLK-${b.id}`, 'block', 'yard', [b.x + YARD.length / 2, b.y + 9, QUAY], [YARD.length, 18, 14], { feeds: ['GATEHOUSE'], fedBy: ['CT'] }); }),
  ...TANKS.map((t) => box(t.id, 'tank', 'liquid', [t.x, t.y, QUAY], [t.r * 2, t.r * 2, t.h], { fedBy: ['JETTY'] })),
  ...SILOS.map((t) => box(t.id, 'silo', 'bulk', [t.x, t.y, QUAY], [t.r * 2, t.r * 2, t.h], { fedBy: ['BULK'] })),
  ...BERTHS.map((b) => box(b.id, 'berth', b.kind === 'container' ? 'cranes' : b.kind === 'bulk' || b.kind === 'multi' ? 'bulk' : b.kind === 'tanker' ? 'liquid' : 'cruise', [(b.x0 + b.x1) / 2, b.y, QUAY - 1], [b.x1 - b.x0, 6, 2])),
  ...BUOYS.map((b) => box(`BUOY-${b.id}`, 'buoy-' + b.type, 'weather', [b.x, b.y, 0], [6, 6, 9])),
  ...BREAKWATERS.map((b) => { const h = b.line.at(-1)!; return box(b.id, 'breakwater', 'channel', [h[0], h[1], 4], [16, 16, 16]); }),
  ...[0, 1].map((i) => box(`RMG-${i + 1}`, 'rmg', 'gate', [250 + i * 350, 448, QUAY], [14, 64, 18], { feeds: ['RAIL'] })), box('RAIL', 'rail', 'gate', [410, 448, QUAY], [780, 22, 1], { feeds: ['CT'] }),
  box('LIGHTHOUSE', 'lighthouse', 'weather', [LIGHTHOUSE.x, LIGHTHOUSE.y, QUAY], [12, 12, LIGHTHOUSE.h + 6]),
  box('WTR', 'waterTank', 'water', [1165, 545, QUAY], [28, 28, 11], { feeds: ['WTR-P1', 'WTR-P2'], fedBy: ['WTR-IN'] }),
  box('WTR-P1', 'pump', 'water', [1075, 540, QUAY], [5, 3, 3], { fedBy: ['WTR'], feeds: ['WTR-NET'], building: 'WTR-B' }), box('WTR-P2', 'pump', 'water', [1100, 540, QUAY], [5, 3, 3], { fedBy: ['WTR'], feeds: ['WTR-NET'], building: 'WTR-B' }),
  box('SEA', 'weatherStation', 'weather', [838, 40, QUAY], [3, 3, 14]),
  box('SOLAR', 'solar', 'power', [1860, 465, QUAY], [740, 260, 4], { feeds: ['SS-M'] }),
  ...MASTS.map((m, i) => box(`MAST-${i + 1}`, 'mast', 'energy', [m[0], m[1], QUAY], [3, 3, 34], { fedBy: [MAST_FEED[i]!.sub] })),
  ...SS.map((id) => box(id, 'sub', 'power', [...SUB_AT[id], QUAY], [12, 6, 5], { fedBy: ['SS-M'], feeds: ({ 'SS-1': ['JETTY'], 'SS-2': ['BULK'], 'SS-3': ['STS-1', 'STS-2', 'STS-3'], 'SS-4': ['STS-4', 'STS-5', 'STS-6', 'SP-C'], 'SS-5': ['CRUISET', 'SP-P'], 'SS-6': ['GATEHOUSE', 'WTR-B', 'RAIL'] } as Record<string, string[]>)[id] })),
  box('SP-C', 'shore', 'power', [936, 72, QUAY], [20, 9, 7], { fedBy: ['SS-4'], feeds: ['CT'] }), box('SP-P', 'shore', 'power', [1430, 118, QUAY], [20, 9, 7], { fedBy: ['SS-5'], feeds: ['CRUISE'] }),
  box('UNL-1', 'unl', 'bulk', [-360, 9, QUAY], [19, 86, 56], { fedBy: ['SS-2'], feeds: ['BELT-1'] }), box('UNL-2', 'unl', 'bulk', [-230, 9, QUAY], [19, 86, 56], { fedBy: ['SS-2'], feeds: ['BELT-1'] }),
  box('BELT-1', 'belt', 'bulk', [-290, 40, 12], [280, 4, 4.4], { fedBy: ['UNL-1', 'UNL-2'], feeds: ['CHUTE-1'] }), box('CHUTE-1', 'chute', 'bulk', [-150, 40, QUAY], [9, 9, 16], { fedBy: ['BELT-1'], feeds: ['BELT-2'] }), box('BELT-2', 'belt', 'bulk', [-150, 100, 17], [4, 111, 10], { fedBy: ['CHUTE-1'], feeds: ['CHUTE-2'] }), box('CHUTE-2', 'chute', 'bulk', [-150, 160, QUAY], [9, 9, 28], { fedBy: ['BELT-2'], feeds: ['BELT-3'] }), box('BELT-3', 'belt', 'bulk', [-216, 160, 40], [124, 4, 6], { fedBy: ['CHUTE-2'], feeds: ['SILO-1'] }), box('DUST-1', 'filter', 'bulk', [-164, 176, QUAY], [8, 6, 16], { fedBy: ['SS-2'] }),
  box('MHC-1', 'mhc', 'bulk', [1000, 15, QUAY], [16, 13, 34]), box('MHC-2', 'mhc', 'bulk', [1215, 15, QUAY], [16, 13, 34]), box('VRU', 'vru', 'liquid', [-768, 252, QUAY], [10, 10, 7.5]),
  box('RAMP-1', 'ramp', 'cruise', [983, -1, QUAY], [34, 20, 2]), box('CARYARD', 'cars', 'cruise', [1098, 292, QUAY], [390, 254, 1], { fedBy: ['RAMP-1'] }), box('GW-1', 'gangway', 'cruise', [1553, 5, QUAY], [48, 10, 12], { feeds: ['CRUISET'] }), box('GW-2', 'gangway', 'cruise', [1633, 5, QUAY], [48, 10, 12], { feeds: ['CRUISET'] }), box('BARGE-1', 'barge', 'services', [1880, -46, 0], [62, 12, 11]),
  ...UNITS.map((u) => box(u.id, 'unit', u.kind === 'guard' || u.kind === 'patrol' ? 'security' : 'fire', [...u.home, u.kind === 'boat' || u.kind === 'patrol' ? 1 : QUAY], [9, 3, 4])), ...SKIMMERS.map((id, i) => box(id, 'unit', 'fire', [SPILL.base[0] + i * 20, SPILL.base[1], 1], [15, 6, 6])),
  ...ZONES.map((z) => box(z.id, 'zone', 'fire', [z.at[0], z.at[1], QUAY], [z.r, z.r, 20])), ...BOOMS.map((b) => { const p = b.line[Math.floor(b.line.length / 2)]!; return box(b.id, 'boom', 'fire', [p[0], p[1], 2], [40, 40, 4]); }),
  ...DRAINS.map((d) => box(d.id, 'outfall', 'water', [d.x, -0.6, RAIN.sill - 0.5], [4.6, 1.4, 5.6])), box('SEP', 'separator', 'water', [985, 30, QUAY], [14, 4, 2.4]), box('DRG-1', 'dredger', 'channel', [...DREDGE.home, 0], [104, 19, 26]),
  ...DOORS.map((d) => box(d.id, 'door', 'security', [d.at[0], d.at[1], QUAY], [3.6, 1, 2.6], { building: d.zone })), ...CAMS.map((c) => box(c.id, 'camera', 'security', [c.at[0], c.at[1], QUAY], [1.4, 1.4, 8])), ...FENCE.map((f) => { const [a, b] = [f.line[0]!, f.line.at(-1)!]; return box(f.id, 'fence', 'security', [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, QUAY], [Math.abs(a[0] - b[0]) + 0.6, Math.abs(a[1] - b[1]) + 0.6, 2.8]); }),
  box('FP-E', 'firepump', 'fire', [1070, 552, QUAY], [4, 2.4, 2.4], { fedBy: ['WTR', 'SS-6'], building: 'WTR-B' }), box('FP-D', 'firepump', 'fire', [1080, 552, QUAY], [4, 2.4, 2.4], { fedBy: ['WTR'], building: 'WTR-B' }), box('REEDS', 'reeds', 'fire', [(PROTECT[0].x0 + PROTECT[0].x1) / 2, (PROTECT[0].y0 + PROTECT[0].y1) / 2, 1], [PROTECT[0].x1 - PROTECT[0].x0, PROTECT[0].y1 - PROTECT[0].y0, 4]),
  ...ROOMS.map((r) => box(r.id, 'ahu', 'water', [r.at[0], r.at[1], QUAY + (BUILDINGS.find((b) => b.id === ({ CRUISET: 'CRUISET', POC: 'POC', 'SRV-1': 'POC', 'SS-M': 'SS-M' })[r.room])!.h) + 0.5], [7, 3, 3], { fedBy: [r.sub, 'CH-1', 'CH-2'], feeds: [r.room] })), box('COLD', 'ahu', 'water', [COLD.at[0], COLD.at[1], QUAY + 12.5], [7, 3, 3], { fedBy: ['SS-5'], feeds: ['WAREHOUSE'] }),
  ...Object.entries(CHILL.at).map(([id, at]) => box(id, 'chiller', 'water', [at[0], at[1], QUAY], [11, 5.4, 3.6], { fedBy: [id === 'CH-1' ? 'SS-6' : 'SS-5'], feeds: ROOMS.map((r) => r.id) })), ...LIFTS.map((l) => box(l.id, 'lift', 'water', [l.at[0], l.at[1], QUAY], [2.2, 2, 3])),
  box('SRV-1', 'room', 'it', [858, 122, QUAY], [10, 8, 4], { fedBy: ['SS-6', 'AHU-SRV'], building: 'POC' }), ...[1, 2, 3].map((n) => box(`VAN-${n}`, 'van', 'assets', [700 + (n - 2) * 9, 498, QUAY], [5.6, 2, 2.4])),
];
export const ASSETS = new Map(STATIC_ASSETS.map((a) => [a.id, a]));
