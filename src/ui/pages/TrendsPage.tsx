import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { assetName, t } from '@/i18n';
import { CATALOGUE } from '@/seed/catalogue';
import { say, trend, useTwin } from '@/store/twin';
import { Grid, Page, Section, Seg } from '../components/basic';
import { TrendChart } from '../components/TrendChart';
import { download } from '../download';
import { pointName } from '../format';

export const TREND_SETS: Record<string, string[]> = { weather: ['ENV.TIDE', 'ENV.GUST', 'ENV.VIS', 'ENV.HS'], water: ['WTR.LEVEL', 'WTR.PRESS', 'WTR.IN', 'WTR.OUT', 'WTR.SPEED'] };
const list = CATALOGUE.points.filter((p) => p.trend);
export default function TrendsPage() {
  const [sp, setSp] = useSearchParams(); const [hours, setHours] = useState('6'), [q, setQ] = useState('');
  const raw = sp.get('p'); const ids = (raw === null ? TREND_SETS.weather! : raw.split(',')).filter((x) => list.some((p) => p.id === x));
  const time = useTwin((s) => s.snap?.time ?? 0);
  const put = (n: string[]) => { if (n.length > 8) { say('trends.max', undefined, true); return; } setSp({ p: n.join(',') }, { replace: true }); };
  const csv = async () => { const d = await trend(ids, time - +hours * 3600, time); download('trend.csv', ['time', ...ids].join(',') + '\n' + d.t.map((x, i) => [new Date(x * 1000).toISOString(), ...ids.map((id) => d.v[id]![i])].join(',')).join('\n')); };
  return <Page id="trends" title={t('page.trends')} tools={<button className="btn" disabled={!ids.length} onClick={() => void csv()}>{t('common.csv')}</button>}>
    <Grid>
      <Section id="chart" title={t('page.trends')} span={8} tools={<Seg label={t('common.time')} value={hours} onChange={setHours} options={['2', '6', '24', '72'].map((v) => ({ v, text: `${v} h` }))} />}>{ids.length ? <TrendChart ids={ids} hours={+hours} height={200} /> : <p className="py-6 text-mute">{t('trends.none')}</p>}</Section>
      <Section id="pick" title={t('trends.choose')} span={4}>
        <p className="mb-1 text-sm text-mute">{t('trends.sets')}</p><div className="mb-3 flex flex-wrap gap-1.5">{Object.keys(TREND_SETS).map((k) => <button key={k} className="btn" onClick={() => put(TREND_SETS[k]!)}>{t('trends.' + k)}</button>)}</div>
        <input className="field mb-2 w-full" placeholder={t('common.search')} aria-label={t('common.search')} value={q} onChange={(e) => setQ(e.target.value)} />
        <ul className="max-h-96 overflow-y-auto" tabIndex={0}>{list.filter((p) => (pointName(p.id, true) + p.id).toLowerCase().includes(q.toLowerCase())).slice(0, 150).map((p) => <li key={p.id}><label className="flex min-h-9 cursor-pointer items-center gap-2 rounded px-1 hover:bg-sunk"><input type="checkbox" className="size-4 accent-(--accent)" checked={ids.includes(p.id)} onChange={(e) => put(e.target.checked ? [...ids, p.id] : ids.filter((x) => x !== p.id))} /><span className="min-w-0 flex-1 text-sm">{pointName(p.id)}<span className="text-mute">, {assetName(p.asset)}</span></span></label></li>)}</ul>
      </Section>
    </Grid>
  </Page>;
}
