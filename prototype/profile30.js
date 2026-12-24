// ChargeCompare 3.0 – Profil- und Speicherschutz des Prototyps (reine Logik, keine Oberfläche, keine Rechen- oder Preislogik).
// Grundsätze: (1) Produktionsspeicher (cc2.*) wird nie geschrieben, nur auf ausdrücklichen Wunsch gelesen.
// (2) Eigene Daten des Prototyps (cc3t.*) überstehen Updates: unbekannte Felder bleiben erhalten, vor jeder Änderung gibt es eine Rückfall-Sicherung.
// (3) Übernahme aus der Produktion ist einmalig, bestätigt und umkehrbar (Sicherung vorher).
import { ownCar } from '../app/js/core.js';
export const PROD = 'cc2.', PROTO = 'cc3t.', SNAP = 'cc3t.snapshots', LOGKEY = 'cc3t.import', SCHEMA = 1;
const parse = (s, d) => { try { const v = JSON.parse(s); return v ?? d; } catch { return d; } };
const get = (st, k, d) => parse(st.getItem(k), d);
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);

// ---- Lesen (nur Produktion lesen, nie schreiben)
export function readSet(st, prefix) {
  const settings = get(st, prefix + 'settings', null), research = get(st, prefix + 'research', []), journal = get(st, prefix + 'journal', []), last = get(st, prefix + 'last', null);
  return { settings: isObj(settings) ? settings : null, research: Array.isArray(research) ? research : [], journal: Array.isArray(journal) ? journal : [], last };
}
// Benutzerbezogene Produktionsschlüssel (geschützte Version: cc2.u.<id>.*) werden nicht angefasst; nur gemeldet.
export const protectedUsers = st => { const ids = new Set(); for (let i = 0; i < st.length; i++) { const m = /^cc2\.u\.([^.]+)\./.exec(st.key(i) || ''); if (m) ids.add(m[1]); } return ids.size; };

// ---- Zusammenfassung für die Bestätigung (was würde übernommen?)
export function summarize(d) {
  const s = d.settings || {}, car = s.car || {}, profile = s.profile || {}, contracts = s.contracts || {};
  const cnt = o => isObj(o) ? Object.values(o).filter(v => v && (typeof v !== 'object' || Object.keys(v).length)).length : 0;
  return {
    hasSettings: !!d.settings,
    vehicle: car.name && !/^Standardprofil/.test(car.name) ? car.name : car.capacityKWh ? `${String(car.capacityKWh).replace('.', ',')} kWh${car.consumption ? ` · ${String(car.consumption).replace('.', ',')} kWh/100 km` : ''}` : car.name || null,
    cards: Object.values(profile).filter(v => v === true).length,
    contracts: cnt(contracts),
    own: d.research.filter(r => r && r.origin === 'user').length,
    research: d.research.length,
    hist: Array.isArray(s.hist) ? s.hist.length : 0,
    filters: [s.filt, s.comfortReq].filter(isObj).reduce((n, o) => n + Object.values(o).filter(Boolean).length, 0),
    journal: d.journal.length,
    key: !!s.ocmKey,
    // „unberührt“: die App legt beim ersten Start Standardwerte an – das zählt nicht als eigene Einstellung
    untouched: !d.settings || (!ownCar(car) && !cnt(contracts) && !(Array.isArray(s.hist) && s.hist.length) && !d.research.some(r => r && r.origin === 'user') && !d.journal.length),
  };
}
export const isEmpty = sum => !sum.hasSettings && !sum.research && !sum.journal;

// ---- Zusammenführen
const idOf = e => e && (e.id ?? JSON.stringify(e));
export function mergeList(base, add) { const seen = new Set(base.map(idOf)); return [...base, ...add.filter(e => !seen.has(idOf(e)))]; }
export const preserveUnknown = (oldO, newO) => { if (!isObj(oldO) || !isObj(newO)) return newO; for (const k of Object.keys(oldO)) if (!(k in newO)) newO[k] = oldO[k]; return newO; };
function fill(base, add) { // Prototypwerte gewinnen; Fehlendes kommt aus der Produktion
  if (!isObj(base)) return base === undefined ? add : base; const o = { ...base };
  for (const k of Object.keys(add || {})) o[k] = k in o ? (isObj(o[k]) && isObj(add[k]) ? fill(o[k], add[k]) : o[k]) : add[k]; return o;
}
// mode: 'replace' = Produktionswerte gewinnen (Prototyp-Felder, die es dort nicht gibt, bleiben); 'fill' = nur Fehlendes ergänzen
export function planImport(prod, proto, { mode = 'replace', withKey = true, source = 'cc2' } = {}) {
  const ps = prod.settings ? { ...prod.settings } : null; if (ps && !withKey) delete ps.ocmKey;
  let settings = proto.settings;
  if (ps) {
    if (!proto.settings) settings = ps;
    else if (mode === 'replace') { settings = preserveUnknown(proto.settings, { ...ps }); if (!ps.ocmKey && proto.settings.ocmKey) settings.ocmKey = proto.settings.ocmKey; }
    else settings = fill(proto.settings, ps);
    settings = migrate30(settings, source);
  }
  return { settings, research: mergeList(proto.research, prod.research), journal: mergeList(proto.journal, prod.journal) };
}
// Vorbereitung der Migration auf 3.0: Marke mit Schemaversion/Herkunft; Versionsstufen < 3 migriert beim Laden der unveränderte Kern (store.js).
export function migrate30(s, from) { if (!isObj(s)) return s; const o = { ...s }; o.p30 = { schema: SCHEMA, ...(isObj(s.p30) ? s.p30 : {}), ...(from && !s.p30?.from ? { from } : {}) }; return o; }

