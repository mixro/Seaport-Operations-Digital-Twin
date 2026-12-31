import { useSyncExternalStore } from 'react';

/** Too narrow, or too low, for a row of nine speed buttons. */
export const COMPACT = '(max-width: 767px), (max-width: 1023px) and (max-height: 500px)';
/** Room for the side menu. */
export const WIDE = '(min-width: 1024px)';
/** A phone held upright. */
export const PHONE = '(max-width: 639px)';
/** A phone held sideways. The same rule as the variant `low` in index.css. */
export const LOW = '(max-width: 1023px) and (max-height: 500px)';

export function useMedia(query: string): boolean {
  return useSyncExternalStore((f) => { const m = matchMedia(query); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, () => matchMedia(query).matches);
}
