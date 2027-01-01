// Standortdaten: Zusammenführen von Meldungen desselben Standorts, Abgleich mit OpenStreetMap-Ladestationen,
// Standortname getrennt vom Betreiber, Navigationsziel und Kennzeichnung der Positionsqualität.
// Grundsätze: Ein Standortname wird nur übernommen, wenn die OSM-Ladestation desselben Betreibers auf der
// benannten Fläche liegt (Parkplatz, Markt, Hotel …) oder selbst so benannt ist – nie wegen bloßer Nähe.
// Widersprüche zwischen Quellen werden angezeigt, nicht still aufgelöst.
import { haversine } from './core.js';
import { BIKE } from './access.js';

export const SDEG = 0.25;
const STOP = new Set(('gmbh ag se co kg mbh kgaa ug aktiengesellschaft gesellschaft und the of service services solutions solution mobility emobility e mobil mobilität elektromobilität energie energy energies charging charge charger stadtwerke werke gruppe group deutschland germany holding international europe netz netze strom ladeinfrastruktur smart power plus inc ltd bv b v nv sa spa srl s r l stations station de der die das für fuer').split(' '));
export const opTokens = s => new Set(String(s || '').toLowerCase().replace(/n-ergie/g, 'nergie').replace(/[^a-z0-9äöüß]+/g, ' ').split(' ').filter(w => w.length >= 3 && !STOP.has(w)));
const meet = (a, b) => { for (const x of a) if (b.has(x)) return true; return false; };
export const sameOperator = (a, b) => !!a && !!b && (a.trim().toLowerCase() === b.trim().toLowerCase() || meet(opTokens(a), opTokens(b)));
const normAddr = a => String(a || '').toLowerCase().replace(/straße/g, 'str').replace(/[^a-z0-9äöüß]/g, '');
// Rechtsform am Ende weglassen – der vollständige Betreibername bleibt in den Details sichtbar
// 3.8.0: auch Gerätekürzel und Postanschrift, die manche Betreiber in ihr Namensfeld schreiben. Nur Anzeige; die Tarifzuordnung nutzt weiter den gemeldeten Namen.
const plainOp = s => /business owner at location/i.test(s) ? 'Betreiber vor Ort' : /^\s*\d+\s*$/.test(s) ? 'Betreiber nicht genannt' : s.replace(/_+/g, ' ').replace(/\s*multi ?cluster\s*$/i, '').replace(/\s+(?:[\wäöüß.-]*(?:str\.?|straße|strasse|weg|platz|hof|ring|allee|gasse))\s+\d+\s?[a-z]?,?\s+\d{5}\s.*$/i, '').trim();
// „Salzburg AG“ ohne Rechtsform läse sich wie der Ort
export const placeNamed = op => /^(salzburg|tirol|kärnten|vorarlberg|burgenland) ag$/i.test(String(op || '').trim());
export const shortOp = op => placeNamed(op) ? String(op).trim() : plainOp(String(op || '')).replace(/\s*(?:&\s*Co\.?\s*)?\b(GmbH(?:\s*&\s*Co\.?\s*KG)?|AG\s*(?:und|&)\s*Co\.?\s*KG|mbH|AG|SE|KG|KGaA|UG(?:\s*\(haftungsbeschränkt\))?|e\.\s?K\.|S\.p\.A\.|SpA|S\.r\.l\.|Srl|B\.V\.|BV|N\.V\.|Ltd\.?)\s*$/i, '').replace(/[,\s]+$/, '').trim() || String(op || '');
// Rechtsformen im ganzen Namen weglassen (nur Anzeige). 3.9.7: nur als eigenes Wort – sonst wurde aus „Aral pulse“ ein „Aral pul“ und aus „Suisse“ ein „Suis“ (2543 Stationen).
const LEGAL = /(^|[\s,.&|(-])(?:(?:g?GmbH|mbH|AG|SE|UG)\s*(?:&|\+|u\.|und)\s*Co\.?\s*KG(?:aA)?|(?:&|\+|u\.)\s*Co\.?\s*KG|g?GmbH|mbH|AG|SE|KGaA|KG|UG(?:\s*\(haftungsbeschränkt\))?|e\.\s?V\.|Aktiengesellschaft)(?=[\s,.]|$)/gi;
const oneLine = t => String(t ?? '').replace(/\s+/g, ' ').replace(/ ,/g, ',').trim();
export const stripLegal = t => { let o = oneLine(t), p; do { p = o; o = oneLine(o.replace(LEGAL, '$1 ')); } while (o !== p); return o.replace(/^[,.\s&-]+|[,.\s&-]+$/g, ''); };
const m = km => Math.round(km * 1000);

// Preisgleichheit je Stromart: nur Meldungen mit identischen Tarifen werden zu einem Standort zusammengeführt
function priceSig(st) {
  const by = {};
  for (const g of st.groups) for (const i of g.r) (by[g.cur] ||= new Set()).add(JSON.stringify(st.rates[i]?.p || null));
  return by;
}
const sigCompatible = (a, b) => Object.keys(a).every(c => !b[c] || (a[c].size === b[c].size && [...a[c]].every(x => b[c].has(x))));
const groupSig = st => JSON.stringify(st.groups.map(g => [g.cur, g.kw, [...g.conn].sort(), g.n, g.r.map(i => st.rates[i]?.p)]).sort());

// AFIR-Meldungen desselben Betreibers an derselben Stelle (≤ 30 m oder gleiche Adresse ≤ 120 m) zu einem Standort zusammenführen.
// Unterschiedliche Betreiber, Preise oder Fahrzeugtypen (Tesla) bleiben getrennte Einträge; Leistungsstufen bleiben getrennte Gruppen.
// 3.9.7: Ein Betreiber meldet dieselben Säulen über zwei Plattformen (feed). Dann gilt je Stromart und Leistung die größere gemeldete Zahl, nicht die Summe, und verschiedene Preise sind ein Widerspruch
// an einem Standort (machineOffers rechnet mit dem höheren) statt zweier Stationen. Mehrere Meldungen derselben Plattform bleiben wie bisher zusätzliche Ladepunkte.
const opName = s => String(s || '').toLowerCase().replace(/[^a-z0-9äöüß]/g, ''), pointsOf = l => l.reduce((s, g) => s + (g.n || 0), 0);
// dieselbe Technik: gleiche Stromart, Leistung bis auf Rundung gleich (149/150 kW) oder auf einer Seite nicht gemeldet
const likeTech = (a, b) => a.cur === b.cur && (!a.kw || !b.kw || Math.abs(a.kw - b.kw) <= .05 * Math.max(a.kw, b.kw));
const twiceReported = (h, st) => !!opName(h.op) && opName(h.op) === opName(st.op) && st.groups.some(g => h.groups.some(x => likeTech(x, g)));
function mergeFeeds(h) {
  const sets = [], price = i => JSON.stringify(h.rates[i]?.p || null), feeds = [...new Set(h.groups.map(g => g.feed))]; // je Säulenart: Plattform → ihre Gruppen; nur bei vollständig gleichem Betreibernamen
  const put = (m, g) => (m.by.get(g.feed) || m.by.set(g.feed, []).get(g.feed)).push(g), of = (f, kw) => h.groups.filter(g => g.feed === f && !!g.kw === kw), fits = (m, g) => m.op === g.op && m.first.cur === g.cur;
  const add = g => { let m = sets.find(x => fits(x, g) && x.first.kw === g.kw) || sets.find(x => fits(x, g) && !x.by.has(g.feed) && likeTech(x.first, g)); if (!m) sets.push(m = { op: g.op, first: g, by: new Map() }); put(m, g); };
  for (const f of feeds) { const rest = of(f, true).filter(g => { const m = sets.find(x => fits(x, g) && x.first.kw === g.kw); if (m) put(m, g); return !m; }); rest.forEach(add); } // gleiche Leistung zuerst, dann die gerundete
  for (const f of feeds) { // ohne gemeldete Leistung: der Reihe nach auf die Säulen der anderen Plattformen verteilen, die diese Plattform nicht genauer beschreibt
    const free = sets.filter(m => !m.by.has(f)).map(m => ({ m, left: Math.max(0, ...[...m.by.values()].map(pointsOf)) }));
    for (const g of of(f, false)) { const l = free.filter(x => fits(x.m, g)); let n = g.n || 0; if (!l.length) { add(g); continue; } const open = l.filter(x => x.left > 0), to = open.length ? open : l.slice(-1); to.forEach((x, i) => { const k = i === to.length - 1 ? n : Math.min(n, x.left); if (k > 0 || !i) put(x.m, { ...g, n: k }); x.left -= k; n -= k; }); }
  }
  h.groups = sets.flatMap(({ first, by }) => {
    const all = [...by.values()]; if (all.length < 2) return all[0]; const has = l => l.some(g => g.r.length); all.sort((a, b) => has(b) - has(a) || pointsOf(b) - pointsOf(a));
    const lead = all[0].map(g => ({ ...g, kw: g.kw || first.kw })), have = new Set(lead.flatMap(g => g.r.map(price))), rest = all.slice(1).filter(has).map(l => [...new Set(l.flatMap(g => g.r))]);
    // Widerspruch: ein Preis der anderen Plattform fehlt hier ganz, oder sie kennt den Preis dieser Säulengruppe nicht
    for (const g of lead) if (g.r.length) { const own = new Set(g.r.map(price)); for (const r of rest) { const add = r.some(i => own.has(price(i))) ? r.filter(i => !have.has(price(i))) : r; g.r = [...new Set([...g.r, ...add])]; } }
    const more = Math.max(...all.map(pointsOf)) - pointsOf(lead); return more > 0 ? [...lead, { ...lead[0], n: more, r: has(lead) ? [] : lead[0].r }] : lead;
  });
}
export function groupSites(list) {
  const key = (la, lo) => `${Math.round(la * 500)}_${Math.round(lo * 500)}`, rk = r => JSON.stringify([r?.p || null, r?.w || null]);
  const near = (grid, st) => { const [ky, kx] = key(st.lat, st.lon).split('_').map(Number), l = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const h of grid.get(`${ky + a}_${kx + b}`) || []) { if (h.isTesla !== st.isTesla || !sameOperator(h.op, st.op)) continue; const d = haversine(h, st) * 1000; if (d <= 30 || (d <= 120 && h.addr && normAddr(h.addr) === normAddr(st.addr))) l.push([h, d]); } return l; };
  const put = (grid, h) => { const k = key(h.lat, h.lon); (grid.get(k) || grid.set(k, []).get(k)).push(h); }, fits = (a, b) => sigCompatible(a, b) && sigCompatible(b, a);
  const join = (host, st) => { // Tarife entdoppeln, Gruppen umnummerieren
    const rates = [...host.rates], rkey = rates.map(rk), map = st.rates.map(r => { const k = rk(r); let i = rkey.indexOf(k); if (i < 0) { i = rates.push(r) - 1; rkey.push(k); } else if (r?.u && (!rates[i].u || r.u > rates[i].u)) rates[i] = { ...rates[i], u: r.u }; return i; });
    host.groups = [...host.groups, ...st.groups.map(g => ({ ...g, r: g.r.map(i => map[i]) }))]; for (const f of st.feeds) host.feeds.add(f); host.rates = rates; host.ids.push(...st.ids); host.reports.push(...st.reports); host._sig = { ...st._sig, ...host._sig };
    if (st.updated > host.updated) host.updated = st.updated; if (st._i < host._i) host._i = st._i;
  };
  // 3.9.7: zuerst je Plattform, dann plattformübergreifend in fester Reihenfolge – so hängt das Ergebnis nicht davon ab, welche Meldung zuerst eintrifft
  const rest = [], hosts = [], g1 = new Map(), g2 = new Map();
  for (const [i, st] of list.entries()) {
    if (st.src !== 'afir') { st._i = i; rest.push(st); continue; }
    const h = { ...st, _i: i, feeds: new Set([st.feed]), groups: st.groups.map(g => ({ ...g, feed: st.feed, op: opName(st.op) })), ids: [st.id], reports: [{ id: st.id, feed: st.feed, lat: st.lat, lon: st.lon, sig: groupSig(st), n: pointsOf(st.groups) }], _sig: priceSig(st) };
    const host = near(g1, h).find(([x]) => x.feed === h.feed && fits(x._sig, h._sig))?.[0]; if (host) join(host, h); else { hosts.push(h); put(g1, h); }
  }
  const all = rest, gone = new Set(), pts = (l, cur) => pointsOf(l.filter(g => g.cur === cur)), room = (x, h) => { const f = [...h.feeds][0], o = [...x.feeds].filter(y => y !== f); return ['ac', 'dc', 'unk'].every(k => !pts(h.groups, k) || pts(x.groups.filter(g => g.feed === f), k) + pts(h.groups, k) <= Math.max(0, ...o.map(y => pts(x.groups.filter(g => g.feed === y), k)))); };
  for (const h of hosts.sort((a, b) => a.feed < b.feed ? -1 : a.feed > b.feed ? 1 : a.id < b.id ? -1 : 1)) {
    const l = near(g2, h).filter(([x]) => !gone.has(x)).map(([x, d]) => ({ x, d, same: fits(x._sig, h._sig), twice: twiceReported(x, h), own: [...h.feeds].some(f => x.feeds.has(f)) }))
      .filter(y => y.own ? y.twice && room(y.x, h) : y.same || y.twice).sort((a, b) => a.own - b.own || b.same - a.same || a.d - b.d || (a.x.id < b.x.id ? -1 : 1)), c = l[0];
    if (!c) { all.push(h); put(g2, h); continue; }
    // Teilmeldungen: Was eine Plattform in einem Stück meldet, kann die andere auf mehrere Einträge verteilt haben – solange die Zahl der Ladepunkte je Stromart reicht, ist es derselbe Standort
    const parts = [c.x]; if (c.twice && !c.own) for (const y of l.slice(1)) if (y.twice && !y.own && y.x.feeds.size === 1 && c.x.feeds.size === 1 && [...y.x.feeds][0] === [...c.x.feeds][0] && ['ac', 'dc', 'unk'].every(k => pts([...parts, y.x].flatMap(p => p.groups), k) <= pts(h.groups, k))) { parts.push(y.x); gone.add(y.x); }
    for (const p of parts.slice(1)) join(c.x, p); join(c.x, h);
  }
  const out = all.filter(h => !gone.has(h)).sort((a, b) => a._i - b._i); for (const h of out) delete h._i;
  for (const h of out) {
    if (!h.reports) continue;
    delete h._sig;
    // identische Tarife entdoppeln (AFIR meldet je Ladepunkt einen eigenen Tarifeintrag)
    const rk = [], rates = [], map = h.rates.map(r => { const k = JSON.stringify([r?.p || null, r?.w || null]); let i = rk.indexOf(k); if (i < 0) { i = rates.push(r) - 1; rk.push(k); } else if (r?.u && (!rates[i].u || r.u > rates[i].u)) rates[i] = { ...rates[i], u: r.u }; return i; });
    h.rates = rates; h.groups = h.groups.map(g => ({ ...g, r: [...new Set(g.r.map(i => map[i]))] }));
    if (h.feeds.size > 1) mergeFeeds(h); h.multi = h.feeds.size > 1 && new Set(h.groups.map(g => g.op)).size === 1; delete h.feeds; for (const g of h.groups) { delete g.feed; delete g.op; }
    if (h.reports.length === 1) { delete h.reports; delete h.ids; }
    // gleiche Stromart/Leistung/Stecker/Tarif -> eine Gruppe; Steckertypen zählen nie als zusätzliche Ladepunkte
    const gm = new Map();
    for (const g of h.groups) { const k = JSON.stringify([g.cur, g.kw, [...g.conn].sort(), [...new Set(g.r)].sort()]); const x = gm.get(k); if (x) x.n += g.n || 0; else gm.set(k, { ...g, r: [...new Set(g.r)] }); }
    h.groups = [...gm.values()];
    if (!h.reports) continue;
    // identische Meldungen an exakt gleicher Position: möglicherweise doppelt gemeldet – nicht still abziehen, sondern kennzeichnen
    const same = h.reports.filter(r => r.feed === h.reports[0].feed && haversine(r, h.reports[0]) * 1000 < 3 && r.sig === h.reports[0].sig).length;
    h.twins = same >= 2 ? same : 0;
  }
  return out;
}

