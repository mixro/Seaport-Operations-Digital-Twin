import { scrolls } from '@/ui/scrolls';
import type { AidsView } from '@/engine/modules/aids';
import { t } from '@/i18n';
import { BUOYS } from '@/seed/site';
import { command, useView } from '@/store/twin';
import { Seg } from './basic';
import { useCalls } from './Ships';

export function Aids() {
  const a = useView<AidsView>('aids')!, region = useCalls().region; const dot = { red: 'var(--crit)', green: 'var(--ok)', white: 'var(--panel)', yellow: '#d9a400' };
  return <div className="space-y-3"><div className="flex flex-wrap items-center gap-x-4 gap-y-2"><Seg label={t('aids.region')} value={region} onChange={(v) => void command('SEA', 'calls.region', v)} options={(['A', 'B'] as const).map((v) => ({ v, text: t('aids.' + v) }))} /><p className="min-w-60 flex-1 text-sm text-mute">{t('aids.regionHint')}</p></div>
    <div className="max-h-96 overflow-auto" ref={scrolls}><table className="num w-full text-sm"><thead><tr className="text-mute">{['name', 'type', 'light', 'battery', 'off'].map((k) => <th key={k} className={`cell sticky top-0 bg-panel font-medium ${k === 'type' ? 'max-sm:hidden' : ''}`}>{t('aids.' + k)}</th>)}</tr></thead><tbody>{BUOYS.map((b) => { const s = a.list.find((x) => x.id === b.id)!, l = b.light, c = region === 'B' ? (l.color === 'red' ? 'green' : l.color === 'green' ? 'red' : l.color) : l.color, off = Math.hypot(s.dx, s.dy), n = l.long ? l.flashes === 1 ? 'lfl' : 'cfl' : 'fl'; return <tr key={b.id}><td className="cell font-medium">{b.id.replace(/^[RG](?=\d)/, '')}</td><td className="cell max-sm:hidden">{t('aids.types.' + b.type)}</td><td className="cell"><span className="mr-1.5 inline-block size-3 rounded-full border border-ink align-[-1px]" style={{ background: s.lit ? dot[c] : 'var(--ink)' }} />{s.lit ? t('aids.' + n, { c: t('aids.colors.' + c), n: l.flashes, s: l.period }) : <b className="text-crit">{t('aids.dark')}</b>}</td><td className="cell">{s.battery} %</td><td className={`cell ${off > 25 ? 'font-semibold text-crit' : ''}`}>{Math.round(off)} m</td></tr>; })}</tbody></table></div></div>;
}
