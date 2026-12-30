import { useEffect, useState } from 'react';
import { assetName, t } from '@/i18n';
import { CATALOGUE } from '@/seed/catalogue';
import { command, control, useTwin } from '@/store/twin';
import { Grid, Page, Section } from '../components/basic';
import { FaultPanel } from '../components/Points';
import { Tabs, useTab } from '../components/PortMap';
import { hhmm, span } from '../format';
import { Choose } from '../sim/Choose';
import { Live } from '../sim/Live';
import { Result } from '../sim/Result';

const TABS = ['choose', 'run', 'result', 'free'] as const;
export default function SimulationPage() {
  const [tab, set] = useTab(TABS); useEffect(() => { document.getElementById('main')?.scrollTo(0, 0); }, [tab]); return <Page id="simulation" title={t('sim.title')}><Tabs list={TABS} prefix="sim.tab" value={tab} onChange={set} />{tab === 'choose' ? <Choose /> : tab === 'run' ? <Live /> : tab === 'result' ? <Result /> : <Free />}</Page>;
}
/** Faults and rewind without a scenario, for the port that runs now. */
const SYSTEMS = [...new Set(CATALOGUE.faults.map((f) => f.system))].sort((a, b) => t('system.' + a).localeCompare(t('system.' + b)));
function Free() {
  const snap = useTwin((s) => s.snap)!, [keep, setKeep] = useState(true), [system, setSystem] = useState('water'), back = [300, 1800, 7200, 21600, 86400].filter((s) => snap.time - s >= snap.history.from), shown = snap.faults.filter((f) => !f.hidden);
  return <Grid>
    <Section id="faults" title={t('sim.faultsT')} span={7}><label className="mb-3 block text-sm text-mute">{t('sim.system')}<select className="field mt-0.5 block w-full max-w-sm" value={system} onChange={(e) => setSystem(e.target.value)}>{SYSTEMS.map((s) => <option key={s} value={s}>{t('system.' + s)}</option>)}</select></label><FaultPanel system={system} /></Section>
    <div className="grid gap-3 lg:col-span-5"><Section id="active" title={t('sim.active')} span={12} tools={shown.length > 0 && <button className="btn" onClick={() => void command('*', 'fault.clear')}>{t('common.clearAll')}</button>}>{shown.length ? <ul className="divide-y divide-line">{shown.map((f) => <li key={f.id} className="flex items-center gap-2 py-2"><span className="flex-1">{t('fault.' + f.type)}<span className="num block text-sm text-mute">{assetName(f.target)}, {t('sim.at', { time: hhmm(f.at) })}</span></span><button className="btn" onClick={() => void command(f.id, 'fault.clear')}>{t('common.clear')}</button></li>)}</ul> : <p className="text-mute">{t('sim.none')}</p>}</Section>
      <Section id="rewind" title={t('sim.rewind')} span={12} hint={t('sim.rewindHint')}><div className="flex flex-wrap gap-1.5">{back.map((s) => <button key={s} className="btn" onClick={() => void control({ rewind: { to: snap.time - s, keep } })}>{t('sim.back', { n: span(s) })}</button>)}{!back.length && <span className="text-mute">{t('trends.wait')}</span>}</div><label className="mt-3 flex min-h-9 items-center gap-2"><input type="checkbox" className="size-4 accent-(--accent)" checked={keep} onChange={(e) => setKeep(e.target.checked)} />{t('sim.keep')}</label></Section></div>
  </Grid>;
}
