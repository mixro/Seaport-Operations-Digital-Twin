import type { ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import type { CallsView } from '@/engine/modules/calls';
import { BERTHS, BREAKWATERS, BUILDINGS, CHANNEL, ROADS, SILOS, TANKS, TURN, YARD } from '@/seed/site';
import { SHIP_TYPES } from '@/seed/ships';
import { t } from '@/i18n';
import { useView } from '@/store/twin';
import { Diagram } from './Diagram';
import { Seg } from './basic';

export const pts = (l: readonly (readonly [number, number])[]) => l.map((p) => `${p[0]},${-p[1]}`).join(' ');
/** Land, water, quays, roads and buildings in site metres. North is up. */
export function PortBase({ x0, y1, w, h }: { x0: number; y1: number; w: number; h: number }) {
  return <><rect x={x0} y={-y1} width={w} height={h} fill="var(--water)" /><rect x={-1450} y={-y1} width={3730} height={y1} fill="var(--sunk)" /><path d={`M${x0} ${-y1}H-1450V-40L${x0} -10ZM2280 ${-y1}H${x0 + w}V-10L2280 -40Z`} fill="var(--line)" />
    <path d={`M${CHANNEL.x - CHANNEL.half} ${h - y1}V${-CHANNEL.innerTo}M${CHANNEL.x + CHANNEL.half} ${h - y1}V${-CHANNEL.innerTo}`} stroke="var(--accent)" strokeWidth="14" strokeDasharray="60 40" fill="none" /><circle cx={TURN.x} cy={-TURN.y} r={TURN.r} fill="none" stroke="var(--accent)" strokeWidth="12" strokeDasharray="60 40" />
    {BREAKWATERS.map((b) => <polyline key={b.id} points={pts(b.line)} fill="none" stroke="var(--mute)" strokeWidth="34" strokeLinejoin="round" />)}{ROADS.map((r, i) => <polyline key={i} points={pts(r.line)} fill="none" stroke="var(--panel)" strokeWidth="16" />)}
    {Array.from({ length: 24 }, (_, i) => { const b = YARD.block(i); return <rect key={i} x={b.x} y={-b.y - 18} width={YARD.length} height={18} fill="var(--c2)" opacity=".75" />; })}{TANKS.map((k) => <circle key={k.id} cx={k.x} cy={-k.y} r={k.r + 6} fill="var(--c4)" />)}{SILOS.map((k) => <circle key={k.id} cx={k.x} cy={-k.y} r={k.r} fill="var(--c8)" />)}{BUILDINGS.map((b) => <rect key={b.id} x={b.x - b.w / 2} y={-b.y - b.d / 2} width={b.w} height={b.d} fill="var(--mute)" />)}
    {BERTHS.map((b) => <line key={b.id} x1={b.x0} x2={b.x1} y1={-b.y + 14} y2={-b.y + 14} stroke="var(--ink)" strokeWidth="24" />)}</>;
}
export const MapShips = ({ real = false }: { real?: boolean }) => { const v = useView<CallsView>('calls'); return <>{v?.ships.map((s) => { const k = SHIP_TYPES[s.kind], l = (real ? k.L : Math.max(150, k.L)) / 2, b = real ? k.B / 2 : Math.max(24, k.B / 2); return <path key={s.id} transform={`translate(${s.x} ${-s.y}) rotate(${(s.psi * 180) / Math.PI})`} d={`M0 ${-l}L${b} ${-l * 0.6}V${l}H${-b}V${-l * 0.6}Z`} fill="var(--ink)" stroke="var(--panel)" strokeWidth={real ? 4 : 10} />; })}</>; };
/** A part of the port as a drawing that can be zoomed. Children use site metres with y turned around. */
export function PortMap({ x0, y1, w, h, label, children, minWidth = 640 }: { x0: number; y1: number; w: number; h: number; label: string; children: ReactNode; minWidth?: number }) {
  return <Diagram w={w} h={h} label={label} minWidth={minWidth}><g transform={`translate(${-x0} ${y1})`}><PortBase x0={x0} y1={y1} w={w} h={h} /><MapShips real />{children}</g></Diagram>;
}
/** Arrow that shows where the wind goes to. */
export function WindArrow({ x, y, from, speed }: { x: number; y: number; from: number; speed: string }) {
  return <g transform={`translate(${x} ${y})`}><circle r="70" fill="var(--panel)" stroke="var(--line)" strokeWidth="4" /><path transform={`rotate(${from + 180})`} d="M0 -56L20 -14H8V50H-8V-14H-20Z" fill="var(--accent)" /><text y="112" textAnchor="middle" fontSize="38" fill="var(--ink)">{speed}</text></g>;
}
/** Parts of one long page. The choice is in the address, so a link can lead to a part. */
export function useTab<T extends string>(list: readonly T[]): [T, (v: T) => void] { const [q, set] = useSearchParams(), v = q.get('tab') as T; return [list.includes(v) ? v : list[0]!, (x) => set(x === list[0] ? {} : { tab: x }, { replace: true })]; }
export const Tabs = <T extends string>({ list, prefix, value, onChange }: { list: readonly T[]; prefix: string; value: T; onChange: (v: T) => void }) => <div className="mb-3" data-tabs=""><Seg row={list.length > 5} label={t(prefix + 's')} value={value} onChange={onChange} options={list.map((v) => ({ v, text: t(`${prefix}.${v}`) }))} /></div>;
