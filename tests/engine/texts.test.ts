import { expect, test } from 'vitest';
import { createSession } from '@/engine';
import { assetName, has } from '@/i18n';
import { CATALOGUE } from '@/seed/catalogue';
import { eventText } from '@/ui/format';
import { PARAMS } from '@/seed/params';

test('every point, alarm, fault and system has a text', () => {
  const miss = [...CATALOGUE.points.flatMap((p) => ['point.' + p.name, 'system.' + p.system]), ...CATALOGUE.alarms.flatMap((a) => ['name', 'meaning', 'check'].map((k) => `alarms.${a.code}.${k}`)), ...CATALOGUE.faults.map((f) => 'fault.' + f.type)].filter((k) => !has(k)); expect([...new Set(miss)]).toEqual([]);
  expect([...new Set([...CATALOGUE.points.flatMap((p) => [p.asset, p.controller ?? 'SEA']), ...CATALOGUE.faults.map((f) => f.target)])].filter((a) => assetName(a) === a)).toEqual([]);
});
test('every event of a busy day reads as a sentence', () => {
  const e = createSession({ seed: 7 }).engine; const f = (target: string, type: string) => e.command({ by: 'student', target, action: 'fault.inject', value: { type } }); expect(f('BUOY-G7', 'buoy.dark').ok && f('BUOY-G9', 'buoy.adrift').ok).toBe(true); e.command({ by: 'student', target: 'SEA', action: 'weather.preset', value: 'storm' });
  e.runTo(PARAMS.start + 6 * 3600); expect(e.state.points['AID.DARK']!.v).toBe(1); expect(e.state.points['AID.OFF']!.v).toBe(1); expect(e.state.alarms['AID-OFF']!.active).toBe(true);
  e.command({ by: 'student', target: '*', action: 'fault.clear' }); e.command({ by: 'student', target: 'SEA', action: 'weather.preset', value: 'clear' }); e.runTo(PARAMS.start + 24 * 3600); expect(e.state.points['AID.OFF']!.v).toBe(0);
  const bad = new Set(e.events.map((v) => eventText(v)).filter((s) => /\{\w+\}|\b(event|alarms|fault|action|ship|refuse)\.[a-z]/i.test(s))); expect([...bad]).toEqual([]);
});
