// Infrastruktur & Ladekomfort (2.4): Toiletten, Gastronomie, Einkauf, Grünflächen, Wetterschutz rund um Ladestationen.
// Daten: eigene, wöchentlich aus Geofabrik-OSM-Auszügen gebaute Kacheln (data/poi, ODbL) – keine Live-Abfrageserver,
// keine Abfragen beim Verschieben der Karte. Geladen wird nur für Empfehlungen, geöffnete Stationen und aktive Filter;
// Kacheln bleiben im Gerätespeicher (Cache Storage), bis ein neuer Datenstand erscheint.
import { dataUrl, fetchIn } from './config.js';
import { haversine, tilesForRadius } from './core.js';
import { wcOf } from './wish.js';

export const DEG = 0.1;
// Höchstes unterstütztes Infrastruktur-Datenformat (meta.schema); geprüft von pipeline/check_poi.py vor Übernahme/Veröffentlichung
export const POI_SCHEMA_MAX = 3;
export const RADII = [100, 250, 500, 1000];
export const WALK_FACTOR = 1.3; // Fußweg ≈ Luftlinie × 1,3 (Schätzung, keine Fußgänger-Route)
// 3.5: einheitliche Vektorsymbole (24er-Raster, Strichstärke 1,9, Farbe des Textes) statt Emojis – auf iPhone und im Tesla-Browser gleich
const svg = d => `<svg class="ic" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d}</svg>`;
export const CATS = {
  t: { sym: svg('<circle cx="7" cy="4.6" r="1.9"/><path d="M4.4 9h5.2v6H8.6v6H5.4v-6h-1z"/><circle cx="17" cy="4.6" r="1.9"/><path d="M17 9l3.2 7h-1.7v5h-3v-5h-1.7z"/><path d="M12 3v18"/>'), name: 'Toilette', short: 'WC' },
  r: { sym: svg('<path d="M5 3v5.5a3 3 0 0 0 6 0V3M8 3v18"/><path d="M18.5 21V3c-2.6 1.4-3.5 4.6-3.5 9h3.5"/>'), name: 'Restaurant/Imbiss', short: 'Essen' },
  c: { sym: svg('<path d="M4 9.5h12.5V15a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16.5 11h1.3a2.7 2.7 0 0 1 0 5.4h-1.5M8 3.2v3M12.3 3.2v3"/>'), name: 'Café/Bäckerei', short: 'Café' },
  s: { sym: svg('<path d="M2.5 4H5l2.3 11h10.4L20 7.5H6"/><circle cx="8.8" cy="19.3" r="1.5"/><circle cx="16.4" cy="19.3" r="1.5"/>'), name: 'Einkauf', short: 'Einkauf' },
  g: { sym: svg('<path d="M12 21v-6M9 15.5a4 4 0 0 1-2-7.2 5 5 0 0 1 10 0 4 4 0 0 1-2 7.2z"/>'), name: 'Grünfläche', short: 'Grün' },
  d: { sym: svg('<path d="M3 12a9 9 0 0 1 18 0zM12 12v6.5a2 2 0 0 0 4 0"/>'), name: 'Wetterschutz', short: 'Dach' },
};
const ART = {
  wc: 'öffentliche Toilette', cafe: 'Café', ice_cream: 'Eiscafé', bakery: 'Bäckerei', pastry: 'Konditorei',
  restaurant: 'Restaurant', fast_food: 'Imbiss', biergarten: 'Biergarten', food_court: 'Food-Court',
  supermarket: 'Supermarkt', convenience: 'Lebensmittel/Späti', kiosk: 'Kiosk', department_store: 'Kaufhaus', mall: 'Einkaufszentrum',
  chemist: 'Drogerie', variety_store: 'Sonderpostenmarkt', fuel: 'Tankstelle (Shop)',
  park: 'Park', picnic_site: 'Picknickplatz', village_green: 'Grünfläche', recreation_ground: 'Freizeitgelände',
  'multi-storey': 'Parkhaus', underground: 'Tiefgarage', services: 'Raststätte', rest_area: 'Rastplatz mit Toilette',
};
const IN = { fuel: 'Tankstelle', restaurant: 'Restaurant', cafe: 'Café', fast_food: 'Imbiss', mall: 'Einkaufszentrum', supermarket: 'Supermarkt', department_store: 'Kaufhaus',
  parking: 'Parkplatz', hotel: 'Hotel', attraction: 'Sehenswürdigkeit', townhall: 'Rathaus', library: 'Bibliothek', museum: 'Museum', place_of_worship: 'Kirche', bar: 'Bar', pub: 'Kneipe', train_station: 'Bahnhof', shelter: 'Unterstand' };
