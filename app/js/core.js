// ChargeCompare 2.0 – reine Logik (ohne DOM), in Node und Browser nutzbar.
// Preise, Zeitfenster, Datenqualität, Kosten, Energiemodell, Empfehlungen.

export const STATUS = { OK: 'BESTÄTIGT', HINT: 'HINWEIS', OLD: 'VERALTET', UNK: 'UNBEKANNT' };
const DAY = 864e5;

// ---------- Geometrie ----------
export function haversine(a, b) {
  const R = 6371.0088, r = Math.PI / 180;
  const dLa = (b.lat - a.lat) * r, dLo = (b.lon - a.lon) * r;
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function tilesForBox(s, w, n, e, deg = 0.25) {
  const out = [];
  for (let y = Math.floor(s / deg); y <= Math.floor(n / deg); y++)
    for (let x = Math.floor(w / deg); x <= Math.floor(e / deg); x++) out.push(`${y}_${x}`);
  return out;
}

export function tilesForRadius(lat, lon, km, deg = 0.25) {
  const dLa = km / 111.2, dLo = km / (111.2 * Math.cos(lat * Math.PI / 180));
  return tilesForBox(lat - dLa, lon - dLo, lat + dLa, lon + dLo, deg);
}

// Route (Array von [lon,lat]) -> kumulierte km, ausgedünnte Punkte
// 2.15: Punkt auf der Route bei km (für richtungsgebundene Umwege); Stützpunkte aus routeProfile
export function pointAtKm(prof, km) {
  const p = prof.pts; if (!p.length) return null; km = Math.max(0, Math.min(prof.km, km));
  let lo = 0, hi = p.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (p[m].km <= km) lo = m; else hi = m; }
  const a = p[lo], b = p[hi], t = b.km > a.km ? (km - a.km) / (b.km - a.km) : 0;
  return { lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t, km };
}
// 3.4.8: exakter Punkt samt Fahrtrichtung (Grad) auf dem vollständigen Straßenverlauf. Der auf 0,5 km vereinfachte Verlauf (routeProfile) schneidet Kurven ab;
// Messpunkte lagen dadurch neben der Fahrbahn und rasteten auf der Gegenfahrbahn ein – Stationen direkt an der Ausfahrt bekamen 5–25 km Umweg.
export function exactRoute(coords) {
  const cum = new Float64Array(coords.length); for (let i = 1; i < coords.length; i++) cum[i] = cum[i - 1] + haversine({ lat: coords[i - 1][1], lon: coords[i - 1][0] }, { lat: coords[i][1], lon: coords[i][0] });
  const total = cum[coords.length - 1] || 0;
  return (km, back = false) => {
    if (coords.length < 2) return null; const k = Math.max(0, Math.min(total, km)); let lo = 0, hi = coords.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= k) lo = m; else hi = m; }
    const [x0, y0] = coords[lo], [x1, y1] = coords[hi], t = cum[hi] > cum[lo] ? (k - cum[lo]) / (cum[hi] - cum[lo]) : 0, r = Math.PI / 180, b = Math.atan2((x1 - x0) * Math.cos(y0 * r), y1 - y0) / r;
    return { lat: y0 + (y1 - y0) * t, lon: x0 + (x1 - x0) * t, brg: Math.round((b + (back ? 180 : 0) + 360) % 360) % 360 };
  };
}
export function routeProfile(coords) {
  const pts = []; let km = 0, prev = null;
  for (const [lon, lat] of coords) {
    const p = { lat, lon };
    if (prev) km += haversine(prev, p);
    if (!prev || km - pts[pts.length - 1].km > 0.5) pts.push({ lat, lon, km });
    prev = p;
  }
  const last = coords[coords.length - 1];
  if (pts.length && pts[pts.length - 1].km < km) pts.push({ lat: last[1], lon: last[0], km });
  return { pts, km };
}

export function tilesForRoute(profile, km, deg = 0.25) {
  const set = new Set();
  for (let i = 0; i < profile.pts.length; i += 2) {
    const p = profile.pts[i];
    for (const t of tilesForRadius(p.lat, p.lon, km, deg)) set.add(t);
  }
  return [...set];
}

// Nächster Routenpunkt (Luftlinie) -> {km entlang der Route, Abstand}
// 3.1: Rasterindex über die Routenpunkte (0,05°): statt jede Station mit jedem Punkt (≈ 7 Mio. Abstände je Langstrecke) nur mit den Punkten der Umgebung vergleichen.
// maxKm: nur Treffer bis zu dieser Entfernung sind von Interesse – weiter entfernte Stationen liefern { d: Infinity } ohne Rechnung. Ergebnis innerhalb maxKm identisch zur Vollsuche.
const RG = 0.05, routeIdx = new WeakMap();
function routeIndex(profile) {
  let g = routeIdx.get(profile); if (g) return g; g = new Map();
  profile.pts.forEach((q, i) => { const k = Math.floor(q.lat / RG) * 10000 + Math.floor(q.lon / RG); const l = g.get(k); if (l) l.push(i); else g.set(k, [i]); });
  routeIdx.set(profile, g); return g;
}
export function nearestOnRoute(profile, p, maxKm = null) {
  let best = null, bi = -1;
  const KD = 111.19; let lim = maxKm != null && maxKm < 100 ? maxKm : Infinity; // Breitengradabstand ist eine sichere Untergrenze der Entfernung
  const test = i => { const q = profile.pts[i]; if (Math.abs(q.lat - p.lat) * KD > lim + 1e-6) return; const d = haversine(q, p); if (!best || d < best.d || (d === best.d && i < bi)) { best = { d, km: q.km, lat: q.lat, lon: q.lon }; bi = i; if (d < lim) lim = d; } };
  if (maxKm != null && maxKm < 100) { // größere/unbegrenzte Suche: vollständig
    const g = routeIndex(profile), dy = Math.ceil(maxKm / (111.2 * RG)), dx = Math.ceil(maxKm / (111.2 * RG * Math.max(0.1, Math.cos(p.lat * Math.PI / 180)))), y = Math.floor(p.lat / RG), x = Math.floor(p.lon / RG);
    for (let a = -dy; a <= dy; a++) for (let b = -dx; b <= dx; b++) { const l = g.get((y + a) * 10000 + x + b); if (l) for (const i of l) test(i); }
    return best && best.d <= maxKm ? best : { d: Infinity, km: null, lat: null, lon: null };
  }
  for (let i = 0; i < profile.pts.length; i++) test(i);
  return best;
}

// ---------- Zeit (2.10: Ortszeit der Station) ----------
// Tarifzeitfenster gelten in der Ortszeit des Ladepunkts. Anzeigen erfolgen in Stations-Ortszeit; weicht die Gerätezeitzone
// ab, wird „Ortszeit“ ergänzt. Sommer-/Winterzeit übernimmt die IANA-Zeitzone (Intl).
export const TZ_BY_CC = { DE: 'Europe/Berlin', AT: 'Europe/Vienna', IT: 'Europe/Rome', CH: 'Europe/Zurich', NL: 'Europe/Amsterdam', BE: 'Europe/Brussels', FR: 'Europe/Paris', CZ: 'Europe/Prague', SI: 'Europe/Ljubljana', HR: 'Europe/Zagreb', ES: 'Europe/Madrid', PL: 'Europe/Warsaw', DK: 'Europe/Copenhagen', LU: 'Europe/Luxembourg', HU: 'Europe/Budapest', SK: 'Europe/Bratislava', SE: 'Europe/Stockholm', NO: 'Europe/Oslo', LI: 'Europe/Vaduz', SM: 'Europe/San_Marino', MC: 'Europe/Monaco', VA: 'Europe/Vatican', AD: 'Europe/Andorra', BA: 'Europe/Sarajevo', RS: 'Europe/Belgrade', ME: 'Europe/Podgorica', MK: 'Europe/Skopje', AL: 'Europe/Tirane', GB: 'Europe/London', IE: 'Europe/Dublin', PT: 'Europe/Lisbon', FI: 'Europe/Helsinki', GR: 'Europe/Athens', RO: 'Europe/Bucharest', BG: 'Europe/Sofia', EE: 'Europe/Tallinn', LV: 'Europe/Riga', LT: 'Europe/Vilnius' };
export const DEFAULT_TZ = 'Europe/Berlin';
export const stationTz = st => st?.tz || TZ_BY_CC[st?.cc] || DEFAULT_TZ;
const fmtC = new Map();
const fmtFor = (tz, kind) => { const k = tz + '|' + kind; if (!fmtC.has(k)) fmtC.set(k, kind === 'parts'
  ? new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  : new Intl.DateTimeFormat('de-DE', { timeZone: tz || undefined, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })); return fmtC.get(k); };
const WD = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
// 3.0: Der Zeitzonenversatz wird je Zone und voller UTC-Stunde nur einmal über Intl bestimmt (Umstellungen liegen auf vollen UTC-Stunden), der Rest ist Rechnen –
// die Formatierung kostete sonst zwei Drittel der gesamten Planungszeit.
const offC = new Map();
export function localPartsIntl(date, tz = DEFAULT_TZ) {
  const p = Object.fromEntries(fmtFor(tz || DEFAULT_TZ, 'parts').formatToParts(date).map(x => [x.type, x.value]));
  return { wd: WD[p.weekday], hm: `${p.hour === '24' ? '00' : p.hour}:${p.minute}`, ymd: `${p.year}-${p.month}-${p.day}`, month: +p.month };
}
const two = v => v < 10 ? '0' + v : '' + v;
export function localParts(date, tz = DEFAULT_TZ) {
  const t = +date, h = Math.floor(t / 36e5), k = (tz || DEFAULT_TZ) + h; let off = offC.get(k);
  if (off === undefined) { const p = localPartsIntl(new Date(h * 36e5), tz), [Y, M, D] = p.ymd.split('-').map(Number), [H, m] = p.hm.split(':').map(Number); off = Date.UTC(Y, M - 1, D, H, m) - h * 36e5; if (offC.size > 5000) offC.clear(); offC.set(k, off); }
  const d = new Date(t + off), mo = d.getUTCMonth() + 1;
  return { wd: (d.getUTCDay() + 6) % 7, hm: `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`, ymd: `${d.getUTCFullYear()}-${two(mo)}-${two(d.getUTCDate())}`, month: mo };
}
export function deviceTz() { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || null; } catch { return null; } }
// „HH:MM“ in der Ortszeit tz; „ Ortszeit“, wenn die Gerätezeit zu diesem Zeitpunkt anders lautet
export function clock(d, tz = DEFAULT_TZ) { return fmtFor(tz || DEFAULT_TZ, 'hm').format(new Date(d)); }
export function timeAt(d, tz = DEFAULT_TZ) { const t = clock(d, tz); return t !== fmtFor('', 'hm').format(new Date(d)) ? `${t} Ortszeit` : t; }

// 3.5: auf Minuten vergleichen. Frankreich meldet „10:00:00“ – der Textvergleich mit „10:00“ rechnete die volle Stunde noch zum vorherigen Preisfenster (falscher Preis bei Abfahrten zur vollen Stunde, Preiswechsel 15 min zu spät angezeigt)
const hhmmOf = x => /^23:59(:59)?$/.test(x) ? '24:00' : String(x).slice(0, 5);
export function inClock(hm, s, e) {
  s = hhmmOf(s); e = hhmmOf(e);
  if (s === e) return true;
  return s < e ? (hm >= s && hm < e) : (hm >= s || hm < e);
}

function periodMatches(per, date, lp) {
  if (per.a) {
    if (per.a[0] && date < new Date(per.a[0])) return false;
    if (per.a[1] && date >= new Date(per.a[1])) return false;
  }
  if (per.sp && !per.d) return false;              // nur Sondertage: nicht bestimmbar -> trifft nicht zu
  if (per.d && !per.d.includes(lp.wd)) return false;
  if (per.m && !per.m.includes(lp.month)) return false;
  if (per.t && !per.t.some(([s, e]) => inClock(lp.hm, s, e))) return false;
  return true;
}

// 3.9.1 Gültigkeitsgrenzen: Angaben mit Zeitzone sind ein fester Zeitpunkt, Angaben ohne (z. B. „2026-12-31T23:59:59“) gelten in der Ortszeit der Station. Vorher zählte dafür die Zeitzone des Geräts.
// Ein Ende „…:59“ schließt die Minute ein; jedes andere Ende gehört schon zum nächsten Tarif – sonst galten zum vollen Wechselzeitpunkt beide Preise oder keiner.
const dateMs = new Map(); // Datumsangaben der Tarife nur einmal auswerten
const bound = s => { let v = dateMs.get(s); if (v === undefined) { const z = /(Z|[+-]\d\d:?\d\d)$/.test(s), full = s.length <= 10, inc = full || /:\d\d:59/.test(s);
  v = z ? { ms: +new Date(s.replace(/(\.\d{3})\d+/, '$1')) + (inc ? 1000 : 0) } : { day: s.slice(0, 10), from: full ? s + 'T00:00' : s.slice(0, 16), to: full ? s + 'T23:59' : s.slice(0, 16), inc };
  if (dateMs.size > 20000) dateMs.clear(); dateMs.set(s, v); } return v; };
const wall = lp => `${lp.ymd}T${lp.hm}`;
const notYet = (s, date, lp) => { const b = bound(s); return b.ms != null ? +date < (/:\d\d:59/.test(s) ? b.ms - 1000 : b.ms) : wall(lp) < b.from; };
const ended = (s, date, lp) => { const b = bound(s); return b.ms != null ? +date >= b.ms : b.inc ? wall(lp) > b.to : wall(lp) >= b.to; };
// Kalendertag „YYYY-MM-DD“ in einer Zeitzone; Gültigkeit „von/bis Tag“ jeweils einschließlich
export const dayIn = (date, tz = DEFAULT_TZ) => localParts(date, tz).ymd;
export const dayValid = (r, date, tz = DEFAULT_TZ) => { if (!r.from && !r.to) return true; const d = dayIn(date, tz); return (!r.from || d >= String(r.from).slice(0, 10)) && (!r.to || d <= String(r.to).slice(0, 10)); };
export const daysBetween = (a, b, tz = DEFAULT_TZ) => Math.round((Date.parse(dayIn(b, tz)) - Date.parse(dayIn(a, tz))) / 864e5); // Kalendertage
export function validAt(w, date, lp = localParts(date)) {
  if (!w) return true;
  if (w.s && notYet(w.s, date, lp)) return false;
  if (w.e && ended(w.e, date, lp)) return false;
  if (w.in && w.in.length && !w.in.some(p => periodMatches(p, date, lp))) return false;
  if (w.ex && w.ex.some(p => periodMatches(p, date, lp))) return false;
  return true;
}

