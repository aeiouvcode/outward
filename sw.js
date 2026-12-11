// Offline shell for Outward, without the stale-build trap: the page itself is NETWORK FIRST, so a
// new build always wins when the network answers and the cache is only a fallback. Icons and the
// manifest are cache-first. Old caches are deleted on activate.
const V = 'outward-v1';
// the page itself is precached as well, so the FIRST visit leaves a usable offline copy rather
// than only the second one. It is overwritten on every successful navigation.
const SHELL = ['./index.html', './icon-192.png', './icon-512.png', './icon-180.png', './manifest.webmanifest'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const isPage = req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');
  if (isPage) {
    e.respondWith(fetch(req).then(res => {
      const copy = res.clone();
      caches.open(V).then(c => c.put('./index.html', copy)).catch(() => {});
      return res;
    }).catch(() => caches.match('./index.html').then(hit => hit || caches.match('./'))));
    return;
  }
  e.respondWith(caches.match(req, {ignoreSearch: true}).then(hit => hit || fetch(req).then(res => {
    const copy = res.clone();
    caches.open(V).then(c => c.put(req, copy)).catch(() => {});
    return res;
  }).catch(() => undefined)));
});
