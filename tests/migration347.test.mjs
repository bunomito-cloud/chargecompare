// 3.4.7 Praxisfehler vom 25.12.2026: Nach dem Umstieg waren Einstellungen da, individuell gespeicherte Werte aus dem alten Stand fehlten. Alle Werte sind synthetisch.
import test from 'node:test'; import assert from 'node:assert/strict';
class Mem { constructor(o = {}) { this.m = new Map(Object.entries(o)); this.w = []; } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.w.push(k); this.m.set(k, String(v)); } removeItem(k) { this.w.push('-' + k); this.m.delete(k); } key(i) { return [...this.m.keys()][i] ?? null; } get length() { return this.m.size; } }
globalThis.localStorage = new Mem();
const M = await import('../app/js/store.js'), { adoptSettings, loadSettings, saveSettings } = M, { CAR_DEFAULTS } = await import('../app/js/core.js'), J = JSON.stringify, P = n => 'cc2.' + n, T4 = n => 'cc4t.' + n, get = (st, k) => JSON.parse(st.getItem(k)), car = o => ({ ...CAR_DEFAULTS, ...o });
const FAV = [{ name: 'Testlader A', lat: 50.1, lon: 9.1 }, { name: 'Testlader B', lat: 51.2, lon: 10.2 }];
// Vollständiger alter Stand: jeder Wert weicht vom Standard ab
const ALT = { v: 4, ocmKey: 'proxy-injected', corridorKm: 8, toll: '12,50', autoMap: false, comfortM: 250, tariffMode: 'mine', comfortReq: { t: true, f: false, s: true }, gps: { onStart: true, follow: true }, filt: { sc: true, term: true, grey: true }, profile: { visa: false, paypal: true, rfid: true, customerSites: true }, contracts: { anbieterA: 'planA' }, fx: { CHF: 1.05 }, hist: [{ label: 'Vergleich A', energy: 0.41, match: 'a' }], pref: { st: 'Testlader', nets: 'Netz A', avoid: 'Netz B', fav: FAV }, trip: { alt: false, saved: false, via: 'Teststadt', other: 7, vig: { AT: true, CH: false, SI: true } }, rt: { on: false, when: '', soc: 70, dest: 'yes', kw: 11, park: 300, idlePct: 1.5 },
  car: { name: 'Testwagen', capacityKWh: 71, dcMaxKw: 190, acMaxKw: 7.4, consumption: 18.3, consHi: 22, reservePct: 27, comfortPct: 25, energyKWh: 35, lossPct: null, lossDcPct: 5, lossAcPct: 12, precondKWh: 2, minKw: 100, current: 'any', radiusKm: 22, targetPct: 35, minStopPct: 18, maxChargePct: 85, massKg: 2100, regenPct: 55, optMode: 'price', timeEurH: 15, pauseEveryMin: 120, pauseMin: 25, homePrice: 0.31, destPrice: 0.45 } };
const OHNE = new Set(['v', 'rt.on', 'rt.when', 'trip.vig.CH', 'comfortReq.f']); // letzte zwei: false = Standard
const flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) => v && typeof v === 'object' && !Array.isArray(v) ? flat(v, p + k + '.') : [[p + k, v]]);
const fehlt = s => { const m = new Map(flat(s).map(([k, v]) => [k, J(v)])); return flat(ALT).filter(([k, v]) => v !== null && !OHNE.has(k) && m.get(k) !== J(v)).map(([k]) => k); };
const std = () => ({ v: 4, ...JSON.parse(J(loadSettings())), car: car({}) });

