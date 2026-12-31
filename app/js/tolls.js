// 3.0: Maut- und Vignettenmodell für Pkw bis 3,5 t – abgeleitet aus den tatsächlich befahrenen Straßen (Straßennummern des Routingdienstes je Land).
// Grundsätze: jeder Betrag trägt Quelle, Prüfdatum und Status; fehlende Beträge bleiben „unbekannt“ (nie 0 €); Vignetten je Reise nur einmal; Nutzereingabe ersetzt das Modell.
// Beträge: Recherchewerte aus öffentlichen Übersichten (am PRÜFDATUM über Suchergebnisse gelesen, Primärseite nicht direkt abrufbar) – Planungswerte, keine Kaufzusage.
import { dayIn, daysBetween } from './core.js';
export const TOLL_CHECKED = '2026-12-25';
const ASF = 'ADAC/ASFINAG-Mautordnung V89', ASFU = 'https://www.adac.de/fahrzeugwelt/maut-vignette/oesterreich/maut-oesterreich-kaufen/';
// Österreich: je Kalenderjahr. d1/d10/year = 1-Tages-, 10-Tages-, Jahresvignette
export const AT_VIGNETTE = { 2026: { d1: 9.60, d10: 12.80, year: 106.80 }, 2027: { d1: 9.80, d10: 13.00, year: 108.90 } }; // 2027: übereinstimmend 9,80 / 13,00 / 108,90 € (ADAC-Presse, mehrere Übersichten)
// Sondermaut je Einzelfahrt (2027: Brenner 13,00, Tauern 15,50, Arlberg 13,50 € laut ASFINAG „Änderungen Mautordnung V89“); at = Punkte der Strecke (alle müssen passiert werden, sonst Teilstrecke → Obergrenze); only = nur in dieser Fahrtrichtung in AT bemautet
export const AT_SPECIAL = [
  { id: 'A10', name: 'A10 Tauern (Tauern-/Katschbergtunnel)', at: [[47.1602, 13.4830], [47.0094, 13.6195]], eur: { 2026: 15.0, 2027: 15.5 } },
  { id: 'A13', name: 'A13 Brenner', at: [[47.204, 11.402], [47.050, 11.482]], eur: { 2026: 12.5, 2027: 13.0 } },
  { id: 'A9', name: 'A9 Bosruck', at: [[47.6295, 14.336]], eur: { 2026: 7.0, 2027: 7.5 } },
  { id: 'A9', name: 'A9 Gleinalm', at: [[47.2515, 15.1390]], eur: { 2026: 12.0, 2027: 12.5 } },
  { id: 'A11', name: 'A11 Karawanken', at: [[46.480, 14.010]], eur: { 2026: 9.0, 2027: 9.3 }, only: 'S' },
  { id: 'S16', name: 'S16 Arlberg', at: [[47.130, 10.210]], eur: { 2026: 13.0, 2027: 13.5 } },
];
// Italien: streckenabhängig je Kilometer (Klasse A, inkl. MwSt), Spannen aus veröffentlichten Beispielstrecken; free = in der Regel mautfrei
export const IT_RATES = {
  A22: { lo: 0.062, hi: 0.066, why: 'A22-Tarifblatt 2026 (Klasse A, 0,06223 €/km inkl. MwSt)', src: 'https://www.autobrennero.it/media/fzulutir/it_tariffe-a22_2026.pdf' },
  A4: { lo: 0.068, hi: 0.085, why: 'Beispielstrecken A4 2026 (Verona Est–Padova Ovest 75 km 5,30 €; Milano Est–Venezia Mestre 0,081 €/km)', src: 'https://www.altroconsumo.it/auto-e-moto/automobili/news/aumenti-pedaggi-autostrade-2026' },
  A23: { lo: 0.077, hi: 0.117, why: 'Telepass-Angaben ohne Datum (Palmanova–Ugovizza 8,10 €, Udine–Tarvisio ≈ 9,80 €)', src: 'https://www.telepass.com/it/privati/servizi/telepedaggio/a23-autostrada-alpe-adria-palmanova-tarvisio' },
  '*': { lo: 0.060, hi: 0.110, why: 'pauschale Spanne italienischer Autobahnen 2026', src: 'https://www.altroconsumo.it/auto-e-moto/automobili/news/aumenti-pedaggi-autostrade-2026' },
};
// Abschnitte ohne Vignettenpflicht (oesterreich.gv.at, Stand 01.01.2026, über Suchergebnis gelesen). Nur wenn die Strecke im Land ausschließlich diesen Abschnitt nutzt; im Zweifel bleibt die Vignette stehen.
// near = Punkte, von denen einer passiert wird · beyond = Punkte hinter dem freien Abschnitt · max = Länge in km mit Spielraum · edge = Autobahnen jenseits der Grenze, deren erste Kilometer der grobe Grenzverlauf Österreich zuordnet (höchstens 6 km). A12 Kufstein liegt schon unter der 8-km-Schwelle.
export const AT_FREE_SRC = 'https://www.oesterreich.gv.at/de/themen/mobilitaet/kfz/10/Vignette-und-Maut/streckenbezogene_Ausnahmen-von-der-Vignettenpflicht';
export const AT_FREE = [
  { ref: 'A14', edge: ['A96', 'A13'], max: 25, name: 'A14 Hörbranz–Hohenems', end: 'Hohenems', near: [[47.555, 9.745], [47.425, 9.715]], beyond: [[47.333, 9.625], [47.250, 9.590], [47.155, 9.815]] },
  { ref: 'A1', edge: ['A8'], max: 13.5, name: 'A1 Walserberg–Salzburg Nord', end: 'Salzburg Nord', near: [[47.783, 12.945]], beyond: [[47.872, 13.115]] },
];
const IT_FREE = /^(A2|A19|A29|A90|A91|A57|A51|A52|A3|RA|T)\b|^RA|^T\d/;
const FREE = new Set(['DE', 'NL', 'BE', 'LU', 'LI', 'DK', 'SE', 'FI', 'EE', 'LV', 'LT', 'MC', 'SM', 'VA']); // Pkw: keine allgemeine Autobahnmaut (Brücken/Tunnel separat, hier nicht erfasst)
const VIG = { // pauschale Vignette, nur mit belegtem Preis ein Betrag
  CH: { name: 'Schweiz: Autobahnvignette (Jahresvignette, einzige Variante)', orig: 40, cur: 'CHF', src: 'https://www.bazg.admin.ch/de/schweizer-autobahnvignette-gebuehr-zwei-arten' },
  SI: { name: 'Slowenien: E-Vignette 7 Tage', eur: 16, days: 7, src: 'https://www.adac.de/reise-freizeit/maut-vignette/slowenien/' },
  CZ: { name: 'Tschechien: E-Vignette' }, SK: { name: 'Slowakei: E-Vignette' }, HU: { name: 'Ungarn: E-Vignette' }, RO: { name: 'Rumänien: Rovinieta' }, BG: { name: 'Bulgarien: E-Vignette' },
};
export const CC_NAME = { DE: 'Deutschland', AT: 'Österreich', IT: 'Italien', CH: 'Schweiz', SI: 'Slowenien', FR: 'Frankreich', HR: 'Kroatien', CZ: 'Tschechien', SK: 'Slowakei', HU: 'Ungarn', PL: 'Polen', ES: 'Spanien', PT: 'Portugal', NL: 'Niederlande', BE: 'Belgien', LU: 'Luxemburg', DK: 'Dänemark' };
const refsOf = s => String(s || '').split(/[;,/]/).map(x => x.replace(/\s+/g, '').toUpperCase()).filter(Boolean);
const MOTOR = { AT: /^[AS]\d+$/, IT: /^(A|T|RA)\d+/, CH: /^A\d+$/, SI: /^[AH]\d+$/, FR: /^A\d+/, CZ: /^D\d+$/, SK: /^[DR]\d+$/, HU: /^M\d+$/, HR: /^A\d+/, PL: /^[AS]\d+/, ES: /^(AP|A)-?\d+/, PT: /^A\d+/ };
export const motorwayRef = (cc, ref) => refsOf(ref).find(r => (MOTOR[cc] || /^[AM]\d+$/).test(r)) || null;
const KM = (a, b, c, d) => { const p = Math.PI / 180, x = Math.sin((c - a) * p / 2) ** 2 + Math.cos(a * p) * Math.cos(c * p) * Math.sin((d - b) * p / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };

// steps: [{ref, km}] in Fahrtreihenfolge; prof: routeProfile; ccAt(lat,lon) → Land. Ergebnis: Kilometer je Land und Autobahn
export function roadSegments(steps, prof, ccAt) {
  if (!steps?.length || !prof?.pts?.length || !ccAt) return null;
  const total = steps.reduce((s, x) => s + x.km, 0); if (!(total > 0)) return null;
  const f = prof.km / total, map = new Map(); let km = 0, i = 0, last = null, lastKm = -9;
  for (const s of steps) {
    const end = km + s.km; let k = km;
    while (k < end - 1e-9) {
      const seg = Math.min(2, end - k), pos = (k + seg / 2) * f;
      if (pos - lastKm >= 1 || last == null) { while (i < prof.pts.length - 1 && prof.pts[i].km < pos) i++; last = ccAt(prof.pts[i].lat, prof.pts[i].lon) || last; lastKm = pos; }
      const ref = motorwayRef(last, s.ref), key = `${last || '?'}|${ref || ''}`; map.set(key, (map.get(key) || 0) + seg); k += seg;
    }
    km = end;
  }
  return [...map].map(([key, v]) => { const [cc, ref] = key.split('|'); return { cc, ref: ref || null, km: v }; });
}
const passes = (prof, [la, lo], tol = 2.5) => { let d = 1e9; for (const p of prof.pts) { const x = Math.abs(p.lat - la) > 0.06 ? 9 : KM(p.lat, p.lon, la, lo); if (x < d) d = x; } return d <= tol; };

// Ergebnis: { items:[{key,label,lo,hi,status,src,why,once,cc}], unknown:[…], known } – lo/hi in EUR für die ganze Reise (Hin oder Hin+Rück)
// status: 'model' (Planungs-/Schätzwert), 'user' (Eingabe), 'have' (bereits vorhanden, 0 €), 'unk' (Betrag unbekannt)
export function tollModel({ segments, prof, when, backWhen = null, have = {}, fx = {}, user = null }) {
  if (user) return { source: 'user', items: [{ key: 'user', label: 'Maut/Vignette (deine Angabe für die Reise)', lo: user.eur, hi: user.eur, status: 'user', why: `Eingabe: ${user.orig}` }] };
  if (!segments) return { source: 'none', items: [{ key: 'unk', label: 'Maut/Vignetten', lo: null, hi: null, status: 'unk', why: 'Straßenangaben des Routingdienstes nicht verfügbar – Maut nicht ermittelt' }] };
  const items = [], dirs = backWhen ? 2 : 1, yr = d => +dayIn(new Date(d)).slice(0, 4), y = d => Math.min(2027, Math.max(2026, yr(d))), old = d => yr(d) > 2027 || yr(d) < 2026; // 3.9.1: Kalendertag in Mitteleuropa, nicht nach Gerätezeit
  const byCc = {}; for (const s of segments) { const c = byCc[s.cc] ||= { km: 0, mw: 0, refs: {} }; c.km += s.km; if (s.ref) { c.mw += s.km; c.refs[s.ref] = (c.refs[s.ref] || 0) + s.km; } }
  const south = prof.pts[0].lat > prof.pts[prof.pts.length - 1].lat;
  for (const [cc, c] of Object.entries(byCc)) {
    if (FREE.has(cc) || c.mw < 5) continue;
    const nm = CC_NAME[cc] || cc;
    if (cc === 'AT') {
      let sp = 0;
      for (const s of AT_SPECIAL) {
        if (!(c.refs[s.id] > 0)) continue; const hit = s.at.map(a => passes(prof, a)); if (!hit.some(Boolean)) continue;
        const full = hit.every(Boolean); sp += s.id === 'A13' ? Math.min(35, c.refs.A13) : s.id === 'A10' ? 47 : 15;
        const t = [[when, south], ...(backWhen ? [[backWhen, !south]] : [])].map(([d, S]) => s.only === 'S' && !S ? null : s.eur[y(d)]);
        const paid = t.filter(v => v != null), sum = paid.reduce((a, b) => a + b, 0);
        items.push({ key: 'at-' + s.name, cc, label: `Sondermaut ${s.name}${dirs > 1 ? ' (hin und zurück)' : ''}`, lo: full ? sum : 0, hi: sum, status: 'model', src: ASFU, why: `${ASF}, Einzelfahrt ${paid.map(v => v.toFixed(2).replace('.', ',')).join(' + ')} €${full ? '' : ' – nur Teilstrecke, Obergrenze'}${t.includes(null) ? '; Gegenrichtung wird vom Nachbarland bemautet – Betrag unbekannt' : ''}` });
        if (t.includes(null)) items.push({ key: 'x-' + s.name, cc, label: `${s.name} Gegenrichtung (Nachbarland)`, lo: null, hi: null, status: 'unk', why: 'Betrag nicht hinterlegt' });
      }
      if (c.mw - sp > 8) {
        const free = !have.AT && !sp && AT_FREE.find(f => c.refs[f.ref] > 3 && c.refs[f.ref] <= f.max && Object.entries(c.refs).every(([r, k]) => r === f.ref || (f.edge.includes(r) && k <= 6)) && f.near.some(a => passes(prof, a)) && !f.beyond.some(a => passes(prof, a)));
        items.push(free ? { key: 'vig-AT', cc, once: true, label: `Österreich: ${free.name} ohne Vignettenpflicht`, lo: 0, hi: 0, status: 'model', src: AT_FREE_SRC, why: `gilt nur bis zur Anschlussstelle ${free.end}; bei Weiterfahrt auf der Autobahn ist eine Vignette nötig` } : vignetteAT(when, backWhen, have.AT, y));
      }
    } else if (cc === 'IT') {
      let lo = 0, hi = 0, km = 0; const whys = new Set();
      for (const [ref, k] of Object.entries(c.refs)) { if (IT_FREE.test(ref)) continue; const r = IT_RATES[ref] || IT_RATES['*']; lo += k * r.lo; hi += k * r.hi; km += k; whys.add(`${ref} ≈ ${Math.round(k)} km`); }
      if (km > 3) items.push({ key: 'it', cc, label: `Italien: Autobahnmaut${dirs > 1 ? ' (hin und zurück)' : ''}`, lo: lo * dirs, hi: hi * dirs, status: 'model', src: IT_RATES['*'].src, why: `geschätzt aus befahrenen Kilometern (${[...whys].join(', ')}) × 0,06–0,12 €/km; genauer Betrag nur an der Mautstelle/im Betreiberrechner` });
    } else if (VIG[cc]) {
      const v = VIG[cc];
      if (have[cc]) items.push({ key: 'vig-' + cc, cc, label: v.name, lo: 0, hi: 0, status: 'have', why: 'laut deiner Angabe bereits vorhanden', once: true });
      else {
        const eur = v.eur ?? (v.orig && fx[v.cur] > 0 ? v.orig / fx[v.cur] : null), days = backWhen ? daysBetween(new Date(when), new Date(backWhen)) + 1 : 1, n = v.days ? Math.min(Math.ceil(days / v.days), dirs) : 1;
        items.push({ key: 'vig-' + cc, cc, label: v.name + (n > 1 ? ` × ${n}` : ''), lo: eur == null ? null : eur * n, hi: eur == null ? null : eur * n, status: eur == null ? 'unk' : 'model', src: v.src, why: eur == null ? (v.orig ? `${v.orig} ${v.cur} – kein Wechselkurs verfügbar` : 'Vignette nötig, Preis nicht hinterlegt') : v.orig ? `${v.orig} ${v.cur}, umgerechnet mit 1 EUR = ${String(fx[v.cur]).replace('.', ',')} ${v.cur}` : 'Planungswert', once: true });
      }
    } else items.push({ key: 'unk-' + cc, cc, label: `${nm}: Autobahnmaut (≈ ${Math.round(c.mw * dirs)} km Autobahn)`, lo: null, hi: null, status: 'unk', why: 'möglich bzw. üblich, Betrag nicht hinterlegt' });
  }
  if ((old(when) || backWhen && old(backWhen)) && items.length) items.forEach(x => { if (x.status === 'model') x.why += ' · Preisstand 2026/2027 – für das Reisejahr nicht geprüft'; });
  return { source: 'model', items, checked: TOLL_CHECKED };
}
function vignetteAT(when, backWhen, have, y) {
  const base = { key: 'vig-AT', cc: 'AT', once: true, src: 'https://www.oesterreich.gv.at/de/themen/mobilitaet/kfz/10/Vignette-und-Maut/Vignette-fuer-Fahrzeuge-bis-3%2C5-t' };
  if (have) return { ...base, label: 'Österreich: Vignette', lo: 0, hi: 0, status: 'have', why: 'laut deiner Angabe bereits vorhanden' };
  const p = AT_VIGNETTE[y(when)], q = AT_VIGNETTE[y(backWhen || when)], days = backWhen ? daysBetween(new Date(when), new Date(backWhen)) + 1 : 1; // Vignetten zählen Kalendertage
  const o = backWhen ? [['1-Tages-Vignette × 2', p.d1 + q.d1], ...(days <= 10 ? [['10-Tages-Vignette (deckt Hin- und Rückfahrt)', p.d10]] : [['10-Tages-Vignette × 2', p.d10 + q.d10]]), ['Jahresvignette', p.year]] : [['1-Tages-Vignette', p.d1], ['10-Tages-Vignette', p.d10]];
  const b = o.sort((a, c) => a[1] - c[1])[0];
  return { ...base, label: `Österreich: ${b[0]}`, lo: b[1], hi: b[1], status: 'model', why: `günstigste passende Variante, Preisstand ${y(when)} (${ASF}); weitere: ${o.slice(1).map(x => `${x[0]} ${x[1].toFixed(2).replace('.', ',')} €`).join(', ')}` };
}
