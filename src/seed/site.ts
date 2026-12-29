/**
 * The fictional site, in metres. x is east, y is north, z is up from chart datum.
 * The quay wall is the line y = 0; land is north of it, the basin is south of it.
 */
export type P2 = [number, number];
export const QUAY = 5; // paved level above chart datum
export const CONTAINER = { l20: 6.06, l40: 12.19, w: 2.44, h: 2.59, pitch: 6.5, row: 2.85 };

export const CHANNEL = { x: 400, half: 130, buoyHalf: 150, outerFrom: -9700, innerFrom: -4200, innerTo: -995, outerDepth: 17.5, innerDepth: 16.5, slope: 6 };
export const TURN = { x: 400, y: -620, r: 375, depth: 16.5 };
export const PILOT_STATION = { x: 400, y: -11500 };
export const ANCHORAGE = [0, 1, 2, 3, 4, 5].map((i) => ({ id: `A${i + 1}`, x: i < 3 ? -850 : 1650, y: -10450 - (i % 3) * 1250, r: 560 }));

export interface Berth { id: string; quay: string; x0: number; x1: number; depth: number; kind: 'container' | 'bulk' | 'tanker' | 'multi' | 'cruise'; y: number }
export const BERTHS: Berth[] = [
  { id: 'BULK', quay: 'QB', x0: -430, x1: -160, depth: 14.5, kind: 'bulk', y: 0 },
  { id: 'CT', quay: 'QC', x0: 0, x1: 800, depth: 16.5, kind: 'container', y: 0 },
  { id: 'MP', quay: 'QM', x0: 900, x1: 1300, depth: 12, kind: 'multi', y: 0 },
  { id: 'CRUISE', quay: 'QP', x0: 1420, x1: 1770, depth: 10.5, kind: 'cruise', y: 0 },
  { id: 'JETTY', quay: 'QL', x0: -1080, x1: -820, depth: 14, kind: 'tanker', y: -240 },
];
export const BREAKWATERS: { id: string; line: P2[]; head: 'red' | 'green' }[] = [
  { id: 'BW-W', line: [[-1450, 0], [-1450, -900], [-900, -1430], [215, -1720]], head: 'red' },
  { id: 'BW-E', line: [[2280, 0], [2280, -720], [1500, -1330], [600, -1560]], head: 'green' },
];
export const YARD = {
  cols: 3, rows: 8, bays: 34, wide: 6, tiers: 5, x0: 18, y0: 75, dx: 262, dy: 39,
  block: (i: number) => ({ x: 18 + (i % 3) * 262, y: 75 + Math.floor(i / 3) * 39, id: `${'ABCDEFGH'[Math.floor(i / 3)]}${(i % 3) + 1}` }),
  length: 34 * 6.5, span: 23.5,
};
export const STS = { count: 6, seaRail: 4, landRail: 34, base: 22, liftAbove: 45, outreach: 60, backreach: 16, x: (i: number) => [70, 165, 260, 480, 575, 720][i]! };
export const TANKS = Array.from({ length: 12 }, (_, i) => ({ id: `TK-${i + 1}`, x: -1340 + (i % 6) * 94, y: 395 - Math.floor(i / 6) * 100, r: 15, h: 14.5, floating: i < 8 }));
export const SILOS = Array.from({ length: 12 }, (_, i) => ({ id: `SILO-${i + 1}`, x: -405 + (i % 6) * 21, y: 150 + Math.floor(i / 6) * 21, r: 9.5, h: 38 }));