// Tagesweise gemeldete Preise nennen als Ende oft den Tag, an dem schon der Nachfolger beginnt (OCPI: Ende ausschließlich). Beginnt am Endtag ein gleichartiger Preis, gilt an diesem Tag nur der neue;
// ohne Nachfolger bleibt der Endtag eingeschlossen (Quartalspreise „bis 31.12.“). Meldet ein Tarif seine Tage nachweislich so verkettet, gilt das auch für den letzten Tag der Kette.
// Nachfolger ist nur, wer dieselbe Zeit abdeckt: Beginnt am Endtag des Tagpreises bloß ein Nachtpreis, gilt der Tagpreis bis zum Abend weiter.
const starts = new WeakMap(), part = w => w.in || w.ex ? JSON.stringify([w.in, w.ex]) : '';
function succeeded(rate, c, date, lp) {
  const e = c.w?.e; if (!e) return false; const b = bound(e); if (b.ms != null || b.day !== lp.ymd || !b.inc) return false;
  const first = x => bound(x.w?.s || '0000-00-00').day;
  let m = starts.get(rate); if (!m) { m = new Map(); for (const x of rate.p || []) if (x.w?.s) { const y = bound(x.w.s); if (y.ms == null) (m.get(x.t + y.day) || m.set(x.t + y.day, []).get(x.t + y.day)).push(x); }
    m.chain = new Set((rate.p || []).filter(x => { const y = x.w?.e && bound(x.w.e); return y && y.ms == null && y.inc && first(x) !== y.day && (m.get(x.t + y.day) || []).some(n => ['', part(x.w)].includes(part(n.w))); }).map(x => x.t)); starts.set(rate, m); }
  return first(c) !== lp.ymd && (m.chain.has(c.t) || (m.get(c.t + lp.ymd) || []).some(n => validAt(n.w, date, lp)));
}
// Dieselbe Betreibermeldung nennt den Preis je Uhrzeit zusätzlich als Text („Day (07:00-23:00): 0.62 EUR/kWh … Night (23:00-07:00): 0.62 EUR/kWh“), strukturiert fehlt aber ein Zeitfenster:
// Dann gilt für die Lücke der Textpreis – nur wenn der Text den strukturiert gemeldeten Preis eines anderen Fensters bestätigt (gleiche Währung und MwSt).
// Gelesen wird nur diese eine Form: Fenster, die den Tag genau einmal abdecken. Jeder weitere Zusatz (Startgebühr, AC/DC, Wochentage, Mitglieder …) macht den Text unbrauchbar.
const ALT = /(?:day|night|peak|off-?peak|dag|nacht|tag)\s*\((\d\d:\d\d)\s*[-–]\s*(\d\d:\d\d)\)\s*:?\s*(\d+[.,]\d+)\s*(?:EUR|€|CHF)\s*\/\s*kWh(\s*\+\s*\d+[.,]\d+\s*(?:EUR|€|CHF) per \d+ min)?/gi;
function altWindows(t) {
  if (t.replace(ALT, '').replace(/[\s,;.|]+/g, '')) return []; const l = [...t.matchAll(ALT)].map(m => ({ s: m[1], e: m[2], v: +m[3].replace(',', '.'), fee: !!m[4] })), min = x => +x.slice(0, 2) * 60 + +x.slice(3);
  return l.length > 1 && l.every(x => x.s !== x.e && l.filter(y => y.s === x.e).length === 1) && l.reduce((n, x) => n + (min(x.e) - min(x.s) + 1440) % 1440, 0) === 1440 ? l : [];
}
const altC = new WeakMap();
function altPrice(rate, date, lp) {
  let a = altC.get(rate); if (!a) altC.set(rate, a = altWindows(String(rate.alt)));
  const hit = a.find(x => inClock(lp.hm, x.s, x.e)); if (!hit || hit.fee) return null; // Zeitgebühr im selben Fenster: unvollständig gemeldet, also unbekannt
  const T = (rate.p || []).filter(c => c.t === 'kwh' && c.w?.in && !(c.w.s && notYet(c.w.s, date, lp)) && !(c.w.e && ended(c.w.e, date, lp))); // an diesem Tag gültige Fensterpreise
  const same = T.find(c => Math.abs(c.v - hit.v) < .006); if (same) return same.v;
  return T.some(c => a.some(x => x !== hit && Math.abs(c.v - x.v) < .006)) ? hit.v : null;
}
// Alle Energiepreise abgelaufen, Nachfolger nicht gemeldet: letzter gültiger Preis mit Enddatum (nur zur gekennzeichneten Anzeige, nie im Vergleich) – sonst null
export function lapsedRate(rate, date, tz = DEFAULT_TZ) {
  const l = (rate.p || []).filter(c => c.t === 'kwh'), lp = localParts(date, tz), over = w => !!w?.e && ended(w.e, date, lp); if (!l.length || !(over(rate.w) || l.every(c => over(c.w) || succeeded(rate, c, date, lp)))) return null;
  for (let t = Math.floor(+date / 36e5) * 36e5 - 6e4, n = 0; n < 24 * 45; n++, t -= 36e5) { const p = evalRate(rate, new Date(t), tz); if (p?.energy != null) return { ...p, until: new Date(t) }; } // höchstens 45 Tage zurück
  return null;
}
// Beginnt oder endet innerhalb der nächsten 24 h ein Preis (Datumswechsel)?
export const stepsSoon = (rate, date, tz = DEFAULT_TZ) => { const w = [rate.w, ...(rate.p || []).map(c => c.w)].filter(x => x && (x.s || x.e)); if (!w.length) return false; const a = localParts(date, tz), n = new Date(+date + 864e5), b = localParts(n, tz); return w.some(x => (x.s && notYet(x.s, date, a) && !notYet(x.s, n, b)) || (x.e && !ended(x.e, date, a) && ended(x.e, n, b))); };

// Tarif (Kachelschema) zum Zeitpunkt auswerten. Konservativ: bei Überlappung der höhere kWh-Preis.
// Zeitgebühr für die Ladedauer: je Stufe die Minuten bis zur nächsten Stufe, begrenzt durch den Höchstbetrag
export function timeFee(m, minutes) {
  if (!m) return 0;
  const l = [{ v: m.v, from: m.from || 0, to: m.to }, ...(m.more || [])];
  const fee = l.reduce((s, x, i) => s + Math.max(0, Math.min(minutes, l[i + 1]?.from ?? minutes, x.to ?? minutes) - x.from) * x.v, 0);
  return m.cap != null ? Math.min(fee, m.cap) : fee;
}
// Preis, der ohne maßgebliches Angebot als Preis der Station genannt werden darf: nie der Fremdfahrzeugpreis an Tesla-Standorten, nie ein auffälliger
export const listedOffer = (offers, st) => offers.find(x => x.energy != null && !x.sanity && !(st.isTesla && x.kind === 'tesla-adhoc'));
// weitere Stufen und Ende einer gestaffelten Zeitgebühr als Text
export const moreFees = m => (m?.to != null && !m.more ? ` bis ${m.to} min` : '') + (m?.more || []).map(x => `, ab ${x.from} min ${x.v.toFixed(2).replace('.', ',')} €/min`).join('');
const deNum = v => v.toFixed(v < .1 || Math.abs(v * 100 - Math.round(v * 100)) > .01 ? 3 : 2).replace('.', ',');
export function evalRate(rate, date, tz = DEFAULT_TZ) {
  const lp = localParts(date, tz);
  if (!validAt(rate.w, date, lp)) return null;
  const act = (rate.p || []).filter(c => validAt(c.w, date, lp) && !succeeded(rate, c, date, lp));
  let kwh = act.filter(c => c.t === 'kwh' && !c.f);
  if (!kwh.length) kwh = act.filter(c => c.t === 'kwh');
  if (!kwh.length && rate.alt) { const v = altPrice(rate, date, lp); if (v != null) kwh = [{ v }]; }
  const free = act.some(c => c.t === 'free');
  let energy; const coin = !rate.cur || rate.cur === 'EUR' ? '€' : rate.cur, clash = []; // 3.9.7: Nennt eine Meldung für denselben Zeitpunkt verschiedene Werte, zählt der höhere, und der Widerspruch steht am Preis
  if (kwh.length) {
    const restricted = kwh.filter(c => c.w && (c.w.in || c.w.ex)), V = (restricted.length ? restricted : kwh).map(c => c.v);
    energy = Math.max(...V); if (energy - Math.min(...V) > .005) clash.push(`${[...new Set(V)].sort((a, b) => a - b).map(deNum).join(' und ')} ${coin}/kWh`);
  } else if (free) energy = 0; else return null;
  const out = { energy, session: 0, minute: null, idle: null };
  // 3.9.6: Zeit- und Nebengebühren wie beim kWh-Preis: der zeitlich eingegrenzte Eintrag geht dem allgemeinen vor. Eine 0-€-Vorstufe („bis Minute 240 frei“) darf die Gebühr danach nicht verschlucken.
  const narrow = l => { const r = l.filter(c => c.w && (c.w.in || c.w.ex)); if (!r.length) return l; const first = Math.min(...r.map(c => c.f || 0)); return [...r, ...l.filter(c => !r.includes(c) && (c.f || 0) < first)]; };
  // Je Schwelle gilt bei Widerspruch der höhere Betrag; führende 0-€-Stufen stecken im „ab Minute“, eine spätere 0-€-Stufe beendet die Gebühr
  const steps = t => { const by = new Map(); for (const c of narrow(act.filter(c => c.t === t))) { const f = c.f || 0, o = by.get(f); if (o && t === 'min' && Math.abs(o.v - c.v) > .0005) clash.push(`Zeitgebühr ${[o.v, c.v].sort((a, b) => a - b).map(deNum).join(' und ')} ${coin}/min`); if (!o || c.v > o.v) by.set(f, c); } const l = [...by.values()].sort((a, b) => (a.f || 0) - (b.f || 0)), i = l.findIndex(c => c.v > 0); return l.slice(Math.max(i, 0)); };
  const [m, ...more] = steps('min');
  if (m) { const all = [m, ...more], caps = all.filter(c => c.v > 0).map(c => c.cap); out.minute = { v: m.v, from: m.f || 0, cap: caps.length && caps.every(c => c != null) ? Math.max(...caps) : null, ...(m.to > (m.f || 0) ? { to: m.to } : {}) }; if (more.length) out.minute.more = more.map(c => ({ v: c.v, from: c.f, ...(c.to > (c.f || 0) ? { to: c.to } : {}) })); }
  const [idle] = steps('idle');
  if (idle) out.idle = { v: idle.v, from: idle.f || 0 };
  // Startgebühr je Ladevorgang einmal (nicht je Meldung des Zeitfensters). „ab Minute 2–3“ fällt bei jedem Ladevorgang an; erst nach längerer Dauer fällige Beträge sind keine Startgebühr
  out.session = ['base', 'flat'].reduce((s, t) => { const V = [...new Set(narrow(act.filter(c => c.t === t && !(c.f > 5))).map(c => c.v))].filter(v => v > 0); if (V.length > 1) clash.push(`Startgebühr ${V.sort((a, b) => a - b).map(deNum).join(' und ')} ${coin}`); return s + Math.max(0, ...V); }, 0);
  if (clash.length) out.clash = [...new Set(clash)].join(', ');
  return out;
}

// Wann ändert sich der Preis als Nächstes (15-min-Raster, 24 h)? -> {at, energy} | null
export function nextChange(rate, date, tz = DEFAULT_TZ) {
  const now = evalRate(rate, date, tz);
  for (let m = 15; m <= 24 * 60; m += 15) {
    const t = new Date(date.getTime() + m * 6e4);
    const p = evalRate(rate, t, tz);
    if ((p?.energy ?? null) !== (now?.energy ?? null)) return { at: t, energy: p?.energy ?? null };
  }
  return null;
}

// Günstigster Preis in den nächsten 24 h
export function cheapestAhead(rate, date, tz = DEFAULT_TZ) {
  let best = null;
  for (let m = 0; m <= 24 * 60; m += 15) {
    const t = new Date(date.getTime() + m * 6e4);
    const p = evalRate(rate, t, tz);
    if (p && (!best || p.energy < best.energy - 1e-9)) best = { at: t, energy: p.energy };
  }
  return best;
}

// ---------- Datenqualität ----------
// AFIR/NDW-Maschinendaten: Feed-Alter (generated) und Alter der Tarifmeldung (u)
export function machineStatus({ generated, updated, now, vq }) {
  const feedAge = generated ? (now - new Date(generated)) / DAY : Infinity;
  if (feedAge > 7) return { status: STATUS.OLD, why: `Datenfeed ${Math.round(feedAge)} Tage alt` };
  const age = updated ? (now - new Date(updated)) / DAY : null;
  // 2.19: OCPI last_updated = letzte Änderung des Tarifs, nicht seine Gültigkeit. Im aktuellen Feed weiter gemeldet = aktueller Ad-hoc-Preis.
  // Gestuft: ≤ 365 Tage bestätigt, 1–2 Jahre unverbindlich, > 2 Jahre (vor AFIR-Preistransparenz) veraltet.
  if (age !== null && age > 730) return { status: STATUS.OLD, why: `Tarifmeldung seit ${Math.round(age)} Tagen unverändert (vor 2 Jahren zuletzt geändert)` };
  if (vq === 'unklar') return { status: STATUS.HINT, why: 'MwSt-Angabe der Quelle uneindeutig – gerechnet mit Obergrenze' };
  if (age !== null && age > 365) return { status: STATUS.HINT, why: `Tarif seit ${Math.round(age)} Tagen unverändert gemeldet – vor Ort prüfen` };
  if (feedAge > 2) return { status: STATUS.HINT, why: `Datenfeed ${Math.round(feedAge)} Tage alt` };
  return { status: STATUS.OK, why: 'Offizielle AFIR-/OCPI-Meldung des Betreibers' };
}

// Recherche-/Nutzerpreise: geprüft am (checked), Gültigkeit (validUntil), Vertrauensstufe
export function researchStatus(entry, now, at = now, tz = DEFAULT_TZ) {
  if (entry.historic) return { status: STATUS.OLD, why: 'Historischer Vergleichswert' };
  // 2.17: Gültigkeitsende gegen den geplanten Ladezeitpunkt prüfen (nicht nur gegen heute); Ende des Tages eingeschlossen
  if (entry.validUntil && (String(entry.validUntil).length <= 10 ? dayIn(Math.max(+now, +at), tz) > entry.validUntil : Math.max(+now, +at) > +new Date(entry.validUntil))) return { status: STATUS.OLD, why: `Gültigkeit am ${new Date(entry.validUntil).toLocaleDateString('de-DE')} abgelaufen` };
  const age = (now - new Date(entry.checked)) / DAY;
  const maxAge = entry.maxAgeDays || 30;
  if (!(age <= maxAge)) return { status: STATUS.OLD, why: `Geprüft vor ${Math.round(age)} Tagen (> ${maxAge})` };
  if (entry.confidence === 'bestaetigt') return { status: STATUS.OK, why: entry.origin === 'user' ? `Eigene Ablesung vom ${new Date(entry.checked).toLocaleDateString('de-DE')} (vor ${Math.max(0, Math.round(age))} Tagen) – nicht offiziell bestätigt${entry.days ? ', nur ' + entry.days.map(d => ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'][d - 1]).join('/') : ''}${entry.window ? ', ' + entry.window.from + '–' + entry.window.to + ' Uhr' : ''}${entry.validUntil ? ', gültig bis ' + new Date(entry.validUntil).toLocaleDateString('de-DE') : ''}` : 'Offizielle Betreiberangabe' };
  return { status: STATUS.HINT, why: entry.upTo ? 'Nur „bis zu“-Angabe – als Obergrenze gerechnet' : 'Sekundärquelle / nicht amtlich bestätigt' };
}

