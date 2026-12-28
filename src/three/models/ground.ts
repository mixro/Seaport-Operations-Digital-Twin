import { Group, Mesh } from 'three';
import { BERTHS, QUAY as Q, RAIL, ROADS, STS, YARD } from '@/seed/site';
import { CUSTOMS_BAYS, CUSTOMS_STRIP, GATE, PARK, RMG, STRIPS } from '@/seed/terminal';
import { Builder } from '../builder';
import { MAT } from '../materials';

/** Quay walls, pavement, roads, rails and painted marks. */
export function ground(): Group {
  const g = new Group(), pave = new Builder(), paint = new Builder(), solid = new Builder(), steel = new Builder();
  const z = (n: number) => Q + n * 0.035;
  pave.rect('#8b8d8c', -470, 0, 1345, 62, z(0)); pave.rect('#8b8d8c', 1345, 0, 1880, 160, z(0)); pave.rect('#85878a', -70, 62, 830, 410, z(0)); pave.rect('#9b9b95', -560, 62, -70, 420, z(0)); pave.rect('#7d8082', 830, 62, 1370, 440, z(0)); pave.rect('#8f918f', -560, 500, 830, 660, z(0)); pave.rect('#8a867b', -1425, 60, -720, 480, z(0)); pave.rect('#8b8d8c', 1880, 0, 2260, 170, z(0)); pave.rect('#93959a', 830, 0, 890, 160, z(0.5));
  pave.rect('#76746b', RAIL.x0 - 40, 424, RAIL.x1 + 20, 480, z(1));
  for (const r of ROADS) { pave.strip('#5d6164', r.line, r.w, z(2)); for (let i = 1; i < r.line.length; i++) paint.dashes('#e6e3d6', r.line[i - 1]!, r.line[i]!, 0.18, z(3), 3, 6); }
  // Quay wall with cope, fenders, ladders, bollards and numbers of the depth at the berth
  for (const b of BERTHS) {
    if (b.kind === 'tanker') continue;
    const L = b.x1 - b.x0, m = (b.x0 + b.x1) / 2;
    solid.box('#8f918c', m, 0.9, -b.depth - 2, L, 2, Q + b.depth + 2.04).box('#c9b037', m, 0.25, Q + 0.05, L, 0.5, 0.18);
    for (let x = b.x0 + 8; x < b.x1; x += 16) { solid.box('#1d2022', x, -0.55, 0.4, 2.2, 1.1, 3.6).box('#2b2f31', x, -1.15, 0.9, 1.8, 0.25, 2.6); steel.cyl('#3c4244', x + 8, 1.3, Q, 0.32, 0.55, 10).cyl('#3c4244', x + 8, 1.3, Q + 0.55, 0.5, 0.22, 10); }
    for (let x = b.x0; x < b.x1; x += 48) for (let k = 0; k < 14; k++) steel.box('#c9b037', x + 3, -0.18, -0.6 + k * 0.4, 0.5, 0.06, 0.05);
  }
  solid.box('#8f918c', -510, 0.9, -8, 160, 2, 13.04).box('#8f918c', 850, 0.9, -10, 100, 2, 15.04).box('#8f918c', 1360, 0.9, -12, 120, 2, 17.04).box('#8f918c', -80, 0.9, -17, 160, 2, 22.04).box('#8f918c', 2050, 0.9, -8, 560, 2, 13.04); // links between the berths
  // Crane rails, yard blocks, runways, lane and safety marks
  for (const y of [STS.seaRail, STS.landRail]) { steel.box('#4b4f52', 400, y, Q, 800, 0.16, 0.12); paint.rect('#d9b93a', 0, y - 1.3, 800, y - 1.1, z(1)); paint.rect('#d9b93a', 0, y + 1.1, 800, y + 1.3, z(1)); }
  for (let l = 0; l < 6; l++) paint.dashes('#eceadf', [-40, 9 + l * 4], [810, 9 + l * 4], 0.16, z(1), 4, 4);
  for (let i = 0; i < 24; i++) {
    const b = YARD.block(i); pave.rect('#7a7d7f', b.x - 2, b.y - 3.2, b.x + YARD.length + 2, b.y - 1.2, z(1)); pave.rect('#7a7d7f', b.x - 2, b.y + 22.3, b.x + YARD.length + 2, b.y + 24.3, z(1)); pave.rect('#74777a', b.x, b.y, b.x + YARD.length, b.y + 17.1, z(1));
    paint.strip('#e7e4d8', [[b.x, b.y + 17.6], [b.x + YARD.length, b.y + 17.6]], 0.15, z(2)); paint.dashes('#d9b93a', [b.x, b.y + 21.6], [b.x + YARD.length, b.y + 21.6], 0.15, z(2), 6, 3);
    for (let k = 0; k <= YARD.bays; k += 2) paint.rect('#d7d4c7', b.x + k * 6.5 - 0.06, b.y, b.x + k * 6.5 + 0.06, b.y + 17.1, z(2));
  }
  for (const y of RAIL.y) for (const o of [-0.72, 0.72]) steel.box('#6b5b50', (RAIL.x0 + RAIL.x1) / 2, y + o, Q + 0.03, RAIL.x1 - RAIL.x0, 0.1, 0.16);
  for (const o of [-0.72, 0.72]) steel.beam('#6b5b50', [-300, 451 + o, Q + 0.1], [-560, 500 + o, Q + 0.1], 0.1).beam('#6b5b50', [-560, 500 + o, Q + 0.1], [-900, 640 + o, Q + 0.1], 0.1).beam('#6b5b50', [-900, 640 + o, Q + 0.1], [-3000, 700 + o, Q + 0.1], 0.1);
  for (let x = RAIL.x0; x < RAIL.x1; x += 1.6) for (const y of RAIL.y) paint.rect('#5a5148', x, y - 1.25, x + 0.28, y + 1.25, z(1.6));
  // Vehicle yard, bus and truck parking bays
  for (let r = 0; r < 12; r++) { const y = 165 + r * 21; for (let x = 905; x < 1290; x += 2.6) paint.rect('#cfccbf', x - 0.05, y, x + 0.05, y + 5, z(1)); }
  for (let x = 1440; x < 1750; x += 5) paint.rect('#dedbcf', x - 0.07, 175, x + 0.07, 190, z(1));
  for (let x = 140; x < 440; x += 4.5) for (const y of [545, 600]) paint.rect('#dedbcf', x - 0.07, y, x + 0.07, y + 20, z(1));
  for (let i = 0; i < 8; i++) paint.rect('#eceadf', 1390 + i * 1.1, 46, 1390.6 + i * 1.1, 54, z(3)); // crossing at the terminal
  // Truck park, gate lanes, tractor park and customs inspection bays
  const W = GATE.wait; pave.rect('#7d8082', W.x(-1), W.out - 14, W.x(W.n) + 2, W.top + 14, z(1)); for (let k = 0; k <= W.n; k++) paint.rect('#eceadf', W.x(k) - 2.57, W.out + 4, W.x(k) - 2.43, W.top - 5, z(2)); paint.dashes('#eceadf', [W.x(0), W.top + 5], [W.x(W.n), W.top + 5], 0.15, z(2), 3, 3);
  pave.rect('#7d8082', 580, GATE.booth - 40, 665, GATE.booth + 50, z(1.5)); for (const l of [GATE.entry, GATE.exit]) for (let i = 0; i <= l.n; i++) paint.rect('#eceadf', l.x0 + (i - 0.5) * GATE.w - 0.07, GATE.booth + 8, l.x0 + (i - 0.5) * GATE.w + 0.07, GATE.booth + 30, z(2));
  for (let k = 0; k <= PARK.lanes; k++) paint.rect('#eceadf', PARK.x(k) + 3.18, PARK.out + 12, PARK.x(k) + 3.32, PARK.from, z(2));
  for (const x of CUSTOMS_BAYS) { const y = STRIPS[CUSTOMS_STRIP]!.yH; paint.rect('#d9b93a', x - 9.5, y - 2.3, x + 9.5, y - 2.1, z(3)).rect('#d9b93a', x - 9.5, y + 2.1, x + 9.5, y + 2.3, z(3)).rect('#d9b93a', x - 9.7, y - 2.3, x - 9.5, y + 2.3, z(3)); }
  for (const y of [RMG.south, RMG.north]) steel.box('#4b4f52', 410, y, Q, 800, 0.16, 0.12);
  // Car park lines are thin, so paint needs no shadow of its own.
  for (const [b, m, n] of [[pave, MAT.ground, 'pave'], [paint, MAT.marks, 'paint'], [solid, MAT.matte, 'quay'], [steel, MAT.steel, 'rails']] as const) { const q = new Mesh(b.build(), m); q.receiveShadow = true; q.name = n; g.add(q); }
  g.name = 'ground'; return g;
}
