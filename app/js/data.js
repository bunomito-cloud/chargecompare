// Datenzugriff: Geocoding, Routing, Stationsquellen (AFIR-DE, NDW-NL, OCM) und Normalisierung.
import { tilesForRadius, tilesForRoute, haversine, evalRate, nextChange, cheapestAhead, machineStatus, researchStatus, parseFreeText, STATUS, RANKABLE } from './core.js';

export const SRC = {
  afir: { name: 'Mobilithek AFIR (via Ladekrone)', url: 'https://uekala.github.io/ladekrone/v1', info: 'https://github.com/uekala/ladekrone' },
  ndw: { name: 'NDW Open Data (NL)', url: './data/nl', info: 'https://opendata.ndw.nu/' },
  ocm: { name: 'Open Charge Map', url: 'https://api.openchargemap.io/v3/poi', info: 'https://openchargemap.org' },
};

async function getJSON(url, opts = {}, ms = 25000) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { ...opts, signal: ctl.signal });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally { clearTimeout(t); }
}

// ---------- Geocoding (Nominatim) ----------
const EU = 'de,at,ch,it,nl,be,lu,fr,es,pt,hr,si,cz,pl,dk,hu,sk';
const BIG = ['state', 'province', 'region', 'country', 'state_district', 'continent'];
const CITY = ['city', 'town', 'village'];
export async function geocode(q) {
  const u = new URL('https://nominatim.openstreetmap.org/search');
  const plz = /^\s*\d{4,5}\s*$/.test(q);
  u.search = new URLSearchParams({ q: q.trim(), format: 'jsonv2', limit: '6', addressdetails: '1', 'accept-language': 'de', ...(plz ? { countrycodes: EU } : {}) });
  let res = (await getJSON(u, { headers: { Accept: 'application/json' } })) || [];
  if (plz) res = [...res].sort((x, y) => (x.address?.country_code !== 'de') - (y.address?.country_code !== 'de'));
  res = [...res].sort((x, y) => BIG.includes(x.addresstype) - BIG.includes(y.addresstype));
  // Kreis/Provinz an erster Stelle, gleichnamige Stadt in der Nähe vorhanden -> Stadt (z. B. Provinz Bozen vs. Stadt Bozen)
  if (res[0] && res[0].addresstype === 'county') {
    const n0 = res[0].name?.split(/[ ,-]/)[0];
    const c = res.find(r => CITY.includes(r.addresstype) && r.name?.split(/[ ,-]/)[0] === n0 && Math.hypot(r.lat - res[0].lat, (r.lon - res[0].lon) * 0.7) < 0.45);
    if (c) res = [c, ...res.filter(r => r !== c)];
  }
  return res.map(r => ({ lat: +r.lat, lon: +r.lon, label: r.display_name, type: r.addresstype, short: [r.address?.city || r.address?.town || r.address?.village || r.address?.county || r.name, r.address?.postcode, r.address?.country_code?.toUpperCase()].filter(Boolean).join(' · '), cc: r.address?.country_code?.toUpperCase() }));
}

// ---------- Routing (OSRM) ----------
export async function route(points) {
  const c = points.map(p => `${p.lon.toFixed(5)},${p.lat.toFixed(5)}`).join(';');
  const r = await getJSON(`https://router.project-osrm.org/route/v1/driving/${c}?overview=full&geometries=geojson&steps=false`, {}, 40000);
  if (!r || r.code !== 'Ok') throw new Error('Route nicht gefunden');
  const rt = r.routes[0];
  return { coords: rt.geometry.coordinates, km: rt.distance / 1000, min: rt.duration / 60 };
}

