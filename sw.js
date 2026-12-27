/* Offline-Betrieb: Netz zuerst, damit neue Versionen ankommen, sonst der Zwischenspeicher. */
const CACHE = 'daily-10';
const FILES = ['./', 'index.html', 'style.css', 'logic.js', 'challenges.js', 'skills.js', 'scene.js', 'app.js', 'manifest.webmanifest', 'fonts/hanken-grotesk-latin-wght-normal.woff2', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('daily-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const net = fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) cache.put(e.request, r.clone()); return r; });
    net.catch(() => {});
    const hit = await cache.match(e.request, { ignoreSearch: true });
    if (!hit) return net;
    return Promise.race([net.catch(() => hit), new Promise(r => setTimeout(() => r(hit), 2000))]);
  })());
});
