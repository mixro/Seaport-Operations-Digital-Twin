import { CONTAINER as C, QUAY, YARD } from '@/seed/site';
import { DG_CLASSES, DRIVE, mustPart, slotX, STRIPS, RAIL_STRIP, RMG, wagonX } from '@/seed/terminal';
import type { Box, BoxType, Flow, TerminalState } from './types';

export const PAIRS = YARD.bays / 2, BLOCKS = YARD.cols * YARD.rows, T = YARD.tiers, W = YARD.wide;
export const CAPACITY = BLOCKS * YARD.bays * W * T;
/** What each block is for. The reefer row has sockets, blocks H1 and H2 are for dangerous and oversized cargo. */
export const AREA = (block: number): { type: BoxType; flow: Flow } => {
  const row = Math.floor(block / 3);
  if (row <= 1) return { type: 'dry', flow: 'export' }; if (row === 4) return { type: 'dry', flow: 'tranship' }; if (row === 5) return { type: 'reefer', flow: 'import' }; if (row === 6) return { type: 'empty', flow: 'export' };
  if (block === 21) return { type: 'dg', flow: 'import' }; if (block === 22) return { type: 'oog', flow: 'import' }; return { type: 'dry', flow: 'import' };
};
const TIERS: Record<BoxType, number> = { dry: 5, empty: 5, reefer: 4, dg: 2, oog: 1 };
const EXPORT = [0, 1, 2, 3, 4, 5], SHIPSHIP = [12, 13, 14], IMPORT = [6, 7, 8, 9, 10, 11], REEFER = [15, 16, 17], EMPTY = [18, 19, 20];
export function blocksFor(b: Box): [number[], number[]] {
  if (b.type === 'dg') return [[21], [22]]; if (b.type === 'oog') return [[22], []]; if (b.type === 'reefer') return [REEFER, []]; if (b.type === 'empty') return [EMPTY, [...SHIPSHIP, 23]];
  return b.flow === 'export' ? [EXPORT, SHIPSHIP] : b.flow === 'tranship' ? [SHIPSHIP, EXPORT] : [IMPORT, [...SHIPSHIP, 23, ...EMPTY]];
}
/** Where every container of the yard stands. It is worked out from the containers, so it is never saved. */
interface Grid { ids: Int32Array; rsv: Int16Array; mode: Int16Array; /** 20 ft units in each block, with reserved slots */ fill: Int32Array; dg: Set<number> }
const grids = new WeakMap<object, Grid>();
const F = (b: number, pair: number, row: number) => (b * PAIRS + pair) * W + row;
const N = BLOCKS * PAIRS * W;
/** New containers go elsewhere above this share, because a crane needs free places to move containers aside. */
const FULL = 0.84;
export function grid(s: TerminalState): Grid {
  let g = grids.get(s.boxes); if (g) return g; g = { ids: new Int32Array(N * T * 2), rsv: new Int16Array(N * 2), mode: new Int16Array(N), fill: new Int32Array(BLOCKS), dg: new Set() }; grids.set(s.boxes, g);
  for (const k in s.boxes) { const b = s.boxes[k]!; if (b.at[0] === 'yard') mark(g, b, b.at[1], b.at[2], b.at[3], b.at[4], b.id); if (b.to) hold(g, b, b.to, 1); } return g;
}
function mark(g: Grid, b: Box, block: number, bay: number, row: number, tier: number, id: number) {
  const f = F(block, bay >> 1, row), h = bay & 1; g.fill[block]! += ((id ? 1 : -1) * b.size) / 20; for (const q of b.size === 40 ? [0, 1] : [h]) g.ids[(f * T + tier) * 2 + q] = id; if (id) g.mode[f] = b.size; else tidy(g, f); if (b.type === 'dg') { if (id) g.dg.add(b.id); else g.dg.delete(b.id); }
}
function tidy(g: Grid, f: number) { if (!g.ids[f * T * 2] && !g.ids[f * T * 2 + 1] && !g.rsv[f * 2] && !g.rsv[f * 2 + 1]) g.mode[f] = 0; }
function hold(g: Grid, b: Box, to: [number, number, number], by: number) { const f = F(to[0], to[1] >> 1, to[2]); g.fill[to[0]]! += (by * b.size) / 20; for (const q of b.size === 40 ? [0, 1] : [to[1] & 1]) g.rsv[f * 2 + q]! += by; if (by > 0) g.mode[f] = b.size; else tidy(g, f); }
export const height = (g: Grid, block: number, bay: number, row: number) => { const f = F(block, bay >> 1, row), h = bay & 1; let t = 0; while (t < T && g.ids[(f * T + t) * 2 + h]) t++; return t; };
export const boxAt = (g: Grid, block: number, bay: number, row: number, tier: number) => g.ids[(F(block, bay >> 1, row) * T + tier) * 2 + (bay & 1)]!;
/** Containers that stand on top of this one, from the top down. */
export function above(s: TerminalState, b: Box): number[] { if (b.at[0] !== 'yard') return []; const g = grid(s), [, k, bay, row, tier] = b.at, out: number[] = []; for (let t = T - 1; t > tier; t--) for (const q of b.size === 40 ? [bay, bay + 1] : [bay]) { const id = boxAt(g, k, q, row, t); if (id && !out.includes(id)) out.push(id); } return out; }
export function reserve(s: TerminalState, b: Box, to: [number, number, number]) { release(s, b); b.to = to; hold(grid(s), b, to, 1); }
export function release(s: TerminalState, b: Box) { if (b.to) { const t = b.to; delete b.to; hold(grid(s), b, t, -1); } }
/** Puts a container on its stack. The stack decides the tier, so nothing can float. */
export function place(s: TerminalState, b: Box, block: number, bay: number, row: number): boolean {
  const g = grid(s), t = height(g, block, bay, row); if (t >= T) return false; release(s, b); mark(g, b, block, bay, row, t, b.id); b.at = ['yard', block, bay, row, t]; s.teu += b.size / 20; if (b.type === 'reefer') s.plugs++; return true;
}
export function take(s: TerminalState, b: Box) { if (b.at[0] !== 'yard') return; const [, k, bay, row, tier] = b.at; mark(grid(s), b, k, bay, row, tier, 0); s.teu -= b.size / 20; if (b.type === 'reefer') s.plugs--; }