// Straßen-Distanzen ab einem Punkt zu vielen Zielen (OSRM table), km
export async function roadDistances(from, dests) {
  const out = new Array(dests.length).fill(null);
  for (let i = 0; i < dests.length; i += 90) {
    const chunk = dests.slice(i, i + 90);
    const c = [from, ...chunk].map(p => `${p.lon.toFixed(5)},${p.lat.toFixed(5)}`).join(';');
    try {
      const r = await getJSON(`https://router.project-osrm.org/table/v1/driving/${c}?sources=0&annotations=distance`, {}, 30000);
      r?.distances?.[0]?.slice(1).forEach((d, j) => { out[i + j] = d == null ? null : d / 1000; });
    } catch { /* Luftlinie-Fallback */ }
  }
  return out;
}

// Paarweise: Routenpunkt -> Station (Hin), mal 2 = Mehrweg (Annahme symmetrisch)
export async function detours(pairs) {
  const out = new Array(pairs.length).fill(null);
  for (let i = 0; i < pairs.length; i += 45) {
    const ch = pairs.slice(i, i + 45);
    const coords = ch.flatMap(p => [p.from, p.to]).map(p => `${p.lon.toFixed(5)},${p.lat.toFixed(5)}`).join(';');
    const src = ch.map((_, j) => 2 * j).join(';'), dst = ch.map((_, j) => 2 * j + 1).join(';');
    try {
      const r = await getJSON(`https://router.project-osrm.org/table/v1/driving/${coords}?sources=${src}&destinations=${dst}&annotations=distance`, {}, 30000);
      ch.forEach((_, j) => { const d = r?.distances?.[j]?.[j]; out[i + j] = d == null ? null : 2 * d / 1000; });
    } catch { }
  }
  return out;
}

// ---------- Kachelquellen ----------
const tileCache = new Map();
async function tileSource(key, base, tiles, onErr, current = 'dc') {
  // Metadaten max. 15 min zwischenspeichern; neuer Datenstand => Kachel-Cache verwerfen
  let hit = tileCache.get(base + 'meta');
  if (!hit || Date.now() - hit.t > 9e5) {
    const meta = await getJSON(`${base}/meta.json`, { cache: 'no-cache' }).catch(e => { onErr(e); return null; });
    if (meta && hit && hit.meta.generated !== meta.generated) for (const k of [...tileCache.keys()]) if (k.startsWith(base)) tileCache.delete(k);
    hit = meta ? { t: Date.now(), meta } : null;
    if (hit) tileCache.set(base + 'meta', hit);
  }
  const meta = hit?.meta;
  if (!meta) return { meta: null, stations: [] };
  const have = new Set(meta.tiles);
  const want = tiles.filter(t => have.has(t));
  const res = await Promise.all(want.map(async t => {
    const k = base + t;
    const dir = key === 'ndw' && current === 'dc' ? 'dc' : 'tiles';
    const k2 = k + dir;
    if (!tileCache.has(k2)) tileCache.set(k2, getJSON(`${base}/${dir}/${t}.json`).catch(() => null));
    return tileCache.get(k2);
  }));
  return { meta, stations: res.filter(Boolean).flatMap(r => r.stations.map(s => ({ ...s, _gen: r.generated }))) };
}

// OCM CurrentTypeID: 10 = AC einphasig, 20 = AC dreiphasig, 30 = DC
const CUR = { 10: 'ac', 20: 'ac', 30: 'dc' };
const OCM_CONN = { 33: 'ccs', 25: 'type2', 1036: 'type2', 2: 'chademo', 32: 'ccs1' };

function normTile(s, src) {
  const groups = (s.g || []).map(g => ({ n: g.n, cur: g.c, kw: g.kw || null, conn: g.k || [], r: g.r || [] }));
  return { access: src === 'afir' ? 'Öffentlich zugänglich (AFIR-Meldepflicht gilt nur für öffentliche Ladepunkte)' : 'Öffentlich zugänglich (NDW-Register öffentlicher Ladepunkte)', id: s.id, src, op: s.o || '', name: s.o || '', addr: s.a || '', lat: s.la, lon: s.lo, cc: s.cc || (src === 'afir' ? 'DE' : ''), groups, rates: s.r || [], extra: s.x || [], oh: s.oh || null, updated: s.u, gen: s._gen, isTesla: /tesla/i.test(s.o || '') || s.s === 'tesla' };
}

