// Startet immer aus dem Zwischenspeicher. Eine neue Version wird im Hintergrund vollständig geladen und gilt ab dem nächsten Öffnen.
const CACHE = 'zwoelf-briefe-6095097f87b8';
const FILES = ["./", "img/biles-k.webp", "img/biles.webp", "img/dirk-k.webp", "img/dirk.webp", "img/goggins-k.webp", "img/goggins-start.webp", "img/goggins.webp", "img/kipchoge-k.webp", "img/kipchoge.webp", "img/kroos-k.webp", "img/kroos.webp", "img/messi-k.webp", "img/messi.webp", "img/ronaldo-k.webp", "img/ronaldo.webp", "img/ruehl-k.webp", "img/ruehl.webp", "schrift.css"];
self.addEventListener('install', (e) => e.waitUntil((async () => {
  const got = await Promise.all(FILES.map(async (f) => { const r = await fetch(f + '?v=' + CACHE, { cache: 'reload' }); if (!r.ok) throw new Error(f); return [f, r]; }));
  const c = await caches.open(CACHE); await Promise.all(got.map(([f, r]) => c.put(f, r))); await self.skipWaiting();
})()));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('zwoelf-briefe-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const home = e.request.mode === 'navigate' || u.pathname.endsWith('/index.html');
  e.respondWith(caches.open(CACHE).then((c) => c.match(home ? './' : e.request, { ignoreSearch: true })).then((hit) => hit || fetch(e.request)));
});