/** Chooses a slot: near, on a stack with the same plan, not heavy on light, and never on a container that leaves earlier if that can be avoided. */
export function choose(s: TerminalState, b: Box, busy: (block: number) => number, only?: number, nearX?: number, avoid?: [number, number, number], range?: [number, number], jam?: (block: number, x: number) => number, /** any stack in reach, when a container must be moved aside */ any = false): [number, number, number] | null {
  const g = grid(s), max = any ? T : TIERS[b.type], [first, more] = only !== undefined ? [[only], []] : blocksFor(b); let best: [number, number, number] | null = null, low = Infinity;
  for (const list of [first, more]) {
    for (const k of list) {
      const x0 = STRIPS[k]!.x0, full = g.fill[k]! / (YARD.bays * W * max), load = busy(k) + Math.max(0, full - 0.5) * 14; if ((only === undefined && s.shut.includes(k)) || busy(k) > 50 || (only === undefined && full > FULL)) continue;
      for (let p = 0; p < PAIRS; p++) { const px = x0 + (p * 2 + 1) * C.pitch; if (range && (px < range[0] || px > range[1])) continue; const extra = load * 3 + (jam?.(k, px) ?? 0) + (nearX !== undefined ? Math.abs(px - nearX) * 0.12 : 0) + (px < STRIPS[k]!.from + 48 ? 14 : 0) + (b.type === 'dg' ? Math.abs(p - (DG_CLASSES.indexOf(b.cls as '9') * 2.5 + 1)) * 2 : 0); if (extra === Infinity || extra - 5 >= low) continue; for (let r = 0; r < W; r++) {
        const f = F(k, p, r), mode = g.mode[f]!; if (mode && mode !== b.size) continue; if (avoid && k === avoid[0] && p === avoid[1] >> 1 && r === avoid[2]) continue;
        for (let h = 0; h < (b.size === 40 ? 1 : 2); h++) {
          let t = 0; while (t < T && g.ids[(f * T + t) * 2 + h]) t++; const rs = g.rsv[f * 2 + h]!, n = t + rs; if (n >= max) continue; let c = extra;
          if (t === 0) c += mode === 0 && !rs ? 5 : 2; else {
            const u = s.boxes[g.ids[(f * T + t - 1) * 2 + h]!]!; if (b.weight > u.weight + 6 && !any) continue; c += Math.max(0, b.weight - u.weight) * 0.8;
            if (b.call && u.call === b.call) c -= 5; else c += u.out < b.out ? 9 + (n > 3 ? 4 : 0) : 1; if (u.due) c += 25;
          }
          c += n * 0.7; if (n === max - 1 && max > 2) c += 2; if (c >= low) continue;
          if (b.type === 'dg' && ![...g.dg].every((id) => { const o = s.boxes[id]!; return o === b || o.at[0] !== 'yard' || o.at[1] !== k || Math.abs((o.at[2] >> 1) - p) > 1 || !mustPart(o.cls ?? '9', b.cls ?? '9'); })) continue;
          low = c; best = [k, p * 2 + h, r];
        }
      } }
    }
    if (best) return best;
  }
  return best;
}
/** In a very full yard, a container goes where there is room at all: ordinary ones in any dry block, the emptiest first, and special ones in their own blocks above the usual share. */
export function anywhere(s: TerminalState, b: Box, share = 0.95): [number, number, number] | null {
  const g = grid(s), own = b.type === 'dg' || b.type === 'oog' || b.type === 'reefer', cap = own ? 1 : share;
  const list = (own ? blocksFor(b)[0] : [...EXPORT, ...IMPORT, ...SHIPSHIP, ...EMPTY, 23]).filter((k) => !s.shut.includes(k) && g.fill[k]! < cap * YARD.bays * W * T).sort((x, y) => g.fill[x]! - g.fill[y]! || x - y);
  for (const k of list.slice(0, 5)) { const t = choose(s, b, () => 0, k, undefined, undefined, undefined, undefined, !own); if (t) return t; }
  return null;
}
/** Middle of a container and its floor, in site metres. */
export const yardAt = (k: number, bay: number, row: number, tier: number, size: number) => { const b = YARD.block(k); return { x: b.x + (bay + (size === 40 ? 1 : 0.5)) * C.pitch, y: b.y + (row + 0.5) * C.row, z: QUAY + 0.1 + tier * C.h }; };
export const trainAt = (x: number, track: number, wagon: number, slot: number, size: number) => ({ x: x - TFRONT + wagonX(wagon) + slotX(slot, size), y: RMG.track(track), z: QUAY + DRIVE.land });
const TFRONT = wagonX(0) + 10;
export const isRail = (strip: number) => strip === RAIL_STRIP;

/** Stacks near a yard crane where a person may put this container. */
export function freeStacks(s: TerminalState, b: Box, k: number, from: number, to: number): [number, number, number][] {
  const g = grid(s), out: [number, number, number][] = []; for (let p = Math.max(0, from); p <= Math.min(PAIRS - 1, to); p++) for (let r = 0; r < W; r++) { const f = F(k, p, r), mode = g.mode[f]!; if (mode && mode !== b.size) continue; for (const h of b.size === 40 ? [0] : [0, 1]) { let t = 0; while (t < T && g.ids[(f * T + t) * 2 + h]) t++; if (t + g.rsv[f * 2 + h]! < T) out.push([k, p * 2 + h, r]); } } return out;
}
