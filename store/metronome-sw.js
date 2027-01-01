var C='metronome-v6';
self.addEventListener('install',function(e){
  self.skipWaiting();
  e.waitUntil(caches.open(C).then(function(c){return c.addAll(['../i18n/loader.js','metronome.html','metronome.manifest.json']);}));
});
self.addEventListener('activate',function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.filter(function(k){return k!==C;}).map(function(k){return caches.delete(k);}));
  }).then(function(){return self.clients.claim();}));
});
self.addEventListener('fetch',function(e){
  // Network-first for the page itself so a new version is never masked by
  // a stale cache; cache is only the offline fallback.
  if(e.request.mode==='navigate'||/metronome\.html/.test(e.request.url)){
    e.respondWith(fetch(e.request).then(function(r){
      var copy=r.clone();
      caches.open(C).then(function(c){c.put(e.request,copy);});
      return r;
    }).catch(function(){return caches.match(e.request);}));
    return;
  }
  e.respondWith(caches.match(e.request).then(function(r){return r||fetch(e.request).then(function(res){var copy=res.clone();caches.open(C).then(function(c){c.put(e.request,copy);});return res;});}));
});
