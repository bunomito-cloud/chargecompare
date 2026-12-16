// 2.19: Preisqualität (eigene Ablesung getrennt, Katalog-„own“ ist keine Ablesung), AFIR-Tarifalter gestuft, EZE ohne bestätigte
// Gesamtkosten, Qwello Anschlussdauer/Berlin, Belib' Besuchertarif (Zeittarif, Fahrzeugleistung), Roaming-Dubletten, Markenzuordnung
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs';
import { offersFor } from '../app/js/data.js';
import { priceClass, priceMark, machineStatus, costOf, STATUS, CAR_DEFAULTS, PCLASS } from '../app/js/core.js';
import { ocmDuplicate, ROAMING_NAME } from '../app/js/sites.js';

const catalog = { ...JSON.parse(fs.readFileSync(new URL('../app/data/contracts/catalog.json', import.meta.url))), status: {} };
const now = new Date('2026-12-16T10:00:00+01:00');
const ctx = (mine = {}, research = [], date = now) => ({ date, now, filters: { current: 'any', minKw: 0 }, research, profile: { visa: true, mastercard: true, tesla: true }, fxRates: {}, contracts: { catalog, mine } });

test('eigene Ablesung = eigene Klasse ✎, nie „bestätigt“; Katalogangebot (own=Eigennetz) bleibt bestätigt', () => {
  const o = { energy: 0.39, status: STATUS.OK, payOk: true, userEntry: true, own: true };
  assert.equal(priceClass(o), 'own'); assert.equal(priceMark(o), '✎ 0,39'); assert.equal(PCLASS.own, 'eigene Ablesung');
  assert.equal(priceClass({ energy: 0.39, status: STATUS.OK, payOk: true, own: true }), 'ok', 'Katalog-Eigennetz ist keine Ablesung');
  const app = fs.readFileSync(new URL('../app/js/app.js', import.meta.url), 'utf8');
  assert.match(app, /o\?\.userEntry && k !== 'old'/, 'Badge „eigene Ablesung“ nur für Nutzereinträge');
  const html = fs.readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
  assert.match(html, /eigene Ablesung<\/b> – von dir erfasst/); assert.doesNotMatch(html, /bzw\. selbst abgelesen/, 'widersprüchliche Erklärung entfernt');
});
test('AFIR-Tarifalter: im aktuellen Feed ≤ 1 Jahr bestätigt, 1–2 Jahre unverbindlich, > 2 Jahre veraltet; alter Feed veraltet', () => {
  const g = '2026-12-16T08:00:00Z';
  assert.equal(machineStatus({ generated: g, updated: '2026-05-06', now }).status, STATUS.OK);
  assert.equal(machineStatus({ generated: g, updated: '2025-06-01', now }).status, STATUS.HINT);
  assert.equal(machineStatus({ generated: g, updated: '2018-07-01', now }).status, STATUS.OLD);
  assert.equal(machineStatus({ generated: '2026-12-01T08:00:00Z', updated: '2026-12-01', now }).status, STATUS.OLD);
});
const st = (op, cur, kw, extra = {}) => ({ id: op + cur + kw, src: 'afir', op, name: op, addr: 'Teststr. 1, 90402 Nürnberg', lat: 49.45, lon: 11.08, cc: 'DE', groups: [{ n: 2, cur, kw, conn: ['type2'], r: [] }], rates: [], extra: [], ...extra });
test('EZE: Preise bestätigt geprüft, Abrechnung der Zeitgebühr ungeklärt → keine bestätigten Gesamtkosten (≈)', () => {
  const cat2 = { ...catalog, status: { plans: { 'eze/app': { ok: true, at: '2026-12-16T05:00:00Z', rules: [0], failedRules: [] } } } };
  const o = offersFor(st('eze.network GmbH', 'ac', 22), { ...ctx({ eze: 'app' }), contracts: { catalog: cat2, mine: { eze: 'app' } } }).all.find(x => x.providerId === 'eze');
  assert.equal(o.status, STATUS.HINT); assert.match(o.why, /Gesamtkosten unverbindlich/); assert.notEqual(priceClass(o), 'ok');
});
test('Belib’ Besucher: FLEX kWh+Zeit, BOOST/BOOST+ reiner Zeittarif; Fahrzeugleistung bestimmt die Kosten', () => {
  const fr = (cur, kw) => ({ id: 'fr:FRV75P' + kw, src: 'fr', op: 'TotalEnergies Marketing France', brand: "Belib'", name: "Belib'", addr: 'Paris', lat: 48.86, lon: 2.35, cc: 'FR', groups: [{ n: 2, cur, kw, conn: [cur === 'dc' ? 'ccs' : 'type2'], r: [] }], rates: [], extra: [] });
  const get = s => offersFor(s, ctx()).all.find(x => x.providerId === 'belib' && x.energy != null);
  const flex = get(fr('ac', 7.4)), boost = get(fr('ac', 22)), plus = get(fr('dc', 50));
  assert.equal(flex.energy, 0.35); assert.ok(Math.abs(flex.minute.v - 0.0387) < 1e-4);
  assert.equal(boost.energy, 0); assert.ok(Math.abs(boost.minute.v - 0.1533) < 1e-4); assert.equal(plus.minute.v, 0.42);
  assert.ok(Math.abs(get(fr('dc', 22)).minute.v - 0.1533) < 1e-4, '22-kW-Punkt mit CCS-Kennung im Register = BOOST, nicht BOOST+');
  const car = { ...CAR_DEFAULTS, acMaxKw: 11, tempC: 15 }, car22 = { ...car, acMaxKw: 22 };
  const c11 = costOf(boost, { energyKWh: 30, kw: 22, current: 'ac', car }), c22 = costOf(boost, { energyKWh: 30, kw: 22, current: 'ac', car: car22 });
  assert.ok(c11.total > c22.total * 1.8, `11-kW-Fahrzeug zahlt rund doppelt so viel Zeit: ${c11.total} vs ${c22.total}`);
  assert.ok(!offersFor({ ...fr('ac', 22), brand: 'Bump', name: 'Bump' }, ctx()).all.some(x => x.providerId === 'belib'), 'kein Belib-Tarif an anderer Marke desselben Betreibers');
});
test('Qwello: Anschlussdauer und fehlende Nachtdeckelung (Berlin) werden erklärt', () => {
  const src = fs.readFileSync(new URL('../app/js/data.js', import.meta.url), 'utf8');
  assert.match(src, /solange das Fahrzeug verbunden ist/); assert.match(src, /ohne Nachtdeckelung \(z\. B\. Berlin\)/);
});
test('Roaming-/Kartenanbieter als Betreiber (OCM/OSM) gelten bei ≤ 80 m als Dublette einer Registerstation', () => {
  for (const n of ['Shell Recharge Solutions (DE)', 'ChargeIT mobility', 'Charge & Fuel', 'ladenetz.de', 'TheNewMotion', 'intercharge']) assert.ok(ROAMING_NAME.test(n), n);
  for (const n of ['N-ERGIE Aktiengesellschaft', 'Allego BV', 'Shell Deutschland', 'reev GmbH']) assert.ok(!ROAMING_NAME.test(n), n);
  const afir = { lat: 49.45, lon: 11.08, op: 'E.ON Drive' }, o = { lat: 49.4504, lon: 11.0801, op: 'Shell Recharge Solutions (DE)', name: 'Parkhaus' };
  assert.ok(ocmDuplicate(o, [afir])); assert.ok(!ocmDuplicate({ ...o, op: 'Stadtwerke X' }, [afir]));
});
