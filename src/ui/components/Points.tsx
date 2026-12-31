import { scrolls } from '@/ui/scrolls';
import { useState } from 'react';
import type { LoopDef } from '@/engine/core/types';
import { assetName, t } from '@/i18n';
import { CATALOGUE } from '@/seed/catalogue';
import { command, usePoint, useTwin } from '@/store/twin';
import { fmt, pointDefs, pointName, showValue } from '../format';
import { Icon } from '../icons';
import { PHONE, useMedia } from '../media';
import { Why } from './Alarms';
import { Dialog, QualityMark, Seg } from './basic';

/** A live value that can be clicked to trace it from the field device to this screen. */
export function Reading({ id, className = '', plain = false }: { id: string; className?: string; plain?: boolean }) {
  const r = usePoint(id); const [open, setOpen] = useState(false);
  return <>
    <button className={`num cursor-pointer rounded text-left font-semibold underline decoration-line decoration-dotted underline-offset-4 hover:decoration-accent ${className}`} onClick={() => setOpen(true)} title={t('trace.title')}>{showValue(id, r?.v)}{!plain && r && r.q !== 'good' && <> <QualityMark q={r.q} text /></>}</button>
    {open && <Trace id={id} onClose={() => setOpen(false)} />}
  </>;
}
export function Trace({ id, onClose }: { id: string; onClose: () => void }) {
  const r = usePoint(id), d = pointDefs.get(id)!;
  const time = useTwin((s) => s.snap?.time ?? 0), [why, setWhy] = useState(false);
  const ctl = d.controller ? assetName(d.controller) : t('trace.controller');
  const steps = [
    ['device', t('trace.deviceText', { asset: assetName(d.asset) })], ['controller', t('trace.controllerText', { controller: ctl, kind: `${d.kind}, ${t('kind.' + d.kind)}` })],
    ['network', t('trace.networkText')], ['screen', t('trace.screenText', { value: showValue(id, r?.v), quality: t('quality.' + (r?.q ?? 'bad')), source: t('source.' + d.source) })],
  ] as const;
  return <Dialog title={`${t('trace.title')}: ${pointName(id)}`} onClose={onClose}>
    <ol className="space-y-0">{steps.map(([k, text], i) => <li key={k} className="relative flex gap-3 pb-5 last:pb-0">{i < 3 && <span className="absolute top-7 bottom-0 left-3.5 w-0.5 bg-line" />}<span className="z-1 grid size-7 shrink-0 place-items-center rounded-full bg-accent text-sm font-semibold text-accent-ink">{i + 1}</span><div><b>{t('trace.' + k)}</b><p className="text-mute">{text}</p></div></li>)}</ol>
    {r && <p className="num mt-4 border-t border-line pt-3 text-sm text-mute"><span className="font-mono">{id}</span> · {t('common.updated')} {t('common.ago', { n: time - r.at })}</p>}<button className="btn mt-3" onClick={() => setWhy(true)}>{t('why.value')}</button>{why && <Why of={id} onClose={() => setWhy(false)} />}
  </Dialog>;
}
/** A long list is short on a phone until the person asks for all of it. */
export function useShort<T>(list: T[], keep = 6, must?: (x: T) => boolean) {
  const phone = useMedia(PHONE), [all, setAll] = useState(false), cut = phone && list.length > keep + 2;
  return { rows: cut && !all ? list.filter((x, i) => i < keep || must?.(x)) : list, more: cut ? <button className="btn mt-2 w-full" aria-expanded={all} onClick={() => setAll(!all)}>{all ? t('common.showLess') : t('common.showAll', { n: list.length })}<Icon name="down" size={16} className={all ? 'rotate-180' : ''} /></button> : null };
}
export function PointTable({ ids }: { ids: string[] }) {
  const { rows, more } = useShort(ids), names = ids.map((id) => pointName(id));
  return <><div className="overflow-x-auto" ref={scrolls}><table className="w-full text-sm"><thead><tr className="text-mute"><th className="cell font-medium">{t('common.name')}</th><th className="cell font-medium">{t('common.value')}</th><th className="cell font-medium">{t('common.quality')}</th><th className="cell hidden font-medium sm:table-cell">{t('common.source')}</th><th className="cell hidden font-medium md:table-cell">{t('common.point')}</th></tr></thead><tbody>{rows.map((id) => <Row key={id} id={id} twin={names.filter((n) => n === pointName(id)).length > 1} />)}</tbody></table></div>{more}</>;
}
function Row({ id, twin }: { id: string; /** another row has the same name */ twin: boolean }) {
  const r = usePoint(id), d = pointDefs.get(id)!; const many = twin || /\d|^SP-/.test(d.asset) || d.system === 'it' || d.system === 'climate';
  return <tr><td className="cell">{pointName(id, many)}</td><td className="cell whitespace-nowrap"><Reading id={id} plain /></td><td className="cell">{r && <QualityMark q={r.q} text />}</td><td className="cell hidden sm:table-cell">{t('source.' + d.source)}</td><td className="cell hidden font-mono text-xs md:table-cell">{id} <span className="text-mute">{d.kind}</span></td></tr>;
}
const loops = new Map<string, LoopDef>(CATALOGUE.loops.map((l) => [l.id, l]));
export function LoopPanel({ id }: { id: string }) {
  const d = loops.get(id)!, l = useTwin((s) => s.snap?.loops[id]);
  const [sp, setSp] = useState<string | null>(null), [out, setOut] = useState<string | null>(null), [tune, setTune] = useState(false);
  if (!l) return null;
  const digits = d.max <= 20 ? 1 : 0;
  return <div className="rounded-md border border-line p-3">
    <div className="mb-2 flex flex-wrap items-center gap-2"><b className="mr-auto">{t('loop.' + d.name)}</b><Seg label={t('common.auto')} value={l.auto ? 'auto' : 'manual'} options={[{ v: 'auto', text: t('common.auto') }, { v: 'manual', text: t('common.manual') }]} onChange={(v) => void command(id, 'loop.mode', v)} /></div>
    <dl className="num grid grid-cols-3 gap-2 text-sm"><div><dt className="text-mute">{t('common.measured')}</dt><dd><Reading id={d.pv} /></dd></div><div><dt className="text-mute">{t('common.setpoint')}</dt><dd className="font-semibold">{fmt(l.sp, digits)} {d.unit}</dd></div><div><dt className="text-mute">{t('common.output')}</dt><dd className="font-semibold">{fmt(l.out, 0)} %</dd></div></dl>
    <div className="mt-2 flex flex-wrap items-end gap-2">
      {l.auto
        ? <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (sp !== null) void command(id, 'loop.setpoint', Number(sp)); setSp(null); }}><label className="text-sm text-mute">{t('common.setpoint')}, {d.unit}<input className="field num ml-0 block w-24" type="number" step={digits ? 0.1 : 1} min={d.min} max={d.max} value={sp ?? l.sp} onChange={(e) => setSp(e.target.value)} /></label><button className="btn" disabled={sp === null}>{t('common.apply')}</button></form>
        : <label className="flex-1 text-sm text-mute">{t('common.output')}, %<input className="block w-full accent-(--accent)" type="range" min={d.outMin} max={d.outMax} value={out ?? l.out} onChange={(e) => setOut(e.target.value)} onPointerUp={() => { if (out !== null) void command(id, 'loop.output', Number(out)); setOut(null); }} onKeyUp={() => { if (out !== null) void command(id, 'loop.output', Number(out)); setOut(null); }} /></label>}
      <button className="btn ml-auto" aria-expanded={tune} onClick={() => setTune(!tune)}>{t('common.tuning')}</button>
    </div>
    {tune && <form className="mt-2 flex flex-wrap items-end gap-2 border-t border-line pt-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void command(id, 'loop.tune', { kp: Number(f.get('kp')), ti: Number(f.get('ti')) }); }}><label className="text-sm text-mute">{t('common.gain')}<input name="kp" className="field num block w-24" type="number" step="any" defaultValue={l.kp} /></label><label className="text-sm text-mute">{t('common.integral')}<input name="ti" className="field num block w-24" type="number" step="any" defaultValue={l.ti} /></label><button className="btn">{t('common.apply')}</button></form>}
  </div>;
}
export function FaultPanel({ system, only }: { system: string; only?: (type: string) => boolean }) {
  const active = useTwin((s) => s.snap?.faults); const defs = CATALOGUE.faults.filter((f) => f.system === system && (!only || only(f.type)));
  const [sev, setSev] = useState(60), { rows, more } = useShort(defs, 6, (d) => !!active?.some((f) => f.type === d.type && f.target === d.target && !f.hidden));
  return <div className="space-y-2">
    {defs.some((d) => d.severity) && <label className="flex items-center gap-2 text-sm text-mute">{t('common.severity')} <input type="range" min={10} max={100} value={sev} onChange={(e) => setSev(+e.target.value)} className="flex-1 accent-(--accent)" /><span className="num w-10 text-right">{sev}%</span></label>}
    <ul className="grid gap-x-6 grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))]">{rows.map((d) => { const on = active?.find((f) => f.type === d.type && f.target === d.target && !f.hidden); return <li key={d.type + d.target} className="flex items-center gap-2 border-b border-line py-1.5"><span className="min-w-0 flex-1">{t('fault.' + d.type)}<span className="block text-sm text-mute">{assetName(d.target)}</span></span>{on ? <button className="btn border-crit text-crit" onClick={() => void command(on.id, 'fault.clear')}><Icon name="check" size={16} />{t('common.clear')}</button> : <button className="btn" onClick={() => void command(d.target, 'fault.inject', { type: d.type, severity: d.severity ? sev / 100 : 1 })}>{t('common.inject')}</button>}</li>; })}</ul>{more}
  </div>;
}
