import { t } from '@/i18n';
import { PRESETS } from '@/engine/modules/environment';
import { portStatus } from '@/store/status';
import { command, useNum, useTwin, useView } from '@/store/twin';
import { Bar, Grid, Page, Section, Seg } from '../components/basic';
import { Aids } from '../components/Aids';
import { AlarmList } from '../components/Alarms';
import { Diagram } from '../components/Diagram';
import { FaultPanel, PointTable, Reading } from '../components/Points';
import { fmt, hhmm } from '../format';

interface V { preset: (typeof PRESETS)[number]; cloud: number; rising: boolean; hw: { at: number; level: number }; lw: { at: number; level: number }; forecast: { t: number; wind: number; rain: number; tide: number }[] }
export default function WeatherPage() {
  const v = useView<V>('weather')!; const snap = useTwin((s) => s.snap)!;
  return <Page id="weather" title={t('page.weather')}>
    <Grid>
      <Section id="now" title={t('weather.title')} span={7}><Now v={v} /></Section>
      <Section id="set" title={t('weather.choose')} span={5} hint={t('weather.chooseHint')}><Seg label={t('weather.choose')} value={v.preset} onChange={(p) => void command('SEA', 'weather.preset', p)} options={PRESETS.map((p) => ({ v: p, text: t('weather.' + p) }))} /></Section>
      <Section id="limits" title={t('weather.limits')} span={5} hint={t('weather.limitsHint')}><ul className="space-y-3">{portStatus(snap).limits.map((l) => <li key={l.key}><div className="num mb-1 flex gap-2 text-sm"><span className="flex-1">{t('limit.' + l.key)}</span><b>{fmt(l.now, l.limit > 100 ? 0 : 1)}</b><span className="text-mute">/ {fmt(l.limit, l.limit > 100 ? 0 : 1)} {l.unit}</span></div><Bar f={l.used} /></li>)}</ul></Section>
      <Section id="forecast" title={t('weather.forecast')} span={7} hint={t('weather.forecastHint')}><Forecast v={v} /></Section>
      <Section id="points" title={t('weather.points')} span={12}><PointTable ids={['ENV.TIDE', 'ENV.WIND', 'ENV.GUST', 'ENV.WDIR', 'ENV.VIS', 'ENV.RAIN', 'ENV.HS', 'ENV.HSIN', 'ENV.TEMP', 'ENV.CURRENT', 'AID.DARK', 'AID.OFF', 'AID.BATT']} /></Section>
      <Section id="aids" title={t('aids.title')} span={7} hint={t('aids.hint')}><Aids /></Section>
      <Section id="alarms" title={t('overview.alarms')} span={5}><AlarmList system="sea" /></Section>
      <Section id="faults" title={t('aids.faults')} span={5}><FaultPanel system="sea" /></Section>
    </Grid>
  </Page>;
}
function Now({ v }: { v: V }) {
  const tide = useNum('ENV.TIDE'), wind = useNum('ENV.WIND'), dir = useNum('ENV.WDIR'), hs = useNum('ENV.HS'), cur = useNum('ENV.CURRENT');
  const y = (z: number) => 210 - z * 26; // metres above chart datum
  const amp = Math.min(16, hs * 6), wave = Array.from({ length: 23 }, (_, i) => `${i ? 'S' : 'M'}${i * 20 - 10} ${y(tide) + (i % 2 ? amp : -amp) * (i ? 1 : 0)} ${i * 20} ${y(tide)}`).join('');
  return <div className="grid gap-4 sm:grid-cols-[1.6fr_1fr]">
    <Diagram w={420} h={250} label={t('weather.tide')}>
      <path d={`${wave}L430 250L-10 250Z`} fill="var(--water)" stroke="var(--pipe)" strokeWidth="2" />
      <path d="M330 90h100v170h-100z" fill="var(--sunk)" stroke="var(--dead)" />{[0, 1, 2, 3, 4].map((m) => <g key={m}><path d={`M318 ${y(m)}h12`} stroke="var(--ink)" /><text x="314" y={y(m) + 4} textAnchor="end" fontSize="13" fill="var(--ink)">{m}</text></g>)}
      <path d={`M0 ${y(0)}H330`} stroke="var(--ink)" strokeDasharray="4 4" opacity=".6" /><text x="8" y={y(0) + 16} fontSize="13" fill="var(--ink)">{t('weather.datum')}</text>
      {([['hw', v.hw], ['lw', v.lw]] as const).map(([k, x]) => <g key={k}><path d={`M150 ${y(x.level)}H290`} stroke="var(--c2)" strokeWidth="1.5" strokeDasharray="7 4" /><text x="150" y={y(x.level) - 5} fontSize="13" fill="var(--ink)">{t('bar.' + k)} {hhmm(x.at)}, {fmt(x.level, 1)} m</text></g>)}
      <g transform="translate(66 56)"><circle r="42" fill="var(--panel)" stroke="var(--line)" strokeWidth="2" />{['N', 'E', 'S', 'W'].map((c, i) => <text key={c} x={Math.sin((i * Math.PI) / 2) * 33} y={-Math.cos((i * Math.PI) / 2) * 33 + 4} textAnchor="middle" fontSize="12" fill="var(--mute)">{c}</text>)}<g transform={`rotate(${dir + 180})`}><path d={`M0 ${10 + wind * 0.5}V-18M-6 -10L0 -20L6 -10`} fill="none" stroke="var(--accent)" strokeWidth={2 + Math.min(4, wind / 6)} strokeLinecap="round" strokeLinejoin="round" /></g></g>
      {Math.abs(cur) > 0.05 && <path d={cur > 0 ? 'M40 236h70m-10 -6l10 6l-10 6' : 'M110 236h-70m10 -6l-10 6l10 6'} fill="none" stroke="var(--ink)" strokeWidth="2" />}
    </Diagram>
    <dl className="grid grid-cols-2 content-start gap-3 sm:grid-cols-1">{(['ENV.WIND', 'ENV.GUST', 'ENV.VIS', 'ENV.HS', 'ENV.RAIN'] as const).map((id) => <div key={id}><dt className="text-sm text-mute">{t('point.' + { 'ENV.WIND': 'wind', 'ENV.GUST': 'gust', 'ENV.VIS': 'vis', 'ENV.HS': 'hs', 'ENV.RAIN': 'rain' }[id])}</dt><dd className="text-lg"><Reading id={id} /></dd></div>)}</dl>
  </div>;
}
export function Forecast({ v }: { v: V }) {
  const f = v.forecast, W = 640, x = (i: number) => 40 + (i / 24) * 590, yw = (w: number) => 105 - (w / 28) * 95, yt = (z: number) => 205 - (z / 4) * 80;
  return <svg viewBox={`0 0 ${W} 232`} className="w-full" role="img" aria-label={t('weather.forecast')}>
    {[0, 10, 20].map((w) => <g key={w}><path d={`M40 ${yw(w)}H630`} stroke="var(--line)" /><text x="34" y={yw(w) + 4} textAnchor="end" fontSize="12" fill="var(--mute)">{w}</text></g>)}<path d={`M40 ${yw(18)}H630`} stroke="var(--crit)" strokeDasharray="6 4" /><text x="626" y={yw(18) - 4} textAnchor="end" fontSize="12" fill="var(--crit)">{t('limit.craneWind')} 18 m/s</text>
    <text x="44" y="12" fontSize="12" fill="var(--mute)">{t('bar.wind')}, m/s</text><text x="44" y="124" fontSize="12" fill="var(--mute)">{t('bar.tide')}, m</text>
    {f.map((p, i) => p.rain > 0.5 && <rect key={i} x={x(i) - 10} y={105 - p.rain} width="20" height={p.rain} fill="var(--pipe)" opacity=".35" />)}
    <path d={f.map((p, i) => `${i ? 'L' : 'M'}${x(i)} ${yw(p.wind)}`).join('')} fill="none" stroke="var(--c1)" strokeWidth="2.2" />
    {[0, 2, 4].map((z) => <g key={z}><path d={`M40 ${yt(z)}H630`} stroke="var(--line)" /><text x="34" y={yt(z) + 4} textAnchor="end" fontSize="12" fill="var(--mute)">{z}</text></g>)}
    <path d={f.map((p, i) => `${i ? 'L' : 'M'}${x(i)} ${yt(p.tide)}`).join('')} fill="none" stroke="var(--c2)" strokeWidth="2.2" strokeDasharray="7 4" />
    {f.map((p, i) => i % 4 === 0 && <text key={i} x={x(i)} y="226" textAnchor={i === 24 ? 'end' : 'middle'} fontSize="12" fill="var(--mute)">{hhmm(p.t)}</text>)}
  </svg>;
}
