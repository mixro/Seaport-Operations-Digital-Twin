import { t } from '@/i18n';
import { Icon } from '../icons';
import { PHASE, type PageId } from '../nav';
export default function Soon({ id }: { id: PageId }) {
  return <div className="grid min-h-full place-items-center p-6"><div className="max-w-md text-center"><Icon name={id} size={44} className="mx-auto mb-3 text-mute" /><h1 className="text-xl font-semibold text-balance">{t('soon.title', { page: t('page.' + id), n: PHASE[id] })}</h1><p className="mt-2 text-mute">{t('soon.text')}</p></div></div>;
}