export function normOCM(p) {
  const a = p.AddressInfo || {};
  const groups = (p.Connections || []).map(c => { const conn = OCM_CONN[c.ConnectionTypeID] || 'other'; const cur = ['ccs', 'chademo', 'ccs1'].includes(conn) ? 'dc' : CUR[c.CurrentTypeID] || (c.PowerKW > 43 ? 'dc' : 'ac'); return { n: c.Quantity || 1, cur, kw: c.PowerKW || null, conn: [conn], r: [] }; });
  const op = p.OperatorInfo?.Title && !/unknown/i.test(p.OperatorInfo.Title) ? p.OperatorInfo.Title : (a.Title || '');
  return {
    id: `ocm:${p.ID}`, src: 'ocm', op, name: a.Title || op, addr: [a.AddressLine1, [a.Postcode, a.Town].filter(Boolean).join(' ')].filter(Boolean).join(', '),
    lat: a.Latitude, lon: a.Longitude, cc: a.Country?.ISOCode || '', groups, rates: [], extra: [], oh: null,
    usageCost: p.UsageCost || null, usage: p.UsageType?.Title || null, access: p.UsageType?.Title ? `${p.UsageType.Title} (Community-Angabe OCM)` : 'Zugang nicht angegeben', verified: p.DateLastVerified || p.DateLastStatusUpdate || null,
    operational: p.StatusType ? p.StatusType.IsOperational !== false : true, isTesla: /tesla/i.test(op), ocmUrl: `https://map.openchargemap.io/?id=${p.ID}`,
  };
}

function encodePolyline(pts) {
  let out = '', pl = 0, pn = 0;
  const enc = v => { v = v < 0 ? ~(v << 1) : v << 1; let s = ''; while (v >= 0x20) { s += String.fromCharCode((0x20 | (v & 0x1f)) + 63); v >>= 5; } return s + String.fromCharCode(v + 63); };
  for (const p of pts) { const la = Math.round(p.lat * 1e5), lo = Math.round(p.lon * 1e5); out += enc(la - pl) + enc(lo - pn); pl = la; pn = lo; }
  return out;
}

async function ocm(params, key) {
  if (!key) throw new Error('Kein OCM-Schlüssel (Einstellungen)');
  const u = new URL(SRC.ocm.url);
  u.search = new URLSearchParams({ maxresults: '2000', distanceunit: 'KM', verbose: 'false', compact: 'false', ...params });
  const r = await getJSON(u, { headers: { 'X-API-Key': key } }, 40000);
  return (r || []).map(normOCM).filter(s => s.lat && s.lon);
}

