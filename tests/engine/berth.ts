import type { Engine } from '@/engine/core/engine';
import type { Call, CallsState } from '@/engine/marine/types';
import { SHIP_TYPES, type ShipKind } from '@/seed/ships';

/** Puts one ship of a kind at its berth with a part of its work done, so that a test need not wait days for it. */
export function berth(e: Engine, kind: ShipKind, done = 0): Call {
  const s = e.state.mod.calls as unknown as CallsState, now = e.state.time, c = (s.calls.find((q) => q.kind === kind && !q.body) ?? s.calls.find((q) => q.kind === kind))!, t = SHIP_TYPES[kind], west = c.berth === 'BULK' || c.berth === 'JETTY';
  for (const m of Object.values(e.state.mod) as { job?: { call: string } | null }[]) if (m.job?.call === c.id) m.job = null;
  s.calls = s.calls.filter((o) => o === c || !(o.berth === c.berth && o.body)); c.done = c.work * done; c.T = c.tin + (c.tout - c.tin) * done; c.status = 'working'; c.eta = now - 7200; c.start = now - 3600; c.times.berth.a = now - 3600; c.times.start.a = now; c.ready = now; c.anchor = -1; c.legs = [];
  c.body = { x: c.x, y: (c.berth === 'JETTY' ? -243.6 : -1.9) - t.B / 2, psi: west ? -Math.PI / 2 : Math.PI / 2, u: 0, r: 0, s: 0, vx: 0, vy: 0 }; c.moor = { lines: t.L > 250 ? 14 : t.L > 170 ? 12 : 10, load: 0.15, surge: 0, tended: e.state.bus['env.tide'] as number - c.T, parted: 0, vb: 0.05 }; return c;
}
