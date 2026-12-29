import { useNavigate } from 'react-router';
import { t } from '@/i18n/learn';
import { LAB_OF, LIVE, type LabId, type SystemId } from '@/seed/learn';
import { lessonOf, startLesson } from '@/store/learn';
import { LevelSwitch, Rich, useRank } from './Rich';
import { Live } from './parts';

/** One system in three levels: the text, the readings and the formula change, the port stays the same. */
export default function Know({ id }: { id: SystemId }) {
  const rank = useRank(), nav = useNavigate(), labs = (Object.keys(LAB_OF) as LabId[]).filter((l) => LAB_OF[l] === id), ids = LIVE[id].slice(0, [2, 4, 6][rank]);
  return <div className="grid gap-x-8 gap-y-3 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]"><div><LevelSwitch /><p className="mt-3 max-w-prose"><Rich text={t(`know.${id}.b`)} /></p>{rank > 0 && <p className="mt-2 max-w-prose"><Rich text={t(`know.${id}.t`)} /></p>}{rank > 1 && <><p className="mt-2 max-w-prose"><Rich text={t(`know.${id}.e`)} /></p><p className="num mt-2 rounded-md bg-sunk px-3 py-2 font-mono text-sm">{t(`know.${id}.f`)}</p></>}</div>
    <div><Live ids={ids} /><div className="mt-3 flex flex-wrap gap-1.5"><button className="btn" onClick={() => void startLesson(lessonOf(id))}>{t('learn.startLesson')}</button><button className="btn" onClick={() => void nav(`/learning?tab=quiz&of=${id}`)}>{t('learn.toQuiz')}</button>{labs.map((l) => <button key={l} className="btn" onClick={() => void nav(`/learning?tab=labs&lab=${l}`)}>{t(`lab.${l}.t`)}</button>)}</div></div></div>;
}