export function artName(r) {
  if (ART[r[1]]) return ART[r[1]];
  if (r[1].startsWith('shelter')) return { public_transport: 'Wartehäuschen', picnic_shelter: 'Schutzhütte (Picknick)', weather_shelter: 'Wetterschutzhütte' }[r[1].split(':')[1]] || 'Unterstand';
  if (r[1].startsWith('cs:')) return 'Ladeplatz überdacht';
  if (r[1].startsWith('in:')) { const v = r[1].split('=')[1] || ''; return 'Toilette in ' + (IN[v] || v.replace(/_/g, ' ') || 'Einrichtung'); }
  return r[1];
}

// ---------- Öffnungszeiten: siehe oh.js (Ortszeit, Feiertage, über Mitternacht) ----------
import { parseOH, ohState } from './oh.js';
export { parseOH, ohState };

// ---------- Entfernungen ----------
// Abstand Punkt–Fläche in m (0 = innerhalb); Fläche als flache Liste [lat,lon,lat,lon,…]
export function distToPoly(pt, flat) {
  const k = Math.cos(pt.lat * Math.PI / 180), X = (lat, lon) => [(lon - pt.lon) * 111320 * k, (lat - pt.lat) * 110570];
  const P = []; for (let i = 0; i + 1 < flat.length; i += 2) P.push(X(flat[i], flat[i + 1]));
  let inside = false, best = Infinity;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [xi, yi] = P[i], [xj, yj] = P[j];
    if ((yi > 0) !== (yj > 0) && 0 < (xj - xi) * (0 - yi) / (yj - yi) + xi) inside = !inside;
    const dx = xj - xi, dy = yj - yi, L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, -(xi * dx + yi * dy) / L)) : 0;
    best = Math.min(best, Math.hypot(xi + t * dx, yi + t * dy));
  }
  return inside ? 0 : best;
}

