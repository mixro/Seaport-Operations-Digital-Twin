import { scrolls } from '@/ui/scrolls';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { assetName, t } from '@/i18n/learn';
import { CATALOGUE } from '@/seed/catalogue';
import { HUNTS, LESSONS, SHIFTS, SYSTEMS, type SystemId } from '@/seed/learn';
import { SCENARIOS } from '@/seed/scenarios';
import { decode, encode } from '@/learn/code';
import { emptyBook, skill, weak, type Book } from '@/learn/score';
import { lessonOf, startHunt, startLesson, startShift, useBook, type Secret } from '@/store/learn';
import { usePrefs } from '@/store/prefs';
import { useResults, type Kept } from '@/store/results';
import { begin, useRun } from '@/store/run';
import { say } from '@/store/twin';
import { Section } from '../components/basic';
import { download } from '../download';

export interface ResultFile { format: 'meridian-results'; version: 1; id: string; name: string; at: number; book: Book; hands: Kept[] }
export const resultFile = (): ResultFile => { const b = useBook.getState(); return { format: 'meridian-results', version: 1, id: b.id, name: b.name, at: Math.floor(Date.now() / 1000), book: b.book, hands: useResults.getState().list }; };
/** Reads a result file from a student. Unknown or broken parts are left out, because anybody can change such a file. */
export function readResult(text: string): ResultFile | null {
  try { const v = JSON.parse(text) as Partial<ResultFile>; if (v?.format !== 'meridian-results' || v.version !== 1 || !v.book || typeof v.book !== 'object') return null; const b = emptyBook(), o = v.book as unknown as Record<string, unknown>; for (const k of Object.keys(b) as (keyof Book)[]) { const q = o[k]; if (q && typeof q === 'object' && Array.isArray(q) === Array.isArray(b[k])) (b as unknown as Record<string, unknown>)[k] = q; } b.labs = b.labs.filter((l) => typeof l === 'string'); b.wrong = b.wrong.filter((l) => typeof l === 'string'); return { format: 'meridian-results', version: 1, id: String(v.id ?? '').slice(0, 20), name: String(v.name ?? '').slice(0, 80), at: Number(v.at) || 0, book: b, hands: Array.isArray(v.hands) ? v.hands : [] }; } catch { return null; }
}
const mean = (l: number[]) => (l.length ? Math.round(l.reduce((a, v) => a + v, 0) / l.length) : null), num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
export function rowOf(r: ResultFile) { const b = r.book; return { name: r.name || r.id, lessons: LESSONS.filter((l) => b.lessons[l.id]).length, quiz: mean(Object.values(b.quiz).map((q) => num(q?.best) * 100)), hunts: Object.keys(b.hunts).length, hunt: mean(Object.values(b.hunts).map((q) => num(q?.best))), shift: mean(Object.values(b.shifts).map((q) => num(q?.best))), hands: r.hands.length, skill: mean(SYSTEMS.map((s) => skill(b, s))) ?? 0, weak: weak(b).map((s) => t('page.' + s)).join(', ') }; }
export type Row = ReturnType<typeof rowOf>;
/** A text that begins with = + - or @ could run as a formula in a spreadsheet, so it gets a quote in front. */
export const csvCell = (v: unknown) => { const s = String(v ?? ''), q = /^[=+\-@\t\r]/.test(s) && Number.isNaN(Number(s)) ? "'" + s : s; return /[",\n]/.test(q) ? `"${q.replace(/"/g, '""')}"` : q; };
const COLS = ['name', 'lessons', 'quiz', 'hunts', 'hunt', 'shift', 'hands', 'skill', 'weak'] as const;
export const classCsv = (rows: Row[]) => [COLS.map((c) => csvCell(t('learn.col.' + c))), ...rows.map((r) => COLS.map((c) => csvCell(r[c])))].map((l) => l.join(',')).join('\r\n') + '\r\n';

/** Starts what a code describes. */
export async function runCode(text: string, nav: (to: string) => void): Promise<boolean> {
  const v = decode(text), seed = Math.max(1, Math.min(999999, Math.round(num(v?.s)) || 2027)), id = String(v?.id ?? '');
  if (v?.k === 'hunt' && HUNTS.some((h) => h.id === id)) { void startHunt(id); return true; } if (v?.k === 'shift' && SHIFTS.some((h) => h.id === id)) { void startShift(id, seed); return true; } if (v?.k === 'lesson' && LESSONS.some((h) => h.id === id)) { void startLesson(lessonOf(id)); return true; }
  if (v?.k === 'scenario' && SCENARIOS.some((h) => h.id === id)) { useRun.setState({ setup: { id, seed, hand: true }, guided: false, secret: true }); void begin(); nav('/simulation?tab=run'); return true; }
  if (v?.k === 'secret' && CATALOGUE.faults.some((f) => f.type === v.f && f.target === v.t)) { const s: Secret = { type: String(v.f), target: String(v.t), at: Math.max(0, Math.min(600, num(v.m))), severity: Math.max(0.05, Math.min(1, num(v.p) || 0.8)), seed }; void startHunt('secret', seed, s); nav('/'); return true; }
  say('learn.badCode', undefined, true); return false;
}
const KINDS = ['secret', 'hunt', 'shift', 'scenario', 'lesson'] as const;
export function Teacher() {
  const nav = useNavigate(), big = usePrefs((s) => s.big), setP = usePrefs((s) => s.set), [kind, setKind] = useState<(typeof KINDS)[number]>('secret'), [seed, setSeed] = useState(2027), [id, setId] = useState(''), [sys, setSys] = useState('water'), [fault, setFault] = useState(''), [mins, setMins] = useState(60), [sev, setSev] = useState(80), [files, setFiles] = useState<ResultFile[]>([]), [bad, setBad] = useState(0);
  const systems = [...new Set(CATALOGUE.faults.map((f) => f.system))].sort((a, b) => t('system.' + a).localeCompare(t('system.' + b))), faults = CATALOGUE.faults.filter((f) => f.system === sys), f = faults.find((q) => q.type + '|' + q.target === fault) ?? faults[0]!;
  const items: Record<string, [string, string][]> = { hunt: HUNTS.map((h) => [h.id, `${t('learn.huntLevel.' + h.level)}: ${t(`hunt.${h.id}.t`)}`]), shift: SHIFTS.map((h) => [h.id, t(`shift.${h.id}.t`)]), scenario: SCENARIOS.map((h) => [h.id, t(`scn.${h.id}.t`)]), lesson: LESSONS.map((h) => [h.id, t(`lesson.${h.id}.t`)]) }, list = items[kind] ?? [], item = list.some(([k]) => k === id) ? id : list[0]?.[0];
  const code = encode(kind === 'secret' ? { k: 'secret', f: f.type, t: f.target, m: mins, p: sev / 100, s: seed } : { k: kind, id: item, s: seed }), rows = files.map(rowOf), field = 'field mt-0.5 block w-full', seeded = kind === 'secret' || kind === 'shift' || kind === 'scenario';
  const open = async (l: FileList | null) => { const got = await Promise.all([...(l ?? [])].slice(0, 200).map(async (q) => (q.size < 5e6 ? readResult(await q.text()) : null))), ok = got.filter((q): q is ResultFile => !!q); setBad(got.length - ok.length); setFiles((o) => [...o.filter((a) => !ok.some((b) => b.id === a.id)), ...ok]); };
  return <>
    <Section id="make" title={t('learn.makeCode')} hint={t('learn.makeHint')} span={5}><label className="block text-sm text-mute">{t('learn.kindOf')}<select className={field} value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>{KINDS.map((k) => <option key={k} value={k}>{t('learn.code.' + k)}</option>)}</select></label>
      {kind === 'secret' ? <div className="mt-2 grid gap-2 sm:grid-cols-2"><label className="text-sm text-mute">{t('sim.system')}<select className={field} value={sys} onChange={(e) => { setSys(e.target.value); setFault(''); }}>{systems.map((s) => <option key={s} value={s}>{t('system.' + s)}</option>)}</select></label><label className="text-sm text-mute">{t('learn.fault')}<select className={field} value={f.type + '|' + f.target} onChange={(e) => setFault(e.target.value)}>{faults.map((q) => <option key={q.type + q.target} value={q.type + '|' + q.target}>{t('fault.' + q.type)}, {assetName(q.target)}</option>)}</select></label><label className="text-sm text-mute">{t('learn.callAfter')}<input type="number" min={5} max={600} className={field + ' num'} value={mins} onChange={(e) => setMins(Math.max(0, Math.min(600, +e.target.value)))} /></label><label className="text-sm text-mute">{t('common.severity')}, %<input type="number" min={10} max={100} className={field + ' num'} value={sev} onChange={(e) => setSev(Math.max(10, Math.min(100, +e.target.value)))} /></label></div>
        : <label className="mt-2 block text-sm text-mute">{t('learn.which')}<select className={field} value={item} onChange={(e) => setId(e.target.value)}>{list.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>}
      {seeded && <label className="mt-2 block text-sm text-mute">{t('learn.seed')}<input type="number" min={1} max={999999} className={field + ' num'} value={seed} onChange={(e) => setSeed(Math.max(1, Math.min(999999, Math.round(+e.target.value) || 1)))} /></label>}
      <p className="mt-3 text-sm text-mute">{t('learn.codeIs')}</p><code id="code" className="mt-1 block rounded bg-sunk px-2 py-1.5 break-all select-all">{code}</code><div className="mt-2 flex flex-wrap gap-1.5"><button className="btn" onClick={() => void navigator.clipboard?.writeText(code).then(() => say('learn.copied'), () => say('learn.noCopy', undefined, true))}>{t('learn.copy')}</button><button className="btn btn-on" onClick={() => void runCode(code, (to) => void nav(to))}>{t(kind === 'secret' ? 'learn.hideHere' : 'learn.startHere')}</button></div></Section>
    <Section id="class" title={t('learn.class')} hint={t('learn.classHint')} span={7} tools={rows.length > 0 && <button className="btn" onClick={() => download('class-results.csv', '\uFEFF' + classCsv(rows))}>CSV</button>}><label className="btn cursor-pointer focus-within:outline-2 focus-within:outline-accent"><input type="file" multiple accept=".json,application/json" className="sr-only" onChange={(e) => { void open(e.target.files); e.target.value = ''; }} />{t('learn.openFiles')}</label>{bad > 0 && <p className="mt-2 text-warn" role="alert">{t('learn.badFiles', { n: bad })}</p>}
      {rows.length ? <><div className="mt-3 overflow-x-auto" ref={scrolls}><table className="num w-full text-sm"><thead><tr className="text-mute">{COLS.map((c) => <th key={c} className="cell font-medium">{t('learn.col.' + c)}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={files[i]!.id + i}>{COLS.map((c) => <td key={c} className="cell">{r[c] === null ? '–' : r[c]}{(c === 'quiz' || c === 'hunt' || c === 'shift' || c === 'skill') && r[c] !== null ? ' %' : ''}</td>)}</tr>)}</tbody></table></div>
        <h3 className="mt-4 font-semibold">{t('learn.classMap')}</h3><ul className="mt-1 grid gap-x-6 sm:grid-cols-2">{SYSTEMS.map((s: SystemId) => { const v = mean(files.map((q) => skill(q.book, s))) ?? 0; return <li key={s} className="flex items-center gap-2 border-b border-line py-1 text-sm"><span className="flex-1">{t('page.' + s)}</span><span className="h-2 w-24 overflow-hidden rounded-full bg-sunk ring-1 ring-line"><span className="block h-full bg-accent" style={{ width: v + '%' }} /></span><b className="num w-10 text-right">{v} %</b></li>; })}</ul></> : <p className="mt-3 text-mute">{t('learn.noFiles')}</p>}</Section>
    <Section id="show" title={t('learn.present')} hint={t('learn.presentHint')} span={12}><button className={`btn ${big ? 'btn-on' : ''}`} aria-pressed={big} onClick={() => setP({ big: !big })}>{t(big ? 'learn.presentOff' : 'learn.presentOn')}</button></Section></>;
}
