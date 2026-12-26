import { lsKey } from './config.js';
// Persistenz (localStorage) + KI-Rechercheworkflow (Prompt erzeugen, Antwort validiert übernehmen)
import { CAR_DEFAULTS, ownCar } from './core.js';

const K = { settings: lsKey('settings'), research: lsKey('research'), last: lsKey('last'), log: lsKey('log') };
const read = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

export const PROFILE_DEFAULTS = { tesla: true, visa: true, mastercard: true, girocard: true, maestro: true, applepay: true, googlepay: false, paypal: false, apps: true, rfid: false };
// 2.9: persönliche historische Vergleichswerte nur noch lokal (Einstellungen), keine öffentlichen Standardwerte

// 3.2/3.4.7: Übernahme gespeicherter Werte aus den anderen Speicherbereichen derselben Adresse (Praxisfehler 25.12.2026: Werte blieben liegen,
// sobald ein Bereich schon als übernommen markiert war oder irgendeinen eigenen Wert hatte). Einmal je Gerät (adopted.voll), feldweise:
// eigene Werte gewinnen immer, Standardwerte einer Quelle ersetzen nie etwas, Quellen werden nur gelesen, nichts wird gelöscht.
const has = o => !!o && typeof o === 'object' && Object.keys(o).length > 0;
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const DEF = { corridorKm: 5, toll: '', autoMap: true, comfortM: 500, tariffMode: 'all', ocmKey: '', comfortReq: { t: false, f: false, s: false }, comfortStrict: false, gps: { onStart: false, follow: false }, filt: { sc: false, term: false, grey: false },
  profile: { ...PROFILE_DEFAULTS, customerSites: false }, pref: { st: '', nets: '', avoid: '' }, trip: { alt: true, saved: true, via: '', other: 0, vig: { AT: false, CH: false, SI: false } }, rt: { soc: 80, destKm: 0, dest: 'unk' } };