export interface Building { id: string; x: number; y: number; w: number; d: number; h: number; color: string; style: 'office' | 'shed' | 'plant' | 'hall' | 'tower'; roof?: string; inside?: 'control' | 'vts' | 'substation' | 'cruise' | 'workshop' | 'store' }
export const BUILDINGS: Building[] = [
  { id: 'POC', x: 852, y: 118, w: 46, d: 26, h: 13, color: '#e9ecec', style: 'office', inside: 'control' },
  { id: 'VTS', x: 852, y: 78, w: 11, d: 11, h: 52, color: '#e4e7e7', style: 'tower', inside: 'vts' },
  { id: 'SS-M', x: -315, y: 580, w: 120, d: 46, h: 9, color: '#d8d3c4', style: 'plant', inside: 'substation' },
  { id: 'GEN', x: -190, y: 580, w: 52, d: 30, h: 9, color: '#c9cdbf', style: 'plant' },
  { id: 'CUSTOMS', x: 20, y: 590, w: 120, d: 46, h: 9, color: '#dcd6ca', style: 'shed' },
  { id: 'GATEHOUSE', x: 542, y: 640, w: 60, d: 16, h: 8, color: '#e9ecec', style: 'office' },
  { id: 'WORKSHOP', x: 700, y: 445 + 80, w: 90, d: 36, h: 12, color: '#b9c4c9', style: 'shed', inside: 'workshop' },
  { id: 'BULKSTORE', x: -290, y: 270, w: 190, d: 60, h: 20, color: '#c7bb97', style: 'shed', roof: '#a89a72', inside: 'store' },
  { id: 'WAREHOUSE', x: 1100, y: 105, w: 220, d: 48, h: 12, color: '#c3ccc4', style: 'shed', roof: '#8c988f' },
  { id: 'CRUISET', x: 1595, y: 80, w: 300, d: 56, h: 15, color: '#eef0ee', style: 'hall', inside: 'cruise' },
  { id: 'WTR-B', x: 1090, y: 545, w: 50, d: 26, h: 8, color: '#cfdcda', style: 'plant' },
  { id: 'STP', x: 1290, y: 545, w: 60, d: 26, h: 7, color: '#d0d6c8', style: 'plant' },
  { id: 'FIRESTN', x: 960, y: 560, w: 46, d: 26, h: 9, color: '#c98f82', style: 'shed' },
  { id: 'TUGBASE', x: 2060, y: 60, w: 70, d: 26, h: 9, color: '#dfe3e2', style: 'office' },
  { id: 'MARSHOP', x: 2160, y: 70, w: 60, d: 30, h: 11, color: '#b9c4c9', style: 'shed' },
  { id: 'LIQCTRL', x: -760, y: 330, w: 34, d: 18, h: 7, color: '#e2ddd6', style: 'office' },
  { id: 'BULKCTRL', x: -140, y: 90, w: 26, d: 16, h: 9, color: '#e2ddd6', style: 'office' },
];
export const RAIL = { y: [432, 445, 458, 471], x0: -300, x1: 860, lead: [[-300, 451], [-560, 500], [-900, 640], [-3000, 700]] as P2[] };
export const ROADS: { line: P2[]; w: number }[] = [
  { line: [[-3200, 750], [4200, 750]], w: 16 }, { line: [[4200, 750], [5200, 1500]], w: 16 }, // access road to the city
  { line: [[621, 742], [621, 648]], w: 72 }, // gate plaza
  { line: [[625, 660], [625, 500], [820, 500]], w: 18 }, { line: [[820, 500], [820, 62]], w: 14 }, // into the yard
  { line: [[-60, 402], [820, 402]], w: 14 }, { line: [[-60, 418], [-60, 5]], w: 14 }, { line: [[820, 62], [820, 5]], w: 14 }, { line: [[-60, 418], [820, 418]], w: 13 }, // the last one is the lane of the rail cranes
  { line: [[-88, 402], [-88, 98]], w: 30 }, { line: [[-103, 402], [-60, 402]], w: 14 }, { line: [[-103, 101], [-60, 101]], w: 9 }, // tractor park
  { line: [[440, 713], [584, 713]], w: 30 }, { line: [[270, 520], [625, 520]], w: 10 }, { line: [[-62, 553], [104, 553]], w: 16 }, { line: [[-55, 520], [-55, 553]], w: 8 }, { line: [[98, 520], [98, 553]], w: 8 }, // waiting park and customs { line: [[-480, 48], [-110, 48], [-60, 58], [830, 58], [880, 48], [1330, 48]], w: 14 },
  { line: [[270, 402], [270, 62]], w: 12 }, { line: [[532, 402], [532, 62]], w: 12 }, // between yard columns
  { line: [[-1450, 520], [270, 520]], w: 10 }, { line: [[-560, 520], [-560, 30], [-430, 30]], w: 10 }, { line: [[-950, 520], [-950, 20]], w: 9 },
  { line: [[880, 750], [880, 60]], w: 10 }, { line: [[1375, 610], [1375, 40]], w: 12 }, { line: [[1375, 160], [1860, 160], [1860, 30], [2240, 30]], w: 10 },
];
/** Lateral marks every 1300 m, in pairs. Region A: red to port, green to starboard when entering from sea. */
export interface Buoy { id: string; x: number; y: number; type: 'port' | 'starboard' | 'safe' | 'isolated' | 'special' | 'cardinal'; light: { color: 'red' | 'green' | 'white' | 'yellow'; period: number; flashes: number; long?: boolean; offset: number } }
export const BUOYS: Buoy[] = [
  ...Array.from({ length: 7 }, (_, i) => i).flatMap((i) => {
    const y = -9700 + i * 1300;
    return [
      { id: `R${(i + 1) * 2}`, x: 400 - 150, y, type: 'port', light: { color: 'red', period: 4, flashes: 1, offset: i * 0.6 } },
      { id: `G${(i + 1) * 2 - 1}`, x: 400 + 150, y, type: 'starboard', light: { color: 'green', period: 4, flashes: 1, offset: i * 0.6 } },
    ] as Buoy[];
  }),
  { id: 'SW', x: 400, y: -10200, type: 'safe', light: { color: 'white', period: 10, flashes: 1, long: true, offset: 0 } },
  { id: 'ID', x: -1250, y: -5200, type: 'isolated', light: { color: 'white', period: 6, flashes: 2, offset: 1 } },
  { id: 'SC', x: 1500, y: -4300, type: 'cardinal', light: { color: 'white', period: 15, flashes: 6, long: true, offset: 0 } },
  { id: 'SP1', x: -600, y: -9500, type: 'special', light: { color: 'yellow', period: 5, flashes: 1, offset: 0 } },
];
export const LIGHTHOUSE = { x: 2520, y: 120, h: 38, period: 15, flashes: 3 };
export const LEADING = [{ x: 400, y: 640, h: 34 }, { x: 400, y: 1250, h: 62 }];
export const MASTS: P2[] = [
  ...[-30, 255, 517, 790].flatMap((x) => [66, 145, 223, 301, 379].map((y) => [x, y] as P2)),
  ...[-420, -260, -120].map((x) => [x, 62] as P2), ...[-1420, -1180, -940, -780].flatMap((x) => [[x, 140], [x, 460]] as P2[]),
  ...[920, 1100, 1290].flatMap((x) => [[x, 62], [x, 300]] as P2[]), ...[1410, 1595, 1780].map((x) => [x, 150] as P2), ...[-300, 0, 300, 600, 850].map((x) => [x, 490] as P2), [560, 690], [690, 690], [2000, 40], [2200, 110],
];
/** Buried and overhead lines, by system. */
export const LINES: { id: string; system: 'power' | 'water' | 'drain' | 'product' | 'conveyor' | 'data'; z: number; r: number; line: P2[] }[] = [
  { id: 'HV-A', system: 'power', z: 3.6, r: 0.5, line: [[-1500, 900], [-340, 900], [-340, 603]] }, { id: 'HV-B', system: 'power', z: 3.6, r: 0.5, line: [[2400, 900], [-300, 900], [-300, 603]] },
  // The ring: one line for each cable between two substations.
  { id: 'CAB-1', system: 'power', z: 3.9, r: 0.4, line: [[-330, 557], [-330, 516], [-600, 516], [-600, 303]] }, { id: 'CAB-2', system: 'power', z: 3.9, r: 0.4, line: [[-600, 297], [-600, 56], [-473, 56], [-473, 69]] }, { id: 'CAB-3', system: 'power', z: 3.9, r: 0.4, line: [[-467, 69], [-467, 56], [-115, 56], [-115, 119]] },
  { id: 'CAB-4', system: 'power', z: 3.9, r: 0.4, line: [[-109, 119], [-109, 56], [902, 56], [902, 69]] }, { id: 'CAB-5', system: 'power', z: 3.9, r: 0.4, line: [[908, 69], [908, 56], [1395, 56], [1395, 89]] }, { id: 'CAB-6', system: 'power', z: 3.9, r: 0.4, line: [[1401, 95], [1401, 112], [1340, 112], [1340, 527], [1016, 527]] }, { id: 'CAB-7', system: 'power', z: 3.9, r: 0.4, line: [[1004, 527], [990, 527], [990, 508], [-300, 508], [-300, 557]] },
  { id: 'HV-L', system: 'power', z: 3.9, r: 0.35, line: [[-606, 300], [-765, 300], [-765, 342]] }, { id: 'HV-G', system: 'power', z: 3.9, r: 0.4, line: [[-216, 580], [-255, 580]] }, { id: 'HV-S', system: 'power', z: 3.9, r: 0.35, line: [[1600, 595], [1600, 640], [-270, 640], [-270, 603]] }, { id: 'SP-L1', system: 'power', z: 3.9, r: 0.35, line: [[911, 72], [936, 72], [936, 8]] }, { id: 'SP-L2', system: 'power', z: 3.9, r: 0.35, line: [[1404, 92], [1430, 118], [1470, 118], [1470, 8]] },
  { id: 'W-MAIN', system: 'water', z: 3.2, r: 0.5, line: [[2400, 780], [1090, 780], [1090, 560]] }, { id: 'W-NET1', system: 'water', z: 3.4, r: 0.35, line: [[1090, 532], [1090, 512], [895, 512], [895, 52], [-600, 52]] }, { id: 'W-NET2', system: 'water', z: 3.4, r: 0.35, line: [[1090, 512], [1395, 512], [1395, 52], [2100, 52]] },
  { id: 'DR-1', system: 'drain', z: 1.6, r: 0.8, line: [[262, 400], [262, -4]] }, { id: 'DR-2', system: 'drain', z: 1.6, r: 0.8, line: [[524, 400], [524, -4]] }, { id: 'DR-3', system: 'drain', z: 1.6, r: 0.8, line: [[890, 420], [890, -4]] },
  { id: 'PIPE-J', system: 'product', z: 7.5, r: 0.45, line: [[-940, -222], [-940, 110], [-1340, 110]] },
];
export const VIEWPOINTS: { id: string; from: [number, number, number]; to: [number, number, number] }[] = [
  { id: 'port', from: [-820, -2350, 1180], to: [430, -470, 0] }, { id: 'quay', from: [-160, -190, 46], to: [330, 60, 20] }, { id: 'yard', from: [900, 480, 95], to: [380, 190, 0] }, { id: 'bulk', from: [-600, -230, 90], to: [-280, 140, 15] },
  { id: 'liquid', from: [-1420, -560, 150], to: [-1040, 180, 0] }, { id: 'cruise', from: [1980, -330, 90], to: [1580, 50, 5] }, { id: 'entrance', from: [720, -2250, 60], to: [400, -1200, 0] }, { id: 'channel', from: [900, -10100, 260], to: [400, -8200, 0] }, { id: 'landside', from: [980, 960, 150], to: [380, 540, 0] },
];
