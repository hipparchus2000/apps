// Composer service worker: network-first (bypassing HTTP cache so a
// stale githack/Safari copy of index.html cannot pin an old version),
// cache fallback offline only.
const CACHE_NAME = 'composer-v6';
const urlsToCache = ['./index.html', './composer.js?v=202612311', './composer.manifest.json'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(urlsToCache)));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(
    ks.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request, { cache: 'reload' }).then((r) => {
    const copy = r.clone();
    caches.open(CACHE_NAME).then((c) => c.put(e.request, copy));
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