const CAR_DEF = { ...CAR_DEFAULTS, massKg: 1900, regenPct: 60, optMode: 'balanced' };
const VEHICLE = ['name', 'capacityKWh', 'dcMaxKw', 'acMaxKw', 'consumption', 'consHi', 'lossPct', 'lossDcPct', 'lossAcPct', 'maxChargePct', 'massKg', 'regenPct', 'precondKWh'];
const JOURNEY = ['car.socPct', 'car.socAt', 'car.tempC', 'car.tempAuto', 'car.wxPct', 'rt.on', 'rt.when', 'trip.consBase']; // gehört zur einzelnen Fahrt
const unset = (v, d) => v == null || v === '' || (d === undefined ? v === false : v === d || (typeof d === 'number' && +v === d));
const carUnset = (k, v) => k === 'name' ? !v || /^Standardprofil|^Tesla Model 3 SR \(LFP/.test(v) : unset(v, CAR_DEF[k]);
// frühere Standardwerte je Stand umstellen (wie beim Laden), damit sie nicht als eigene Werte gelten
function upgrade(s) {
  const v = s.v || 1, c = s.car && { ...s.car };
  if (c && v < 2 && c.reservePct === 15) c.reservePct = 20;
  if (c && v < 3 && (c.lossPct === 0 || c.lossPct === '0')) c.lossPct = null;
  if (c && v < 4 && +c.minStopPct === 10) c.minStopPct = 15;
  return { ...s, ...(c ? { car: c } : {}), v: 4 };
}
const ident = x => x && (x.id ?? (x.label != null ? 'l:' + x.label : x.lat != null ? `${(+x.lat).toFixed(3)},${(+x.lon).toFixed(3)}` : JSON.stringify(x)));
const union = (a, b) => { const seen = new Set(a.map(ident)); return [...a, ...b.filter(x => !seen.has(ident(x)))]; };
function merge(o, s, def, path, gain) {
  for (const [k, v] of Object.entries(s)) {
    const p = path + k; if (v == null || JOURNEY.includes(p) || ['v', 'adopted', 'car'].includes(p)) continue;
    const d = def?.[k], cur = o[k];
    if (Array.isArray(v)) { const l = union(Array.isArray(cur) ? cur : [], v); if (l.length > (cur?.length || 0)) { o[k] = l; gain.push(p); } }
    else if (isObj(v)) { const n = isObj(cur) ? { ...cur } : {}; const before = gain.length; merge(n, v, d, p + '.', gain); if (gain.length > before) o[k] = n; }
    else if (!unset(v, d) && (cur === undefined || unset(cur, d))) { o[k] = v; gain.push(p); }
  }
}
function mergeCar(o, s, gain) {
  if (!has(s)) return;
  const ownVehicle = c => ['name', 'capacityKWh', 'consumption', 'dcMaxKw'].some(k => !carUnset(k, c?.[k]));
  const other = ownVehicle(o) && s.capacityKWh != null && o.capacityKWh != null && !carUnset('capacityKWh', o.capacityKWh) && +s.capacityKWh !== +o.capacityKWh; // zwei Fahrzeuge nie mischen
  for (const [k, v] of Object.entries(s)) {
    if (JOURNEY.includes('car.' + k) || (other && VEHICLE.includes(k))) continue;
    if (!carUnset(k, v) && carUnset(k, o[k])) { o[k] = v; gain.push('car.' + k); }
  }
}
export function adoptSettings(st = localStorage, key = lsKey) {
  const own = key(''); if (own.startsWith('cc2.u.')) return null; // geschützte Benutzerbereiche übernehmen nichts Fremdes
  // Produktivversion: Stand vor dem Umstieg einmalig sichern (cc2.vor34)
  const prod = own === 'cc2.';
  if (prod) try { const old = st.getItem(key('settings')); if (old && !st.getItem(key('vor34'))) st.setItem(key('vor34'), old); } catch { }
  const get = (k, d) => { try { return JSON.parse(st.getItem(k)) ?? d; } catch { return d; } };
  const T = get(key('settings'), null); if (T?.adopted?.voll) return null;
  const src = (prod ? ['cc4t.settings', 'cc2.vor34', 'cc3t.settings'] : ['cc3t.settings', 'cc2.settings', 'cc2.vor34'])
    .map(k => ({ p: k.replace(/settings$/, ''), s: get(k, null) })).filter(x => has(x.s)).map(x => ({ p: x.p, s: upgrade(x.s) }));
  const lists = ['research', 'journal'].map(k => {
    const cur = get(key(k), []), all = (prod ? ['cc4t.', 'cc3t.'] : ['cc3t.', 'cc2.']).reduce((l, p) => union(l, [].concat(get(p + k, []))), Array.isArray(cur) ? cur : []);
    return [k, all, all.length > (cur?.length || 0)];
  }).filter(x => x[2]);
  if (!src.length && !lists.length) return null;
  const o = T ? upgrade(T) : { v: 4 }, car = { ...(o.car || {}) }, gain = []; let from = null, carTaken = false;
  for (const x of src) {
    const n = gain.length, { car: c, ...rest } = x.s;
    mergeCar(car, c, gain); if (gain.slice(n).some(g => g.startsWith('car.'))) carTaken = true;
    merge(o, rest, DEF, '', gain); if (gain.length > n) from ??= x.p;
  }
  const changed = gain.length > 0 || lists.length > 0;
  if (!T && !changed) return null;
  if (has(car)) o.car = car;
  if (o.car && !ownCar(T?.car)) Object.assign(o.car, { socPct: null, socAt: null, tempC: null, tempAuto: true });
  if (!T) o.rt = { ...(o.rt || {}), on: false, when: '' };
  from ??= src[0]?.p || (prod ? 'cc4t.' : 'cc3t.');
  o.adopted = { at: new Date().toISOString(), from, voll: 1 };
  try {
    if (T && changed) st.setItem(key(st.getItem(key('vorUebernahme')) ? 'vorUebernahme2' : 'vorUebernahme'), JSON.stringify(T));
    st.setItem(key('settings'), JSON.stringify(o)); for (const [k, l] of lists) st.setItem(key(k), JSON.stringify(l));
  } catch { return null; }
  return changed ? { from, car: carTaken } : null;
}
const SOC_MAX_AGE = 3 * 36e5; // älterer Akkustand gilt nicht mehr als „jetzt“
export function loadSettings() {
  const s = read(K.settings, {});
  // Migration 2.1: alte Standardreserve 15 % -> neue Standardreserve 20 % (individuelle Werte bleiben)
  if ((s.v || 1) < 2) { if (s.car && s.car.reservePct === 15) s.car.reservePct = 20; s.v = 2; write(K.settings, s); }
  // Migration 2.14: früherer Standard „Ladeverluste 0 %“ → neue getrennte Annahmen (DC 6 %, AC 10 %); eigene Werte ≠ 0 bleiben
  if ((s.v || 1) < 3) { if (s.car && (s.car.lossPct === 0 || s.car.lossPct === '0')) s.car.lossPct = null; s.v = 3; write(K.settings, s); }
  // 3.2: früherer Standard „mindestens 10 % am Ladestopp“ → 15 % (andere Werte bleiben)
  if ((s.v || 1) < 4) { if (s.car && +s.car.minStopPct === 10) s.car.minStopPct = 15; s.v = 4; write(K.settings, s); }
  if (s.car && s.car.socPct != null && !(Date.now() - s.car.socAt < SOC_MAX_AGE)) s.car.socPct = null;
  return { v: 4, adopted: s.adopted, pref: { st: '', nets: '', avoid: '', shops: '', food: '', ...(s.pref || {}), fav: Array.isArray(s.pref?.fav) ? s.pref.fav : [] }, trip: { ...(s.trip || {}) }, rt: s.rt || { on: false, when: '', soc: 80, destKm: 0 }, car: { ...CAR_DEFAULTS, ...(s.car || {}) }, profile: { ...PROFILE_DEFAULTS, ...(s.profile || {}) }, ocmKey: s.ocmKey || '', fx: s.fx || {}, corridorKm: s.corridorKm ?? 5, toll: s.toll || '', autoMap: s.autoMap ?? true, comfortM: [100, 250, 500, 1000].includes(s.comfortM) ? s.comfortM : 500, comfortReq: { t: false, f: false, s: false, ...(s.comfortReq || {}) }, comfortStrict: s.comfortStrict ?? Object.values(s.comfortReq || {}).some(Boolean) /* vor 3.6 blendeten diese Schalter andere Stationen aus – die bisherige Wahl gilt weiter */, siteNotes: Array.isArray(s.siteNotes) ? s.siteNotes.filter(n => Number.isFinite(n?.lat) && Number.isFinite(n?.lon) && typeof n.oh === 'string') : [], ratings: { ...(s.ratings || {}) }, gps: { onStart: false, follow: false, ...(s.gps || {}) }, filt: { sc: false, term: false, ...(s.filt || {}) }, hist: Array.isArray(s.hist) ? s.hist.filter(h => h && typeof h.label === 'string' && Number.isFinite(+h.energy)).slice(0, 20) : [], contracts: { ...(s.contracts || {}) }, tariffMode: ['all', 'mine', 'adhoc'].includes(s.tariffMode) ? s.tariffMode : 'all' };
}
// Der OCM-Schlüssel wird nur über den Einstellungsdialog geändert (setKey). Jede andere Speicherung übernimmt den
// gespeicherten Schlüssel – ein zweites, älteres App-Fenster kann ihn so nicht mehr mit seinem alten Stand löschen.
export function saveSettings(s, { setKey = false } = {}) {
  const cur = read(K.settings, {});
  if (!setKey) s.ocmKey = cur.ocmKey || ''; // gespeicherter Stand gewinnt immer
  const ok = write(K.settings, { ...cur, ...s }); // Felder, die dieser Stand nicht kennt, bleiben erhalten
  return ok && (!setKey || read(K.settings, {}).ocmKey === s.ocmKey);
}
// Speicherumgebung erkennen und verständlich beschreiben (iOS: Home-Bildschirm-App und Safari-Tab speichern getrennt).
export async function storageInfo() {
  const standalone = !!(navigator.standalone || window.matchMedia?.('(display-mode: standalone)').matches);
  let persisted = null, writable = true;
  try { localStorage.setItem(lsKey('probe'), '1'); localStorage.removeItem(lsKey('probe')); } catch { writable = false; }
  try { persisted = await navigator.storage?.persist?.() ?? null; } catch { }
  return { standalone, persisted, writable };
}

export const loadResearch = () => read(K.research, []);
export const saveResearch = list => write(K.research, list);
export const loadLast = () => read(K.last, null);
export const saveLast = v => write(K.last, v);

// Lokale Zeit mit Offset, z. B. 2026-12-12T14:05:00+01:00
export function localISO(d = new Date()) {
  const off = -d.getTimezoneOffset(), sg = off >= 0 ? '+' : '-', p = n => String(Math.floor(Math.abs(n))).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}${sg}${p(off / 60)}:${p(off % 60)}`;
}

const METHODS = ['card', 'applepay', 'girocard', 'qr', 'app', 'rfid', 'contract', 'tesla', 'terminal-cc', 'terminal-giro', 'contactless', 'online-cc', 'googlepay', 'paypal', 'app-noreg'];
const CURRENCIES = /^[A-Z]{3}$/;

// Validiert einen Recherche-Eintrag. Liefert {ok, entry|error}
export function validateEntry(raw, origin) {
  const e = { ...raw };
  const err = m => ({ ok: false, error: `${e.operator || e.stationName || 'Eintrag'}: ${m}` });
  if (!e.operator && !e.stationId) return err('operator oder stationId fehlt');
  if (typeof e.energy !== 'number' || !(e.energy >= 0 && e.energy < 5)) return err('energy (Preis je kWh) fehlt oder unplausibel');
  e.currency = (e.currency || 'EUR').toUpperCase();
  if (!CURRENCIES.test(e.currency)) return err('currency ungültig');
  if (!e.source || !e.source.url || !/^https?:\/\//.test(e.source.url)) { if (origin !== 'user') return err('source.url fehlt – ohne Quelle keine Übernahme'); }
  if (e.country && e.country !== '*' && !/^[A-Z]{2}$/.test(e.country)) return err('country muss ISO-2 sein');
  if (!e.stationId && (!e.country || e.country === '*')) return err('Betreibertarif braucht ein Land (Geltungsbereich)');
  if (e.payment && (!Array.isArray(e.payment) || e.payment.some(m => !METHODS.includes(m)))) return err(`payment nur aus ${METHODS.join(', ')}`);
  const KINDS = ['adhoc', 'tesla', 'tesla-adhoc', 'contract', 'operator', 'app', 'roaming', 'promo', 'average'];
  if (e.kind && !KINDS.includes(e.kind)) return err(`kind muss einer von ${KINDS.join(', ')} sein`);
  if (e.preauth != null && !(typeof e.preauth === 'number' && e.preauth >= 0 && e.preauth < 1000)) return err('preauth muss ein Betrag in EUR sein');
  if (e.payUrl && !/^https:\/\//.test(e.payUrl)) return err('payUrl muss mit https:// beginnen');
  if (e.current && !['dc', 'ac', '*'].includes(e.current)) return err('current muss dc, ac oder * sein');
  if (e.minute && typeof e.minute.v !== 'number') return err('minute.v fehlt');
  const checked = e.checked ? new Date(e.checked) : null;
  if (!checked || isNaN(checked)) return err('checked (Prüfdatum ISO) fehlt');
  if (checked > new Date(Date.now() + 864e5)) return err('checked liegt in der Zukunft');
  e.confidence = e.confidence === 'bestaetigt' ? 'bestaetigt' : 'hinweis';
  if (e.upTo) e.confidence = 'hinweis';
  if (!e.match && e.operator) e.match = e.operator.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  try { new RegExp(e.match || '.', 'i'); } catch { return err('match ist kein gültiges Muster'); }
  e.origin = origin; e.importedAt = localISO();
  e.id = e.id || `${origin}-${(e.operator || e.stationId).toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${e.country || 'x'}-${e.current || 'x'}-${e.kind || 'adhoc'}-${e.minKw || 0}-${e.maxKw || 'max'}`;
  return { ok: true, entry: e };
}

// Text (z. B. KI-Antwort mit Fließtext) -> JSON-Array herauslösen
export function extractJSON(text) {
  const t = String(text || '').trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fence ? fence[1] : t.slice(Math.min(...['[', '{'].map(c => t.indexOf(c)).filter(i => i >= 0)));
  const j = JSON.parse(body);
  return Array.isArray(j) ? j : (j.tariffs || j.entries || [j]);
}

export function importResearch(text, origin = 'ai') {
  let arr; try { arr = extractJSON(text); } catch (e) { return { added: 0, errors: [`Kein gültiges JSON: ${e.message}`] }; }
  const list = loadResearch(); const errors = []; let added = 0, replaced = 0;
  for (const raw of arr) {
    const v = validateEntry(raw, origin);
    if (!v.ok) { errors.push(v.error); continue; }
    const i = list.findIndex(x => x.id === v.entry.id);
    if (i >= 0) { list[i] = v.entry; replaced++; } else { list.push(v.entry); added++; }
  }
  saveResearch(list);
  return { added, replaced, errors, total: list.length };
}

export function addUserPrice(st, { energy, currency = 'EUR', kind, payment, note, window, scope = 'station', current = 'dc', days = null, validUntil = null }) {
  if (scope === 'operator' && st.op && st.cc) {
    const op = { operator: st.op, match: st.op.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), country: st.cc, current, energy, currency, kind, payment, note, window: window || null, checked: localISO(), confidence: 'bestaetigt', source: { title: 'Selbst abgelesen, Betreibertarif (Säule/App)' } };
    const v = validateEntry(op, 'user'); if (!v.ok) return v;
    v.entry.id = `user-op-${st.op}-${st.cc}-${current}-${kind}`;
    const list = loadResearch().filter(x => x.id !== v.entry.id); list.push(v.entry); saveResearch(list); return v;
  }
  const e = { stationId: st.id, stationName: st.name || st.op, lat: st.lat, lon: st.lon, operator: st.op, energy, currency, kind, payment, note, window: window || null, days: days && days.length && days.length < 7 ? days : null, validUntil: validUntil || null, checked: localISO(), confidence: 'bestaetigt', source: { title: kind === 'tesla' ? 'Tesla-App/Fahrzeug (eigene Ablesung)' : kind === 'tesla-adhoc' ? 'Tesla-Fremdfahrertarif (eigene Ablesung)' : 'Eigene Ablesung (Säule/App)' } };
  const v = validateEntry(e, 'user');
  if (!v.ok) return v;
  v.entry.id = `user-${st.id}-${kind}${window ? '-' + window.from : ''}${e.days ? '-d' + e.days.join('') : ''}`;
  const list = loadResearch().filter(x => x.id !== v.entry.id); list.push(v.entry); saveResearch(list);
  return v;
}

export function removeResearch(id) { saveResearch(loadResearch().filter(x => x.id !== id)); }

// Prompt für eine externe KI (Claude, ChatGPT …) mit Websuche
export function researchPrompt({ place, operators, date }) {
  const ops = operators.map(o => `- ${o.op} (${o.cc || 'Land?'}, ${o.cur.toUpperCase()}, bis ${o.kw} kW, z. B. ${o.addr})`).join('\n');
  return `Recherchiere mit Websuche die AKTUELLEN Ladepreise (Stand ${date}) für diese Ladestationsbetreiber im Raum ${place}:
${ops}

Regeln:
1. Nur Preise mit Quelle (URL). Bevorzugt offizielle Betreiberseite oder amtliche Plattform (AFIR, E-Control, PUN). Keine Schätzungen.
2. Gesucht ist der Ad-hoc-Preis OHNE Vertrag/Registrierung (Karte/QR). Weitere Tarife nur zusätzlich mit kind: "operator" (Direkttarif mit Betreiberkonto), "app" (App/Mitgliedschaft), "roaming" (Karte/App eines Fremdanbieters), "promo" (Aktion, mit validUntil), "average" (Durchschnittswert – wird nie als Ladepunktpreis verwendet). Voraussetzungen in "requires", Kartenreservierung in "preauth" (EUR), offizielle Bezahlseite in "payUrl", Zeitfenster in "window" {"from":"HH:MM","to":"HH:MM"}.
3. Geltungsbereich eindeutig: gilt der Preis landesweit für alle Säulen des Betreibers (dann country setzen) oder nur für einen Standort? Unklar => weglassen.
4. "bis zu"-Angaben mit "upTo": true kennzeichnen. Nur offizielle, eindeutige Angaben mit "confidence": "bestaetigt", sonst "hinweis".
5. Zahlungsweg nur angeben, wenn belegt (payment aus: terminal-cc = Kredit-/Debitkarte am Terminal, terminal-giro = girocard am Terminal, contactless, qr = QR-Code + Browser, online-cc, applepay, googlepay, paypal, app-noreg, app, rfid, tesla; card = Karte, Form unbelegt). Ad-hoc ist NICHT automatisch Kartenterminal.
6. Originalwährung beibehalten (currency).

Antworte NUR mit einem JSON-Array in diesem Format:
[{"operator":"IONITY","match":"ionity","country":"AT","current":"dc","minKw":50,"kind":"adhoc","energy":0.75,"currency":"EUR","minute":null,"session":0,"upTo":false,"payment":["card","applepay","qr"],"paymentText":"Kartenterminal/kontaktlos","source":{"title":"IONITY Preise","url":"https://..."},"sourceDate":"2026-07-01","checked":"${date}","confidence":"bestaetigt","note":""}]`;
}

// Sicherung ohne API-Schlüssel (nur auf ausdrücklichen Wunsch mit Schlüssel). 2.7: persönliches Ladeprotokoll
// optional und ausdrücklich als persönliche Verlaufsdaten gekennzeichnet.
export function exportAll({ withKey = false, withJournal = true } = {}) {
  const st = { ...read(K.settings, {}) }; if (!withKey) delete st.ocmKey;
  const out = { app: 'ChargeCompare 2.0', exported: localISO(), settings: st, research: loadResearch() };
  const j = read(lsKey('journal'), []);
  if (withJournal && j.length) out.personal = { hinweis: 'PERSÖNLICHE VERLAUFSDATEN (Ladeprotokoll mit Orten, Zeiten, Beträgen) – nicht öffentlich weitergeben', journal: j };
  return JSON.stringify(out, null, 1);
}
export function importAll(text) {
  const j = JSON.parse(text);
  if (j.app !== 'ChargeCompare 2.0') throw new Error('Keine ChargeCompare-Sicherung');
  const keep = read(K.settings, {}).ocmKey; const ns = { ...(j.settings || {}) };
  if (!ns.ocmKey && keep) ns.ocmKey = keep; // vorhandenen Schlüssel nicht durch Sicherung ohne Schlüssel löschen
  write(K.settings, ns); saveResearch(j.research || []);
  if (Array.isArray(j.personal?.journal)) {
    // zusammenführen statt überschreiben (gleiche id = bereits vorhanden)
    const cur = read(lsKey('journal'), []), ids = new Set(cur.map(e => e.id));
    const add = j.personal.journal.filter(e => e && typeof e.id === 'string' && (e.type === 'charge' || e.type === 'note') && !ids.has(e.id));
    write(lsKey('journal'), [...cur, ...add].sort((a, b) => String(b.created).localeCompare(String(a.created))));
  }
}
