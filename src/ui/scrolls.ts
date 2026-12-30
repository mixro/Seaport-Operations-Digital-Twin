import { t } from '@/i18n';

/** For the frame around a wide table or drawing: the keyboard can reach and scroll it, but only while there is something to scroll. */
export function scrolls(el: HTMLElement | null) {
  if (!el) return;
  const f = () => { const on = el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1; if (on === (el.tabIndex === 0)) return; if (on) { el.tabIndex = 0; el.setAttribute('role', 'group'); el.setAttribute('aria-label', t('common.scrollArea')); } else { el.removeAttribute('tabindex'); el.removeAttribute('role'); el.removeAttribute('aria-label'); } };
  const o = new ResizeObserver(f); o.observe(el); for (const k of el.children) o.observe(k); f(); return () => o.disconnect();
}