// Zugang nur laut Verzeichnis ('dir') oder über das öffentliche Ladenetz des Betreibers ('onet', 3.9.1): sichtbar und wählbar, aber nie die bestätigte Hauptempfehlung
export const listedOnly = a => a?.level === 'dir' || a?.level === 'onet';
export const RANKABLE = s => s === STATUS.OK || s === STATUS.HINT;
// 2.26 Datenqualitäts-Firewall: Plausibilitätsprüfung je Preisangabe (Einheit €/kWh nach Umrechnung, Währung, Tarifbestandteile). Einheitliche Grenzen für alle Länder/Quellen.
// Auffällig = ungewöhnliche Größenordnung (z. B. Cent statt Euro, Wh statt kWh, Minuten-/Sitzungsgebühr irrsinnig hoch): nie „bestätigt“, nie Entscheidungsgrundlage.
export const PRICE_LIMITS = { energyMin: 0.05, energyMax: 1.3, energyHard: 2.5, minuteMax: 0.6, sessionMax: 25, effMax: 1.6, currency: 'EUR' };
// Effektiver Preis je bezahlter kWh inkl. Zeit-/Startgebühr (so wie die Karte ihn mit * zeigt) – eine Quelle für Karte, Liste, Detail, Empfehlung
export const effPerKWh = cost => cost && cost.bought > 0 ? (cost.energyCost + (cost.session || 0) + (cost.timeFee || 0)) / cost.bought : null;
// Ein rechnerisch unplausibler Gesamtpreis (z. B. Minutengebühr, die eigentlich eine Blockiergebühr ist, auf die ganze Ladedauer hochgerechnet) ist keine Entscheidungsgrundlage
export function effSanity(eff) {
  return eff != null && Number.isFinite(eff) && eff > PRICE_LIMITS.effMax ? `Gesamtpreis inkl. Zeit-/Startgebühr ≈ ${eff.toFixed(2).replace('.', ',')} €/kWh (über ${String(PRICE_LIMITS.effMax).replace('.', ',')} €/kWh) – Tarifbestandteile ungeklärt (z. B. Blockiergebühr statt Ladezeitpreis)` : null;
}
export function priceSanity(o) {
  if (!o || o.energy == null || o.userEntry || o.kind === 'average' || o.kind === 'info') return null;
  const L = PRICE_LIMITS, hi = o.energyHi ?? o.energy;
  if (!Number.isFinite(o.energy) || !Number.isFinite(hi)) return 'Preis keine gültige Zahl';
  if (o.currency && o.currency !== L.currency && o.energyOrig == null) return `Währung ${o.currency} ohne Umrechnung`;
  if (o.rate && hi === 0 && !o.session && !(o.minute?.v > 0 || o.minute?.more?.some(x => x.v > 0))) return '0,00 €/kWh ohne jede Gebühr gemeldet; ob das Laden wirklich kostenlos ist, belegt die Meldung nicht'; // 3.9.7: oft Platzhalter – nie günstigste Empfehlung
  if (o.energy < 0 || hi > L.energyHard) return `Arbeitspreis ${hi.toFixed(2).replace('.', ',')} €/kWh außerhalb jeder plausiblen Größenordnung (Einheit/Währung prüfen)`;
  if (hi > L.energyMax) return `Arbeitspreis ${hi.toFixed(2).replace('.', ',')} €/kWh ungewöhnlich hoch (über ${String(L.energyMax).replace('.', ',')} €/kWh)`;
  if (o.energy > 0 && o.energy < L.energyMin) return `Arbeitspreis ${o.energy.toFixed(3).replace('.', ',')} €/kWh ungewöhnlich niedrig (Einheit prüfen: ct/kWh oder €/Wh?)`;
  if (o.minute && Number.isFinite(o.minute.v) && o.minute.v > L.minuteMax) return `Minutenpreis ${o.minute.v.toFixed(2).replace('.', ',')} €/min unplausibel`;
  if (o.session != null && o.session > L.sessionMax) return `Startgebühr ${o.session.toFixed(2).replace('.', ',')} € unplausibel`;
  return null;
}
// 2.10: Preisqualität – eine Einstufung je Angebot bzw. Station, durchgängig für Karte, Liste, Empfehlung, Kosten, Protokoll und Statistik.
// ok = aktuell bestätigt und mit deinem Profil nutzbar · hint = unverbindlicher Preishinweis (HINWEIS oder Zahlungsweg unklar)
// cap = Preisobergrenze („bis zu“) · old = veraltet · unk = unbekannt
// 2.19: own = eigene Ablesung (persönlich erfasst) – nie „bestätigt“, eigene Klasse in Statistik, Anzeige und Planung
export const PCLASS = { ok: 'bestätigt', own: 'eigene Ablesung', hint: 'unverbindlich', cap: 'Obergrenze', old: 'veraltet', unk: 'unbekannt' };
export function priceClass(o) {
  if (!o || (o.energy == null && o.energyHi == null)) return 'unk';
  if (o.assumed) return 'unk';                          // 3.0: nur Rechenannahme der Reiseplanung – Preis bleibt unbekannt
  if (o.status === STATUS.OLD || o.aged) return 'old';   // aged: gespeicherter Preis mit Zeitstempel, nur in der Reiseplanung
  if (o.status === STATUS.UNK) return 'unk';
  if (o.upTo || o.energyHi != null) return 'cap';
  if (o.userEntry) return 'own';
  return o.status === STATUS.OK && o.payOk === true ? 'ok' : 'hint';
}
// 3.5: Fünf verständliche Zustände für jede Preisanzeige (Karte, Stoppübersicht, Detail). priceClass bleibt die Rechenklasse; hier nur die Aussage für den Anwender.
// „aktuell bestätigt“ nur bei amtlicher/offizieller Meldung; eigene Ablesungen und gespeicherte Preise sind höchstens „zuletzt bekannt“ (immer mit Datum).
export const PSTATE = { ok: 'aktuell bestätigt', last: 'zuletzt bekannt', old: 'veraltet', conflict: 'widersprüchlich', unk: 'unbekannt' };
export function priceState(o) {
  const c = priceClass(o), f = o?.fetched || o?.updated, at = f && !isNaN(new Date(f)) ? new Date(f).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }) : '', S = (k, note = '') => ({ k, text: PSTATE[k], at, note });
  if (c === 'unk') return S('unk', o?.assumed ? 'nur Rechenannahme' : '');
  if (o.check?.state === 'changed') return S('conflict', 'Tesla hat laut Register seither Preise geändert');
  if (o.clash && c !== 'old') return S('conflict', 'Betreiber meldet verschiedene Preise, gerechnet mit dem höchsten');
  if (c === 'ok') return S('ok');
  if (o.cardOnly && o.status === STATUS.HINT && !o.aged) return { ...S('last', 'bei Direktzahlung kann der Preis abweichen'), text: 'Karten-/App-Tarif' }; // 3.9.7: aktuell gemeldet, aber nicht für die Direktzahlung
  if (c === 'own') return S('last', 'selbst abgelesen');
  if (o.aged) return S(o.agedDays <= 30 || o.check?.state === 'same' ? 'last' : 'old', o.check?.state === 'same' ? 'Register seither unverändert' : '');
  return c === 'old' ? S('old') : S('last', c === 'cap' ? 'Obergrenze' : 'nicht offiziell bestätigt');
}
export const stationClass = c => c.offer ? priceClass(c.offer) : (c.offers || []).some(o => o.energy != null && o.status === STATUS.OLD) ? 'old' : 'unk';
// Preisanzeige mit Kennzeichnung: „≤ 0,79“ (Obergrenze), „≈ 0,30“ (unverbindlich)
export function priceMark(o, digits = 2) {
  const k = priceClass(o), v = o?.energyHi ?? o?.energy;
  if (v == null) return '–';
  const n = v.toFixed(digits).replace('.', ',');
  return k === 'cap' ? `≤ ${n}` : k === 'hint' ? `≈ ${n}` : k === 'own' ? `✎ ${n}` : n;
}

// ---------- Preis aus Freitext (OCM UsageCost) ----------
export function parseFreeText(text) {
  if (!text) return null;
  const t = String(text).replace(/\s+/g, ' ');
  if (/\b(HRK|kn)\b/i.test(t)) return { currency: 'HRK', energy: null, obsolete: true };
  const m = t.match(/(?:€|EUR)\s*(\d+(?:[.,]\d+)?)\s*(?:\/|per|pro)\s*kWh|(\d+(?:[.,]\d+)?)\s*(?:€|EUR|euro)\s*(?:\/|per|pro)\s*kWh/i);
  if (m) return { currency: 'EUR', energy: parseFloat((m[1] || m[2]).replace(',', '.')) };
  const ct = t.match(/(\d+(?:[.,]\d+)?)\s*ct\s*\/?\s*kWh/i);
  if (ct) return { currency: 'EUR', energy: parseFloat(ct[1].replace(',', '.')) / 100 };
  return null;
}

// ---------- Kosten ----------
export const CAR_DEFAULTS = {
  name: 'Standardprofil (änderbar)', capacityKWh: 57.5, dcMaxKw: 170, acMaxKw: 11,
  consumption: 16, socPct: null, reservePct: 20, comfortPct: 15, tempC: null, energyKWh: 40,
  lossPct: null, precondKWh: 1.5, minKw: 50, current: 'dc', radiusKm: 15,
  // 2.14: getrennte Ladeverluste (Annahme, keine Herstellerangabe; änderbar). lossPct (Zahl) übersteuert beide.
  lossDcPct: 6, lossAcPct: 10,
  // 2.14: Planungsgrenzen – Ankunft am Ziel (Standard = Reserve), Mindest-SoC an Ladestopps, max. Lade-SoC unterwegs
  targetPct: null, minStopPct: 15, maxChargePct: 90, // 3.2: 15 % statt 10 % – mit 10 % fielen fast alle Winterpläne durch die eigene Belastungsprobe (+12 % Verbrauch); Mehraufwand auf 730 km im Mittel 5 min
};
// Hat jemand eigene Fahrzeugwerte hinterlegt? Entscheidend sind die Werte, nicht der Name (die Kapazität lässt sich ändern, ohne das Profil umzubenennen).
const CAR_STD = { ...CAR_DEFAULTS, massKg: 1900, regenPct: 60, optMode: 'balanced' }, CAR_OWN = ['capacityKWh', 'consumption', 'consHi', 'dcMaxKw', 'acMaxKw', 'lossPct', 'lossDcPct', 'lossAcPct', 'maxChargePct', 'targetPct', 'reservePct', 'massKg', 'regenPct', 'timeEurH', 'homePrice', 'destPrice'];
export const ownCar = c => !!c && ((!!c.name && !/^Standardprofil/.test(c.name)) || CAR_OWN.some(k => c[k] != null && c[k] !== '' && +c[k] !== +(CAR_STD[k] ?? NaN)));
// 2.14: Batterievarianten (nutzbare Kapazität) – nicht bestätigt; nur Auswahlhilfe, Fahrzeugzuordnung erfolgt durch den Nutzer
export const CAP_NOTE = 'Nutzbare Kapazität ist eine Annahme bzw. Nutzereingabe – Hersteller veröffentlichen sie meist nicht. Eigenen Wert z. B. aus Verbrauchsanzeige (kWh je % Akku × 100) ermitteln.';

export const lossFor = (car, cur) => (car.lossPct != null && car.lossPct !== '' ? +car.lossPct : cur === 'ac' ? +(car.lossAcPct ?? 10) : +(car.lossDcPct ?? 6)) || 0;
// 2.14: Ladekurve (Annahme, generisch): Anteil der Fahrzeug-Spitzenleistung je SoC – bis 15 % voll, dann linear abfallend
// (50 % → 65 %, 80 % → 30 %, 100 % → 10 %); begrenzt durch die Stationsleistung. AC: konstant min(Station, Fahrzeug-AC).
export function curveFrac(soc) {
  if (soc <= 15) return 1;
  if (soc <= 50) return 1 - (soc - 15) / 35 * 0.35;
  if (soc <= 80) return 0.65 - (soc - 50) / 30 * 0.35;
  return Math.max(0.1, 0.30 - (soc - 80) / 20 * 0.20);
}
export function chargeMinutes(car, fromPct, toPct, stationKw, cur = 'dc') {
  const cap = car.capacityKWh || 57.5, lf = 1 / (1 - lossFor(car, cur) / 100);
  if (!(toPct > fromPct)) return 0;
  if (cur === 'ac') return (toPct - fromPct) / 100 * cap * lf / Math.max(1, Math.min(stationKw || 11, car.acMaxKw || 11)) * 60;
  let min = 0; const peak = car.dcMaxKw || 170, st = stationKw || 50;
  for (let s = fromPct; s < toPct; s += 1) { const step = Math.min(1, toPct - s); const p = Math.max(5, Math.min(st, peak * curveFrac(s + step / 2))); min += step / 100 * cap * lf / p * 60; }
  return min;
}

// 3.7.8 Ladedauer ohne bekannten Ankunftsstand (Ortssuche, Stationsliste): dieselbe Ladekurve wie im Reiseplan. Vorher galt pauschal 65 % der kleineren Leistung –
// ein 50-kW-Lader wirkte rund 50 % langsamer als im Reiseplan, ein 300-kW-Lader schneller, und Zeitpreise wurden auf der falschen Dauer berechnet.
// Beginn: bekannter Akkustand, sonst Mindestakku am Ladestopp (Standard 15 %); höchstens so hoch, dass die Menge noch in den Akku passt.
export function siteMinutes(car, kWh, stationKw, cur, startPct = null) {
  const need = kWh / (car.capacityKWh || 57.5) * 100; if (!(need > 0)) return 0;
  if (cur === 'ac') return chargeMinutes(car, 0, need, stationKw, 'ac');
  if (need >= 100) return chargeMinutes(car, 0, 100, stationKw, cur) * need / 100; // Vergleichsmenge über der Akkugröße: Dauer anteilig, der Hinweis dazu steht in der Oberfläche
  const known = startPct != null && startPct !== '' && Number.isFinite(+startPct), a = Math.max(0, Math.min(known ? +startPct : car.minStopPct ?? 15, 100 - need));
  return chargeMinutes(car, a, a + need, stationKw, cur);
}

