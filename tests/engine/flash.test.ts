import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { Flash } from '@/three/weather';

test('lightning comes only in a storm and never flickers', () => {
  const f = new Flash(), camera = { position: new Vector3(0, 40, 0), getWorldDirection: (v: Vector3) => v.set(0, 0, -1) }, dt = 1 / 60; const at: number[] = []; let dark = true; f.heard = (delay) => { expect(delay).toBeGreaterThan(3); };
  for (let i = 0; i < 60 * 120; i++) { const k = f.update(dt, 26, 20, camera); expect(k).toBeLessThanOrEqual(1); if (k === 1 && dark) at.push(i * dt); dark = k === 0; }
  expect(at.length).toBeGreaterThan(4); at.forEach((t, i) => { if (i) expect(t - at[i - 1]!).toBeGreaterThanOrEqual(6); }); // WCAG: not more than three flashes in a second
  const g = new Flash(); for (let i = 0; i < 6000; i++) expect(g.update(dt, 9, 20, camera)).toBe(0); expect(g.group.children[0]!.visible).toBe(false);
});
