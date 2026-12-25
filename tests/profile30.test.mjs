// UX 07: Profil-/Speicherschutz des Prototyps (prototype/profile30.js) und getrennte TEVI-Prüfung (Tarifprofil vs. Zugang).
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as P from '../prototype/profile30.js';
class Mem { constructor(o = {}) { this.m = new Map(Object.entries(o)); this.w = []; } get length() { return this.m.size; } key(i) { return [...this.m.keys()][i] ?? null; }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.w.push(k); this.m.set(k, String(v)); } removeItem(k) { this.w.push('-' + k); this.m.delete(k); } }
const J = JSON.stringify;
const PROD = { v: 3, ocmKey: 'proxy-injected', car: { name: 'Model 3 SR', capacityKWh: 57, radiusKm: 12 }, profile: { visa: true, tesla: true, paypal: false }, contracts: { nergie: 'strom' }, filt: { sc: true, term: false }, hist: [{ label: 'Eigener Wert', energy: 0.39 }], zukunft: { a: 1 } };
const RES = [{ id: 'user-a', origin: 'user', operator: 'X', energy: 0.3 }, { id: 'imp-b', origin: 'import', operator: 'Y', energy: 0.4 }];
const JOUR = [{ id: 'j1', kWh: 20 }];
const seed = (extra = {}) => new Mem({ 'cc2.settings': J(PROD), 'cc2.research': J(RES), 'cc2.journal': J(JOUR), ...extra });

