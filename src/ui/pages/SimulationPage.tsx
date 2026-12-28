import { useState } from 'react';
import { assetName, t } from '@/i18n';
import { command, control, startRun, useTwin } from '@/store/twin';
import { Grid, Page, Section } from '../components/basic';
import { FaultPanel } from '../components/Points';
import { hhmm, span } from '../format';

export default function SimulationPage() {
  const snap = useTwin((s) => s.snap)!; const [seed, setSeed] = useState(''), [keep, setKeep] = useState(true);
  const back = [300, 1800, 7200, 21600].filter((s) => snap.time - s >= snap.history.from);
  const shown = snap.faults.filter((f) => !f.hidden);
  return <Page id="simulation" title={t('sim.title')}>
    <Grid>
      <Section id="run" title={t('sim.run')} span={6} hint={t('sim.seedHint')}><form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); void startRun({ seed: Number(seed || snap.seed) }); }}><label className="text-sm text-mute">{t('sim.seed')}<input className="field num block w-32" type="number" min={1} max={999999} value={seed || snap.seed} onChange={(e) => setSeed(e.target.value)} /></label><button className="btn btn-on">{t('sim.start')}</button></form></Section>
      <Section id="rewind" title={t('sim.rewind')} span={6} hint={t('sim.rewindHint')}><div className="flex flex-wrap gap-1.5">{back.map((s) => <button key={s} className="btn" onClick={() => void control({ rewind: { to: snap.time - s, keep } })}>{t('sim.back', { n: span(s) })}</button>)}{!back.length && <span className="text-mute">{t('trends.wait')}</span>}</div><label className="mt-3 flex min-h-9 items-center gap-2"><input type="checkbox" className="size-4 accent-(--accent)" checked={keep} onChange={(e) => setKeep(e.target.checked)} />{t('sim.keep')}</label></Section>
      <Section id="active" title={t('sim.active')} span={6} tools={shown.length > 0 && <button className="btn" onClick={() => void command('*', 'fault.clear')}>{t('common.clearAll')}</button>}>{shown.length ? <ul className="divide-y divide-line">{shown.map((f) => <li key={f.id} className="flex items-center gap-2 py-2"><span className="flex-1">{t('fault.' + f.type)}<span className="num block text-sm text-mute">{assetName(f.target)}, {t('sim.at', { time: hhmm(f.at) })}</span></span><button className="btn" onClick={() => void command(f.id, 'fault.clear')}>{t('common.clear')}</button></li>)}</ul> : <p className="text-mute">{t('sim.none')}</p>}</Section>
      <Section id="faults" title={t('sim.faults')} span={6}><FaultPanel system="water" /><p className="mt-3 text-sm text-mute">{t('sim.more')}</p></Section>
    </Grid>
  </Page>;
}
