import { closest, drive, KEY, loadY, type Rig, type Sample } from '@/engine/drive/hand';
import type { DriveView } from '@/engine/modules/drive';
import type { Orders } from '@/engine/drive/vessel';
import { HAND, RATE } from '@/seed/drive';
import { control, quiet, useTwin } from './twin';

/** What the person asks for now, from any input. It is read 20 times a second, so it is not React state. */
export const input = { keys: new Set<string>(), /** two sticks, -1 to 1 */ l: { x: 0, y: 0 }, r: { x: 0, y: 0 }, slow: false, press: 0, pad: '' };
export const press = (k: number) => { input.press |= k; };
/** The crane as the person sees it now: the port's own answer, plus the lever positions that are still on their way. */
export const hand: { rig: Rig | null; y: number; view: DriveView | null; listeners: Set<() => void> } = { rig: null, y: 0, view: null, listeners: new Set() };

let run = -1, base = 0, gone = 0, out: Sample[] = [], unsent = 0, owed = 0, last = 0, sent = 0, off = [0, 0, 0], shown: Rig | null = null, raf = 0, users = 0, was = 0, lastSnap: unknown = null, notch = 0;
const dead = (v: number) => (Math.abs(v) < 0.12 ? 0 : Math.sign(v) * ((Math.abs(v) - 0.12) / 0.88)), key = (...k: string[]) => k.some((q) => input.keys.has(q)), axis = (a: string, b: string) => (key(a) ? 1 : 0) - (key(b) ? 1 : 0), one = (v: number) => Math.max(-1, Math.min(1, v));
interface Pads { l: { x: number; y: number }; r: { x: number; y: number }; b: number[] }
function pads(): Pads | null { const g = navigator.getGamepads?.().find((q) => q?.connected && q.axes.length >= 2); input.pad = g?.id ?? ''; if (!g) return null; return { l: { x: dead(g.axes[0] ?? 0), y: -dead(g.axes[1] ?? 0) }, r: { x: dead(g.axes[2] ?? 0), y: -dead(g.axes[3] ?? 0) }, b: g.buttons.map((q) => q.value) }; }

/** The driver looks to the sea, so forward is south and right is west. Left stick: trolley and gantry. Right stick: hoist. */
function sample(p: Pads | null): Sample {
  const q = (v: number) => Math.round(one(v) * 100), slow = input.slow || key('ShiftLeft', 'ShiftRight') || (p?.b[7] ?? 0) > 0.5, k = input.press | (slow ? KEY.fine : 0); input.press = 0;
  return [q(axis('KeyS', 'KeyW') - input.l.y - (p?.l.y ?? 0)), q(axis('ArrowUp', 'ArrowDown') + input.r.y + (p?.r.y ?? 0)), q(axis('KeyA', 'KeyD') - input.l.x - (p?.l.x ?? 0)), k];
}
/** One button turns the twist locks, whichever way they are. */
export const twist = () => press(hand.rig?.held ? KEY.unlock : KEY.lock);
function padButtons(p: Pads | null) { const now = p ? (p.b[0]! > 0.5 ? 1 : 0) | (p.b[1]! > 0.5 ? 2 : 0) : 0, hit = now & ~was; was = now; if (hit & 1) twist(); if (hit & 2) press(KEY.size); }

function read(v: DriveView) {
  hand.view = v; if (!v.active || !v.rig || !v.field) { out = []; unsent = 0; base = v.seen; gone = 0; hand.rig = shown = null; return; }
  if (v.run !== run || !hand.rig) { run = v.run; base = v.seen; gone = 0; out = []; unsent = 0; shown = null; }
  const done = Math.max(0, v.seen - base - gone); gone += done; out.splice(0, Math.min(done, out.length)); unsent = Math.min(unsent, out.length);
  const r: Rig = { ...v.rig }; for (const s of out) drive(r, v.field, s, v.help); const old = shown; hand.rig = r; const y = loadY(r, HAND[v.field.kind].pivot); off = old && Math.abs(old.t - r.t) < 6 && Math.abs(old.h - r.h) < 6 ? [old.t - r.t, old.h - r.h, hand.y - y] : [0, 0, 0]; show(0);
}
/** Small differences from the port's answer fade out, so nothing jumps. */
function show(dt: number) { const r = hand.rig, f = hand.view?.field; if (!r || !f) { shown = null; return; } const k = Math.exp(-dt * 5); off = off.map((v) => v * k); shown = { ...r, t: r.t + off[0]!, h: r.h + off[1]! }; hand.y = loadY(r, HAND[f.kind].pivot) + off[2]!; }
export const seen = () => shown;
export const goalNow = () => { const v = hand.view, r = hand.rig; return !v?.field || !r ? null : (v.field.aim ?? closest(v.field, r.x, hand.y)); };

