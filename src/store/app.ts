import { create } from 'zustand';
import { say } from './twin';

/** The app on the device: installed or not, ready for use without internet, and new versions. */
interface InstallEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
declare global { interface Window { /** kept by index.html, because it can come before the app has started */ installEvent?: InstallEvent } }
interface AppStore { /** Android and computers: the browser can show its own install window */ canInstall: boolean; installed: boolean; offline: 'none' | 'loading' | 'ready' | 'failed'; /** a new version waits */ update: boolean; /** "Later" was chosen */ later: boolean; /** the invitation to install may show */ hint: boolean }

const HINT = 'seaport-install-hint';
const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
const hidden = () => { try { return localStorage.getItem(HINT) === 'closed'; } catch { return false; } };
/** iPadOS calls itself a Mac. */
export const APPLE = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);
export const useApp = create<AppStore>(() => ({ canInstall: !!window.installEvent, installed: standalone(), offline: 'none', update: false, later: false, hint: !hidden() }));

export async function install() {
  const e = window.installEvent; if (!e) return;
  window.installEvent = undefined; useApp.setState({ canInstall: false }); // the browser accepts each event once
  await e.prompt(); await e.userChoice;
}
export function closeHint() { useApp.setState({ hint: false }); try { localStorage.setItem(HINT, 'closed'); } catch { /* private window */ } }

let waiting: ServiceWorker | null = null;
export function update() {
  if (!waiting) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
  waiting.postMessage('update');
}
export async function keepApp() {
  addEventListener('installready', () => useApp.setState({ canInstall: true }));
  addEventListener('appinstalled', () => { window.installEvent = undefined; useApp.setState({ canInstall: false, installed: true }); void navigator.storage?.persist?.(); });
  if (standalone()) void navigator.storage?.persist?.();
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
  try {
    const first = !navigator.serviceWorker.controller; useApp.setState({ offline: 'loading' });
    const reg = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }) as ServiceWorkerRegistration | undefined;
    if (!reg) { useApp.setState({ offline: 'none' }); return; }
    const ready = async () => { if ((await caches.keys()).some((n) => n.startsWith('seaport-'))) useApp.setState({ offline: 'ready' }); };
    const look = () => { if (reg.waiting && reg.active) { waiting = reg.waiting; useApp.setState({ update: true, later: false }); } };
    const follow = (w: ServiceWorker | null) => w?.addEventListener('statechange', () => {
      if (w.state === 'installed') look();
      if (w.state === 'activated') void ready().then(() => { if (first) say('install.ready'); });
      if (w.state === 'redundant' && useApp.getState().offline === 'loading') useApp.setState({ offline: 'failed' });
    });
    follow(reg.installing); reg.addEventListener('updatefound', () => follow(reg.installing));
    look(); if (reg.active) void ready();
    // An installed app can stay open for days, so it looks for a new version when it comes back to the front.
    let last = Date.now(); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - last > 3_600_000) { last = Date.now(); reg.update().catch(() => undefined); } });
  } catch { useApp.setState({ offline: 'failed' }); }
}
