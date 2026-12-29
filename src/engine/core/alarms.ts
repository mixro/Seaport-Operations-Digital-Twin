import type { AlarmDef, AlarmState, EngineState, Json } from './types';

export const freshAlarm = (): AlarmState => ({ active: false, since: 0, pendingSince: 0, acked: true, shelvedUntil: 0, comment: '', event: 0, cleared: 0 });
type Emit = (type: string, asset: string, data?: Record<string, Json>, cause?: number) => number;

export function stepAlarms(defs: AlarmDef[], st: EngineState, emit: Emit) {
  const mute = st.faults.flatMap((f) => f.mute ?? []);
  for (const d of defs) {
    if (mute.length && mute.includes(d.code)) continue;
    const r = st.points[d.point], a = st.alarms[d.code]!;
    if (!r || r.q === 'bad') continue;
    const band = a.active ? d.deadband : 0;
    const hit = d.when === 'above' ? (r.v as number) > (d.limit as number) - band
      : d.when === 'below' ? (r.v as number) < (d.limit as number) + band
        : d.when === 'is' ? r.v === d.limit : r.v !== d.limit;
    if (hit && !a.active) {
      if (!a.pendingSince) a.pendingSince = st.time;
      if (st.time - a.pendingSince >= d.delay) {
        a.active = true; a.since = st.time; a.acked = false; a.cleared = 0; a.pendingSince = 0; delete a.ackedBy;
        const rootEvent = d.root && st.alarms[d.root]?.active ? st.alarms[d.root]!.event : undefined;
        a.event = emit('alarm.on', d.asset, { code: d.code, value: r.v, limit: d.limit }, st.causes[d.point] ?? st.causes[d.asset] ?? rootEvent);
      }
    } else if (!hit) {
      a.pendingSince = 0;
      if (a.active) {
        a.active = false; a.cleared = st.time;
        emit('alarm.off', d.asset, { code: d.code }, a.event);
        if (a.acked) a.since = 0;
      }
    }
  }
}
