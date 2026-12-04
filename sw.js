// Service worker: first online load caches everything, then the app runs fully offline.
const V = 'scp-cache-v1';
self.addEventListener('install', function (e) {
  e.waitUntil((async function () {
    const c = await caches.open(V);
    const r = await fetch('./', { cache: 'reload' });
    const t = await r.clone().text();
    await c.put('./', r);
    const urls = [];
    const re = /(?:src|href)="([^"#]+\.(?:js|css)[^"]*)"/g;
    let m;
    while ((m = re.exec(t))) urls.push(m[1]);
    await Promise.all(urls.map(function (u) {
      return c.add(new Request(u, { cache: 'reload' })).catch(function () {});
    }));
    self.skipWaiting();
  })());
});
self.addEventListener('activate', function (e) {
  e.waitUntil((async function () {
    const keys = await caches.keys();
    await Promise.all(keys.filter(function (k) { return k !== V; }).map(function (k) { return caches.delete(k); }));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', function (e) {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (req.mode === 'navigate') {
    // pages: network first (always the newest version when online), cache when offline
    e.respondWith((async function () {
      const c = await caches.open(V);
      try {
        const r = await fetch(req);
        if (r && r.ok) c.put('./', r.clone());
        return r;
      } catch (err) {
        return (await c.match('./')) || (await c.match(req, { ignoreSearch: true })) || Response.error();
      }
    })());
    return;
  }
  // scripts/styles carry ?v=hash in their URL, so cache first is safe
  e.respondWith((async function () {
    const c = await caches.open(V);
    const hit = await c.match(req);
    if (hit) return hit;
    try {
      const r = await fetch(req);
      if (r && r.ok) c.put(req, r.clone());
      return r;
    } catch (err) {
      return (await c.match(req, { ignoreSearch: true })) || Response.error();
    }
  })());
});
