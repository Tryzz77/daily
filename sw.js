/* Offline-Betrieb: Daily startet immer aus dem Zwischenspeicher, sofort und ohne auf das Netz zu warten.
   Eine neue Version wird im Hintergrund vollständig geladen und löst die alte dann als Ganzes ab, damit nie alte und neue Dateien gemischt laufen.
   CACHE muss zur Versionsnummer in app.js passen (prüft tests/files.test.js), sonst kommen Änderungen nicht an. */
const CACHE = 'daily-0.19.0';
const FILES = ['./', 'index.html', 'style.css', 'logic.js', 'challenges.js', 'skills.js', 'scene.js', 'habits/style.css', 'habits/store.js', 'habits/logic.js', 'habits/facts.js', 'habits/app.js', 'app.js', 'manifest.webmanifest', 'fonts/hanken-grotesk-latin-wght-normal.woff2', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
/* Am Browser- und Server-Zwischenspeicher vorbei. Fehlt eine Datei, bleibt die alte Version aktiv. */
async function load() {
  const got = await Promise.all(FILES.map(async f => { const r = await fetch(`${f}?v=${CACHE}`, { cache: 'reload' }); if (!r.ok) throw new Error(f); return [f, r]; })), cache = await caches.open(CACHE);
  await Promise.all(got.map(([f, r]) => cache.put(f, r))); await self.skipWaiting();
}
self.addEventListener('install', e => e.waitUntil(load()));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('daily-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(hit => hit || fetch(e.request)));
});
