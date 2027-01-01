// Datenzugriff: Geocoding, Routing, Stationsquellen (AFIR-DE, NDW-NL, OCM) und Normalisierung.
import { ohText } from './oh.js';
import { dataUrl } from './config.js';
import { attachAccess, attachLimits, attachNets, prefetchAccess } from './access.js';
import { contractOffers } from './contracts.js';
import { groupSites, ocmDuplicate, attachOSM, osmSupplements, sameOperator, sameFamily, opTokens, aliasDuplicate, curDisjoint } from './sites.js';
import { loadTiles as loadPoiTiles } from './poi.js';
import { usability, RECOMMENDABLE, KIND_LABEL } from './tariff.js';
import { loadRegions, placeStation, AREA as GEBIET } from './region.js';
import { nearestOnRoute, tilesForRadius, tilesForRoute, tilesForBox, haversine, evalRate, lapsedRate, stepsSoon, nextChange, cheapestAhead, machineStatus, researchStatus, parseFreeText, STATUS, RANKABLE, stationTz, localParts, priceSanity, timeFee } from './core.js';

export const SRC = {
  afir: { name: 'Mobilithek AFIR (via Ladekrone)', url: 'https://uekala.github.io/ladekrone/v1', info: 'https://github.com/uekala/ladekrone' },
  ndw: { name: 'NDW Open Data (NL)', url: dataUrl('data/nl'), info: 'https://opendata.ndw.nu/' },
  ch: { name: 'ich-tanke-strom.ch (BFE, Schweiz)', url: dataUrl('data/ch'), info: 'https://github.com/SFOE/ichtankestrom_Documentation' },
  fr: { name: 'IRVE (transport.data.gouv.fr, Frankreich)', url: dataUrl('data/fr'), info: 'https://www.data.gouv.fr/datasets/base-nationale-des-points-de-recharge-pour-vehicules-electriques-en-france-irve' },
  mobi: { name: 'Mobilithek AFIR (eigenes Abonnement)', url: dataUrl('data/mobi'), info: 'https://mobilithek.info/' },
  odh: { name: 'Open Data Hub Südtirol (CC0)', url: dataUrl('data/odh'), info: 'https://opendatahub.com/use-cases/green-mobility/' },
  ocm: { name: 'Open Charge Map', url: 'https://api.openchargemap.io/v3/poi', info: 'https://openchargemap.org' },
  osmcs: { name: 'OpenStreetMap-Standortabgleich', info: 'https://www.openstreetmap.org/copyright' },
  kwi: { name: 'Kilowatt Index (Tesla-Preise)', url: dataUrl('data/tesla/sites.json'), info: 'https://kilowattindex.com/about/' },
};

// Gebiet der Länderquellen: Ein Ausfall außerhalb davon betrifft die Suche nicht
const AREA = { afir: GEBIET.DE, mobi: GEBIET.DE, ndw: GEBIET.NL, ch: GEBIET.CH, fr: GEBIET.FR, odh: GEBIET.ST };

// Hauptthread kurz freigeben (Eingaben, Anzeige), wenn seit der letzten Pause länger gerechnet wurde
let lastBreath = 0;
export async function breathe(ms = 24) { const t = performance.now(); if (t - lastBreath < ms) return; await new Promise(r => { if (typeof MessageChannel === 'undefined') return setTimeout(r, 0); const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); }); lastBreath = performance.now(); }
async function getJSON(url, opts = {}, ms = 25000) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try {
    const host = (() => { try { return new URL(url, location.href).host; } catch { return 'Dienst'; } })();
    let r;
    try { r = await fetch(url, { ...opts, signal: ctl.signal }); }
    catch (e) { // verständliche Meldung statt „Failed to fetch“
      throw new Error(ctl.signal.aborted ? `${host} antwortet nicht (Zeitüberschreitung ${Math.round(ms / 1000)} s)` : navigator.onLine === false ? 'Keine Internetverbindung' : `${host} nicht erreichbar (Netzwerkfehler)`);
    }
    if (r.status === 404) return null;
    if (!r.ok) throw Object.assign(new Error(`${host}: HTTP ${r.status}${r.status === 429 ? ' (zu viele Anfragen – bitte kurz warten)' : r.status === 401 || r.status === 403 ? ' (Zugriff verweigert – Schlüssel ungültig oder gesperrt?)' : ''}`), { status: r.status });
    return await r.json();
  } finally { clearTimeout(t); }
}

// ---------- Geocoding (Nominatim) ----------
const EU = 'de,at,ch,li,it,sm,va,nl,be,lu,fr,mc,ad,es,pt,gb,ie,dk,se,no,fi,is,pl,cz,sk,hu,si,hr,ba,rs,me,xk,mk,al,gr,cy,mt,bg,ro,md,ua,ee,lv,lt,gi,im,je,gg,fo,ax'; // 3.9.1: zuerst in Europa suchen, weltweit nur, wenn dort nichts so heißt
export const inEurope = cc => !cc || EU.split(',').includes(cc.toLowerCase());
const BIG = ['state', 'province', 'region', 'country', 'state_district', 'continent'];
const CITY = ['city', 'town', 'village'];
// Ergebnisse je Sitzung merken (keine Wiederholungsanfragen); Rückfall auf Photon (komoot, OSM-Daten), wenn Nominatim
// nicht antwortet oder die Anfrage abweist (z. B. Ratenbegrenzung) – gleiche Datengrundlage, keine weiteren Daten.
const geoCache = new Map();
export async function geocode(q) {
  const key = q.trim().toLowerCase();
  if (geoCache.has(key)) return geoCache.get(key);
  let res;
  try { res = await nominatim(q); if (!res.length && !/^\s*\d{4,5}\s*$/.test(q)) res = await nominatim(q, true); }
  catch (e) {
    try { res = await photon(q); }
    catch { await new Promise(r => setTimeout(r, 1500)); res = await nominatim(q).catch(() => { throw e; }); } // ein zweiter Versuch, dann verständlicher Fehler
  }
  if (res.length) geoCache.set(key, res);
  return res;
}
const PH_BIG = ['state', 'country', 'county', 'district'];
async function photon(q) {
  const u = new URL('https://photon.komoot.io/api/');
  u.search = new URLSearchParams({ q: q.trim(), limit: '6', lang: 'de' });
  const j = await getJSON(u, {}, 15000);
  const f = (j?.features || []).filter(x => x.geometry?.type === 'Point'); if (f.some(x => inEurope(x.properties.countrycode))) f.splice(0, f.length, ...f.filter(x => inEurope(x.properties.countrycode)));
  f.sort((a, b) => PH_BIG.includes(a.properties.type) - PH_BIG.includes(b.properties.type));
  return f.map(x => { const p = x.properties, [lon, lat] = x.geometry.coordinates;
    return { lat, lon, label: [p.name, p.street && `${p.street} ${p.housenumber || ''}`.trim(), p.postcode, p.city, p.country].filter(Boolean).join(', '), nm: p.name, type: p.type, short: [p.city || p.name, p.postcode, p.countrycode].filter(Boolean).join(' · '), cc: p.countrycode, via: 'photon' }; });
}
let lastNom = 0;
async function nominatim(q, world = false) {
  { const w = lastNom + 1100 - Date.now(); lastNom = Date.now() + Math.max(0, w); if (w > 0) await new Promise(r => setTimeout(r, w)); } // höchstens 1 Anfrage je Sekunde – nur, wenn wirklich abgefragt wird
  const u = new URL('https://nominatim.openstreetmap.org/search');
  const plz = /^\s*\d{4,5}\s*$/.test(q);
  u.search = new URLSearchParams({ q: q.trim(), format: 'jsonv2', limit: '6', addressdetails: '1', 'accept-language': 'de', ...(world ? {} : { countrycodes: EU }) });
  let res = (await getJSON(u, { headers: { Accept: 'application/json' } })) || [];
  if (plz) res = [...res].sort((x, y) => (x.address?.country_code !== 'de') - (y.address?.country_code !== 'de'));
  res = [...res].sort((x, y) => BIG.includes(x.addresstype) - BIG.includes(y.addresstype));
  // Kreis/Provinz an erster Stelle, gleichnamige Stadt in der Nähe vorhanden -> Stadt (z. B. Provinz Bozen vs. Stadt Bozen)
  if (res[0] && res[0].addresstype === 'county') {
    const n0 = res[0].name?.split(/[ ,-]/)[0];
    const c = res.find(r => CITY.includes(r.addresstype) && r.name?.split(/[ ,-]/)[0] === n0 && Math.hypot(r.lat - res[0].lat, (r.lon - res[0].lon) * 0.7) < 0.45);
    if (c) res = [c, ...res.filter(r => r !== c)];
  }
  return res.map(r => ({ lat: +r.lat, lon: +r.lon, label: r.display_name, nm: r.name, type: r.addresstype, short: [r.address?.city || r.address?.town || r.address?.village || r.address?.county || r.name, r.address?.postcode, r.address?.country_code?.toUpperCase()].filter(Boolean).join(' · '), cc: r.address?.country_code?.toUpperCase() }));
}