test('Zusammenfassung zeigt Fahrzeug, Karten, Verträge, eigene Preise, Filter, Protokoll', () => {
  const s = P.summarize(P.readSet(seed(), P.PROD)); assert.equal(s.vehicle, 'Model 3 SR'); assert.equal(s.cards, 2); assert.equal(s.contracts, 1); assert.equal(s.own, 1); assert.equal(s.hist, 1); assert.equal(s.filters, 1); assert.equal(s.journal, 1); assert.equal(s.key, true);
  assert.ok(P.isEmpty(P.summarize(P.readSet(new Mem(), P.PROD))));
});
test('Übernahme schreibt ausschließlich cc3t.*, Produktion bleibt byte-identisch, vorher Sicherung', () => {
  const st = seed({ 'cc3t.settings': J({ v: 3, car: { name: 'alt' } }) }); const before = ['settings', 'research', 'journal'].map(k => st.getItem('cc2.' + k)); st.w = [];
  const plan = P.planImport(P.readSet(st, P.PROD), P.readSet(st, P.PROTO), { mode: 'replace', withKey: true }); P.applyImport(st, plan);
  assert.ok(st.w.length && st.w.every(k => k.startsWith('cc3t.')), st.w.join()); assert.deepEqual(['settings', 'research', 'journal'].map(k => st.getItem('cc2.' + k)), before);
  const out = JSON.parse(st.getItem('cc3t.settings')); assert.equal(out.car.name, 'Model 3 SR'); assert.equal(out.contracts.nergie, 'strom'); assert.equal(out.ocmKey, 'proxy-injected'); assert.deepEqual(out.zukunft, { a: 1 }); assert.equal(out.p30.from, 'cc2'); assert.equal(out.p30.schema, 1);
  assert.equal(P.snapshots(st).length, 1); assert.equal(JSON.parse(JSON.parse(st.getItem('cc3t.snapshots'))[0].d.settings).car.name, 'alt');
});
test('„nur Ergänzen“ lässt vorhandene Prototypwerte unangetastet; Schlüssel optional; Listen werden zusammengeführt', () => {
  const st = seed({ 'cc3t.settings': J({ v: 3, car: { name: 'Proto', capacityKWh: 80 }, ocmKey: 'proxy-injected' }), 'cc3t.research': J([{ id: 'user-a', origin: 'user', energy: 0.31 }, { id: 'own-z', origin: 'user' }]) });
  const plan = P.planImport(P.readSet(st, P.PROD), P.readSet(st, P.PROTO), { mode: 'fill', withKey: false });
  assert.equal(plan.settings.car.name, 'Proto'); assert.equal(plan.settings.car.capacityKWh, 80); assert.equal(plan.settings.car.radiusKm, 12); assert.equal(plan.settings.contracts.nergie, 'strom');
  assert.deepEqual(plan.research.map(r => r.id).sort(), ['imp-b', 'own-z', 'user-a']); assert.equal(plan.research.find(r => r.id === 'user-a').energy, 0.31, 'vorhandener Eintrag gewinnt');
  const noKey = P.planImport(P.readSet(seed(), P.PROD), { settings: null, research: [], journal: [] }, { withKey: false }); assert.equal(noKey.settings.ocmKey, undefined);
});
test('Wiederherstellung: Sicherungsring (max. 5, keine Dubletten) und Rückkehr zum früheren Stand', () => {
  const st = new Mem({ 'cc3t.settings': J({ v: 3, car: { name: 'A' } }) }); assert.ok(P.snapshot(st, 'a')); assert.ok(!P.snapshot(st, 'doppelt'));
  for (const n of 'BCDEFG') { st.setItem('cc3t.settings', J({ v: 3, car: { name: n } })); P.snapshot(st, n); } assert.equal(P.snapshots(st).length, 5);
  st.setItem('cc3t.settings', J({ v: 3, car: { name: 'kaputt' } })); const i = P.snapshots(st).findIndex(x => x.label === 'E'); assert.ok(P.restore(st, i)); assert.equal(JSON.parse(st.getItem('cc3t.settings')).car.name, 'E');
});
test('Schutzhülle: cc2.* nie schreiben/löschen; cc3t.settings behält unbekannte Felder früherer/späterer Stände', () => {
  const st = new Mem({ 'cc2.settings': '{"v":3}', 'cc3t.settings': J({ v: 3, zukunft: { a: 1 }, car: { name: 'x' } }) });
  P.installGuard(st, st);
  st.setItem('cc2.settings', 'x'); st.removeItem('cc2.settings'); assert.equal(st.getItem('cc2.settings'), '{"v":3}');
  st.setItem('cc3t.settings', J({ v: 3, car: { name: 'neu' } })); const o = JSON.parse(st.getItem('cc3t.settings')); assert.equal(o.car.name, 'neu'); assert.deepEqual(o.zukunft, { a: 1 });
});
test('Migration: Produktionsprofile Stufe 1/2 werden beim Laden durch den unveränderten Kern migriert (Reserve 15 → 20 %, Verluste 0 → Standard), eigene Werte bleiben', async () => {
  const prod = { v: 1, car: { reservePct: 15, lossPct: 0, capacityKWh: 61 }, contracts: { x: 'y' }, hist: [{ label: 'E', energy: 0.4 }], zukunft: 1 };
  const plan = P.planImport({ settings: prod, research: [], journal: [] }, { settings: null, research: [], journal: [] }, {}); assert.equal(plan.settings.v, 1);
  globalThis.localStorage = new Mem({ 'cc2.settings': J(plan.settings) }); const { loadSettings } = await import('../app/js/store.js'); const s = loadSettings();
  assert.equal(s.v, 4); assert.equal(s.car.minStopPct, 15, 'früherer Standard 10 %'); assert.equal(s.car.reservePct, 20); assert.equal(s.car.lossPct, null); assert.equal(s.car.capacityKWh, 61); assert.equal(s.contracts.x, 'y'); assert.equal(s.hist[0].energy, 0.4); assert.equal(s.p30, undefined, 'Kern kennt p30 nicht – Schutzhülle bewahrt es beim Speichern');
});
// ---- TEVI getrennt: (A) Tarifprofil, (B) Zugang
import { normTile, offersFor } from '../app/js/data.js'; import { accessClass, accessShown } from '../app/js/tariff.js';
const fx = JSON.parse(fs.readFileSync(new URL('./fixtures/praxisfall-kundenparkplatz.json', import.meta.url), 'utf8')), cat = JSON.parse(fs.readFileSync(new URL('../app/data/contracts/catalog.json', import.meta.url), 'utf8'));
const mk = () => ({ ...normTile(fx.stationen[0], 'afir'), cc: 'DE', gen: '2026-12-17T17:00:00+00:00', siteName: fx.osmSite, osm: { how: 'op', x: {} } });
const ctx = mine => ({ date: new Date('2026-12-18T10:00'), now: new Date('2026-12-18T10:00'), filters: { current: 'any', minKw: 0, ccsOnly: true }, research: [], profile: { visa: true, mastercard: true, girocard: true, apps: true }, fxRates: {}, tariffMode: 'all', contracts: { catalog: cat, mine } });
test('TEVI (A) Tarifprofil: mit aus der Produktion übernommenem Vertrag 0,42 €/kWh, ohne Übernahme nur Ad-hoc 0,52 – unabhängig vom Zugang', () => {
  const pid = cat.providers.find(p => /n-?ergie/i.test(p.name)).id, prod = { settings: { v: 3, contracts: { [pid]: 'strom' } }, research: [], journal: [] };
  const withImport = P.planImport(prod, { settings: null, research: [], journal: [] }, {}).settings.contracts, without = {};
  assert.equal(offersFor(mk(), ctx(withImport)).best.energy, 0.42); assert.equal(offersFor(mk(), ctx(without)).best.energy, 0.52);
});
test('TEVI (B) Zugang: Konflikt bleibt bestehen (keine pauschale Lockerung); ohne Kundenhinweis im Standortnamen wäre die Station sichtbar', () => {
  const a = accessClass(mk()); assert.equal(a.cls, 'conflict'); assert.ok(!accessShown(a, true));
  const priv = { ...mk(), siteName: 'Parkplatz Nord', reg: { k: 'reg', by: 'op' } }; assert.equal(accessClass(priv).cls, 'public');
  const real = { ...mk(), osm: { how: 'op', x: { a: 'private' } } }; assert.equal(accessClass(real).cls, 'conflict', 'harte OSM-Einschränkung bleibt Konflikt');
});

