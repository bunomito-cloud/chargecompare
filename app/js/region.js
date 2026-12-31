import { dataUrl, fetchIn } from './config.js';
// 2.10: Länder- und Regionszuordnung über Koordinaten (Grenzen aus data/geo/regions.json, einmalig aufbereitet).
// Grundsatz: Ein Land/eine Region wird nur zugewiesen, wenn der Punkt und alle Prüfpunkte im Umkreis (margin km,
// größer als der Vereinfachungsfehler der Grenzlinie) eindeutig im selben Gebiet liegen. Grenznahe Punkte bleiben unbekannt.
// Die Zuordnung leitet sich nie aus dem eingegebenen Suchort ab.
let P = null;
// 3.9.0: Gebiet der Länderquellen als enge Rechtecke [Süd, Nord, West, Ost], ohne Abruf verfügbar. Geprüft gegen die Grenzen (tests/gebiete390.test.mjs): Jeder Punkt des Landes liegt darin,
// Orte im Landesinneren der Nachbarn nicht. Ein Ausfall außerhalb betrifft die Suche nicht.
export const AREA = {
  DE: [[47.53, 49.1, 7.5, 12.95], [47.27, 47.53, 9.9, 10.6], [47.38, 47.53, 10.6, 12.3], [47.45, 47.85, 12.7, 13.1], [48.2, 49.1, 12.95, 13.5], [48.5, 49.1, 13.5, 13.9], [49.1, 50.3, 6.1, 12.6], [49.1, 49.8, 12.6, 13.3], [50.3, 50.8, 5.95, 13.4], [50.6, 50.8, 13.3, 13.9], [50.75, 55.1, 5.85, 15.1]],
  NL: [[50.75, 51.5, 5.55, 6.25], [51.2, 51.5, 3.35, 5.55], [51.5, 51.85, 3.4, 6.45], [51.85, 53.6, 3.9, 7.25]],
  CH: [[46.1, 47.1, 5.95, 10.5], [45.8, 46.1, 6.8, 9.2], [47.1, 47.82, 6.8, 9.7]],
  FR: [[42.3, 49.55, -5.3, 6.1], [49.5, 50.2, -2, 4.95], [49.5, 49.85, 4.95, 5.45], [50.2, 51.1, 1.5, 3.75], [50.2, 50.4, 3.7, 4.25], [42.9, 46.45, 6.1, 7.2], [43.6, 44.45, 7.1, 7.75], [46.4, 46.85, 6.1, 6.5], [46.8, 47.4, 6.1, 7.05], [47.35, 48.05, 6.1, 7.65], [48, 48.65, 6.1, 7.85], [48.6, 49.1, 6.1, 8.25], [49.05, 49.2, 6.9, 7.5], [49.05, 49.55, 6.1, 6.95], [41.3, 43.1, 8.5, 9.65]],
  ST: [[46.2, 47.1, 10.3, 12.5]],
};
export const inArea = (boxes, la, lo) => boxes.some(b => la >= b[0] && la <= b[1] && lo >= b[2] && lo <= b[3]);
// 3.9.0: Ein Ausfall gilt nur für diesen Aufruf – vorher fehlte die Länderzuordnung danach bis zum Neuladen der Seite
export function loadRegions() { P ||= fetchIn(dataUrl('data/geo/regions.json')).then(prep).catch(() => { P = null; return null; }); return P; }