// ---------- Routing (OSRM, Rückfall FOSSGIS/OSM Deutschland) ----------
// Straßenroute NUR von einem Routingdienst – nie eine Luftlinie als Straßenroute. Fehler werden nach Ursache getrennt (Netz/Zeit/Auslastung/Serverfehler/keine Verbindung/ungültige Anfrage),
// vorübergehende Fehler werden wiederholt und danach auf den zweiten freien Dienst (routing.openstreetmap.de, bereits für Fußwege genutzt) umgeleitet.
export const ROUTERS = [
  { id: 'osrm', name: 'OSRM', host: 'router.project-osrm.org', base: 'https://router.project-osrm.org/route/v1/driving', tries: 2 },
  { id: 'fossgis', name: 'OSM Deutschland (FOSSGIS)', host: 'routing.openstreetmap.de', base: 'https://routing.openstreetmap.de/routed-car/route/v1/driving', tries: 1 },
];
export class RouteError extends Error {
  constructor(kind, message, extra = {}) { super(message); this.name = 'RouteError'; this.kind = kind; this.retryable = ['network', 'timeout', 'busy', 'server', 'offline'].includes(kind); Object.assign(this, extra); }
}
const RETRY_KINDS = new Set(['network', 'timeout', 'busy', 'server']);
async function routeRequest(url, ms, svc, stop = null) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms); if (stop?.aborted) ctl.abort(); stop?.addEventListener('abort', () => ctl.abort());
  try {
    let r;
    try { r = await globalThis.fetch(url, { signal: ctl.signal }); }
    catch { // fetch wirft nur bei Netz-/Blockier-/CORS-Fehlern oder Abbruch – ohne Antwort ist keine feinere Unterscheidung möglich
      throw new RouteError(ctl.signal.aborted ? 'timeout' : (typeof navigator !== 'undefined' && navigator.onLine === false) ? 'offline' : 'network', '', { service: svc.id, ms });
    }
    if (r.status === 429) throw new RouteError('busy', '', { service: svc.id, status: 429 });
    if (r.status >= 500) throw new RouteError('server', '', { service: svc.id, status: r.status });
    let j; try { j = await r.json(); } catch { throw new RouteError(r.ok ? 'server' : 'request', '', { service: svc.id, status: r.status }); }
    if (j?.code === 'Ok' && j.routes?.[0]) return j;
    if (j?.code === 'NoRoute' || j?.code === 'NoSegment') throw new RouteError('noroute', '', { service: svc.id });
    if (!r.ok || ['InvalidQuery', 'InvalidValue', 'InvalidUrl', 'InvalidService', 'InvalidVersion'].includes(j?.code)) throw new RouteError('request', '', { service: svc.id, status: r.status, code: j?.code });
    throw new RouteError('server', '', { service: svc.id, status: r.status, code: j?.code });
  } finally { clearTimeout(t); }
}
// Kurzer Selbsttest der Dienste (sehr kurze Strecke): trennt „Dienst/Netz nicht erreichbar“ von „Anfrage für diese Strecke fehlgeschlagen“
export async function probeRouters({ ms = 6000 } = {}) {
  const out = {};
  await Promise.all(ROUTERS.map(async s => { try { await routeRequest(`${s.base}/11.0767,49.4521;11.0900,49.4600?overview=false`, ms, s); out[s.id] = 'ok'; } catch (e) { out[s.id] = e.kind || 'network'; } }));
  return out;
}
const KM = (a, b) => { const R = 6371, d = Math.PI / 180, x = (b.lat - a.lat) * d, y = (b.lon - a.lon) * d, h = Math.sin(x / 2) ** 2 + Math.cos(a.lat * d) * Math.cos(b.lat * d) * Math.sin(y / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
const SVC = { osrm: 'OSRM (router.project-osrm.org)', fossgis: 'OSM-Deutschland-Routing (routing.openstreetmap.de)' };
export function routeErrorText(err, probe = null, tried = []) {
  const k = err.kind, lead = { noroute: '', request: '' }[k] ?? 'Routenberechnung nicht möglich – ';
  const body = {
    offline: 'keine Internetverbindung. Bitte Verbindung prüfen und erneut versuchen.',
    network: 'der Routingdienst ist von diesem Gerät/Browser aus gerade nicht erreichbar (Netzwerkfehler).',
    timeout: 'der Routingdienst antwortet nicht rechtzeitig (bei langen Strecken kann das länger dauern).',
    busy: 'der Routingdienst ist ausgelastet (zu viele Anfragen).',
    server: `der Routingdienst meldet einen Fehler${err.status ? ` (HTTP ${err.status})` : ''}.`,
    noroute: 'Zwischen Start und Ziel wurde keine befahrbare Straßenverbindung gefunden (kein Serverausfall). Bitte Start, Ziel und Zwischenziele prüfen.',
    request: `Die Anfrage wurde vom Routingdienst als ungültig abgewiesen${err.status ? ` (HTTP ${err.status})` : ''} – Start/Ziel prüfen (Anwendungsfehler, kein Serverausfall).`,
  }[k] || 'unbekannter Fehler.';
  let diag = '';
  if (probe && RETRY_KINDS.has(k) || probe && k === 'offline') { const up = Object.entries(probe).filter(([, v]) => v === 'ok').map(([id]) => SVC[id]); diag = up.length ? ` Selbsttest: ${up.join(' und ')} ${up.length > 1 ? 'sind' : 'ist'} erreichbar – nur die Anfrage für diese Strecke ist fehlgeschlagen; erneut versuchen.` : ' Selbsttest: kein Routingdienst erreichbar – vermutlich Netz-/Dienststörung, nicht die App.'; }
  return `${lead}${body}${diag}${RETRY_KINDS.has(k) || k === 'offline' ? ' Es wurde keine Luftlinie als Straßenroute verwendet. „Erneut versuchen“ wiederholt die Berechnung.' : ''}`.trim();
}
// Fahrtrichtung für Stützpunkte auf Autobahnen (sonst rastet der Punkt evtl. auf der Gegenfahrbahn ein)
const bearingsOf = points => points.some(p => p.bearing != null) ? '&bearings=' + points.map(p => p.bearing != null ? `${p.bearing},50` : '').join(';') : '';
const ROUTE_NEXT = 5000;
export async function route(points, { backoffMs = 700, budgetMs = 110000, probe = true, prefer = null } = {}) {
  const c = points.map(p => `${p.lon.toFixed(5)},${p.lat.toFixed(5)}`).join(';');
  let straight = 0; for (let i = 1; i < points.length; i++) straight += KM(points[i - 1], points[i]);
  const attemptMs = Math.min(75000, Math.round(25000 + straight * 60)); // kurze Strecken: 25 s, lange: bis 75 s
  const t0 = Date.now(); let last = null;
  // 3.0: Für den Ausweichdienst bleibt immer Zeit reserviert – sonst verbrauchten zwei lange Zeitüberschreitungen des ersten Dienstes das ganze Budget
  const order = prefer ? [...ROUTERS].sort((a, b) => (b.id === prefer) - (a.id === prefer)) : ROUTERS;
  const stop = new AbortController(), via = async i => { // liefert die Route oder undefined (vorübergehender Fehler in last); endgültige Fehler werden geworfen
    const s = order[i], reserve = i < order.length - 1 ? Math.min(attemptMs, budgetMs * 0.35) : 0;
    for (let n = 0; n < s.tries; n++) {
      const left = budgetMs - reserve - (Date.now() - t0); if (left < Math.min(5000, budgetMs * 0.05)) break;
      try {
        const r = await routeRequest(`${s.base}/${c}?overview=full&geometries=geojson&steps=false&alternatives=true${bearingsOf(points)}`, Math.min(attemptMs, left), s, stop.signal);
        const rt = r.routes[0]; if (!rt.geometry?.coordinates?.length) throw new RouteError('server', '', { service: s.id });
        // Alternative Straßenroute desselben Dienstes (echte Straßengeometrie); nur wenn deutlich anders (≥ 2 km oder ≥ 3 min Unterschied) und plausibel – sonst keine
        const a = r.routes.slice(1).find(x => x?.geometry?.coordinates?.length > 1 && x.distance > 0 && (Math.abs(x.distance - rt.distance) >= 2000 || Math.abs(x.duration - rt.duration) >= 180) && x.distance < rt.distance * 1.5 + 5000);
        return { coords: rt.geometry.coordinates, km: rt.distance / 1000, min: rt.duration / 60, service: s.id, alt: a ? { coords: a.geometry.coordinates, km: a.distance / 1000, min: a.duration / 60 } : null };
      } catch (e) {
        if (!(e instanceof RouteError)) throw e; last = e;
        if (!RETRY_KINDS.has(e.kind)) { e.message = routeErrorText(e); throw e; } // keine Wiederholung bei Anwendungs-/Streckenfehler
        if (e.kind === 'timeout') break; // langsamer Dienst: nicht erneut warten, sondern Ausweichdienst
        if (n + 1 < s.tries && backoffMs) await new Promise(r => setTimeout(r, backoffMs * (e.kind === 'busy' ? 3 : 1)));
      }
    }
  };
  // 3.9.2: Schweigt der erste Dienst 5 s lang, wird der zweite zusätzlich gefragt und die erste Route zählt – vorher erst nach der vollen Zeitgrenze (25–75 s)
  let timer; const first = via(0), early = await Promise.race([first, new Promise(f => { timer = setTimeout(f, ROUTE_NEXT, ROUTE_NEXT); })]).finally(() => clearTimeout(timer));
  let got = early;
  if (early === ROUTE_NEXT) got = await new Promise((ok, no) => { let open = 2, hard = null; const lost = e => { if (!hard || e?.kind === 'noroute') hard = e || hard; if (!--open) hard ? no(hard) : ok(); else if (e?.kind === 'noroute') setTimeout(no, 10000, e); }; // keine Straßenverbindung: dem anderen Dienst bleiben noch 10 s; bei jeder anderen Absage zählt er wie bisher
    for (const p of [first, via(1)]) p.then(r => r ? ok(r) : lost(), lost); }).catch(e => { stop.abort(); throw e; });
  else if (!early) got = await via(1);
  if (got) { stop.abort(); return got; }
  last ??= new RouteError('timeout', '', {});
  const pr = probe && last.kind !== 'offline' ? await probeRouters({ ms: 6000 }).catch(() => null) : null;
  last.probe = pr; last.message = routeErrorText(last, pr); throw last;
}

// 3.0: Straßennummern der berechneten Route (für Maut/Vignette und Routennamen). Unkritisch: bei Fehler null → Maut „unbekannt“, Route bleibt gültig.
export async function roadSteps(points, service = 'osrm', { ms = 25000, pick = 0 } = {}) {
  const c = points.map(p => `${p.lon.toFixed(5)},${p.lat.toFixed(5)}`).join(';');
  for (const s of [...ROUTERS].sort((a, b) => (b.id === service) - (a.id === service))) {
    try { const j = await routeRequest(`${s.base}/${c}?overview=false&geometries=polyline&steps=true${pick ? '&alternatives=true' : ''}${bearingsOf(points)}`, ms, s), r = j.routes[pick];
      if (r?.legs) return { km: r.distance / 1000, steps: r.legs.flatMap(l => l.steps || []).map(x => ({ ref: x.ref || '', km: (x.distance || 0) / 1000 })) }; } catch { /* nächster Dienst */ }
  }
  return null;
}
// Entfernungstabellen: erster Dienst, bei Ausfall derselbe Abruf beim Ausweichdienst (10 min gemerkt) – sonst wären alle Umwege nur grob geschätzt
const TABLES = ['https://router.project-osrm.org/table/v1/driving', 'https://routing.openstreetmap.de/routed-car/table/v1/driving'];
// 3.9.2: Antwortet ein Dienst nach 2,5 s nicht, wird der andere zusätzlich gefragt und die erste Antwort zählt. plain = dieselbe Abfrage ohne Fahrtrichtung, falls ein Dienst sie ablehnt (HTTP 400).
let tableDown = 0;
function table(query, ms = 8000, plain = null) {
  const i = Date.now() - tableDown > 6e5 ? 0 : 1, end = Date.now() + ms, one = (k, q) => getJSON(`${TABLES[k]}/${q}`, {}, Math.max(500, end - Date.now())).then(r => { if (!r?.distances) throw new Error('keine Entfernungen'); return r; });
  const ask = k => one(k, query).catch(e => { if (e.status !== 400 || !plain) throw e; return one(k, plain); });
  return new Promise((ok, fail) => {
    let open = 2, asked = false, done = false; const lost = e => { if (!--open) fail(e); };
    const other = () => { if (asked || done) return; asked = true; clearTimeout(timer); ask(1 - i).then(r => { if (!done) { done = true; tableDown = i ? 0 : Date.now(); } ok(r); }, lost); }; // der andere war schneller: künftig umgekehrt fragen
    const timer = setTimeout(other, 2500); ask(i).then(r => { done = true; clearTimeout(timer); ok(r); }, e => { other(); lost(e); });
  });
}

// Straßen-Distanzen ab einem Punkt zu vielen Zielen (OSRM table), km
export async function roadDistances(from, dests, ms = 6000) { // 3.9.0: nur eine Verfeinerung der Luftlinie – darf das Ergebnis der Ortssuche nicht aufhalten
  const out = new Array(dests.length).fill(null);
  for (let i = 0; i < dests.length; i += 90) {
    const chunk = dests.slice(i, i + 90);
    const c = [from, ...chunk].map(p => `${p.lon.toFixed(5)},${p.lat.toFixed(5)}`).join(';');
    try {
      const r = await table(`${c}?sources=0&annotations=distance`, ms);
      r?.distances?.[0]?.slice(1).forEach((d, j) => { out[i + j] = d == null ? null : d / 1000; });
    } catch { /* Luftlinie-Fallback */ }
  }
  return out;
}

// Paarweise: Routenpunkt -> Station (Hin), mal 2 = Mehrweg (Annahme symmetrisch)
// 2.15: richtungsgebundener Umweg: Route-Punkt A (vor der Station) → Station → Route-Punkt B (danach), minus Strecke A→B entlang der Route.
// A/B liegen auf der befahrenen Richtungsfahrbahn (OSRM-Geometrie) – Rastanlagen der Gegenrichtung erhalten so ihren echten Umweg.
// 3.9.2: Die ganze Messung endet nach ms – vorher addierten sich die Zeitgrenzen (bis 40 s ohne Plan). Was bis dahin fehlt, bleibt null und damit gekennzeichnete Schätzung.
export async function detoursDir(items, ms = 9000) {
  const out = new Array(items.length).fill(null), jobs = [], N = 33, end = Date.now() + ms, left = () => end - Date.now();
  // 3.9.1: Hin- und Rückweg in einer Abfrage (je Station A, Station, B; höchstens 99 Punkte) – weniger Abfragen und eine Warterunde weniger
  for (let i = 0; i < items.length; i += N) jobs.push(async () => {
    const ch = items.slice(i, i + N), f = p => `${p.lon.toFixed(5)},${p.lat.toFixed(5)}`, n = ch.length, idx = (...k) => k.flatMap(m => ch.map((_, j) => 3 * j + m)).join(';');
    const c = ch.flatMap(x => [x.a, x.st, x.b]).map(f).join(';'), q = `${c}?sources=${idx(0, 1)}&destinations=${idx(1, 2)}&annotations=distance`;
    // Fahrtrichtung mitgeben, damit der Messpunkt auf der richtigen Fahrbahn einrastet; unterstützt der Dienst das nicht, ohne Richtung
    const bg = p => p.brg == null ? '' : `${p.brg},45`, b = ch.flatMap(x => [bg(x.a), '', bg(x.b)]).join(';');
    try {
      const r = /\d/.test(b) ? await table(`${q}&bearings=${b}`, left(), q) : await table(q, left());
      ch.forEach((x, j) => { const d1 = r?.distances?.[j]?.[j], d2 = r?.distances?.[n + j]?.[n + j]; out[i + j] = d1 == null || d2 == null ? null : Math.max(0, (d1 + d2) / 1000 - x.baseKm); });
    } catch { }
  });
  const work = async () => { for (let j; left() > 300 && (j = jobs.shift());) await j(); };
  let t; await Promise.race([Promise.all([work(), work(), work(), work()]), new Promise(f => { t = setTimeout(f, ms); })]); clearTimeout(t); // höchstens vier Abfragen gleichzeitig wie bisher (freier Dienst)
  return out.slice();
}
export async function detours(pairs) {
  const out = new Array(pairs.length).fill(null);
  for (let i = 0; i < pairs.length; i += 45) {
    const ch = pairs.slice(i, i + 45);
    const coords = ch.flatMap(p => [p.from, p.to]).map(p => `${p.lon.toFixed(5)},${p.lat.toFixed(5)}`).join(';');
    const src = ch.map((_, j) => 2 * j).join(';'), dst = ch.map((_, j) => 2 * j + 1).join(';');
    try {
      const r = await table(`${coords}?sources=${src}&destinations=${dst}&annotations=distance`);
      ch.forEach((_, j) => { const d = r?.distances?.[j]?.[j]; out[i + j] = d == null ? null : 2 * d / 1000; });
    } catch { }
  }
  return out;
}

// ---------- Kachelquellen ----------
const tileCache = new Map();
// 3.3: Preisdaten bedarfsgerecht: Datenstand je Quelle höchstens 15 min alt, gemeinsam genutzt und schon während der Routenberechnung abgefragt.
// Neuer Datenstand => Kacheln verwerfen. Ausfall => zuletzt geladener Stand bleibt nutzbar (mit seinem echten Zeitstempel) und wird als solcher ausgewiesen.
const META_MS = 9e5, metas = new Map();
function metaOf(base) {
  const h = metas.get(base); if (h && (h.busy || Date.now() - h.t < META_MS)) return h.p;
  const e = { t: Date.now(), busy: true, meta: h?.meta || null }; metas.set(base, e);
  e.p = getJSON(`${base}/meta.json`, { cache: 'no-cache' }, e.meta ? 8000 : 25000).then(m => {
    if (m && e.meta && e.meta.generated !== m.generated) for (const k of [...tileCache.keys()]) if (k.startsWith(base)) tileCache.delete(k);
    e.meta = m || e.meta; e.busy = false; return { meta: e.meta };
  }, error => { e.busy = false; e.t = 0; return { meta: e.meta, error }; });
  return e.p;
}
// Angekündigter Aktualisierungstakt je Preisquelle und Alter (h), ab dem die Aktualisierung als ausgefallen gilt
export const FEEDS = { afir: ['stündlich durch die Quelle', 6], ndw: ['etwa stündlich', 6], ch: ['etwa stündlich', 6], odh: ['etwa stündlich', 6], mobi: ['etwa stündlich', 6], fr: ['alle 6 Stunden', 14], qwello: ['alle 6 Stunden', 14], tariffs: ['alle 6 Stunden', 14] };
export function feedNote(key, generated, now = Date.now()) {
  const f = FEEDS[key], h = generated ? (now - new Date(generated)) / 36e5 : NaN; if (!f || !Number.isFinite(h)) return '';
  return ` · automatisch ${f[0]}${h > f[1] ? ` · Aktualisierung überfällig – Bestandsdaten, ${h < 48 ? Math.round(h) + ' h' : Math.round(h / 24) + ' Tage'} alt` : ''}`;
}
// Beim Öffnen, bei der Rückkehr und zu Beginn einer Planung: Datenstände im Hintergrund erneuern (nur kleine Statusdateien; unverändert = kein neuer Download)
export function freshenPrices() { return Promise.all([...['afir', 'ndw', 'ch', 'fr', 'odh', 'mobi'].map(k => metaOf(SRC[k].url)), teslaSites([]).catch(() => null), qwelloPrices()]).then(() => priceStamp()); }
export const priceStamp = () => ['afir', 'ndw', 'ch', 'fr'].map(k => metas.get(SRC[k].url)?.meta?.generated || '').join('|');
async function tileSource(key, base, tiles, onErr, current = 'dc') {
  const { meta, error } = await metaOf(base); if (error && !meta) onErr(error);
  if (!meta) return { meta: null, stations: [] };
  const have = new Set(meta.tiles);
  const want = tiles.filter(t => have.has(t));
  const res = await Promise.all(want.map(async t => {
    const k = base + t;
    const dir = (key === 'ndw' || key === 'ch' || key === 'fr' || key === 'odh' || key === 'mobi') && current === 'dc' ? 'dc' : 'tiles';
    const k2 = k + dir;
    if (!tileCache.has(k2)) tileCache.set(k2, getJSON(`${base}/${dir}/${t}.json?g=${encodeURIComponent(meta.generated || '')}`)
      .catch(e => { tileCache.delete(k2); return { failed: true, error: e }; })); // fehlgeschlagene Kachel nicht merken – nächster Abruf versucht neu
    return tileCache.get(k2);
  }));
  const failed = res.filter(r => r && r.failed);
  if (failed.length) onErr(new Error(`${failed.length} von ${want.length} Kacheln nicht ladbar – Stationen in diesem Gebiet fehlen (${failed[0].error.message})`));
  return { meta, partial: failed.length > 0, stations: res.filter(r => r && !r.failed).flatMap(r => r.stations.map(s => ({ ...s, _gen: r.generated, _stAt: r.status_at || null }))) };
}

// ---------- Tesla-Supercharger-Preise (Kilowatt Index) ----------
// Automatischer Abruf seit 13.12.2026 ausgesetzt (Nutzungsbedingungen: kein automatisiertes Kopieren im großen Umfang).
// Der zuletzt veröffentlichte Stand bleibt; mit zunehmendem Alter wird er als HINWEIS (> 3 Tage) bzw. VERALTET (> 10 Tage) gekennzeichnet.
export const KWI_PAUSED = 'automatische Aktualisierung ausgesetzt (Nutzungsbedingungen des Anbieters) – Preise altern, bitte in Tesla-App/Fahrzeug prüfen';
let kwiHit = null;
async function teslaSites(tiles) {
  if (!kwiHit || Date.now() - kwiHit.t > 18e5) {
    const get = () => getJSON(SRC.kwi.url, { cache: 'no-cache' }, 15000), d = await get().catch(e => { if (kwiHit) return kwiHit.d; return get().catch(() => { throw e; }); }); // Ausfall: geladener Bestand bleibt, sonst ein zweiter Versuch – ohne diese Datei fehlt jeder Supercharger im Plan
    if (!d || !d.sites) throw new Error('Tesla-Preisdaten nicht verfügbar');
    kwiHit = { t: Date.now(), d };
  }
  const want = new Set(tiles);
  return { meta: kwiHit.d.meta, sites: kwiHit.d.sites.filter(x => want.has(`${Math.floor(x.la / 0.25)}_${Math.floor(x.lo / 0.25)}`)).map(x => ({ ...x, _fx: kwiHit.d.meta.fx || {}, _gen: kwiHit.d.meta.generated })) };
}
// 3.1: große, selten geänderte Dateien in Ruhezeiten vorladen – die erste Planung wartet dann nicht darauf
export function warmUp() { loadRegions().catch(() => { }); freshenPrices(); }
function kwiStation(x) {
  return { id: 'kwi:' + x.u, src: 'kwi', op: 'Tesla', name: `Tesla Supercharger ${x.name || ''}`.trim(), addr: [x.street, x.city].filter(Boolean).join(', '), lat: x.la, lon: x.lo, cc: x.cc,
    groups: [{ cur: 'dc', kw: x.kw || 250, conn: ['ccs'], n: x.stalls || 0, r: [] }], rates: [], extra: [], isTesla: true,
    access: x.open === 'all' ? 'Supercharger, für alle E-Autos geöffnet' : 'Supercharger (Tesla-Fahrzeuge)', kwi: x };
}

// Stundenpreise (24 Werte, Ortszeit der Station). 7 Reihen = je Wochentag (Mo..So), 1 Reihe = jeden Tag gleich.
function hourIn(tz, date) { const p = localParts(date, tz || 'Europe/Berlin'); return { h: +p.hm.slice(0, 2), wd: p.wd }; }
export function kwiPrice(rows, tz, date) {
  if (!rows || !rows.length) return null;
  const { h, wd } = hourIn(tz, date);
  const row = rows.length === 7 ? rows[wd] : rows[0];
  return row && row[h] != null ? row[h] : null;
}
// 3.5: zusammenhängendes Preisfenster des gespeicherten Fahrertarifs um einen Zeitpunkt (Ortszeit) – Grundlage der eigenen Preiserfassung. null = Preis gilt rund um die Uhr
export function kwiSpan(k, at, which = 'T') {
  const { h, wd } = hourIn(k.tz, at), rows = k[which], row = rows.length === 7 ? rows[wd] : rows[0], v = row?.[h]; if (v == null) return null;
  const eq = x => x != null && Math.abs(x - v) < 1e-9, all = row.every(eq); let a = h, b = h + 1;
  if (!all) { while (eq(row[(a + 23) % 24]) && a > h - 23) a--; while (eq(row[b % 24]) && b < a + 24) b++; }
  const days = rows.length === 7 ? rows.map((r, i) => (all ? r.every(eq) : [...Array(b - a).keys()].every(i2 => eq(r[(a + i2 + 24) % 24]))) ? i + 1 : 0).filter(Boolean) : [], p = x => String((x + 24) % 24).padStart(2, '0') + ':00';
  if (all && days.length % 7 === 0) return null;
  return { from: all ? '00:00' : p(a), to: all ? '23:59' : p(b), days: days.length % 7 ? days : null };
}
function kwiOffer(x, which, date, now, fxRates) {
  const rows = x[which]; const v = kwiPrice(rows, x.tz, date);
  if (v == null) return null;
  const rates = { ...(x._fx || {}), ...(fxRates || {}) };
  const conv = fx(v, x.cur, rates);
  const ageD = x.checked ? (now - new Date(x.checked)) / 864e5 : Infinity;
  const genD = x._gen ? (now - new Date(x._gen)) / 864e5 : Infinity;
  let status = ageD <= 3 && genD <= 3 ? STATUS.OK : ageD <= 10 ? STATUS.HINT : STATUS.OLD;
  let why = `Von Kilowatt Index ${x.checked ? 'am ' + new Date(x.checked).toLocaleString('de-DE') : ''} geprüfter Supercharger-Preis${x.lm ? ', letzte Preisänderung ' + new Date(x.lm).toLocaleDateString('de-DE') : ''}`;
  if (x.model === 'dynamic' && status === STATUS.OK) { status = STATUS.HINT; why += '; dynamischer Preis (abhängig von der Auslastung)'; }
  if (conv == null) { status = STATUS.UNK; why = `Kein Wechselkurs für ${x.cur}`; }
  // nächste Preisänderung / günstigste Zeit in den nächsten 24 h – erst bei Anzeige (lazyTimes)
  let times = null; const scan = () => { if (times) return times; let next = null, ahead = null;
    for (let m = 60; m <= 24 * 60; m += 60) {
      const t = new Date(date.getTime() + m * 6e4), pv = kwiPrice(rows, x.tz, t); if (pv == null) continue;
      const at = new Date(Math.floor(t.getTime() / 36e5) * 36e5);
      if (!next && pv !== v) next = { at, energy: fx(pv, x.cur, rates) };
      if (pv < v - 1e-9 && (!ahead || fx(pv, x.cur, rates) < ahead.energy - 1e-9)) ahead = { at, energy: fx(pv, x.cur, rates) };
    } return times = { next, ahead }; };
  const tesla = which === 'T';
  return lazyTimes({
    kind: tesla ? 'tesla' : 'tesla-adhoc', label: tesla ? 'Tesla-Fahrertarif' : 'Preis für Fremdfahrzeuge (nur Vergleich)',
    energy: conv, energyOrig: v, currency: x.cur || 'EUR', minute: null, session: 0, status, why,
    source: 'Kilowatt Index', sourceUrl: x.u, updated: x.lm || null, fetched: x.checked || x._gen,
    methods: tesla ? ['tesla'] : ['app'], payText: tesla ? PAY.tesla : 'Tesla-App (Fremdfahrzeug)', payStatus: tesla ? STATUS.OK : STATUS.HINT,
    model: x.model, kwiRows: rows, priceAt: t => fx(kwiPrice(rows, x.tz, t), x.cur, rates), idleNote: x.idle ? `Blockiergebühr bis ${String(x.idle).replace('.', ',')} ${x.cur === 'EUR' ? '€' : x.cur}/min bei Auslastung` : null,
  }, () => scan().next, () => scan().ahead);
}

// 3.3: Der Tesla-Fahrertarif hat keine zulässige automatische Quelle. Tesla selbst meldet aber den Preis für Fremdfahrzeuge laufend an die amtlichen Register
// (DE AFIR/CC0, NL, FR). Er ersetzt den Fahrertarif nie; weicht er vom gleichzeitig gespeicherten Fremdfahrzeugpreis ab, hat Tesla dort seither Preise geändert.
// → { state: 'same' | 'changed', at } oder null (kein eindeutiger Vergleich möglich). Nur bei Anzeige berechnet.
const tcMemo = new WeakMap();
export function teslaCheck(st, now = new Date()) {
  const k = st?.kwi, days = d => (now - new Date(d)) / 864e5; if (!k?.N || !st.gen || !(days(st.gen) <= 2) || !k.checked) return null;
  if (tcMemo.has(k)) return tcMemo.get(k);
  const h0 = Math.floor(now / 36e5) * 36e5, tz = k.tz || stationTz(st), hours = [...Array(24).keys()].map(i => new Date(h0 + i * 36e5));
  const rates = [...new Set((st.groups || []).flatMap(g => g.r || []))].map(i => st.rates?.[i]).filter(Boolean), res = [];
  for (const r of rates) { let n = 0, bad = 0; for (const t of hours) { const a = evalRate(r, t, tz)?.energy, b = kwiPrice(k.N, tz, t); if (a == null || b == null) continue; n++; if (Math.abs(a - b) > 0.0051) bad++; } if (n >= 20) res.push({ bad, later: !!r.u && new Date(r.u) > new Date(k.checked) }); }
  const out = res.some(x => !x.bad) ? { state: 'same', at: st.gen } : res.length && res.every(x => x.bad > 1) && res.some(x => x.later) ? { state: 'changed', at: st.gen } : null;
  tcMemo.set(k, out); return out;
}
export function teslaCheckText(st, long = false) {
  const c = teslaCheck(st); if (!c) return ''; const d = new Date(c.at).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' });
  if (c.state === 'same') return long ? `Teslas amtliche Registermeldung (${d}, Preis für Fremdfahrzeuge) ist seit diesem Stand unverändert – kein Hinweis auf eine Preisänderung, aber keine Bestätigung des Fahrertarifs` : `Register ${d}: keine Preisänderung gemeldet`;
  return long ? `Tesla hat laut amtlicher Registermeldung (${d}) seit diesem Stand Preise geändert – gespeicherter Fahrertarif vermutlich überholt, bitte in der Tesla-App prüfen` : `Tesla hat seither Preise geändert – vermutlich überholt`;
}

// OCM CurrentTypeID: 10 = AC einphasig, 20 = AC dreiphasig, 30 = DC
const CUR = { 10: 'ac', 20: 'ac', 30: 'dc' };
const OCM_CONN = { 33: 'ccs', 25: 'type2', 1036: 'type2', 2: 'chademo', 32: 'ccs1' };

// 3.8.0: Einzelne Betreiber hängen Bundesland und Lagebeschreibung an die Straße („Musterweg 7 Hessen Die Ladestation …, 12345 Ort“). Straße, Postleitzahl und Ort bleiben
const LAND = /\s(?:Baden-Württemberg|Bayern|Berlin|Brandenburg|Bremen|Hamburg|Hessen|Mecklenburg-Vorpommern|Niedersachsen|Nordrhein-Westfalen|Rheinland-Pfalz|Saarland|Sachsen(?:-Anhalt)?|Schleswig-Holstein|Thüringen)(?:\s[^,]*)?(?=,\s\d{5}\s)/;
export const plainAddr = a => { const s = String(a || ''); return /\d/.test(s.split(LAND)[0]) ? s.replace(LAND, '') : s; };
// 3.9.7: In den Registern der Niederlande und der Schweiz vergibt jeder Betreiber eigene laufende Nummern; dieselbe Zahl bezeichnet dann mehrere fremde Stationen (NL 1411, CH 5 Nummern).
// Kurze Zahlen bekommen den Betreiber angehängt, sonst überschrieben sich Marker, Details und eigene Preise. rid = gemeldete Nummer (Zugangsliste).
const uid = (s, src) => (src === 'ndw' || src === 'ch') && /^\w+:\d{1,9}$/.test(s.id) ? `${s.id}~${String(s.o || '').toLowerCase().replace(/[^a-z0-9]+/g, '')}` : s.id;
export function normTile(s, src) {
  const groups = (s.g || []).map(g => ({ n: g.n, cur: g.c, kw: g.kw || null, conn: g.k || [], r: g.r || [] }));
  return { access: src === 'afir' ? 'Standort- und Preismeldung (AFIR); kein Zugangsnachweis' : src === 'ch' ? 'Öffentlich zugänglich (Verzeichnis ich-tanke-strom.ch, BFE)' : src === 'fr' ? 'Öffentlich zugänglich (nationale IRVE-Basis, Betreibermeldung)' : src === 'odh' ? 'Öffentlich zugänglich (Open Data Hub Südtirol)' : 'Öffentlich zugänglich (NDW-Register öffentlicher Ladepunkte)', payCaps: s.pc || null, lim: s.ac || null, noPrice: s.noPrice || null, id: uid(s, src), rid: s.id, feed: s.s || String(s.id || '').split(':')[0], src, op: s.o || '', name: s.b || s.o || '', brand: s.b || '', addr: src === 'afir' ? plainAddr(s.a) : s.a || '', lat: s.la, lon: s.lo, cc: s.cc || (src === 'afir' ? 'DE' : ''), groups, rates: s.r || [], extra: s.x || [], oh: ohText(s.oh), updated: s.u, gen: s._gen, status: s.st && s._stAt ? { src: src === 'ch' || src === 'odh' ? src : s.s === 'mobi' ? 'mobi' : 'ndw', at: src === 'odh' || s.s === 'mobi' ? (s.st.t || s._stAt) : s._stAt, dc: s.st.dc, ac: s.st.ac, u: s.st.u, changed: s.st.t } : null, isTesla: /tesla/i.test(s.o || '') || s.s === 'tesla' };
}

export function normOCM(p) {
  const a = p.AddressInfo || {};
  const groups = (p.Connections || []).map(c => { const conn = OCM_CONN[c.ConnectionTypeID] || 'other'; const cur = ['ccs', 'chademo', 'ccs1'].includes(conn) ? 'dc' : CUR[c.CurrentTypeID] || (c.PowerKW > 43 ? 'dc' : 'ac'); return { n: c.Quantity || 1, cur, kw: c.PowerKW || null, conn: [conn], r: [] }; });
  const op = p.OperatorInfo?.Title && !/unknown/i.test(p.OperatorInfo.Title) ? p.OperatorInfo.Title : (a.Title || '');
  const nconn = groups.reduce((s, g) => s + (g.n || 0), 0), npoints = p.NumberOfPoints > 0 ? p.NumberOfPoints : null;
  return {
    id: `ocm:${p.ID}`, src: 'ocm', op, ocmOp: p.OperatorID ?? p.OperatorInfo?.ID ?? null, name: a.Title || op, addr: [a.AddressLine1, [a.Postcode, a.Town].filter(Boolean).join(' ')].filter(Boolean).join(', '),
    lat: a.Latitude, lon: a.Longitude, cc: a.Country?.ISOCode || '', groups, nconn, npoints, rates: [], extra: [], oh: null,
    usageCost: p.UsageCost || null, usage: p.UsageType?.Title || null, access: p.UsageType?.Title ? `${p.UsageType.Title} (Community-Angabe OCM)` : 'Zugang nicht angegeben', verified: p.DateLastVerified || p.DateLastStatusUpdate || null,
    operational: ![150, 200, 210].includes(p.StatusTypeID ?? p.StatusType?.ID), // geplant/entfernt: keine Ladestation
    status: { src: 'ocm', code: p.StatusTypeID ?? p.StatusType?.ID ?? 0, at: p.DateLastStatusUpdate || null }, isTesla: /tesla/i.test(op), ocmUrl: `https://map.openchargemap.io/?id=${p.ID}`,
  };
}

function encodePolyline(pts) {
  let out = '', pl = 0, pn = 0;
  const enc = v => { v = v < 0 ? ~(v << 1) : v << 1; let s = ''; while (v >= 0x20) { s += String.fromCharCode((0x20 | (v & 0x1f)) + 63); v >>= 5; } return s + String.fromCharCode(v + 63); };
  for (const p of pts) { const la = Math.round(p.lat * 1e5), lo = Math.round(p.lon * 1e5); out += enc(la - pl) + enc(lo - pn); pl = la; pn = lo; }
  return out;
}

async function ocm(params, key) {
  const u = new URL(SRC.ocm.url);
  u.search = new URLSearchParams({ maxresults: '2000', distanceunit: 'KM', verbose: 'false', compact: 'false', ...params });
  // 3.9.0: antwortet der Dienst bei derselben Abfrage später nicht, bleibt ihr letztes Ergebnis dieser Sitzung gültig
  const id = u.search; let r; try { r = await getJSON(u, { headers: { 'X-API-Key': key } }, 25000); } catch (e) { if (!ocmLast.has(id)) throw e; ocmStats.old++; return ocmLast.get(id); }
  const l = (r || []).map(normOCM).filter(s => s.lat && s.lon); ocmLast.delete(id); ocmLast.set(id, l); if (ocmLast.size > 8) ocmLast.delete(ocmLast.keys().next().value); return l;
}

// OCM für einen Kartenausschnitt: Ergebnisse 10 min je abgefragtem Rechteck merken. Liegt ein neuer Ausschnitt
// vollständig in einem schon geladenen Rechteck, wird nichts abgefragt. Abgefragt wird der Ausschnitt + 30 % Rand (Vorrat fürs Verschieben).
const ocmBoxes = [];
export const ocmStats = { requests: 0, reused: 0, old: 0 }, ocmLast = new Map();
async function ocmBox(b, key, current) {
  const now = Date.now();
  for (let i = ocmBoxes.length - 1; i >= 0; i--) if (now - ocmBoxes[i].t > 6e5 || ocmBoxes[i].current !== current) ocmBoxes.splice(i, 1);
  const hit = ocmBoxes.find(x => x.s <= b.s && x.w <= b.w && x.n >= b.n && x.e >= b.e);
  if (hit) { ocmStats.reused++; return hit.list; }
  const mLa = (b.n - b.s) * 0.3, mLo = (b.e - b.w) * 0.3;
  const q = { s: b.s - mLa, w: b.w - mLo, n: b.n + mLa, e: b.e + mLo };
  ocmStats.requests++;
  const list = await ocm({ boundingbox: `(${q.n.toFixed(4)},${q.w.toFixed(4)}),(${q.s.toFixed(4)},${q.e.toFixed(4)})`, ...(current === 'dc' ? { minpowerkw: '40' } : {}) }, key);
  ocmBoxes.push({ ...q, t: now, current, list }); if (ocmBoxes.length > 12) ocmBoxes.shift();
  return list;
}

// Zentraler OCM-Bestand (2.7 vorbereitet, nur nach Freigabe vorhanden): ./data/ocm – ohne Datei = nicht aktiv
let ocmCentral;
async function ocmCentralTiles(tiles) {
  if (ocmCentral === undefined) ocmCentral = await getJSON(dataUrl('data/ocm/meta.json'), { cache: 'no-cache' }).catch(() => null);
  if (!ocmCentral) return null;
  const have = new Set(ocmCentral.tiles);
  const res = await Promise.all(tiles.filter(t => have.has(t)).map(t => getJSON(dataUrl(`data/ocm/tiles/${t}.json`) + `?g=${encodeURIComponent(ocmCentral.generated)}`).catch(() => null)));
  return { meta: ocmCentral, stations: res.filter(Boolean).flat().map(normOCM).filter(s => s.lat && s.lon) };
}

// 2.18: Qwello-Direktpreise (offizielle Preissuche, täglicher Tariffeed) – Zuordnung nur über Straße + Hausnummer + PLZ
export function addrKey(street, num, zip) {
  const n = String(num || '').toLowerCase().match(/^\s*(\d+)\s*([a-z]?)/);
  if (!street || !n || !/^\d{5}$/.test(String(zip || '').trim())) return null;
  const norm = x => String(x).toLowerCase().replace(/ß/g, 'ss').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/str\.?(?=\s|$)/g, 'strasse').replace(/[^a-z0-9]/g, '');
  return `${norm(street)}|${n[1]}${n[2]}|${String(zip).trim()}`;
}
// AFIR-Adresse „Kieler Straße 615 Hamburg, 22525 Hamburg“ -> Schlüssel
export function afirAddrKey(a) {
  const zip = String(a || '').match(/\b(\d{5})\b/)?.[1], m = String(a || '').split(',')[0].match(/^(.*?\D)\s*(\d+\s*[a-zA-Z]?)(?=\s|$)/);
  return zip && m ? addrKey(m[1].trim(), m[2].replace(/\s+/g, ''), zip) : null;
}
let qwelloP = null, qwelloT = 0;
export function qwelloPrices() {
  if (qwelloP && Date.now() - qwelloT < 2 * META_MS) return qwelloP;
  const old = qwelloP; qwelloT = Date.now();
  return qwelloP = getJSON(dataUrl('data/qwello/de.json'), { cache: 'no-cache' }).then(d => ({ meta: d, map: new Map((d.entries || []).map(e => [e.k, e.r])) })).catch(() => { qwelloT = 0; return old; });
}
// 3.9.3: Liefert die Preissuche nichts Verwertbares, gilt ihr letzter gesicherter Stand (mitgeliefert, höchstens 60 Tage alt) – nur als „zuletzt bekannt“ mit Datum, nie als aktueller Preis
let qwLastP = null; const QW_DAYS = 60;
const qwelloLast = () => qwLastP ||= getJSON(new URL('../data/qwello/bestand.json', import.meta.url).href).then(d => ({ meta: d, map: new Map(d.entries.map(e => [e.k, e.r])) })).catch(() => { qwLastP = null; return null; });
export function lastQwello(stations, q, now = new Date()) {
  if (!q || now - new Date(q.meta.generated) > QW_DAYS * 864e5) return 0; let n = 0;
  for (const s of stations) { const r = !s.r?.length && q.map.get(afirAddrKey(s.a)); if (!r) continue; s.r = [{ ...r, u: q.meta.generated, last: q.meta.generated }]; s.g = (s.g || []).map(g => ({ ...g, r: [0] })); n++; }
  return n;
}
const isQwello = s => /qwello/i.test(`${s.s || ''} ${s.o || ''}`);
export function enrichQwello(stations, q) {
  if (!q) return 0;
  let n = 0;
  for (const s of stations) {
    if (!isQwello(s) || (s.r && s.r.length)) continue;
    const r = q.map.get(afirAddrKey(s.a));
    if (!r) continue;
    s.r = [{ ...r, u: q.meta.generated }]; s.g = (s.g || []).map(g => ({ ...g, r: [0] })); n++;
  }
  return n;
}

// 3.4: Kacheln einer bekannten Route vorab in den Speicher holen (dieselben Dateien, die die Planung gleich braucht; kein zusätzlicher Dienst, keine Auswertung)
export async function warmTiles(profile, corridorKm) {
  const tiles = tilesForRoute(profile, corridorKm), no = () => { };
  await Promise.all([loadPoiTiles(tiles, null, 'cs').catch(no), qwelloPrices(), teslaSites(tiles).catch(no), ...['afir', 'ndw', 'ch', 'fr', 'odh', 'mobi'].map(k => tileSource(k, SRC[k].url, tiles, no).catch(no))]);
}
// Stationen für Umkreis, Kartenausschnitt (bounds {s,w,n,e}) oder Route laden. Liefert {stations, sources:[{name, ok, info}]}
export async function loadStations({ center, radiusKm, bounds, profile, corridorKm, ocmKey, current }) {
  const tiles = profile ? tilesForRoute(profile, corridorKm) : bounds ? tilesForBox(bounds.s, bounds.w, bounds.n, bounds.e) : tilesForRadius(center.lat, center.lon, radiusKm);
  prefetchAccess(tiles);
  // 3.9.0: Jede Quelle für sich. Antwortet eine nicht rechtzeitig oder fällt sie aus, erscheinen die Stationen der übrigen; die Lücke steht in gaps (sichtbarer Hinweis, selbsttätiges
  // Nachholen in app.js) – vorher fehlten Stationen ohne Hinweis, und eine hängende Quelle hielt die ganze Suche an.
  const sources = [], gaps = [], late = [], budget = profile ? 20000 : 10000, t0 = performance.now(), regionsP = loadRegions(); let closed = false;
const cosLa = center && Math.cos(center.lat * Math.PI / 180), field = profile ? tiles.map(t => { const [y, x] = t.split('_').map(v => v * 0.25); return [y, y + 0.25, x, x + 0.25]; })
    : [bounds ? [bounds.s, bounds.n, bounds.w, bounds.e] : [center.lat - radiusKm / 111, center.lat + radiusKm / 111, center.lon - radiusKm / 111 / cosLa, center.lon + radiusKm / 111 / cosLa]]; // das gesuchte Gebiet selbst, nicht seine größeren Kacheln
  const here = area => !area || field.some(q => area.some(b => q[1] >= b[0] && q[0] <= b[1] && q[3] >= b[2] && q[2] <= b[3]));
  const miss = (key, box) => { if (here(box) && !gaps.includes(SRC[key].name)) gaps.push(SRC[key].name); };
  const err = (key, box) => e => { if (closed) return; sources.push({ name: SRC[key].name, ok: false, info: String(e.message || e), url: SRC[key].info }); miss(key, box); };
  const within = (key, p, empty, box) => { let t; return Promise.race([p, new Promise(r => { t = setTimeout(() => r(within), here(box) ? budget : 3000); })]).then(v => { clearTimeout(t); if (v !== within) return v;
    if (here(box)) { sources.push({ name: SRC[key].name, ok: false, info: 'antwortet noch nicht – wird nachgeladen', url: SRC[key].info }); miss(key, box); late.push(p); } return empty; }); };
  const none = { meta: null, stations: [] }, tileOf = (key, cur) => within(key, tileSource(key, SRC[key].url, tiles, err(key, AREA[key]), cur), none, AREA[key]);
  // OSM-Ladestationen für den Standortabgleich (gleiche 0,25°-Kacheln); Ausfall = Abgleich nicht verfügbar, Stationen bleiben
  const csP = within('osmcs', loadPoiTiles(tiles, null, 'cs').then(r => ({ tiles: r.tiles, ok: !!r.meta.cs_tiles && r.tiles.size > 0, partial: r.failed > 0, failedKeys: r.failedKeys || new Set(), failed: r.failed, stale: r.stale, meta: r.meta })).catch(e => ({ tiles: new Map(), ok: false, error: e, failedKeys: new Set() })), { tiles: new Map(), ok: false, late: true, failedKeys: new Set() });
  const mobiP = tileOf('mobi', current).catch(() => none), odhP = tileOf('odh', current).catch(() => none);
  const qwP = Promise.race([qwelloPrices(), new Promise(r => setTimeout(r, budget, null))]);
  // Open Charge Map ergänzt nur: ohne eigenen Schlüssel ist sie nicht eingerichtet, das ist kein Ausfall
  const ocmP = ocmKey ? (profile ? ocm({ polyline: encodePolyline(profile.pts.filter((_, i) => i % 4 === 0 || i === profile.pts.length - 1)), distance: String(corridorKm), ...(current === 'dc' ? { minpowerkw: '40' } : {}) }, ocmKey)
    : bounds ? ocmBox(bounds, ocmKey, current) : ocm({ latitude: center.lat, longitude: center.lon, distance: String(radiusKm), ...(current === 'dc' ? { minpowerkw: '40' } : {}) }, ocmKey))
    : ocmCentralTiles(tiles).then(r => { if (closed) return []; sources.push(r ? { name: SRC.ocm.name + ' (zentraler Tagesstand)', ok: true, info: `${r.stations.length} Stationen, Stand ${new Date(r.meta.generated).toLocaleString('de-DE')}`, url: SRC.ocm.info } : { name: SRC.ocm.name, ok: true, off: true, info: 'freiwillige Zusatzquelle, nicht eingerichtet – für die Suche nicht erforderlich', url: SRC.ocm.info }); return r ? r.stations.filter(st => current !== 'dc' || st.groups.some(g => (g.kw || 0) >= 40)) : []; });
  const [de, nl, ch, frx, oc, ts] = await Promise.all([
    tileOf('afir'), tileOf('ndw', current), tileOf('ch', current), tileOf('fr', current),
    within('ocm', ocmP.catch(e => { err('ocm')(e); return []; }), []),
    within('kwi', teslaSites(tiles).catch(e => { err('kwi')(e); return null; }), null),
  ]);
  // 3.1: Strecke – nur Stationen in Routennähe weiterverarbeiten (Korridor + 3 km Rand für Zusammenführungen); die Quellenangaben nennen weiter alle geladenen Stationen
  const cnt = { de: de.stations.length, frx: frx.stations.length, nl: nl.stations.length, ch: ch.stations.length };
  if (profile) { const m = corridorKm + 3, nearR = (la, lo) => nearestOnRoute(profile, { lat: la, lon: lo }, m).d <= m; for (const s of [de, nl, ch, frx]) s.stations = s.stations.filter(x => nearR(x.la, x.lo)); }
  if (de.meta && !de.partial) sources.push({ name: SRC.afir.name, ok: true, info: `${cnt.de} Stationen, Stand ${new Date(de.meta.generated).toLocaleString('de-DE')}${feedNote('afir', de.meta.generated)}`, generated: de.meta.generated, url: SRC.afir.info });
  if (frx.meta && !frx.partial) sources.push({ name: SRC.fr.name, ok: true, info: `${cnt.frx} ${current === 'dc' ? 'DC-' : ''}Stationen, Stand ${new Date(frx.meta.generated).toLocaleString('de-DE')} (Preise aus dem QualiCharge-Tarifregister je Ladepunkt, sonst nur aus eindeutig lesbarem Freitext der Betreiber)${feedNote('fr', frx.meta.generated)}`, generated: frx.meta.generated, url: SRC.fr.info });
  const odh = await odhP, mobi = await mobiP, qw = await qwP;
  if (profile) { const m = corridorKm + 3; for (const s of [odh, mobi]) s.stations = s.stations.filter(x => nearestOnRoute(profile, { lat: x.la, lon: x.lo }, m).d <= m); }
  const nQw = enrichQwello([...de.stations, ...mobi.stations], qw);
  // 3.9.1: Liefert die Preissuche nichts Verwertbares, steht das bei den Quellen und an jeder betroffenen Station – nicht nur „Preis unbekannt“
  const noQw = [...de.stations, ...mobi.stations].filter(s => isQwello(s) && !s.r?.length), qwGap = qw?.map.size ? null : qw ? `Die Preissuche von Qwello lieferte beim letzten Abruf (${new Date(qw.meta.generated).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}) keine auswertbaren Preise` : 'Die Preissuche von Qwello ist gerade nicht erreichbar';
  for (const s of noQw) s.noPrice = qwGap;
  const qwL = qwGap && noQw.length && !profile ? await Promise.race([qwelloLast(), new Promise(r => setTimeout(r, 1500, null))]) : null, nL = lastQwello(noQw, qwL), dL = nL ? new Date(qwL.meta.generated).toLocaleDateString('de-DE') : '';
  if (qwGap && noQw.length) sources.push({ name: 'Qwello – offizielle Preissuche', ok: false, info: `${qwGap}. ${nL ? `${nL} von ${noQw.length} Qwello-Stationen zeigen den letzten bekannten Preis vom ${dL} (unverbindlich)${nL < noQw.length ? ', die übrigen keinen' : ''}` : `${noQw.length} Qwello-Stationen bleiben sichtbar, aber ohne Preis`}; der Abruf wird automatisch wiederholt`, url: 'https://qwello.de/de/preise' });
  if (qw && nQw) sources.push({ name: 'Qwello – offizielle Preissuche', ok: true, info: `${nQw} Qwello-Stationen mit Direktpreis (Zuordnung über Adresse), Stand ${new Date(qw.meta.generated).toLocaleString('de-DE')}${feedNote('qwello', qw.meta.generated)}`, generated: qw.meta.generated, url: 'https://qwello.de/de/preise' });
  // 2.12: eigener Mobilithek-Bezug (falls eingerichtet) ersetzt für dieselben Betreiber den Ladekrone-Stand – keine Doppelungen
  if (mobi.meta?.operators?.length) {
    const mops = new Set(mobi.meta.operators);
    de.stations = de.stations.filter(s => !mops.has(s.o));
    sources.push({ name: SRC.mobi.name, ok: true, info: `${mobi.stations.length} Stationen (${mobi.meta.offers?.length || 0} Datenangebote), Stand ${new Date(mobi.meta.generated).toLocaleString('de-DE')}`, generated: mobi.meta.generated, url: SRC.mobi.info });
  }
  if (odh.meta && !odh.partial && odh.stations.length) sources.push({ name: SRC.odh.name, ok: true, info: `${odh.stations.length} Stationen (Standorte, Leistung, Belegung; keine Preise), Stand ${new Date(odh.meta.generated).toLocaleString('de-DE')}${feedNote('odh', odh.meta.generated)}`, generated: odh.meta.generated, url: SRC.odh.info });
  if (ch.meta && !ch.partial) sources.push({ name: SRC.ch.name, ok: true, info: `${cnt.ch} ${current === 'dc' ? 'DC-' : ''}Stationen, Stand ${new Date(ch.meta.generated).toLocaleString('de-DE')} (Preise in CHF, umgerechnet mit EZB-Referenzkurs)${feedNote('ch', ch.meta.generated)}`, generated: ch.meta.generated, url: SRC.ch.info });
  if (nl.meta && !nl.partial) sources.push({ name: SRC.ndw.name, ok: true, info: `${cnt.nl} DC-Stationen, Stand ${new Date(nl.meta.generated).toLocaleString('de-DE')}${feedNote('ndw', nl.meta.generated)}`, generated: nl.meta.generated, url: SRC.ndw.info });
  if (ocmKey && !sources.some(x => x.name === SRC.ocm.name && !x.ok)) sources.push({ name: SRC.ocm.name, ok: true, info: `${oc.length} Stationen (Live-Abfrage ${new Date().toLocaleTimeString('de-DE')})`, url: SRC.ocm.info });
  // Meldungen desselben Betreibers am selben Standort zusammenführen (sites.js)
  if (profile) await breathe();
  const machine = groupSites([...de.stations.map(s => normTile(s, 'afir')), ...mobi.stations.map(s => normTile(s, 'afir')), ...nl.stations.map(s => normTile(s, 'ndw')), ...ch.stations.map(s => normTile(s, 'ch')), ...frx.stations.map(s => normTile(s, 'fr')), ...odh.stations.map(s => normTile(s, 'odh'))]);
  // OCM nur, wo keine Maschinendaten-Station dieselbe Ladestation beschreibt (gleicher/unbekannter Betreiber ≤ 80 m, jeder ≤ 25 m)
  const grid = new Map();
  const gk = (la, lo) => `${Math.round(la * 200)}_${Math.round(lo * 200)}`;
  // 2.11: Registereinträge ohne Stromart (Open Data Hub ohne Ladepunktdaten) verdrängen keine OCM-Station mit Leistungsangaben
  const unkOnly = st => st.src === 'odh' && st.groups.every(g => g.cur === 'unk');
  for (const m of machine) { if (unkOnly(m)) continue; const k = gk(m.lat, m.lon); (grid.get(k) || grid.set(k, []).get(k)).push(m); }
  const near = s => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = grid.get(`${Math.round(s.lat * 200) + a}_${Math.round(s.lon * 200) + b}`); if (l && ocmDuplicate(s, l)) return true; } return false; };
  // Ausfallsicherung: Fällt AFIR (DE) bzw. NDW (NL) aus, springen dort die OCM-Standorte ein (Preise dann nur, wo belegt)
  // 2.7: OCM-Stationen in DE/NL nicht mehr pauschal verwerfen – nur echte Doppelungen. Wo AFIR/NDW Daten liefern,
  // gilt eine strengere Doppelprüfung (≤ 40 m jeder Betreiber, ≤ 150 m gleicher/unbekannter Betreiber); übrige OCM-Stationen
  // bleiben als „nicht in AFIR/NDW gemeldet“ gekennzeichnete Ergänzung sichtbar.
  const primary = new Set([...(de.meta ? ['DE'] : []), ...(nl.meta ? ['NL'] : []), ...(ch.meta ? ['CH'] : []), ...(frx.meta ? ['FR'] : [])]);
  const nearWide = s => { for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const m of grid.get(`${Math.round(s.lat * 200) + a}_${Math.round(s.lon * 200) + b}`) || []) { if (curDisjoint(s, m)) continue; const d = haversine(s, m) * 1000; if (d <= 40 || (d <= 150 && (!s.op || !m.op || s.op === s.name || sameOperator(s.op, m.op))) || aliasDuplicate(s, m, d)) return true; } return false; }; // 2.21: Kartenanbieter-/historische/Familiennamen
  const ocmOnly = oc.filter(s => !/private/i.test(s.usage || '') && (primary.has(s.cc) ? !nearWide(s) : !near(s)));
  for (const s of ocmOnly) if (primary.has(s.cc)) { s.supplement = true; s.gap = s.cc === 'NL' ? 'NDW' : s.cc === 'CH' ? 'BFE' : s.cc === 'FR' ? 'IRVE' : 'AFIR'; }
  const all = [...machine, ...ocmOnly];
  if (ts) {
    // Tesla-Preise an vorhandene Tesla-Stationen (≤ 400 m) anhängen, sonst als eigene Supercharger-Station
    let attached = 0;
    for (const x of ts.sites) {
      let best = null, bd = 0.4;
      for (const st of all) if (st.isTesla && !st.kwi && Math.abs(st.lat - x.la) < 0.0037) { const d = haversine(st, { lat: x.la, lon: x.lo }); if (d < bd) { bd = d; best = st; } }
      if (best) { best.kwi = x; attached++; } else all.push(kwiStation(x));
    }
    sources.push({ name: SRC.kwi.name, ok: true, info: `${ts.sites.length} Supercharger mit Fahrertarif (${attached} zugeordnet), Stand ${new Date(ts.meta.generated).toLocaleString('de-DE')}${KWI_PAUSED ? ' · ' + KWI_PAUSED : ''}`, generated: ts.meta.generated, url: SRC.kwi.info });
  }
  const cs = await csP;
  // Strecke: in Paketen, damit die Oberfläche dazwischen reagiert (Ergebnis identisch, jede Station wird einzeln abgeglichen)
  const os = { checked: 0, matched: 0, named: 0, byAddr: 0, moved: 0 };
  for (let i = 0; i < all.length; i += profile ? 120 : Math.max(1, all.length)) { if (profile) await breathe(); const o = attachOSM(profile ? all.slice(i, i + 120) : all, cs.tiles, cs.ok, cs.failedKeys); for (const k in os) os[k] += o[k] || 0; }
  if (profile) await breathe();
  // 2.7: OSM-Ladestationen ohne Gegenstück in den Primärquellen als gekennzeichnete Ergänzung (nur bei vollständigem OSM-Abgleich)
  // 2.11: Registereinträge ohne Stromart/Leistung verdrängen auch keine OSM-Station mit Steckerangaben
  let sup = cs.ok ? osmSupplements(all.filter(st => !unkOnly(st)), cs.tiles, tiles.filter(t => cs.tiles.has(t)), profile ? (la, lo) => nearestOnRoute(profile, { lat: la, lon: lo }, corridorKm + 3).d <= corridorKm + 3 : null) : []; // nur geladene Kacheln; Ausfälle einzelner Kacheln betreffen nur ihr Gebiet
  // … und werden mit dieser OSM-Station zusammengeführt (eine Station; Belegung aus dem Register bleibt erhalten)
  {
    // OCM- oder OSM-Station mit Stromart/Leistung am selben Standort übernimmt die Registerbelegung; der leere Registereintrag entfällt
    const drop = new Set(), rich = [...all.filter(x => x.src === 'ocm'), ...sup];
    for (const st of all) if (unkOnly(st)) {
      const m = rich.find(x => Math.abs(x.lat - st.lat) < 0.002 && x.groups.some(g => g.cur !== 'unk') && (haversine(x, st) * 1000 <= 60 || (haversine(x, st) * 1000 <= 200 && sameOperator(x.op || '', st.op || ''))));
      if (m) { if (st.status) m.status = st.status; m.mergedFrom = st.id; m.op ||= st.op; drop.add(st); } // Registerbelegung ist aktueller als Community-Status
    }
    if (drop.size) for (let i = all.length - 1; i >= 0; i--) if (drop.has(all[i])) all.splice(i, 1);
  }
  // 2.9: Stromart unbekannt + DC-Suche: nur dort ergänzen, wo ein vollständiges amtliches Register (AFIR/NDW/BFE) das Gebiet abdeckt.
  // Sonst sind es meist AC-Säulen, die nur deshalb „fehlen“, weil Open Charge Map bei DC-Suche nur Schnelllader liefert.
  let noCur = [], inReg = () => false;
  if (current === 'dc') {
    // 3.9.7: In den Niederlanden, der Schweiz und Frankreich kommen bei DC nur die Schnelllader des Registers – ein OSM-Punkt ohne Stromart ist dort meist eine der nicht geladenen AC-Säulen
    // (Praxisbefund Niederlande: 100 davon standen als „Leistung unbekannt“ zwischen den Schnellladern). Er wird gezählt und erscheint über „Mit AC anzeigen“; anderswo bleibt er sichtbar.
    const cell = (la, lo) => `${Math.floor(la / 0.25)}_${Math.floor(lo / 0.25)}`, cells = l => new Set(l.map(x => cell(x.la, x.lo))), part = cells([...nl.stations, ...ch.stations, ...frx.stations]), reg = cells([...de.stations, ...nl.stations, ...ch.stations, ...frx.stations, ...odh.stations]);
    inReg = (x, geo) => reg.has(cell(x.lat, x.lon)) && !(geo && x.cc ? ['NL', 'CH', 'FR'].includes(x.cc) : part.has(cell(x.lat, x.lon)));
    const unk = x => x.groups[0]?.cur === 'unk'; noCur = sup.filter(unk); sup = sup.filter(x => !unk(x)); for (let i = all.length - 1; i >= 0; i--) if (unkOnly(all[i])) noCur.push(...all.splice(i, 1)); // 3.9.0: nicht stillschweigend – die Anzeige nennt ihre Zahl
  }
  all.push(...sup);
  if (!cs.ok && !cs.late || cs.failed) miss('osmcs');
  if (!cs.late) sources.push(cs.ok ? { name: SRC.osmcs.name, ok: true, info: `${os.matched} von ${os.checked} Stationen einer OSM-Ladestation zugeordnet, ${os.named} mit belegtem Standortnamen, ${sup.length} nur in OSM erfasst (ergänzt), Stand ${new Date(cs.meta.generated).toLocaleDateString('de-DE')}${cs.failed ? ` · ${cs.failed} Teilgebiet${cs.failed === 1 ? '' : 'e'} nicht ladbar – dort Abgleich und Ergänzung ausgesetzt` : ''}${cs.stale || cs.meta.offline ? ' · gerade nicht aktualisierbar, letzter Stand vom Gerät' : ''}`, url: SRC.osmcs.info }
    : { name: SRC.osmcs.name, ok: false, info: cs.error ? `nicht erreichbar (${cs.error.message}) – Positionen und Namen nur laut Betreiber` : cs.partial ? 'nicht ladbar – Abgleich ausgesetzt' : 'für diesen Datenstand noch nicht verfügbar' });
  // 2.10: Land/Region aus Koordinaten (fehlende oder widersprüchliche Community-Länderangaben)
  // 3.9.0: Ländergrenzen und Ladesäulenregister sind seit Beginn angefragt und haben dieselbe Wartegrenze; vorher kamen bis zu 21 s hinzu
  const until = Math.max(t0 + budget, performance.now() + 1500), left = () => Math.max(0, until - performance.now()), geo = await Promise.race([regionsP, new Promise(r => setTimeout(r, left(), null))]);
  const checked = [...all, ...noCur]; // auch Stationen ohne Stromart: gezählt wird nur, was nach derselben Zugangsprüfung erscheinen dürfte
  if (geo) for (const [i, st] of checked.entries()) { if (profile && nearestOnRoute(profile, st, corridorKm).d > corridorKm) continue; placeStation(geo, st); if (i % 150 === 149) await breathe(); }
  const netWait = attachNets(checked, geo); // 3.9.1: Länder ohne amtliches Verzeichnis
  // 3.5: Zugangsnachweis (Deutschland) getrennt vom Preis – Ladesäulenregister der Bundesnetzagentur
  const [ac, lm] = await Promise.all([attachAccess(checked, { geo: !!geo, left }), attachLimits(checked, left)]);
  if (noCur.length) { const show = x => x.groups.some(g => g.cur !== 'unk') || (x.src !== 'odh' && inReg(x, geo)); all.push(...noCur.filter(show)); noCur = noCur.filter(x => !show(x)); } // Stromart steht im Register, oder das geladene Register deckt die Stelle ab
  if (!lm.ok) sources.push({ name: 'Zugangsangaben Niederlande (NDW)', ok: false, info: 'nicht ladbar – Einschränkungen (Firmen- und Besucherparkplätze) dort gerade nicht prüfbar' });
  if (ac.n) sources.push(ac.ok ? { name: 'Ladesäulenregister (Bundesnetzagentur)', ok: true, info: `Zugangsnachweis für ${ac.n} Stationen in Deutschland, Registerstand ${new Date(ac.stand).toLocaleDateString('de-DE')} (CC BY 4.0, Bundesnetzagentur.de)`, url: 'https://www.bundesnetzagentur.de/DE/Fachthemen/ElektrizitaetundGas/E-Mobilitaet/start.html' }
    : { name: 'Ladesäulenregister (Bundesnetzagentur)', ok: false, info: 'nicht vollständig ladbar – Stationen ohne prüfbaren öffentlichen Zugang bleiben ausgeblendet' });
  if (ac.noLand) sources.push({ name: 'Länderzuordnung', ok: false, info: `nicht ladbar – ${ac.noLand} Station${ac.noLand === 1 ? '' : 'en'} im Raum Deutschland ohne prüfbaren öffentlichen Zugang ausgeblendet` });
  closed = true; if (ac.noLand || netWait) gaps.push('Länderzuordnung'); if (ac.n && !ac.ok) gaps.push('Ladesäulenregister'); if (!lm.ok) gaps.push('NDW-Zugangsangaben');
  return { stations: all, sources, gaps, late, noCur, teslaFx: ts?.meta?.fx || null };
}

