// Öffnungszeiten (2.6): OSM-opening_hours für die häufigen Formen, ausgewertet in der Ortszeit des Landes,
// mit gesetzlichen Feiertagen je Land, Zeiten über Mitternacht und nächster Öffnung. Alles Unbekannte bleibt unbekannt (Originaltext wird gezeigt).
// Wichtig: Ergebnis ist immer „laut veröffentlichten Öffnungszeiten“ – eine tatsächliche, aktuelle Öffnung bestätigt keine Quelle.

import { TZ_BY_CC, DEFAULT_TZ } from './core.js';
// 2.10: ausgewertet in der Ortszeit des Landes (Sommer-/Winterzeit über IANA-Zeitzone)
const WD = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const WDDE = { Mo: 'Mo', Tu: 'Di', We: 'Mi', Th: 'Do', Fr: 'Fr', Sa: 'Sa', Su: 'So' };
const fmts = new Map();
const fmtOf = tz => { if (!fmts.has(tz)) fmts.set(tz, new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' })); return fmts.get(tz); };
const WDX = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
// Ortszeit-Bestandteile: Wochentag (Mo=0), Minuten seit Mitternacht, Kalenderdatum
export function local(date, tz = DEFAULT_TZ) {
  const p = Object.fromEntries(fmtOf(tz).formatToParts(date).map(x => [x.type, x.value]));
  return { wd: WDX[p.weekday], min: +p.hour * 60 + +p.minute, y: +p.year, m: +p.month, d: +p.day };
}
const ymd = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
function addDays(y, m, d, k) { const t = new Date(Date.UTC(y, m - 1, d + k)); return [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()]; }
const wdOf = (y, m, d) => (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;

// ---------- Feiertage ----------
function easter(y) { // Gauß/anonymer gregorianischer Algorithmus
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3),
    h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
    mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
  return [y, mo, da];
}
const cache = new Map();
// -> Map 'YYYY-MM-DD' -> {name, scope: 'national'|'regional'}
export function holidays(y, cc) {
  const key = y + cc; if (cache.has(key)) return cache.get(key);
  const out = new Map(), E = easter(y), add = (dt, name, scope = 'national') => out.set(ymd(...dt), { name, scope }), e = k => addDays(...E, k);
  if (cc === 'DE') {
    add([y, 1, 1], 'Neujahr'); add(e(-2), 'Karfreitag'); add(e(1), 'Ostermontag'); add([y, 5, 1], 'Tag der Arbeit'); add(e(39), 'Christi Himmelfahrt');
    add(e(50), 'Pfingstmontag'); add([y, 10, 3], 'Tag der Deutschen Einheit'); add([y, 12, 25], '1. Weihnachtstag'); add([y, 12, 26], '2. Weihnachtstag');
    add([y, 1, 6], 'Heilige Drei Könige (BW, BY, ST)', 'regional'); add([y, 3, 8], 'Frauentag (BE, MV)', 'regional'); add(e(60), 'Fronleichnam (BW, BY, HE, NW, RP, SL, teils SN/TH)', 'regional');
    add([y, 8, 15], 'Mariä Himmelfahrt (SL, große Teile BY)', 'regional'); add([y, 9, 20], 'Weltkindertag (TH)', 'regional');
    add([y, 10, 31], 'Reformationstag (BB, HB, HH, MV, NI, SN, ST, SH, TH)', 'regional'); add([y, 11, 1], 'Allerheiligen (BW, BY, NW, RP, SL)', 'regional');
    const n23 = wdOf(y, 11, 23), bb = addDays(y, 11, 23, -(((n23 - 2) + 7) % 7 || 7)); add(bb, 'Buß- und Bettag (SN)', 'regional');
  } else if (cc === 'AT') {
    for (const [m, d, n] of [[1, 1, 'Neujahr'], [1, 6, 'Heilige Drei Könige'], [5, 1, 'Staatsfeiertag'], [8, 15, 'Mariä Himmelfahrt'], [10, 26, 'Nationalfeiertag'], [11, 1, 'Allerheiligen'], [12, 8, 'Mariä Empfängnis'], [12, 25, 'Christtag'], [12, 26, 'Stefanitag']]) add([y, m, d], n);
    add(e(1), 'Ostermontag'); add(e(39), 'Christi Himmelfahrt'); add(e(50), 'Pfingstmontag'); add(e(60), 'Fronleichnam');
  } else if (cc === 'IT') {
    for (const [m, d, n] of [[1, 1, 'Capodanno'], [1, 6, 'Epifania'], [4, 25, 'Festa della Liberazione'], [5, 1, 'Festa del Lavoro'], [6, 2, 'Festa della Repubblica'], [8, 15, 'Ferragosto'], [11, 1, 'Ognissanti'], [12, 8, 'Immacolata'], [12, 25, 'Natale'], [12, 26, 'Santo Stefano']]) add([y, m, d], n);
    add(e(1), 'Pasquetta');
  } else if (cc === 'NL') {
    add([y, 1, 1], 'Nieuwjaarsdag'); add(e(1), 'Tweede Paasdag'); add(e(39), 'Hemelvaartsdag'); add(e(50), 'Tweede Pinksterdag'); add([y, 12, 25], 'Eerste Kerstdag'); add([y, 12, 26], 'Tweede Kerstdag');
    add(wdOf(y, 4, 27) === 6 ? [y, 4, 26] : [y, 4, 27], 'Koningsdag'); add([y, 5, 5], 'Bevrijdingsdag'); add(e(-2), 'Goede Vrijdag', 'regional');
  }
  cache.set(key, out); return out;
}
export const holidayOn = (y, m, d, cc) => (cc ? holidays(y, cc).get(ymd(y, m, d)) : null) || null;

// ---------- Parser ----------
function parseDays(sel) {
  const days = new Set(); let ph = false, sh = false;
  for (const part of sel.replace(/\s*-\s*/g, '-').split(/[,\s]+/)) {
    const p = part.trim(); if (!p) continue;
    if (p === 'PH') { ph = true; continue; }
    if (p === 'SH') { sh = true; continue; }
    const m = p.match(/^(Mo|Tu|We|Th|Fr|Sa|Su)(?:\s*-\s*(Mo|Tu|We|Th|Fr|Sa|Su))?$/);
    if (!m) return null;
    const a = WD.indexOf(m[1]), b = m[2] ? WD.indexOf(m[2]) : a;
    for (let i = a; ; i = (i + 1) % 7) { days.add(i); if (i === b) break; }
  }
  return { days, ph, sh };
}
function parseTimes(s) {
  if (/^(off|closed)$/i.test(s)) return [];
  const out = [];
  for (const part of s.split(',')) {
    const m = part.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*-\s*(\d{1,2})(?::(\d{2}))?\+?$/);
    if (!m) return null;
    const a = +m[1] * 60 + +(m[2] || 0), b = +m[3] * 60 + +(m[4] || 0);
    if (a > 24 * 60 || b > 48 * 60) return null;
    out.push([a, b <= a ? b + 24 * 60 : b]); // über Mitternacht
  }
  return out;
}
// -> { week: Array[7] von Zeitspannen (Mo=0), ph: Zeitspannen an Feiertagen | null (nicht angegeben), sh: Ferienregel vorhanden } oder null
export function parseOH(oh) {
  if (!oh) return null;
  const s = oh.trim();
  if (s === '24/7') return { week: Array.from({ length: 7 }, () => [[0, 1440]]), ph: [[0, 1440]], sh: false, always: true };
  const week = Array.from({ length: 7 }, () => null); let ph = null, sh = false;
  const rules = [];
  for (const r of s.split(/;|\|\|/)) {
    let cur = '';
    for (const part of r.split(',')) {
      if (cur && /\d/.test(cur) && /^\s*(Mo|Tu|We|Th|Fr|Sa|Su|PH|SH)\b/.test(part)) { rules.push(cur); cur = part; }
      else cur = cur ? cur + ',' + part : part;
    }
    if (cur.trim()) rules.push(cur);
  }
  for (const raw of rules) {
    const r = raw.trim().replace(/\s*"[^"]*"\s*$/, '');
    if (!r) continue;
    const m = r.match(/^((?:(?:Mo|Tu|We|Th|Fr|Sa|Su|PH|SH)(?:\s*-\s*(?:Mo|Tu|We|Th|Fr|Sa|Su))?\s*,?\s*)+)\s*(.*)$/);
    let days, times;
    if (m) { days = parseDays(m[1].trim().replace(/,$/, '')); times = parseTimes(m[2].trim() || '00:00-24:00'); }
    else { days = { days: new Set([0, 1, 2, 3, 4, 5, 6]), ph: false, sh: false }; times = parseTimes(r); }
    if (!days || !times) return null;
    if (days.sh) { sh = true; continue; } // Regeln nur für Schulferien: nicht ausgewertet, nur gekennzeichnet
    if (days.ph) ph = times;
    for (const d of days.days) week[d] = times; // spätere Regel überschreibt frühere (OSM-Semantik)
  }
  if (week.every(d => d === null) && ph === null) return null;
  return { week: week.map(d => d || []), ph, sh };
}

const hm = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
// Zugangszeiten aus Stationsmeldungen → OSM-Schreibweise. AFIR liefert { in: [{ d: [0], t: [["07:00","20:00"]] }] } (0 = Montag), OCPI je Tag eine eigene Regel.
// Unvollständige Meldungen (unter drei Wochentagen) belegen nicht, dass an den übrigen Tagen geschlossen ist → null
const WK = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'], HMS = /^([01]?\d|2[0-4]):([0-5]\d)/;
export function ohText(o) {
  const by = WK.map(() => []), put = (d, a, b) => { const x = HMS.exec(a || ''), y = HMS.exec(b || ''); if (!by[d] || !x || !y) return false; let e = `${y[1].padStart(2, '0')}:${y[2]}`; if (e === '23:59' || e === '00:00') e = '24:00'; const t = `${x[1].padStart(2, '0')}:${x[2]}-${e}`; if (!by[d].includes(t)) by[d].push(t); return true; };
  if (typeof o === 'string') {
    const r = o.split(';').map(x => /^\s*(Mo|Tu|We|Th|Fr|Sa|Su) (\S+)-(\S+)\s*$/.exec(x)); if (r.length < 2 || r.some(x => !x)) return o.trim() || null;
    for (const x of r) if (!put(WK.indexOf(x[1]), x[2], x[3])) return null;
  } else if (Array.isArray(o?.in)) { for (const p of o.in) { if (!Array.isArray(p?.t) || p.from || p.to) return null; for (const d of p.d || [0, 1, 2, 3, 4, 5, 6]) for (const t of p.t) if (!put(d, t[0], t[1])) return null; } }
  else return null;
  if (by.filter(x => x.length).length < 3) return null;
  const v = by.map(x => x.sort().join(',')), out = [];
  for (let i = 0; i < 7;) { let j = i; while (j < 6 && v[j + 1] === v[i]) j++; if (v[i]) out.push(`${WK[i]}${j > i ? '-' + WK[j] : ''} ${v[i]}`); i = j + 1; }
  return out.join('; ') === 'Mo-Su 00:00-24:00' ? '24/7' : out.join('; ');
}
// Zeitspannen eines Kalendertags + Hinweis, ob der Tag wegen eines Feiertags unsicher ist
function daySpans(p, y, m, d, cc) {
  const wd = wdOf(y, m, d), h = holidayOn(y, m, d, cc);
  if (h && h.scope === 'national') return p.ph ? { spans: p.ph, h, phRule: true } : { spans: p.week[wd], h, unsure: !p.always };
  if (h) return { spans: p.week[wd], h, unsure: !p.always }; // regionaler Feiertag: gilt evtl. nicht hier – Öffnung ungewiss
  return { spans: p.week[wd] };
}

// Zustand zu einem Zeitpunkt in Ortszeit:
// {known, open, sure, until?, next?, text, holiday?, raw?}  – sure=false: Feiertag ohne passende Angabe → Öffnung unsicher
export function ohState(oh, date = new Date(), { cc = 'DE' } = {}) {
  if (!oh) return { known: false, text: 'Öffnungszeiten unbekannt' };
  const p = parseOH(oh);
  if (!p) return { known: false, raw: oh, text: `Öffnungszeiten nicht auswertbar: „${oh}“` };
  const L = local(date, TZ_BY_CC[cc] || DEFAULT_TZ);
  const today = daySpans(p, L.y, L.m, L.d, cc), prev = daySpans(p, ...addDays(L.y, L.m, L.d, -1), cc);
  const spans = [...today.spans.map(([a, b]) => [a, b]), ...prev.spans.filter(([, b]) => b > 1440).map(([a, b]) => [a - 1440, b - 1440])];
  const hit = spans.find(([a, b]) => L.min >= a && L.min < b);
  const hol = today.h ? ` · ${today.h.name}` : '';
  const unsure = today.unsure ? ' – Feiertag, Öffnung ungewiss' : '';
  const sh = p.sh ? ' (in Schulferien abweichend)' : '';
  const base = { known: !today.unsure, sure: !today.unsure, holiday: today.h?.name || null };
  if (hit) {
    if (hit[1] - hit[0] >= 1440 && hit[0] <= 0) return { ...base, open: true, text: `durchgehend geöffnet${hol}${unsure}${sh}` };
    return { ...base, open: true, until: hit[1], text: `geöffnet bis ${hm(hit[1])}${hol}${unsure}${sh}` };
  }
  // nächste Öffnung: heute später oder an den nächsten 14 Tagen (Feiertage berücksichtigt)
  const later = today.spans.filter(([a]) => a > L.min).sort((x, y) => x[0] - y[0])[0];
  if (later) return { ...base, open: false, next: `heute ${hm(later[0])}`, text: `geschlossen · öffnet ${hm(later[0])}${hol}${unsure}${sh}` };
  for (let k = 1; k <= 14; k++) {
    const [y, m, d] = addDays(L.y, L.m, L.d, k), ds = daySpans(p, y, m, d, cc), sp = [...ds.spans].sort((a, b) => a[0] - b[0])[0];
    if (sp) {
      const label = k === 1 ? 'morgen' : `${WDDE[WD[wdOf(y, m, d)]]} ${String(d).padStart(2, '0')}.${String(m).padStart(2, '0')}.`;
      return { ...base, open: false, next: `${label} ${hm(sp[0])}`, text: `geschlossen · öffnet ${label} ${hm(sp[0])}${ds.unsure ? ' (Feiertag, ungewiss)' : ''}${hol}${unsure}${sh}` };
    }
  }
  return { ...base, open: false, text: `geschlossen${hol}${unsure}${sh}` };
}
