// Unit-Tests Standortdaten (2.5): Zusammenführung, Doppelmeldungen, OSM-Abgleich, Namen, Navigation – ohne Netz.
// AFIR-Datensätze sind echte Ladekrone-Einträge (Stand 12.12.2026), OSM-Datensätze im Pipeline-Format [lat, lon, name, op, cap, site, kind, x].
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normTile, normOCM, offersFor } from '../app/js/data.js';
import { groupSites, attachOSM, stTitle, navPoint, pointsInfo, crossCheck, shortOp, sameOperator, ocmDuplicate } from '../app/js/sites.js';

const getec = id => ({ id, s: 'eround', la: 49.43173, lo: 11.04428, g: [{ n: 1, c: 'ac', kw: 22.0, k: ['type2'], r: [0] }, { n: 1, c: 'ac', kw: 22.0, k: ['type2'], r: [1] }], o: 'GETEC mobility solutions GmbH', a: 'Kurt-Triest-Straße 5, 90441 Nürnberg', r: [{ p: [{ t: 'kwh', v: 0.32 }], u: '2026-12-07T16:38:19Z' }, { p: [{ t: 'kwh', v: 0.32 }], u: '2026-12-07T16:38:19Z' }], u: '2026-12-07T16:38:16Z' });
const smopi = { id: 'eco_movement:e377', s: 'eco_movement', la: 49.43086, lo: 11.04335, g: [{ n: 2, c: 'dc', kw: 100.0, k: ['ccs'], r: [0] }], o: 'smopi® - Multi Chargepoint Solution', a: 'Kurt-Triest-Straße 1, 90441 Nürnberg', r: [{ p: [{ t: 'kwh', v: 0.7854 }] }], u: '2026-12-10T21:57:07Z' };
const F = { current: 'any', minKw: 0 };
const offers = st => offersFor(st, { date: new Date('2026-12-12T12:00:00Z'), now: new Date('2026-12-12T12:00:00Z'), filters: F, research: [], profile: {}, fxRates: {} });

test('GETEC Kurt-Triest-Str.: zwei Meldungen -> ein Standort, 4 Ladepunkte, smopi bleibt getrennt', () => {
  const list = groupSites([getec('eround:0610'), getec('eround:6ef1'), smopi].map(s => normTile(s, 'afir')));
  assert.equal(list.length, 2);
  const g = list.find(s => /GETEC/.test(s.op));
  assert.deepEqual(g.ids, ['eround:0610', 'eround:6ef1']);
  assert.equal(g.groups.length, 1, 'gleiche Leistung/Stecker/Tarif -> eine Gruppe');
  assert.equal(offers(g).points, 4);
  assert.equal(g.rates.length, 1);
  assert.equal(g.twins, 2, 'identische Meldungen an identischer Position werden gekennzeichnet');
  assert.match(pointsInfo(g, 4).text, /4 Ladepunkte \(ggf\. doppelt gemeldet\)/);
  assert.equal(offers(list.find(s => /smopi/.test(s.op))).points, 2);
});

test('verschiedene Preise oder Betreiber werden nicht zusammengeführt', () => {
  const a = getec('a'), b = { ...getec('b'), r: [{ p: [{ t: 'kwh', v: 0.39 }] }, { p: [{ t: 'kwh', v: 0.39 }] }] };
  assert.equal(groupSites([a, b].map(s => normTile(s, 'afir'))).length, 2);
  const c = { ...getec('c'), o: 'N-ERGIE Aktiengesellschaft' };
  assert.equal(groupSites([getec('a'), c].map(s => normTile(s, 'afir'))).length, 2);
  // gleicher Betreiber, AC und DC am selben Ort: ein Standort, zwei Gruppen
  const d = { ...getec('d'), la: 49.43180, g: [{ n: 4, c: 'dc', kw: 150, k: ['ccs'], r: [0] }], r: [{ p: [{ t: 'kwh', v: 0.59 }] }] };
  const m = groupSites([getec('a'), d].map(s => normTile(s, 'afir')));
  assert.equal(m.length, 1); assert.equal(m[0].groups.length, 2); assert.equal(offers(m[0]).points, 6);
  assert.equal(m[0].twins, 0);
  // weiter als 30 m und andere Adresse -> getrennt
  const e = { ...getec('e'), la: 49.4325, a: 'Andere Straße 1, 90441 Nürnberg' };
  assert.equal(groupSites([getec('a'), e].map(s => normTile(s, 'afir'))).length, 2);
});