// ---------- Angebote je Station ----------
const PAY = {
  tesla: 'Tesla-Konto (automatisch am Supercharger)',
  adhoc: 'Ad-hoc ohne Registrierung mit Kredit-/Debitkarte (gesetzlich vorgeschrieben); Kartenterminal oder QR-Code/Browser – Form je Ladepunkt nicht gemeldet',
  unknown: 'Zahlungsweg unbekannt – vor Ort prüfen',
};
const METHOD_LABEL = { card: 'Kredit-/Debitkarte (Form nicht belegt)', 'terminal-cc': 'Kredit-/Debitkarte am Terminal', 'terminal-giro': 'girocard am Terminal', contactless: 'kontaktlos am Gerät', 'online-cc': 'Kreditkarte online', googlepay: 'Google Pay', paypal: 'PayPal', 'app-noreg': 'App ohne Registrierung', applepay: 'Apple Pay (kontaktlos)', girocard: 'Girocard', qr: 'QR-Code/Web-Checkout', app: 'Betreiber-App', rfid: 'Ladekarte', contract: 'Konto/Abo', tesla: 'Tesla-Konto' };

export function payCompatible(methods, profile) {
  if (!methods || !methods.length) return null;
  return methods.some(m => (m === 'card' && (profile.visa || profile.mastercard || profile.maestro)) || (m === 'qr' && (profile.visa || profile.mastercard || profile.applepay)) ||
    (m === 'applepay' && profile.applepay) || (m === 'girocard' && profile.girocard) || (m === 'app' && profile.apps) || (m === 'tesla' && profile.tesla) || (m === 'rfid' && profile.rfid) || (m === 'contract' && profile.apps));
}