// OCM-Einträge, die eine Maschinendaten-Station doppeln: gleicher Betreiber ≤ 80 m, Betreiber unbekannt ≤ 80 m, oder ≤ 25 m in jedem Fall
// 2.19: Roaming-/Ladekarten-Netze statt Betreiber (OCM/OSM nennen oft den Kartenanbieter): für die Dublettenprüfung wie „Betreiber unbekannt“
export const ROAMING_NAME = /^(shell recharge( solutions)?( \([a-z]{2}\))?|(the ?)?new ?motion|charge ?it( mobility)?|charge ?& ?fuel|ladenetz(\.de)?|park ?& ?charge( \(d\))?|intercharge|hubject|nomadpower|charge ?now|plugsurfing|eliso|elvah|e-?charge ?up|ladefuchs|\(?business owner at location\)?)$/i;
// 2.20: Roaming-Dublette nur am selben Standort: keine Autobahn (gegenüberliegende Fahrbahnen), gleiche Straße falls beide bekannt,
// verträgliche Technik (gemeinsame Stromart, falls beide bekannt)
const MW = /autobahn|rast(stätte|anlage|platz|hof)|autohof|tank\s?&\s?rast|(^|[\s,(\/])A ?\d{1,3}(?![\d.,])/i;
const streetOf = a => { const m = String(a || '').split(',')[0].trim().toLowerCase().replace(/ß/g, 'ss').replace(/str\.?(?=\s|$)/g, 'strasse').match(/^([a-zäöü .\-]+?)\s*\d/); return m ? m[1].replace(/[^a-zäöü]/g, '') : null; };
const curs = st => new Set((st.groups || []).map(g => g.cur).filter(c => c === 'ac' || c === 'dc'));
// 2.25: Stationen mit verschiedener Stromart (nur AC gegen nur DC) sind nie dieselben Ladepunkte – keine Dublette, keine Abdeckung
export const curDisjoint = (a, b) => { const x = curs(a), y = curs(b); return x.size > 0 && y.size > 0 && ![...x].some(c => y.has(c)); };
// 2.21: historische Betreibernamen in OCM (Netz heute unter anderem Namen im Register) – wie unbekannter Betreiber behandeln
export const HISTORIC_NAME = /^(innogy( se)?( \(rwe emobility\))?|rwe( emobility| effizienz)?|vattenfall( incharge)?|stromnetz hamburg|be ?emobil|(the ?)?new ?motion)\b/i;
// Betreiberfamilien (Mutter/Ladenetz-Marke): gleicher Betreiber
const FAMILY = [[/^rheinenergie/i, /^tanke\b/i]];
export const sameFamily = (a, b) => FAMILY.some(([x, y]) => (x.test(a || '') && y.test(b || '')) || (y.test(a || '') && x.test(b || '')));
// OCM-Eintrag mit Kartenanbieter-, historischem oder Familiennamen ≤ 80 m an derselben Anlage = Dublette der Registerstation
export const aliasDuplicate = (o, s, d) => d <= 80 && (ROAMING_NAME.test(o.op || '') || HISTORIC_NAME.test(o.op || '') || sameFamily(o.op, s.op)) && roamingSameSite(o, s);
export function roamingSameSite(o, s) {
  const txt = x => `${x.name || ''} ${x.siteName || ''} ${x.addr || ''}`;
  if (MW.test(txt(o)) || MW.test(txt(s))) return false;
  const so = streetOf(o.addr), ss = streetOf(s.addr);
  if (so && ss && so !== ss) return false;
  const co = curs(o), cs = curs(s);
  if (co.size && cs.size && ![...co].some(c => cs.has(c))) return false;
  return true;
}
export function ocmDuplicate(o, near) {
  for (const s of near) {
    if (curDisjoint(o, s)) continue;
    const d = haversine(o, s) * 1000;
    if (d <= 25) return true;
    if (d <= 80 && (!o.op || !s.op || sameOperator(o.op, s.op) || o.op === o.name)) return true;
    if (aliasDuplicate(o, s, d)) return true;
  }
  return false;
}

// OSM-Kacheln: {c: Ladestationen [lat, lon, name, op, cap, site, kind, x], a: Betriebe mit Adresse [lat, lon, name, art, straße, hausnr, plz]}
const csObj = r => ({ lat: r[0], lon: r[1], name: r[2] || '', op: r[3] || '', cap: r[4] ?? null, site: r[5] || '', kind: r[6] || '', x: r[7] || {} });
const tileParts = t => Array.isArray(t) ? { c: t, a: [] } : { c: t?.c || [], a: t?.a || [] };
// Kapazität > 50 ist bei einer Ladestation unplausibel (in OSM gelegentlich kW statt Stellplätze) – wird nicht verwendet
const CAP_MAX = 50;
const GENERIC_SITE = /^(p\s?\d*|(e-?|elektro(fahrzeug|auto)?-?|kunden-?|besucher-?|mitarbeiter-?)?(parkplatz|parkplätze|parking|parkdeck|tiefgarage|parkhaus|stellplätze?)|(e-?|hpc[- ]?)?(lade(station|säule|punkt|park)|charging( station| point| hub)?|elektrotankstelle|stromtankstelle|e-?tankstelle|wallbox|autostrom|schnelllader?))$/i;
export const isGenericSite = n => !n || GENERIC_SITE.test(String(n).trim());

// Adresse „Straße Hausnummer, PLZ Ort“ -> Normalform (gleiche Regel wie pipeline/osm_sites.py)
export const streetNorm = s => String(s || '').toLowerCase().replace(/ß/g, 'ss').replace(/strasse/g, 'str').replace(/str\./g, 'str').replace(/[^a-z0-9äöüàèéìòù]+/g, '');
const hnNorm = s => String(s || '').toLowerCase().replace(/\s+/g, '');
export function parseAddr(a) {
  const parts = String(a || '').split(','), p0 = parts[0].trim();
  let mm = p0.match(/^(.*?)\s+(\d+\s*[a-zA-Z]?(?:\s*[-/]\s*\d+\s*[a-zA-Z]?)?)$/);
  if (!mm) { const lead = p0.match(/^(\d+[a-zA-Z]?)\s+(\D.*)$/); if (lead) mm = [p0, lead[2], lead[1]]; } // „16 Bernhard-Höfel-Straße“ (OCM)
  if (!mm) return null;
  const pc = parts.slice(1).join(',').match(/\b(\d{4,5})\b/);
  return { street: streetNorm(mm[1]), hn: hnNorm(mm[2]), pc: pc ? pc[1] : '' };
}
function hnEq(a, b) {
  if (a === b) return true;
  const rng = x => { const q = x.match(/^(\d+)[a-z]?-(\d+)[a-z]?$/); return q ? [+q[1], +q[2]] : null; }, num = x => /^\d+$/.test(x) ? +x : null;
  for (const [r, n] of [[rng(a), num(b)], [rng(b), num(a)]]) if (r && n != null && r[0] <= n && n <= r[1]) return true;
  return false;
}
const RANK = { Einkaufszentrum: 0, Parkplatz: 2, Restaurant: 2, Schnellrestaurant: 2 };
// Betrieb unter derselben Adresse wie die Ladepunktmeldung (nicht bloße Nähe): eindeutig, ≤ 300 m, PLZ gleich (falls beidseitig vorhanden)
export function addrMatch(st, addrs) {
  const pa = parseAddr(st.addr); if (!pa) return { why: 'unparsed' };
  const hits = addrs.filter(r => r[4] === pa.street && hnEq(r[5], pa.hn) && !(r[6] && pa.pc && r[6] !== pa.pc) && haversine(st, { lat: r[0], lon: r[1] }) <= 0.3);
  if (!hits.length) return { why: 'none' };
  const best = Math.min(...hits.map(r => RANK[r[3]] ?? 1)), top = [...new Set(hits.filter(r => (RANK[r[3]] ?? 1) === best).map(r => r[2]))];
  if (top.length > 1) return { why: 'ambiguous', names: top };
  const r = hits.find(x => x[2] === top[0]);
  return { why: 'ok', name: r[2], kind: r[3], lat: r[0], lon: r[1], d: haversine(st, { lat: r[0], lon: r[1] }) * 1000 };
}

// Zeilen je Kachel nach Breitengrad vorsortiert (0,004°): nur nahe Zeilen werden geprüft; Reihenfolge wie in der Kachel
const latIdx = new WeakMap(), LB = 0.004;
function nearRows(rows, lat) {
  if (rows.length < 24) return rows; let m = latIdx.get(rows);
  if (!m) { m = new Map(); rows.forEach((r, i) => { const k = Math.floor(r[0] / LB); (m.get(k) || m.set(k, []).get(k)).push(i); }); latIdx.set(rows, m); }
  const k = Math.floor(lat / LB), ix = []; for (let a = -1; a <= 1; a++) { const l = m.get(k + a); if (l) ix.push(...l); }
  return ix.sort((a, b) => a - b).map(i => rows[i]);
}
export function attachOSM(stations, csTiles, okAll, failedKeys = new Set()) {
  const stats = { checked: 0, matched: 0, named: 0, byAddr: 0, moved: 0 };
  for (const st of stations) {
    const y = Math.floor(st.lat / SDEG), x = Math.floor(st.lon / SDEG), near = [], addrs = [];
    // 2.7.1: nur aussetzen, wenn eine der 3×3 Nachbarkacheln dieser Station nicht geladen werden konnte
    let ok = okAll;
    if (ok && failedKeys.size) for (let a = -1; a <= 1 && ok; a++) for (let b = -1; b <= 1; b++) if (failedKeys.has(`${y + a}_${x + b}`)) { ok = false; break; }
    st.pos = posInfo(st, null, null, ok); st.tight = ok ? null : '?'; if (!ok) continue;
    // 3.9.1: nur Kacheln, die der Suchbereich (0,004° × 0,006°) wirklich berührt – meist eine statt neun
    for (let a = Math.floor((st.lat - .004) / SDEG); a <= (st.lat + .004) / SDEG; a++) for (let b = Math.floor((st.lon - .006) / SDEG); b <= (st.lon + .006) / SDEG; b++) {
      const t = tileParts(csTiles.get(`${a}_${b}`));
      for (const r of nearRows(t.c, st.lat)) if (Math.abs(r[0] - st.lat) < 0.0015 && Math.abs(r[1] - st.lon) < 0.0025) near.push(csObj(r));
      for (const r of nearRows(t.a, st.lat)) if (Math.abs(r[0] - st.lat) < 0.004 && Math.abs(r[1] - st.lon) < 0.006) addrs.push(r);
    }
    stats.checked++;
    const ot = opTokens(st.op), hit = [], anon = [];
    for (const c of near) {
      const d = haversine(st, c) * 1000, ct = new Set([...opTokens(c.op), ...opTokens(c.x.b)]);
      if (!st.tight && d <= 60 && c.x.a && !OPEN_TAG.test(c.x.a) && (!ct.size || meet(ot, ct))) st.tight = c.x.a; // 3.9.1: Einschränkung am selben Platz, auch wenn die nächste Säule keine Angabe trägt
      if (ct.size && ot.size && meet(ot, ct) && d <= 80) hit.push({ ...c, d });
      else if (!ct.size && d <= 25) anon.push({ ...c, d });
    }
    let osm = null;
    if (hit.length) {
      hit.sort((a, b) => a.d - b.d);
      // mehrere OSM-Objekte desselben Betreibers am Standort: zusammen betrachten (Kapazität nur, wenn bei allen plausibel angegeben)
      const same = hit.filter(c => haversine(c, hit[0]) * 1000 <= 60);
      const caps = same.map(c => c.cap), capBad = caps.some(c => c != null && (c < 1 || c > CAP_MAX));
      osm = { ...hit[0], how: 'op', n: same.length, cap: !capBad && caps.every(c => c != null) ? caps.reduce((s, c) => s + c, 0) : null, capBad: capBad ? caps.find(c => c != null && (c < 1 || c > CAP_MAX)) : null, site: same.map(c => c.site).find(n => !isGenericSite(n)) || '', kind: '', name: same.map(c => c.name).find(n => !isGenericSite(n)) || '' };
      osm.kind = same.find(c => c.site === osm.site)?.kind || '';
    } else if (anon.length === 1) osm = { ...anon[0], how: 'near', n: 1 };
    const am = addrMatch(st, addrs);
    st.addrMatch = am;
    if (osm) { stats.matched++; st.osm = osm; }
    if (osm?.how === 'op') {
      const sn = osm.site || osm.name;
      if (sn && !sameOperator(sn, st.op)) { st.siteName = sn; st.siteKind = osm.site ? osm.kind : ''; st.siteSrc = osm.site ? 'area' : 'csname'; }
      st.nav = { lat: osm.lat, lon: osm.lon, src: 'osm' };
      if (osm.d > 25) stats.moved++;
    }
    if (!st.siteName && am.why === 'ok' && !sameOperator(am.name, st.op)) { st.siteName = am.name; st.siteKind = am.kind; st.siteSrc = 'addr'; stats.byAddr++; }
    if (st.siteName) stats.named++;
    st.pos = posInfo(st, osm, am, ok);
  }
  return stats;
}

function posInfo(st, osm, am, ok) {
  const base = st.src === 'afir' ? 'Betreibermeldung (AFIR)' : st.src === 'ndw' ? 'Betreibermeldung (NDW)' : st.src === 'ch' ? 'Betreibermeldung (BFE)' : st.src === 'fr' ? 'Betreibermeldung (IRVE)' : st.src === 'ocm' ? 'Community-Angabe (Open Charge Map)' : st.src === 'kwi' ? 'Kilowatt Index' : 'Quelle';
  if (osm?.how === 'op') {
    if (osm.d <= 25) return { level: 'confirmed', text: `Ladeposition durch OpenStreetMap bestätigt (Abweichung ${Math.round(osm.d)} m)` };
    return { level: 'moved', text: `${base} liegt ${Math.round(osm.d)} m neben der in OpenStreetMap erfassten Ladestation desselben Betreibers – Navigation führt zur OSM-Ladeposition` };
  }
  const addr = am?.why === 'ok' ? (am.d > 150 ? ` Achtung: Die gemeldete Koordinate liegt ${Math.round(am.d)} m von „${am.name}“ (gleiche Adresse) entfernt – möglicherweise ungenau.` : ` Die Adresse gehört laut OpenStreetMap zu „${am.name}“ (${am.kind}); die genaue Lage der Ladepunkte auf dem Gelände ist nicht unabhängig bestätigt.`) : '';
  if (osm?.how === 'near') return { level: 'near', text: `Position laut ${base}; ${Math.round(osm.d)} m daneben ist in OpenStreetMap eine Ladestation ohne Betreiberangabe erfasst – Zuordnung nicht gesichert.${addr}` };
  if (am?.why === 'ok') return { level: am.d > 150 ? 'doubt' : 'address', text: `Position laut ${base}.${addr}` };
  return { level: 'unconfirmed', text: `Position laut ${base}, nicht unabhängig bestätigt${ok ? ' – keine passende Ladestation in OpenStreetMap' : ' (OSM-Abgleich nicht verfügbar)'}` };
}

// Anzeige: „Standort – Betreiber“ (Standort nur, wenn belegt)
export const stTitle = st => st.siteName ? `${st.siteName} – ${shortOp(st.op) || st.name}` : (/_|\d{5}|^\(business owner/i.test(st.op || '') ? shortOp(st.op) : st.op) || st.name || '';
export const navPoint = st => st.nav || { lat: st.lat, lon: st.lon, src: st.src };
const KIND = { Parkplatz: 'Parkplatz', Parkhaus: 'Parkhaus' };
export const siteLine = st => st.siteName ? `${st.siteName}${st.siteKind ? ' (' + (KIND[st.siteKind] || st.siteKind) + ')' : ''} · Betreiber ${st.op}` : '';

// Ladepunkte: Zahl laut Hauptquelle + Abgleich mit OSM-Kapazität; Widersprüche werden genannt
export function pointsInfo(st, points) {
  const notes = [];
  if (st.reports?.length > 1) notes.push(`${st.reports.length} Meldungen am selben Standort zusammengefasst`);
  if (st.twins >= 2) notes.push(`${st.twins} Meldungen mit identischer Position und Ausstattung – mögliche Doppelmeldung`);
  if (st.npoints && st.nconn > st.npoints) notes.push(`${st.nconn} Anschlüsse, ${st.npoints} gleichzeitig nutzbare Ladepunkte laut OCM`);
  const cap = st.osm?.how === 'op' ? st.osm.cap : null;
  // OSM-Kapazität gilt für den ganzen Standort – mit allen Ladepunkten vergleichen, nicht nur mit den gefilterten (AC/DC)
  let total = st.groups.reduce((s, g) => s + (g.n || 0), 0); if (st.npoints) total = Math.min(total, st.npoints);
  if (total > points) notes.push(`insgesamt ${total} Ladepunkte am Standort (Filter zeigt ${points})`);
  if (st.osm?.capBad != null) notes.push(`OSM-Kapazität ${st.osm.capBad} unplausibel – nicht verwendet`);
  let state = 'single';
  if (cap != null) {
    if (cap === total) { state = 'agree'; notes.push(`OpenStreetMap nennt ebenfalls ${cap}${total !== points ? ' (gesamt)' : ''}`); }
    else { state = 'conflict'; notes.push(`OpenStreetMap nennt ${cap} Ladeplätze, Hauptquelle ${total} – Angaben widersprechen sich`); }
  } else if (st.twins >= 2) state = 'doubt';
  return { n: points, state, notes, text: `${points} Ladepunkt${points === 1 ? '' : 'e'}${state === 'conflict' ? ` (OSM: ${cap}${total !== points ? ' gesamt' : ''})` : state === 'doubt' ? ' (ggf. doppelt gemeldet)' : ''}` };
}

// Quellenabgleich für die Detailansicht
export function crossCheck(st, points) {
  const rows = [], osm = st.osm;
  const pi = pointsInfo(st, points);
  const am = st.addrMatch;
  if (st.siteName) rows.push(['Standort', `${st.siteName}${st.siteKind ? ' (' + st.siteKind + ')' : ''} – ${st.siteSrc === 'addr' ? `gleiche Adresse wie die Ladepunktmeldung (${st.addr}) laut OpenStreetMap` : st.siteSrc === 'area' ? 'die OSM-Ladestation des Betreibers liegt auf dieser Fläche' : 'Name der OSM-Ladestation des Betreibers'}`, 'ok']);
  else rows.push(['Standort', am?.why === 'ambiguous' ? `unter der Adresse sind mehrere Betriebe erfasst (${am.names.slice(0, 3).join(', ')}) – kein Standortname gewählt` : 'kein Standortname belegt (Name wird nicht aus bloßer Nähe abgeleitet)', 'unk']);
  if (osm?.how === 'op') rows.push(['Betreiber', `${st.op}${osm.op || osm.x.b ? ' · OSM: ' + (osm.op || osm.x.b) : ''}`, 'ok']);
  else rows.push(['Betreiber', `${st.op || 'unbekannt'} (nur eine Quelle)`, 'unk']);
  rows.push(['Position', st.pos?.text || '–', st.pos?.level === 'confirmed' ? 'ok' : st.pos?.level === 'moved' || st.pos?.level === 'doubt' ? 'warn' : 'unk']);
  rows.push(['Ladepunkte', `${pi.text}${pi.notes.length ? ' – ' + pi.notes.join('; ') : ''}`, pi.state === 'agree' ? 'ok' : pi.state === 'conflict' || pi.state === 'doubt' ? 'warn' : 'unk']);
  if (osm?.how === 'op' && osm.x.a && /private|customers|no/.test(osm.x.a)) rows.push(['Zugang (OSM)', osm.x.a === 'customers' ? 'nur für Kunden' : osm.x.a, 'warn']);
  return rows;
}

// ---------- 2.7: Ergänzung aus OpenStreetMap ----------
// Eindeutig identifizierte OSM-Ladestationen (Betreiber oder Marke bekannt, öffentlich), die in keiner Primärquelle
// (AFIR, NDW, OCM, Tesla) vorkommen, werden als eigene, auswählbare Station aufgenommen – gekennzeichnet als
// Erfassungslücke der Primärquellen. Preis, Zahlung und (sofern nicht in OSM) Leistung bleiben „unbekannt“.
// Abgedeckt gilt ein OSM-Objekt, wenn eine Primärstation ≤ 60 m entfernt ist oder derselbe Betreiber ≤ 200 m.
// 3.8.1: Nähe allein genügt nicht, wenn beide Seiten verschiedene Betreiber nennen (sonst fehlt ein fremder Schnelllader neben einem anderen Betreiber ganz).
// Schnelllader ohne Steckerangabe: Die Bezeichnung nennt ihn als solchen.
const DC_NAME = /hyper-?charger|super-?charger|\bhpc\b|schnell[- ]?lade|fast ?charg|ultra[- ]?fast/i;
const dcHint = c => !!c.x.dc || (c.x.kw || 0) >= 40 || DC_NAME.test(`${c.name} ${c.x.b || ''}`);
const OPEN_TAG = /^(yes|permissive|public)$/;
const SUP_CLOSED = new Set(['private', 'no', 'delivery', 'agricultural', 'forestry']);
// Beide nennen einen Betreiber und nichts verbindet die Namen (Kartenanbieter und frühere Namen zählen nicht als Betreiber).
// Amtliche Register führen oft eine andere Firma als OSM für dieselbe Säule – dort bleibt die Nähe maßgeblich, außer bei Tesla (nie fremde Säulen).
const REGISTER_SRC = new Set(['afir', 'ndw', 'ch', 'fr']);
function otherOperator(name, ct, s) {
  const tesla = /\btesla\b/i, st = opTokens(s.op);
  if (REGISTER_SRC.has(s.src) && tesla.test(name) === tesla.test(s.op || '')) return false;
  if (!ct.size || !st.size || ROAMING_NAME.test(name) || ROAMING_NAME.test(s.op) || HISTORIC_NAME.test(name) || HISTORIC_NAME.test(s.op) || sameFamily(name, s.op)) return false;
  return !meet(ct, st) && !meet(ct, opTokens(s.name));
}
export function osmSupplements(stations, csTiles, tiles, inArea = null) { // inArea: nur Punkte in Routennähe prüfen (Strecken)
  const grid = new Map(), gk = (la, lo) => `${Math.floor(la * 100)}_${Math.floor(lo * 100)}`;
  for (const s of stations) { const k = gk(s.lat, s.lon); (grid.get(k) || grid.set(k, []).get(k)).push(s); }
  const covered = c => {
    const ct = new Set([...opTokens(c.op), ...opTokens(c.x.b)]);
    const y = Math.floor(c.lat * 100), x = Math.floor(c.lon * 100);
    const oc = dcHint(c) ? 'dc' : c.x.s ? 'ac' : null; // 2.25: Stromart des OSM-Punkts (Typ-2-Steckdosen ohne DC = AC)
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const s of grid.get(`${y + a}_${x + b}`) || []) {
      if (oc && curs(s).size && !curs(s).has(oc)) continue; // eine reine DC-Station deckt keine AC-Säule ab (und umgekehrt)
      if (Math.abs(s.lat - c.lat) > 0.0019) continue; const d = haversine(s, c) * 1000; // > 200 m
      if (d <= 60 && !otherOperator(c.op || c.x.b || '', ct, s)) return true;
      if (d <= 100 && ROAMING_NAME.test(c.op || c.x.b || '')) return true; // 2.19: Kartenanbieter statt Betreiber
      if (d <= 200 && ct.size && (meet(ct, opTokens(s.op)) || meet(ct, opTokens(s.name)))) return true;
    }
    return false;
  };
  const free = [], tight = []; // tight: Säulen mit genannter Einschränkung – gilt am selben Platz (60 m) auch für Säulen desselben Betreibers ohne Angabe
  for (const t of tiles) for (const r of tileParts(csTiles.get(t)).c) {
    if (inArea && !inArea(r[0], r[1])) continue; const c = csObj(r); if (c.x.a && !OPEN_TAG.test(c.x.a)) tight.push(c);
    if (!(c.op || c.x.b || c.x.s || c.x.dc) || SUP_CLOSED.has(c.x.a) || (BIKE.test(`${c.name} ${c.op} ${c.x.b || ''}`) && !dcHint(c) && !((c.x.akw || 0) >= 11)) || covered(c)) continue; // 3.9.1: Ladepunkte für Fahrräder sind keine Ladestation fürs Auto
    // 2.25: auch Ladepunkte ohne Betreiber/Marke, sofern als Ladepunkt mit Steckerangabe erfasst
    free.push(c);
  }
  if (tight.length) for (const c of free) if (!c.x.a) { const k = c.op || c.x.b || '', l = tight.find(t => { const o = t.op || t.x.b || ''; return Math.abs(t.lat - c.lat) < 0.0006 && (!k || !o || sameOperator(k, o)) && haversine(c, t) * 1000 <= 60; }); if (l) c.lim = l.x.a; }
  // mehrere OSM-Ladesäulen desselben Betreibers/derselben Marke ≤ 60 m = ein Standort; ausdrücklich öffentliche und ausdrücklich eingeschränkte Säulen bleiben getrennt
  const said = c => c.x.a ? OPEN_TAG.test(c.x.a) ? 'o' : 'l' : '';
  const out = [], used = new Set();
  for (let i = 0; i < free.length; i++) {
    if (used.has(i)) continue;
    const a = free[i], key = (a.op || a.x.b || '').toLowerCase(), grp = [a]; used.add(i);
    for (let j = i + 1; j < free.length; j++) if (!used.has(j) && Math.abs(free[j].lat - a.lat) < 0.0006 && (free[j].op || free[j].x.b || '').toLowerCase() === key && !(said(free[j]) && grp.some(g => said(g) && said(g) !== said(free[j]))) && haversine(a, free[j]) * 1000 <= 60) { grp.push(free[j]); used.add(j); }
    out.push(supStation(grp));
  }
  return out;
}
function supStation(grp) {
  const lat = grp.reduce((s, c) => s + c.lat, 0) / grp.length, lon = grp.reduce((s, c) => s + c.lon, 0) / grp.length;
  const op = grp.find(c => c.op)?.op || '', brand = grp.find(c => c.x.b)?.x.b || '';
  const caps = grp.map(c => c.cap), cap = caps.every(c => c != null && c >= 1 && c <= CAP_MAX) ? caps.reduce((s, c) => s + c, 0) : null;
  const dc = grp.some(dcHint), kw = Math.max(0, ...grp.map(c => c.x.kw || 0)) || null, akw = Math.max(0, ...grp.map(c => c.x.akw || 0)) || null;
  const sockets = grp.some(c => c.x.s);
  const groups = dc ? [{ n: cap, cur: 'dc', kw, conn: ['ccs'], r: [] }] : sockets ? [{ n: cap, cur: 'ac', kw: akw, conn: ['type2'], r: [] }] : [{ n: cap, cur: 'unk', kw: null, conn: [], r: [] }];
  const site = grp.map(c => c.site).find(n => n && !isGenericSite(n)) || '', name = grp.map(c => c.name).find(n => n && !isGenericSite(n)) || '';
  const tag = grp.find(c => c.x.a)?.x.a, x = tag && !grp[0].x.a ? { ...grp[0].x, a: tag } : grp[0].x, lim = tag ? null : grp.find(c => c.lim)?.lim || null; // Angabe einer Säule gilt für den Standort, unabhängig von der Reihenfolge
  return {
    id: `osm:${lat.toFixed(5)}_${lon.toFixed(5)}`, src: 'osm', supplement: true, op: op || brand, brand, name: name || op || brand || 'Ladepunkt (Betreiber unbekannt)', addr: '',
    lat, lon, cc: '', groups, nconn: null, npoints: cap, rates: [], extra: [], oh: x.oh || null, nObj: grp.length,
    access: x.a ? `Zugang laut OSM: ${x.a}` : 'Zugang nicht angegeben (OSM)', verified: grp.map(c => c.x.cd).filter(Boolean).sort().pop() || null,
    status: null, isTesla: /tesla/i.test(op + ' ' + brand), operational: true,
    siteName: site || '', siteKind: site ? grp.find(c => c.site === site)?.kind || '' : '', siteSrc: site ? 'area' : '',
    nav: { lat, lon, src: 'osm' }, tight: lim, osm: { ...grp[0], x, how: 'self', n: grp.length },
    pos: { level: 'osm', text: 'Position laut OpenStreetMap (nur dort erfasst)' },
    osmUrl: `https://www.openstreetmap.org/?mlat=${lat.toFixed(5)}&mlon=${lon.toFixed(5)}#map=19/${lat.toFixed(5)}/${lon.toFixed(5)}`,
  };
}
