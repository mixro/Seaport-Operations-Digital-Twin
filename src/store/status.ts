import type { AlarmState, Snapshot } from '@/engine/core/types';
import { CATALOGUE } from '@/seed/catalogue';
import { PARAMS } from '@/seed/params';

/** The one calculation behind the header, the Overview and every status figure. */
export const alarmDefs = new Map(CATALOGUE.alarms.map((a) => [a.code, a]));
export interface AlarmRow { code: string; def: (typeof CATALOGUE.alarms)[number]; st: AlarmState; shelved: boolean; root?: string }

export function alarmRows(s: Snapshot): AlarmRow[] {
  return CATALOGUE.alarms.flatMap((def) => {
    const st = s.alarms[def.code];
    if (!st || (!st.active && (st.acked || !st.since))) return [];
    const root = def.root && s.alarms[def.root]?.active ? def.root : undefined;
    return [{ code: def.code, def, st, shelved: st.shelvedUntil > s.time, root }];
  }).sort((a, b) => a.def.priority - b.def.priority || b.st.since - a.st.since);
}
export function portStatus(s: Snapshot) {
  const rows = alarmRows(s).filter((r) => !r.shelved);
  const counts = [0, 0, 0, 0];
  for (const r of rows) counts[r.def.priority - 1]!++;
  const n = (id: string) => { const v = s.points[id]?.v; return typeof v === 'number' ? v : 0; };
  const gust = n('ENV.GUST'), vis = n('ENV.VIS'), hs = n('ENV.HS'), L = PARAMS.limits;
  const limits = [
    { key: 'craneWind', now: gust, limit: L.craneStop, unit: 'm/s', used: gust / L.craneStop },
    { key: 'pilotWave', now: hs, limit: L.pilotWave, unit: 'm', used: hs / L.pilotWave },
    { key: 'fog', now: vis, limit: L.fogStop, unit: 'm', used: L.fogStop / Math.max(1, vis) },
    { key: 'tankerWind', now: gust, limit: L.tankerDisconnect, unit: 'm/s', used: gust / L.tankerDisconnect },
    { key: 'gangway', now: gust, limit: L.gangwayWind, unit: 'm/s', used: gust / L.gangwayWind },
  ].sort((a, b) => b.used - a.used);
  const stop = limits.some((l) => l.used >= 1);
  return { counts, rows, power: String(s.points['PWR.SOURCE']?.v ?? 'src.grid'), port: counts[0]! > 0 || stop ? ('restricted' as const) : ('open' as const), channel: (s.points['VTS.STATE']?.v ?? 'open') as 'open' | 'restricted' | 'closed', security: n('SEC.LEVEL') || 1, limits, gust, vis, tide: n('ENV.TIDE'), wind: n('ENV.WIND') };
}