// Temperaturfaktor auf Verbrauch (Szenario-Annahme: +1 % je °C unter 15 °C, max +30 %)
export function tempFactor(tempC) {
  if (tempC === null || tempC === undefined || tempC === '') return 1;
  // 3.7.4 Hitze: +1 % je °C über 25 °C, höchstens +10 % (AAA 2026: 35 °C gegenüber 24 °C rund 10 % schlechtere Effizienz durch Klimatisierung und Akkukühlung)
  return 1 + Math.min(0.3, Math.max(0, 15 - tempC) * 0.01) + Math.min(0.1, Math.max(0, tempC - 25) * 0.01);
}

// Eindeutig identifizierter Tesla Supercharger: Tesla-Betreiber UND (Kilowatt-Index-Standort ODER DC-Ladepunkte ≥ 50 kW).
// Destination Charger (AC) und Fremdanbieter nie. Unabhängig von Preis, Preisqualität, Belegung und Zahlungsprofil.
export const isSC = st => !!st?.isTesla && (!!st.kwi || st.src === 'kwi' || (st.groups || []).some(g => g.cur === 'dc' && (g.kw || 0) >= 50));
// 2.14: Energie aus Höhenänderung (kumuliert je km). Profil über ±2,5 km geglättet (kleine Kuppen stecken im Grundverbrauch);
// bergauf m·g·Δh / Antriebswirkungsgrad, bergab −m·g·Δh · Rekuperationsgrad. massKg/regen/drive: Annahmen (änderbar).
export function elevEnergy(samples, { massKg = 1900, regen = 0.6, drive = 0.9, smoothKm = 5 } = {}) {
  if (!samples || samples.length < 2) return null;
  const sm = samples.map((p, i) => { let s = 0, n = 0; for (let j = i; j >= 0 && p.km - samples[j].km <= smoothKm / 2; j--) { s += samples[j].h; n++; } for (let j = i + 1; j < samples.length && samples[j].km - p.km <= smoothKm / 2; j++) { s += samples[j].h; n++; } return { km: p.km, h: s / n }; });
  const f = massKg * 9.81 / 3.6e6; let cum = 0; const out = [{ km: sm[0].km, kWh: 0 }]; let up = 0, down = 0;
  for (let i = 1; i < sm.length; i++) { const dh = sm[i].h - sm[i - 1].h; if (dh > 0) { cum += f * dh / drive; up += dh; } else { cum += f * dh * regen; down -= dh; } out.push({ km: sm[i].km, kWh: cum }); }
  out.up = up; out.down = down; out.net = cum; return out;
}
// kumulierte Höhenenergie bei km (linear interpoliert); ohne Profil 0
export function elevAt(cum, km) {
  if (!cum || !cum.length) return 0;
  if (km <= cum[0].km) return 0; if (km >= cum[cum.length - 1].km) return cum[cum.length - 1].kWh;
  let lo = 0, hi = cum.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m].km <= km) lo = m; else hi = m; }
  const a = cum[lo], b = cum[hi]; return a.kWh + (b.kWh - a.kWh) * (km - a.km) / (b.km - a.km || 1);
}
// 2.13.1: technisch unmögliche Ladeempfehlung? Mehrweg-Energie + gewünschte Ladung passt nicht in den Akku
// oder schon die einfache Anfahrt verbraucht mehr als 80 % der nutzbaren Kapazität.
// 3.7.6 (Praxisfehler: 80 kWh Vergleichsmenge bei 57,5-kWh-Akku → jede Station „zu weit“, übrig blieb nur der ungeprüfte Komfortstopp):
// Die Vergleichsmenge ist frei gewählt und sagt nichts über die Erreichbarkeit. Der Umweg darf immer bis zu DETOUR_ENERGY_SHARE der ladbaren Energie verbrauchen.
export function tooFar(car, detourKm, energyKWh = car.energyKWh) {
  const cons = car.consumption * tempFactor(car.tempC) / 100, cap = car.capacityKWh || 57.5;
  const room = Math.max(cap - (energyKWh || 0), DETOUR_ENERGY_SHARE * chargeable(car, energyKWh));
  return (detourKm || 0) * cons > room || (detourKm || 0) / 2 * cons > 0.8 * cap;
}
export const DETOUR_ENERGY_SHARE = 0.15;
// Frei gewählte Vergleichsmenge ≠ ladbare Energie: mehr als die nutzbare Kapazität passt in kein Fahrzeug
export const chargeable = (car, energyKWh = car.energyKWh) => Math.min(energyKWh || 0, car.capacityKWh || 57.5);
// Komfortstopp nur, wenn sein Mehraufwand gegenüber der Hauptempfehlung den Komfortwert nicht übersteigt (je aktiviertem Wunsch wantEur, ohne Wunsch einmal)
export const comfortWorth = (c, ref, car, profile, wantEur, nWants = 0) => siteBurden(c, car, profile) - siteBurden(ref, car, profile) <= wantEur * Math.max(1, nWants);
// Liegt die Vergleichsmenge über der nutzbaren Kapazität: Kosten und Dauer für das, was höchstens in dieses Fahrzeug passt (nur Hinweis, die eigene Eingabe bleibt)
export function overfull(c, car) {
  const fit = chargeable(car); if (!((car.energyKWh || 0) > fit + 0.5) || !c?.offer || !c.cost) return null;
  return { want: car.energyKWh, fit, cost: costOf(c.offer, { energyKWh: fit, detourKm: c.detourKm || 0, kw: c.offer.grp?.kw || c.st.maxKw, current: c.cur, car, precond: c.precond }) };
}
// 3.7.6 Aufwand eines Standorts vor Ort in €: Kosten (Umwegstrom enthalten) + Ladezeit mit dem Zeitwert des Ladeprofils + Umweg-Fahrzeit mit dem persönlichen Zeitwert.
// Am Steuer sitzt man in jedem Profil selbst, auch in „Sparsam“. Dadurch muss sich jeder Kilometer Mehrweg lohnen, ohne feste Entfernungsgrenze.
export const siteBurden = (c, car, profile = 'balanced') => c.cost.total + (c.cost.minutes || 0) * weightsFor(profile || 'price', car).time + (c.detourKm || 0) / 1.2 * Math.max(timeRate(car), weightsFor(profile || 'price', car).time);
// Kosten für gleiche nutzbare Energie E. detourKm = Mehrweg (hin+zurück), gilt als zusätzlich zu ladende Energie.
export function costOf(price, { energyKWh, detourKm = 0, kw, current, car, precond = false, occupancyMin = null, fromPct = null, startPct = null }) {
  const cons = car.consumption * tempFactor(car.tempC) / 100;
  const detourKWh = detourKm * cons;
  const preKWh = precond ? (car.precondKWh || 0) : 0;
  const lossF = 1 / (1 - lossFor(car, current) / 100);
  const bought = (energyKWh + detourKWh + preKWh) * lossF;
  const p = price.energyHi ?? price.energy;              // konservativ: Obergrenze
  // occupancyMin: tatsächliche Belegungsdauer (z. B. Kontrollrechnung/Ladeprotokoll); sonst aus der Ladekurve geschätzt
  // fromPct: Ankunftsstand laut Reiseplan · startPct: heutiger Akkustand (Ortssuche), sonst typischer Beginn (siteMinutes)
  const minutes = occupancyMin ?? (fromPct != null ? chargeMinutes(car, fromPct, Math.min(100, fromPct + (energyKWh + detourKWh) / (car.capacityKWh || 57.5) * 100), kw, current) : siteMinutes(car, energyKWh + detourKWh, kw, current, startPct));
  const fee = timeFee(price.minute, minutes);
  const energyCost = bought * p;
  const total = energyCost + (price.session || 0) + fee;
  return { total, energyCost, session: price.session || 0, timeFee: fee, bought, detourKWh, preKWh, lossKWh: bought - (energyKWh + detourKWh + preKWh), minutes, perKWh: total / energyKWh };
}

// ---------- Energiemodell Route ----------
export function tripModel(car, routeKm) {
  if (car.socPct === null || car.socPct === undefined || car.socPct === '') return null;
  const cons = car.consumption * tempFactor(car.tempC) / 100;
  const startKWh = car.capacityKWh * car.socPct / 100;
  const needKWh = routeKm * cons;
  const arriveKWh = startKWh - needKWh;
  const reserveKWh = car.capacityKWh * (car.targetPct ?? car.reservePct) / 100;
  return { cons, startKWh, needKWh, arrivePct: arriveKWh / car.capacityKWh * 100, reserveKWh, chargeNeeded: Math.max(0, reserveKWh - arriveKWh), noStop: arriveKWh >= reserveKWh };
}

// SOC bei Ankunft an Station (km entlang der Route + halber Mehrweg)
export function socAtKm(car, km) {
  const cons = car.consumption * tempFactor(car.tempC) / 100;
  return (car.capacityKWh * car.socPct / 100 - km * cons) / car.capacityKWh * 100;
}

