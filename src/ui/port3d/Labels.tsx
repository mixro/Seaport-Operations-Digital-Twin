import { useEffect, useMemo, useRef } from 'react';
import { assetName, t } from '@/i18n';
import { FLEET, PILOT_BOATS, TUGS } from '@/seed/ships';
import { DIM } from '@/three/models/ships';
import { world } from './Scene';
import { ASSETS } from '@/seed/assets';
import { BERTHS, BUILDINGS, STS, YARD } from '@/seed/site';
import { camNow, useScene } from '@/store/scene';

type L = { id: string; text: string; at: [number, number, number]; far: number; rank: number; moves?: boolean };
/** Names in the scene. Moved every frame without React, and hidden where they would cover each other. */
export function Labels({ fov = 50 }: { fov?: number }) {
  const box = useRef<HTMLDivElement>(null), set = useScene((s) => s.set);
  const list = useMemo(() => ([
    ...FLEET.map((s): L => ({ id: s.id, text: s.name, at: [0, 0, 0], far: 9000, rank: -1, moves: true })), ...[...TUGS, ...PILOT_BOATS].map((id): L => ({ id, text: assetName(id), at: [0, 0, 0], far: 1300, rank: 2, moves: true })),
    ...BERTHS.map((b): L => ({ id: b.id, text: assetName(b.id), at: [(b.x0 + b.x1) / 2, b.y - 12, 8], far: 4500, rank: 0 })),
    ...BUILDINGS.map((b): L => ({ id: b.id, text: assetName(b.id), at: [b.x, b.y, 8 + b.h + 6], far: b.inside ? 1500 : 800, rank: b.inside ? 1 : 2 })),
    { id: 'TK-3', text: t('scene.tankFarm'), at: [-1105, 345, 32], far: 3500, rank: 0 }, { id: 'SILO-3', text: t('scene.silos'), at: [-352, 160, 58], far: 2200, rank: 1 }, { id: 'LIGHTHOUSE', text: assetName('LIGHTHOUSE'), at: [2520, 120, 54], far: 4000, rank: 1 }, { id: 'BW-W', text: assetName('BW-W'), at: [-300, -1580, 14], far: 3500, rank: 1 }, { id: 'BW-E', text: assetName('BW-E'), at: [1500, -1330, 14], far: 3500, rank: 1 }, { id: 'SOLAR', text: assetName('SOLAR'), at: [1860, 465, 12], far: 1500, rank: 2 }, { id: 'WTR', text: assetName('WTR'), at: [1165, 545, 22], far: 700, rank: 2 },
    ...Array.from({ length: STS.count }, (_, i): L => ({ id: `STS-${i + 1}`, text: assetName(`STS-${i + 1}`), at: [STS.x(i), 14, 88], far: 1000, rank: 2, moves: true })),
    ...[...ASSETS.values()].filter((a) => a.kind === 'sub' || a.kind === 'shore').map((a): L => ({ id: a.id, text: assetName(a.id), at: [a.at[0], a.at[1], 14], far: 700, rank: 2 })),
    ...Array.from({ length: 24 }, (_, i): L => { const b = YARD.block(i); return { id: 'BLK-' + b.id, text: b.id, at: [b.x + YARD.length / 2, b.y + 9, 21], far: 480, rank: 3 }; }),
    ...[...ASSETS.values()].filter((a) => a.kind.startsWith('buoy')).map((a): L => ({ id: a.id, text: a.id.slice(5).replace(/^[RG](?=\d)/, ''), at: [a.at[0], a.at[1], 11], far: 1600, rank: 3 })),
  ] as L[]).sort((a, b) => a.rank - b.rank), []);
  useEffect(() => {
    const el = box.current!, kids = [...el.children] as HTMLElement[], w0 = kids.map((k) => k.offsetWidth); let n = 0;
    const f = () => {
      if (n++ % 2) return; const [x, y, z, tx, ty, tz] = camNow.cam, W = el.clientWidth, H = el.clientHeight; let fx = tx - x, fy = ty - y, fz = tz - z; const l = Math.hypot(fx, fy, fz) || 1; fx /= l; fy /= l; fz /= l; const h = Math.hypot(fx, fy) || 1e-6, rx = fy / h, ry = -fx / h, ux = -fz * fx / h, uy = -fz * fy / h, uz = h, k = H / 2 / Math.tan((fov * Math.PI) / 360); const used: [number, number, number][] = [];
      list.forEach((q, i) => { const m = q.moves ? world?.fleet.items.get(q.id) : null; if (q.id.startsWith('STS')) { const c = world?.work.cabin(q.id); if (c) q.at[0] = c.x; } else if (q.moves) { if (!m || world?.fleet.own === q.id) { kids[i]!.style.visibility = 'hidden'; return; } const n = m.now; q.at[0] = n.x; q.at[1] = n.y; q.at[2] = DIM[m.kind].eye[1] - n.T + 12; } const dx = q.at[0] - x, dy = q.at[1] - y, dz = q.at[2] - z, d = dx * fx + dy * fy + dz * fz; let show = d > 2 && d < q.far, sx = 0, sy = 0; const w = w0[i]!; if (show) { sx = W / 2 + ((dx * rx + dy * ry) / d) * k; sy = H / 2 - ((dx * ux + dy * uy + dz * uz) / d) * k; show = sx > 0 && sx < W && sy > 0 && sy < H && !used.some((u) => Math.abs(u[0] - sx) < (u[2] + w) / 2 + 6 && Math.abs(u[1] - sy) < 26); } const e = kids[i]!; if (show) { used.push([sx, sy, w]); e.style.transform = `translate(${(sx - w / 2).toFixed(1)}px,${(sy - 24).toFixed(1)}px)`; } e.style.visibility = show ? 'visible' : 'hidden'; });
    };
    camNow.listeners.add(f); return () => { camNow.listeners.delete(f); };
  }, [list, fov]);
  return <div ref={box} className="pointer-events-none absolute inset-0 overflow-hidden">{list.map((q) => <button key={q.id} tabIndex={-1} aria-hidden="true" style={{ visibility: 'hidden' }} className="pointer-events-auto absolute top-0 left-0 cursor-pointer rounded bg-[#0d1a23]/75 px-1.5 py-0.5 text-xs font-medium whitespace-nowrap text-white" onClick={() => set({ selected: q.id })}>{q.text}</button>)}</div>;
}
