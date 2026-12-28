import { useState } from 'react';
import { t } from '@/i18n';
import { command, useTwin } from '@/store/twin';
import { AlarmList, Why } from '../components/Alarms';
import { Grid, Page, Section } from '../components/basic';
import { eventText, hhmm } from '../format';
import { download } from '../download';

export default function AlarmsPage() {
  const [q, setQ] = useState(''), [why, setWhy] = useState<number | null>(null), [text, setText] = useState('');
  const events = useTwin((s) => s.events);
  const list = events.filter((e) => !text || eventText(e).toLowerCase().includes(text.toLowerCase())).slice(-200).reverse();
  return <Page id="alarms" title={t('page.alarms')} tools={<button className="btn" onClick={() => void command('*', 'alarm.ack')}>{t('common.ackAll')}</button>}>
    <Grid>
      <Section id="active" title={t('overview.alarms')} span={7} tools={<input className="field w-40" placeholder={t('alarm.filter')} aria-label={t('alarm.filter')} value={q} onChange={(e) => setQ(e.target.value)} />}><AlarmList filter={q} /></Section>
      <Section id="log" title={t('alarm.log')} span={5} tools={<button className="btn" onClick={() => download('events.csv', 'id,time,type,asset,cause,text\n' + events.map((e) => [e.id, new Date(e.at * 1000).toISOString(), e.type, e.asset, e.cause ?? '', `"${eventText(e).replaceAll('"', '""')}"`].join(',')).join('\n'))}>{t('common.csv')}</button>}>
        <input className="field mb-2 w-full" placeholder={t('alarm.filter')} aria-label={t('alarm.log') + ', ' + t('alarm.filter')} value={text} onChange={(e) => setText(e.target.value)} />
        <ul className="max-h-[60vh] divide-y divide-line overflow-y-auto" tabIndex={0}>{list.map((e) => <li key={e.id} className="flex items-start gap-3 py-1.5 text-sm"><span className="num text-mute">{hhmm(e.at)}</span><span className="min-w-0 flex-1">{eventText(e)}</span>{e.cause !== undefined && <button className="btn min-h-7 px-2" onClick={() => setWhy(e.id)}>{t('common.why')}</button>}</li>)}</ul>
      </Section>
    </Grid>
    {why !== null && <Why id={why} onClose={() => setWhy(null)} />}
  </Page>;
}