// ---------- Zusammenfassung je Station ----------
// recs: Datensätze der Kacheln rund um die Station. Liefert Einträge im Umkreis (Luftlinie) mit Öffnungszustand.
export const ONSITE_M = 75; // „direkt am Ladestandort“: ≤ 75 m Luftlinie vom Ladeplatz oder gleiche Adresse wie die Ladestation
const addrKey = a => { const m = String(a || '').split(',')[0].toLowerCase().replace(/ß/g, 'ss').replace(/strasse/g, 'str').replace(/str\./g, 'str').replace(/\s+/g, ' ').trim().match(/^(.*?)\s*(\d+\s*[a-z]?)$/); return m ? m[1].replace(/[^a-z0-9äöü]/g, '') + '|' + m[2].replace(/\s/g, '') : ''; };
const nearC = new WeakMap(); // Einträge im Umkreis mit Entfernung: hängen nicht von der Ankunftszeit ab
function nearOf(st, recs, radiusM) {
  const h = nearC.get(recs), k = `${radiusM}|${(st.nav || st).lat}|${(st.nav || st).lon}|${st.addr || ''}`; if (h?.k === k) return h.items;
  const dLat = radiusM / 111000 + 1e-6, seen = new Set(), items = [], p0 = st.nav || st, stAddr = addrKey(st.addr);
  for (const r of recs) {
    const x = r[6] || {}; if (!Array.isArray(x.p) && Math.abs(r[2] - p0.lat) > dLat) continue; // außerhalb des Umkreises (Breitengrad) – ohne Entfernungsrechnung
    const key = x.id || `${r[0]}${r[2]},${r[3]}`; if (seen.has(key)) continue; seen.add(key);
    const d = Array.isArray(x.p) ? distToPoly(p0, x.p) : haversine(p0, { lat: r[2], lon: r[3] }) * 1000;
    if (d > radiusM) continue;
    const sameAddr = !!stAddr && !!x.ad && addrKey(x.ad) === stAddr;
    items.push({ key, kat: r[0], art: artName(r), raw: r[1], name: r[4] || '', oh: r[5] || '', d: Math.round(d), lat: r[2], lon: r[3], x, onsite: d <= ONSITE_M || sameAddr, sameAddr });
  }
  items.sort((a, b) => a.d - b.d); nearC.set(recs, { k, items }); return items;
}
export function comfortOf(st, recs, radiusM, date, cc = st.cc || 'DE') {
  const items = nearOf(st, recs, radiusM).map(i => ({ ...i, state: i.kat === 'g' || i.kat === 'd' ? null : ohState(i.oh, date, { cc }) }));
  const has = {};
  for (const i of items) (has[i.kat] ||= []).push(i);
  // je Kategorie: nächstgelegene Einrichtung und – falls verschieden – nächstgelegene laut Öffnungszeiten geöffnete
  const best = {};
  for (const [k, list] of Object.entries(has)) {
    if (k === 'g' || k === 'd') { best[k] = { near: list[0] }; continue; }
    const open = list.find(i => i.state?.known && i.state.open);
    best[k] = { near: list[0], open: open && open !== list[0] ? open : null, nearIsOpen: !!(list[0].state?.known && list[0].state.open) };
  }
  // Toiletten in Gastronomie/Tankstellen (toilets=yes) zählen mit – gekennzeichnet als „für Gäste“ bzw. laut Angabe
  const wcIn = items.filter(i => i.kat !== 't' && i.x.wc === 'yes');
  const covered = items.find(i => i.kat === 'd' && ((i.raw.startsWith('cs:') && i.d <= 40) || ((i.raw === 'multi-storey' || i.raw === 'underground') && i.d === 0 && i.x.p)));
  return { items, has, best, onsite: items.filter(i => i.onsite), wcIn, covered, radiusM, when: date };
}
// Alter der Öffnungszeiten-Prüfung (OSM check_date)
export function checkAge(cd, now = new Date()) {
  if (!cd) return null;
  const t = new Date(cd.length === 7 ? cd + '-01' : cd); if (isNaN(t)) return null;
  const y = (now - t) / (365.25 * 864e5);
  return { date: cd, years: y, old: y > 2 };
}
export const toiletAny = cf => !!(cf.has.t?.length || cf.wcIn.length);
export const foodAny = cf => !!(cf.has.c?.length || cf.has.r?.length);
export const shopAny = cf => !!cf.has.s?.length;
const openish = i => i.state?.known ? i.state.open : null;
// „Komfortstopp“: Toilette + Essen/Einkauf, das zur Ankunft geöffnet ist (oder unbekannt), Punkte für Nähe
export function comfortScore(cf) {
  if (!cf) return 0;
  let s = 0;
  if (toiletAny(cf)) s += 2;
  const fo = [...(cf.has.c || []), ...(cf.has.r || []), ...(cf.has.s || [])];
  if (fo.some(i => openish(i) === true)) s += 2; else if (fo.some(i => openish(i) === null)) s += 1;
  if (cf.has.g?.length) s += 0.5;
  if (cf.has.d?.length || cf.covered) s += 0.5;
  return s;
}
// 3.5: Infrastruktur eines Ladestopps auf einen Blick: WC, Essen, Café, Einkauf – je genau ein Zustand, zur voraussichtlichen Ankunft.
// open/yes = eingetragen (Öffnung belegt bzw. unbekannt) · closed = laut Öffnungszeiten bei Ankunft geschlossen oder nicht zugänglich · unk = kein Eintrag/keine Daten (heißt nicht „gibt es nicht“) · load = wird geladen
export const ICO = { pin: svg('<path d="M12 21s6.5-5.8 6.5-11a6.5 6.5 0 0 0-13 0c0 5.2 6.5 11 6.5 11z"/><circle cx="12" cy="10" r="2.3"/>'), card: svg('<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3 10h18"/>'), bolt: svg('<path d="M13 3L5.5 13.5H11L10 21l8-11h-5.5z"/>') };
export const INFRA = ['t', 'r', 'c', 's'];
export function infraOf(st, radius, at = new Date()) {
  const recs = recsFor(st, radius); if (!recs) return INFRA.map(k => ({ k, state: 'load' }));
  if (recs.nodata) return INFRA.map(k => ({ k, state: 'unk', nodata: true }));
  const cf = comfortOf(st, recs, radius, at);
  return INFRA.map(k => {
    const l = (k === 't' ? [...(cf.has.t || []), ...cf.wcIn] : cf.has[k] || []).map(i => {
      const a = k === 't' ? (i.kat === 't' && i.x.wc !== 'yes' ? i.x.a : i.x.wa) : null, inside = k === 't' && i.kat !== 't';
      const shut = (i.state?.known && !i.state.open) || /^(no|private)$/.test(a || ''), guest = k === 't' && (a === 'customers' || (inside && a !== 'yes'));
      return { i, shut, guest, open: !!(i.state?.known && i.state.open), rank: (shut ? 1e6 : 0) + i.d + (guest ? 40 : 0) + (i.state?.known ? 0 : 60) };
    }).sort((x, y) => x.rank - y.rank), b = l[0];
    // 3.6: kein eingetragenes (oder nur ein geschlossenes) WC – möglicher Standort mit üblicherweise vorhandenem Kunden-WC: immer als Vermutung gekennzeichnet
    if (k === 't' && (!b || b.shut)) { const m = wcOf(cf).find(x => !x.sure); if (m) return { k, state: 'maybe', d: m.i.d, onsite: m.i.onsite, name: m.i.name || m.i.art, art: m.i.art, guest: true, wc: 'WC vermutet (nicht eingetragen), meist für Kunden bzw. Gäste', oh: m.i.state?.text || '' }; }
    return b ? { k, state: b.shut ? 'closed' : b.open ? 'open' : 'yes', d: b.i.d, onsite: b.i.onsite, name: b.i.name || b.i.art, art: b.i.art, guest: b.guest, wc: k === 't' ? toiletText(b.i) : '', oh: b.i.state?.text || '' } : { k, state: 'unk' };
  });
}
const escA = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function infraHtml(st, radius, at, { failed = false } = {}) { // failed: Laden beendet – was jetzt fehlt, ist unbekannt
  const m = d => `${Math.max(10, Math.round(d / 10) * 10)} m`;
  return `<span class="infra" data-infra="${escA(st.id)}" role="group" aria-label="Infrastruktur bis ${radius} m">${infraOf(st, radius, at).map(x => { if (failed && x.state === 'load') x = { k: x.k, state: 'unk', nodata: true };
    const n = CATS[x.k], near = (x.d ?? 0) < 10, w = near ? 'vor Ort' : m(x.d), sub = x.state === 'load' ? '…' : x.state === 'unk' ? 'unbekannt' : x.state === 'closed' ? 'geschlossen' : x.state === 'maybe' ? `evtl. · ${near ? 'hier' : w}` : x.guest ? `Gäste · ${near ? 'hier' : w}` : x.state === 'open' ? `offen · ${near ? 'hier' : w}` : w;
    const full = x.state === 'load' ? 'wird geladen' : x.state === 'unk' ? (x.nodata ? 'für dieses Gebiet liegen keine Daten vor' : `bis ${radius} m kein Eintrag in OpenStreetMap – kann trotzdem vorhanden sein`) : `${x.name}${x.art && x.art !== x.name ? ` (${x.art})` : ''}, ${x.d} m Luftlinie${x.oh ? `, ${x.oh}` : x.k === 't' ? '' : ', Öffnungszeiten unbekannt'}${x.wc ? `, ${x.wc}` : ''}`;
    return `<span class="inf" data-k="${x.k}" data-s="${x.state}" title="${escA(`${n.name}: ${full}`)}"><span class="inf-h">${n.sym}<b>${n.short}</b></span><small>${sub}</small></span>`;
  }).join('')}</span>`;
}
export function toiletText(i) {
  if (i.kat === 't' && i.x.wc !== 'yes') {
    const a = { yes: 'öffentlich', public: 'öffentlich', customers: 'nur für Kunden', permissive: 'geduldet', destination: 'für Besucher' }[i.x.a] || (i.x.a ? i.x.a : 'Zugang unbekannt');
    const f = i.x.f === 'no' ? 'kostenlos' : i.x.f === 'yes' ? 'gebührenpflichtig' + (i.x.ch ? ` (${i.x.ch})` : '') : 'Gebühr unbekannt';
    const w = i.x.w === 'yes' ? ' · rollstuhlgerecht' : i.x.w === 'limited' ? ' · eingeschränkt rollstuhlgerecht' : i.x.w === 'no' ? ' · nicht rollstuhlgerecht' : '';
    return `${a} · ${f}${w}${i.x.b === 'yes' ? ' · Wickeltisch' : ''}`;
  }
  const a = { yes: 'öffentlich', customers: 'für Gäste', permissive: 'geduldet' }[i.x.wa] || 'Zugang laut OSM nicht angegeben (meist für Gäste)';
  return `Toilette im Betrieb · ${a}${i.x.wf === 'no' ? ' · kostenlos' : i.x.wf === 'yes' ? ' · gebührenpflichtig' : ''}`;
}

