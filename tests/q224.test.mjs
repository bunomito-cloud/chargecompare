// 2.24: Electra DE/AT (Eigennetz, App/Karte, Essential, Smart; Grundgebühr separat; keine Fremdbetreiber; Hinweis bleibt HINWEIS),
// Streckenkilometer statt Entfernung in der Textzusammenfassung, keine leeren Kilometerangaben
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs';
import { offersFor } from '../app/js/data.js';
import { factsSentence, stationFacts } from '../app/js/summary.js';
const catalog = { ...JSON.parse(fs.readFileSync(new URL('../app/data/contracts/catalog.json', import.meta.url))), status: {} };
const d = new Date('2026-12-17T12:00:00+01:00');
const st = (op, cc, cur = 'dc', kw = 300) => ({ id: op + cc + cur, src: 'afir', op, name: op, addr: 'Münchner Straße 14, 76726 Germersheim', lat: 49.22, lon: 8.37, cc, groups: [{ n: 4, cur, kw, conn: ['ccs'], r: [] }], rates: [], extra: [] });
const el = (s, mine) => offersFor(s, { date: d, now: d, filters: { current: 'any', minKw: 0 }, research: [], profile: { visa: true }, fxRates: {}, contracts: { catalog, mine } }).all.filter(o => o.providerId === 'electra' && o.energy != null);
test('Electra: 0,54 / 0,44 / 0,34 €/kWh je Profil, Grundgebühr separat, nur mit Profil, Status Hinweis', () => {
  for (const [plan, e, m] of [['app', 0.54, 0], ['essential', 0.44, 1.99], ['smart', 0.34, 4.99]]) for (const cc of ['DE', 'AT']) {
    const o = el(st(cc === 'DE' ? 'Electra' : 'Electra Charging AUT GmbH', cc), { electra: plan });
    assert.equal(o.length, 1, `${plan} ${cc}`); assert.equal(o[0].energy, e); assert.equal(o[0].monthly ?? 0, m); assert.equal(o[0].status, 'HINWEIS');
    assert.match(o[0].why, /Belegungsgebühr|0,50 €\/Min/);
  }
  assert.equal(el(st('Electra', 'DE'), {}).length, 0, 'ohne Profil kein Electra-Vertragspreis');
});
test('Electra: keine Übertragung auf fremde Betreiber, Mercedes-Benz, IONITY, andere Länder', () => {
  for (const [op, cc] of [['Mercedes-Benz Charging', 'DE'], ['IONITY', 'DE'], ['Electroverse', 'DE'], ['Stadtwerke Electra', 'DE'], ['Electra', 'FR'], ['Electra Charging AUT GmbH', 'DE'], ['Fastned', 'AT']])
    assert.equal(el(st(op, cc), { electra: 'smart' }).length, 0, `${op} ${cc}`);
  const cat = JSON.stringify(catalog); assert.doesNotMatch(cat, /WELCOME50|PLUS2/, 'Aktionscodes nicht im Katalog');
});
test('Strecke: Streckenkilometer statt Entfernung; fehlende Kilometer ohne leere Angabe', () => {
  const c = { st: { id: 'x', op: 'Test', addr: 'A-Str. 1', lat: 1, lon: 1, groups: [] }, offer: { energy: 0.5, status: 'BESTÄTIGT', payOk: true }, cost: { total: 20, minutes: 30, bought: 52 }, kmAlong: 123.4, detourKm: 1.2, cur: 'dc', access: { cls: 'public' } };
  const f = stationFacts(c, { mode: 'route', cands: [c] }, { car: { energyKWh: 50 } });
  assert.match(factsSentence(f), /bei Streckenkilometer 123/);
  assert.doesNotMatch(factsSentence({ ...f, distanceKm: null }), /km entfernt|Streckenkilometer –/);
});
