// Unit-Tests Infrastruktur (2.4): Öffnungszeiten, Flächenabstand, Zusammenfassung – ohne Netz.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseOH, ohState, distToPoly, comfortOf, comfortScore, toiletAny, foodAny, shopAny, toiletText } from '../app/js/poi.js';

const at = (s) => new Date(s + ':00+01:00'); // Ortszeit Mitteleuropa (Winterzeit) – unabhängig von der Zeitzone des Testrechners
test('Öffnungszeiten: übliche Formen', () => {
  assert.equal(ohState('Mo-Sa 07:00-20:00', at('2026-12-12T10:00')).open, true);          // Samstag
  assert.equal(ohState('Mo-Sa 07:00-20:00', at('2026-12-13T10:00')).open, false);         // Sonntag
  assert.match(ohState('Mo-Sa 07:00-20:00', at('2026-12-13T10:00')).text, /öffnet morgen 07:00/);
  assert.equal(ohState('24/7', at('2026-12-13T03:00')).text, 'durchgehend geöffnet');
  assert.equal(ohState('Mo-Fr 08:00-12:00,14:00-18:00', at('2026-12-14T13:00')).open, false);
  assert.match(ohState('Mo-Fr 08:00-12:00,14:00-18:00', at('2026-12-14T13:00')).text, /öffnet 14:00/);
  assert.equal(ohState('Mo-Fr 08:00-18:00, Sa 09:00-12:00', at('2026-12-12T11:00')).open, true);
  assert.equal(ohState('Mo-Su 18:00-02:00', at('2026-12-13T01:00')).open, true);           // über Mitternacht
  assert.equal(ohState('Mo-Sa 07-20', at('2026-12-12T19:59')).until, 20 * 60);
  assert.equal(ohState('Mo-Sa 08:00-20:00; PH off', at('2026-12-12T09:00')).open, true);
  assert.equal(ohState('Mo-Fr 08:00-18:00; We off', at('2026-12-16T10:00')).open, false); // spätere Regel gewinnt
  assert.equal(ohState('Mo,We,Fr 09:00-12:00', at('2026-12-16T10:00')).open, true);
});
test('Öffnungszeiten: Feiertage, Ortszeit, nächste Öffnung', () => {
  // 25.12.2026 (Fr) ist bundesweit Feiertag
  const x = ohState('Mo-Sa 07:00-20:00; Su,PH off', at('2026-12-25T10:00'));
  assert.equal(x.open, false); assert.equal(x.known, true); assert.match(x.text, /1\. Weihnachtstag/);
  assert.match(x.text, /öffnet Sa 26\.12\. 07:00 \(Feiertag, ungewiss\)|öffnet Mo 28\.12\. 07:00/); // 26.12. ist ebenfalls PH -> geschlossen -> Mo
  assert.match(ohState('Mo-Sa 07:00-20:00; Su,PH off', at('2026-12-24T21:00')).text, /öffnet Mo 28\.12\. 07:00/);
  // Feiertag ohne PH-Angabe: Öffnung ungewiss (nicht „geöffnet“ als gesichert)
  const u = ohState('Mo-Sa 07:00-20:00', at('2026-12-25T10:00'));
  assert.equal(u.known, false); assert.equal(u.open, true); assert.match(u.text, /Feiertag, Öffnung ungewiss/);
  // PH mit eigenen Zeiten
  assert.equal(ohState('Mo-Fr 08:00-18:00; PH 10:00-14:00', at('2026-12-25T12:00')).open, true);
  assert.equal(ohState('Mo-Fr 08:00-18:00; PH 10:00-14:00', at('2026-12-25T15:00')).open, false);
  // regionaler Feiertag (Allerheiligen, nur einige Länder) -> ungewiss
  const ah = ohState('Mo-Sa 08:00-20:00', new Date('2027-11-01T10:00:00+01:00'));
  assert.equal(ah.known, false); assert.match(ah.text, /Allerheiligen/);
  // Österreich: 8.12. Feiertag, Deutschland nicht
  assert.equal(ohState('Mo-Sa 08:00-20:00; PH off', at('2026-12-08T10:00'), { cc: 'AT' }).open, false);
  assert.equal(ohState('Mo-Sa 08:00-20:00; PH off', at('2026-12-08T10:00'), { cc: 'DE' }).open, true);
  // Ortszeit statt Gerätezeit: 22:30 UTC = 23:30 MEZ
  assert.equal(ohState('Mo-Su 08:00-23:00', new Date('2026-12-14T22:30:00Z')).open, false);
  // über Mitternacht vom Vortag, Ferien gekennzeichnet
  assert.equal(ohState('Fr 20:00-03:00', at('2026-12-12T02:00')).open, true);
  assert.match(ohState('Mo-Fr 08:00-18:00; SH Mo-Fr 09:00-12:00', at('2026-12-14T10:00')).text, /Schulferien/);
});
test('Öffnungszeiten: unbekannt bleibt unbekannt (nie „geschlossen“)', () => {
  assert.deepEqual(ohState('', at('2026-12-12T10:00')), { known: false, text: 'Öffnungszeiten unbekannt' });
  assert.match(ohState('Mo-Fr 08:00-18:00; Dec 24 off', at('2026-12-14T10:00')).text, /nicht auswertbar/);
  const s = ohState('Apr-Oct Mo-Su 10:00-18:00', at('2026-12-12T10:00'));
  assert.equal(s.known, false); assert.match(s.text, /Apr-Oct/);
  assert.equal(ohState('sunrise-sunset', at('2026-12-12T10:00')).known, false);
  assert.equal(parseOH('Mo-Fr 25:00-26:00'), null);
});
test('Abstand zu Flächen', () => {
  const sq = [49.496, 10.99, 49.496, 10.992, 49.498, 10.992, 49.498, 10.99, 49.496, 10.99];
  assert.equal(distToPoly({ lat: 49.497, lon: 10.991 }, sq), 0);
  const d = distToPoly({ lat: 49.495, lon: 10.991 }, sq);
  assert.ok(d > 105 && d < 117, String(d)); // 0,001° Breite ≈ 111 m
});
test('Zusammenfassung: Umkreis, Kategorien, Toilette im Betrieb, Dach', () => {
  const st = { lat: 49.4944, lon: 10.9944 };
  const recs = [
    ['t', 'wc', 49.495, 10.995, '', '', { a: 'customers', f: 'no', w: 'yes' }],
    ['c', 'bakery', 49.4945, 10.996, 'Der Beck', 'Mo-Sa 07:00-20:00'],
    ['r', 'restaurant', 49.493, 10.993, 'Land in Sonne', '', { wc: 'yes' }],
    ['s', 'supermarket', 49.50, 11.01, 'weit weg', ''],
    ['d', 'cs:yes', 49.4944, 10.9944, '', ''],
    ['g', 'park', 49.497, 10.991, 'Stadtpark', '', { id: 'w100', p: [49.496, 10.99, 49.496, 10.992, 49.498, 10.992, 49.498, 10.99, 49.496, 10.99] }],
    ['g', 'park', 49.497, 10.991, 'Stadtpark', '', { id: 'w100', p: [49.496, 10.99, 49.496, 10.992, 49.498, 10.992, 49.498, 10.99, 49.496, 10.99] }], // Duplikat aus Nachbarkachel
  ];
  const cf = comfortOf(st, recs, 500, at('2026-12-12T10:00'));
  assert.equal(cf.items.length, 5);
  assert.ok(toiletAny(cf) && foodAny(cf) && !shopAny(cf));
  assert.equal(cf.wcIn.length, 1);
  assert.ok(cf.covered);
  assert.equal(cf.has.c[0].state.open, true);
  assert.equal(cf.has.r[0].state.known, false);
  assert.ok(comfortScore(cf) >= 4);
  assert.equal(toiletText(cf.has.t[0]), 'nur für Kunden · kostenlos · rollstuhlgerecht');
  assert.match(toiletText({ kat: 't', x: {} }), /Zugang unbekannt · Gebühr unbekannt/);
  const small = comfortOf(st, recs, 100, at('2026-12-12T10:00'));
  assert.ok(small.items.every(i => i.d <= 100));
});

