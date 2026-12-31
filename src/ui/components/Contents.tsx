import { useState } from 'react';
import { t } from '@/i18n';
import { usePrefs } from '@/store/prefs';
import { Icon } from '../icons';
import { Dialog } from './basic';

interface Part { id: string; key: string; title: string }
const parts = (): Part[] => [...document.querySelectorAll<HTMLElement>('#main section[data-key]')].map((e) => ({ id: e.id, key: e.dataset.key!, title: e.querySelector('h2')?.textContent ?? '' }));

/** On a phone a page is long. This button in the fixed bar lists its sections and goes to one. */
export function Contents() {
  const [list, setList] = useState<Part[] | null>(null), closed = usePrefs((s) => s.closed), toggle = usePrefs((s) => s.toggle), closeAll = usePrefs((s) => s.closeAll);
  const go = (p: Part) => { if (closed[p.key]) toggle(p.key); setList(null); requestAnimationFrame(() => { const e = document.getElementById(p.id); e?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); e?.querySelector('button')?.focus({ preventScroll: true }); }); };
  const all = (v: boolean) => { closeAll(list!.map((p) => p.key), v); setList(null); };
  return <>
    <button className="btn w-11 shrink-0 px-0" aria-label={t('bar.contents')} title={t('bar.contents')} onClick={() => setList(parts())}><Icon name="list" size={18} /></button>
    {list && <Dialog title={t('bar.contents')} onClose={() => setList(null)}>
      {list.length ? <><ul className="-mx-2 -mt-2">{list.map((p, i) => <li key={p.key + i}><button className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-md px-2 text-left hover:bg-sunk" onClick={() => go(p)}><span className="num w-5 text-right text-sm text-mute">{i + 1}</span><span className="min-w-0 flex-1">{p.title}</span><Icon name="right" size={16} className="text-mute" /></button></li>)}</ul>
        <div className="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-3">{([[true, 'collapseAll', 'fold'], [false, 'expandAll', 'unfold']] as const).map(([v, k, icon]) => <button key={k} className="btn" onClick={() => all(v)}><Icon name={icon} size={16} />{t('common.' + k)}</button>)}</div></> : <p className="text-mute">{t('bar.noContents')}</p>}
    </Dialog>}
  </>;
}
