import { t } from '@/i18n';
import { APPLE, closeHint, install, update, useApp } from '@/store/app';
import { Icon } from '../icons';

const Steps = () => <ol className="list-decimal space-y-0.5 pl-5">{[1, 2, 3].map((n) => <li key={n}>{t('install.apple' + n)}</li>)}</ol>;
const Button = () => <button className="btn btn-on" onClick={() => void install()}>{t('install.button')}</button>;

/** On phones and tablets, above the first page, until it is closed or the app is installed. */
export function InstallHint() {
  const { canInstall, installed, hint } = useApp();
  if (installed || !hint || !(canInstall || APPLE)) return null;
  return <section aria-label={t('install.title')} className="mb-3 flex items-start gap-3 rounded-lg border border-line bg-panel p-3 lg:pointer-fine:hidden">
    <img src="/icon-192.png" alt="" width={44} height={44} className="rounded-lg" />
    <div className="min-w-0 flex-1 space-y-2"><p><b className="block">{t('install.title')}</b><span className="text-sm text-mute">{t('install.why')}</span></p>{canInstall ? <Button /> : <details className="text-sm"><summary className="btn w-fit cursor-pointer">{t('install.how')}</summary><div className="mt-2"><Steps /></div></details>}</div>
    <button className="btn" aria-label={t('common.close')} onClick={closeHint}><Icon name="close" size={16} /></button>
  </section>;
}
/** In Administration, always there. */
export function InstallState() {
  const { canInstall, installed, offline, update: fresh } = useApp();
  return <div className="space-y-3">
    {installed ? <p>{t('install.done')}</p> : canInstall ? <Button /> : APPLE ? <Steps /> : <p>{t('install.other')}</p>}
    <p className="text-sm" role="status"><b>{t('install.offline')}:</b> {t('install.state.' + offline)}</p>
    {fresh && <button className="btn" onClick={update}>{t('install.update')}</button>}
  </div>;
}
/** A new version starts only when the user agrees, because the running port starts again. */
export function UpdateBar() {
  const fresh = useApp((s) => s.update), later = useApp((s) => s.later);
  if (!fresh || later) return null;
  return <div role="status" className="fixed right-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] left-3 z-50 mx-auto max-w-lg rounded-lg border border-line bg-panel p-3 shadow-lg low:bottom-3 lg:bottom-4">
    <p><b>{t('install.new')}</b> {t('install.newHint')}</p>
    <div className="mt-2 flex gap-2"><button className="btn btn-on" onClick={update}>{t('install.update')}</button><button className="btn" onClick={() => useApp.setState({ later: true })}>{t('install.later')}</button></div>
  </div>;
}
