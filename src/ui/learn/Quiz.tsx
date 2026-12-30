import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { COUNTS, t } from '@/i18n/learn';
import { QUIZ, SYSTEMS, type SystemId } from '@/seed/learn';
import { mix } from '@/learn/score';
import { lessonOf, startLesson, useBook } from '@/store/learn';
import { Section } from '../components/basic';
import { Note, Options, Para } from './parts';

/** Six questions of the system, and up to three of any system that were wrong before. */
export function draw(of: string, wrong: string[], turn: number): string[] {
  const all = (s: string) => Array.from({ length: COUNTS[s] ?? 0 }, (_, i) => `${s}.${i}`), order = (l: string[], k: string) => mix(l.length, k + turn).map((i) => l[i]!); if (of === 'mixed') { const w = order(wrong, 'w').slice(0, 6), rest = order(SYSTEMS.flatMap(all).filter((q) => !w.includes(q)), 'm').slice(0, 10 - w.length); return order([...w, ...rest], 'o'); }
  const own = order(all(of), of).slice(0, QUIZ.ask), back = order(wrong.filter((w) => !own.includes(w) && COUNTS[w.split('.')[0]!]), 'b').slice(0, 3); return order([...own, ...back], 'o');
}
export function QuizTab() {
  const [q, set] = useSearchParams(), of = q.get('of') ?? '', on = of === 'mixed' || (SYSTEMS as readonly string[]).includes(of), book = useBook((s) => s.book), [turn, setTurn] = useState(0);
  if (on) return <Run key={of + turn} of={of} turn={turn + Object.values(book.quiz).reduce((a, v) => a + v.n, 0)} again={() => setTurn(turn + 1)} />;
  return <><Section id="mixed" title={t('learn.mixed')} hint={t('learn.mixedHint')} span={4}><p className="num mb-2">{t('learn.openWrong', { n: book.wrong.length })}</p><button className="btn btn-on" onClick={() => set({ tab: 'quiz', of: 'mixed' })}>{t('learn.start')}</button></Section>
    <Section id="systems" title={t('learn.quizzes')} span={8}><ul className="grid gap-1.5 sm:grid-cols-2">{SYSTEMS.map((s) => <li key={s}><button className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-md border border-line px-3 text-left hover:bg-sunk" onClick={() => set({ tab: 'quiz', of: s })}><span className="flex-1">{t('page.' + s)}</span><span className={`num text-sm ${book.quiz[s] ? (book.quiz[s]!.best >= QUIZ.pass ? 'text-ok' : 'text-warn') : 'text-mute'}`}>{book.quiz[s] ? `${Math.round(book.quiz[s]!.best * 100)} %` : t('learn.new')}</span></button></li>)}</ul></Section></>;
}
function Run({ of, turn, again }: { of: string; turn: number; again: () => void }) {
  const mark = useBook((s) => s.mark), [wrongThen] = useState(() => useBook.getState().book.wrong), [n] = useState(turn), list = useMemo(() => draw(of, wrongThen, n), [of, wrongThen, n]), [at, setAt] = useState(0), [pick, setPick] = useState<number | null>(null), [right, setRight] = useState<string[]>([]), nav = useNavigate(), [, set] = useSearchParams(), id = list[at], title = of === 'mixed' ? t('learn.mixed') : t('learn.quizOf', { name: t('page.' + of) });
  const choose = (i: number) => { setPick(i); const ok = i === 0; if (ok) setRight([...right, id!]); mark((b) => ({ wrong: ok ? b.wrong.filter((w) => w !== id) : b.wrong.includes(id!) ? b.wrong : [...b.wrong, id!] })); };
  const next = () => { if (at + 1 === list.length && of !== 'mixed') { const own = list.filter((q) => q.startsWith(of + '.')), v = own.filter((q) => right.includes(q)).length / own.length; mark((b) => ({ quiz: { ...b.quiz, [of]: { best: Math.max(v, b.quiz[of]?.best ?? 0), last: v, n: (b.quiz[of]?.n ?? 0) + 1 } } })); } setAt(at + 1); setPick(null); };
  if (!id) { const share = right.length / list.length; return <Section id="quiz" title={title} span={8}><p className="num text-2xl font-semibold">{right.length} / {list.length}</p><Note good={share >= QUIZ.pass}>{t(share === 1 ? 'learn.quizAll' : share >= QUIZ.pass ? 'learn.quizGood' : 'learn.quizLow')}</Note><div className="mt-3 flex flex-wrap gap-1.5"><button className="btn btn-on" onClick={again}>{t('learn.again')}</button>{of !== 'mixed' && <button className="btn" onClick={() => void startLesson(lessonOf(of as SystemId))}>{t('learn.startLesson')}</button>}<button className="btn" onClick={() => set({ tab: 'quiz' })}>{t('learn.otherQuiz')}</button><button className="btn" onClick={() => void nav('/learning?tab=progress')}>{t('learn.tab.progress')}</button></div></Section>; }
  const base = 'quiz.' + id; return <Section id="quiz" title={title} span={8} tools={<button className="btn" onClick={() => set({ tab: 'quiz' })}>{t('learn.otherQuiz')}</button>}><p className="num text-sm text-mute">{t('learn.question', { n: at + 1, all: list.length })}{wrongThen.includes(id) ? ` · ${t('learn.wasWrong')}` : ''}{of !== id.split('.')[0] ? ` · ${t('page.' + id.split('.')[0])}` : ''}</p><Para tone="text-lg font-semibold !mt-1">{t(base + '.q')}</Para><Options base={base + '.a'} pick={pick} onPick={choose} />{pick !== null && <><Note good={pick === 0}><b>{t(pick === 0 ? 'learn.right' : 'learn.wrong')}.</b> {t(base + '.w')}</Note><button className="btn btn-on mt-3" autoFocus onClick={next}>{t(at + 1 === list.length ? 'learn.finish' : 'common.next')}</button></>}</Section>;
}
