/** A conveyor belt as a row of cells. One cell passes in one second at full speed, so the cargo needs time to travel. */
export interface Belt { v: number; /** part of the full speed */ pos: number; cells: number[]; to: number[] }
export const makeBelt = (metres: number, speed: number): Belt => { const n = Math.ceil(metres / speed); return { v: 0, pos: 0, cells: Array.from({ length: n }, () => 0), to: Array.from({ length: n }, () => 0) }; };
/** Moves the belt by one second. Returns what falls off its end. */
export function roll(b: Belt): { t: number; to: number } | null { b.pos += b.v; if (b.pos < 1) return null; b.pos -= 1; const t = b.cells.pop()!, to = b.to.pop()!; b.cells.unshift(0); b.to.unshift(0); return { t, to }; }
export const onBelt = (b: Belt) => b.cells.reduce((a, v) => a + v, 0);
export const put = (b: Belt, i: number, t: number, to = 0) => { const k = Math.min(b.cells.length - 1, Math.max(0, i)); b.cells[k]! += t; b.to[k] = to; };
/** The load of a belt in steps, for a drawing. */
export const strip = (b: Belt, n = 24) => { const out: number[] = [], k = b.cells.length / n; for (let i = 0; i < n; i++) { let m = 0; for (let j = Math.floor(i * k); j < Math.max(Math.floor(i * k) + 1, Math.floor((i + 1) * k)); j++) m = Math.max(m, b.cells[j] ?? 0); out.push(Math.round(m * 100) / 100); } return out; };
