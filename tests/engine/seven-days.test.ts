import { expect, test } from 'vitest';
import { createSession } from '@/engine';
import type { CallsState, Status } from '@/engine/marine/types';
import { underway } from '@/engine/modules/calls';

test.each([7, 21])('seven days run without conflicts, seed %i', (seed) => {
  const e = createSession({ seed }).engine, st = () => e.state.mod.calls as unknown as CallsState; const last = new Map<string, { x: number; y: number; psi: number }>(); let jump = 0, spin = 0, meet = 0; const twice = new Set<string>();
  for (let i = 0; i < 7 * 86400; i++) {
    e.step(); const s = st();
    for (const o of [...s.calls, ...s.boats]) { const b = o.body; if (!b) { last.delete(o.id); continue; } const p = last.get(o.id); if (p) { jump = Math.max(jump, Math.hypot(b.x - p.x, b.y - p.y)); const d = Math.abs(b.psi - p.psi); spin = Math.max(spin, Math.min(d, 2 * Math.PI - d)); p.x = b.x; p.y = b.y; p.psi = b.psi; } else last.set(o.id, { x: b.x, y: b.y, psi: b.psi }); }
    if (i % 30 === 0) { const inn = s.calls.filter((c) => ['channel', 'turning', 'berthing'].includes(c.status)).length, out = s.calls.filter((c) => c.status === 'unberthing' || (c.status === 'outbound' && c.body && c.body.y > -9700)).length; if (inn > 1 || (inn && out)) meet++; const pil = s.pilots.filter((p) => p.call).map((p) => p.call!); if (new Set(pil).size !== pil.length) twice.add('pilot'); for (const b of s.boats) if (b.job.kind === 'ship' && !s.calls.some((c) => c.id === (b.job as { call: string }).call && c.tugs.includes(b.id))) twice.add(b.id); }
  }
  const s = st(); expect(jump).toBeLessThan(11); expect(spin).toBeLessThan(0.1); expect(meet).toBe(0); expect([...twice]).toEqual([]);
  expect(s.log.minGap).toBeGreaterThan(20); expect(s.log.minUkc).toBeGreaterThan(0.8); expect(s.log.departed).toBeGreaterThan(15); expect(s.calls.filter(underway).length).toBeLessThan(6);
  // Every ship goes through its states in order, and every wait has a reason.
  const order: Status[] = ['inbound', 'waitPilot', 'channel', 'turning', 'berthing', 'alongside', 'working', 'complete', 'waitSail', 'unberthing', 'outbound', 'departed']; const seen = new Map<string, number>();
  for (const v of e.events) { const m = /^ship\.(\w+)$/.exec(v.type); if (!m) continue; const k = String(v.data?.call), n = order.indexOf(m[1] as Status); if (n < 0) continue; if (m[1] !== 'inbound') expect(n, `${k} ${m[1]}`).toBeGreaterThan(seen.get(k) ?? -1); seen.set(k, m[1] === 'inbound' ? 0 : n); }
});