function flush() { if (unsent) { const l = out.slice(out.length - unsent).flat(); unsent = 0; void quiet(hand.view!.asset, 'drive.sticks', l); } sent = performance.now(); }
/** Sticks and keys for the ship: they change the orders while they are held. */
export const helm: { orders: Orders | null; set(p: Partial<Orders>): void } = { orders: null, set(p) { const o = helm.orders; if (!o) return; helm.orders = { ...o, ...p }; void quiet('SHIP', 'drive.helm', p as never); } };
let lastHelm = '';
function steer(p: Pads | null, now: number) {
  if (now - sent < 200) return; sent = now; const o = helm.orders ?? hand.view!.orders; const side = one(axis('ArrowUp', 'ArrowDown') + input.l.y + (p?.l.y ?? 0)), bow = one(axis('KeyE', 'KeyQ') + input.l.x + (p?.l.x ?? 0)), rud = one(axis('KeyD', 'KeyA') + input.r.x + (p?.r.x ?? 0)), eng = axis('KeyW', 'KeyS') + input.r.y + (p?.r.y ?? 0);
  const n: Partial<Orders> = {}, sig = [side, bow, rud].map((v) => v.toFixed(1)).join(); if (sig !== lastHelm) { const old = lastHelm.split(',').map(Number); lastHelm = sig; if (side || old[0]) n.tugs = o.tugs.map(() => side); if (bow || old[1]) n.thruster = bow; if (rud || old[2]) n.rudder = Math.round(rud * 35); }
  if (Math.abs(eng) > 0.5) { if (now - notch > 450) { notch = now; n.engine = Math.max(-4, Math.min(4, o.engine + Math.sign(eng))); } } else notch = 0; if (Object.keys(n).length) helm.set(n);
}
function frame(now: number) {
  raf = requestAnimationFrame(frame); const dt = Math.min(0.25, (now - last) / 1000); last = now; const snap = useTwin.getState().snap, v = snap?.views.drive as DriveView | undefined; if (!snap || !v) return; const p = pads();
  if (snap !== lastSnap) { lastSnap = snap; read(v); if (v.station === 'ship' && v.phase === 'live') { if (!helm.orders || now - sent > 1500) helm.orders = v.orders; } else helm.orders = null; }
  if (v.phase === 'live' && snap.running && snap.seeking === null) {
    if (v.station === 'ship') steer(p, now); else if (hand.rig && v.field) { padButtons(p); owed += dt * RATE; while (owed >= 1) { owed--; if (out.length > 5 * RATE) break; const s = sample(p); out.push(s); unsent++; drive(hand.rig, v.field, s, v.help); } if (now - sent > 240) flush(); if (snap.speed !== 1) void control({ speed: 1 }); }
  } else owed = 0;
  show(dt); for (const f of hand.listeners) f();
}
const typing = (e: KeyboardEvent) => /^(INPUT|SELECT|TEXTAREA)$/.test((e.target as HTMLElement).tagName) && (e.target as HTMLInputElement).type !== 'range';
const USED = /^(Key[WASDEQT]|Arrow|Space|Shift)/;
const down = (e: KeyboardEvent) => { if (typing(e) || e.ctrlKey || e.metaKey || e.altKey || !USED.test(e.code) || document.querySelector('dialog[open]') || hand.view?.phase !== 'live' || hand.view.station === 'vts') return; const b = (e.target as HTMLElement).tagName === 'BUTTON'; if (e.code === 'Space' && b) return; e.preventDefault(); if (!e.repeat) { if (e.code === 'Space') { if (hand.view.station === 'ship') helm.set({ engine: 0, rudder: 0, thruster: 0, tugs: (helm.orders?.tugs ?? []).map(() => 0) }); else twist(); } if (e.code === 'KeyT') press(KEY.size); } input.keys.add(e.code); };
const up = (e: KeyboardEvent) => input.keys.delete(e.code), clear = () => { input.keys.clear(); input.l = { x: 0, y: 0 }; input.r = { x: 0, y: 0 }; };
/** The levers work while a station is on the screen. */
export function hold() { if (users++ === 0) { last = performance.now(); addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', clear); raf = requestAnimationFrame(frame); } return () => { if (--users === 0) { cancelAnimationFrame(raf); clear(); hand.rig = shown = null; hand.view = null; helm.orders = null; lastSnap = null; run = -1; removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', clear); } }; }