// Stationen für Umkreis oder Route laden. Liefert {stations, sources:[{name, ok, info}]}
export async function loadStations({ center, radiusKm, profile, corridorKm, ocmKey, current }) {
  const tiles = profile ? tilesForRoute(profile, corridorKm) : tilesForRadius(center.lat, center.lon, radiusKm);
  const sources = [];
  const err = name => e => sources.push({ name, ok: false, info: String(e.message || e) });
  const [de, nl, oc] = await Promise.all([
    tileSource('afir', SRC.afir.url, tiles, err(SRC.afir.name)),
    tileSource('ndw', SRC.ndw.url, tiles, err(SRC.ndw.name), current),
    (profile
      ? ocm({ polyline: encodePolyline(profile.pts.filter((_, i) => i % 4 === 0 || i === profile.pts.length - 1)), distance: String(corridorKm), ...(current === 'dc' ? { minpowerkw: '40' } : {}) }, ocmKey)
      : ocm({ latitude: center.lat, longitude: center.lon, distance: String(radiusKm), ...(current === 'dc' ? { minpowerkw: '40' } : {}) }, ocmKey)
    ).catch(e => { err(SRC.ocm.name)(e); return []; }),
  ]);
  if (de.meta) sources.push({ name: SRC.afir.name, ok: true, info: `${de.stations.length} Stationen, Stand ${new Date(de.meta.generated).toLocaleString('de-DE')}`, generated: de.meta.generated, url: SRC.afir.info });
  if (nl.meta) sources.push({ name: SRC.ndw.name, ok: true, info: `${nl.stations.length} DC-Stationen, Stand ${new Date(nl.meta.generated).toLocaleString('de-DE')}`, generated: nl.meta.generated, url: SRC.ndw.info });
  if (oc.length || ocmKey) sources.push({ name: SRC.ocm.name, ok: true, info: `${oc.length} Stationen (Live-Abfrage ${new Date().toLocaleTimeString('de-DE')})`, url: SRC.ocm.info });
  const machine = [...de.stations.map(s => normTile(s, 'afir')), ...nl.stations.map(s => normTile(s, 'ndw'))];
  // OCM nur, wo keine Maschinendaten-Station in 80 m liegt (keine Dubletten)
  const grid = new Map();
  const gk = (la, lo) => `${Math.round(la * 200)}_${Math.round(lo * 200)}`;
  for (const m of machine) { const k = gk(m.lat, m.lon); (grid.get(k) || grid.set(k, []).get(k)).push(m); }
  const near = s => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = grid.get(`${Math.round(s.lat * 200) + a}_${Math.round(s.lon * 200) + b}`); if (l && l.some(m => haversine(m, s) < 0.08)) return true; } return false; };
  const ocmOnly = oc.filter(s => !['DE', 'NL'].includes(s.cc) && !near(s) && !/private/i.test(s.usage || ''));
  return { stations: [...machine, ...ocmOnly], sources };
}

// ---------- Angebote je Station ----------
const PAY = {
  tesla: 'Tesla-Konto (automatisch am Supercharger)',
  adhoc: 'Ad-hoc ohne Vertrag: Kartenterminal oder QR-Code/Web (Kredit-/Debitkarte, Apple Pay) – genaue Art je Säule nicht gemeldet',
  unknown: 'Zahlungsweg unbekannt – vor Ort prüfen',
};
const METHOD_LABEL = { card: 'Kredit-/Debitkarte am Terminal', applepay: 'Apple Pay (kontaktlos)', girocard: 'Girocard', qr: 'QR-Code/Web-Checkout', app: 'Betreiber-App', rfid: 'Ladekarte', contract: 'Konto/Abo', tesla: 'Tesla-Konto' };

export function payCompatible(methods, profile) {
  if (!methods || !methods.length) return null;
  return methods.some(m => (m === 'card' && (profile.visa || profile.mastercard || profile.maestro)) || (m === 'qr' && (profile.visa || profile.mastercard || profile.applepay)) ||
    (m === 'applepay' && profile.applepay) || (m === 'girocard' && profile.girocard) || (m === 'app' && profile.apps) || (m === 'tesla' && profile.tesla) || (m === 'rfid' && profile.rfid) || (m === 'contract' && profile.apps));
}

function groupMatches(g, f) {
  if (f.current && f.current !== 'any' && g.cur !== f.current) return false;
  if (f.minKw && (g.kw || 0) < f.minKw) return false;
  if (f.ccsOnly && g.cur === 'dc' && !g.conn.includes('ccs')) return false;
  return true;
}

export function matchingGroups(st, f) { return st.groups.filter(g => groupMatches(g, f)); }

function fx(amount, currency, rates) {
  if (amount == null) return null;
  if (!currency || currency === 'EUR') return amount;
  const r = rates?.[currency];
  return r ? amount / r : null; // rates: 1 EUR = r Fremdwährung
}

