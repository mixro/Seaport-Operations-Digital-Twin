import { Fragment, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { GLOSSARY, t } from '@/i18n/learn';
import { usePrefs } from '@/store/prefs';
import { LEVELS, type Level } from '@/seed/learn';
import { Dialog, Seg } from '../components/basic';
import { show3d } from './go';

const WORDS = Object.entries(GLOSSARY).flatMap(([id, g]) => g.m.split(',').map((w) => [w, id] as const)).sort((a, b) => b[0].length - a[0].length), ID = new Map(WORDS.map(([w, id]) => [w.toLowerCase(), id]));
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), RE = new RegExp(`(?<![\\p{L}\\d])(${WORDS.map(([w]) => esc(w)).join('|')})(?![\\p{L}\\d])`, 'giu');
/** Abbreviations must be written in capitals, so that "it" or "ups" in a sentence is not one of them. */
const fits = (w: string) => { const g = GLOSSARY[ID.get(w.toLowerCase())!]!; return g.m.split(',').some((m) => (m === m.toUpperCase() ? m === w : m.toLowerCase() === w.toLowerCase())); };
/** Splits a text at the first use of each word that the glossary explains. */
export function split(text: string): (string | { id: string; w: string })[] { const out: (string | { id: string; w: string })[] = [], seen = new Set<string>(); let at = 0; for (const m of text.matchAll(RE)) { const w = m[0], id = ID.get(w.toLowerCase())!; if (seen.has(id) || !fits(w)) continue; seen.add(id); if (m.index > at) out.push(text.slice(at, m.index)); out.push({ id, w }); at = m.index + w.length; } if (at < text.length) out.push(text.slice(at)); return out; }
/** Text with pop-up help for technical words. */
export function Rich({ text, className = '' }: { text: string; className?: string }) {
  const parts = useMemo(() => split(text), [text]), [open, setOpen] = useState<string | null>(null);
  return <span className={className}>{parts.map((p, i) => (typeof p === 'string' ? <Fragment key={i}>{p}</Fragment> : <button key={i} className="cursor-help underline decoration-accent decoration-dotted underline-offset-4" onClick={() => setOpen(p.id)}>{p.w}</button>))}{open && <Word id={open} onClose={() => setOpen(null)} />}</span>;
}
export function useWord() { const nav = useNavigate(); return (id: string) => { const l = GLOSSARY[id]!.l; if (l.startsWith('3d:')) show3d(nav, l.slice(3)); else void nav(l); }; }
export function Word({ id, onClose }: { id: string; onClose: () => void }) {
  const g = GLOSSARY[id]!, go = useWord(); return <Dialog title={t(`glos.${id}.t`)} onClose={onClose}><p>{t(`glos.${id}.d`)}</p><p className="mt-3 text-sm text-mute">{t('learn.kind.' + g.k)}</p><button className="btn mt-3" onClick={() => { onClose(); go(id); }}>{t(g.l.startsWith('3d:') ? 'learn.see3d' : g.l.includes('lab=') ? 'learn.openLab' : 'learn.openPage')}</button></Dialog>;
}
export const LevelSwitch = () => { const v = usePrefs((s) => s.level), set = usePrefs((s) => s.set); return <Seg label={t('learn.level')} value={v} onChange={(level: Level) => set({ level })} options={LEVELS.map((l) => ({ v: l, text: t('learn.lv.' + l) }))} />; };
export const useRank = () => LEVELS.indexOf(usePrefs((s) => s.level));