function groupMatches(g, f) {
  if (f.current && f.current !== 'any' && g.cur !== f.current) return false;
  // 2.25: Mindestleistung gilt nur für DC (bzw. unbekannte Stromart); AC-Ladepunkte werden in „Alle“ nicht durch eine DC-Grenze ausgeblendet
  if (f.minKw && g.cur !== 'ac' && (g.kw || 0) < f.minKw) return false;
  if (f.ccsOnly && g.cur === 'dc' && !g.conn.includes('ccs')) return false;
  return true;
}

export function matchingGroups(st, f) { return st.groups.filter(g => groupMatches(g, f)); }
// Gruppen, deren Stromart oder Leistung unbekannt ist: Filter weder bestätigt noch widerlegt. 3.9.1: für alle Quellen, vorher nur für ergänzte Stationen –
// Register ohne Leistungsangabe (z. B. Südtirol) fielen mit jeder Mindestleistung ohne Hinweis heraus
export function unsureGroups(st, f) {
  return st.groups.filter(g => !groupMatches(g, f) && (g.cur === 'unk' || (g.cur === 'dc' && !g.conn?.length && groupMatches(g, { ...f, ccsOnly: false })) || (g.kw == null && (!f.current || f.current === 'any' || g.cur === f.current))));
}

export function fxText(cur, rates) { const r = rates?.[cur]; return r ? `1 EUR = ${String(r).replace('.', ',')} ${cur} (${rates._src || 'EZB-Referenzkurs'}${rates._date ? ', ' + new Date(rates._date).toLocaleDateString('de-DE') : ''}; Kartenabrechnung kann abweichen)` : `kein Kurs für ${cur}`; }
function fx(amount, currency, rates) {
  if (amount == null) return null;
  if (!currency || currency === 'EUR') return amount;
  const r = rates?.[currency];
  return r ? amount / r : null; // rates: 1 EUR = r Fremdwährung
}