test('Praxisfehler: Produktion mit einer einzigen eigenen Angabe übernimmt trotzdem alle übrigen Werte', () => {
  const s = std(); s.car.reservePct = 24; const st = new Mem({ 'cc2.settings': J(s), 'cc4t.settings': J(ALT) }); adoptSettings(st, P);
  assert.deepEqual(fehlt(get(st, 'cc2.settings')), ['car.reservePct'], 'nur die eigene Reserve bleibt abweichend'); assert.equal(get(st, 'cc2.settings').car.reservePct, 24);
});
test('Praxisfehler: bereits umgestiegene Geräte (Vermerk vorhanden) werden einmalig vervollständigt, danach nie wieder', () => {
  const s = { ...std(), adopted: { at: '2026-12-24T16:00:00Z', from: 'cc3t.' } }, st = new Mem({ 'cc2.settings': J(s), 'cc4t.settings': J(ALT) }); assert.ok(adoptSettings(st, P)); assert.deepEqual(fehlt(get(st, 'cc2.settings')), []);
  const n = get(st, 'cc2.settings'); n.car.consumption = CAR_DEFAULTS.consumption; n.pref.fav = []; st.setItem('cc2.settings', J(n)); assert.equal(adoptSettings(st, P), null); assert.equal(get(st, 'cc2.settings').car.consumption, CAR_DEFAULTS.consumption, 'bewusste Rückkehr zum Standard bleibt'); assert.deepEqual(get(st, 'cc2.settings').pref.fav, []);
});
test('Jeder Speicherbereich als alte Quelle, iPhone und Tesla (gleicher Speicher der Adresse): vollständig, Quellen byte-identisch, nichts gelöscht', () => {
  for (const [key, quellen] of [[P, ['cc2.vor34', 'cc4t.settings', 'cc3t.settings']], [T4, ['cc3t.settings', 'cc2.settings', 'cc2.vor34']]]) for (const q of quellen) for (const ziel of [null, std()]) {
    const src = { [q]: J(ALT) }, st = new Mem({ ...src, ...(ziel ? { [key('settings')]: J(ziel) } : {}) }); adoptSettings(st, key); assert.deepEqual(fehlt(get(st, key('settings'))), [], `${q} → ${key('')}${ziel ? 'vorhanden' : 'leer'}`); assert.equal(st.getItem(q), src[q]); assert.ok(!st.w.some(k => k[0] === '-'), 'nichts gelöscht'); assert.ok(st.w.every(k => k.startsWith(key(''))), 'nur eigener Bereich beschrieben');
  }
});
test('Eigene neue Werte gewinnen immer; ein anderes Fahrzeug wird nicht vermischt; der Stand vorher bleibt gesichert', () => {
  const s = std(); Object.assign(s.car, { capacityKWh: 60, consumption: 16.5 }); s.corridorKm = 12; s.profile.googlepay = true; s.pref.fav = [{ name: 'Neu', lat: 48, lon: 11 }]; const vorher = J(s), st = new Mem({ 'cc2.settings': vorher, 'cc4t.settings': J(ALT) }); adoptSettings(st, P); const n = get(st, 'cc2.settings');
  assert.equal(n.car.capacityKWh, 60); assert.equal(n.car.consumption, 16.5); assert.equal(n.car.dcMaxKw, CAR_DEFAULTS.dcMaxKw, 'keine Mischung zweier Fahrzeuge'); assert.equal(n.corridorKm, 12); assert.equal(n.profile.googlepay, true); assert.equal(n.profile.visa, false); assert.equal(n.car.reservePct, 27, 'Reserve ergänzt'); assert.equal(n.pref.fav.length, 3); assert.equal(st.getItem('cc2.vorUebernahme'), vorher);
  const st2 = new Mem({ 'cc2.settings': vorher, 'cc4t.settings': J(ALT), 'cc2.vorUebernahme': 'ALT' }); adoptSettings(st2, P); assert.equal(st2.getItem('cc2.vorUebernahme'), 'ALT', 'frühere Sicherung nicht überschrieben'); assert.ok([...st2.m.values()].filter(v => v.includes('16.5')).length >= 2);
});
test('Standardwerte einer Quelle ersetzen nie etwas; Akkustand und Temperatur bleiben bei der Fahrt; Listen werden vereinigt', () => {
  const st = new Mem({ 'cc2.settings': J(ALT), 'cc4t.settings': J(std()), 'cc4t.journal': J([{ id: 'a' }, { id: 'b' }]), 'cc2.journal': J([{ id: 'a', eigen: 1 }]) }); adoptSettings(st, P); assert.deepEqual(fehlt(get(st, 'cc2.settings')), []); assert.deepEqual(get(st, 'cc2.journal'), [{ id: 'a', eigen: 1 }, { id: 'b' }]);
  const s2 = new Mem({ 'cc4t.settings': J({ ...ALT, car: { ...ALT.car, socPct: 44, socAt: 1, tempC: -3 } }) }); adoptSettings(s2, P); assert.equal(get(s2, 'cc2.settings').car.socPct ?? null, null); assert.equal(get(s2, 'cc2.settings').car.tempC ?? null, null);
  const u = new Mem({ 'cc4t.settings': J(ALT) }); adoptSettings(u, n => 'cc2.u.testnutzer.' + n); assert.equal(u.w.length, 0, 'geschützte Benutzerbereiche übernehmen nichts Fremdes');
});
test('Laden und Speichern verlieren kein Feld, auch keine unbekannten', () => {
  localStorage = new Mem({ 'cc2.settings': J({ ...ALT, spaeter: { x: 1 }, car: { ...ALT.car, neu: 5 } }) }); const s = loadSettings(); saveSettings(s); const n = get(localStorage, 'cc2.settings'); assert.deepEqual(fehlt(n), []); assert.deepEqual(n.spaeter, { x: 1 }); assert.equal(n.car.neu, 5);
});
test('Alte Standardwerte werden je Quelle nach ihrer Version umgestellt, neuere bewusste Werte nicht erneut', () => {
  const st = new Mem({ 'cc4t.settings': J({ ...ALT, car: { ...ALT.car, minStopPct: 10, lossPct: 0, reservePct: 15 } }), 'cc3t.settings': J({ car: { reservePct: 15 } }) }); adoptSettings(st, P); localStorage = st; const c = loadSettings().car; assert.equal(c.minStopPct, 10); assert.equal(c.lossPct, 0); assert.equal(c.reservePct, 15);
});
