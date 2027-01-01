// 3.5: Zugangsnachweis für Deutschland – getrennt vom Preis. Quelle: Ladesäulenregister der Bundesnetzagentur (CC BY 4.0, Bundesnetzagentur.de),
// aufbereitet durch pipeline/build_access.py. Betreiber müssen dort öffentlich zugängliche Ladepunkte anzeigen; ein Preis im AFIR-Feed,
// ein Eintrag in OpenStreetMap, OCM oder einem Kartendienst ist kein Zugangsnachweis.
import { haversine } from './core.js';
import { NETS } from './accessnets.js';
import { OSMNETS } from './osmnets.js';
import { fetchIn } from './config.js';
import { AREA, inArea, countryAt, landsNear } from './region.js';
const BASE = new URL('../data/access/', import.meta.url).href;
const STOP = new Set('gmbh co kg ag se mbh ev eg ohg kgaa holding deutschland germany energy energie service services solution solutions mobility the und der die das charging bv gemeinde stadt stadtwerke strom netz für gesellschaft aktiengesellschaft company beteiligungen verwaltung verwaltungs mit haftung beschränkter international vertrieb unternehmen inc ltd'.split(' '));
const LEGAL = new Set('gmbh co kg ag se mbh ev eg ohg kgaa bv und der die das the für mit'.split(' '));
const CUST = 1, FREE = 2, DC = 4, HOURS = 8, PRIV = 16, OPEN = 32, ROAD = 64, ALWAYS = 128, SELF = 256, SHOP = 512, GUEST = 1024, FIRM = 2048, TRUCKS = 4096, MIX = 8192;
const COMMUNAL = /stadtwerk|gemeindewerk|überlandwerk|überlandzentrale|energieversorgung|elektrizitätswerk|e-werk|betriebswerke|^gemeinde /i;
const PUBNET = /ladenetz|ladeverbund|technische werke/i; // gemeldeter Betreiber ist nach seiner Bezeichnung selbst ein öffentliches Ladenetz oder ein Versorger (Gattungswörter)
const AT_ROAD = /(^|[^a-z0-9äöüß])(a ?\d{1,3}(?![0-9a-z])|rastplatz|rastanlage|raststätte)/i; // Meldung nennt selbst Autobahn oder Rastanlage
const enc = new TextEncoder();
export function hash(s) {
  let x = 0x811C9DC5; for (const c of enc.encode(s)) x = Math.imul(x ^ c, 0x01000193) >>> 0;
  return (x & 0x3FFFFFFF).toString(36);
}
export function opTokens(s) {
  const a = String(s || '').toLowerCase().replaceAll('e.v.', 'ev').replaceAll('b.v.', 'bv').split(/[^a-z0-9äöüß]+/).filter(w => w.length > 2), b = a.filter(w => !STOP.has(w));
  return [...new Set(b.length ? b : a.filter(w => !LEGAL.has(w)))].sort();
}
export function addrKey(addr) {
  const m = /^(.*?),\s*(\d{5})\b/.exec(addr || ''); if (!m) return '';
  const s = m[1].toLowerCase().replace(/stra(ß|ss)e(?![a-z0-9äöüß])/g, 'str').replace(/[^a-z0-9äöüß]/g, '');
  return /\d/.test(s) ? hash(`${s}|${m[2]}`) : '';
}
let metaP = null; const mem = new Map(), memo = new Map();
const get = (u, o) => fetchIn(u, o, 10000);
const again = (u, o) => get(u, o).catch(() => new Promise(r => setTimeout(r, 600)).then(() => get(u, o))); // Einzelausfall (Mobilfunk) einmal wiederholen
export const accessMeta = () => metaP ||= again(BASE + 'meta.json', { cache: 'no-cache' }).catch(e => { metaP = null; throw e; });
// Betreiberklasse: net | dc | plat | none | ''
export function opKind(op, ops) {
  let v = memo.get(op); if (v !== undefined && v[0] === ops) return v[1];
  const t = opTokens(op).map(hash), k = ops[[...t].sort().join('+')] || (t.some(x => ops['*' + x]) ? 'net' : ''); memo.set(op, [ops, k]); return k;
}
// Beleg für eine Station: { k: 'reg'|'net'|'thin'|'none', by, cust, hours, priv, stand }
// 'thin': im Register, aber weder „Keine Beschränkung“ angegeben noch ein auf öffentliches Laden ausgerichteter Betreiber (Werk, Institut, Autohaus …) = kein positiver Beleg
export function evidence(st, rows, meta) {
  const kind = opKind(st.op, meta.ops), toks = new Set(opTokens(st.op).map(hash)), ad = addrKey(st.addr), cs = st.groups || [];
  const unk = cs.length > 0 && cs.every(g => g.cur === 'unk'), dc = unk || cs.some(g => g.cur === 'dc'), ac = cs.some(g => g.cur !== 'dc'), hpc = cs.some(g => g.cur === 'dc' && (g.kw || 0) >= 50);
  const road = hpc && AT_ROAD.test(`${st.addr || ''} ${st.name || ''}`);
  const util = COMMUNAL.test(st.op || '');
  let own = null, site = null;
  for (const r of rows) {
    if (Math.abs(r[0] - st.lat) > 0.003 || Math.abs(r[1] - st.lon) > 0.005) continue;
    const d = haversine(st, { lat: r[0], lon: r[1] }) * 1000; if (d > 300) continue;
    const cur = r[2] & DC ? dc : ac, same = ad && r[4] === ad;
    if (r[3].split(' ').some(x => toks.has(x))) { const s = d + (cur ? 0 : 1000); if (!own || s < own.s) own = { s, r, by: 'op' }; }
    // Rastanlage: Bezeichnung auf beiden Seiten, Positionen der Fahrtrichtungen sind teils vertauscht (300 m); deckungsgleiche Position (15 m) nur bei kommunalen Versorgern (Register nennt oft die Tochterfirma) und ausdrücklich „Keine Beschränkung“ – sonst rutschten Werke und Autohäuser durch
    else if (kind !== 'none' && cur && ((same && d <= 150) || (kind === 'plat' && d <= 40) || (road && r[2] & ROAD) || (util && d <= 15 && r[2] & FREE)) && (!site || d < site.s)) site = { s: d, r, by: 'site' };
  }
  const m = own || site, stand = meta.stand;
  if (m) {
    const net = kind === 'net' || kind === 'dc'; let f = m.r[2];
    // ohne eigene Angabe gilt die Angabe desselben Betreibers am selben Standort; „nur Kunden“ geht vor
    if (!(f & (CUST | FREE))) { let x = 0; for (const r of rows) if (r[3] === m.r[3] && (r[2] & (CUST | FREE)) && haversine({ lat: m.r[0], lon: m.r[1] }, { lat: r[0], lon: r[1] }) <= .15) x |= r[2] & (CUST | FREE); f |= x & CUST ? CUST : x; }
    // 3.6: Zugangszeiten dieser Ladeeinrichtung; fehlt die Angabe, gilt die einer Nachbarsäule desselben Betreibers am selben Standort (150 m) – nie die einer anderen Filiale
    let oh = m.r[5] || '', always = !!(m.r[2] & ALWAYS);
    if (!oh && !always && !(m.r[2] & HOURS)) { const l = [...new Set(rows.filter(r => r[3] === m.r[3] && r[4] === m.r[4] && haversine({ lat: m.r[0], lon: m.r[1] }, { lat: r[0], lon: r[1] }) <= .15).map(r => r[5] || (r[2] & ALWAYS ? '*' : '')).filter(Boolean))]; if (l.length === 1) { if (l[0] === '*') always = true; else oh = l[0]; } }
    // 3.7.6: Fremder Betreiber am selben Standort (by 'site'), der nur wegen seiner Angaben an anderen Orten als öffentlich gilt, und hier keine eigene Zugangsangabe: kein Beleg.
    // Solche Betreiber führen auch Säulen auf Firmengelände. Es zählt dann nur „Keine Beschränkung“ für genau diesen Standort.
    // 3.8.0: Meldet derselbe Betrieb am selben Standort für dieselbe Stromart teils „Keine Beschränkung“, teils „Nur für Kunden/Besucher“, gilt die Einschränkung (nicht für Ladenetze, Versorger und den Handel).
    const kin = (q, km = .15) => rows.filter(r => r !== m.r && (r[3] === m.r[3] || r[3].split(' ').some(x => m.r[3].split(' ').includes(x))) && q(r) && ((m.r[4] && r[4] === m.r[4]) || haversine({ lat: m.r[0], lon: m.r[1] }, { lat: r[0], lon: r[1] }) <= km));
    const mixed = !net && !!(f & FREE) && !(f & SHOP) && (!(f & OPEN) || !!(f & SELF)) && kin(r => r[2] & CUST && !(r[2] & (ROAD | TRUCKS)) && !(r[2] & DC) === !(f & DC)).length > 0; if (mixed) f = f & ~FREE | CUST;
    // Nennt eine Nachbarsäule desselben Betreibers an derselben Adresse (oder bis 30 m) Mitarbeiter, Werk oder Besucher eines Betriebs, gilt das für den Standort. Ausnahme: öffentliches Ladenetz, das diese Säule ausdrücklich frei meldet.
    if (!(net && f & FREE)) for (const r of kin(r => r[2] & (PRIV | FIRM) && !(r[2] & DC) === !(f & DC), .03)) f |= r[2] & (PRIV | FIRM);
    const truck = !!(f & TRUCKS) && !kin(r => !(r[2] & TRUCKS)).length; // Lkw-Säulen neben Pkw-Säulen desselben Betreibers sperren die Pkw-Säulen nicht
    const self = !!(f & SELF) && !(f & FREE) && m.by === 'site' && !util && !PUBNET.test(st.op || '');
    const rest = hpc && !!(f & ROAD), open = !!(f & FREE) || (!!(f & OPEN) && !self) || net || rest;
    return { k: open || f & CUST ? 'reg' : 'thin', by: m.by, net, open, cust: !!(f & CUST), free: !!(f & FREE), road: rest, hours: !!(m.r[2] & HOURS), oh, always, priv: !!(f & PRIV), ...(f & OPEN && !(f & SELF) ? { pub: true } : {}), ...(f & SHOP ? { shop: true } : {}), ...(f & GUEST ? { guest: true } : {}), ...(f & FIRM ? { firm: true } : {}), ...(truck ? { truck } : {}), ...(mixed || f & MIX ? { mix: true } : {}), ...(self && !open ? { self } : {}), hpc, dc: !!(m.r[2] & DC), stand };
  }
  if (kind === 'net' || (kind === 'dc' && hpc)) return { k: 'net', stand };
  return { k: 'none', stand };
}
const tile = (k, meta) => { let p = mem.get(k); if (!p) mem.set(k, p = again(`${BASE}t/${k}.json?g=${meta.stand}${meta.rev ? '.' + meta.rev : ''}`).then(index).catch(e => { mem.delete(k); throw e; })); return p; };
// Vorab laden, parallel zu den Stationsdaten (Kachelschlüssel der Stationsquellen, 0,25°)
export function prefetchAccess(tiles25) { accessMeta().then(m => { const have = new Set(m.tiles); for (const k of new Set(tiles25.map(t => { const [y, x] = t.split('_').map(Number); return `${Math.floor(y * .25 / m.deg)}_${Math.floor(x * .25 / m.deg)}`; }))) if (have.has(k)) tile(k, m).catch(() => { }); }).catch(() => { }); }
const LIMITED = new Set(NETS.lim), limited = s => LIMITED.has(addrKey(s.addr)) || LIMITED.has(hash(s.id)); // Standorte bekannter Ladenetze mit Einschränkung laut Register: auch ohne Registerabruf nicht zeigen
const inDE = st => !st.cc || st.cc === 'DE';
// 3.9.0: Wartegrenze des Aufrufers (left → verbleibende ms). Die Abrufe laufen weiter und stehen dem nächsten Versuch bereit
const within = (p, left) => !left ? p : Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('keine rechtzeitige Antwort')), left()))]);
// Beleg an alle deutschen Stationen hängen (st.reg). Fällt das Register aus, gilt der Zugang nur für bekannte Ladenetze als belegt (bzw. mit Gerätestand).
// 3.9.0: Fehlen die Ländergrenzen (geo = false), ist bei Stationen ohne Landesangabe im Raum Deutschland offen, ob sie den Nachweis brauchen. Ohne Eintrag bleiben sie dann ausgeblendet –
// vorher erschienen dort auch nicht belegte Firmenlader als „öffentlich laut Verzeichnis“. noLand zählt sie für den sichtbaren Hinweis.
export async function attachAccess(stations, { geo = true, left = null } = {}) {
  const open = s => !geo && !s.cc && inArea(AREA.DE, s.lat, s.lon);
  const list = stations.filter(s => inDE(s) && s.lat >= 47.2 && s.lat <= 55.1 && s.lon >= 5.8 && s.lon <= 15.1 && s.src !== 'kwi' && !(s.cc !== 'DE' && !['afir', 'mobi'].includes(s.src) && !open(s))); let noLand = 0;
  if (!list.length) return { ok: true, n: 0 };
  let meta; try { meta = await within(accessMeta(), left); } catch (e) { for (const s of list) { const v = evidence(s, [], { ...NETS, tiles: [] }); s.reg = v.k === 'net' && !limited(s) ? v : { k: 'fail' }; } return { ok: false, n: list.length, error: e, noLand: 0 }; }
  const have = new Set(meta.tiles), key = (la, lo) => `${Math.floor(la / meta.deg)}_${Math.floor(lo / meta.deg)}`, by = new Map(), need = new Set(); let failed = 0;
  const keys = s => new Set([key(s.lat - .003, s.lon - .005), key(s.lat - .003, s.lon + .005), key(s.lat + .003, s.lon - .005), key(s.lat + .003, s.lon + .005)]);
  for (const s of list) { const k = keys(s); by.set(s, k); for (const x of k) if (have.has(x)) need.add(x); }
  const T = new Map();
  await Promise.all([...need].map(async k => { try { T.set(k, await within(tile(k, meta), left)); } catch { failed++; T.set(k, null); } }));
  for (const s of list) {
    const rows = []; let bad = false;
    for (const k of by.get(s)) { if (!have.has(k)) continue; const t = T.get(k); if (!t) { bad = true; continue; } near(t, s, rows); }
    const e = evidence(s, rows, meta); s.reg = bad && (e.k === 'none' || (e.k === 'net' && limited(s))) ? { k: 'fail' } : e;
    if (open(s) && s.reg.k === 'none') { s.reg = { k: 'fail', land: true }; noLand++; }
    // Stromart nur aus OSM/OCM unbekannt: das Register nennt Normal- oder Schnellladeeinrichtung – damit greift der AC/DC-Filter
    if (e.k === 'reg' && s.groups?.length && s.groups.every(g => g.cur === 'unk')) s.groups = s.groups.map(g => ({ ...g, cur: e.dc ? 'dc' : 'ac', curSrc: 'reg' }));
  }
  return { ok: !failed, n: list.length, failed, stand: meta.stand, noLand };
}
// 3.8.0 Niederlande und Schweiz: Das amtliche Verzeichnis führt auch Ladepunkte „nur für Kunden/Besucher“, Personal- und Privatlader. Kennzeichen je Station (ac aus der Aufbereitung)
// oder, solange der Datenstand es nicht enthält, aus der mitgelieferten Liste (Prüfkürzel der Kennung). Danach gilt dieselbe Regel wie in Deutschland (accessClass).
const LIM_SRC = { ndw: 'NDW-Verzeichnis', ch: 'ich-tanke-strom.ch' };
let limP = null;
const limList = () => limP ||= again(`${BASE}ndw.json`).then(j => new Map(['p', 'f', 's', 'g'].flatMap(a => (j[a] || []).map(k => [k, a])))).catch(() => { limP = null; return null; });
export function limitReg(a, st) { const hpc = (st.groups || []).some(g => (g.cur === 'dc' || g.cur === 'unk') && (g.kw || 0) >= 50); return { k: 'reg', by: 'op', src: LIM_SRC[st.src], net: a === 's', open: true, cust: a !== 'p', free: false, road: false, hours: false, oh: '', always: false, priv: a === 'p', ...(a === 's' ? { shop: true } : a === 'g' ? { guest: true } : a === 'f' ? { firm: true } : {}), hpc, dc: hpc }; }
export async function attachLimits(stations, left = null) {
  const l = stations.filter(s => LIM_SRC[s.src]); if (!l.length) return { ok: true, n: 0 };
  const nl = l.some(s => s.src === 'ndw' && !s.lim), m = nl ? await within(limList(), left).catch(() => null) : null; let n = 0;
  for (const s of l) { const a = s.lim || (s.src === 'ndw' && m?.get(hash(s.rid || s.id))); if (a) { s.reg = limitReg(a, s); n++; } else s.limUnk = s.src === 'ndw' && !m; }
  return { ok: !nl || !!m, n };
}
const cell = (la, lo) => Math.round(la * 200) * 1e5 + Math.round(lo * 200);
function index(rows) { const m = new Map(); for (const r of rows) { const k = cell(r[0], r[1]); (m.get(k) || m.set(k, []).get(k)).push(r); } return m; }
function near(m, s, out) { const y = Math.round(s.lat * 200), x = Math.round(s.lon * 200); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = m.get((y + i) * 1e5 + x + j); if (l) out.push(...l); } }

