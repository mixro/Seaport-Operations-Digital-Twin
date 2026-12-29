import type { PlanState } from '@/engine/modules/plan';
import { t } from '@/i18n';
import { PLAN, WAVE } from '@/seed/safety';
import { command, useNum, useTwin, useView } from '@/store/twin';
import { AlarmList } from '../../components/Alarms';
import { Bar, Grid, Section } from '../../components/basic';
import { FaultPanel, PointTable } from '../../components/Points';
import { Tile } from '../../components/Terminal';
import { TrendChart } from '../../components/TrendChart';
import { fmt, hhmm, span, when } from '../../format';
import { AutoMode } from '../FirePage';
import { Forecast } from '../WeatherPage';

type V = Pick<PlanState, 'auto' | 'state' | 'due' | 'wind' | 'items' | 'hit' | 'checked' | 'peak' | 'last' | 'wave'> & { ready: number };
export function StormTab() {
  const v = useView<V>('plan')!, weather = useView<Parameters<typeof Forecast>[0]['v']>('weather')!, now = useTwin((s) => s.snap!.time), gust = useNum('ENV.GUST'), tide = useNum('ENV.TIDE'), w = v.wave, busy = v.state === 'prepare' || v.state === 'storm', left = v.due - now;
  return <Grid>
    <Section id="plan" title={t('fr.plan')} span={7} hint={t('fr.planHint')}><div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4"><Tile k={t('fr.state')} v={t('plan.' + v.state)} tone={busy ? 'text-crit' : ''} /><Tile k={t('fr.due')} v={!v.due || v.state === 'after' ? '–' : left > 0 ? span(left) : t('fr.ago')} sub={v.due && left > 0 && v.state !== 'after' ? when(v.due) : ''} /><Tile k={t('fr.forecast')} v={v.wind ? `${v.wind} m/s` : '–'} sub={`${t('point.gust')}: ${fmt(gust)} m/s`} /><Tile k={t('fr.ready')} v={`${fmt(v.ready * 100)} %`} /></div>
      <AutoMode on={v.auto} target="PLAN" action="plan.auto" label={t('fr.plan')} />
      <ol className="space-y-2">{PLAN.map((p) => { const q = v.items[p.id]; return <li key={p.id} className="rounded-md border border-line px-3 py-2"><div className="flex flex-wrap items-center gap-x-3 gap-y-1"><span aria-hidden="true" className={q.f >= 1 ? 'text-ok' : 'text-mute'}>{q.f >= 1 ? '✓' : '○'}</span><span className="min-w-0 flex-1 basis-32 sm:flex sm:justify-between sm:gap-3"><b className="font-medium">{t('plan.item.' + p.id)}</b><span className="num block text-sm text-mute">{t('fr.before', { h: p.h })}, {p.min} min</span></span><button className={`btn min-h-8 ${q.want ? 'btn-on' : ''}`} disabled={!busy} onClick={() => void command('PLAN-' + p.id.toUpperCase(), 'plan.item', !q.want)}>{t(q.want ? 'fr.stop' : 'fr.start')}</button></div>{q.f > 0 && q.f < 1 && <div className="mt-2"><Bar f={q.f} tone="ok" /></div>}</li>; })}</ol>
      {v.state === 'after' && <div className="space-y-2">{v.checked ? <Bar f={v.checked} tone="ok" /> : <button className="btn" onClick={() => void command('PLAN', 'plan.inspect')}>{t('fr.inspect')}</button>}</div>}<p className="text-sm text-mute">{t('fr.hint2')}</p></div></Section>
    <Section id="wave" title={t('fr.wave')} span={5} hint={t('fr.waveHint')}><div className="space-y-3">{w.state === 'none' ? <p className="rounded-md bg-sunk px-3 py-3">{t('fr.noWave')}</p> : <p className={`rounded-md px-3 py-3 font-semibold ${w.state === 'clear' ? 'bg-sunk' : 'bg-crit-soft text-crit'}`}>{w.state === 'warned' ? t('fr.inMin', { n: Math.max(0, Math.round((w.due - now) / 60)) }) : t(w.state === 'waves' ? 'fr.waves' : 'plan.clear')}</p>}
      <Sea tide={tide - w.h} h={w.h} /><p className="num text-sm">{t('fr.level')}: <b>{fmt(tide, 2)} m</b>{w.top > 0 && <>, {t('fr.top').toLowerCase()}: <b>{fmt(w.top, 1)} m</b></>}</p>
      <ol className="space-y-2">{WAVE.need.map((k) => <li key={k}><div className="flex items-center gap-2"><span aria-hidden="true" className={(w.done[k] ?? 0) >= 1 ? 'text-ok' : 'text-mute'}>{(w.done[k] ?? 0) >= 1 ? '✓' : '○'}</span><span className="min-w-0 flex-1">{t('plan.need.' + k)}</span><button className={`btn min-h-8 ${w.want[k] ? 'btn-on' : ''}`} disabled={w.state !== 'warned' || !!w.want[k]} onClick={() => void command('PLAN', 'plan.wave', k)}>{t('fr.start')}</button></div>{(w.done[k] ?? 0) > 0 && (w.done[k] ?? 0) < 1 && <Bar f={w.done[k]!} tone="ok" />}</li>)}</ol></div></Section>
    <Section id="damage" title={t('fr.damage')} span={5}>{v.hit.length ? <ul className="num space-y-1">{v.hit.map((h) => <li key={h.what} className="flex justify-between"><span>{t('plan.hit.' + h.what)}</span><b className="text-crit">{h.n}</b></li>)}</ul> : <p className="text-mute">{t('fr.noDamage')}</p>}{v.last && <p className="num mt-3 text-sm">{t('fr.lastStorm', { v: v.last.peak, r: Math.round(v.last.ready * 100), n: v.last.hit.reduce((a, h) => a + h.n, 0) })} ({hhmm(v.last.at)})</p>}</Section>
    <Section id="alarms" title={t('fr.alarms')} span={7}><AlarmList system="fire" /></Section>
    <Section id="faults" title={t('fr.faults')} span={5}><FaultPanel system="fire" only={(f) => f === 'wave.warn'} /></Section>
    <Section id="forecast" title={t('weather.forecast')} span={7}><Forecast v={weather} /></Section>
    <Section id="trend" title={t('fr.trendStorm')} span={12}><TrendChart ids={['ENV.GUST', 'ENV.TIDE', 'PLAN.READY', 'PLAN.HIT']} hours={24} height={120} /></Section>
    <Section id="points" title={t('fr.points')} span={12}><PointTable ids={['PLAN.STATE', 'PLAN.READY', 'PLAN.HIT', 'PLAN.WAVE', 'ENV.GUST', 'ENV.TIDE', 'ENV.HS']} /></Section>
  </Grid>;
}
/** Quay in section: where the sea stands now and where it would stand without the wave. */
function Sea({ tide, h }: { tide: number; h: number }) {
  const y = (z: number) => 96 - z * 13, now = tide + h; return <svg viewBox="0 0 400 130" className="w-full" role="img" aria-label={`${t('fr.level')} ${fmt(now, 1)} m`}><rect x="0" y={y(now)} width={now > 5 ? 400 : 250} height={130 - y(now)} fill="var(--water)" /><path d={`M250 ${y(5)}H400V130H250Z`} fill="var(--c8)" opacity=".8" />{now > 5 && <rect x="250" y={y(now)} width="150" height={y(5) - y(now)} fill="var(--pipe)" opacity=".5" />}<path d={`M0 ${y(tide)}H250`} stroke="var(--ink)" strokeDasharray="5 5" /><path d={`M0 ${y(now)}H${now > 5 ? 400 : 250}`} stroke="var(--pipe)" strokeWidth="3" /><path d={`M150 ${y(now) - 6}H232L224 ${y(now) + 14}H158Z`} fill="var(--ink)" /><path d={`M300 ${y(5)}V${y(5) - 26}H350V${y(5)}`} fill="var(--mute)" />{[0, 2.5, 5].map((z) => <text key={z} x="4" y={y(z) + 4} fontSize="11" fill="var(--ink)">{z} m</text>)}</svg>;
}
