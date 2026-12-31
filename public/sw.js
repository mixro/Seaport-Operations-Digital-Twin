// Keeps the whole app on the device. The build (vite.config.ts) writes the list of files and the version below.
const FILES = [/*FILES*/], CACHE = 'seaport-/*VERSION*/', OLD = 'meridian-v1';
// The start page is kept as '/', because a host may redirect /index.html, and a redirected answer cannot open a page.
const PAGE = '/', files = new Set(FILES);
// Netlify answers a missing file with the start page. Such an answer must never be kept as a script.
const right = (path, res) => !!res && res.ok && (path === PAGE || !(res.headers.get('content-type') ?? '').includes('text/html'));
// Files in /assets/ have their content in the name, so a copy from an earlier version is still right.
async function get(path) {
  const had = path.startsWith('/assets/') ? await caches.match(path) : undefined;
  if (right(path, had)) return had;
  const res = await fetch(path, { cache: 'no-cache' });
  if (!right(path, res)) throw new Error('Not available: ' + path);
  return res;
}
// All files or nothing: a half-filled store would break the app offline.
self.addEventListener('install', (e) => e.waitUntil((async () => {
  const first = !self.registration.active, names = await caches.keys(), before = names.includes(OLD) && !names.some((n) => n.startsWith('seaport-'));
  const got = await Promise.all(FILES.map(async (f) => [f, await get(f)])), c = await caches.open(CACHE);
  await Promise.all(got.map(([f, r]) => c.put(f, r)));
  // Later versions wait until the user agrees, because a new start ends the running port.
  if (first || before) await self.skipWaiting();
})()));
// One earlier version stays, for tabs that still run it.
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  const others = (await caches.keys()).filter((n) => n !== CACHE && (n.startsWith('seaport-') || n === OLD));
  await Promise.all(others.slice(0, -1).map((n) => caches.delete(n)));
  await self.clients.claim();
})()));
self.addEventListener('message', (e) => { if (e.data === 'update') void self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const path = url.pathname, known = files.has(path);
  if (e.request.mode === 'navigate' && !known) e.respondWith(caches.open(CACHE).then((c) => c.match(PAGE)).then((hit) => hit ?? fetch(e.request)));
  else if (known) e.respondWith(caches.open(CACHE).then((c) => c.match(path)).then((hit) => hit ?? fetch(e.request)));
  else if (path.startsWith('/assets/')) e.respondWith(caches.match(path).then((hit) => hit ?? fetch(e.request)));
});