// ---------- Empfehlungen ----------
// cands: [{st, offer, cost, detourKm, kmAlong, socArrive, reachable}]
// Nachweislich defekte/geschlossene Stationen (alle kompatiblen Ladepunkte gestört) nie empfehlen; „unbekannt“ bleibt empfehlbar.
export const USABLE = c => c.avail?.kind !== 'down' && !c.gate?.shut; // 3.6: zur Ankunft nachweislich geschlossene Stationen (wish.gateOf) sind weder Empfehlung noch Reisestopp
// 2.11: Aussagekraft der Belegung für die Empfehlung – nur wenn Ladebeginn (Ankunft bzw. gewählter Zeitpunkt) höchstens
// 30 min nach jetzt liegt und die Momentaufnahme aktuell ist. Für spätere Reisen wird keine Belegung prognostiziert.
export const OCC_HORIZON_MIN = 30;
export function occRelevant(c, now = Date.now()) {
  if (!c.avail?.live) return false;
  const t = c.eta || c.when; if (!t) return true;
  return (new Date(t).getTime() - now) / 6e4 <= OCC_HORIZON_MIN;
}
export const OUT_EUR = 5; // 3.7.9: früher gestört gemeldet, nicht aktuell bestätigt: kein Ausschluss, aber ein Risiko in der Auswahl wie 5 € (≈ 20 min bei 15 €/h)
export const FULL_EUR = 3; // 3.7: gerade voll belegt und Ankunft innerhalb des Horizonts: Wartezeit zählt in der Auswahl wie 3 € (≈ 12 min bei 15 €/h)
// Kurzform für Liste, Empfehlung und Stopp: Zahlen nur aus einer aktuellen Momentaufnahme mit Uhrzeit; für spätere Ankunft ausdrücklich „jetzt“, nie als Prognose
export function occText(c, now = Date.now()) {
  const a = c?.avail; if (a?.outHint) return { k: 'hint', text: `Störung gemeldet (${tagm(a.outAt)}), nicht aktuell bestätigt` }; if (!a || a.kind === 'unk') return { k: 'unk', text: 'Belegung unbekannt' }; if (a.kind === 'down') return { k: 'down', text: 'außer Betrieb' + (a.at && a.total ? ` (${uhrz(a.at)})` : '') };
  if (!a.live) return { k: 'unk', text: 'Belegung unbekannt' }; const soon = occRelevant(c, now), parts = [`${a.free} frei`, `${a.busy} belegt`, a.down ? `${a.down} außer Betrieb` : '', a.unknown ? `${a.unknown} ohne Meldung` : ''].filter(Boolean);
  return { k: a.kind, soon, text: `${soon ? '' : 'jetzt '}${parts.join(' · ')} (${uhrz(a.at)})`, note: soon ? '' : 'Belegung bei Ankunft offen' };
}
const tagm = d => d ? new Date(d).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }) : 'ohne Datum';
const uhrz = d => new Date(d).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
// Vollständig belegte Empfehlung: nahe Alternative (≤ 5 km, nicht voll) – nur mit denselben Anforderungen wie jede Empfehlung
// (Preis aktuell, Zahlungsweg belegt, nutzbar, Leistung passend); sonst ausdrücklich als unverbindliche Möglichkeit.
export function withFullAlt(recs, pool, now = Date.now()) {
  for (const r of recs) {
    if (r.c.avail?.kind !== 'full') continue;
    if (!occRelevant(r.c, now)) { r.why = (r.why || '') + ' Aktuell laut Momentaufnahme vollständig belegt – für den späteren Ladebeginn ohne Aussagekraft (keine Belegungsprognose).'; continue; }
    const cand = pool.filter(c => c.cost && c.st.id !== r.c.st.id && c.avail?.kind !== 'full' && USABLE(c) && !c.unsure && haversine(c.st, r.c.st) <= 5);
    const sure = cand.filter(c => c.useOk === true && priceClass(c.offer) !== 'old');
    const alt = (sure.length ? sure : cand).sort((a, b) => !!a.avail?.outHint - !!b.avail?.outHint || (a.avail?.kind === 'unk') - (b.avail?.kind === 'unk') || a.cost.total - b.cost.total)[0];
    const firm = alt && sure.includes(alt) && priceClass(alt.offer) === 'ok';
    r.why = (r.why || '') + ` Laut aktueller Momentaufnahme vollständig belegt – ${alt ? `${firm ? 'Alternative' : 'unverbindliche Möglichkeit (Preis oder Zahlungsweg nicht gesichert)'}: ${alt.st.op || alt.st.name} (${haversine(alt.st, r.c.st).toFixed(1).replace('.', ',')} km entfernt, ${alt.avail?.kind === 'unk' ? 'Belegung unbekannt' : alt.avail.kind === 'free' ? 'frei' : 'teilweise belegt'}, ≈ ${alt.cost.total.toFixed(2).replace('.', ',')} €).` : 'keine nicht belegte Alternative mit Preis im Umkreis von 5 km.'}`;
    r.fullAlt = alt || null; r.fullAltFirm = !!firm;
  }
  return recs;
}
// 3.5: Ortssuche folgt demselben Ladeprofil wie die Strecke. Auto: Schnellladen = Ausgewogen (man wartet), reine AC-Suche = Sparsam (das Auto steht ohnehin)
export const placeProfile = car => { const m = car?.optMode; return m && OPT_MODES[m] && (car.optChosen || m !== 'balanced') ? m : car?.current === 'ac' ? 'price' : 'balanced'; };
// 3.7.8: Ein heute selbst abgelesener Preis (höchstens FRESH_OWN_H alt) nimmt an der Rangfolge der Ortssuche teil. Er bleibt „eigene Ablesung“ und wird nie „bestätigt“ genannt.
// Vorher zählte er nur, wenn es gar keinen bestätigten Preis gab: Der in der Tesla-App abgelesene Preis hatte dadurch praktisch keine Wirkung.
export const FRESH_OWN_H = 24;
export const freshOwn = (o, now = Date.now()) => { const h = o?.userEntry && o.fetched ? (now - new Date(o.fetched)) / 36e5 : NaN; return h >= -1 && h <= FRESH_OWN_H && priceClass(o) === 'own'; };
// wish (3.6): { eur(c) → Zu-/Abschlag in der Auswahl, why(c) → Gründe, fav(c) → Favorit? } – Favoriten, Komfortwünsche und unsichere Zufahrt; ohne Wünsche null
export function recommend(cands, { mode, routeKm, car, profile = null, amen = null, wish = null }) {
  // TECH 02: Stationen ohne numerische Koordinaten sind nie empfehlbar (vorher TypeError in site()); gültige Stationen: Ranking unverändert
  const ranked = cands.filter(c => Number.isFinite(c.st?.lat) && Number.isFinite(c.st?.lon) && c.offer && RANKABLE(c.offer.status) && c.cost && !c.tooFar && !c.restricted && c.reachable !== false && c.payOk !== false && USABLE(c));
  const recs = [], used = new Set();
  const site = c => `${(c.st.op || '').toLowerCase().slice(0, 12)}|${c.st.lat.toFixed(3)}|${c.st.lon.toFixed(3)}`;
  const usedSites = new Set();
  // 3.6.1: Ungewisse Zufahrt (Feiertag, Händlerparkplatz außerhalb der Ladenzeiten) ist kein Gewicht, sondern eine Sperre für Platz 1, solange es eine Option ohne diese Unsicherheit gibt – auch für Favoriten. Überall sonst steht sie an der Überschrift.
  const riskOf = c => (wish?.risk ? wish.risk(c) : c.gate?.k === 'unsure' ? c.gate.text : '') || '', sureFirst = l => [...l.filter(c => !riskOf(c)), ...l.filter(c => riskOf(c))];
  const take = (key, label, c, why) => { if (c && !used.has(c.st.id) && !usedSites.has(site(c))) { used.add(c.st.id); usedSites.add(site(c)); const r = riskOf(c); recs.push({ key, label: r ? `${label} · Zufahrt ungewiss` : label, c, why: r ? `${why} Zufahrt ungewiss: ${r}.` : why }); } };
  const free = c => !used.has(c.st.id) && !usedSites.has(site(c));
  // 2.6: uneingeschränkt empfohlen wird nur, was zum Zahlungsprofil passt und dessen Zahlungsweg belegt ist (useOk !== false).
  const allByCost = [...ranked].sort((a, b) => a.cost.total - b.cost.total);
  // 2.11: unbekannte Stromart/Leistung (Filter nicht sicher erfüllt) nie als sichere Empfehlung
  const safe = allByCost.filter(c => c.useOk !== false && !c.unsure);
  // 2.12: Hauptempfehlung = günstigste BESTÄTIGTE nutzbare Option. Unverbindliche Preise/Obergrenzen verdrängen sie nicht,
  // sondern erscheinen gesondert als „potenziell günstiger“. Ohne bestätigte Option: günstigste unverbindliche, gekennzeichnet.
  // 3.5: Preis und Zugang getrennt: „bestätigt“ heißt beides – ein nur laut Verzeichnis öffentlicher Standort (access.level 'dir') ist nie die bestätigte Hauptempfehlung
  const firm = c => priceClass(c.offer) === 'ok' || (mode !== 'route' && freshOwn(c.offer)), confirmed = safe.filter(c => firm(c) && !listedOnly(c.access));
  const note = c => !confirmed.length ? ' Keine Option mit bestätigtem Preis vorhanden.' : priceClass(c.offer) === 'ok' ? ' Preis bestätigt.' : ''; // eigene Ablesung: annotateRecs nennt sie ausdrücklich
  const byCost = confirmed.length ? confirmed : safe;
  const cheapest = byCost[0], load = c => siteBurden(c, car, profile || 'price');
  // 3.5: Hauptempfehlung vor Ort = bester Kompromiss des gewählten Ladeprofils (Kosten + Zeitwert + im Reisekomfort Ausstattung), höchstens um die eingestellte Komfortgrenze teurer als die günstigste Option
  const wEur = c => wish ? wish.eur(c) : 0, wWhy = c => wish ? wish.why(c).join(' · ') : '';
  const sure = byCost.filter(c => !riskOf(c)), pool0 = sure.length ? sure : byCost, base = pool0[0], avoid = cheapest && riskOf(cheapest) && base !== cheapest;
  if ((profile || avoid) && mode !== 'route' && cheapest) {
    const W = weightsFor(profile || 'price', car), min = c => (c.cost.minutes || 0) + (c.detourKm || 0) / 1.2, cap = base.cost.total * (1 + (car.comfortPct ?? 15) / 100) + 0.005;
    const v = c => load(c) + (W.comfort ? comfortCost(c, amen) : 0) + wEur(c);
    const drive = c => (c.detourKm || 0) / 1.2 * Math.max(timeRate(car), W.time); // ersparte Umwegfahrt ist kein Aufpreis für Komfort und zählt nicht gegen die Grenze
    // Aufpreisgrenze: Komfortgrenze, für Favoriten und erfüllte Wünsche zusätzlich deren Gewicht (höchstens 10 €)
    const best = pool0.filter(c => c === base || c.cost.total <= cap + Math.max(0, drive(base) - drive(c)) + Math.min(10, Math.max(0, wEur(base) - wEur(c)))).sort((a, b) => v(a) - v(b))[0];
    if (best !== cheapest && (avoid || v(best) < v(cheapest) - 0.25)) {
      const d = best.cost.total - cheapest.cost.total, t = Math.round(min(cheapest) - min(best)), e = d.toFixed(2).replace('.', ',');
      const g = wEur(cheapest) - wEur(best), dk = (cheapest.detourKm || 0) - (best.detourKm || 0);
      const wer = cheapest.st.op || cheapest.st.name, zustand = cheapest.avail?.outHint && !best.avail?.outHint ? ['Empfohlen · ohne Störungshinweis', `${wer}: ${occText(cheapest).text}, möglicherweise wieder verfügbar`] : cheapest.avail?.kind === 'full' && best.avail?.kind !== 'full' && occRelevant(cheapest) ? ['Empfohlen · günstigste ist voll belegt', `${wer} ist laut aktueller Meldung voll belegt`] : null; // der wahre Grund, nicht „besser ausgestattet“
      if (avoid && (!wWhy(best) || g <= 0.5)) take('best', 'Empfohlen · ohne ungewisse Zufahrt', best, `Die günstigste Option (${cheapest.st.op || cheapest.st.name}) ist ${e} € billiger, aber: ${riskOf(cheapest)}.${confirmed.length ? note(best) : ''}`);
      else if (g > 0.5 && (wish.fav(best) || wWhy(best))) take('best', wish.fav(best) ? 'Empfohlen · dein Favorit' : 'Empfohlen · passt zu deinen Wünschen', best, `${wWhy(best)}. Gegenüber der günstigsten Option ${d < 0.005 ? 'kein Aufpreis' : e + ' € mehr'}${Math.abs(t) >= 1 ? `, ${Math.abs(t)} min ${t > 0 ? 'schneller' : 'länger'}` : ''} – bewertet mit Preis, Zeit, Umweg, Zugang und deinen Vorlieben.${note(best)}`);
      else if (g > 0.5 && zustand) take('best', zustand[0], best, `${zustand[1]}. ${d < 0.005 ? 'Kein Aufpreis' : e + ' € mehr'} gegenüber dieser günstigsten Option${Math.abs(t) >= 1 ? `, ${Math.abs(t)} min ${t > 0 ? 'schneller' : 'länger'}` : ''}.${note(best)}`);
      else take('best', `Empfohlen · ${W.label}`, best, `${t >= 1 || dk >= 1 ? `${[t >= 1 ? `${t} min schneller fertig` : '', dk >= 1 ? `${dk.toFixed(1).replace('.', ',')} km weniger Umweg` : ''].filter(Boolean).join(' und ')} als die günstigste Option` : 'Besser ausgestatteter Ladestandort als die günstigste Option'} für ${d < 0.005 ? 'keinen Aufpreis' : e + ' € mehr'} (${Math.abs(W.time - timeRate(car)) < 0.001 ? `Ladezeit und Umweg mit ${Math.round(W.time * 60)}` : `Ladezeit mit ${(W.time * 60).toFixed(2).replace('.', ',')}, Umwegfahrt mit ${Math.round(Math.max(timeRate(car), W.time) * 60)}`} € je Stunde bewertet, Aufpreis höchstens ${Math.round(car.comfortPct ?? 15)} %${dk >= 1 ? ' zuzüglich ersparter Umwegfahrt' : ''}).${note(best)}`);
    }
  }
  take('cheap', confirmed.length && priceClass(cheapest.offer) === 'ok' ? 'Günstigste bestätigte Option' : 'Günstigste Option', cheapest, cheapest && `Niedrigste Gesamtkosten für ${car.energyKWh} kWh nutzbare Energie inkl. Mehrweg und Gebühren; Zahlungsweg passt zu deinem Profil.${note(cheapest)}${wWhy(cheapest) && recs.length === 0 ? ` Passt zu deinen Vorlieben: ${wWhy(cheapest)}.` : ''}`);
  const fav = wish && mode !== 'route' ? allByCost.filter(c => free(c) && wish.fav(c)).sort((a, b) => a.cost.total + wEur(a) - b.cost.total - wEur(b))[0] : null;
  if (fav && !recs.some(r => wish.fav(r.c))) take('fav', 'Dein Favorit', fav, `${wWhy(fav)}. ${fav.cost.total > cheapest?.cost.total ? `${(fav.cost.total - cheapest.cost.total).toFixed(2).replace('.', ',')} € teurer als die günstigste Option – der Mehrwert als Favorit reicht dafür nicht.` : 'Preis oder Zahlungsweg nicht bestätigt.'}`);
  const potential = confirmed.length ? safe.filter(c => priceClass(c.offer) !== 'ok' && !confirmed.includes(c) && c.cost.total < cheapest.cost.total - 0.005 && (mode === 'route' || load(c) < load(recs[0]?.c || cheapest))).find(free) : null;
  if (potential) take('potential', 'Potenziell günstiger', potential, `≈ ${(cheapest.cost.total - potential.cost.total).toFixed(2).replace('.', ',')} € günstiger als ${priceClass(cheapest.offer) === 'ok' ? 'die günstigste bestätigte Option' : 'die günstigste Option'} – aber nur mit ${priceClass(potential.offer) === 'cap' ? 'Preisobergrenze' : 'unverbindlichem Preis'} belegt; vor dem Laden in App bzw. am Terminal prüfen.`);
  const unclear = allByCost[0];
  if (unclear && unclear.useOk === false && (!cheapest || unclear.cost.total < cheapest.cost.total - 0.005))
    take('unclear', 'Günstigster Preis – Nutzbarkeit ungeklärt', unclear, `${cheapest ? `${(cheapest.cost.total - unclear.cost.total).toFixed(2).replace('.', ',')} € günstiger als die Empfehlung, aber ` : ''}Zahlungsweg oder Voraussetzungen sind nicht ausreichend belegt (${unclear.offer.useText || 'unbekannt'}) – vor Ort bzw. beim Anbieter prüfen.`);

  // Bequem/schnell: deutlich weniger Zeit (Laden + Umweg) als die günstigste, Aufpreis höchstens Komfortgrenze (Standard 15 %)
  const timeOf = c => c.cost.minutes + (c.detourKm || 0) / 60 * 60 / 1.2; // Umweg mit ~72 km/h
  const lim = (car.comfortPct ?? 15) / 100;
  const comfy = cheapest && pool0.filter(c => c !== cheapest && c.cost.total <= cheapest.cost.total * (1 + lim) && timeOf(c) <= timeOf(cheapest) - 5)
    .sort((a, b) => timeOf(a) - timeOf(b)).find(free);
  if (comfy) {
    const extra = comfy.cost.total - cheapest.cost.total, pct = extra / cheapest.cost.total * 100, saved = timeOf(cheapest) - timeOf(comfy);
    take('fast', 'Schnellste sinnvolle Option', comfy, `≈ ${Math.round(timeOf(comfy))} min Standzeit inkl. Umweg statt ${Math.round(timeOf(cheapest))} min (−${Math.round(saved)} min) für ${extra <= 0.005 ? 'keinen Aufpreis' : '+' + extra.toFixed(2).replace('.', ',') + ' € (' + pct.toFixed(1).replace('.', ',') + ' % teurer)'}; Komfortgrenze ${Math.round(lim * 100)} %.`);
  } else if (cheapest && recs[0]?.key === 'cheap') recs[0].why += ` Zugleich die schnellste sinnvolle Option (keine Alternative spart ≥ 5 min bei ≤ ${Math.round(lim * 100)} % Aufpreis).`;

  if (mode === 'route' && routeKm) {
    const late = byCost.filter(c => c.kmAlong >= routeKm * 0.6 && c.kmAlong <= routeKm - 5).sort((a, b) => a.cost.total - b.cost.total).find(free);
    take('strategic', 'Strategischer Stopp vor dem Ziel', late, late && `Bei km ${Math.round(late.kmAlong)} von ${Math.round(routeKm)}: möglichst spät laden, Ankunft mit Reserve, günstigster Lader im letzten Routenabschnitt.`);
  } else {
    const floor = cheapest ? (cheapest.offer.energyHi ?? cheapest.offer.energy) : Infinity;
    const later = byCost.filter(c => c.offer.ahead && c.offer.ahead.energy < c.offer.energy - 0.03 && c.offer.ahead.energy < floor - 0.01 && !c.gateAt?.(new Date(c.offer.ahead.at), c.cost.minutes)?.shut).sort((a, b) => a.offer.ahead.energy - b.offer.ahead.energy).find(free);
    take('later', 'Später günstiger', later, later && `Ab ${timeAt(later.offer.ahead.at, stationTz(later.st))} ${later.offer.ahead.energy.toFixed(2).replace('.', ',')} €/kWh statt ${later.offer.energy.toFixed(2).replace('.', ',')} €/kWh.`);
  }

  const noApp = sureFirst(byCost.filter(c => c.offer.kind === 'adhoc' && !/tesla/i.test(c.st.op || '')).sort(mode === 'route' ? () => 0 : (a, b) => load(a) - load(b))).find(free);
  take('noapp', 'Fremdanbieter ohne App/Registrierung', noApp, noApp && 'Ad-hoc-Tarif ohne Vertrag (Karte/QR), kein Tesla-Konto nötig.');

  const main = recs[0]?.c;
  if (main) {
    // Ersatzlader: anderer Betreiber; bevorzugt der günstigste im Umkreis von 5 km um die Hauptempfehlung, sonst der nächstgelegene
    const all = byCost.filter(c => free(c) && (c.st.op || '') !== (main.st.op || '') && c.st.maxKw >= (car.current === 'dc' ? car.minKw : 0)), safeP = all.filter(c => !riskOf(c)), pool1 = safeP.length ? safeP : all, okP = pool1.filter(c => !c.avail?.outHint), pool = okP.length ? okP : pool1; // ein Ersatz mit ungewisser Zufahrt oder offener Störungsmeldung hilft nicht
    const backup = pool.filter(c => haversine(c.st, main.st) <= 5).sort((a, b) => a.cost.total - b.cost.total)[0] || pool.sort((a, b) => haversine(a.st, main.st) - haversine(b.st, main.st))[0];
    take('backup', 'Ersatzlader', backup, backup && `Anderer Betreiber, ${haversine(backup.st, main.st).toFixed(1).replace('.', ',')} km von der Hauptempfehlung – falls dort belegt/defekt.`);
  }
  annotateRecs(recs);
  return withFullAlt(recs.slice(0, 6), ranked);
}
// 2.10/2.12: Preisqualität jeder Empfehlung offenlegen (auch Ladestopps der Routenplanung) – unverbindliche Preise und Obergrenzen nie als gesicherte Preiszusage
export function annotateRecs(recs) {
  for (const r of recs) {
    if (r.pclass) continue;
    const k = priceClass(r.c.offer); r.pclass = k;
    if (k === 'own') { r.label += ' – eigene Ablesung'; r.why = `Preis aus deiner eigenen Ablesung – nicht offiziell bestätigt. ${r.why || ''}`.trim(); }
    if (k === 'hint') { r.label += ' – Preis unverbindlich'; r.why = `Preis nur als unverbindlicher Hinweis belegt (${r.c.offer.status === STATUS.HINT ? r.c.offer.why || 'Status HINWEIS' : 'Zahlungsweg nicht gesichert'}) – Orientierung, vor dem Laden in App/Terminal prüfen. ` + (r.why || ''); }
    if (k === 'cap' && r.c.offer.clash) { r.label += ' – Preis widersprüchlich gemeldet'; r.why = `${r.c.offer.clash}. ${r.why || ''}`.trim(); }
    else if (k === 'cap') { r.label += ' – Preisobergrenze'; r.why = 'Nur eine Preisobergrenze ist belegt („bis zu“); gerechnet wird mit der Obergrenze, der tatsächliche Preis kann niedriger sein. ' + (r.why || ''); }
  }
  return recs;
}