test('Sicherung der Produktivversion („ChargeCompare 2.0“): lesen, Fehlertexte, Round-Trip mit dem Prototyp-Export', () => {
  const txt = J({ app: 'ChargeCompare 2.0', exported: '2026-12-18', settings: PROD, research: RES, personal: { journal: [{ id: 'j1', type: 'note' }, { id: 'x', type: 'unbekannt' }, { type: 'note' }] } });
  const b = P.parseBackup(txt); assert.equal(b.settings.contracts.nergie, 'strom'); assert.equal(b.research.length, 2); assert.equal(b.journal.length, 1, 'nur gültige Protokolleinträge');
  assert.throws(() => P.parseBackup('kein json'), /keine gültige Sicherung/); assert.throws(() => P.parseBackup('{"app":"Anderes"}'), /keine ChargeCompare-Sicherung/);
  const st = new Mem(); P.applyImport(st, P.planImport(b, { settings: null, research: [], journal: [] }, { source: 'backup', withKey: true }));
  const back = P.parseBackup(P.exportBackup(st)); assert.equal(back.settings.contracts.nergie, 'strom'); assert.equal(back.settings.ocmKey, undefined, 'Schlüssel wird nie exportiert'); assert.equal(back.settings.p30.from, 'backup'); assert.equal(back.research.length, 2);
});
test('Speicherdiagnose: erster Start bleibt erhalten, Öffnungen werden gezählt', () => {
  const st = new Mem(); const a = P.touch(st, '2026-12-01T10:00:00Z'), b = P.touch(st, '2026-12-02T10:00:00Z'); assert.equal(b.born, a.born); assert.equal(P.meta(st).opens, 2); assert.equal(P.meta(st).last, '2026-12-02T10:00:00Z');
});
test('Präfix-Vertrag: Prototyp-Speicher heißt cc3t. (nie ändern – sonst „leerer“ Speicher nach einem Update); deploy_test.py und profile30.js stimmen überein', () => {
  const dep = fs.readFileSync(new URL('../prototype/deploy_test.py', import.meta.url), 'utf8'); assert.equal(P.PROTO, 'cc3t.'); assert.match(dep, /sub\('js\/config\.js', 'cc2\.', 'cc3t\.', 2\)/); assert.equal(P.PROD, 'cc2.');
});
