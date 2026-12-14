// 2.7: Freiwilliges persönliches Ladeprotokoll mit Soll-Ist-Vergleich.
import { priceClass } from './core.js';
// Nur lokal (localStorage dieses Geräts), keine Übertragung. Prognosen sind unveränderliche Momentaufnahmen:
// spätere Preisaktualisierungen ändern gespeicherte Einträge nicht.
import { localISO } from './store.js';
import { lsKey } from './config.js';

const KEY = lsKey('journal');
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
const write = l => { try { localStorage.setItem(KEY, JSON.stringify(l)); return true; } catch { return false; } };
const rid = () => 'j' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const r2 = v => Math.round(v * 100) / 100;
const num = (v, lo, hi) => (v === '' || v == null || !Number.isFinite(+v) || +v < lo || +v > hi) ? null : +v;

export const loadJournal = () => read();
export const saveJournal = l => write(l);

// Momentaufnahme einer Empfehlung/Station: alle für den späteren Vergleich nötigen Werte kopiert (keine Referenzen)
export function snapshot({ st, offer: o, cost: k, when, kindLabel, risks = [], feesKnown = true }) {
  const e = {
    id: rid(), type: 'charge', created: localISO(), plannedAt: localISO(when || new Date()),
    station: { id: st.id, name: st.siteName || st.name || st.op || '', op: st.op || '', addr: st.addr || '', lat: st.lat, lon: st.lon },
    forecast: {
      kind: o.kind, kindLabel, label: o.label, payText: o.payText || '', use: o.use || null, status: o.status, pclass: priceClass(o), upTo: !!(o.upTo || o.energyHi != null), source: o.source || '', priceDate: o.updated || o.fetched || null,
      energy: o.energyHi ?? o.energy, currency: 'EUR', session: o.session || 0, minute: o.minute ? { v: o.minute.v, from: o.minute.from || 0, cap: o.minute.cap ?? null } : null,
      kWh: r2(k.bought), minutes: Math.round(k.minutes), energyCost: r2(k.energyCost), timeFee: r2(k.timeFee), total: r2(k.total),
      feesKnown, risks: risks.map(x => x.text),
    },
    actual: null,
  };
  return JSON.parse(JSON.stringify(e));
}
export function addSnapshot(e) { const l = read(); l.unshift(e); return write(l); }

// Ist-Werte; für einen Kostenvergleich genügen kWh und Betrag. Prognose bleibt unverändert.
export function validateActual(a) {
  const kWh = num(a.kWh, 0.1, 300), amount = num(a.amount, 0, 1000);
  if (kWh == null || amount == null) throw new Error('Für den Vergleich werden abgerechnete kWh (0,1–300) und Betrag (0–1000 €) benötigt.');
  return { kWh, amount, minutes: num(a.minutes, 1, 1440), socStart: num(a.socStart, 0, 100), socEnd: num(a.socEnd, 0, 100), fees: num(a.fees, 0, 500), note: String(a.note || '').slice(0, 300), at: localISO() };
}
export function setActual(id, raw) {
  const l = read(), e = l.find(x => x.id === id); if (!e) throw new Error('Eintrag nicht gefunden');
  e.actual = validateActual(raw); write(l); return e;
}
// Reine Störungs-/Zugangsbeobachtung ohne Ladevorgang
export function addObservation({ st = null, place = '', note }) {
  const n = String(note || '').trim().slice(0, 300); if (!n) throw new Error('Bitte eine Beobachtung eingeben.');
  const e = { id: rid(), type: 'note', created: localISO(), station: st ? { id: st.id, name: st.siteName || st.name || st.op || '', op: st.op || '', addr: st.addr || '', lat: st.lat, lon: st.lon } : { name: String(place).slice(0, 80) }, note: n };
  const l = read(); l.unshift(e); write(l); return e;
}
export function removeEntry(id) { write(read().filter(x => x.id !== id)); }
export function clearJournal() { try { localStorage.removeItem(KEY); } catch { } }

// Soll-Ist: Prognose auf die tatsächlich abgerechnete Energie normalisieren.
// Energiepreis skaliert mit kWh; Startgebühr bleibt fix; Zeitpreis wird mit der tatsächlichen Dauer neu berechnet –
// fehlt die Dauer bei einem Tarif mit Zeitpreis, bleibt der Prognosewert und der Vergleich gilt als eingeschränkt.
export function evaluate(e) {
  if (e.type !== 'charge' || !e.actual) return null;
  const f = e.forecast, a = e.actual;
  let timeFee = 0, limited = false, why = [];
  if (f.minute) {
    if (a.minutes != null) { timeFee = Math.max(0, a.minutes - (f.minute.from || 0)) * f.minute.v; if (f.minute.cap != null) timeFee = Math.min(timeFee, f.minute.cap); }
    else { timeFee = f.timeFee; limited = true; why.push('Zeitpreis ohne tatsächliche Ladedauer – Prognosewert übernommen'); }
  }
  if (!f.feesKnown) { limited = true; why.push('Nebenkosten waren in der Prognose nicht gemeldet'); }
  const normalized = a.kWh * f.energy + (f.session || 0) + timeFee;
  const diff = a.amount - normalized;
  return {
    original: f.total, normalized: r2(normalized), actual: r2(a.amount), diff: r2(diff), pct: normalized > 0 ? diff / normalized * 100 : null,
    effective: a.kWh > 0 ? a.amount / a.kWh : null, forecastPerKWh: f.energy, limited, why,
  };
}

// Auswertung je Betreiber + Tarifart und insgesamt; Anzahl immer mit angegeben, keine Scheingenauigkeit bei wenigen Werten.
export function aggregate(list = read()) {
  const rows = list.map(e => ({ e, v: evaluate(e) })).filter(x => x.v);
  const groups = new Map();
  for (const x of rows) { const k = `${x.e.station.op || x.e.station.name}|${x.e.forecast.kindLabel || x.e.forecast.kind}`; (groups.get(k) || groups.set(k, []).get(k)).push(x); }
  const sum = arr => {
    const n = arr.length, pcts = arr.map(x => x.v.pct).filter(v => v != null);
    return { n, diff: r2(arr.reduce((s, x) => s + x.v.diff, 0)), meanPct: pcts.length ? pcts.reduce((s, v) => s + v, 0) / pcts.length : null,
      effective: arr.reduce((s, x) => s + x.e.actual.amount, 0) / arr.reduce((s, x) => s + x.e.actual.kWh, 0), limited: arr.filter(x => x.v.limited).length,
      note: n < 5 ? `nur ${n} Ladevorgang${n === 1 ? '' : 'e'} – keine statistisch belastbare Aussage` : '' };
  };
  return { total: rows.length ? sum(rows) : null, groups: [...groups].map(([k, arr]) => { const [op, kind] = k.split('|'); return { op, kind, ...sum(arr) }; }) };
}