function machineOffers(st, groups, date, now) {
  const out = [];
  const idx = new Set(groups.flatMap(g => g.r));
  for (const i of idx) {
    const rate = st.rates[i]; if (!rate) continue;
    const p = evalRate(rate, date); if (!p) continue;
    const q = machineStatus({ generated: st.gen, updated: rate.u, now, vq: rate.vq });
    const hiF = rate.vq === 'unklar' ? rate.vhi || 1.21 : null;
    const nc = nextChange(rate, date), ah = cheapestAhead(rate, date);
    out.push({
      kind: st.isTesla ? 'tesla-adhoc' : 'adhoc', label: st.isTesla ? 'Ad-hoc-Preis (Fremdfahrzeuge/ohne Tesla-Konto)' : 'Ad-hoc-Preis (ohne Vertrag)',
      energy: p.energy, energyHi: hiF ? +(p.energy * hiF).toFixed(4) : null, minute: p.minute, session: p.session, idle: p.idle,
      status: q.status, why: q.why, source: st.src === 'afir' ? SRC.afir.name : SRC.ndw.name, sourceUrl: st.src === 'afir' ? SRC.afir.info : SRC.ndw.info,
      updated: rate.u, fetched: st.gen, currency: 'EUR', methods: ['card', 'qr', 'applepay'], payText: PAY.adhoc, payStatus: STATUS.HINT,
      next: nc, ahead: ah && ah.energy < p.energy ? ah : null, alt: rate.alt || null,
    });
  }
  return out;
}

function researchMatches(e, st, groups) {
  if (e.stationId) return e.stationId === st.id || (e.lat && haversine(e, st) < 0.15);
  if (e.country && e.country !== '*' && st.cc && e.country !== st.cc) return false;
  if (e.country && e.country !== '*' && !st.cc) return false;
  let re; try { re = new RegExp(e.match || e.operator, 'i'); } catch { return false; }
  if (!re.test(st.op) && !re.test(st.name)) return false;
  return groups.some(g => (!e.current || e.current === '*' || g.cur === e.current) && (!e.minKw || (g.kw || 0) >= e.minKw) && (!e.maxKw || (g.kw || 0) <= e.maxKw));
}

function researchOffer(e, now, fxRates, date) {
  if (e.window && !(e.window.from <= hm(date) && hm(date) < e.window.to) && !(e.window.from > e.window.to && (hm(date) >= e.window.from || hm(date) < e.window.to))) return null;
  const q = researchStatus(e, now);
  const conv = fx(e.energy, e.currency, fxRates);
  const status = conv == null ? STATUS.UNK : q.status;
  return {
    kind: e.kind || 'adhoc', label: e.kind === 'tesla' ? 'Tesla-Fahrertarif' : e.kind === 'contract' ? 'Vertrags-/App-Tarif' : 'Ad-hoc-Preis (ohne Vertrag)',
    energy: conv, energyOrig: e.energy, currency: e.currency || 'EUR', minute: e.minute ? { v: fx(e.minute.v, e.currency, fxRates), from: e.minute.from || 0, cap: e.minute.cap ?? null } : null,
    session: fx(e.session || 0, e.currency, fxRates) || 0, status, why: conv == null ? `Kein Wechselkurs für ${e.currency} hinterlegt` : q.why,
    source: e.source?.title || (e.origin === 'user' ? 'Eigene Erfassung' : 'Recherche'), sourceUrl: e.source?.url || null, updated: e.sourceDate || null, fetched: e.checked,
    methods: e.payment || (e.kind === 'tesla' ? ['tesla'] : null), payText: e.paymentText || (e.payment ? e.payment.map(m => METHOD_LABEL[m] || m).join(', ') : (e.kind === 'tesla' ? PAY.tesla : PAY.unknown)),
    payStatus: e.payment ? q.status : STATUS.UNK, researchId: e.id, upTo: !!e.upTo, note: e.note || null, scope: e.stationId ? 'Standort' : `Betreiber ${e.operator}${e.country && e.country !== '*' ? ' in ' + e.country : ''}${e.current && e.current !== '*' ? ' (' + e.current.toUpperCase() + ')' : ''}`,
  };
}
const hm = d => d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Europe/Berlin' });