function bboxOf(r) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < r.length; i += 2) { a = Math.min(a, r[i]); c = Math.max(c, r[i]); b = Math.min(b, r[i + 1]); d = Math.max(d, r[i + 1]); } return [a, b, c, d]; }
export function prep(g) {
  const mk = rings => rings.map(r => ({ r, bb: bboxOf(r) }));
  return { countries: Object.entries(g.countries).map(([cc, rs]) => ({ cc, rings: mk(rs) })), regions: Object.fromEntries(Object.entries(g.regions || {}).map(([k, rs]) => [k, mk(rs)])), tol: g.tol_km || 1 };
}
function inRing(x, y, r) {
  let inside = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const xi = r[i], yi = r[i + 1], xj = r[j], yj = r[j + 1];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const inAny = (rings, x, y) => rings.some(({ r, bb }) => x >= bb[0] && x <= bb[2] && y >= bb[1] && y <= bb[3] && inRing(x, y, r));
const rawCountry = (g, lat, lon) => { const hit = g.countries.filter(c => inAny(c.rings, lon, lat)); return hit.length === 1 ? hit[0].cc : hit.length ? '?' : null; };
// Prüfpunkte im Abstand km (8 Richtungen)
function around(lat, lon, km) {
  const dLat = km / 111.2, dLon = km / (111.2 * Math.cos(lat * Math.PI / 180));
  return [[1, 0], [-1, 0], [0, 1], [0, -1], [.7, .7], [.7, -.7], [-.7, .7], [-.7, -.7]].map(([a, b]) => [lat + a * dLat, lon + b * dLon]);
}
// Land eindeutig? -> 'IT' | null (grenznah, außerhalb, mehrdeutig). Meer (kein Land) an Prüfpunkten ist zulässig.
// 3.2: Zellen (0,1°), in deren Umgebung (Zelle + Prüfabstand) keine Grenzlinie verläuft, haben überall dieselbe Antwort – einmal je Zelle bestimmen (exakt, keine Näherung)
const CELL = 0.1;
function openCell(g, lat, lon, margin) {
  const y = Math.floor(lat / CELL), x = Math.floor(lon / CELL), k = `${margin}|${y}|${x}`, m = g._cells ||= new Map(); let v = m.get(k); if (v !== undefined) return v;
  const dy = margin / 111.2 + 1e-6, dx = margin / (111.2 * Math.cos(Math.min(89, Math.abs(lat) + CELL) * Math.PI / 180)) + 1e-6, s = y * CELL - dy, n = (y + 1) * CELL + dy, w = x * CELL - dx, e = (x + 1) * CELL + dx;
  const border = g.countries.some(c => c.rings.some(({ r, bb }) => { if (bb[0] > e || bb[2] < w || bb[1] > n || bb[3] < s) return false;
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const xi = r[i], yi = r[i + 1], xj = r[j], yj = r[j + 1]; if (!((xi < w && xj < w) || (xi > e && xj > e) || (yi < s && yj < s) || (yi > n && yj > n))) return true; } return false; }));
  v = border ? null : { cc: rawCountry(g, lat, lon) }; m.set(k, v); return v;
}
export function countryAt(g, lat, lon, margin = 2.5) {
  if (!g) return null;
  const cell = openCell(g, lat, lon, margin); if (cell) return cell.cc && cell.cc !== '?' ? cell.cc : null;
  const c = rawCountry(g, lat, lon); if (!c || c === '?') return null;
  for (const [a, b] of around(lat, lon, margin)) { const o = rawCountry(g, a, b); if (o && o !== c) return null; }
  return c;
}
// 3.9.1: wahrscheinliches Land auch grenznah und an der Küste (Lage selbst, sonst das einzige Land in der Umgebung) – nur für die Frage, ob es dort ein amtliches Verzeichnis gibt
export function likelyCountry(g, st) {
  if (st.cc) return st.cc; if (!g || st.lat == null) return null;
  const c = rawCountry(g, st.lat, st.lon); if (c && c !== '?') return c;
  const l = new Set(around(st.lat, st.lon, 2.5).map(([a, b]) => rawCountry(g, a, b)).filter(Boolean)); return l.size === 1 && !l.has('?') ? [...l][0] : null;
}
// Alle Länder im Umkreis (Lage selbst und je acht Punkte in halber und voller Entfernung). Die Grenzlinien sind vereinfacht: 299 von 75.690 deutschen Registerstandorten liegen danach knapp im Nachbarland
export function landsNear(g, lat, lon, km = 2.5) { const l = new Set([[lat, lon], ...around(lat, lon, km / 2), ...around(lat, lon, km)].map(([a, b]) => rawCountry(g, a, b))); l.delete(null); return l; }
// Region: true (eindeutig innen), false (eindeutig außen), null (grenznah)
export function inRegion(g, code, lat, lon, margin = 1) {
  const rs = g?.regions?.[code]; if (!rs) return null;
  const c = inAny(rs, lon, lat);
  for (const [a, b] of around(lat, lon, margin)) if (inAny(rs, b, a) !== c) return null;
  return c;
}
const REGION_CC = { 'IT-BZ': 'IT' };
// Station ergänzen: cc (fehlend oder aus Community-Quelle widersprüchlich), regions {code: true|false|null}
export function placeStation(g, st) {
  if (!g || st.lat == null) return st;
  // 2.17: auch amtliche Register korrigieren, wenn die Lage eindeutig (> 2,5 km von der Grenze) in einem anderen Land liegt
  // (z. B. Luxemburger Stationen im französischen IRVE-Register); grenznah bleibt die Angabe der Quelle
  {
    const community = st.src === 'ocm' || st.src === 'osm' || !st.src;
    // amtliche Register nur mit großem Abstand (8 km) zur Grenze korrigieren – grobe Grenzgeometrie (1:50 m) z. B. am Hochrhein
    // 3.9.6: Küstenpunkte liegen in der vereinfachten Geometrie oft im Meer und blieben ohne Land (ganze Küsten ohne Preisliste). Gibt es im Umkreis nur ein Land, ist es dieses
    const coast = () => { if (rawCountry(g, st.lat, st.lon)) return null; const l = [...landsNear(g, st.lat, st.lon)]; return l.length === 1 && l[0] !== '?' ? l[0] : null; };
    const c = countryAt(g, st.lat, st.lon, community || !st.cc ? 2.5 : 8) || (!st.cc && coast());
    if (c && st.cc && c !== st.cc) { st.ccWas = st.cc; st.cc = c; st.ccHow = 'Koordinaten (Angabe der Quelle widersprach der Lage)'; }
    else if (c && !st.cc) { st.cc = c; st.ccHow = 'Koordinaten (Quelle ohne Länderangabe)'; }
  }
  for (const [code, cc] of Object.entries(REGION_CC)) if (st.cc === cc || !st.cc) (st.regions ||= {})[code] = inRegion(g, code, st.lat, st.lon);
  return st;
}