const MSRC = { afir: 'afir', ndw: 'ndw', ch: 'ch', fr: 'fr', odh: 'odh' };
export const grpOf = gs => gs.length ? { kw: Math.max(0, ...gs.map(g => g.kw || 0)) || null, cur: gs.some(g => g.cur === 'dc') ? 'dc' : gs.every(g => g.cur === 'ac') ? 'ac' : null } : null;
function payTextFrom(pm) {
  const yes = pm.rows.filter(r => r.s === 'ja'), src = [...new Set([...yes.map(r => r.src), pm.card?.s === 'ja' ? pm.card.src : null].filter(Boolean))];
  const parts = [...yes.map(r => r.label), pm.card?.s === 'ja' ? 'Kredit-/Debitkarte (Art der Zahlung nicht gemeldet)' : null].filter(Boolean);
  return parts.length ? `${parts.join(', ')} – laut ${src.join(', ')}` : PAY.unknown;
}
const EU_AFIR = c => c !== 'CH'; // AFIR-Pflicht zur Ad-hoc-Kartenzahlung gilt in der EU, nicht in der Schweiz
// 3.1: „nächste Preisänderung“ und „günstigste Zeit in 24 h“ werden erst bei Anzeige berechnet (je Angebot bis zu 192 Tarifauswertungen) – Werte unverändert
export function lazyTimes(o, next, ahead) {
  const def = (k, f) => Object.defineProperty(o, k, { enumerable: true, configurable: true, get() { const v = f(); Object.defineProperty(o, k, { value: v, enumerable: true, configurable: true, writable: true }); return v; }, set(v) { Object.defineProperty(o, k, { value: v, enumerable: true, configurable: true, writable: true }); } });
  def('next', next); def('ahead', ahead); return o;
}
function machineOffers(st, groups, date, now, fxRates = {}) {
  const out = [];
  const tz = stationTz(st), ev = new Map(), evalAt = i => { if (!ev.has(i)) { const r = st.rates[i], p = r && !/^PROFILE_/.test(r.tt || '') ? evalRate(r, date, tz) : null; ev.set(i, p && { p, i, r, old: machineStatus({ generated: st.gen, updated: r.u, now, vq: r.vq }).status === STATUS.OLD }); } return ev.get(i); };
  // 2.10: OCPI-Tarifart. AD_HOC_PAYMENT = gilt bei Ad-hoc-Zahlung; PROFILE_* = nur mit Ladeprofil (Smart Charging) -> nicht als Ad-hoc-Preis.
  // 3.9.7: je Ladepunkt entschieden: Der ausdrückliche Ad-hoc-Tarif geht jedem anderen vor (auch einem ohne Tarifart), solange er gilt. Bleiben danach verschiedene Preise für denselben
  // Ladepunkt übrig, ist offen, welcher zutrifft: Es zählt der teuerste als Obergrenze, die übrigen bleiben als abweichende Meldung sichtbar und werden nie verglichen.
  const use = new Map(), put = (i, role, g, clash = null) => { const k = `${i}|${role}`; if (!use.has(k)) use.set(k, { i, role, gs: [], clash }); use.get(k).gs.push(g); };
  const full = x => x.p.energy * (x.r.vq === 'unklar' ? x.r.vhi || 1.21 : 1), load = (x, min = 90) => 30 * full(x) + x.p.session + timeFee(x.p.minute, min), late = x => load(x, 720) + (x.p.idle?.v || 0) * 60, same = x => JSON.stringify([x.p, x.r.cur, x.r.vq]);
  const odd = x => fx(x.p.energy, x.r.cur, fxRates) == null || !!priceSanity({ energy: fx(x.p.energy, x.r.cur, fxRates), energyHi: x.r.vq === 'unklar' ? fx(x.p.energy, x.r.cur, fxRates) * (x.r.vhi || 1.21) : null, session: x.p.session, minute: x.p.minute, rate: x.r });
  for (const g of groups) {
    const ix = [...new Set(g.r || [])].filter(i => st.rates[i]), now1 = ix.map(evalAt).filter(Boolean), adhoc = now1.filter(x => x.r.tt === 'AD_HOC_PAYMENT' && !x.old && !odd(x));
    const all = adhoc.length ? adhoc : now1, by = new Map(); // gleichlautende Meldungen nur einmal, die jüngste
    for (const x of all) { const k = same(x), o = by.get(k); if (!o || String(x.r.u || '') > String(o.r.u || '')) by.set(k, x); }
    // Ein unplausibler Wert (Cent statt Euro, 0 € ohne Gebühr) führt nie und bildet keine Obergrenze, solange ein plausibler vorliegt; der Widerspruch bleibt am Preis stehen
    const few = [...by.values()], good = few.filter(x => !odd(x)), out1 = good.length && good.length < few.length ? few.filter(x => !good.includes(x)) : [];
    const cur0 = x => x.r.cur || 'EUR', L = (out1.length ? good : few).sort((a, b) => a.old - b.old || load(b) - load(a) || late(b) - late(a) || a.i - b.i), A = [...L, ...out1], one = A.every(x => cur0(x) === cur0(L[0])), far = f => Math.max(...A.map(f)) - Math.min(...A.map(f)) > .005; // veraltete Angaben führen nie, begrenzen den Preis aber nach oben
    const fee = x => JSON.stringify([x.p.session, x.p.minute, x.p.idle]), what = !one || far(x => x.p.energy) ? 'kwh' : new Set(A.map(fee)).size > 1 ? 'fee' : far(full) ? 'vat' : '', E = [...new Set(A.map(x => x.p.energy))].sort((a, b) => a - b), dec = what === 'kwh' && new Set(E.map(v => v.toFixed(2))).size < E.length ? 4 : 2;
    const diff = !L[0]?.old && !!what, clash = diff ? { text: what === 'kwh' ? A.map(x => [x.p.energy, cur0(x)]).filter((x, i, l) => l.findIndex(y => y[0] === x[0] && y[1] === x[1]) === i).sort((a, b) => a[0] - b[0]).map(([v, c], i, l) => v.toFixed(dec).replace('.', ',') + (one ? i === l.length - 1 ? ` ${c}/kWh` : '' : ` ${c}/kWh`)).join(' / ') : what === 'fee' ? 'gleicher kWh-Preis, verschiedene Nebengebühren' : 'gleicher kWh-Preis, MwSt. verschieden angegeben', hi: one ? Math.max(...L.map(full)) : 0, odd: out1.length > 0 } : null;
    (diff || L[0]?.old ? L : [L.find(x => x.p.clash) || L[0]].filter(Boolean)).forEach((x, n) => put(x.i, diff ? (n ? 'neben' : 'hoch') : '', g, clash)); for (const x of out1) put(x.i, diff ? 'neben' : '', g, clash);
    if (!now1.length) for (const i of ix) if (!/^PROFILE_/.test(st.rates[i].tt || '')) put(i, '', g);
  }
  for (const { i, role, gs, clash } of use.values()) { // 2.10: Preis gilt nur für diese Ladepunkte (Leistung/Stromart nicht mischen)
    const rate = st.rates[i], p1 = evalAt(i)?.p, gone = p1 ? null : lapsedRate(rate, date, tz), p0 = p1 || gone; if (!p0) continue; // 3.9.1: Preis abgelaufen, Nachfolger noch nicht gemeldet – letzten Stand mit Enddatum zeigen, nicht vergleichen
    const cur = rate.cur || 'EUR', cv = v => v == null ? null : fx(v, cur, fxRates);
    const p = cur === 'EUR' ? p0 : { ...p0, energy: cv(p0.energy), session: cv(p0.session) || 0, minute: p0.minute && { ...p0.minute, v: cv(p0.minute.v), cap: p0.minute.cap != null ? cv(p0.minute.cap) : null, ...(p0.minute.more ? { more: p0.minute.more.map(x => ({ ...x, v: cv(x.v) })) } : {}) }, idle: p0.idle && { ...p0.idle, v: cv(p0.idle.v) } };
    if (p.energy == null) continue; // kein Wechselkurs -> kein erfundener Europreis
    const q = gone ? { status: STATUS.OLD, why: `Der gemeldete Preis galt bis ${gone.until.toLocaleDateString('de-DE', { timeZone: tz })}; ein neuer Preis liegt noch nicht vor` } : rate.last ? { status: STATUS.OLD, why: `Letzter bekannter Preis der Qwello-Preissuche vom ${new Date(rate.last).toLocaleDateString('de-DE')}; der laufende Abruf liefert derzeit keine auswertbaren Preise` } : machineStatus({ generated: st.gen, updated: rate.u, now, vq: rate.vq });
    const hiF = rate.vq === 'unklar' ? rate.vhi || 1.21 : null;
    // 3.9.7: Widerspruch in der Meldung oder Tarif nur für Karte/App (REGULAR) -> nie „bestätigt“
    const split = role ? `${role === 'hoch' ? 'Für denselben Ladepunkt sind verschiedene Preise gemeldet' : 'Abweichende Meldung für denselben Ladepunkt'} (${clash.text})${role === 'hoch' ? ` – gerechnet mit dem höchsten${clash.odd ? ' plausiblen' : ''}` : ' – nicht im Vergleich'}` : p0.clash ? `Der Betreiber meldet gleichzeitig ${p0.clash} – gerechnet mit dem höheren Wert` : null;
    if (q.status === STATUS.OK && split) Object.assign(q, { status: STATUS.HINT, why: split }); else if (split) q.why = `${split} · ${q.why}`;
    if (q.status === STATUS.OK && rate.tt === 'REGULAR') Object.assign(q, { status: STATUS.HINT, why: 'Vom Betreiber als Tarif mit Ladekarte oder App gemeldet – bei Direktzahlung kann der Preis abweichen' });
    const nx = () => { const nc = nextChange(rate, date, tz); return nc && cur !== 'EUR' ? { ...nc, energy: cv(nc.energy) } : nc; }, ahd = () => { const ah = cheapestAhead(rate, date, tz), a2 = ah && cur !== 'EUR' ? { ...ah, energy: cv(ah.energy) } : ah; return a2 && a2.energy != null && a2.energy < p.energy ? a2 : null; };
    out.push(lazyTimes({
      kind: st.isTesla ? 'tesla-adhoc' : 'adhoc', label: st.isTesla ? 'Ad-hoc-Preis (Fremdfahrzeuge/ohne Tesla-Konto)' : 'Ad-hoc-Preis (ohne Vertrag)',
      energy: p.energy, energyHi: hiF || (split && !gone) ? +Math.max(p.energy * (hiF || 1), role === 'hoch' ? cv(clash.hi) || 0 : 0).toFixed(4) : null, clash: split && !gone ? split : undefined, aside: role === 'neben' || undefined, minute: p.minute, session: p.session, idle: p.idle,
      cardOnly: rate.tt === 'REGULAR', status: q.status, why: (rate.q === 'qwello' ? q.why.replace(/^Offizielle AFIR-\/OCPI-Meldung des Betreibers/, 'Offizieller Direktpreis des Betreibers (Qwello-Preissuche)') : rate.q === 'qc' ? q.why.replace(/^Offizielle AFIR-\/OCPI-Meldung des Betreibers/, 'Offizielle Betreibermeldung im französischen QualiCharge-Register') : q.why) + (st.cc === 'DE' && rate.vq !== 'unklar' && !rate.ft && cur === 'EUR' ? ` · Bruttopreis inkl. 19 % MwSt. (netto ≈ ${(p.energy / 1.19).toFixed(3).replace('.', ',')} €/kWh)` : '') + (rate.ft ? ` · Preis aus dem Freitext der Betreibermeldung („${(rate.alt || '').slice(0, 80)}“) – MwSt-Ausweis nicht strukturiert gemeldet${rate.xf ? '; weitere Gebühren laut Text, nicht eingerechnet' : ''}` : '') + (cur !== 'EUR' ? ` · Originalpreis ${p0.energy.toFixed(4).replace('.', ',')} ${cur}/kWh, umgerechnet ${fxText(cur, fxRates)}` : '') + (rate.q === 'qwello' ? ` · Direktpreis laut offizieller Qwello-Preissuche (Energiepreis + Infrastruktur-Nutzungsgebühr; Zuordnung über Straße, Hausnummer, PLZ) · Infrastrukturgebühr läuft laut Qwello, solange das Fahrzeug verbunden ist – Gesamtkosten gelten bei Abstecken direkt nach Ladeende · ${(rate.p || []).some(c => c.t === 'min' && c.cap != null) ? 'Nachtdeckelung laut Tarif dieser Station' : 'ohne Nachtdeckelung (z. B. Berlin)'}${rate.mix ? ' – an dieser Adresse unterschiedliche Säulentarife, höherer Wert' : ''}` : '') + (rate.q === 'qc' ? ` · Tarif aus dem staatlichen QualiCharge-Register (OCPI je Ladepunkt, Licence Ouverte 2.0)${rate.vq === 'unklar' ? ' – MwSt-Ausweis nicht eindeutig, Obergrenze inkl. 20 % MwSt.' : ''}${rate.alt ? ` · „${rate.alt.slice(0, 120)}“` : ''}` : '') + (rate.tt === 'AD_HOC_PAYMENT' ? ' · Tarifart laut Betreiber: Ad-hoc-Zahlung' : rate.tt === 'REGULAR' ? ' · Tarifart laut Betreiber: regulär' : ''), adhocTariff: rate.tt === 'AD_HOC_PAYMENT', source: rate.q === 'qwello' ? 'Qwello – offizielle Preissuche' : rate.q === 'qc' ? 'QualiCharge-Tarifregister (Frankreich)' : SRC[MSRC[st.src] || 'ndw'].name, sourceUrl: rate.q === 'qwello' ? 'https://qwello.de/de/preise' : rate.q === 'qc' ? 'https://www.data.gouv.fr/datasets/infrastructures-de-recharge-pour-vehicules-electriques-donnees-ouvertes' : SRC[MSRC[st.src] || 'ndw'].info,
      vatIncl: rate.vq === 'unklar' ? null : true, updated: rate.u, fetched: rate.last || st.gen, last: rate.last ? 'Qwello' : undefined, currency: cur, feesUnknown: !!rate.xf, energyOrig: cur !== 'EUR' ? p0.energy : undefined, methods: null, payBasis: EU_AFIR(st.cc) ? 'afir' : null, payText: EU_AFIR(st.cc) ? PAY.adhoc : PAY.unknown, payStatus: STATUS.HINT,
      alt: rate.alt || null, rate, tz, grp: grpOf(gs), step: !gone && stepsSoon(rate, date, tz), priceAt: t => cv(evalRate(rate, t, tz)?.energy ?? null),
    }, nx, ahd));
  }
  return out;
}

