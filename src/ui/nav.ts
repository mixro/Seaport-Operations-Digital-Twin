/** Side menu. `phase` marks pages whose engine is not built yet. */
export const NAV = [
  { group: 'operate', pages: ['overview', 'port3d', 'calls', 'alarms', 'trends'] },
  { group: 'marine', pages: ['vts', 'pilotage', 'weather', 'channel'] },
  { group: 'terminals', pages: ['cranes', 'yard', 'gate', 'bulk', 'liquid', 'cruise'] },
  { group: 'utilities', pages: ['power', 'water', 'fire', 'security', 'it', 'energy'] },
  { group: 'learn', pages: ['learning', 'simulation', 'controls'] },
  { group: 'records', pages: ['assets', 'services', 'reports', 'admin'] },
] as const;
export type PageId = (typeof NAV)[number]['pages'][number];
export const PAGES: PageId[] = NAV.flatMap((g) => [...g.pages]);
export const PHASE: Partial<Record<PageId, number>> = {
  port3d: 2, calls: 3, vts: 3, pilotage: 3, channel: 3, cranes: 4, yard: 4, gate: 4, bulk: 6, liquid: 6, cruise: 6, power: 5, fire: 7, security: 7, it: 8, energy: 8, learning: 11, controls: 9, assets: 8, services: 6, reports: 8,
};
export const pathOf = (p: PageId) => (p === 'overview' ? '/' : '/' + p);
export const phasesDone = 1;
