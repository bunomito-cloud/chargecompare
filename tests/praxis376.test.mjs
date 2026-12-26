// Praxisfehler 26.12.2026 (3.7.5): Firmenstandort mit 21 km Mehrweg als Komfortstopp empfohlen, obwohl eine Station mit 0,5 km Mehrweg billiger und schneller war.
// Zahlen aus dem Praxisfall, Namen und Orte erfunden.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { CAR_DEFAULTS, STATUS, recommend, tooFar, chargeable, comfortWorth, overfull, siteBurden, costOf } from '../app/js/core.js';
import { WANT_EUR } from '../app/js/wish.js'; import { evidence, opTokens, hash } from '../app/js/access.js'; import { accessClass, accessShown } from '../app/js/tariff.js';
const car = { ...CAR_DEFAULTS, energyKWh: 80, capacityKWh: 57.5, current: 'ac', minKw: 0 };
const C = (id, total, minutes, detourKm, x = {}) => ({ st: { id, op: id, name: id, lat: 50 + detourKm / 100, lon: 10, maxKw: 11, src: 'afir' }, offer: { status: STATUS.OK, energy: .42, kind: 'contract', payOk: true }, cost: { total, minutes }, detourKm, cur: 'ac', tooFar: tooFar(car, detourKm), payOk: true, useOk: true, access: { cls: 'public', level: 'reg' }, ...x });
const fern = (x = {}) => C('Musterbau', 37.55, 505, 21, x), nah = C('Stadtnetz', 37.37, 485, 0.5), P = ['price', 'balanced', 'comfort', 'time', 'confirmed'];
const top = (L, profile, x = {}) => recommend(L, { mode: 'place', car, profile, ...x })[0];
test('Praxisfall: 80 kWh Vergleichsmenge bei 57,5-kWh-Akku macht keine Station „zu weit“; die nahe Station gewinnt in jedem Profil', () => {
  assert.equal(nah.tooFar, false); assert.equal(fern().tooFar, false); for (const p of [...P, null]) assert.equal(top([fern(), nah], p).c.st.id, 'Stadtnetz', String(p));
  assert.ok(tooFar(car, 200) && tooFar({ ...car, energyKWh: 40 }, 200), 'unsinnig weite Anfahrt bleibt ausgeschlossen'); assert.equal(tooFar({ ...car, energyKWh: 40 }, 100), false);
});
test('Geringer Tarifvorteil rechtfertigt keinen großen Umweg, ein deutlicher schon – ohne feste Entfernungsgrenze', () => {
  for (const p of P) assert.equal(top([fern({ cost: { total: 36.9, minutes: 485 } }), nah], p).c.st.id, 'Stadtnetz', p);
  const r = recommend([fern({ cost: { total: 36.9, minutes: 485 } }), nah], { mode: 'place', car, profile: 'price' }); assert.match(r[0].why, /km weniger Umweg/); assert.equal(r[1].key, 'cheap', 'günstigste Option bleibt sichtbar');
  for (const p of P.filter(x => x !== 'time')) assert.equal(top([fern({ cost: { total: 27, minutes: 485 } }), nah], p).c.st.id, 'Musterbau', p);
  assert.equal(recommend([fern({ cost: { total: 36.9, minutes: 485 } }), nah], { mode: 'place', car: { ...car, timeEurH: 0 }, profile: 'price' })[0].c.st.id, 'Musterbau', 'eigener Zeitwert 0 gilt');
});
test('Aufpreisgrenze zählt ersparte Umwegfahrt nicht als Aufpreis', () => {
  assert.equal(top([C('Musterbau', 20, 250, 21), C('Stadtnetz', 23.3, 250, .5)], 'price').c.st.id, 'Stadtnetz'); assert.equal(top([C('Musterbau', 20, 250, 21), C('Stadtnetz', 29, 250, .5)], 'price').c.st.id, 'Musterbau');
});
test('Komfortstopp: Mehraufwand muss im Verhältnis stehen; aktivierte Wünsche zählen mehr, heben den Praxisfall aber nicht auf Platz 1', () => {
  assert.ok(siteBurden(fern(), car, 'balanced') - siteBurden(nah, car, 'balanced') > 9); for (const n of [0, 1, 3]) assert.equal(comfortWorth(fern(), nah, car, 'balanced', WANT_EUR, n), false, String(n));
  const mild = C('Rasthof', 39, 485, 6); assert.equal(comfortWorth(mild, nah, car, 'balanced', WANT_EUR, 0), true); const mid = C('Rasthof', 40, 485, 12); assert.equal(comfortWorth(mid, nah, car, 'balanced', WANT_EUR, 0), false); assert.equal(comfortWorth(mid, nah, car, 'balanced', WANT_EUR, 2), true);
});
test('Favorit und Komfortwunsch behalten ihr Gewicht', () => {
  const w = (eur, fav) => ({ eur: c => c.st.id === 'Musterbau' ? eur : 0, fav: c => fav && c.st.id === 'Musterbau', why: c => c.st.id === 'Musterbau' ? ['Grund'] : [] });
  for (const p of ['price', 'balanced']) assert.equal(top([fern(), nah], p, { wish: w(-10, true) }).c.st.id, 'Musterbau', p); assert.equal(top([fern(), nah], 'balanced', { wish: w(-3, false) }).c.st.id, 'Stadtnetz');
  const um = C('Musterbau', 37.55, 485, 6); assert.equal(top([um, nah], 'balanced', { wish: w(-3, false) }).c.st.id, 'Musterbau', 'Wunsch trägt einen kleinen Umweg');
});
test('Vergleichsmenge und ladbare Energie getrennt: Hinweis mit eigenen Kosten, Eingabe bleibt', () => {
  assert.equal(CAR_DEFAULTS.energyKWh, 40, 'Voreinstellung ist 40 kWh'); assert.equal(chargeable(car), 57.5); assert.equal(chargeable({ ...car, energyKWh: 40 }), 40);
  const k = { ...nah, cost: costOf(nah.offer, { energyKWh: 80, detourKm: .5, kw: 11, current: 'ac', car }) }, o = overfull(k, car); assert.equal(o.want, 80); assert.equal(o.fit, 57.5); assert.ok(o.cost.total < k.cost.total * .75 && o.cost.minutes < k.cost.minutes * .75);
  assert.equal(overfull(k, { ...car, energyKWh: 40 }), null); assert.equal(overfull(k, { ...car, capacityKWh: 82 }), null); assert.equal(car.energyKWh, 80);
});
test('Zugang: fremder Betreiber am selben Standort ohne eigene Zugangsangabe belegt nichts; ausdrückliche Angabe, Ladenetz und Versorger schon', () => {
  const t = s => opTokens(s).map(hash).join(' '), meta = { ops: { [opTokens('Musterbau Elektro GmbH').map(hash).sort().join('+')]: 'plat' }, stand: '2026-12-08' };
  const st = (op, src = 'afir') => ({ id: op, op, name: op, addr: 'Weg 1, 12345 Ort', lat: 50, lon: 10, cc: 'DE', src, groups: [{ n: 1, cur: 'ac', kw: 11 }] });
  const cls = (op, f) => { const s = st(op); s.reg = evidence(s, [[50, 10, f, t('Dienstleister Nord GmbH'), '']], meta); return accessShown(accessClass(s), false); };
  assert.equal(cls('Musterbau Elektro GmbH', 32 | 256), false); assert.equal(cls('Musterbau Elektro GmbH', 32 | 256 | 2), true, '„Keine Beschränkung“ für genau diesen Standort'); assert.equal(cls('Musterbau Elektro GmbH', 32), true, 'Versorger als Eigentümer');
  const own = st('Dienstleister Nord GmbH'); own.reg = evidence(own, [[50, 10, 32 | 256, t('Dienstleister Nord GmbH'), '']], meta); assert.equal(accessShown(accessClass(own), false), true);
  meta.ops[opTokens('Ladenetz').map(hash).join('+')] = 'plat'; assert.equal(cls('Ladenetz', 32 | 256), true);
  const m = JSON.parse(fs.readFileSync(new URL('../app/data/access/meta.json', import.meta.url))); assert.ok(m.rev >= 3);
});
