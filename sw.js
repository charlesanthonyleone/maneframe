// ManeFrame service worker: makes repeat visits instant. Never touches the API, the clock, media or ad traffic.
const V = 'mf-v2', SHELL = ['/', '/css/base.css', '/css/tv.css', '/css/views.css', '/js/main.js', '/assets/favicon.svg', '/assets/mark.svg'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()).catch(() => { })); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/') || u.pathname === '/healthz' || r.headers.has('range')) return;
  const fresh = r.mode === 'navigate' || /\.(json)$/.test(u.pathname) || u.pathname.startsWith('/data/');
  if (fresh) { e.respondWith(fetch(r).then((res) => { if (res.ok) { const cp = res.clone(); caches.open(V).then((c) => c.put(r, cp)); } return res; }).catch(() => caches.match(r).then((m) => m || caches.match('/')))); return; }
  e.respondWith(caches.match(r).then((m) => { const net = fetch(r).then((res) => { if (res.ok) { const cp = res.clone(); caches.open(V).then((c) => c.put(r, cp)); } return res; }).catch(() => m); return m || net; }));
});