// 3.9.1 Länder ohne amtliches Ladepunktverzeichnis (z. B. Österreich, Italien): Den meisten Stationen fehlt dort in OpenStreetMap die Zugangsangabe, auch denen großer öffentlicher Ladenetze. Ohne weiteren
// Beleg verschwanden sie alle. Wie im deutschen Register gilt ein Betreiber als öffentliches Ladenetz, wenn seine ausdrücklich gekennzeichneten Standorte nachweislich fast durchgehend öffentlich sind.
// Die Liste entsteht allein aus diesen Angaben (pipeline/build_osmnets.mjs, Prüfkürzel in osmnets.js), ohne Auswahl von Namen. Angaben am Standort selbst gehen immer vor (accessClass).
export const BIKE = /e-?bikes?(?![a-z])|(^|[^a-z])bikes?([^a-z]|$)|fahrr[aä]d|pedelec|bicicl|(^|[^a-z])bici([^a-z]|$)/i; // Ladepunkte für Fahrräder (Gattungswörter)
const REGISTER = new Set(['DE', 'NL', 'CH', 'FR']); // dort belegt das amtliche Verzeichnis den Zugang; was nicht darin steht, bleibt ungeklärt
// Verglichen wird die vollständige Schreibweise. Verkürzte Namen träfen Fremde: „TU Wien“ ist nicht „Wien Energie“, „Stadt Linz“ nicht „Linz AG“. Welche Schreibweisen zusammengehören, entscheidet die Aufbereitung.
export const netKey = op => [...new Set(String(op || '').toLowerCase().split(/[^a-z0-9äöüß]+/).filter(Boolean))].sort().join('+');
// Grenznah (2,5 km) zu einem Land mit amtlichem Verzeichnis zählt dessen Regel: was dort nicht eingetragen ist, bleibt ungeklärt
export const freeOfRegister = (geo, st) => { if (REGISTER.has(st.cc)) return false; if (!geo) return st.cc ? true : null; const c = countryAt(geo, st.lat, st.lon); if (c) return !REGISTER.has(c); let l = landsNear(geo, st.lat, st.lon); if (!l.size && st.cc) return true; if (!l.size) l = landsNear(geo, st.lat, st.lon, 8); return l.size ? ![...l].some(x => x === '?' || REGISTER.has(x)) : null; };
export const osmNet = (st, ops = OSMNETS.ops) => { const k = netKey(st.op || st.brand || ''), wd = st.osm?.x?.wd; return (k && ops[hash(k)]) || (wd && ops[hash(wd)]) || ''; };
const ROAD_KIND = /^(raststätte|rastplatz|tankstelle)$/i;
export function attachNets(stations, geo, ops = OSMNETS.ops) {
  let open = 0;
  for (const s of stations) {
    if (!['osm', 'ocm'].includes(s.src)) continue; const k = osmNet(s, ops), road = ROAD_KIND.test(s.osm?.kind || ''); if (!k && !road) continue;
    const free = freeOfRegister(geo, s); if (free) s.onet = { k: road ? 'road' : k, stand: OSMNETS.stand }; else if (!geo && free == null) open++; // Ländergrenzen gerade nicht ladbar: ungeklärt lassen und nachholen
  }
  return open;
}