test('OSM-Abgleich: Standortname nur bei Betreibertreffer, Navigation zur OSM-Ladeposition', () => {
  const [g] = groupSites([getec('x1'), getec('x2')].map(s => normTile(s, 'afir')));
  const tiles = new Map([['197_44', [
    [49.431602, 11.044101, '', 'GETEC', 4, 'E-Center Schätz', 'Parkplatz', { a: 'yes' }],
    [49.43175, 11.04430, '', '', 2, '', '', {}],                         // anonyme Station direkt daneben – darf nichts benennen
  ]]]);
  const s = attachOSM([g], tiles, true);
  assert.equal(s.matched, 1); assert.equal(s.named, 1);
  assert.equal(stTitle(g), 'E-Center Schätz – GETEC mobility solutions');
  assert.deepEqual(navPoint(g), { lat: 49.431602, lon: 11.044101, src: 'osm' });
  assert.equal(g.pos.level, 'confirmed');
  const pi = pointsInfo(g, 4); assert.equal(pi.state, 'agree'); assert.equal(pi.text, '4 Ladepunkte');
  assert.ok(crossCheck(g, 4).some(([k, , l]) => k === 'Ladepunkte' && l === 'ok'));
});

test('Keine Namen aus bloßer Nähe; Widersprüche sichtbar', () => {
  const st = normTile(smopi, 'afir');
  // Supermarkt-Ladestation eines anderen Betreibers 20 m entfernt: kein Name, keine Positionskorrektur
  attachOSM([st], new Map([['197_44', [[49.43095, 11.04340, '', 'EnBW', 2, 'Kaufland', 'Supermarkt', {}]]]]), true);
  assert.equal(stTitle(st), 'smopi® - Multi Chargepoint Solution'); assert.equal(st.nav, undefined); assert.equal(st.pos.level, 'unconfirmed');
  // Betreibertreffer, aber 60 m und andere Kapazität -> Position korrigiert und Widerspruch genannt
  const st2 = normTile(smopi, 'afir');
  attachOSM([st2], new Map([['197_44', [[49.43140, 11.04335, '', 'smopi', 4, '', '', {}]]]]), true);
  assert.equal(st2.pos.level, 'moved'); assert.match(st2.pos.text, /60 m/);
  const pi = pointsInfo(st2, 2); assert.equal(pi.state, 'conflict'); assert.match(pi.text, /OSM: 4/);
  // anonyme OSM-Station ≤ 25 m: nur Hinweis, Navigation bleibt bei der Betreiberposition
  const st3 = normTile(smopi, 'afir');
  attachOSM([st3], new Map([['197_44', [[49.43090, 11.04338, '', '', null, 'Parkplatz Süd', 'Parkplatz', {}]]]]), true);
  assert.equal(st3.pos.level, 'near'); assert.equal(st3.siteName, undefined); assert.equal(st3.nav, undefined);
  // Abgleich nicht verfügbar -> ausdrücklich gekennzeichnet
  const st4 = normTile(smopi, 'afir'); attachOSM([st4], new Map(), false);
  assert.match(st4.pos.text, /nicht unabhängig bestätigt.*nicht verfügbar/);
});

test('Betreiber-Kurzname und Vergleich', () => {
  assert.equal(shortOp('GETEC mobility solutions GmbH'), 'GETEC mobility solutions');
  assert.equal(shortOp('EnBW mobility+ AG und Co.KG'), 'EnBW mobility+');
  assert.equal(shortOp('Tesla Germany GmbH'), 'Tesla Germany');
  assert.ok(sameOperator('N-ERGIE Aktiengesellschaft', 'N-ERGIE')); assert.ok(sameOperator('EnBW mobility+ AG und Co.KG', 'EnBW'));
  assert.ok(!sameOperator('Stadtwerke Fürth', 'Stadtwerke München'));
});

test('OCM: Anschlüsse sind keine zusätzlichen Ladepunkte; Dubletten je Betreiber', () => {
  const p = { ID: 1, OperatorInfo: { Title: 'Ionity' }, AddressInfo: { Title: 'Ionity Brenner', Latitude: 47.0, Longitude: 11.5, Country: { ISOCode: 'AT' } }, NumberOfPoints: 4, Connections: [{ ConnectionTypeID: 33, Quantity: 4, PowerKW: 350 }, { ConnectionTypeID: 2, Quantity: 2, PowerKW: 50 }] };
  const st = normOCM(p); assert.equal(offers(st).points, 4);
  const near = [{ lat: 47.0003, lon: 11.5, op: 'IONITY GmbH' }];
  assert.ok(ocmDuplicate(st, near), 'gleicher Betreiber 33 m');
  assert.ok(!ocmDuplicate(st, [{ lat: 47.0005, lon: 11.5, op: 'Tesla' }]), 'anderer Betreiber 55 m bleibt');
  assert.ok(ocmDuplicate(st, [{ lat: 47.0001, lon: 11.5, op: 'Tesla' }]), '≤ 25 m immer Dublette');
});
