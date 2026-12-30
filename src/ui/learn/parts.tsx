import { useMemo, type ReactNode } from 'react';
import { t, has } from '@/i18n/learn';
import { mix } from '@/learn/score';
import { useTwin } from '@/store/twin';
import { pointName, showValue } from '../format';
import { Icon } from '../icons';
import { Rich } from './Rich';

/** Answers in a mixed order. The first text is always the right one. */
export function Options({ base, n, pick, onPick, shown = pick !== null, label }: { base: string; n?: number; pick: number | null; onPick: (i: number) => void; /** show which one is right */ shown?: boolean; label?: string }) {
  const count = n ?? [0, 1, 2, 3, 4, 5].filter((i) => has(`${base}.${i}`)).length, order = useMemo(() => mix(count, base), [count, base]);
  return <div role="group" aria-label={label ?? t('learn.answers')} className="mt-2 grid gap-1.5">{order.map((i) => { const right = shown && i === 0, bad = shown && pick === i && i !== 0; return <button key={i} disabled={shown} aria-pressed={pick === i} onClick={() => onPick(i)} className={`flex min-h-10 cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-left disabled:cursor-default ${right ? 'border-ok bg-ok/10' : bad ? 'border-crit bg-crit-soft' : pick === i ? 'border-accent bg-accent-soft' : 'border-line bg-panel hover:bg-sunk'}`}><span className="w-4 shrink-0">{right ? <Icon name="check" size={16} className="text-ok" /> : bad ? <Icon name="close" size={16} className="text-crit" /> : <span className={`block size-3 rounded-full border-2 ${pick === i ? 'border-accent bg-accent' : 'border-mute'}`} />}</span><span>{t(`${base}.${i}`)}{shown && (right || bad) && <span className="sr-only"> ({t(right ? 'learn.right' : 'learn.wrong')})</span>}</span></button>; })}</div>;
}
/** Live readings, with the value before when there is one. */
export function Live({ ids, before = {} }: { ids: string[]; before?: Record<string, string> }) {
  const pts = useTwin((s) => s.snap?.points), many = ids.length > 1 && new Set(ids.map((i) => i.split('.')[0])).size > 1, old = ids.some((i) => i in before);
  return <table className="num mt-2 w-full text-sm">{old && <thead><tr className="text-mute"><th className="cell pl-0 font-normal">{t('learn.live')}</th><th className="cell text-right font-normal">{t('learn.before')}</th><th className="cell pr-0 text-right font-normal">{t('learn.now')}</th></tr></thead>}<tbody>{ids.map((i) => <tr key={i}><td className="cell pl-0">{pointName(i, many)}</td>{old && <td className="cell text-right text-mute">{before[i]}</td>}<td className="cell pr-0 text-right font-semibold">{showValue(i, pts?.[i]?.v)}</td></tr>)}</tbody></table>;
}
export const Para = ({ children, tone = '' }: { children: string; tone?: string }) => <p className={`mt-2 ${tone}`}><Rich text={children} /></p>;
export const Note = ({ good, children }: { good?: boolean; children: ReactNode }) => <div role="status" className={`mt-3 rounded-md border-l-4 bg-sunk px-3 py-2 ${good === undefined ? 'border-accent' : good ? 'border-ok' : 'border-warn'}`}>{children}</div>;
export const Meter = ({ v, label }: { v: number; label: string }) => <div className="flex items-center gap-2"><div className="h-2 flex-1 overflow-hidden rounded-full bg-sunk ring-1 ring-line" role="img" aria-label={`${label}: ${v} %`}><div className="h-full rounded-full bg-accent" style={{ width: `${v}%` }} /></div><span className="num w-11 text-right text-sm">{v} %</span></div>;
