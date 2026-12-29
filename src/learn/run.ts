import { LEARN, setupRun } from '@/engine/scenario';
import type { EngineOptions } from '@/engine/core/types';
import { CATALOGUE } from '@/seed/catalogue';
import type { HuntDef, LessonDef, ShiftDef } from '@/seed/learn';

const SEED = 2027, base = { id: LEARN, calm: true };
/** Every lesson begins with the same prepared port, so its tasks are always possible. */
export const lessonRun = (d: LessonDef): EngineOptions => setupRun({ ...base, seed: SEED, day: d.day ?? 0, hour: d.hour ?? 8, hours: 72, plan: (d.hand ?? []).map((q) => ({ at: 0, do: q })) });
/** Alarms of the machine itself stay silent from level 2, as if its alarm contact were broken too. */
export const silent = (d: HuntDef) => (d.level === 1 ? undefined : [...CATALOGUE.alarms.filter((a) => a.asset === d.f[1] || a.point === d.f[1]).map((a) => a.code), ...(d.mute ?? [])]);
/** The fault begins five minutes after the start. The call comes later, when its effects can be seen. */
export const huntRun = (d: HuntDef, seed = SEED): EngineOptions => setupRun({ ...base, seed, day: 0, hour: 6, hours: 24, hidden: true, extra: [{ type: d.f[0], target: d.f[1], at: 5, severity: d.severity ?? 0.8, mute: silent(d) }] });
export const callAt = (d: HuntDef, o: EngineOptions) => o.scenario!.from + (5 + d.call) * 60;
export const shiftRun = (d: ShiftDef, seed = SEED): EngineOptions => setupRun({ ...base, seed, day: d.day ?? 0, hour: d.hour ?? 6, hours: d.hours, plan: [...d.hand.map((q) => ({ at: 0, do: q })), ...d.tasks.flatMap((t) => (t.run ?? []).map((q) => ({ at: t.at, do: q })))], extra: d.tasks.flatMap((t) => (t.f ? [{ type: t.f[0], target: t.f[1], at: t.at, severity: 1 }] : [])) });