// Alle Angebote einer Station + das für den Nutzer maßgebliche (best)
export function offersFor(st, { date, now, filters, research, profile, fxRates }) {
  const groups = matchingGroups(st, filters);
  const all = machineOffers(st, groups, date, now);
  for (const e of research) if (researchMatches(e, st, groups)) { const o = researchOffer(e, now, fxRates, date); if (o) all.push(o); }
  if (st.src === 'ocm' && st.usageCost) {
    const p = parseFreeText(st.usageCost);
    const age = st.verified ? (now - new Date(st.verified)) / 864e5 : Infinity;
    if (p && p.energy != null) all.push({ kind: 'adhoc', label: 'Preisangabe Community (OCM)', energy: p.energy, currency: 'EUR', session: 0, minute: null, status: age <= 90 ? STATUS.HINT : STATUS.OLD, why: age <= 90 ? 'Community-Angabe, nicht amtlich' : `Community-Angabe, zuletzt bestätigt ${st.verified ? new Date(st.verified).toLocaleDateString('de-DE') : 'nie'}`, source: SRC.ocm.name, sourceUrl: st.ocmUrl, updated: st.verified, fetched: now.toISOString(), methods: null, payText: PAY.unknown, payStatus: STATUS.UNK, freeText: st.usageCost });
    else all.push({ kind: 'info', label: 'Preistext (OCM)', energy: null, status: p?.obsolete ? STATUS.OLD : STATUS.UNK, why: p?.obsolete ? 'Angabe in Kuna (vor 2023) – veraltet' : 'Nicht als €/kWh auswertbar', source: SRC.ocm.name, sourceUrl: st.ocmUrl, freeText: st.usageCost, payText: PAY.unknown, payStatus: STATUS.UNK });
  }
  // Tesla: Fahrertarif maßgeblich. Ohne Erfassung: Ad-hoc-Preis als Obergrenze (HINWEIS).
  if (st.isTesla) {
    const driver = all.filter(o => o.kind === 'tesla' && RANKABLE(o.status));
    const adhoc = all.filter(o => o.kind === 'tesla-adhoc' && RANKABLE(o.status)).sort((a, b) => a.energy - b.energy)[0];
    if (!driver.length && adhoc) all.push({ ...adhoc, kind: 'tesla-bound', label: 'Tesla-Fahrertarif unbekannt – Obergrenze', status: STATUS.HINT, why: 'Fahrertarif wird nicht per AFIR gemeldet; gerechnet mit dem Ad-hoc-Preis für Fremdfahrzeuge als Obergrenze. Tatsächlichen Preis in der Tesla-App prüfen und erfassen.', methods: ['tesla'], payText: PAY.tesla, payStatus: STATUS.OK, ahead: adhoc.ahead });
  }
  for (const o of all) { o.payOk = o.methods ? payCompatible(o.methods, profile) : null; }
  const pool = all.filter(o => RANKABLE(o.status) && o.energy != null && o.payOk !== false && (st.isTesla ? ['tesla', 'tesla-bound'].includes(o.kind) : o.kind !== 'tesla'));
  // Vorrang: eigene Erfassung > Maschinendaten > Recherche > Community; innerhalb gleicher Stufe günstigster
  const prio = o => (o.source === 'Eigene Erfassung' ? 0 : o.kind === 'adhoc' && (o.source === SRC.afir.name || o.source === SRC.ndw.name) ? 1 : o.kind === 'tesla' ? 0 : o.source === SRC.ocm.name ? 3 : 2);
  pool.sort((a, b) => prio(a) - prio(b) || (a.energyHi ?? a.energy) - (b.energyHi ?? b.energy));
  const best = pool[0] || null;
  const kw = Math.max(0, ...groups.map(g => g.kw || 0));
  return { all, best, groups, maxKw: kw, points: groups.reduce((s, g) => s + (g.n || 0), 0) };
}
