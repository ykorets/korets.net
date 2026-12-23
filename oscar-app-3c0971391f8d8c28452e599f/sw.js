// Сначала сеть, без неё последняя сохранённая копия.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const c = r.clone(); caches.open('oscar').then((k) => k.put(e.request, c)); } return r; }).catch(() => caches.match(e.request)));
});
