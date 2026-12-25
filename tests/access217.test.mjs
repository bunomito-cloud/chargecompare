// 2.17 Zugänglichkeit: Bewertung unabhängig vom Preis; private/Kunden-Stationen nicht als reguläre Empfehlung
import test from 'node:test'; import assert from 'node:assert/strict';
import { accessClass } from '../app/js/tariff.js';
import { recommend, planStops, CAR_DEFAULTS, STATUS } from '../app/js/core.js';
test('Zugangsklassen', () => {
  assert.equal(accessClass({ src: 'afir' }).cls, 'unknown', '3.5: Preismeldung ist kein Zugangsnachweis'); assert.equal(accessClass({ src: 'afir', reg: { k: 'reg', by: 'op' } }).cls, 'public');
  assert.equal(accessClass({ src: 'osm', osm: { x: { a: 'customers' } } }).cls, 'restricted');
  assert.equal(accessClass({ src: 'ocm', osm: { how: 'op', x: { a: 'private' } } }).cls, 'private');
  assert.equal(accessClass({ src: 'ocm', osm: { how: 'near', x: { a: 'private' } } }).cls, 'unknown', 'keine Zuordnung allein aufgrund räumlicher Nähe');
  assert.equal(accessClass({ src: 'ocm', usage: 'Public - Pay At Location' }).cls, 'public');
  assert.equal(accessClass({ src: 'ocm' }).cls, 'unknown');
  assert.equal(accessClass({ src: 'ocm', usage: 'Public', osm: { how: 'op', x: { a: 'customers' } } }).cls, 'conflict', 'Widerspruch OCM öffentlich / OSM Kunden');
  assert.equal(accessClass({ src: 'afir', osm: { how: 'op', x: { a: 'private' } } }).cls, 'conflict');
});
test('Eingeschränkte Stationen werden nicht regulär empfohlen und nicht eingeplant', () => {
  const car = { ...CAR_DEFAULTS, energyKWh: 30 };
  const mk = (id, v, restricted, km) => ({ st: { id, op: 'Op' + id, lat: 49.4, lon: 11.08, maxKw: 150 }, cur: 'dc', payOk: true, useOk: true, restricted, kmAlong: km, detourKm: 1, offer: { energy: v, status: STATUS.OK, payOk: true }, offers: [], cost: { total: v * 30, minutes: 20 }, avail: { kind: 'unk' } });
  const r = recommend([mk('kunde', 0.10, true), mk('oeff', 0.45, false)], { mode: 'place', car });
  assert.ok(!r.some(x => x.c.st.id === 'kunde')); assert.equal(r[0].c.st.id, 'oeff');
  const p = planStops([mk('k', 0.1, true, 200), mk('o', 0.4, false, 210)], { ...CAR_DEFAULTS, socPct: 60, reservePct: 20 }, 400);
  assert.ok(p.stops.every(s => s.c.st.id !== 'k'));
});
