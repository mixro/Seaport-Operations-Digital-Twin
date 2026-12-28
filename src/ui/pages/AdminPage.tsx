import type { SavedSession } from '@/engine/core/recorder';
import type { Role } from '@/engine/core/types';
import { t } from '@/i18n';
import { ROLES } from '@/seed/catalogue';
import { usePrefs } from '@/store/prefs';
import { loadRun, saveRun, say } from '@/store/twin';
import { Grid, Page, Section, Seg } from '../components/basic';
import { download } from '../download';

export default function AdminPage() {
  const p = usePrefs();
  const open = async (f?: File) => { if (!f) return; try { await loadRun(JSON.parse(await f.text()) as SavedSession); say('admin.loaded'); } catch { say('admin.badFile', undefined, true); } };
  return <Page id="admin" title={t('admin.title')}>
    <Grid>
      <Section id="role" title={t('admin.role')} span={6} hint={t('admin.roleHint')}><Seg label={t('admin.role')} value={p.role} onChange={(role) => p.set({ role })} options={(Object.keys(ROLES) as Role[]).map((v) => ({ v, text: t('role.' + v) }))} /></Section>
      <Section id="theme" title={t('admin.theme')} span={6}><Seg label={t('admin.theme')} value={p.theme} onChange={(theme) => p.set({ theme })} options={(['auto', 'light', 'dark'] as const).map((v) => ({ v, text: t('admin.' + (v === 'auto' ? 'system' : v)) }))} /></Section>
      <Section id="session" title={t('admin.session')} span={6}><div className="flex flex-wrap gap-2"><button className="btn" onClick={() => void saveRun().then((s) => download('meridian-session.json', JSON.stringify(s), 'application/json'))}>{t('admin.save')}</button><label className="btn cursor-pointer focus-within:outline-2">{t('admin.load')}<input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ''; }} /></label></div></Section>
      <Section id="about" title={t('admin.about')} span={6}><p>{t('admin.limits')}</p></Section>
    </Grid>
  </Page>;
}