// ---------- Ladeplan für lange Strecken (mehrere Stopps) ----------
// Greedy: so weit fahren wie sinnvoll (mind. 10 % an der Station), im hinteren Teil der Reichweite
// den Lader mit den niedrigsten Kosten (inkl. Zeitwert 6 €/h) wählen, nur so viel laden wie nötig (max. 90 %).
// reprice(c, delayMin): bewertet einen Kandidaten zur um delayMin verschobenen Ankunftszeit neu (zeitabhängige Tarife)
export function planStops(cands, car, routeKm, opts = {}) {
  const W = weightsFor(opts.mode, car); opts = { ...opts, W, riskFree: opts.riskFree || !W.risk };
  // 2.14: Varianten „bis 90 %“ und „bis 100 %“ (LFP) vergleichen – weniger Stopps nur, wenn insgesamt günstiger/schneller
  const max0 = opts.maxPct ?? car.maxChargePct ?? 90;
  const a = planOnce(cands, car, routeKm, { ...opts, maxPct: max0 });
  if (max0 >= 100 || opts.noAlt) return a;
  const b = planOnce(cands, car, routeKm, { ...opts, maxPct: 100 });
  // 3.0: mit Vorlieben/Pausen/Pflichtstopp gilt der vollständige Zielwert der Optimierung (sonst würde der Variantenvergleich die Vorliebe ignorieren)
  const full = opts.pref || opts.pause || opts.mustId || W.comfort;
  const score = p => p.infeasible ? Infinity : full && p.obj != null ? p.obj : p.total + (p.minutes + p.stops.length * STOP_OVERHEAD_MIN) * W.time + p.stops.length * W.stop;
  // 3.4.8 (Praxisfehler: erster Stopp bis 98 %): Über die eingestellte Ladegrenze nur, wenn es sonst keinen Plan gibt oder die Reise wirklich gewinnt –
  // mindestens HIGH_SOC_MIN früher am Ziel, in „Sparsam“ mindestens HIGH_SOC_GAIN_EUR echte Ladekosten. Rechnerische Auswahlaufschläge allein genügen nicht.
  const dur = p => p.minutes + p.stops.reduce((s, x) => s + STOP_OVERHEAD_MIN + (x.c.detourKm || 0) / 1.2, 0);
  const worth = a.infeasible || !(b.stops || []).some(x => x.departPct > max0 + 0.5) || (W === OPT_MODES.price ? a.total - b.total >= HIGH_SOC_GAIN_EUR : dur(a) - dur(b) >= HIGH_SOC_MIN);
  const best = worth && score(b) + HIGH_SOC_GAIN_EUR < score(a) ? b : a; // 2.14: höher laden (LFP bis 100 %), wenn insgesamt günstiger oder ein Stopp entfällt
  // 2.18: Station mit widersprüchlichem Zugang darf kein unverzichtbarer Stopp sein – Gegenprobe ohne solche Stationen
  let accessGap = null;
  const conf = (best.stops || []).filter(s => s.c.access?.cls === 'conflict');
  if (conf.length && !opts.noConflictCheck) {
    const alt = planStops(cands.filter(c => c.access?.cls !== 'conflict'), car, routeKm, { ...opts, noConflictCheck: true });
    if (alt.infeasible) accessGap = conf.map(s => s.c.st?.name || s.c.st?.op || 'Station');
  }
  return { ...best, accessGap, mode: W.label, alt: best === b && b.stops.some(x => x.departPct > max0 + 0.5) ? (b.stops.length < a.stops.length ? 'teils bis 100 % geladen – spart einen Ladestopp' : 'teils bis 100 % geladen – günstiger als zusätzlicher teurer Ladestopp') : null };
}
export const STOP_OVERHEAD_MIN = 10, TIME_EUR_PER_MIN = 0.25, MAX_DETOUR_KM = 20;
// Auswahlbewertung (nicht in ausgewiesenen Kosten): jeder Stopp = STOP_PENALTY_EUR Aufwand; unverbindliche Preise + RISK_EUR_KWH
// 3.1: Stoppaufwand 5 € statt 15 € (zusätzlich zu 10 min An-/Abfahrt): 15 € entsprachen bei 15 €/h einer vollen Stunde je Stopp und trieben Ladungen auf 95–100 %.
// Referenzprüfung (Fixture, 52,5 kWh LFP): 100 % statt 80 % spart einen Stopp, aber nur ≈ 4 min – bei 14 min mehr Ladezeit im unsicheren oberen Bereich.
export const HIGH_SOC_MIN = 10, HIGH_SOC_GAIN_EUR = 5; // über die Ladegrenze (90 %) nur, wenn der ganze Reiseplan deutlich besser ist (≈ 20 min); darunter ist der Vorteil kleiner als die Unsicherheit der Ladezeit im oberen Bereich
// Eignung für die Langstrecke (nur Auswahl, nie in ausgewiesenen Kosten): Lader < 150 kW und Standorte mit nur einem Ladepunkt sind störanfälliger/langsamer; HPC ab 150 kW ohne Aufschlag
export const siteEffort = c => ((c.st?.maxKw || 0) >= 150 ? 0 : (c.st?.maxKw || 0) >= 100 ? 1 : 3) + (c.points === 1 ? 2 : 0);
// Unnötig früh laden: Ankunft mit noch viel Akku kostet Zeit (flachere Ladekurve) und Flexibilität – Auswahlaufschlag je Prozentpunkt über 30 % Ankunftsstand
export const EARLY_FROM_PCT = 30, EARLY_EUR_PER_PCT = 0.12;
// 3.4.7 Ladeprofil „Reisekomfort“: Auswahlaufschlag je Stopp (nie in ausgewiesenen Kosten, Fahrzeit bleibt allein im Zeitwert). Nur belegte Eigenschaften zählen,
// Unbekanntes ist neutral (0). Schnellladepark = ab 150 kW und ab 6 Ladepunkten, bei Tesla/IONITY/EnBW/Fastned auch ab 4 bzw. ohne Angabe; gleichwertige Anbieter zählen gleich.
export const PARK_NETS = /tesla|ionity|enbw|fastned/i;
const ptsOf = c => Number.isFinite(c.points) && c.points > 0 ? c.points : null;
// Parkplätze von Handel und Instituten (ALDI, Fraunhofer u. ä., erkennbar am Betreiber-/Standortnamen): zulässig, aber kein Reisestopp erster Wahl
const SIDE_SITE = /\b(aldi|lidl|kaufland|rewe|edeka|penny|netto|fraunhofer|ikea|globus|hornbach|obi|bauhaus)\b/i;
export const isSideSite = c => SIDE_SITE.test(`${c.st?.op || ''} ${c.st?.name || ''} ${c.st?.siteName || ''}`);
// 3.8.0 Handelsstandort für Zugang und Öffnungszeiten (nicht für die Komfortwertung): amtliche Bezeichnung, Standortfläche oder Handelsname. Institute und Betriebe gehören nicht dazu.
const RETAIL = /(^|[^a-zäöüß])(aldi|lidl|kaufland|rewe|edeka|penny|netto|norma|tegut|famila|marktkauf|combi|nahkauf|globus|ikea|hornbach|obi|bauhaus|toom|hagebau\w*|rossmann|feneberg|wasgau|v-markt|bio company|dehner|supermarkt|verbrauchermarkt|baumarkt|möbelhaus|einkaufszentrum|einkaufscenter|fachmarkt\w*)(?![a-zäöüß])/i, SHOP_KIND = /^(supermarkt|einkaufs\S*|kaufhaus|baumarkt|möbelhaus|geschäft)$/i;
export const isRetail = st => !!st?.reg?.shop || SHOP_KIND.test(st?.siteKind || '') || RETAIL.test(`${st?.op || ''} | ${st?.name || ''} | ${st?.siteName || ''}`);
export function isPark(c) {
  const p = ptsOf(c); if ((c.st?.maxKw || 0) < 150 || isSideSite(c)) return false;
  return p != null && p >= 6 ? true : !!(c.st.isTesla || PARK_NETS.test(c.st.op || '')) && (p == null || p >= 4);
}
export function comfortCost(c, amen = null) {
  const p = ptsOf(c), kw = c.st?.maxKw || 0;
  let v = isPark(c) ? -2 : (p == null ? 0 : p === 1 ? 10 : p <= 3 ? 6 : p <= 5 ? 2 : 0) + (kw > 0 && kw < 100 ? 8 : kw > 0 && kw < 150 ? 4 : 0);
  if (isSideSite(c)) v += 6;
  if (c.access?.cls === 'restricted') v += 4; // Kundenparkplatz
  if (c.st?.oh && !/24\s*\/\s*7|00:00\s*-\s*24:00/.test(c.st.oh)) v += 2; // eingeschränkte Öffnungszeiten
  const a = amen?.(c); if (a?.shop && a.s && isSideSite(c)) v -= 6; // Einkaufen ausdrücklich gewünscht: der Händlerparkplatz ist dann kein Nachteil
  if (a) v -= (a.t ? 1 : 0) + (a.f || a.s ? 1.5 : 0);
  return Math.max(-4, v);
}
export const STOP_PENALTY_EUR = 5, RISK_EUR_KWH = { own: 0.05, hint: 0.20, cap: 0.10, old: 0.30, saved30: 0.05, saved60: 0.08, savedOld: 0.15, savedSame: 0.03, savedChanged: 0.20 };
// 3.5: eine Stelle für Planung und Begründung. Gespeicherte Preise verfallen nicht mehr nach 60 Tagen (sonst verschwänden Supercharger aus der Planung), sie werden nur vorsichtiger bewertet;
// die amtliche Registermeldung (teslaCheck) senkt den Aufschlag, wenn Tesla dort seither nichts geändert hat, und erhöht ihn bei gemeldeter Änderung.
export function riskEurKwh(o) {
  if (o.assumed) return 0.30;
  if (o.aged) { const s = o.check?.state; return s === 'changed' ? RISK_EUR_KWH.savedChanged : s === 'same' ? RISK_EUR_KWH.savedSame : o.agedDays <= 30 ? RISK_EUR_KWH.saved30 : o.agedDays <= 60 ? RISK_EUR_KWH.saved60 : RISK_EUR_KWH.savedOld; }
  return RISK_EUR_KWH[priceClass(o)] || 0;
}
// saved30/saved60: gespeicherter Preis GENAU dieser Station mit Datum (≤ 30 bzw. ≤ 60 Tage). Messgröße: Standardabweichung der Supercharger-Fahrertarife je Land 2–4 ct/kWh (Preisstand 12.12.2026, 842 Standorte DE/AT/IT/FR/NL) – Aufschlag ≈ zwei Standardabweichungen.
// 2.15: Optimierungsziele. Gewichte wirken nur auf die Auswahl, ausgewiesen werden immer die echten Kosten.
// price: Kostenminimum (zusätzliche nutzbare Angebote können das Optimum nie verschlechtern), time: Ladezeit/Stopps,
// balanced: bestätigte Preise bevorzugt, comfort: wie balanced, zusätzlich Eignung des Standorts als Reisestopp, confirmed: ausschließlich bestätigte Preise.
export const OPT_MODES = {
  comfort: { label: 'Reisekomfort', time: TIME_EUR_PER_MIN, stop: STOP_PENALTY_EUR, risk: true, onlyOk: false, comfort: true },
  balanced: { label: 'Ausgewogen', time: TIME_EUR_PER_MIN, stop: STOP_PENALTY_EUR, risk: true, onlyOk: false },
  price: { label: 'Sparsam', time: 0.02, stop: 2, risk: false, onlyOk: false },
  time: { label: 'Zeitoptimiert', time: 3.0, stop: 30, risk: false, onlyOk: false }, // 2.16: Zeit klar vorrangig (3 €/min)
  confirmed: { label: 'Nur bestätigte Preise', time: TIME_EUR_PER_MIN, stop: STOP_PENALTY_EUR, risk: false, onlyOk: true },
};
// 3.0: persönlicher Zeitwert (€/h, Standard 15) – wirkt in „Ausgewogen“ und „Nur bestätigte Preise“; Preis- und Zeitoptimierung behalten ihre festen Gewichte
export const timeRate = car => { const v = car?.timeEurH; return v != null && v !== '' && Number.isFinite(+v) && +v >= 0 ? +v / 60 : TIME_EUR_PER_MIN; };
const weightsFor = (mode, car) => { const m = OPT_MODES[mode || car.optMode] || OPT_MODES.balanced; return m === OPT_MODES.balanced || m === OPT_MODES.comfort || m === OPT_MODES.confirmed ? { ...m, time: timeRate(car) } : m; };
const GRID = 2.5; // SoC-Raster in %
// 2.15: Unsicherheitsaufschläge (nur Auswahl): Zahlungsweg nicht belegt; Umweg nicht in Fahrtrichtung geprüft
export const UNSURE_PAY_EUR_KWH = 0.15, UNSURE_DETOUR_EUR = 1.5;
// 2.18: Zugang widersprüchlich (Register/OCM „öffentlich“ vs. OSM-Einschränkung) – Aufschlag je Stopp, nur im Modus mit Risikobewertung
export const ACCESS_CONFLICT_EUR = 3;
// 2.14: Ladeplanung als Optimierung über die gesamte Strecke (dynamische Programmierung über Stationen × Akkustand):
// minimiert Ladekosten + Zeitwert (Ladekurve, Umweg) + Stoppaufwand + Risikoaufschlag; Mindest-Akku an jedem Stopp, Ziel-SoC am Ende.
// Zeitabhängige Tarife: zweiter Durchlauf mit Preisen zur verzögerten Ankunftszeit (reprice).
function planOnce(cands, car, routeKm, { minPct = car.minStopPct ?? 10, maxPct = 90, reprice = null, elev = null, riskFree = false, W = OPT_MODES.balanced, pref = null, wish = null, mustId = null, pause = null, minPerKm = 0.6, amen = null } = {}) {
  const cons = car.consumption * tempFactor(car.tempC) / 100, cap = car.capacityKWh;
  const use = (k1, k2) => (k2 - k1) * cons + elevAt(elev, k2) - elevAt(elev, k1); // Fahrenergie zwischen zwei Routenkilometern
  const targetPct = car.targetPct ?? car.reservePct, startPct = car.socPct;
  const pool0 = cands.filter(c => c.offer && !c.restricted && (!W.onlyOk || priceClass(c.offer) === 'ok') && RANKABLE(c.offer.status) && c.payOk !== false && c.kmAlong != null && USABLE(c) && !c.tooFar && c.kmAlong > 1 && c.kmAlong < routeKm);
  const noStop = startPct - use(0, routeKm) / cap * 100;
  if (noStop >= targetPct) return { stops: [], infeasible: false, arrivePct: noStop, total: 0, minutes: 0, ...balance([], car, routeKm, cons, noStop, elev) };
  // 3.6: Der fertige Plan wird je Stopp zur tatsächlichen Ankunft und Ladedauer gegen die Zugangszeiten geprüft; ein dann geschlossener Lader wird gestrichen und neu geplant.
  // 3.6.1: Stopps mit ungewisser Zufahrt werden ebenso ersetzt; nur wenn es ohne sie nicht geht, bleibt der Plan mit Kennzeichnung.
  let plan = null, keep = null; const far = { km: 0 }, shut = new Set(), gateOfStop = s => s.c.gateAt && s.c.eta ? s.c.gateAt(new Date(+s.c.eta + ((s.delayMin || 0) - (s.c.delayMin || 0)) * 6e4), s.cost.minutes) : null;
  for (let round = 0; round < 6; round++) {
    let delayAt = () => 0; plan = null; const open = shut.size ? pool0.filter(c => !shut.has(c.st.id)) : pool0;
    for (let pass = 0; pass < (reprice ? 2 : 1); pass++) {
      let pool = open;
      if (pass > 0) pool = open.map(c => { const d = delayAt(c.kmAlong); return d > 0 ? reprice(c, d) : c; }).filter(c => c && c.offer && RANKABLE(c.offer.status) && c.payOk !== false && USABLE(c));
      const res = dpPlan(pool.filter(c => !W.onlyOk || priceClass(c.offer) === 'ok'), car, routeKm, cons, cap, { minPct, maxPct, targetPct, startPct, use, elev, riskFree, W, pref, wish, mustId, pause, minPerKm, amen, far });
      if (!res) { plan ||= { stops: [], infeasible: true, atKm: far.km, arrivePct: null, total: 0, minutes: 0, ...balance([], car, routeKm, cons, null, elev) }; break; }
      plan = res;
      if (!reprice) break;
      const marks = []; let acc = 0; for (const s of plan.stops) { marks.push([s.c.kmAlong, acc]); acc += s.cost.minutes + STOP_OVERHEAD_MIN + (s.c.detourKm || 0) / 1.2; marks.push([s.c.kmAlong + 0.001, acc]); }
      delayAt = km => { let d = 0; for (const [k, v] of marks) if (km > k) d = v; return d; };
      plan.stops.forEach(s => { s.delayMin = delayAt(s.c.kmAlong - 0.0005); });
    }
    if (plan.infeasible) return keep || plan;
    let bad = plan.stops.filter(s => gateOfStop(s)?.shut);
    if (!bad.length) { bad = plan.stops.filter(s => s.c.st.id !== mustId && gateOfStop(s)?.k === 'unsure'); if (!bad.length) return plan; keep ||= plan; }
    if (round === 5) return keep || { stops: [], infeasible: true, atKm: far.km, arrivePct: null, total: 0, minutes: 0, ...balance([], car, routeKm, cons, null, elev) };
    for (const s of bad) shut.add(s.c.st.id);
  }
  return plan;
}
// 3.0: pref(c) → Bonus in € (nur Auswahl): bevorzugte Station/Anbieter; mustId: Pflichtstopp (Gegenprobe „was kostet mein Wunschstopp?“);
// pause {everyMin, min}: ohnehin gewünschte Pause – Ladezeit bis zu dieser Dauer zählt nach ausreichend langer Fahrt nicht als Zeitverlust.
function dpPlan(pool, car, routeKm, cons, cap, { minPct, maxPct, targetPct, startPct, use, elev, riskFree, W = OPT_MODES.balanced, pref = null, wish = null, mustId = null, pause = null, minPerKm = 0.6, amen = null, far = null }) {
  const bonus = c => pref ? pref(c) || 0 : 0, lack = c => wish ? wish(c) || 0 : 0; // lack ≥ 0: fehlender Wunschkomfort bzw. unsichere Zufahrt je Stopp
  // Standorteignung: Reisekomfort nach comfortCost (deine Wunschstationen bleiben ohne Aufschlag), sonst wie bisher siteEffort
  const cfm = new Map(), site = !W.comfort ? siteEffort : c => { let v = cfm.get(c); if (v === undefined) cfm.set(c, v = bonus(c) > 0 ? Math.max(0, Math.min(2, comfortCost(c, amen) + 2)) : Math.max(0, comfortCost(c, amen) + 2)); return v; }; // nie negativ: kein Zusatzstopp nur wegen eines schönen Standorts
  // Vorauswahl: je 20-km-Abschnitt die 6 besten (effektiver Preis inkl. Risiko, Umweg) – hält die Rechnung auf dem iPhone schnell
  const risk = c => c.offer.assumed ? 0.30 : riskFree ? 0 : riskEurKwh(c.offer); // riskFree: „potenziell günstigster“ Plan
  const eff = c => (c.offer.energyHi ?? c.offer.energy) + (W.risk ? site(c) / 30 : 0) + lack(c) / 30 + risk(c) + (c.detourKm || 0) * cons * 0.5 / 20 + (c.useOk === false ? 0.2 : 0);
  const near = pool.filter(c => (c.detourKm || 0) <= MAX_DETOUR_KM || c.st.id === mustId);
  const base = near.length ? near : pool, seg = new Map();
  for (const c of base) { const k = Math.floor(c.kmAlong / 20); (seg.get(k) || seg.set(k, []).get(k)).push(c); }
  const st = [...seg.values()].flatMap(l => { const e = new Map(l.map(c => [c, eff(c)])); l.sort((a, b) => e.get(a) - e.get(b)); let parks = 0; return l.filter((c, i) => (W.comfort && isPark(c) && parks++ < 2) || i < 6 || c.st.id === mustId || bonus(c) > 0); }).sort((a, b) => a.kmAlong - b.kmAlong);
  const L = Math.round(100 / GRID), lv = p => Math.floor(p / GRID + 1e-9), hiLv = Math.floor(maxPct / GRID + 1e-9), loLv = Math.ceil(minPct / GRID - 1e-9);
  const n = st.length, INF = Infinity, m = mustId ? st.findIndex(c => c.st.id === mustId) : -1;
  if (mustId && m < 0) return null;
  // Zustand = Akkustand × „Pause fällig“ (0/1): exakt, ohne Näherung über den Vorgänger
  const F = pause?.everyMin > 0 && pause.min > 0 ? 2 : 1, due = (k1, k2) => F === 2 && (k2 - k1) * minPerKm >= pause.everyMin * 0.6 ? 1 : 0;
  const best = Array.from({ length: n }, () => new Float64Array((L + 1) * F).fill(INF)), prev = Array.from({ length: n }, () => new Array((L + 1) * F).fill(null));
  const halfKWh = c => (c.detourKm || 0) / 2 * cons, minKWh = loLv * GRID / 100 * cap;
  // Start → erste Stopps (3.0: eine Station mit großem Umweg beendet die Suche nicht mehr vorzeitig – dahinter kann eine erreichbare liegen)
  const s0 = cap * startPct / 100;
  for (let j = 0; j < n; j++) { if (m >= 0 && j > m) break; const raw = s0 - use(0, st[j].kmAlong); if (raw < minKWh - 1e-9 && !elev) break; const a = lv((raw - halfKWh(st[j])) / cap * 100); if (a < loLv) continue; if (a <= L) { const x = a * F + due(0, st[j].kmAlong); best[j][x] = 0; prev[j][x] = [-1, -1, -1]; } }
  // Kosten je (Station, Ankunft a, Abfahrt d): Ladezeit aus einer Summentabelle der Ladekurve (0,5-%-Schritte) – die gewählten Stopps werden unten mit costOf exakt nachgerechnet
  const tKey = new Map(), minTab = c => { const k = `${c.cur}|${c.cur === 'ac' ? c.st.maxKw || 11 : c.st.maxKw || 50}`; let v = tKey.get(k); if (!v) { v = new Float64Array(L + 1); for (let x = 1; x <= L; x++) { let s = 0; for (let y = 0; y < 5; y++) s += chargeMinutes(car, (x - 1) * GRID + y * GRID / 5, (x - 1) * GRID + (y + 1) * GRID / 5, c.st.maxKw, c.cur); v[x] = v[x - 1] + s; } tKey.set(k, v); } return v; };
  const kwhStep = GRID / 100 * cap;
  let fin = null;
  const depBest = new Float64Array(L + 1), depFrom = new Int32Array(L + 1);
  for (let j = 0; j < n; j++) {
    const cj = st[j], hj = halfKWh(cj), bj = bonus(cj), needDest = cap * targetPct / 100 - 1e-6 + use(cj.kmAlong, routeKm) + hj, B = best[j], o = cj.offer, p = o.energyHi ?? o.energy;
    let any = false; for (let x = loLv * F; x < B.length; x++) if (B[x] !== INF) { any = true; break; } if (!any) continue;
    const M = minTab(cj), lossF = 1 / (1 - lossFor(car, cj.cur) / 100), pre = cj.cur === 'dc' && car.tempC != null && car.tempC < 10 ? car.precondKWh || 0 : 0, rk = risk(cj) + (cj.useOk === true || cj.useOk === undefined ? 0 : UNSURE_PAY_EUR_KWH);
    const fixed = (o.session || 0) + pre * lossF * p + (cj.detourDir || cj.detourKm == null || !cj.offRoute ? 0 : UNSURE_DETOUR_EUR) + (W.risk && cj.access?.cls === 'conflict' ? ACCESS_CONFLICT_EUR : 0) + (STOP_OVERHEAD_MIN + (cj.detourKm || 0) / 1.2) * W.time + W.stop + (cj.detourKm || 0) * cons * p - bj + (W.risk ? site(cj) : 0) + lack(cj);
    const early = a => W.risk ? Math.max(0, a * GRID - EARLY_FROM_PCT) * EARLY_EUR_PER_PCT : 0;
    const charge = (a, d, f) => { const E = (d - a) * kwhStep, min = M[d] - M[a]; const tf = timeFee(o.minute, min); return fixed + early(a) + E * lossF * (p + rk) + tf + (min - (f ? Math.min(min, pause.min) : 0)) * W.time; };
    // kleinster Abfahrts-Akkustand, mit dem das Ziel erreicht wird – darüber hinaus lohnt Laden nicht
    let dDest = 0; while (dDest <= hiLv && dDest * kwhStep < needDest) dDest++; const canEnd = !(m >= 0 && j < m);
    depBest.fill(INF);
    for (let a = loLv; a <= L; a++) for (let f = 0; f < F; f++) {
      const b0 = B[a * F + f]; if (b0 === INF) continue;
      if (canEnd) { const d = Math.max(a + 1, dDest); if (d <= hiLv) { const tot = b0 + charge(a, d, f); if (!fin || tot < fin.tot) fin = { tot, j, x: a * F + f, d }; } }
      for (let d = a + 1, e = canEnd ? Math.min(hiLv, dDest - 1) : hiLv; d <= e; d++) { const tot = b0 + charge(a, d, f); if (tot < depBest[d]) { depBest[d] = tot; depFrom[d] = a * F + f; } }
    }
    // Folgestationen hängen nur vom Abfahrts-Akkustand ab, nicht vom Ankunftsstand – je Abfahrtsstand genau einmal weiterrechnen
    for (let k = j + 1; k < n; k++) {
      if (m >= 0 && j < m && k > m) break; if (st[k].kmAlong - cj.kmAlong < 5) continue;
      const base = use(cj.kmAlong, st[k].kmAlong) + hj; if (!elev && base + minKWh > cap) break; const leg = base + halfKWh(st[k]), df = due(cj.kmAlong, st[k].kmAlong), Bk = best[k], Pk = prev[k];
      for (let d = Math.max(loLv + 1, Math.ceil((leg + minKWh) / kwhStep - 1e-9)); d <= hiLv; d++) {
        const tot = depBest[d]; if (tot === INF) continue; const b = lv((d * kwhStep - leg) / cap * 100); if (b < loLv) continue;
        const x = Math.min(b, L) * F + df; if (tot < Bk[x]) { Bk[x] = tot; Pk[x] = [j, depFrom[d], d]; }
      }
    }
  }
  if (!fin) { if (far) { let j = n - 1; while (j >= 0 && best[j].every(x => x === INF)) j--; far.km = j < 0 ? 0 : st[j].kmAlong; } return null; } // 3.9.7: letzter erreichbarer Lader – dahinter liegt die Lücke (vorher stand immer „ab km 0“)
  // Rückverfolgung
  const seq = []; let cur = [fin.j, fin.x, fin.d];
  while (cur && cur[0] >= 0) { seq.unshift(cur); const p = prev[cur[0]][cur[1]]; cur = p; }
  // Exakte Nachrechnung (ohne Raster): an jedem Stopp bis zum geplanten Abfahrts-SoC, letzter Stopp nur bis Ziel-SoC + 1 kWh
  let soc = s0, km = 0, lastHalf = 0; const stops = [];
  seq.forEach(([j, , d], i) => {
    const c = st[j], half = halfKWh(c);
    const arrive = soc - use(km, c.kmAlong) - half;
    const last = i === seq.length - 1;
    const want = last ? Math.min(cap * maxPct / 100, use(c.kmAlong, routeKm) + half + cap * targetPct / 100 + 1) : d * GRID / 100 * cap;
    const E = Math.max(0.5, want - arrive);
    const precond = c.cur === 'dc' && car.tempC != null && car.tempC < 10;
    const cost = costOf(c.offer, { energyKWh: E, detourKm: 0, kw: c.st.maxKw, current: c.cur, car, precond, fromPct: arrive / cap * 100 });
    // Umweg (hin+zurück) als Fahrenergie in E enthalten: Akku sinkt um half vor und half nach dem Laden
    stops.push({ c, E, cost, delayMin: 0, arrivePct: arrive / cap * 100, departPct: (arrive + E) / cap * 100 });
    soc = arrive + E - half; km = c.kmAlong;
  });
  const arrivePct = (soc - use(km, routeKm)) / cap * 100;
  return { stops, obj: fin.tot, infeasible: arrivePct < targetPct - 0.5, arrivePct, total: stops.reduce((s, x) => s + x.cost.total, 0), minutes: stops.reduce((s, x) => s + x.cost.minutes, 0), ...balance(stops, car, routeKm, cons, arrivePct, elev) };
}
// 2.16: Kennzahlen eines Ladeplans (Hin + optional Rück) für den Vergleich der Optimierungsziele – gleiche Daten, gleiche Annahmen
// driveMin: reine Fahrzeit der Route(n) ohne Pausen; Umweg-Fahrzeit ≈ 72 km/h; Stopp-Aufwand (An-/Abfahrt, Anstecken) STOP_OVERHEAD_MIN
export function planMetrics(plans, driveMin) {
  const ps = plans.filter(Boolean), stops = ps.flatMap(p => p.stops || []);
  const detourKm = stops.reduce((a, s) => a + (s.c.detourKm || 0), 0), chargeMin = ps.reduce((a, p) => a + (p.minutes || 0), 0);
  const paid = stops.reduce((a, s) => a + s.cost.bought, 0), okKWh = stops.filter(s => priceClass(s.c.offer) === 'ok').reduce((a, s) => a + s.cost.bought, 0);
  const tripMin = driveMin + detourKm / 1.2 + chargeMin + stops.length * STOP_OVERHEAD_MIN;
  return { feasible: ps.length > 0 && ps.every(p => !p.infeasible), cost: ps.reduce((a, p) => a + (p.total || 0), 0), stops: stops.length, detourKm, chargeMin,
    driveMin: driveMin + detourKm / 1.2, tripMin, paidKWh: paid, confirmedShare: paid ? okKWh / paid : 0,
    unchecked: stops.filter(s => !s.c.detourDir && (s.c.detourKm || 0) > 0).length, wrongSide: stops.filter(s => s.c.wrongSide).length,
    conflict: stops.filter(s => s.c.access?.cls === 'conflict').length, accessGap: ps.flatMap(p => p.accessGap || []) };
}
// Ersparnis je zusätzlicher Stunde gegenüber dem schnellsten Plan (null, wenn nicht langsamer)
export function savingPerHour(m, fastest) { const dh = (m.tripMin - fastest.tripMin) / 60; return dh > 0.05 ? (fastest.cost - m.cost) / dh : null; } // < 0: langsamer UND teurer
// 2.14: Energiebilanz – Fahrenergie (inkl. Umwege), in den Akku geladen, unterwegs bezahlt (inkl. Verluste/Vorkonditionierung)
function balance(stops, car, routeKm, cons, arrivePct, elev = null) {
  const cap = car.capacityKWh, detKm = stops.reduce((s, x) => s + (x.c.detourKm || 0), 0);
  const charged = stops.reduce((s, x) => s + x.E, 0), paid = stops.reduce((s, x) => s + x.cost.bought, 0);
  const pre = stops.reduce((s, x) => s + (x.cost.preKWh || 0), 0), loss = stops.reduce((s, x) => s + (x.cost.lossKWh || 0), 0);
  return { energy: { consPer100: cons * 100, routeKm, detourKm: detKm, tractionKWh: (routeKm + detKm) * cons + elevAt(elev, routeKm), elevKWh: elevAt(elev, routeKm) - (elev?.wxKWh || 0), wxKWh: elev?.wxKWh || 0, elevUp: elev?.up ?? null, elevDown: elev?.down ?? null, startKWh: cap * car.socPct / 100, endKWh: arrivePct == null ? null : cap * arrivePct / 100, chargedKWh: charged, paidKWh: paid, precondKWh: pre, lossKWh: loss } };
}
// 2.14: Hin- und Rückfahrt mit Nachladung am Aufenthaltsort und vergleichbaren Gesamtkosten (gleicher Start-/End-SoC zu Hause)
// out/back: Ergebnisse von planStops; destKm: Fahrten am Ort; destPrice/homePrice: €/kWh (null = unbekannt, nur kWh)
export function roundTrip(out, back, car, { returnSocPct, destKm = 0, destPrice = null, homePrice = null, destCur = 'ac' } = {}) {
  const cap = car.capacityKWh, cons = out.energy.consPer100 / 100;
  const arrOut = out.energy.endKWh ?? 0, needDest = Math.max(0, cap * returnSocPct / 100 - arrOut + destKm * cons);
  const destPaid = needDest / (1 - lossFor(car, destCur) / 100);
  const homeStart = out.energy.startKWh, homeEnd = back.energy.endKWh ?? 0;
  const homeKWh = Math.max(0, homeStart - homeEnd), homePaid = homeKWh / (1 - lossFor(car, 'ac') / 100); // Akku zu Hause wieder auf Ausgangsstand
  const enRoute = out.total + back.total, destCost = destPrice != null ? destPaid * destPrice : null, homeCost = homePrice != null ? homePaid * homePrice : null;
  return { enRoute, paidEnRouteKWh: out.energy.paidKWh + back.energy.paidKWh, tractionKWh: out.energy.tractionKWh + back.energy.tractionKWh + destKm * cons,
    dest: { kWh: needDest, paidKWh: destPaid, cost: destCost, destKm }, home: { kWh: homeKWh, paidKWh: homePaid, cost: homeCost },
    total: destCost != null && homeCost != null ? enRoute + destCost + homeCost : null, totalKnown: enRoute + (destCost || 0) + (homeCost || 0) };
}

