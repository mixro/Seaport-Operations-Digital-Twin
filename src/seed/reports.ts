/** Columns of the daily records. `how`: sum over the day, mean or highest value of samples. typical and spread make the synthetic days before the start. */
export interface Col { id: string; unit: string; digits: number; how: 'sum' | 'mean' | 'max'; typical: number; spread: number }
const c = (id: string, unit: string, digits: number, how: Col['how'], typical: number, spread: number): Col => ({ id, unit, digits, how, typical, spread });
export const REPORTS = {
  ships: [c('calls', '', 0, 'sum', 3, 0.5), c('late', '', 0, 'sum', 0.8, 1), c('waited', 'h', 1, 'sum', 9, 0.8)],
  berths: [c('useCT', '%', 0, 'mean', 62, 0.25), c('useBULK', '%', 0, 'mean', 45, 0.5), c('useMP', '%', 0, 'mean', 52, 0.4), c('useJETTY', '%', 0, 'mean', 38, 0.5), c('useCRUISE', '%', 0, 'mean', 14, 1)],
  cranes: [c('moves', '', 0, 'sum', 2050, 0.3), c('rate', '1/h', 1, 'mean', 27, 0.08)],
  yard: [c('dens', '%', 0, 'mean', 63, 0.08), c('stay', 'd', 1, 'mean', 4.6, 0.12), c('shifts', '', 0, 'sum', 260, 0.3)],
  gate: [c('trucks', '', 0, 'sum', 980, 0.2), c('visit', 'min', 0, 'mean', 34, 0.15), c('queue', '', 0, 'max', 12, 0.6)],
  rail: [c('railIn', '', 0, 'sum', 170, 0.2), c('railOut', '', 0, 'sum', 175, 0.2)],
  dry: [c('grainIn', 't', 0, 'sum', 9000, 0.7), c('grainOut', 't', 0, 'sum', 8200, 0.25), c('cars', '', 0, 'sum', 420, 0.4), c('pieces', 't', 0, 'sum', 1500, 0.5)],
  liquid: [c('liqIn', 'm³', 0, 'sum', 5200, 0.8), c('liqOut', 'm³', 0, 'sum', 5000, 0.2)],
  reefers: [c('plugs', '', 0, 'mean', 340, 0.08), c('noPower', '', 0, 'max', 2, 1), c('hot', '', 0, 'max', 1, 1.5)],
  people: [c('guests', '', 0, 'sum', 1100, 1), c('gust', 'm/s', 0, 'max', 11, 0.3)],
  shore: [c('shoreMwh', 'MWh', 1, 'sum', 62, 0.5), c('saved', 't', 1, 'sum', 18, 0.5)],
  energy: [c('mwh', 'MWh', 1, 'sum', 255, 0.12), c('peak', 'MW', 1, 'max', 18, 0.12), c('cost', '', 0, 'sum', 36000, 0.12), c('diesel', 'l', 0, 'sum', 9000, 0.15), c('co2', 't', 1, 'sum', 118, 0.12), c('co2ship', 't', 1, 'sum', 46, 0.3)],
  water: [c('dredged', 'm³', 0, 'sum', 1500, 1), c('no2', 'µg/m³', 0, 'max', 48, 0.25), c('noise', 'dB', 0, 'max', 52, 0.05)],
  safety: [c('incidents', '', 0, 'sum', 0.3, 2), c('secEvents', '', 0, 'sum', 0.5, 1.5)],
  upkeep: [c('orders', '', 0, 'sum', 2.4, 0.5), c('upkeepCost', '', 0, 'sum', 5200, 0.7), c('itDown', 'min', 0, 'sum', 2, 2)],
} as const satisfies Record<string, readonly Col[]>;
export type ReportId = keyof typeof REPORTS;
export const COLS: Col[] = Object.values(REPORTS).flat();
export const HISTORY = 14;
