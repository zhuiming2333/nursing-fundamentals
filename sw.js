const VERSION = 'v3';
const CACHE = 'nursing-' + VERSION;
const CORE = ['./','./index.html','./assets/css/theme.css','./assets/css/app.css','./assets/js/app.js','./assets/js/data/nursing.js','./manifest.webmanifest','./assets/img/icon.svg'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE).catch(() => {})).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// 联网优先：先取最新，断网才回退缓存。旧版是缓存优先，一装就永远给旧页面。
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 4000);
      const res = await fetch(req, { cache: 'no-store', signal: ctl.signal });
      clearTimeout(timer);
      if (res && res.ok) c.put(req, res.clone()).catch(() => {});
      return res;
    } catch (err) {
      const hit = await c.match(req, { ignoreSearch: true });
      if (hit) return hit;
      const idx = await c.match('./index.html');
      if (idx) return idx;
      return new Response('offline', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
  })());
});
