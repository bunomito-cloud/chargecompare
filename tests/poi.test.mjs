// Unit-Tests Infrastruktur (2.4): Öffnungszeiten, Flächenabstand, Zusammenfassung – ohne Netz.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseOH, ohState, distToPoly, comfortOf, comfortScore, toiletAny, foodAny, shopAny, toiletText } from '../app/js/poi.js';

const at = (s) => new Date(s); // lokale Zeit
test('Öffnungszeiten: übliche Formen', () => {
  assert.equal(ohState('Mo-Sa 07:00-20:00', at('2026-12-12T10:00')).open, true);          // Samstag
  assert.equal(ohState('Mo-Sa 07:00-20:00', at('2026-12-13T10:00')).open, false);         // Sonntag
  assert.match(ohState('Mo-Sa 07:00-20:00', at('2026-12-13T10:00')).text, /öffnet Mo 07:00/);
  assert.equal(ohState('24/7', at('2026-12-13T03:00')).text, 'durchgehend geöffnet');
  assert.equal(ohState('Mo-Fr 08:00-12:00,14:00-18:00', at('2026-12-14T13:00')).open, false);
  assert.match(ohState('Mo-Fr 08:00-12:00,14:00-18:00', at('2026-12-14T13:00')).text, /öffnet 14:00/);
  assert.equal(ohState('Mo-Fr 08:00-18:00, Sa 09:00-12:00', at('2026-12-12T11:00')).open, true);
  assert.equal(ohState('Mo-Su 18:00-02:00', at('2026-12-13T01:00')).open, true);           // über Mitternacht
  assert.equal(ohState('Mo-Sa 07-20', at('2026-12-12T19:59')).until, 20 * 60);
  assert.equal(ohState('Mo-Sa 08:00-20:00; PH off', at('2026-12-12T09:00')).open, true);
  assert.match(ohState('Mo-Sa 08:00-20:00; PH off', at('2026-12-12T09:00')).text, /Feiertagen/);
  assert.equal(ohState('Mo-Fr 08:00-18:00; We off', at('2026-12-16T10:00')).open, false); // spätere Regel gewinnt
  assert.equal(ohState('Mo,We,Fr 09:00-12:00', at('2026-12-16T10:00')).open, true);
});
test('Öffnungszeiten: unbekannt bleibt unbekannt (nie „geschlossen“)', () => {
  assert.deepEqual(ohState('', at('2026-12-12T10:00')), { known: false, text: 'Öffnungszeiten unbekannt' });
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
