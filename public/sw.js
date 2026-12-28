// Pages come from the network first, so a new version appears after a refresh. Hashed files never change, so the cache may serve them.
const CACHE = 'meridian-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const keep = (key) => (res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(key, copy)); } return res; };
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).then(keep('/index.html')).catch(() => caches.match('/index.html')));
  else if (url.pathname.startsWith('/assets/')) e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then(keep(e.request))));
  else e.respondWith(fetch(e.request).then(keep(e.request)).catch(() => caches.match(e.request)));
});