// ---- Rückfall-Sicherungen (max. 5, keine Dubletten)
export function snapshot(st, label) {
  const cur = { settings: st.getItem(PROTO + 'settings'), research: st.getItem(PROTO + 'research'), journal: st.getItem(PROTO + 'journal') };
  if (!cur.settings && !cur.research && !cur.journal) return false;
  const list = get(st, SNAP, []); const sig = JSON.stringify(cur);
  if (list.length && JSON.stringify(list[0].d) === sig) return false;
  list.unshift({ at: new Date().toISOString(), label, d: cur }); try { st.setItem(SNAP, JSON.stringify(list.slice(0, 5))); return true; } catch { return false; }
}
export const snapshots = st => get(st, SNAP, []).map((x, i) => ({ i, at: x.at, label: x.label, sum: summarize({ settings: parse(x.d.settings, null), research: parse(x.d.research, []) || [], journal: parse(x.d.journal, []) || [] }) }));
export function restore(st, i) {
  const x = get(st, SNAP, [])[i]; if (!x) return false; snapshot(st, 'vor Wiederherstellung');
  for (const k of ['settings', 'research', 'journal']) { if (x.d[k] == null) st.removeItem(PROTO + k); else st.setItem(PROTO + k, x.d[k]); } return true;
}
// Schreibt ausschließlich cc3t.*; verweigert andere Präfixe.
export function applyImport(st, plan, label = 'vor Übernahme aus der Produktion') {
  snapshot(st, label);
  if (plan.settings) st.setItem(PROTO + 'settings', JSON.stringify(plan.settings));
  st.setItem(PROTO + 'research', JSON.stringify(plan.research)); if (plan.journal.length) st.setItem(PROTO + 'journal', JSON.stringify(plan.journal));
  st.setItem(LOGKEY, JSON.stringify({ at: new Date().toISOString(), from: 'cc2', schema: SCHEMA })); return true;
}
export const lastImport = st => get(st, LOGKEY, null);

// ---- Schreibschutz im laufenden Prototyp
// setItem-Hülle: cc2.* nie schreiben/löschen; cc3t.settings behält unbekannte Felder früherer/späterer Stände.
export function installGuard(proto = Storage.prototype, st = localStorage) {
  if (proto.__ccGuard) return; const set = proto.setItem, rem = proto.removeItem; proto.__ccGuard = true;
  proto.setItem = function (k, v) {
    if (this === st && String(k).startsWith(PROD)) { console.warn('[ccx] Schreiben in den Produktionsspeicher blockiert:', k); return; }
    if (this === st && k === PROTO + 'settings') { try { const n = JSON.parse(v), o = JSON.parse(st.getItem(k) || 'null'); if (isObj(n) && isObj(o)) v = JSON.stringify(preserveUnknown(o, n)); } catch { } }
    return set.call(this, k, v);
  };
  proto.removeItem = function (k) { if (this === st && String(k).startsWith(PROD)) { console.warn('[ccx] Löschen im Produktionsspeicher blockiert:', k); return; } return rem.call(this, k); };
}

// ---- Sicherung (Format der Produktivversion „ChargeCompare 2.0“: Einstellungen → Sicherung → Daten exportieren) lesen/schreiben
export const BACKUP_APP = 'ChargeCompare 2.0';
export function parseBackup(text) {
  let j; try { j = JSON.parse(String(text || '').trim()); } catch { throw new Error('Der eingefügte Text ist keine gültige Sicherung.'); }
  if (!isObj(j) || j.app !== BACKUP_APP) throw new Error('Das ist keine ChargeCompare-Sicherung.');
  return { settings: isObj(j.settings) ? j.settings : null, research: Array.isArray(j.research) ? j.research : [], last: null,
    journal: Array.isArray(j.personal?.journal) ? j.personal.journal.filter(e => e && typeof e.id === 'string' && (e.type === 'charge' || e.type === 'note')) : [], exported: j.exported || null };
}
export function exportBackup(st, { withKey = false, withJournal = true } = {}) {
  const s = { ...get(st, PROTO + 'settings', {}) }; if (!withKey) delete s.ocmKey; const journal = get(st, PROTO + 'journal', []);
  const out = { app: BACKUP_APP, exported: new Date().toISOString(), settings: s, research: get(st, PROTO + 'research', []) };
  if (withJournal && journal.length) out.personal = { hinweis: 'PERSÖNLICHE VERLAUFSDATEN – nicht öffentlich weitergeben', journal };
  return JSON.stringify(out, null, 1);
}

// ---- Speicherdiagnose: macht auf dem Gerät sichtbar, in welchem Speicherbereich die App läuft und ob er neu ist
export const META = 'cc3t.meta';
export function touch(st, now = new Date().toISOString()) {
  const m = get(st, META, null) || { born: now, opens: 0 }; m.opens = (m.opens || 0) + 1; m.last = now; try { st.setItem(META, JSON.stringify(m)); } catch { } return m;
}
export const meta = st => get(st, META, null);
