import type { SavedSession } from '@/engine/core/recorder';
import type { Role } from '@/engine/core/types';
import { has, t } from '@/i18n';
import { ROLES } from '@/seed/catalogue';
import { usePrefs } from '@/store/prefs';
import { loadRun, saveRun, say, useTwin } from '@/store/twin';
import { Grid, Page, Section, Seg, SoundSwitch } from '../components/basic';
import { InstallState } from '../components/Install';
import { Facts } from '../components/Ships';
import { download } from '../download';
import { fmt, when } from '../format';
import { VERSION } from '../nav';

/** Commands by the page where they are used. */
const PAGE: Record<string, string> = { alarm: 'alarms', loop: 'clim.loops', fault: 'clim.faults', roro: 'cruise', cargo: 'bulk', services: 'services', drains: 'water', spill: 'fire', dredge: 'channel', plan: 'fire', safety: 'fire', climate: 'water', lifts: 'lft.title', upkeep: 'assets', nature: 'fire' };

export default function AdminPage() {
  const p = usePrefs(), snap = useTwin((s) => s.snap)!, events = useTwin((s) => s.events), may = ROLES[p.role], groups = [...new Set(may.map((m) => m.split('.')[0]!))];
  const open = async (f?: File) => { if (!f) return; try { await loadRun(JSON.parse(await f.text()) as SavedSession); say('admin.loaded'); } catch { say('admin.badFile', undefined, true); } };
  return <Page id="admin" title={t('admin.title')}>
    <Grid>
      <Section id="role" title={t('admin.role')} span={6} hint={t('admin.roleHint')}><Seg label={t('admin.role')} value={p.role} onChange={(role) => p.set({ role })} options={(Object.keys(ROLES) as Role[]).map((v) => ({ v, text: t('role.' + v) }))} /></Section>
      <Section id="theme" title={t('admin.theme')} span={6}><Seg label={t('admin.theme')} value={p.theme} onChange={(theme) => p.set({ theme })} options={(['auto', 'light', 'dark'] as const).map((v) => ({ v, text: t('admin.' + (v === 'auto' ? 'system' : v)) }))} /></Section>
      <Section id="sound" title={t('sound.name')} span={6}><SoundSwitch /></Section>
      <Section id="session" title={t('admin.session')} span={6}><div className="flex flex-wrap gap-2"><button className="btn" onClick={() => void saveRun().then((s) => download('seaport-session.json', JSON.stringify(s), 'application/json'))}>{t('admin.save')}</button><label className="btn cursor-pointer focus-within:outline-2">{t('admin.load')}<input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ''; }} /></label></div></Section>
      <Section id="install" title={t('install.section')} span={6}><InstallState /></Section>
      <Section id="may" title={t('adm.command')} span={6} hint={t('adm.commandHint')}><p>{may.includes('*') ? t('adm.all') : may.length ? null : t('adm.none')}</p>{!may.includes('*') && <ul className="flex flex-wrap gap-1.5">{groups.map((g) => <li key={g} className="rounded border border-line px-2 py-0.5 text-sm">{has('page.' + PAGE[g]) ? t('page.' + PAGE[g]) : t(PAGE[g] ?? 'page.' + g)}</li>)}</ul>}</Section>
      <Section id="run" title={t('adm.run')} span={6} hint={t('adm.keep')}><Facts rows={[[t('adm.seed'), String(snap.seed)], [t('adm.started'), when(snap.history.from)], [t('adm.commands'), fmt(events.filter((e) => e.type === 'command').length)], [t('adm.events'), fmt(events.length)], [t('adm.speed'), `×${fmt(snap.achieved)}`], [t('adm.version'), VERSION]]} /></Section>
      <Section id="about" title={t('admin.about')} span={6}><p>{t('admin.limits')}</p></Section>
    </Grid>
  </Page>;
}
