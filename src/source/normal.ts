/// <reference lib="webworker" />
import { createEngine } from '@/engine';
import type { EngineOptions } from '@/engine/core/types';
import type { StoryState } from '@/engine/modules/story';
import { normalOf } from '@/engine/scenario';
import type { NormalRun } from './TwinSource';

/** The second port of "Compare with normal". It has the same seed and settings, and nothing planned happens. */
self.onmessage = (ev: MessageEvent<EngineOptions>) => {
  const e = createEngine(normalOf(ev.data)), s = () => e.state.mod.story as unknown as StoryState, post = (done: boolean) => (self as unknown as DedicatedWorkerGlobalScope).postMessage({ rows: s().rows, done } satisfies NormalRun); let sent = 0;
  const work = () => { const t = performance.now(); while (!s().over && performance.now() - t < 200) e.step(); if (s().over) return post(true); if (s().rows.length > sent) { sent = s().rows.length; post(false); } setTimeout(work); };
  work();
};
