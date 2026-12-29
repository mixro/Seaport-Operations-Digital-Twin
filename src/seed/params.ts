/** Teaching values. Change them here, not in the engine. docs/SOURCES.md says where each checked value comes from. */
export const PARAMS = {
  start: Date.UTC(2027, 2, 15, 3, 0, 0) / 1000, // 06:00 local
  warmUp: 3600,
  localOffset: 3 * 3600,
  tide: {
    meanLevel: 1.9, // metres above chart datum
    epoch: Date.UTC(2027, 0, 1) / 1000,
    // amplitude m, speed degrees per hour, phase degrees. M2 + S2 = 1.5 m gives 3.0 m springs, M2 - S2 = 0.6 m gives 1.2 m neaps.
    constituents: [
      { name: 'M2', a: 1.05, speed: 28.9841042, phase: 40 },
      { name: 'S2', a: 0.45, speed: 30, phase: 75 },
      { name: 'K1', a: 0.08, speed: 15.0410686, phase: 210 },
      { name: 'O1', a: 0.05, speed: 13.9430356, phase: 190 },
    ],
  },
  weather: { calmWind: 4.5, breeze: 5.5, breezePeakHour: 15, stormsPer14Days: 2.2, airTemp: 28, swell: 0.8, basinWaveFactor: 0.22 },
  limits: {
    craneWarn: 15, craneStop: 18, craneSecure: 25, // m/s at boom height
    pilotWave: 2.5, tugWave: 1.8, fogStop: 1000, fogSlow: 3000, gangwayWind: 17, tankerConnect: 15, tankerDisconnect: 20,
  },
  water: { tank: 5000, intakeMax: 420, pumpMax: 260, pumpHead: 7.2, pumpKw: 75, baseDemand: 95, sp: 5.0, levelSp: 82 },
} as const;
