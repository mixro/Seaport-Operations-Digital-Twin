import { useEffect, useRef } from 'react';
import { t } from '@/i18n';
import { BERTHS, BREAKWATERS, BUILDINGS, CHANNEL, ROADS, SILOS, TANKS, TURN, YARD } from '@/seed/site';
import type { CallsView } from '@/engine/modules/calls';
import { SHIP_TYPES } from '@/seed/ships';
import { useView } from '@/store/twin';
import { camNow, useScene } from '@/store/scene';

const X0 = -1700, Y1 = 950, W = 4200, H = 3000;
/** The port from above. A click flies there. The arrow is the camera. */
export function MiniMap({ still = false }: { still?: boolean }) {
  const me = useRef<SVGGElement>(null), fly = useScene((s) => s.fly);
  useEffect(() => { const f = () => { const [x, y] = camNow.cam; const cx = Math.min(X0 + W - 90, Math.max(X0 + 90, x)), cy = Math.min(Y1 - 90, Math.max(Y1 - H + 90, y)); me.current?.setAttribute('transform', `translate(${cx} ${-cy}) rotate(${(camNow.heading * 180) / Math.PI})`); }; camNow.listeners.add(f); return () => { camNow.listeners.delete(f); }; }, []);
  const pts = (l: readonly (readonly [number, number])[]) => l.map((p) => `${p[0]},${-p[1]}`).join(' ');
  return <svg viewBox={`${X0} ${-Y1} ${W} ${H}`} className="block h-auto w-full rounded-md" style={{ cursor: still ? 'pointer' : 'crosshair' }} role="img" aria-label={t('scene.map')} onClick={(e) => { if (still) return; const r = e.currentTarget.getBoundingClientRect(); const x = X0 + ((e.clientX - r.left) / r.width) * W, y = Y1 - ((e.clientY - r.top) / r.height) * H; fly({ cam: [x - 160, y - 330, 230, x, y, 5] }); }}>
    <rect x={X0} y={-Y1} width={W} height={H} fill="var(--water)" /><rect x={-1450} y={-Y1} width={3730} height={Y1} fill="var(--sunk)" /><path d={`M${X0} ${-Y1}H-1450V-40L${X0} -10ZM2280 ${-Y1}H${X0 + W}V-10L2280 -40Z`} fill="var(--line)" />
    <path d={`M${CHANNEL.x - CHANNEL.half} ${H - Y1}V${-CHANNEL.innerTo}M${CHANNEL.x + CHANNEL.half} ${H - Y1}V${-CHANNEL.innerTo}`} stroke="var(--accent)" strokeWidth="14" strokeDasharray="60 40" fill="none" /><circle cx={TURN.x} cy={-TURN.y} r={TURN.r} fill="none" stroke="var(--accent)" strokeWidth="12" strokeDasharray="60 40" />
    {BREAKWATERS.map((b) => <polyline key={b.id} points={pts(b.line)} fill="none" stroke="var(--mute)" strokeWidth="34" strokeLinejoin="round" />)}{ROADS.map((r, i) => <polyline key={i} points={pts(r.line)} fill="none" stroke="var(--panel)" strokeWidth="16" />)}
    {Array.from({ length: 24 }, (_, i) => { const b = YARD.block(i); return <rect key={i} x={b.x} y={-b.y - 18} width={YARD.length} height={18} fill="var(--c2)" opacity=".75" />; })}{TANKS.map((k) => <circle key={k.id} cx={k.x} cy={-k.y} r={k.r + 6} fill="var(--c4)" />)}{SILOS.map((k) => <circle key={k.id} cx={k.x} cy={-k.y} r={k.r} fill="var(--c8)" />)}{BUILDINGS.map((b) => <rect key={b.id} x={b.x - b.w / 2} y={-b.y - b.d / 2} width={b.w} height={b.d} fill="var(--mute)" />)}
    {BERTHS.map((b) => <line key={b.id} x1={b.x0} x2={b.x1} y1={-b.y + 14} y2={-b.y + 14} stroke="var(--ink)" strokeWidth="24" />)}
    <Ships />
    <g ref={me} visibility={still ? 'hidden' : undefined}><path d="M0 0L-190 -420H190Z" fill="var(--accent)" opacity=".28" /><path d="M0 -95L62 70L0 34L-62 70Z" fill="var(--accent)" stroke="var(--panel)" strokeWidth="14" /></g>
  </svg>;
}
const Ships = () => { const v = useView<CallsView>('calls'); return <>{v?.ships.map((s) => { const t = SHIP_TYPES[s.kind], l = Math.max(150, t.L) / 2, b = Math.max(24, t.B / 2); return <path key={s.id} transform={`translate(${s.x} ${-s.y}) rotate(${(s.psi * 180) / Math.PI})`} d={`M0 ${-l}L${b} ${-l * 0.6}V${l}H${-b}V${-l * 0.6}Z`} fill="var(--ink)" stroke="var(--panel)" strokeWidth="10" />; })}</>; };
