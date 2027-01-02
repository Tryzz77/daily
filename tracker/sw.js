/* Offline-Betrieb: Der Tracker startet immer aus dem Zwischenspeicher. Eine neue Version wird vollständig geladen und löst die alte dann als Ganzes ab.
   Der Name unterscheidet sich von der eigenständigen App unter /tracker/, damit beide nicht gegenseitig ihre Stände löschen.
   CACHE muss zur VERSION in app.js passen (prüft ../tests/files.test.js), sonst kommen Änderungen nicht an. */
const CACHE = 'eingebaut-tracker-1.0.1';
const FILES = ['./', 'index.html', 'style.css', 'store.js', 'logic.js', 'facts.js', 'app.js', 'fonts/inter-latin-wght-normal.woff2'];
async function load() {
  const got = await Promise.all(FILES.map(async f => { const r = await fetch(`${f}?v=${CACHE}`, { cache: 'reload' }); if (!r.ok) throw new Error(f); return [f, r]; }));
  const cache = await caches.open(CACHE);
  await Promise.all(got.map(([f, r]) => cache.put(f, r)));
  await self.skipWaiting();
}
self.addEventListener('install', e => e.waitUntil(load()));
// Unter derselben Adresse laufen weitere Apps, darum nur die eigenen alten Stände löschen.
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('eingebaut-tracker-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(hit => hit || fetch(e.request)));
});
