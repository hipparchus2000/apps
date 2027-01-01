/* LenaAppStore container offline cache: the store page + catalogue.
   Downloaded apps live in the Local AppStore folder / IndexedDB, not here. */
var C = 'lenaappstore-v1.01';
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(C).then(function (c) {
    return c.addAll(['LenaAppStore.html', 'LenaAppStore.manifest.json',
                     'lenaappstore-catalog.json']);
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== C; })
      .map(function (k) { return caches.delete(k); }));
  }));
});
self.addEventListener('fetch', function (e) {
  /* Catalogue: network first so Check for updates sees fresh pins,
     cache fallback offline. Everything else cache first. */
  if (e.request.url.indexOf('lenaappstore-catalog.json') >= 0) {
    e.respondWith(fetch(e.request).then(function (r) {
      var copy = r.clone();
      caches.open(C).then(function (c) { c.put('lenaappstore-catalog.json', copy); });
      return r;
    }).catch(function () { return caches.match('lenaappstore-catalog.json'); }));
    return;
  }
  e.respondWith(caches.match(e.request).then(function (r) {
    return r || fetch(e.request);
  }));
});