// Maut-/Vignetteneingabe „12,80 EUR; 9 CHF“ → Summe in EUR (fx: Fremdwährung je 1 EUR, wie fx.json und Einstellungen)
export function parseToll(text, fx = {}) {
  if (!text || !text.trim()) return null;
  let eur = 0; const missing = [];
  for (const raw of text.split(/[;+\n]/).map(x => x.replace(/\s/g, '')).filter(Boolean)) {
    const m = raw.match(/^(?:([A-Za-z]{3}|€))?(\d+(?:[.,]\d+)?)(?:([A-Za-z]{3}|€))?$/);
    if (!m || (m[1] && m[3])) return { eur: NaN, missing: [`ungültige Eingabe „${raw}“`], orig: text.trim() };
    const v = +m[2].replace(',', '.'); let c = (m[1] || m[3] || 'EUR').toUpperCase(); if (c === '€') c = 'EUR';
    if (c === 'EUR') eur += v; else if (fx[c] > 0) eur += v / fx[c]; else missing.push(c);
  }
  return { eur, missing, orig: text.trim() };
}

// ---------- Betriebsstatus & Belegung (2.3) ----------
// Getrennt vom Preis. Quellen: NDW (OCPI-EVSE-Status, Momentaufnahme) und Open Charge Map (Community-Meldung, nie Belegung).
// Ergebnis: kind = free | part | full | down | unk; betrieb/belegung = Texte mit eigenem Datenstand.
export const LIVE_MAX_MIN = 90;      // Belegung nur, wenn die Momentaufnahme höchstens 90 min alt ist
export const STATUS_MAX_MIN = 1440;  // Störung: Ausschluss nur bei aktueller Meldung (Datenstrom ≤ 90 min, Zustand ≤ 24 h); danach nur noch Hinweis „nicht aktuell bestätigt“
export const PLAN_AHEAD_H = 12;     // Ladebeginn später: eine Störung von jetzt schließt nicht aus
export const OK_MAX_DAYS = 90;    // 2.13.1: Community-Meldung „in Betrieb“ gilt höchstens 90 Tage als Aussage  // Störungsmeldungen (NDW) höchstens 24 h
const hhmm = d => new Date(d).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); // Meldezeitpunkt in Gerätezeit
// Zustand mit Blick auf den Ladebeginn: Liegt er weit in der Zukunft, ist auch eine aktuelle Störung nur ein Hinweis
export function availAt(st, cur, at, now = new Date()) {
  const a = stationStatus(st, cur, now); if (a.kind !== 'down' || !(at && new Date(at) - now > PLAN_AHEAD_H * 36e5)) return a;
  return { ...a, kind: 'unk', outHint: true, outAt: a.at, belegung: 'unbekannt', betrieb: `${a.betrieb}; für den späteren Ladebeginn ohne Aussage` };
}
export function stationStatus(st, cur = 'dc', now = new Date()) {
  const s = st.status;
  const unk = (betrieb = 'unbekannt – Quelle liefert keinen Betriebsstatus', extra = {}) => ({ kind: 'unk', betrieb, belegung: 'unbekannt', src: s?.src || null, ...extra });
  if (!s) return unk();
  if (s.src === 'ndw' || s.src === 'ch' || s.src === 'odh' || s.src === 'mobi' || s.src === 'bw') {
    const SL = s.src === 'ch' ? 'BFE ich-tanke-strom' : s.src === 'odh' ? 'Open Data Hub Südtirol' : s.src === 'mobi' ? 'Mobilithek (AFIR, Betreibermeldung)' : s.src === 'bw' ? 'Betreibermeldung über MobiData BW' : 'NDW';
    const rows = (cur === 'any' ? ['dc', 'ac'] : [cur]).concat(s.u ? ['u'] : []); // u: Stromart der Station unbekannt
    let a = 0, c = 0, o = 0, u = 0, old = 0; for (const k of rows) old += s.old?.[k] || 0; // old: ältere Störungsmeldungen, in u enthalten
    for (const k of rows) if (s[k]) { a += s[k][0]; c += s[k][1]; o += s[k][2]; u += s[k][3]; }
    const total = a + c + o + u;
    const age = (now - new Date(s.at)) / 6e4;
    const base = { src: SL, at: s.at, ageMin: Math.round(age), total, free: a, busy: c, down: o, unknown: u };
    if (!total || !(age >= -5)) return unk('unbekannt', base);
    if (age > STATUS_MAX_MIN) return unk(`unbekannt – letzte Meldung (${hhmm(s.at)}) ist veraltet`, base);
    const stand = `${SL}, Stand ${hhmm(s.at)}`;
    const wieder = 'nicht aktuell bestätigt, möglicherweise wieder verfügbar';
    if (age > LIVE_MAX_MIN && o + old === total) return unk(`unbekannt – zuletzt gestört gemeldet (${stand}), ${wieder}`, { ...base, outHint: true, outAt: o ? s.at : s.oldAt });
    if (o === total) return { kind: 'down', ...base, betrieb: `außer Betrieb – alle ${total} kompatiblen Ladepunkte gestört (${stand})`, belegung: '–' };
    const betrieb = o ? `teilweise gestört – ${o} von ${total} Ladepunkten außer Betrieb${a + c ? `, ${a + c} funktionsfähig` : ''}${u ? `, ${u} ohne aktuelle Meldung` : ''} (${stand})` : u === total ? `unbekannt (${stand})` : `in Betrieb (${stand})`;
    if (age > LIVE_MAX_MIN) return unk(betrieb, { ...base, belegung: `unbekannt – Momentaufnahme älter als ${LIVE_MAX_MIN} min` });
    const known = a + c;
    if (!known && old) return unk(`unbekannt – ${total === 1 ? 'der einzige Ladepunkt' : old === total ? `alle ${total} Ladepunkte` : `${old} von ${total} Ladepunkten`} zuletzt am ${tagm(s.oldAt)} gestört gemeldet, ${wieder}${o ? `; ${o} aktuell gestört` : ''} (${stand})`, { ...base, outHint: true, outAt: s.oldAt });
    const occ = `${a} von ${total - o} funktionsfähigen Ladepunkten frei${u ? `, ${u} ohne Meldung` : ''} (Momentaufnahme vor ${Math.max(0, Math.round(age))} min)`;
    const kind = !known ? 'unk' : a === 0 && !u ? 'full' : c > 0 ? 'part' : 'free'; // 3.7.9: „voll“ nur, wenn alle funktionsfähigen Ladepunkte gemeldet sind
    return { ...base, kind, live: true, partDown: o > 0, betrieb, belegung: kind === 'unk' ? 'unbekannt' : kind === 'full' ? `vollständig belegt – ${occ}` : kind === 'part' ? `teilweise belegt – ${occ}` : `frei – ${occ}` };
  }
  if (s.src === 'ocm') {
    const days = s.at ? (now - new Date(s.at)) / 864e5 : Infinity;
    const stand = s.at ? `Community-Meldung Open Charge Map vom ${new Date(s.at).toLocaleDateString('de-DE')}` : 'Community-Meldung Open Charge Map ohne Datum';
    const base = { src: 'OCM', at: s.at || null, belegung: 'unbekannt (Open Charge Map meldet keine Live-Belegung)' };
    if ((s.code === 100 && days <= 180 || s.code === 30 && days <= 30) && days * 1440 > STATUS_MAX_MIN) return { kind: 'unk', ...base, outHint: true, outAt: s.at, betrieb: `unbekannt – zuletzt gestört gemeldet (${stand}), nicht aktuell bestätigt, möglicherweise wieder verfügbar` };
    if ((s.code === 100 && days <= 180) || (s.code === 30 && days <= 30)) return { kind: 'down', ...base, betrieb: `${s.code === 30 ? 'vorübergehend nicht verfügbar' : 'außer Betrieb'} – ${stand}, nicht live geprüft`, belegung: '–' };
    if (s.code === 100 || s.code === 30) return { kind: 'unk', ...base, betrieb: `unbekannt – Störungsmeldung ist alt (${stand})` };
    // 2.13.1 Altersregel: positive Betriebsmeldungen nur bis OK_MAX_DAYS als Aussage; ältere/undatierte -> „unbekannt“ mit Alter
    if ((s.code === 75 || s.code === 50) && !(days <= OK_MAX_DAYS)) {
      const alt = !isFinite(days) ? 'ohne Datum' : days >= 730 ? `über ${Math.floor(days / 365)} Jahre alt` : days >= 365 ? 'über 1 Jahr alt' : `${Math.floor(days / 30)} Monate alt`;
      return { kind: 'unk', ...base, stale: true, betrieb: `unbekannt – letzte Meldung „${s.code === 50 ? 'in Betrieb' : 'teilweise in Betrieb'}“ ist ${alt} (${stand}); keine Aussage zur aktuellen Betriebsbereitschaft` };
    }
    if (s.code === 75) return { kind: 'unk', ...base, partDown: true, betrieb: `teilweise in Betrieb laut ${stand}, nicht live geprüft` };
    if (s.code === 50) return { kind: 'unk', ...base, betrieb: `in Betrieb laut ${stand}, nicht live geprüft` };
    return { kind: 'unk', ...base, betrieb: 'unbekannt' };
  }
  return unk();
}
