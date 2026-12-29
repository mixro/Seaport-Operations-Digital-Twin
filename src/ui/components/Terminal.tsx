import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import type { Box, YardView } from '@/engine/modules/yard';
import { assetName, t } from '@/i18n';
import { boxNumber, SHIPPING_LINES } from '@/seed/lines';
import { YARD } from '@/seed/site';
import { useScene, type Mode } from '@/store/scene';
import { findBoxes, useView } from '@/store/twin';
import type { BoxFilter } from '@/source/TwinSource';
import { fmt } from '../format';

export const useYard = () => useView<YardView>('yard')!;
export const numberOf = (b: { id: number; line: number }) => boxNumber(b.id, b.line);
/** A place in words. The detail is block.bay.row.tier in the yard, and the name of the carrier elsewhere. */
export function placeText(kind: string, detail: string): string {
  if (kind === 'yard') { const [k, bay, row, tier] = detail.split('.').map(Number) as [number, number, number, number]; return t('yard.place.yard', { block: YARD.block(k).id, bay: bay + 1, row: row + 1, tier: tier + 1 }); }
  if (kind === 'gone') return t('yard.place.gone', { d: t('yard.by.' + detail) }); if (kind === 'inspection') return t('yard.place.inspection'); return t('yard.place.' + kind, { d: assetName(detail) });
}
export const boxPlace = (b: Box, v?: YardView) => { const p = b.at; return p[0] === 'yard' ? placeText('yard', p.slice(1).join('.')) : placeText(p[0], p[0] === 'ship' ? (v?.ships.find((w) => w.call === p[1])?.ship ?? p[1]) : p[1]); };
/** Everything in the papers of one container. */
export const boxFacts = (b: Box, v?: YardView): [string, string | null, string?][] => [
  [t('scene.box.size'), t('scene.box.feet', { n: b.size })], [t('scene.box.type'), t('scene.box.' + b.type)], [t('yard.dg'), b.cls ? t('yard.class', { n: b.cls }) : null], [t('scene.box.flow'), t('scene.box.flows.' + b.flow)], [t('yard.goes'), t('yard.by.' + b.by)], [t('scene.box.weight'), `${fmt(b.weight, 1)} t`], [t('gate.vgm'), b.flow === 'import' ? null : t(b.vgm ? 'common.yes' : 'common.no'), b.vgm ? '' : 'text-warn'],
  [t('gate.customs'), b.flow === 'import' ? t('gate.' + { ok: 'released', wait: 'waitP', hold: 'hold', select: 'inspect', seen: 'released' }[b.cus]) : null], [t('yard.set'), b.set === undefined ? null : `${fmt(b.set, 1)} °C`], [t('yard.now'), b.temp === undefined ? null : `${fmt(b.temp, 1)} °C`, b.hot ? 'text-crit' : ''], [t('scene.box.line'), SHIPPING_LINES[b.line]!.name], [t('scene.box.place'), boxPlace(b, v)],
];
export function See({ id, mode = 'follow', text, at }: { id: string; mode?: Mode; text?: string; /** look at this place instead, from that far away */ at?: [number, number, number] }) {
  const nav = useNavigate(), set = useScene((s) => s.set); return <button className="btn" onClick={() => { set({ selected: at ? null : id }); void nav(at ? `/port3d?cam=${[at[0] + at[2] * 0.5, at[1] - at[2] * 0.8, at[2] * 0.5 + 8, at[0], at[1], 8].map(Math.round).join(',')}` : `/port3d?mode=${mode}&place=${id}&select=${id}`); }}>{text ?? t('yard.see')}</button>;
}
/** Containers from the engine, asked for again every few seconds while the page is open. */
export function useBoxList(f: BoxFilter | null, every = 3000): Box[] | null {
  const key = JSON.stringify(f), [list, setList] = useState<{ key: string; boxes: Box[] } | null>(null);
  useEffect(() => { const q = JSON.parse(key) as BoxFilter | null; if (!q) return; let live = true, timer = 0; const go = () => void findBoxes(q).then((boxes) => { if (!live) return; setList({ key, boxes }); timer = window.setTimeout(go, every); }); go(); return () => { live = false; clearTimeout(timer); }; }, [key, every]);
  return list?.key === key ? list.boxes : null;
}
/** A number that is sent only after the person stops changing it. */
export function Dial({ label, value, min, max, step = 1, unit = '', send }: { label: string; value: number; min: number; max: number; step?: number; unit?: string; send: (n: number) => void }) {
  const [own, setOwn] = useState<number | null>(null); const v = own ?? value, done = () => { if (own !== null) { send(own); setOwn(null); } };
  return <label className="block text-sm"><span className="flex justify-between gap-2"><span>{label}</span><b className="num">{fmt(v)}{unit}</b></span><input type="range" className="h-9 w-full accent-(--accent)" min={min} max={max} step={step} value={v} onChange={(e) => setOwn(+e.target.value)} onPointerUp={done} onKeyUp={done} onBlur={done} /></label>;
}
export const Tile = ({ k, v, sub, tone = '' }: { k: string; v: string; sub?: string; tone?: string }) => <div className="min-w-0 rounded-md bg-sunk px-3 py-2"><p className="text-sm text-mute">{k}</p><p className={`num text-lg font-semibold ${tone}`}>{v}</p>{sub && <p className="num text-sm text-mute">{sub}</p>}</div>;