// 3.8.2: Kennung geändert (Datenquelle gewechselt)? Nähe allein genügt nicht – sonst wandert der Preis zum Nachbarbetreiber am selben Standort.
function sameStation(e, st) {
  if (!e.lat || /tesla/i.test(e.operator || '') !== (!!st.isTesla || /tesla/i.test(st.op || ''))) return false;
  const d = haversine(e, st);
  if (opTokens(e.operator).size && opTokens(st.op).size) return d < 0.15 && (sameOperator(e.operator, st.op) || sameFamily(e.operator, st.op));
  return d < 0.025; // eine Seite ohne Betreiberangabe: nur die unmittelbar selbe Stelle
}

export function researchMatches(e, st, groups) {
  // 3.9.7: frühere Kennung (ohne oder mit anderem Betreiberzusatz) zählt nur am selben Ort; ohne Koordinaten nur beim selben Betreiber, weil dieselbe Nummer mehreren gehört
  if (e.stationId) { const d = e.lat ? haversine(e, st) : null, nr = String(e.stationId).split('~')[0] === (st.rid || st.id); return (e.stationId === st.id && !(d > 1)) || (nr && (d == null ? sameOperator(e.operator, st.op) : d < .05)) || sameStation(e, st); }
  if (e.country && e.country !== '*' && st.cc && e.country !== st.cc) return false;
  if (e.country && e.country !== '*' && !st.cc) return false;
  let re; try { re = new RegExp(e.match || e.operator, 'i'); } catch { return false; }
  if (!re.test(st.op) && !re.test(st.name)) return false;
  return groups.some(g => (!e.current || e.current === '*' || g.cur === e.current) && (!e.minKw || (g.kw || 0) >= e.minKw) && (!e.maxKw || (g.kw || 0) <= e.maxKw));
}

