import { useEffect, useRef } from 'react';
import { t } from '@/i18n';
import { camNow, useScene } from '@/store/scene';
import { MapShips, PortBase } from '../components/PortMap';

const X0 = -1700, Y1 = 950, W = 4200, H = 3000;
/** The port from above. A click flies there. The arrow is the camera. */
export function MiniMap({ still = false }: { still?: boolean }) {
  const me = useRef<SVGGElement>(null), fly = useScene((s) => s.fly);
  useEffect(() => { const f = () => { const [x, y] = camNow.cam; const cx = Math.min(X0 + W - 90, Math.max(X0 + 90, x)), cy = Math.min(Y1 - 90, Math.max(Y1 - H + 90, y)); me.current?.setAttribute('transform', `translate(${cx} ${-cy}) rotate(${(camNow.heading * 180) / Math.PI})`); }; camNow.listeners.add(f); return () => { camNow.listeners.delete(f); }; }, []);
  return <svg viewBox={`${X0} ${-Y1} ${W} ${H}`} className="block h-auto w-full rounded-md" style={{ cursor: still ? 'pointer' : 'crosshair' }} role="img" aria-label={t('scene.map')} onClick={(e) => { if (still) return; const r = e.currentTarget.getBoundingClientRect(); const x = X0 + ((e.clientX - r.left) / r.width) * W, y = Y1 - ((e.clientY - r.top) / r.height) * H; fly({ cam: [x - 160, y - 330, 230, x, y, 5] }); }}>
    <PortBase x0={X0} y1={Y1} w={W} h={H} />
    <MapShips />
    <g ref={me} visibility={still ? 'hidden' : undefined}><path d="M0 0L-190 -420H190Z" fill="var(--accent)" opacity=".28" /><path d="M0 -95L62 70L0 34L-62 70Z" fill="var(--accent)" stroke="var(--panel)" strokeWidth="14" /></g>
  </svg>;
}
