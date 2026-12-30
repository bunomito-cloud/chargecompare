// 3.8.1: Ein fremder Schnelllader dicht neben einem anderen Betreiber fehlte ganz. Erfundene Koordinaten und Namen.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { osmSupplements, shortOp } from '../app/js/sites.js';
const at = 49.4521, lon = 11.0767, near = m => at + m / 111320;
const prim = (op, src, cur = 'dc') => ({ lat: at, lon, op, src, name: op, groups: [{ cur }] });
const run = (stations, ...rows) => osmSupplements(stations, new Map([['t', { c: rows }]]), ['t']);
const cs = (m, name, op, x = {}) => [near(m), lon, name, op, 4, '', '', x];

test('verschiedene Betreiber 48 m nebeneinander bleiben beide sichtbar; die Bezeichnung macht den Schnelllader zu DC', () => {
  const out = run([prim('Tesla', 'kwi')], cs(48, 'Hypercharger Musterort', 'Musterwerke AG', { a: 'yes' }));
  assert.equal(out.length, 1); assert.equal(out[0].op, 'Musterwerke AG'); assert.equal(out[0].groups[0].cur, 'dc');
});
test('gilt auch neben Open Charge Map und Südtiroler Registerdaten', () => {
  for (const src of ['ocm', 'odh']) assert.equal(run([prim('Nordstrom Energie', src)], cs(30, '', 'Musterwerke AG', { dc: 1 })).length, 1, src);
});
test('derselbe, unbekannter oder nur als Kartenanbieter genannter Betreiber bleibt eine Station', () => {
  for (const [p, o] of [['Musterwerke AG', 'Musterwerke'], ['', 'Musterwerke AG'], ['Tesla', ''], ['Musterwerke AG', 'Plugsurfing']]) assert.equal(run([prim(p, 'ocm')], cs(40, '', o, { dc: 1 })).length, 0, `${p}/${o}`);
});
test('amtliches Register: abweichender Name an derselben Säule erzeugt keine Dublette – Tesla ist nie dieselbe Säule', () => {
  assert.equal(run([prim('Stadtwerke Beispiel', 'afir')], cs(20, '', 'SWB Versorgung', { dc: 1 })).length, 0);
  assert.equal(run([prim('Tesla', 'afir')], cs(20, '', 'Musterwerke AG', { dc: 1 })).length, 1);
});
test('ohne Hinweis auf Schnellladen wird keine Stromart erfunden', () => {
  assert.equal(run([], cs(0, 'Ladestation am Markt', 'Musterwerke AG'))[0].groups[0].cur, 'unk');
});
test('Anzeigename: ein nach einem Land benannter Anbieter bleibt von der Ortsangabe unterscheidbar', () => {
  assert.equal(shortOp('Salzburg AG'), 'Salzburg AG'); assert.equal(shortOp('Musterwerke AG'), 'Musterwerke');
});