import { checkAge, ONSITE_M } from '../app/js/poi.js';
test('2.6: direkt am Standort vs. Umgebung, nächstgelegen vs. nächstgelegen geöffnet, Filialen getrennt', () => {
  // Generisches Szenario (keine Sonderlösung): gleichnamige Bäckereien an verschiedenen Adressen bleiben getrennte Einträge
  const st = { lat: 49.4317, lon: 11.0443, addr: 'Musterstraße 5, 90441 Nürnberg', cc: 'DE' };
  const recs = [
    ['s', 'bakery', 49.43153, 11.04452, 'Bäckerei A', '', { id: 'n1', ad: 'Musterstraße 5, 90441 Nürnberg' }],
    ['s', 'bakery', 49.43545, 11.04269, 'Bäckerei A', 'Mo-Sa 07:00-20:00; PH,Su off', { id: 'n2', ad: 'Andere Straße 1, 90441 Nürnberg' }],
    ['s', 'bakery', 49.42778, 11.04275, 'Bäckerei B', 'Mo-Fr 06:30-18:30; Sa 07:00-14:00; Su 07:00-17:00', { id: 'n3', ad: 'Hauptstraße 112, 90441 Nürnberg', web: 'https://example.org/filialen', cd: '2021-03-01' }],
    ['s', 'supermarket', 49.4318, 11.0446, 'Markt', 'Mo-Sa 07:00-20:00; Su,PH off', { id: 'n4', ad: 'Musterstraße 5, 90441 Nürnberg' }],
  ];
  const cf = comfortOf(st, recs, 500, new Date('2026-12-13T10:00:00+01:00')); // Sonntag
  const byId = Object.fromEntries(cf.items.map(i => [i.key, i]));
  assert.equal(cf.items.length, 4);
  assert.ok(byId.n1.onsite && byId.n1.sameAddr); assert.ok(byId.n4.onsite);
  assert.ok(!byId.n2.onsite && !byId.n3.onsite);
  assert.equal(byId.n1.state.known, false, 'ohne Öffnungszeiten: unbekannt, nicht geschlossen');
  assert.equal(byId.n2.state.open, false); assert.equal(byId.n3.state.open, true);
  assert.equal(cf.best.s.near.key, 'n4'); assert.equal(cf.best.s.open.key, 'n3');
  assert.ok(ONSITE_M <= 100);
  assert.equal(checkAge('2021-03-01', new Date('2026-12-13')).old, true);
  assert.equal(checkAge('2026-01', new Date('2026-12-13')).old, false);
  assert.equal(checkAge('', new Date()), null);
});
