// Netzwerk zuerst, Cache nur als Offline-Rückfall für die App-Hülle (keine Preisdaten aus dem Cache als „aktuell“).
const C = 'cc2-shell-v2.11.0'; // bei jeder Version erhöhen (2.6: Tarif/Zahlung, Öffnungszeiten)
const OPT = { cache: 'no-cache' }; // immer beim Server nachfragen (ETag), nie veraltete App-Dateien aus dem HTTP-Cache
const SHELL = ['./', 'index.html', 'styles.css', 'js/app.js', 'js/core.js', 'js/data.js', 'js/store.js', 'js/poi.js', 'js/sites.js', 'js/oh.js', 'js/tariff.js', 'js/journal.js', 'js/geo.js', 'js/contracts.js', 'js/region.js', 'data/geo/regions.json', 'data/contracts/catalog.json', 'vendor/leaflet.js', 'vendor/leaflet.css', 'vendor/leaflet.markercluster.js', 'vendor/MarkerCluster.css', 'data/tesla/sites.json', 'manifest.webmanifest', 'data/research/tariffs.json'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(SHELL.map(u => new Request(u, OPT)))).then(() => self.skipWaiting())));
// alte App-Caches entfernen; Einstellungen/Recherchen/API-Schlüssel liegen in localStorage und bleiben unberührt
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('cc2-shell') && k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  // NL-Status: immer frisch; Infrastruktur-Kacheln: eigener Gerätespeicher der App (cc2-poi, nach Datenstand)
  if (u.origin !== location.origin || u.pathname.includes('/data/nl/') || u.pathname.includes('/data/poi/')) return;
  e.respondWith(fetch(e.request.mode === 'navigate' ? e.request.url : e.request, OPT).then(r => { const cp = r.clone(); caches.open(C).then(c => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request)));
});
