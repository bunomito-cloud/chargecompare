// Infrastruktur & Ladekomfort (2.4): Toiletten, Gastronomie, Einkauf, Grünflächen, Wetterschutz rund um Ladestationen.
// Daten: eigene, wöchentlich aus Geofabrik-OSM-Auszügen gebaute Kacheln (data/poi, ODbL) – keine Live-Abfrageserver,
// keine Abfragen beim Verschieben der Karte. Geladen wird nur für Empfehlungen, geöffnete Stationen und aktive Filter;
// Kacheln bleiben im Gerätespeicher (Cache Storage), bis ein neuer Datenstand erscheint.
import { haversine, tilesForRadius } from './core.js';

export const DEG = 0.1;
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

// ---------- Öffnungszeiten (häufige OSM-Formen; alles andere = unbekannt, Originaltext wird gezeigt) ----------
const WD = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const WDDE = { Mo: 'Mo', Tu: 'Di', We: 'Mi', Th: 'Do', Fr: 'Fr', Sa: 'Sa', Su: 'So' };
function parseDays(sel) {
  const days = new Set(); let ph = false;
  for (const part of sel.split(',')) {
    const p = part.trim();
    if (p === 'PH') { ph = true; continue; }
    const m = p.match(/^(Mo|Tu|We|Th|Fr|Sa|Su)(?:\s*-\s*(Mo|Tu|We|Th|Fr|Sa|Su))?$/);
    if (!m) return null;
    const a = WD.indexOf(m[1]), b = m[2] ? WD.indexOf(m[2]) : a;
    for (let i = a; ; i = (i + 1) % 7) { days.add(i); if (i === b) break; }
  }
  return { days, ph };
}
function parseTimes(s) {
  if (/^(off|closed)$/i.test(s)) return [];
  const out = [];
  for (const part of s.split(',')) {
    const m = part.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*-\s*(\d{1,2})(?::(\d{2}))?\+?$/);
    if (!m) return null;
    const a = +m[1] * 60 + +(m[2] || 0), b = +m[3] * 60 + +(m[4] || 0);
    if (a > 24 * 60 || b > 48 * 60) return null;
    out.push([a, b <= a ? b + 24 * 60 : b]);
  }
  return out;
}
// -> Array[7] mit Zeitspannen je Wochentag (Mo=0) oder null (nicht auswertbar)
export function parseOH(oh) {
  if (!oh) return null;
  const s = oh.trim();
  if (s === '24/7') return { week: Array.from({ length: 7 }, () => [[0, 1440]]), ph: false };
  const week = Array.from({ length: 7 }, () => null); let ph = false;
  // Regeln: ';' bzw. '||' trennen; ',' trennt zusätzlich, wenn danach ein neuer Wochentagsblock beginnt
  const rules = [];
  for (const r of s.split(/;|\|\|/)) {
    let cur = '';
    for (const part of r.split(',')) {
      if (cur && /\d/.test(cur) && /^\s*(Mo|Tu|We|Th|Fr|Sa|Su|PH)\b/.test(part)) { rules.push(cur); cur = part; }
      else cur = cur ? cur + ',' + part : part;
    }
    if (cur.trim()) rules.push(cur);
  }
  for (const raw of rules) {
    const r = raw.trim().replace(/\s*"[^"]*"\s*$/, ''); // Kommentar am Ende ignorieren
    if (!r) continue;
    const m = r.match(/^((?:(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)(?:\s*-\s*(?:Mo|Tu|We|Th|Fr|Sa|Su))?\s*,?\s*)+)\s*(.*)$/);
    let days, times;
    if (m) { days = parseDays(m[1].trim().replace(/,$/, '')); times = parseTimes(m[2].trim() || '00:00-24:00'); }
    else { days = { days: new Set([0, 1, 2, 3, 4, 5, 6]), ph: false }; times = parseTimes(r); }
    if (!days || !times) return null;
    if (days.ph) ph = true;
    for (const d of days.days) week[d] = times; // spätere Regel überschreibt frühere (OSM-Semantik)
  }
  if (week.every(d => d === null)) return null;
  return { week: week.map(d => d || []), ph };
}
const hm = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
// Zustand zu einem Zeitpunkt: {known, open, until?, from?, text}
export function ohState(oh, date = new Date()) {
  if (!oh) return { known: false, text: 'Öffnungszeiten unbekannt' };
  const p = parseOH(oh);
  if (!p) return { known: false, text: `Öffnungszeiten: ${oh}` };
  const d = (date.getDay() + 6) % 7, min = date.getHours() * 60 + date.getMinutes();
  const spans = [...p.week[d].map(([a, b]) => [a, b]), ...p.week[(d + 6) % 7].filter(([, b]) => b > 1440).map(([a, b]) => [a - 1440, b - 1440])];
  const hit = spans.find(([a, b]) => min >= a && min < b);
  const note = p.ph ? ' (an Feiertagen abweichend)' : '';
  if (hit) return hit[1] - hit[0] >= 1440 && hit[0] <= 0 ? { known: true, open: true, text: 'durchgehend geöffnet' + note } : { known: true, open: true, until: hit[1], text: `geöffnet bis ${hm(hit[1])}${note}` };
  const later = p.week[d].filter(([a]) => a > min).sort((x, y) => x[0] - y[0])[0];
  if (later) return { known: true, open: false, from: later[0], text: `geschlossen · öffnet ${hm(later[0])}${note}` };
  for (let k = 1; k <= 7; k++) { const nd = (d + k) % 7, sp = p.week[nd][0]; if (sp) return { known: true, open: false, text: `geschlossen · öffnet ${WDDE[WD[nd]]} ${hm(sp[0])}${note}` }; }
  return { known: true, open: false, text: 'geschlossen' + note };
}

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
export function comfortOf(st, recs, radiusM, date) {
  const seen = new Set(), items = [];
  for (const r of recs) {
    const x = r[6] || {};
    const key = x.id || `${r[0]}${r[2]},${r[3]}`; if (seen.has(key)) continue; seen.add(key);
    const d = Array.isArray(x.p) ? distToPoly(st, x.p) : haversine(st, { lat: r[2], lon: r[3] }) * 1000;
    if (d > radiusM) continue;
    items.push({ kat: r[0], art: artName(r), raw: r[1], name: r[4] || '', oh: r[5] || '', d: Math.round(d), lat: r[2], lon: r[3], x, state: r[0] === 'g' || r[0] === 'd' ? null : ohState(r[5], date) });
  }
  items.sort((a, b) => a.d - b.d);
  const has = {};
  for (const i of items) (has[i.kat] ||= []).push(i);
  // Toiletten in Gastronomie/Tankstellen (toilets=yes) zählen mit – gekennzeichnet als „für Gäste“ bzw. laut Angabe
  const wcIn = items.filter(i => i.kat !== 't' && i.x.wc === 'yes');
  const covered = items.find(i => i.kat === 'd' && ((i.raw.startsWith('cs:') && i.d <= 40) || ((i.raw === 'multi-storey' || i.raw === 'underground') && i.d === 0 && i.x.p)));
  return { items, has, wcIn, covered, radiusM };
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
const BASE = 'data/poi';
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
  const list = [...new Set(keys)], out = new Map(); let failed = 0;
  for (let i = 0; i < list.length; i += 6) {
    await Promise.all(list.slice(i, i + 6).map(k => one(k).then(v => out.set(k, v)).catch(() => { failed++; })));
    done = Math.min(list.length, i + 6); onProgress?.(done, list.length);
  }
  if (cache && !meta.offline) pruneOld(cache, g);
  return { tiles: out, failed, meta };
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
