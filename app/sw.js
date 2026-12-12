// Netzwerk zuerst, Cache nur als Offline-Rückfall für die App-Hülle (keine Preisdaten aus dem Cache als „aktuell“).
const C = 'cc2-shell-v2';
const SHELL = ['./', 'index.html', 'styles.css', 'js/app.js', 'js/core.js', 'js/data.js', 'js/store.js', 'vendor/leaflet.js', 'vendor/leaflet.css', 'vendor/leaflet.markercluster.js', 'vendor/MarkerCluster.css', 'data/tesla/sites.json', 'manifest.webmanifest', 'data/research/tariffs.json'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || u.pathname.includes('/data/nl/')) return;
  e.respondWith(fetch(e.request).then(r => { const cp = r.clone(); caches.open(C).then(c => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request)));
});
