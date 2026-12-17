// Netzwerk zuerst, Cache nur als Offline-Rückfall für die App-Hülle (keine Preisdaten aus dem Cache als „aktuell“).
const C = 'cc2-shell-v2.27.0'; // bei jeder Version erhöhen (2.27: Firewall-Nachträge, Sprungmarken)
const OPT = { cache: 'no-cache' }; // immer beim Server nachfragen (ETag), nie veraltete App-Dateien aus dem HTTP-Cache
const SHELL = ['./', 'index.html', 'tesla/', 'tesla/index.html', 'styles.css', 'js/app.js', 'js/summary.js', 'js/places.js', 'js/core.js', 'js/data.js', 'js/store.js', 'js/poi.js', 'js/sites.js', 'js/oh.js', 'js/tariff.js', 'js/journal.js', 'js/geo.js', 'js/contracts.js', 'js/config.js', 'js/elevation.js', 'js/region.js', 'data/geo/regions.json', 'data/contracts/catalog.json', 'vendor/leaflet.js', 'vendor/leaflet.css', 'vendor/leaflet.markercluster.js', 'vendor/MarkerCluster.css', 'data/tesla/sites.json', 'manifest.webmanifest', 'data/research/tariffs.json'];
// 2.13: einzeln und fehlertolerant zwischenspeichern (geschützte Version: Daten liegen auf einem anderen Ursprung)
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => Promise.allSettled(SHELL.map(u => fetch(new Request(u, OPT)).then(r => { if (r.ok && !r.redirected) return c.put(u, r); })))).then(() => self.skipWaiting())));
// Zugang entzogen/abgemeldet (401 oder Umleitung zur Anmeldung): alle App-Caches löschen, damit nichts weiter offline geöffnet wird
const revoked = r => r.status === 401 || (r.redirected && /\/login(\?|$)/.test(new URL(r.url).pathname + new URL(r.url).search));
const wipe = () => caches.keys().then(ks => Promise.all(ks.map(k => caches.delete(k))));
// alte App-Caches entfernen; Einstellungen/Recherchen/API-Schlüssel liegen in localStorage und bleiben unberührt
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('cc2-shell') && k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  // NL-Status: immer frisch; Infrastruktur-Kacheln: eigener Gerätespeicher der App (cc2-poi, nach Datenstand)
  if (u.origin !== location.origin || u.pathname.includes('/data/nl/') || u.pathname.includes('/data/poi/') || u.pathname.startsWith('/api/') || u.pathname.startsWith('/admin') || u.pathname.startsWith('/login') || u.pathname.startsWith('/i/')) return;
  e.respondWith(fetch(e.request.mode === 'navigate' ? e.request.url : e.request, OPT).then(r => { if (revoked(r)) { wipe(); return e.request.mode === 'navigate' ? Response.redirect(new URL('login', self.registration.scope).href, 302) : r; } if (r.status >= 500 || r.status === 429) return caches.match(e.request).then(c => c || r); // Serverausfall/Tageslimit: zuletzt geladene App-Hülle
    if (r.ok) { const cp = r.clone(); caches.open(C).then(c => c.put(e.request, cp)); } return r; }).catch(() => caches.match(e.request)));
});
