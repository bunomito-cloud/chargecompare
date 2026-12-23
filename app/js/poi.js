// Infrastruktur & Ladekomfort (2.4): Toiletten, Gastronomie, Einkauf, Grünflächen, Wetterschutz rund um Ladestationen.
// Daten: eigene, wöchentlich aus Geofabrik-OSM-Auszügen gebaute Kacheln (data/poi, ODbL) – keine Live-Abfrageserver,
// keine Abfragen beim Verschieben der Karte. Geladen wird nur für Empfehlungen, geöffnete Stationen und aktive Filter;
// Kacheln bleiben im Gerätespeicher (Cache Storage), bis ein neuer Datenstand erscheint.
import { dataUrl } from './config.js';
import { haversine, tilesForRadius } from './core.js';

export const DEG = 0.1;
// Höchstes unterstütztes Infrastruktur-Datenformat (meta.schema); geprüft von pipeline/check_poi.py vor Übernahme/Veröffentlichung
export const POI_SCHEMA_MAX = 3;
export const RADII = [100, 250, 500, 1000];
export const WALK_FACTOR = 1.3; // Fußweg ≈ Luftlinie × 1,3 (Schätzung, keine Fußgänger-Route)
export const CATS = {
  t: { sym: '🚻', name: 'Toilette' },
  c: { sym: '☕', name: 'Café/Bäckerei' },
  r: { sym: '🍽', name: 'Restaurant/Imbiss' },
  s: { sym: '🛒', name: 'Einkauf' },
  g: { sym: '🌳', name: 'Grünfläche' },
  d: { sym: '☂', name: 'Wetterschutz' },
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
export function comfortOf(st, recs, radiusM, date, cc = st.cc || 'DE') {
  const dLat = radiusM / 111000 + 1e-6, seen = new Set(), items = [], p0 = st.nav || st, stAddr = addrKey(st.addr);
  for (const r of recs) {
    const x = r[6] || {}; if (!Array.isArray(x.p) && Math.abs(r[2] - p0.lat) > dLat) continue; // außerhalb des Umkreises (Breitengrad) – ohne Entfernungsrechnung
    const key = x.id || `${r[0]}${r[2]},${r[3]}`; if (seen.has(key)) continue; seen.add(key);
    const d = Array.isArray(x.p) ? distToPoly(p0, x.p) : haversine(p0, { lat: r[2], lon: r[3] }) * 1000;
    if (d > radiusM) continue;
    const sameAddr = !!stAddr && !!x.ad && addrKey(x.ad) === stAddr;
    items.push({ key, kat: r[0], art: artName(r), raw: r[1], name: r[4] || '', oh: r[5] || '', d: Math.round(d), lat: r[2], lon: r[3], x, onsite: d <= ONSITE_M || sameAddr, sameAddr,
      state: r[0] === 'g' || r[0] === 'd' ? null : ohState(r[5], date, { cc }) });
  }
  items.sort((a, b) => a.d - b.d);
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
let metaP = null;
export const poiStats = { fetched: 0, fromDevice: 0, failed: 0 };
const hasCaches = () => typeof caches !== 'undefined' && typeof location !== 'undefined' && /^https:|^http:\/\/(localhost|127\.)/.test(location.href);
export function poiMeta() {
  if (metaP) return metaP;
  metaP = (async () => {
    try {
      const r = await fetch(`${BASE}/meta.json`, { cache: 'no-cache' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const m = await r.json();
      if (hasCaches()) caches.open(CACHE).then(c => c.put(`${BASE}/meta.json`, new Response(JSON.stringify(m)))).catch(() => { });
      return m;
    } catch (e) {
      if (hasCaches()) { try { const c = await caches.open(CACHE), hit = await c.match(`${BASE}/meta.json`); if (hit) { const m = await hit.json(); m.offline = true; return m; } } catch { } }
      metaP = null; throw e;
    }
  })();
  return metaP;
}
export function tilesNear(st, radiusM) { return tilesForRadius(st.lat, st.lon, radiusM / 1000 + 0.05, DEG); }
// Kacheln sicherstellen (mit Gerätespeicher). Fehlende Kacheln laut meta = keine OSM-Einträge (leeres Array).
export async function loadTiles(keys, onProgress, dir = 't') {
  const meta = await poiMeta();
  const have = new Set(dir === 'cs' ? meta.cs_tiles || [] : meta.tiles), g = encodeURIComponent(meta.generated);
  let cache = null; if (hasCaches()) { try { cache = await caches.open(CACHE); } catch { } }
  let done = 0;
  const one = k => {
    const mk = dir + k;
    if (mem.has(mk)) return mem.get(mk);
    const p = (async () => {
      if (!have.has(k)) return [];
      const url = `${BASE}/${dir}/${k}.json?g=${g}`;
      if (cache) { try { const hit = await cache.match(url); if (hit) { poiStats.fromDevice++; return await hit.json(); } } catch { } }
      const r = await fetch(url);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const txt = await r.text(); poiStats.fetched++;
      if (cache) cache.put(url, new Response(txt, { headers: { 'Content-Type': 'application/json' } })).catch(() => { });
      return JSON.parse(txt);
    })().catch(e => { mem.delete(mk); poiStats.failed++; throw e; });
    mem.set(mk, p); return p;
  };
  const list = [...new Set(keys)], out = new Map(); let miss = [];
  // 3.1: gleitend bis zu 16 Abrufe gleichzeitig (gleicher Host, HTTP/2) statt Sechserpakete, die jeweils auf die langsamste Kachel warten
  let next = 0; const work = async () => { while (next < list.length) { const k = list[next++]; await one(k).then(v => out.set(k, v)).catch(() => { miss.push(k); }); done++; if (done % 6 === 0 || done === list.length) onProgress?.(done, list.length); } };
  await Promise.all(Array.from({ length: Math.min(16, list.length) }, work));
  // 2.7.1: Einzelausfälle (Mobilfunk) einmal nach kurzer Pause erneut laden
  if (miss.length) { await new Promise(r => setTimeout(r, 800)); const again = miss; miss = []; await Promise.all(again.map(k => one(k).then(v => out.set(k, v)).catch(() => { miss.push(k); }))); }
  if (cache && !meta.offline) pruneOld(cache, g);
  return { tiles: out, failed: miss.length, failedKeys: new Set(miss), meta };
}
let pruned = '';
async function pruneOld(cache, g) {
  if (pruned === g) return; pruned = g;
  try { for (const req of await cache.keys()) { const u = new URL(req.url); if (/\/(t|cs)\//.test(u.pathname) && u.searchParams.get('g') !== decodeURIComponent(g)) cache.delete(req); } } catch { }
}
// synchron: Daten der Station, falls alle nötigen Kacheln bereits geladen sind – sonst null (= unbekannt, nicht „keine“)
const ready = new Map();
// Abdeckung: grobe 0,5°-Zellen mit mindestens einem Eintrag (aus meta.tiles) – außerhalb (z. B. ES, CH) gibt es keine Daten,
// dort heißt es „keine Infrastrukturdaten“, nicht „keine Einträge“.
let cover = null;
function setMeta(m) { if (m && (!cover || cover.g !== m.generated)) { cover = new Set(m.tiles.map(k => { const [y, x] = k.split('_').map(Number); return `${Math.floor(y / 5)}_${Math.floor(x / 5)}`; })); cover.g = m.generated; } }
export function covered(st) { return cover ? cover.has(`${Math.floor(st.lat / (DEG * 5))}_${Math.floor(st.lon / (DEG * 5))}`) : null; }
export function recsFor(st, radiusM) {
  if (cover && !covered(st)) return { nodata: true };
  const out = [];
  for (const k of tilesNear(st, radiusM)) { if (!ready.has(k)) return null; out.push(...ready.get(k)); }
  return out;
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
