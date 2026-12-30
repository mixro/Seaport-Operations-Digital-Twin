import { expect, test } from 'vitest';
import { nature, type NatureView } from '@/engine/modules/nature';
import type { PowerState } from '@/engine/modules/power';
import type { TerminalState } from '@/engine/terminal/types';
import { assetName } from '@/i18n';
import { ASSETS } from '@/seed/assets';
import { pathOfAsset, placeOf } from '@/seed/links';
import { SS } from '@/seed/power';
import { record, trails } from '@/store/trails';
import { berth } from './berth';
import { go, L, mod, start } from './cargo-kinds';

/** Results that a student can check with a pocket calculator. */
test('a tank fills as fast as the pump rate divided by its area', () => {
  const e = start(); berth(e, 'tanker', 0.3); go(e, 1800); expect(L(e).job!.step).toBe('full');
  const a = structuredClone(L(e)), i = a.to, seconds = 600; go(e, seconds); const b = L(e); expect(b.to).toBe(i); expect(b.rate).toBe(a.rate); expect(a.rate).toBeGreaterThan(500);
  const area = Math.PI * 15 ** 2, rise = (a.rate * (seconds / 3600)) / area; // 30 m across: 707 m². 1,200 m³/h make 1.7 m in an hour.
  const sold = b.tanks.reduce((s, t) => s + t.v, 0) - a.tanks.reduce((s, t) => s + t.v, 0) - (b.sum.landed - a.sum.landed); expect(b.sum.landed - a.sum.landed).toBeCloseTo((a.rate * seconds) / 3600, 3); expect(sold).toBeLessThanOrEqual(0.001);
  expect((b.tanks[i]!.v - a.tanks[i]!.v) / area).toBeCloseTo(rise, 1);
}, 200000);
test('the electrical load is the sum of what is switched on, and the transformer losses follow the current squared', () => {
  const e = start(); go(e, 1800); const s = mod<PowerState>(e, 'power'), y = mod<TerminalState>(e, 'yard'), n = s.now;
  const boxes = (id: 'SS-3' | 'SS-4') => s.reefers[id]!; expect(boxes('SS-3') + boxes('SS-4')).toBeGreaterThan(50); expect(Math.abs(boxes('SS-3') + boxes('SS-4') - Object.values(y.boxes).filter((b) => b.type === 'reefer' && b.at[0] === 'yard').length)).toBeLessThan(12);
  const temp = Number(e.state.bus['env.temp']), warm = 1 + (temp - 28) * 0.025; expect(n.by.reefers!).toBeCloseTo((boxes('SS-3') + boxes('SS-4')) * 4.2 * warm, 0); // 4.2 kW for each container at 28 degrees
  const subs = SS.reduce((a, id) => a + (n.mw[id] ?? 0), 0), users = Object.values(n.by).reduce((a, v) => a + v, 0); expect(users / 1000).toBeCloseTo(n.load / 1000, 1); expect(subs).toBeGreaterThan(1); expect(Math.abs(subs - n.load / 1000 + n.back / 1000)).toBeLessThan(0.4);
  const copper = (mva: number) => 28 + 190 * (mva / 40) ** 2; const iron = copper(n.tx[0]) + copper(n.tx[1]); expect(iron).toBeLessThanOrEqual(n.loss + 0.01); expect(n.loss - iron).toBeLessThan(120); // the rest is lost in the cables
  // 40 MVA at 33 kV is 700 A: S = 1.732 x U x I
  expect((40_000 / (Math.sqrt(3) * 33))).toBeCloseTo(699.8, 1); expect(Number(e.state.points['TX-1.LOAD']!.v)).toBeCloseTo((n.tx[0] / 40) * 100, 3);
});
test('the chain of every asset ends, has a place on the map and a name', () => {
  const up = new Set(pathOfAsset('BLK-F2').filter((x) => x.way === 'up').map((x) => x.from)); for (const id of ['SS-4', 'SS-M', 'TX-1', 'GRID', 'GEN', 'CT']) expect(up).toContain(id);
  expect(pathOfAsset('SS-4').filter((x) => x.way === 'down').map((x) => x.to)).toEqual(expect.arrayContaining(['STS-4', 'BLK-F2', 'SP-C']));
  for (const a of ASSETS.keys()) for (const x of pathOfAsset(a)) for (const id of [x.from, x.to]) { expect(placeOf(id), id).not.toBeNull(); expect(assetName(id), id).not.toBe(id); }
});
test('tracks forget what lies after the time you go back to', () => {
  trails.clear(); for (let t = 0; t <= 600; t += 20) record(1000 + t, [{ id: 'SHIP-X', x: 0, y: t }]); expect(trails.get('SHIP-X')!.length).toBe(31);
  record(1300, [{ id: 'SHIP-X', x: 0, y: 300 }]); expect(trails.get('SHIP-X')!.every((d) => d.t <= 1300)).toBe(true); record(1300 + 4 * 3600, []); expect(trails.has('SHIP-X')).toBe(false);
});
test('noise and dust come from the places where work is done', () => {
  const e = start(); const src = (nature.view!(e.ctx, mod(e, 'nature')) as NatureView).src; expect(src.length).toBeGreaterThanOrEqual(3); for (const q of src) { expect(q.db).toBeGreaterThan(40); expect(q.db).toBeLessThan(85); expect(q.dust).toBeLessThanOrEqual(1); }
});