function researchOffer(e, now, fxRates, date, tz) {
  const hm = localParts(date, tz).hm;
  if (e.window && !(e.window.from <= hm && hm < e.window.to) && !(e.window.from > e.window.to && (hm >= e.window.from || hm < e.window.to))) return null;
  // 2.17: Wochentage (1 = Mo … 7 = So, Ortszeit der Station)
  if (Array.isArray(e.days) && e.days.length) { const wd = ({ Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 })[new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: tz || 'Europe/Berlin' }).format(date)]; if (!e.days.includes(wd)) return null; }
  const q = researchStatus(e, now, date, tz);
  const conv = fx(e.energy, e.currency, fxRates);
  const status = conv == null ? STATUS.UNK : q.status;
  return {
    kind: e.kind || 'adhoc', label: e.label || (e.kind && e.kind !== 'adhoc' ? KIND_LABEL[e.kind] || e.kind : 'Ad-hoc-Preis (ohne Vertrag)'),
    own: e.origin === 'user' || /^user-/.test(e.id || ''), userEntry: e.origin === 'user' || /^user-/.test(e.id || ''), specific: !!(e.window || (Array.isArray(e.days) && e.days.length)), requires: e.requires || null, membership: e.membership || null, preauth: e.preauth ?? null, payUrl: e.payUrl || null, vatIncl: e.vatIncl, window: e.window || null, validUntil: e.validUntil || null,
    energy: conv, energyOrig: e.energy, currency: e.currency || 'EUR', minute: e.minute ? { v: fx(e.minute.v, e.currency, fxRates), from: e.minute.from || 0, cap: e.minute.cap ?? null } : null,
    session: fx(e.session || 0, e.currency, fxRates) || 0, status, why: conv == null ? `Kein Wechselkurs für ${e.currency} hinterlegt` : q.why,
    source: e.source?.title || (e.origin === 'user' ? 'Eigene Erfassung' : 'Recherche'), sourceUrl: e.source?.url || null, updated: e.sourceDate || null, fetched: e.checked,
    methods: e.payment || (e.kind === 'tesla' ? ['tesla'] : null), payText: e.paymentText || (e.payment ? e.payment.map(m => METHOD_LABEL[m] || m).join(', ') : (e.kind === 'tesla' ? PAY.tesla : e.kind === 'average' ? 'Durchschnittswert – kein Zahlungsweg zuordenbar' : PAY.unknown)),
    payStatus: e.payment ? q.status : STATUS.UNK, researchId: e.id, upTo: !!e.upTo, note: e.note || null, scope: e.stationId ? 'Standort' : `Betreiber ${e.operator}${e.country && e.country !== '*' ? ' in ' + e.country : ''}${e.current && e.current !== '*' ? ' (' + e.current.toUpperCase() + ')' : ''}`,
  };
}

