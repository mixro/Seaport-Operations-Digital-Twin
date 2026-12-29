import { expect, test } from 'vitest';
import { surge } from '@/engine/modules/liquid';
import { capacity } from '@/engine/modules/cargo';
import { BULK, CHECKS, LIQUID } from '@/seed/terminals';
import { act, alarms, B, balances, C, fault, G, go, L, R, root, S, start, v } from './cargo-kinds';
import { berth } from './berth';

const T = { timeout: 120000 };
test('a slipping belt stops itself and every belt before it, and not the one after it', T, () => {
  const e = start(); berth(e, 'bulk', 0.1); go(e, 3600); expect(v(e, 'BLK.STATE')).toBe('line.run'); fault(e, 'belt.slip', 'BELT-2'); go(e, 60); const l = B(e).line;
  expect(l[1]!.why).toBe('slip'); expect(l[0]!.why).toBe('next'); expect(l[2]!.why).toBeNull(); expect(alarms(e).some((a) => a.startsWith('BLK') || a.startsWith('BELT'))).toBe(true); expect(root(e, l[0]!.event)?.type).toBe('fault.start');
  const trip = e.events.find((x) => x.type === 'belt.trip')!; expect(root(e, trip.id)?.type).toBe('fault.start'); expect(act(e, 'BULK', 'bulk.reset').ok).toBe(false); act(e, '*', 'fault.clear'); go(e, 3000); expect(v(e, 'BLK.STATE')).toBe('line.run'); balances(e);
});
test('belts start at the store and stop at the ship', T, () => {
  const e = start(); berth(e, 'bulk', 0.1); go(e, 1800); const on: number[] = [], off: number[] = []; expect(act(e, 'BULK', 'bulk.auto', false).ok).toBe(true); expect(act(e, 'BULK', 'bulk.line', false).ok).toBe(true); for (let i = 0; i < 1200; i++) { e.step(); B(e).line.forEach((b, k) => { if (!b.on && !off.includes(k)) off.push(k); }); } expect(off).toEqual([0, 1, 2]);
  go(e, 60); expect(act(e, 'BULK', 'bulk.line', true).ok).toBe(true); for (let i = 0; i < 300; i++) { e.step(); B(e).line.forEach((b, k) => { if (b.on && !on.includes(k)) on.push(k); }); } expect(on).toEqual([2, 1, 0]);
});
test('heavy rain closes the hatches and the grain waits; they open again when it is dry', T, () => {
  const e = start(); berth(e, 'bulk', 0.2); go(e, 3600); act(e, 'SEA', 'weather.preset', 'storm'); go(e, 5400); expect(B(e).cover).toBeGreaterThan(0.95); expect(B(e).job!.stop).toBe('rain'); const d = B(e).job!.done; go(e, 1800); expect(B(e).job!.done).toBe(d); act(e, 'SEA', 'weather.preset', 'clear'); go(e, 5 * 3600); expect(B(e).cover).toBe(0); expect(B(e).job!.done).toBeGreaterThan(d); balances(e);
});
test('dust without a filter rises, gives an alarm and stops the line before it can explode', T, () => { const e = start(); berth(e, 'bulk', 0.1); go(e, 3600); const low = B(e).dust; expect(low).toBeLessThan(BULK.dust.alarm); fault(e, 'dust.filter', 'DUST-1'); go(e, 1200); expect(B(e).line[2]!.why).toBe('dust'); expect(B(e).dust).toBeLessThan(BULK.dust.explosive / 2); });
test('a tanker that moves: first an alarm, then the flow stops, then the arms let go', T, () => {
  const e = start(); berth(e, 'tanker', 0.3); go(e, 1800); expect(L(e).rate).toBeGreaterThan(1000); fault(e, 'ship.drift', 'JETTY'); let one = 0, two = 0, wet = 0; for (let i = 0; i < 1500; i++) { e.step(); const l = L(e); if (l.esd === 1 && !one) { one = i; expect(l.drift).toBeGreaterThanOrEqual(LIQUID.move.esd1); expect(l.drift).toBeLessThan(LIQUID.move.esd2); } if (l.esd === 2 && !two) { two = i; wet = l.rate; } }
  expect(one).toBeGreaterThan(0); expect(two).toBeGreaterThan(one); expect(wet).toBe(0); expect(L(e).peak.bar).toBeLessThan(LIQUID.pressure.max); expect(L(e).arms).toBeLessThan(0.5); expect(L(e).spill).toBeLessThan(0.1); expect(root(e, L(e).esdEvent)?.type).toMatch(/fault/); balances(e);
});
test('pressure in the line: a slow valve is safe, a fast one is not', () => {
  // Joukowsky: 800 kg/m3 x 1000 m/s x 3.4 m/s = 27 bar when the valve closes at once.
  const q = LIQUID.rate.full, u = q / 3600 / (Math.PI * 0.25 * LIQUID.line.d ** 2); expect(surge(q, 1, 800)).toBeCloseTo((800 * LIQUID.line.a * u) / 1e5, 1); expect(surge(q, 15, 800)).toBeLessThan(7); expect(surge(q, 30, 800)).toBeLessThan(surge(q, 15, 800)); expect(surge(q / 2, 1, 800)).toBeCloseTo(surge(q, 1, 800) / 2, 3);
  const e = start(); berth(e, 'tanker', 0.3); go(e, 1800); fault(e, 'valve.shut', 'JETTY'); go(e, 30); expect(e.events.some((x) => x.type === 'surge.high')).toBe(true);
}, 60000);
test('a gauge that sticks cannot overfill a tank, because a second switch stops the flow', T, () => { const e = start(); berth(e, 'tanker', 0.1); go(e, 1800); const l = L(e), t = l.tanks[l.to]!; t.v = LIQUID.area * 13; fault(e, 'gauge.stuck', 'TK-FILL'); go(e, 2 * 3600); expect(e.events.some((x) => x.type === 'esd.one' && x.data?.why === 'level')).toBe(true); expect(Math.max(...L(e).tanks.map((q) => q.v / LIQUID.area))).toBeLessThan(LIQUID.height); });
test('a transfer cannot skip its checklist', T, () => { const e = start(); act(e, 'JETTY', 'liquid.auto', false); berth(e, 'tanker', 0); go(e, 1200); expect(act(e, 'JETTY', 'liquid.step', 'insulation')).toMatchObject({ ok: false, reason: 'refuse.liqOrder' }); expect(act(e, 'JETTY', 'liquid.step', 'checklist').ok).toBe(true); go(e, 1800); const n = act(e, 'JETTY', 'liquid.step', 'insulation'); expect(n.ok).toBe(false); expect(JSON.stringify(n)).toContain('liqn.checks'); for (const c of CHECKS) expect(act(e, 'JETTY', 'liquid.check', c).ok).toBe(true); expect(act(e, 'JETTY', 'liquid.step', 'insulation').ok).toBe(true); });
test('a crane never lifts more than its table allows', T, () => { expect(capacity(11)).toBeGreaterThan(100); expect(capacity(48)).toBe(26); expect(capacity(26)).toBeGreaterThan(capacity(35)); const e = start(); berth(e, 'general', 0); for (let i = 0; i < 4 * 3600; i++) { e.step(); for (const c of G(e).cranes) if (c.load) expect(c.load).toBeLessThanOrEqual(capacity(c.r)); } expect(G(e).sum.lifts).toBeGreaterThan(20); });
test('a hot battery is found, and the car is towed away from the others', T, () => { const e = start(); fault(e, 'ev.hot', 'CARYARD'); go(e, 900); expect(v(e, 'RO.HOT') as number).toBeGreaterThan(45); expect(alarms(e)).toContain('RO-HOT'); expect(act(e, 'CARYARD', 'roro.isolate').ok).toBe(true); go(e, 900); expect(R(e).hot?.safe).toBe(true); expect(v(e, 'RO.HOT')).toBe(30); balances(e); });
test('a slow passport system makes a queue, and nobody is lost', T, () => { const e = start(); berth(e, 'cruise', 0); go(e, 4500); fault(e, 'passport.down', 'CRUISET'); go(e, 3600); expect(C(e).waits.out).toBeGreaterThan(30); expect(v(e, 'CRU.WAIT') as number).toBeGreaterThan(30); act(e, '*', 'fault.clear'); go(e, 9000); expect(C(e).waits.out).toBeLessThan(30); balances(e); });
test('fuel flows only after every check, and a stop closes it within a minute', T, () => {
  const e = start(); expect(act(e, 'BARGE-1', 'services.auto', false).ok).toBe(true); const c = berth(e, 'bulk', 0.05); go(e, 60); for (const o of S(e).orders) if (o.what === 'bunker') o.state = 'missed'; expect(act(e, c.ship, 'services.order', 'bunker').ok).toBe(true); for (let i = 0; i < 400 && S(e).barge.state !== 'side'; i++) go(e, 60); expect(S(e).barge.state).toBe('side'); go(e, 900); const no = act(e, 'BARGE-1', 'services.start'); expect(no.ok).toBe(false); expect(JSON.stringify(no)).toContain('bunk.');
  for (const k of ['quantity', 'space', 'hose', 'scuppers', 'stopTest', 'talk', 'fire', 'weather']) act(e, 'BARGE-1', 'services.check', k); expect(act(e, 'BARGE-1', 'services.start').ok).toBe(true); go(e, 1200); expect(v(e, 'SVC.FLOW') as number).toBeGreaterThan(100); act(e, 'BARGE-1', 'services.stop'); go(e, 60); expect(v(e, 'SVC.FLOW')).toBe(0);
});
test('no ship moves in the basin while the barge crosses it', T, () => { const e = start(8); for (let i = 0; i < 40 * 720; i++) { go(e, 5); const b = S(e).barge; if (Math.abs(b.v) < 0.1 || b.state === 'home' || b.state === 'side') continue; for (const c of (e.state.mod.calls as unknown as { calls: { body: { x: number; y: number } | null; moor: unknown }[] }).calls) if (c.body && !c.moor && c.body.y > -900) expect(Math.hypot(c.body.x - b.x, c.body.y - b.y)).toBeGreaterThan(90); } });
