// Unit-Tests Standortdaten (2.5): Zusammenführung, Doppelmeldungen, OSM-Abgleich, Namen, Navigation – ohne Netz.
// AFIR-Datensätze sind echte Ladekrone-Einträge (Stand 12.12.2026), OSM-Datensätze im Pipeline-Format [lat, lon, name, op, cap, site, kind, x].
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normTile, normOCM, offersFor } from '../app/js/data.js';
import { groupSites, attachOSM, parseAddr, addrMatch, isGenericSite, stTitle, navPoint, pointsInfo, crossCheck, shortOp, sameOperator, ocmDuplicate } from '../app/js/sites.js';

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

test('Adressabgleich: E-Center Schätz unter Kurt-Triest-Straße 5 (echter OSM-Auszug)', () => {
  const [g] = groupSites([getec('y1'), getec('y2')].map(s => normTile(s, 'afir')));
  // Pipeline-Ausgabe für den Referenzauszug (probe/ref/nbg-kurt-triest.osm): keine OSM-Ladestation, aber Betriebe mit Adresse
  const tile = { c: [], a: [[49.43016, 11.04325, 'Jet', 'Tankstelle', 'gustavadolfstr', '139', '90441'], [49.43176, 11.04403, 'E-Center Schätz', 'Supermarkt', 'kurttrieststr', '5', '90441'], [49.43118, 11.04087, 'BMW Niederlassung Nürnberg', 'Autohaus', 'maxottensteinstr', '1', '90441'], [49.43093, 11.04109, 'MINI Nürnberg', 'Autohaus', 'maxottensteinstr', '1', '90441']] };
  const s = attachOSM([g], new Map([['197_44', tile]]), true);
  assert.equal(s.byAddr, 1);
  assert.equal(stTitle(g), 'E-Center Schätz – GETEC mobility solutions');
  assert.equal(g.siteSrc, 'addr'); assert.equal(g.nav, undefined, 'Adresse bestätigt keine Ladeposition – Navigation bleibt bei der Meldung');
  assert.equal(g.pos.level, 'address'); assert.match(g.pos.text, /genaue Lage der Ladepunkte .* nicht unabhängig bestätigt/);
  assert.equal(navPoint(g).lat, 49.43173);
  // smopi (Kurt-Triest-Straße 1): keine Adresse in OSM -> kein Name
  const sm = normTile(smopi, 'afir'); attachOSM([sm], new Map([['197_44', tile]]), true);
  assert.equal(sm.siteName, undefined);
  // zwei Betriebe unter derselben Adresse -> mehrdeutig, kein Name
  const bmw = normTile({ ...smopi, id: 'b', o: 'Allego', a: 'Max-Ottenstein-Str. 1, 90441 Nürnberg', la: 49.4311, lo: 11.0409 }, 'afir');
  attachOSM([bmw], new Map([['197_44', tile]]), true);
  assert.equal(bmw.siteName, undefined); assert.equal(bmw.addrMatch.why, 'ambiguous');
  assert.ok(crossCheck(bmw, 2).some(([k, v]) => k === 'Standort' && /mehrere Betriebe/.test(v)));
  // andere PLZ -> kein Treffer
  assert.equal(addrMatch({ ...g, addr: 'Kurt-Triest-Straße 5, 90449 Nürnberg' }, tile.a).why, 'none');
});

test('Adressen lesen, Hausnummernbereiche, generische Namen', () => {
  assert.deepEqual(parseAddr('Kurt-Triest-Str. 5, 90441 Nürnberg'), { street: 'kurttrieststr', hn: '5', pc: '90441' });
  assert.deepEqual(parseAddr('Eugen-Papst-Str. 9A, 82487 Oberammergau'), { street: 'eugenpapststr', hn: '9a', pc: '82487' });
  assert.equal(parseAddr('Kirchenplatz, 84359 Simbach am Inn'), null);
  assert.deepEqual(parseAddr('16 Bernhard-Höfel-Straße, 6020 Innsbruck'), { street: 'bernhardhöfelstr', hn: '16', pc: '6020' });
  assert.deepEqual(parseAddr('Via Federico Tosatto 22, 30174 Mestre'), { street: 'viafedericotosatto', hn: '22', pc: '30174' });
  assert.equal(addrMatch({ lat: 48, lon: 11, addr: 'Hauptstraße 5-7, 80000 X' }, [[48, 11, 'Markt', 'Supermarkt', 'hauptstr', '6', '']]).why, 'ok');
  for (const n of ['Elektrofahrzeug-Parkplatz', 'HPC Ladestation', 'Kundenparkplatz', 'Autostrom', 'P2']) assert.ok(isGenericSite(n), n);
  for (const n of ['Bahnhof Villingen', 'Bauhaus', 'E-Center Schätz']) assert.ok(!isGenericSite(n), n);
});

test('Unplausible OSM-Kapazität wird nicht verwendet', () => {
  const st = normTile({ ...smopi, o: 'EnBW mobility+ AG und Co.KG' }, 'afir');
  attachOSM([st], new Map([['197_44', [[49.43090, 11.04338, 'HPC Ladestation', 'EnBW Energie Baden-Württemberg AG', 175, '', '', {}]]]]), true);
  assert.equal(st.osm.cap, null); assert.equal(st.siteName, undefined, 'generischer Name');
  assert.match(pointsInfo(st, 2).notes.join(' '), /175 unplausibel/);
});

// 2.7: OSM-Ergänzung – nur eindeutig identifizierte, nicht abgedeckte Ladestationen; Säulen eines Standorts zusammengefasst
import { osmSupplements } from '../app/js/sites.js';
test('OSM-Ergänzung: Lücke der Primärquellen wird auswählbare Station, Abgedecktes nicht doppelt', () => {
  const cs = new Map([['197_44', { c: [
    [49.452917, 11.014253, '', '', null, '', '', { b: 'Shell Recharge' }], [49.452938, 11.014269, '', '', null, '', '', { b: 'Shell Recharge' }],
    [49.452969, 11.014177, '', '', null, '', '', { b: 'Shell Recharge' }], [49.452948, 11.014162, '', '', null, '', '', { b: 'Shell Recharge' }],
    [49.4457, 11.0078, '', 'Allego', 4, '', '', { dc: 1, kw: 150 }],          // abgedeckt durch AFIR-Station (gleiche Stelle)
    [49.4600, 11.0300, '', '', null, '', '', {}],                              // ohne Betreiber/Marke: nicht eindeutig
    [49.4650, 11.0350, '', 'Privat GmbH', 2, '', '', { a: 'private' }],         // privat: nicht aufnehmen
    [49.4700, 11.0400, 'Hotel X', 'EnBW', 2, '', '', { s: 2, dc: 1, kw: 300 }], // eindeutig, nicht in Primärquellen
  ], a: [] }]]);
  const primary = [{ id: 'afir:1', op: 'Allego', name: 'Allego', lat: 49.4457, lon: 11.00773, groups: [] }];
  const sup = osmSupplements(primary, cs, ['197_44']);
  assert.equal(sup.length, 2);
  const shell = sup.find(s => /Shell/.test(s.op));
  assert.equal(shell.nObj, 4); assert.equal(shell.groups[0].cur, 'unk'); assert.equal(shell.supplement, true); assert.equal(shell.src, 'osm');
  const enbw = sup.find(s => /EnBW/.test(s.op));
  assert.equal(enbw.groups[0].cur, 'dc'); assert.equal(enbw.groups[0].kw, 300); assert.equal(enbw.name, 'Hotel X');
});
