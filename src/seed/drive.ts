/** Teaching values for the hands-on stations. docs/SOURCES.md says which are checked. */
export type Station = 'sts' | 'rtg' | 'ship' | 'vts';
export const STATIONS: Station[] = ['sts', 'ship', 'rtg', 'vts'];
export type Help = 0 | 1 | 2;
/** Samples of the levers in one second. */
export const RATE = 20;
export const HAND = {
  sts: { pivot: 45.4, top: 39, yMin: -62, yMax: 46 }, rtg: { pivot: 21, top: 16.4, yMin: 0.8, yMax: 20.4 }, // rope length = pivot - height; yMin and yMax of an RTG from its block
  damp: 0.02, /** wind pressure on one container: 0.5 × 1.2 kg/m³ × 1.2 × 32 m², in kN for each (m/s)² */ wind: 0.023,
  /** how far from the middle the twist locks still fit, for each help level */ fit: [0.22, 0.32, 0.5] as const, gust: 0.35, hard: 0.55, hit: 0.35, fine: 0.25, spread: 12,
};
export const HELM = { engine: 25, /** seconds from stop to full */ rudder: 2.5, tug: 15, thruster: 6, /** seconds */ wash: 6.5, touch: 0.1, bad: 0.2, line: 45 } as const;
/** Lifts, ships and calls in one task. */
export const TASK: Record<Station, { practice: number; test: number; /** usual seconds for one */ usual: number }> = { sts: { practice: 1, test: 3, usual: 150 }, rtg: { practice: 1, test: 3, usual: 210 }, ship: { practice: 1, test: 1, usual: 1500 }, vts: { practice: 4, test: 8, usual: 180 } };
export const WEIGHT = { safety: 0.6, accuracy: 0.25, time: 0.15 };
/** Points lost for each kind of mistake. */
export const LOSS = { hit: 25, hard: 12, swing: 8, near: 15, touch: 60, ground: 60, speed: 1, unsafe: 30, missed: 20, late: 8 };
export const VTS = { answer: 420, limit: 8.2, /** knots inside the breakwaters */ slow: 300 } as const;
export const MARKERS = ['information', 'warning', 'advice', 'instruction', 'question', 'answer'] as const;
export type Marker = (typeof MARKERS)[number];
