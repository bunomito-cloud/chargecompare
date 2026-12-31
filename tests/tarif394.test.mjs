// 3.9.4: Betreibertarife an erkannten Stationen – eigene Direktzahlungs-Ablesung neben dem Vertrag, richtiger Grund ohne Vertrag (erfundene Station)
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { offersFor } from '../app/js/data.js';
import { contractOnly } from '../app/js/contracts.js';
const catalog = { ...JSON.parse(fs.readFileSync(new URL('../app/data/contracts/catalog.json', import.meta.url))), status: {} };
const now = new Date('2026-12-16T12:00:00+01:00');
const st = (op = 'Salzburg AG', cc = 'AT', cur = 'dc', kw = null) => ({ id: 'ocm:1', src: 'ocm', op, name: op, addr: '', lat: 47.8, lon: 13.04, cc, groups: [{ n: 2, cur, kw, conn: [], r: [] }], rates: [], extra: [] });
const own = (energy, kind = 'adhoc') => ({ id: 'user-ocm:1-' + kind, origin: 'user', stationId: 'ocm:1', lat: 47.8, lon: 13.04, operator: 'Salzburg AG', energy, currency: 'EUR', kind, checked: '2026-12-16T11:00:00+01:00', confidence: 'bestaetigt', current: 'dc', payment: ['card'] });
const best = (mine, research, s = st()) => offersFor(s, { date: now, now, filters: { current: 'any', minKw: 0 }, research, profile: { visa: true, mastercard: true, apps: true, rfid: true }, fxRates: {}, contracts: { catalog, mine } }).best;

test('eigene Direktzahlungs-Ablesung verdrängt den günstigeren eigenen Vertrag nicht', () => {
  assert.equal(best({ salzburgag: 'easy' }, [own(0.7)]).energy, 0.58);
  assert.equal(best({ salzburgag: 'pro' }, [own(0.7)]).energy, 0.52);
  assert.equal(best({}, [own(0.7)]).energy, 0.7, 'ohne Vertrag gilt die eigene Ablesung');
  assert.equal(best({ salzburgag: 'easy' }, [own(0.45)]).energy, 0.45, 'günstigere Direktzahlung bleibt vorn');
  assert.equal(best({ salzburgag: 'easy' }, [own(0.7, 'operator')]).energy, 0.7, 'eigene Ablesung des Kontotarifs geht dem Katalog weiter vor');
});
test('ohne gewählten Vertrag nennt die Station den Vertragstarif als Grund', () => {
  // gemeldete Leistung oder nicht: der Betreiber selbst steht vorn, nicht ein Anbieter, der seine Säulen als Partner teurer mitabdeckt
  for (const kw of [null, 50, 150]) { const g = contractOnly(st('Salzburg AG', 'AT', 'dc', kw), catalog, {}, now);
    assert.match(g[0].provider, /^Salzburg AG/, 'kW ' + kw); assert.deepEqual(g[0].plans.map(p => p.energy), [0.58, 0.52]); assert.ok(g.length <= 2); }
  assert.ok(!(contractOnly(st(), catalog, { salzburgag: 'easy' }, now) || []).some(p => /^Salzburg/.test(p.provider)), 'mit Vertrag kein Hinweis auf denselben');
  assert.equal(contractOnly(st('Unbekannte Werke'), catalog, {}, now), null, 'fremder Betreiber');
  assert.equal(contractOnly(st('Salzburg AG', 'DE'), catalog, {}, now), null, 'anderes Land');
});
test('maßgeblich ist die eigene Ablesung, die tatsächlich gilt; Startgebühren verdrängen nichts', () => {
  const zeit = { ...own(0.7), id: 'user-ocm:1-adhoc-11:00', window: { from: '11:00', to: '13:00' } };
  assert.equal(best({ salzburgag: 'easy' }, [own(0.5), zeit]).energy, 0.58, 'gültig ist 0,70 im Zeitfenster – der Vertrag ist günstiger');
  const gremo = structuredClone(catalog); const sag = gremo.providers.find(p => p.id === 'salzburgag'); for (const r of sag.plans[0].rules) r.session = 5;
  assert.equal(offersFor(st(), { date: now, now, filters: { current: 'any', minKw: 0 }, research: [own(0.7)], profile: { visa: true, apps: true, rfid: true }, fxRates: {}, contracts: { catalog: gremo, mine: { salzburgag: 'easy' } } }).best.energy, 0.7, 'Vertrag mit Startgebühr: Vorrang bleibt bei der Ablesung');
});
