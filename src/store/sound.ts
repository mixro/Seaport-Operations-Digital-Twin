import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { CallsView } from '@/engine/modules/calls';
import type { YardView } from '@/engine/modules/yard';
import type { Snapshot } from '@/engine/core/types';
import { camNow, sceneNow, useScene } from './scene';
import { alarmRows } from './status';
import { useTwin } from './twin';

/** Optional sound, off by default. Every tone is made here; there are no recordings. It follows the port and never changes it. */
interface SoundPrefs { on: boolean; volume: number; set(p: Partial<Pick<SoundPrefs, 'on' | 'volume'>>): void }
export const useSound = create<SoundPrefs>()(persist((set) => ({ on: false, volume: 0.5, set: (p) => set(p) }), { name: 'meridian-sound' }));

let ac: AudioContext | null = null, out: GainNode, noise: AudioBuffer, sea: GainNode, wind: GainNode, windTone: BiquadFilterNode, rain: GainNode, hum: GainNode, next = 0, seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function build() {
  ac = new AudioContext(); out = ac.createGain(); out.gain.value = 0; const lim = ac.createDynamicsCompressor(); out.connect(lim).connect(ac.destination);
  noise = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1;
  const bed = (type: BiquadFilterType, f: number, q: number) => { const s = ac!.createBufferSource(), b = ac!.createBiquadFilter(), g = ac!.createGain(); s.buffer = noise; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b).connect(g).connect(out); s.start(0, rnd() * 3); return [g, b] as const; };
  const [s] = bed('lowpass', 420, 0.3), [w, wt] = bed('bandpass', 500, 1.2), [r] = bed('highpass', 3500, 0.2); sea = ac.createGain(); s.disconnect(); s.gain.value = 1; s.connect(sea).connect(out); const lfo = ac.createOscillator(), deep = ac.createGain(); lfo.frequency.value = 0.11; deep.gain.value = 0.35; lfo.connect(deep).connect(s.gain); lfo.start(); wind = w; windTone = wt; rain = r;
  hum = ac.createGain(); hum.gain.value = 0; const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 130; for (const f of [42, 42.7, 84]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp); o.start(); } lp.connect(hum).connect(out);
}
/** One note: from f0 to f1, with soft ends. */
function note(type: OscillatorType, f0: number, f1: number, at: number, len: number, g: number) { const o = ac!.createOscillator(), v = ac!.createGain(), t = ac!.currentTime + at; o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f1, t + len); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + Math.min(0.12, len / 3)); v.gain.setValueAtTime(g, t + len * 0.75); v.gain.linearRampToValueAtTime(0, t + len); o.connect(v).connect(out); o.start(t); o.stop(t + len + 0.05); }
function thud(f: number, len: number, g: number, at = 0) { const s = ac!.createBufferSource(), b = ac!.createBiquadFilter(), v = ac!.createGain(), t = ac!.currentTime + at; s.buffer = noise; b.type = 'lowpass'; b.frequency.value = f; v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(b).connect(v).connect(out); s.start(t, rnd() * 2, len); }
/** How loud something is from the camera. Outside the 3D port everything is quiet and equal. */
const near = (x: number, y: number, full: number) => { if (!useScene.getState().ready) return 0.25; const [cx, cy, cz] = camNow.cam, d = Math.hypot(cx - x, cy - y, cz); return Math.min(1, full / Math.max(full, d)); };
export const SOUNDS = {
  horn: (g: number) => { for (const f of [110, 138.6, 164.8]) note('sawtooth', f, f, 0, 2.6, 0.16 * g); }, land: (g: number) => { thud(170, 0.35, 0.8 * g); thud(1400, 0.08, 0.25 * g); }, crane: (g: number) => { for (let i = 0; i < 4; i++) note('square', 940, 940, i * 0.5, 0.22, 0.05 * g); },
  gull: (g: number) => { const n = 2 + Math.floor(rnd() * 3); for (let i = 0; i < n; i++) note('triangle', 1500 + rnd() * 300, 950, i * 0.32, 0.26, 0.07 * g); }, radio: (g: number) => { thud(2600, 0.12, 0.12 * g); note('sine', 1050, 1050, 0.14, 0.12, 0.1 * g); note('sine', 1400, 1400, 0.28, 0.12, 0.1 * g); }, alarm: (g: number) => { for (let i = 0; i < 3; i++) { note('sine', 880, 880, i * 0.5, 0.22, 0.14 * g); note('sine', 660, 660, i * 0.5 + 0.24, 0.22, 0.14 * g); } }, thunder: (g: number, at: number) => { thud(90, 3.5, 1.1 * g, at); thud(220, 1.4, 0.5 * g, at + 0.1); },
};
const status = new Map<string, string>(), moves = new Map<string, number>(), travel = new Map<string, string>(); let ones = new Set<string>(), gull = 0, last = 0;
function follow(s: Snapshot) {
  if (!ac || ac.state !== 'running') return; const n = (id: string, d = 0) => { const v = s.points[id]?.v; return typeof v === 'number' ? v : d; }, t = ac.currentTime, to = (g: GainNode, v: number) => g.gain.setTargetAtTime(v, t, 0.6), still = !s.running;
  const c = s.views.calls as CallsView, y = s.views.yard as YardView, in3 = useScene.getState().ready, high = in3 ? Math.min(1, 220 / Math.max(60, camNow.cam[2])) : 0.4, w = n('ENV.WIND', 5);
  to(out, useSound.getState().volume); to(sea, still ? 0 : (0.05 + Math.min(0.2, n('ENV.HS', 0.8) * 0.07)) * high); to(wind, still ? 0 : Math.min(0.3, w * w * 0.0007)); windTone.frequency.setTargetAtTime(320 + w * 22, t, 1); to(rain, still ? 0 : Math.min(0.12, n('ENV.RAIN') * 0.006));
  let eng = 0; for (const q of c.ships) if (in3 && Math.abs(q.u) > 0.2) eng = Math.max(eng, near(q.x, q.y, 160) ** 2); to(hum, still ? 0 : eng * 0.35);
  // Single sounds only while the port runs slowly enough that they mean something, and never two at once.
  const say = (k: Exclude<keyof typeof SOUNDS, 'thunder'>, g: number, gap: number) => { if (g < 0.03 || t < next) return; next = t + gap; SOUNDS[k](g); }, slow = s.running && s.seeking === null && s.speed <= 20 && Math.abs(s.time - last) < 120; last = s.time;
  for (const r of c.calls) { const old = status.get(r.ship); if (old !== r.status) { status.set(r.ship, r.status); if (old && slow) { const q = c.ships.find((x) => x.id === r.ship); if (q && ['turning', 'berthing', 'unberthing', 'outbound'].includes(r.status)) say('horn', near(q.x, q.y, 900), 3); else say('radio', 0.7, 1.2); } } }
  for (const q of y.cranes) if (q.kind === 'sts') { const o = moves.get(q.id); if (o !== undefined && q.total > o && slow) say('land', near(q.x, 10, 140), 0.4); moves.set(q.id, q.total); if (q.state === 'move' && travel.get(q.id) !== 'move' && slow) say('crane', near(q.x, 10, 120), 2.2); travel.set(q.id, q.state); }
  const now = new Set(alarmRows(s).filter((r) => r.def.priority === 1 && r.st.active && !r.shelved).map((r) => r.code)); if ([...now].some((k) => !ones.has(k))) say('alarm', 0.8, 3); ones = now;
  const h = new Date(s.time * 1000).getUTCHours(); if (slow && in3 && h > 2 && h < 16 && w < 14 && n('ENV.RAIN') < 1 && t > gull) { gull = t + 9 + rnd() * 22; say('gull', high, 1); }
}
/** Browsers allow sound only after a press on the page, so a saved "on" starts with the next press. */
export function keepSound() {
  const wake = () => { if (!useSound.getState().on) return; if (!ac) build(); if (ac!.state === 'suspended' && !document.hidden) void ac!.resume(); }; addEventListener('pointerdown', wake); addEventListener('keydown', wake);
  useSound.subscribe((s, o) => { if (s.on && !o.on) wake(); else if (!s.on && ac) void ac.suspend(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) void ac?.suspend(); else if (useSound.getState().on) void ac?.resume(); });
  useTwin.subscribe((s, o) => { if (!useSound.getState().on || !s.snap || s.snap === o.snap) return; follow(s.snap); const f = sceneNow.world?.flash; if (f && !f.heard) f.heard = (delay, far) => { if (ac?.state === 'running' && useSound.getState().on) SOUNDS.thunder(Math.min(1, 2600 / far), delay); }; });
}