// Alle Angebote einer Station + das für den Nutzer maßgebliche (best)
export function offersFor(st, { date, now, filters, research, profile, fxRates, contracts = null, tariffMode = 'all', total = null }) {
  const exact = e => e.stationId === st.id || !!st.ids?.includes(e.stationId);
  // 3.8.2: Meldet keine Quelle die Leistung, zählt die selbst abgelesene dieser Station (nur auf diesem Gerät, als solche gekennzeichnet)
  const ownKw = (st.groups || []).some(g => !g.kw) ? research.filter(e => e.stationKw && e.stationId && researchMatches(e, st, [])).sort((a, b) => exact(b) - exact(a) || String(b.checked || '').localeCompare(String(a.checked || '')))[0]?.stationKw : null;
  if (ownKw) st = { ...st, groups: st.groups.map(g => g.kw ? g : { ...g, kw: ownKw, cur: g.cur === 'unk' ? (ownKw > 22 ? 'dc' : 'ac') : g.cur }) };
  let groups = matchingGroups(st, filters), unsure = false;
  if (!groups.length) { const u = unsureGroups(st, filters); if (u.length) { groups = u; unsure = true; } }
  const all = machineOffers(st, groups, date, now, fxRates);
  // 3.9.7: Mehrere eigene Ablesungen derselben Art (frühere Kennung, Nachbarsäule desselben Betreibers): die an genau dieser Station gilt, sonst die jüngste – die übrigen bleiben sichtbar, ohne mitzurechnen
  const mine = new Map();
  for (const e of research) if (researchMatches(e, st, groups)) {
    const o = researchOffer(e, now, fxRates, date, stationTz(st)); if (!o) continue; all.push(o); if (!e.stationId || !String(e.id).startsWith(`user-${e.stationId}-`)) continue;
    const k = String(e.id).slice(6 + String(e.stationId).length), x = { o, r: `${+exact(e)}|${e.checked || ''}` }, a = mine.get(k); if (!a || x.r >= a.r) { if (a) a.o.aside = true; mine.set(k, x); } else o.aside = true;
  }
  if (st.src === 'ocm' && st.usageCost) {
    const p = parseFreeText(st.usageCost);
    const age = st.verified ? (now - new Date(st.verified)) / 864e5 : Infinity;
    if (p && p.energy != null) all.push({ kind: 'adhoc', label: 'Preisangabe Community (OCM)', energy: p.energy, currency: 'EUR', session: 0, minute: null, status: age <= 90 ? STATUS.HINT : STATUS.OLD, why: age <= 90 ? 'Community-Angabe, nicht amtlich' : `Community-Angabe, zuletzt bestätigt ${st.verified ? new Date(st.verified).toLocaleDateString('de-DE') : 'nie'}`, source: SRC.ocm.name, sourceUrl: st.ocmUrl, updated: st.verified, fetched: now.toISOString(), methods: null, payText: PAY.unknown, payStatus: STATUS.UNK, freeText: st.usageCost });
    else all.push({ kind: 'info', label: 'Preistext (OCM)', energy: null, status: p?.obsolete ? STATUS.OLD : STATUS.UNK, why: p?.obsolete ? 'Angabe in Kuna (vor 2023) – veraltet' : 'Nicht als €/kWh auswertbar', source: SRC.ocm.name, sourceUrl: st.ocmUrl, freeText: st.usageCost, payText: PAY.unknown, payStatus: STATUS.UNK });
  }
  // 2.8: persönliche Vertragstarife (nur eigenes Netz des Anbieters belegt zuordenbar)
  if (contracts?.catalog) all.push(...contractOffers(st, groups, contracts.catalog, contracts.mine, now, fxRates, date));
  // Tesla: nur der Tesla-Fahrertarif zählt. Fremdfahrzeugpreise sind nie Ersatz oder Obergrenze.
  if (st.isTesla) {
    if (st.kwi) { for (const w of ['T', 'N']) { const o = kwiOffer(st.kwi, w, date, now, fxRates); if (o) all.push(o); } }
    for (const o of all) if (o.kind === 'tesla-adhoc') o.label = 'Preis für Fremdfahrzeuge (nur Vergleich, gilt nicht für Tesla-Fahrer)';
    if (!all.some(o => o.kind === 'tesla' && o.energy != null)) all.push({ kind: 'tesla-unknown', label: 'Tesla-Fahrertarif', energy: null, status: STATUS.UNK, why: 'Für diesen Supercharger liegt kein belegter Fahrertarif vor. Der Preis für Fremdfahrzeuge wird bewusst nicht verwendet.', source: '–', payText: PAY.tesla, payStatus: STATUS.OK, methods: ['tesla'] });
  }
  const tz = stationTz(st);
  // 2.26: auffällige/ungeklärte Preise nie bestätigt und nie als Entscheidungsgrundlage (Status UNBEKANNT = nicht rankbar); Angabe bleibt zur Transparenz sichtbar
  for (const o of all) { const bad = priceSanity(o); if (bad) { o.sanity = bad; o.status = STATUS.UNK; o.why = `Preis nicht bestätigt: ${bad}. ${o.why || ''}`.trim(); } }
  for (const o of all) {
    const u = usability(o, st, profile); o.use = u.level; o.useText = u.text; o.payOk = u.level === 'nein' ? false : u.level === 'unklar' ? null : true; o.tz ||= tz;
    // 2.10: Zahlungsweg-Text aus denselben Daten wie die Zahlungsmatrix (kein „unbekannt“ neben „Zahlung belegt“)
    if (o.payText === PAY.unknown && u.pm?.known) o.payText = payTextFrom(u.pm);
  }
  const pool = all.filter(o => RANKABLE(o.status) && o.energy != null && !o.aside && o.payOk !== false && o.kind !== 'average' && !(tariffMode === 'adhoc' && o.mine) && (st.isTesla ? o.kind === 'tesla' : o.kind !== 'tesla'));
  // Vorrang: eigene Erfassung > Maschinendaten > Recherche > Community; innerhalb gleicher Stufe günstigster
  // 2.10: offizielle Betreiberpreislisten (Katalog) gleichrangig mit Registerdaten und eigenen Verträgen -> günstigste nutzbare Zahlung gewinnt
  // 2.19: userEntry = eigene Ablesung (own bedeutet bei Katalogangeboten „Eigennetz“ und gibt keinen Vorrang)
  // 3.9.4: Die selbst abgelesene Direktzahlung ersetzt andere Ad-hoc-Angaben, nicht den günstigeren eigenen Vertrag – mit ihm zahlt man weniger
  // Maßstab ist die Ablesung, die ohne Vertrag gelten würde (nutzbar, dann Zeitfenster, dann Preis). Mit Startgebühr kann ein Vertrag trotz kleinerem kWh-Preis teurer sein -> dann bleibt die Ablesung vorn
  const ownAdhoc = pool.filter(o => o.userEntry && o.kind === 'adhoc').sort((a, b) => (RECOMMENDABLE(a.use) ? 0 : 1) - (RECOMMENDABLE(b.use) ? 0 : 1) || (b.specific ? 1 : 0) - (a.specific ? 1 : 0) || (a.energyHi ?? a.energy) - (b.energyHi ?? b.energy))[0];
  // 3.9.7: Hat eines der Angebote Zeit- oder Startgebühren, entscheidet der Gesamtbetrag des Ladevorgangs, nicht der kWh-Preis allein
  const kw = Math.max(0, ...groups.map(g => g.kw || 0)), byTotal = total && pool.length > 1 && pool.some(o => o.session || o.minute?.v), sums = new Map(), val = o => { if (!byTotal) return o.energyHi ?? o.energy; if (!sums.has(o)) sums.set(o, total(o, kw, groups)); return sums.get(o); };
  const cheaperOwn = o => !!ownAdhoc && o.mine && !o.userEntry && (byTotal || !o.session) && val(o) <= val(ownAdhoc);
  const prio = o => (cheaperOwn(o) || o.userEntry || o.source === 'Eigene Erfassung' ? 0 : (o.kind === 'adhoc' && (o.source === SRC.afir.name || o.source === SRC.ndw.name || o.source === 'Qwello – offizielle Preissuche' || o.source === 'QualiCharge-Tarifregister (Frankreich)')) || o.mine || o.official ? 1 : o.kind === 'tesla' ? 0 : o.source === SRC.ocm.name ? 3 : 2);
  // 2.17: eigene Ablesung für ein bestimmtes Zeitfenster/Wochentag geht der allgemeinen eigenen Ablesung derselben Station vor
  pool.sort((a, b) => (RECOMMENDABLE(a.use) ? 0 : 1) - (RECOMMENDABLE(b.use) ? 0 : 1) || prio(a) - prio(b) || (a.userEntry && b.userEntry && a.kind === b.kind ? (b.specific ? 1 : 0) - (a.specific ? 1 : 0) : 0) || val(a) - val(b));
  const best = pool[0] || null;
  let points = groups.reduce((s, g) => s + (g.n || 0), 0);
  if (st.npoints && groups.length === st.groups.length) points = Math.min(points, st.npoints); // OCM: Anschlüsse ≠ gleichzeitig nutzbare Ladepunkte
  // 3.5: Open Charge Map meldet bei Superchargern oft „1 Ladepunkt“ für den ganzen Standort – dann gilt die Stellplatzzahl des Tesla-Standortverzeichnisses
  if (st.src === 'ocm' && st.isTesla && st.kwi?.stalls > points) points = st.kwi.stalls;
  return { all, best, groups, maxKw: kw, points, unsure, ownKw: ownKw || null };
}
