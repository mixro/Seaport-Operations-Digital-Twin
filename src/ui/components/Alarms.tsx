import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import type { SimEvent } from '@/engine/core/types';
import { assetName, t } from '@/i18n';
import { alarmRows, type AlarmRow } from '@/store/status';
import { command, useTwin, whyOf } from '@/store/twin';
import { useLocked } from '@/store/learn';
import { ASSETS } from '@/seed/assets';
import { eventText, hhmm } from '../format';
import { Dialog } from './basic';

const SHAPE = ['', '◆', '▲', '■', '●'], TONE = ['', 'text-crit', 'text-warn', 'text-accent', 'text-mute'];
const PLACE: Record<string, string> = { SEA: '/weather', PORT: '/', CHANNEL: '/channel', PWR: '/power', 'SS-M': '/power' };
export const Priority = ({ p, text = true }: { p: number; text?: boolean }) => <span className={`${TONE[p]} font-semibold whitespace-nowrap`}><span aria-hidden="true">{SHAPE[p]}</span>{text ? ` ${t('alarm.priority.' + p)}` : <span className="sr-only">{t('alarm.priority.' + p)}</span>}</span>;

export function AlarmList({ system, short = false, max = 99, filter = '' }: { system?: string; short?: boolean; max?: number; filter?: string }) {
  const snap = useTwin((s) => s.snap); const [open, setOpen] = useState<string | null>(null), [why, setWhy] = useState<number | null>(null);
  if (!snap) return null;
  const f = filter.toLowerCase();
  const rows = alarmRows(snap).filter((r) => (!system || r.def.system === system) && (!f || (r.code + t(`alarms.${r.code}.name`) + assetName(r.def.asset)).toLowerCase().includes(f)));
  const tops = rows.filter((r) => !r.root || !rows.some((x) => x.code === r.root)).slice(0, max);
  if (!rows.length) return <p className="py-3 text-mute">{t('overview.noAlarms')}</p>;
  const line = (r: AlarmRow, child = false) => (
    <li key={r.code} className={`py-2 ${child ? 'ml-6 border-l-2 border-line pl-3' : ''}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Priority p={r.def.priority} text={!short} />
        <button className="min-w-40 flex-1 cursor-pointer rounded text-left" aria-expanded={open === r.code} onClick={() => setOpen(open === r.code ? null : r.code)}>
          <span className={r.st.active && !r.st.acked ? 'font-semibold' : ''}>{t(`alarms.${r.code}.name`)}</span>
          <span className="num block text-sm text-mute"><span className="mr-1.5 rounded border border-line px-1 text-xs">{t('source.simulated')}</span>{assetName(r.def.asset)}, {r.shelved ? t('alarm.shelved', { time: hhmm(r.st.shelvedUntil) }) : r.st.active ? t('alarm.since', { time: hhmm(r.st.since) }) : t('alarm.cleared')}</span>
        </button>
        <span className="flex gap-1.5"><button className="btn" onClick={() => setWhy(r.st.event)}>{t('common.why')}</button>{!r.st.acked && <button className="btn" onClick={() => void command(r.code, 'alarm.ack')}>{t('common.ack')}</button>}</span>
      </div>
      {open === r.code && <div className="mt-2 space-y-2 rounded-md bg-sunk p-3 text-sm">
        <p><b>{t('alarm.meaning')}.</b> {t(`alarms.${r.code}.meaning`)}</p><p><b>{t('alarm.check')}.</b> {t(`alarms.${r.code}.check`)}</p><p className="text-mute">{t('alarm.affects')}: {t('system.' + r.def.system)} · <span className="font-mono text-xs">{r.code}</span></p>
        <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); void command(r.code, 'alarm.comment', String(new FormData(e.currentTarget).get('c'))); }}><input name="c" className="field min-w-0 flex-1" defaultValue={r.st.comment} aria-label={t('common.comment')} placeholder={t('common.comment')} /><button className="btn">{t('common.save')}</button><button type="button" className="btn" onClick={() => void command(r.code, 'alarm.shelve', r.shelved ? 0 : 1800)}>{r.shelved ? t('common.unshelve') : `${t('common.shelve')} 30 min`}</button></form>
      </div>}
      {!child && rows.some((x) => x.root === r.code) && <ul>{rows.filter((x) => x.root === r.code).map((x) => line(x, true))}</ul>}
    </li>
  );
  return <><ul className="divide-y divide-line">{tops.map((r) => line(r))}</ul>{why !== null && <Why id={why} onClose={() => setWhy(null)} />}</>;
}
export function chainOf(events: SimEvent[], id: number): SimEvent[] {
  const m = new Map(events.map((e) => [e.id, e])); const out: SimEvent[] = [];
  let e = m.get(id);
  while (e && out.length < 12) { out.push(e); e = e.cause ? m.get(e.cause) : undefined; }
  return out;
}
/** The chain of causes of an event, or of the present value of a reading. Locked while a hidden fault is still to be found. */
export function Why({ id, of, onClose }: { id?: number; /** a reading or a machine */ of?: string; onClose: () => void }) {
  const locked = useLocked(), [found, setFound] = useState<SimEvent[] | null>(null); useEffect(() => { if (of && !locked) void whyOf(of).then(setFound); }, [of, locked]);
  const events = useTwin((s) => s.events); const chain = useMemo(() => (of ? found ?? [] : chainOf(events, id ?? 0)), [events, id, of, found]);
  if (locked) return <Dialog title={t('why.title')} onClose={onClose}><p>{t('why.locked')}</p></Dialog>;
  return <Dialog title={t('why.title')} onClose={onClose}>
    {chain.length > 1 && <p className="mb-3 text-mute">{t('why.chain')}</p>}
    <ol>{chain.map((e, i) => <li key={e.id} className="relative flex gap-3 pb-4"><span className="num w-11 shrink-0 text-sm text-mute">{hhmm(e.at)}</span><span className={`relative z-1 mt-1.5 size-3 shrink-0 rounded-full ${i === chain.length - 1 ? 'bg-accent' : 'border-2 border-accent bg-panel'}`} />{i < chain.length - 1 && <span className="absolute top-4 bottom-0 left-[3.8rem] w-0.5 bg-line" />}<div><b className="font-medium">{eventText(e)}</b><div className="text-sm text-mute">{e.asset in PLACE || ASSETS.has(e.asset) ? <Link className="underline underline-offset-4" to={PLACE[e.asset] ?? `/port3d?select=${e.asset}`} onClick={onClose}>{assetName(e.asset)}</Link> : assetName(e.asset)}</div></div></li>)}</ol>
    <p className="text-sm text-mute">{chain.length > 1 ? t('why.root') : t('why.none')}</p>
  </Dialog>;
}
