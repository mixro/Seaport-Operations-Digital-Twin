import { scrolls } from '@/ui/scrolls';
import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { t } from '@/i18n';
import { Icon } from '../icons';
import { PHONE, useMedia } from '../media';

/** Any SVG drawing with zoom, pan, pinch and a full view that Esc closes. */
export function Diagram({ w, h, label, children, minWidth }: { w: number; h: number; label: string; children: ReactNode; minWidth?: number }) {
  const [full, setFull] = useState(false);
  const phone = useMedia(PHONE), upright = useMedia('(max-width: 639px) and (orientation: portrait)');
  /** A wide drawing in full view on an upright phone is turned, so that it uses the long side. */
  const turned = full && upright && w > h * 1.15;
  const [v, setV] = useState({ x: 0, y: 0, k: 1 });
  const svg = useRef<SVGSVGElement>(null);
  const touch = useRef(new Map<number, { x: number; y: number }>());
  const scale = () => { const r = svg.current!.getBoundingClientRect(); return Math.min((turned ? r.height : r.width) / w, (turned ? r.width : r.height) / h) * v.k; };
  const zoom = useCallback((f: number, cx = 0.5, cy = 0.5) => setV((o) => { const k = Math.min(8, Math.max(1, o.k * f)); if (k === 1) return { x: 0, y: 0, k }; const dw = w / o.k - w / k, dh = h / o.k - h / k; return { k, x: Math.min(w - w / k, Math.max(0, o.x + dw * cx)), y: Math.min(h - h / k, Math.max(0, o.y + dh * cy)) }; }), [w, h]);
  useEffect(() => { if (!full) return; const f = (e: KeyboardEvent) => { if (e.key === 'Escape') setFull(false); }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, [full]);
  useEffect(() => { // wheel zoom only with Ctrl or in full view, so that the page still scrolls
    const el = svg.current!; const f = (e: WheelEvent) => { if (!full && !e.ctrlKey) return; e.preventDefault(); const r = el.getBoundingClientRect(); zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); };
    el.addEventListener('wheel', f, { passive: false }); return () => el.removeEventListener('wheel', f);
  }, [full, zoom]);
  const move = (e: PointerEvent) => {
    const p = touch.current.get(e.pointerId); if (!p) return;
    const pts = [...touch.current.values()];
    if (pts.length === 2) { const o = pts.find((q) => q !== p)!; const a = Math.hypot(p.x - o.x, p.y - o.y), b = Math.hypot(e.clientX - o.x, e.clientY - o.y); const r = svg.current!.getBoundingClientRect(), mx = ((e.clientX + o.x) / 2 - r.left) / r.width, my = ((e.clientY + o.y) / 2 - r.top) / r.height; if (a > 10) zoom(b / a, turned ? my : mx, turned ? 1 - mx : my); }
    else { const s = scale(), sx = (e.clientX - p.x) / s, sy = (e.clientY - p.y) / s, dx = turned ? sy : sx, dy = turned ? -sx : sy; setV((o) => ({ ...o, x: Math.min(w - w / o.k, Math.max(0, o.x - dx)), y: Math.min(h - h / o.k, Math.max(0, o.y - dy)) })); }
    p.x = e.clientX; p.y = e.clientY;
  };
  const drop = (e: PointerEvent) => touch.current.delete(e.pointerId);
  return (
    <div className={full ? `fixed z-50 flex flex-col bg-panel ${turned ? 'top-0 left-full h-[100vw] w-[100dvh] origin-top-left rotate-90 p-2 pr-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-top))]' : 'inset-0 pt-[max(0.75rem,env(safe-area-inset-top))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))]'}` : 'relative'} role={full ? 'dialog' : undefined} aria-label={full ? label : undefined}>
      <div className="mb-1 flex items-center justify-end gap-1">
        {full && turned && <b className="mr-auto min-w-0 truncate">{label}</b>}{phone && !full && minWidth ? <span className="mr-auto text-sm text-mute">{t('common.swipe')}</span> : null}
        {v.k > 1 && <button className="btn" onClick={() => setV({ x: 0, y: 0, k: 1 })} aria-label={t('common.reset')}><Icon name="reset" size={16} /></button>}
        {(!phone || full) && <><button className="btn" onClick={() => zoom(1 / 1.4)} aria-label={t('common.zoomOut')} disabled={v.k <= 1}><Icon name="minus" size={16} /></button>
        <button className="btn" onClick={() => zoom(1.4)} aria-label={t('common.zoomIn')}><Icon name="plus" size={16} /></button></>}
        <button className="btn" onClick={() => setFull(!full)}><Icon name={full ? 'close' : 'full'} size={16} />{full ? t('common.close') : t('common.fullView')}</button>
      </div>
      <div className={full ? 'min-h-0 flex-1' : 'noscroll overflow-x-auto'} ref={scrolls}>
        <svg ref={svg} viewBox={`${v.x} ${v.y} ${w / v.k} ${h / v.k}`} role="group" aria-label={label} className={full ? 'h-full w-full' : 'block h-auto w-full'} style={{ touchAction: full || v.k > 1 ? 'none' : 'pan-x pan-y', minWidth: full ? undefined : minWidth, cursor: v.k > 1 ? 'grab' : undefined }}
          onPointerDown={(e) => { if (full || v.k > 1) touch.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); }} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop} onPointerLeave={drop}>{children}</svg>
      </div>
    </div>
  );
}
/** A pipe, cable or belt. The moving pattern follows real flow: no flow, no motion. */
export function Flow({ d, on, rate = 1, tone = 'pipe', width = 6 }: { d: string; on: boolean; rate?: number; tone?: 'pipe' | 'warn' | 'crit' | 'ok' | 'dead'; width?: number }) {
  const c = on ? `var(--${tone})` : 'var(--dead)';
  return <g fill="none" strokeLinejoin="round"><path d={d} stroke={c} strokeWidth={width} opacity={on ? 0.45 : 0.6} strokeDasharray={on ? undefined : '3 5'} />{on && <path d={d} stroke={c} strokeWidth={width * 0.55} className="flow" style={{ ['--t' as string]: `${Math.max(0.35, 1.4 / Math.max(0.15, rate))}s` }} />}</g>;
}
