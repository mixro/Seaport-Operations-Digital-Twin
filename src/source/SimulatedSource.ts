import type { Snapshot } from '@/engine/core/types';
import type { Call, NormalRun, Reply, TwinSource } from './TwinSource';

export function createSimulatedSource(): TwinSource {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  const waiting = new Map<number, { ok: (v: unknown) => void; fail: (e: Error) => void }>();
  const listeners = new Set<(s: Snapshot) => void>();
  let id = 1, latest: Snapshot | null = null;
  worker.onmessage = (ev: MessageEvent<Reply>) => {
    const m = ev.data;
    if ('snap' in m) { latest = m.snap; for (const l of listeners) l(m.snap); return; }
    const w = waiting.get(m.id); waiting.delete(m.id);
    if (m.ok) w?.ok(m.value); else w?.fail(new Error(m.error));
  };
  worker.onerror = (e) => console.error('engine worker', e.message);
  const ask = <T>(fn: Call['fn'], ...args: unknown[]) => new Promise<T>((ok, fail) => { waiting.set(id, { ok: ok as (v: unknown) => void, fail }); worker.postMessage({ id: id++, fn, args }); });
  return {
    subscribe(on) { listeners.add(on); if (latest) on({ ...latest, full: true }); return () => listeners.delete(on); },
    command: (c) => ask('command', c), control: (c) => ask('control', c), trend: (a, b, c) => ask('trend', a, b, c),
    events: (a, b) => ask('events', a, b), boxes: () => ask('boxes'), find: (f) => ask('find', f), cells: (c) => ask('cells', c), start: (o) => ask('start', o), order: (k, by) => ask('order', k, by), act: (c, by) => ask('act', c, by), why: (k) => ask('why', k), debrief: () => ask('debrief'), save: () => ask('save'), load: (s) => ask('load', s),
    normal(o, on) { const w = new Worker(new URL('./normal.ts', import.meta.url), { type: 'module' }); w.onmessage = (e: MessageEvent<NormalRun>) => { on(e.data); if (e.data.done) w.terminate(); }; w.postMessage(o); return () => w.terminate(); },
    dispose() { worker.terminate(); listeners.clear(); },
  };
}