// ---------- Laden & Gerätespeicher ----------
const BASE = dataUrl('data/poi');
const CACHE = 'cc2-poi';
const mem = new Map(); // Kachel -> Promise<Array>
let metaP = null, metaT = 0, metaOk = null;
export const poiStats = { fetched: 0, fromDevice: 0, failed: 0, stale: 0 };
const hasCaches = () => typeof caches !== 'undefined' && typeof location !== 'undefined' && /^https:|^http:\/\/(localhost|127\.)/.test(location.href);
// 3.9.0: Der Datenstand gilt 15 min (vorher bis zum Neuladen der Seite: eine offene Seite sah neue Stationen nie). Bei Ausfall gilt der geladene bzw. auf dem Gerät liegende Stand
// und wird nach 30 s erneut angefragt; ohne jeden Stand ein zweiter Versuch, dann ein Fehler – nie ein Warten ohne Ende.
const META_MS = 9e5;
export function poiMeta() {
  if (metaP && Date.now() - metaT < META_MS) return metaP;
  metaT = Date.now(); const url = `${BASE}/meta.json`;
  const device = async () => { if (metaOk) return metaOk; if (hasCaches()) try { const hit = await (await caches.open(CACHE)).match(url); if (hit) return await hit.json(); } catch { } return null; };
  return metaP = (async () => {
    const old = await device(), get = ms => fetchIn(url, { cache: 'no-cache' }, ms);
    try {
      const m = await get(old ? 6000 : 10000).catch(e => { if (old) throw e; return new Promise(r => setTimeout(r, 600)).then(() => get(10000)); });
      if (hasCaches()) caches.open(CACHE).then(c => c.put(url, new Response(JSON.stringify(m)))).catch(() => { });
      return metaOk = m;
    } catch (e) {
      if (old) { metaT = Date.now() - META_MS + 3e4; return { ...old, offline: true }; }
      metaP = null; throw e;
    }
  })();
}
export function tilesNear(st, radiusM) { return tilesForRadius(st.lat, st.lon, radiusM / 1000 + 0.05, DEG); }
// Kacheln sicherstellen (mit Gerätespeicher). Fehlende Kacheln laut meta = keine OSM-Einträge (leeres Array).
export async function loadTiles(keys, onProgress, dir = 't') {
  const meta = await poiMeta();
  const have = new Set(dir === 'cs' ? meta.cs_tiles || [] : meta.tiles), g = encodeURIComponent(meta.generated);
  let cache = null; if (hasCaches()) { try { cache = await caches.open(CACHE); } catch { } }
  let done = 0, stale = 0;
  // 3.9.0: Lässt sich eine Kachel nicht laden, gilt ihr letzter Stand vom Gerät, gleich aus welcher Datenaufbereitung – vorher verschwanden dann alle nur in OpenStreetMap geführten Stationen
  const one = k => {
    const mk = `${dir}${k}|${g}`;
    if (mem.has(mk)) return mem.get(mk);
    const p = (async () => {
      if (!have.has(k)) return [];
      const path = `${BASE}/${dir}/${k}.json`, url = `${path}?g=${g}`; let old = null;
      if (cache) { try { const hit = await cache.match(url); if (hit) { poiStats.fromDevice++; return await hit.json(); } old = await cache.match(url, { ignoreSearch: true }) || null; } catch { } }
      let txt; try { txt = await fetchIn(url, {}, old ? 6000 : 12000, r => r.text()); }
      catch (e) { if (!old) throw e; const v = await old.json(); mem.delete(mk); poiStats.stale++; stale++; return v; }
      const v = JSON.parse(txt); poiStats.fetched++;
      if (cache) cache.put(url, new Response(txt, { headers: { 'Content-Type': 'application/json' } })).then(() => dropOld(cache, path, url)).catch(() => { });
      return v;
    })().catch(e => { mem.delete(mk); poiStats.failed++; throw e; });
    mem.set(mk, p); return p;
  };
  const list = [...new Set(keys)], out = new Map(); let miss = [];
  // 3.1: gleitend bis zu 16 Abrufe gleichzeitig (gleicher Host, HTTP/2) statt Sechserpakete, die jeweils auf die langsamste Kachel warten
  let next = 0; const work = async () => { while (next < list.length) { const k = list[next++]; await one(k).then(v => out.set(k, v)).catch(() => { miss.push(k); }); done++; if (done % 6 === 0 || done === list.length) onProgress?.(done, list.length); } };
  await Promise.all(Array.from({ length: Math.min(16, list.length) }, work));
  // 2.7.1: Einzelausfälle (Mobilfunk) einmal nach kurzer Pause erneut laden
  if (miss.length) { await new Promise(r => setTimeout(r, 800)); const again = miss; miss = []; await Promise.all(again.map(k => one(k).then(v => out.set(k, v)).catch(() => { miss.push(k); }))); }
  return { tiles: out, failed: miss.length, failedKeys: new Set(miss), stale, meta };
}
// ältere Fassung einer Kachel erst entfernen, wenn die neue auf dem Gerät liegt (vorher wurde der alte Bestand gelöscht, bevor der neue geladen war)
let puts = 0; const KEEP = 1200;
async function dropOld(cache, path, url) {
  for (const req of await cache.keys(path, { ignoreSearch: true })) if (new URL(req.url).href !== new URL(url, location.href).href) await cache.delete(req);
  if (++puts % 100 === 0) { const l = (await cache.keys()).filter(r => !/meta\.json/.test(r.url)); await Promise.all(l.slice(0, Math.max(0, l.length - KEEP)).map(r => cache.delete(r))); } // Gerätespeicher begrenzen, älteste zuerst
}
// synchron: Daten der Station, falls alle nötigen Kacheln bereits geladen sind – sonst null (= unbekannt, nicht „keine“)
const ready = new Map();
// Abdeckung: grobe 0,5°-Zellen mit mindestens einem Eintrag (aus meta.tiles) – außerhalb (z. B. ES, CH) gibt es keine Daten,
// dort heißt es „keine Infrastrukturdaten“, nicht „keine Einträge“.
let cover = null;
function setMeta(m) { if (m && (!cover || cover.g !== m.generated)) { cover = new Set(m.tiles.map(k => { const [y, x] = k.split('_').map(Number); return `${Math.floor(y / 5)}_${Math.floor(x / 5)}`; })); cover.g = m.generated; } }
export function covered(st) { return cover ? cover.has(`${Math.floor(st.lat / (DEG * 5))}_${Math.floor(st.lon / (DEG * 5))}`) : null; }
const recC = new WeakMap();
export function recsFor(st, radiusM) {
  if (cover && !covered(st)) return { nodata: true };
  const h = recC.get(st), p0 = st.nav || st; if (h && h.gen === ready.size && h.R === radiusM && h.p0 === p0) return h.out;
  const out = [], dLat = radiusM / 111000 + 1e-6; // 3.9.1: nur Einträge auf Höhe der Station, je Station gemerkt – der Ladeplan fragt dieselbe Station für viele Ankunftszeiten
  for (const k of tilesNear(st, radiusM)) { if (!ready.has(k)) return null; for (const r of ready.get(k)) if (Array.isArray(r[6]?.p) || Math.abs(r[2] - p0.lat) <= dLat) out.push(r); }
  recC.set(st, { gen: ready.size, R: radiusM, p0, out }); return out;
}
export async function ensureFor(stations, radiusM, onProgress) {
  const keys = new Set(); for (const st of stations) for (const k of tilesNear(st, radiusM)) if (!ready.has(k)) keys.add(k);
  if (!keys.size) { const meta = await poiMeta(); setMeta(meta); return { added: 0, failed: 0, meta }; }
  const r = await loadTiles([...keys], onProgress);
  setMeta(r.meta);
  for (const [k, v] of r.tiles) ready.set(k, v);
  return { added: r.tiles.size, failed: r.failed, meta: r.meta };
}
export function tilesNeeded(stations, radiusM) { const s = new Set(); for (const st of stations) for (const k of tilesNear(st, radiusM)) if (!ready.has(k)) s.add(k); return s.size; }
