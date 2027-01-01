// Netzwerk zuerst, Cache nur als Offline-Rückfall für die App-Hülle (keine Preisdaten aus dem Cache als „aktuell“).
const C = 'cc2-shell-v3.9.8'; // bei jeder Version erhöhen (3.9.8: Seitenaufrufe mit Weiterleitung unter Safari; 3.9.4: Betreibertarif und eigene Ablesung; 3.9.3: jede Station mit eigener, benannter Marke an ihrer Position, Versionsanzeige aus dem laufenden Programm; 3.9.2: Reiseplan wartet nicht mehr auf schweigende Dienste; 3.9.1: Länder ohne amtliches Verzeichnis, mehrdeutige Ortsnamen, Tarifwechsel, schnelleres Höhenprofil; 3.9.0: Quellen mit Wartegrenze und Gerätestand, Filterwechsel während der Suche, sichtbare Lücken; 3.8.1: fremde Betreiber nebeneinander, Schnelllader ohne Steckerangabe, gespeicherter Preis; 3.8.0: Zugang je Standortart, NL-Liste, Bewegung der Fläche; 3.7.9: Belegung und Störungen Deutschland; 3.7.8: Ladedauer der Ortssuche nach Ladekurve, Tesla-Preis mit Datum; 3.7.7: Abgleich der Einstellungen je Freigabe, Version oben unter „Mehr“; 3.7.6: Umweg und Vergleichsmenge in der Ortssuche; 3.7.5: Navigationsknopf auch beim ersten Plan; 3.7.4: Klimatisierung bei Hitze; 3.7.3: Standort wieder direkt beim Antippen, eigene Standortseite)
const OPT = { cache: 'no-cache' }; // immer beim Server nachfragen (ETag), nie veraltete App-Dateien aus dem HTTP-Cache
const SHELL = ['./', 'index.html', 'tesla/', 'tesla/index.html', 'styles.css', 'standort.html', 'js/app.js', 'js/summary.js', 'js/places.js', 'js/core.js', 'js/data.js', 'js/store.js', 'js/poi.js', 'js/sites.js', 'js/oh.js', 'js/tariff.js', 'js/wish.js', 'js/weather.js', 'js/live.js', 'js/wishui.js', 'js/journal.js', 'js/geo.js', 'js/standort.js', 'js/contracts.js', 'js/config.js', 'js/build.js', 'js/boot.js', 'js/access.js', 'js/accessnets.js', 'js/osmnets.js', 'js/elevation.js', 'js/region.js', 'js/advice.js', 'js/context.js', 'js/planner.js', 'js/routes.js', 'js/tolls.js', 'js/tripview.js', 'js/vehicle.js', 'cockpit/cockpit.js', 'cockpit/journey.js', 'cockpit/profile30.js', 'cockpit/tokens.css', 'cockpit/cockpit.css', 'data/geo/regions.json', 'data/contracts/catalog.json', 'data/access/ndw.json', 'vendor/leaflet.js', 'vendor/leaflet.css', 'vendor/leaflet.markercluster.js', 'vendor/MarkerCluster.css', 'data/tesla/sites.json', 'manifest.webmanifest', 'data/research/tariffs.json'];
// 2.13: einzeln und fehlertolerant zwischenspeichern (geschützte Version: Daten liegen auf einem anderen Ursprung)
const P = new URL('./', self.registration.scope).pathname;
// 3.5.2: neue Fassung erst übernehmen, wenn alle Programmdateien vollständig und unverändert ankommen (Prüfsummen in bestand.json); sonst bleibt die bisherige aktiv
const LIST = SHELL.map(u => u), hex = async r => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await r.arrayBuffer()))].map(x => x.toString(16).padStart(2, '0')).join('');
const load = async () => {
  for (let i = 0; ; i++) {
    const j = await fetch(P + 'bestand.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null), got = []; let bad = 0;
    await Promise.all(LIST.map(async u => { const want = j?.files?.[new URL(u, location.href).pathname.slice(P.length)]; try { const r = await fetch(new Request(u, { cache: i ? 'reload' : 'no-cache' })); if (!r.ok || r.redirected || (want && await hex(r.clone()) !== want)) { if (want) bad++; return; } got.push([u, r]); } catch { if (want) bad++; } }));
    if (!bad || !self.registration.active) { const c = await caches.open(C); await Promise.allSettled(got.map(([u, r]) => c.put(u, r))); return; }
    if (i >= 8) throw new Error('Auslieferung unvollständig');
    await new Promise(r => setTimeout(r, 8000));
  }
};
self.addEventListener('install', e => e.waitUntil(load().then(() => self.skipWaiting())));
// Zugang entzogen/abgemeldet (401 oder Umleitung zur Anmeldung): alle App-Caches löschen, damit nichts weiter offline geöffnet wird
const revoked = r => r.status === 401 || (r.redirected && /\/login(\?|$)/.test(new URL(r.url).pathname + new URL(r.url).search));
const wipe = () => caches.keys().then(ks => Promise.all(ks.map(k => caches.delete(k))));
// alte App-Caches entfernen; Einstellungen/Recherchen/API-Schlüssel liegen in localStorage und bleiben unberührt
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('cc2-shell') && k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim()).then(() => { heal(); })));
// 3.5.1: offene Seiten älterer Fassungen (ohne Versionswächter) kennen die Nachfrage nicht und werden einmalig neu geladen; sie rechneten sonst mit altem Programm weiter
const heal = async () => {
  for (const c of (await self.clients.matchAll({ type: 'window' })).filter(c => c.frameType === 'top-level')) (async () => {
    for (let i = 0; i < 5; i++) if (await new Promise(r => { const m = new MessageChannel(); m.port1.onmessage = () => r(true); c.postMessage({ cc: 'build?' }, [m.port2]); setTimeout(() => r(false), 3000); })) return;
    await c.navigate(c.url);
  })().catch(() => { });
};
// 3.4: Preisdaten immer zuerst aktuell aus dem Netz; nur bei Ausfall (Fehler, Serverstörung, keine Antwort in 8 s) der zuletzt auf diesem Gerät geladene Stand.
// Die Zeitstempel in den Daten bleiben unverändert, die App kennzeichnet das Alter.
const D = 'cc2-preise', MAX = 500; let puts = 0;
const isPrice = u => (u.origin === 'https://uekala.github.io' && u.pathname.startsWith('/ladekrone/')) || (u.origin === location.origin && /\/data\/(nl|ch|fr|odh|mobi|qwello|tesla|contracts|research|access|geo|fx\.json)/.test(u.pathname));
async function price(req, u, e) {
  const key = u.origin + u.pathname, old = async r => (await (await caches.open(D)).match(key)) || (await caches.match(key)) || r || Response.error();
  const net = fetch(req).then(r => { if (revoked(r)) { wipe(); return r; } if (r.ok) { const cp = r.clone(); e.waitUntil(caches.open(D).then(async c => { await c.put(key, cp); if (++puts % 100 === 0) { const ks = await c.keys(); await Promise.all(ks.slice(0, Math.max(0, ks.length - MAX)).map(k => c.delete(k))); } }).catch(() => { })); } return r.status >= 500 || r.status === 429 ? old(r) : r; }, () => old());
  let t; const late = new Promise(f => { t = setTimeout(async () => { const c = await (await caches.open(D)).match(key); if (c) f(c); }, 8000); });
  return Promise.race([net, late]).finally(() => clearTimeout(t));
}
// 3.9.8: Safari/WebKit verwirft für Seitenaufrufe jede Antwort, der eine Weiterleitung vorausging („Response served by service worker has redirections“,
// etwa …/tesla → …/tesla/). Der Browser bekommt deshalb die Weiterleitung selbst; dann stimmen auch Adresse und relative Pfade.
const page = (req, r) => req.mode === 'navigate' && r?.redirected ? Response.redirect(r.url, 302) : r;
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method === 'GET' && isPrice(u)) return e.respondWith(price(e.request, u, e));
  if (/\/(build|bestand)\.json$/.test(u.pathname)) return; // Versionsprüfung nie aus dem Gerätespeicher
  // NL-Status: immer frisch; Infrastruktur-Kacheln: eigener Gerätespeicher der App (cc2-poi, nach Datenstand)
  if (u.origin !== location.origin || u.pathname.includes('/data/nl/') || u.pathname.includes('/data/poi/') || u.pathname.startsWith('/api/') || u.pathname.startsWith('/admin') || u.pathname.startsWith('/login') || u.pathname.startsWith('/i/')) return;
  e.respondWith(fetch(e.request.mode === 'navigate' ? e.request.url : e.request, OPT).then(r => { if (revoked(r)) { wipe(); return e.request.mode === 'navigate' ? Response.redirect(new URL('login', self.registration.scope).href, 302) : r; } if (r.status >= 500 || r.status === 429) return caches.match(e.request).then(c => c || r); // Serverausfall/Tageslimit: zuletzt geladene App-Hülle
    if (r.ok) { const cp = r.clone(); caches.open(C).then(c => c.put(e.request, cp)); } return r; }).catch(() => caches.match(e.request)).then(r => page(e.request, r)));
});
