// 3.9.0: Gebiete der Länderquellen (app/js/region.js) gegen die mitgelieferten Grenzen: Kein Ausfall im Land bleibt ungemeldet, im Landesinneren der Nachbarn erscheint keine falsche Meldung.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { AREA, inArea, prep, countryAt } from '../app/js/region.js';
const g = prep(JSON.parse(fs.readFileSync(new URL('../app/data/geo/regions.json', import.meta.url), 'utf8')));
test('Jeder Punkt des Landes liegt im Gebiet seiner Quelle', () => {
  const n = {}; for (let la = 41; la <= 55.2; la += .05) for (let lo = -5.4; lo <= 15.2; lo += .05) { const cc = countryAt(g, la, lo, 0); if (!AREA[cc]) continue; n[cc] = (n[cc] || 0) + 1; assert.ok(inArea(AREA[cc], la, lo), `${cc} ${la.toFixed(2)}, ${lo.toFixed(2)}`); }
  for (const [cc, min] of [['DE', 15000], ['FR', 20000], ['NL', 1500], ['CH', 1500]]) assert.ok(n[cc] > min, `${cc}: ${n[cc]}`);
});
test('Orte im Landesinneren der Nachbarn liegen außerhalb', () => {
  for (const [land, orte] of Object.entries({ FR: [[49.4, 9], [50.8, 7.2], [47.3, 8.4], [48.1, 11.5], [51.5, 7], [50.1, 8.7]], NL: [[50.94, 6.96], [50.85, 4.35], [51.45, 7]], CH: [[48, 7.85], [47.73, 10.31], [47.27, 11.4], [48.4, 10]], DE: [[47.07, 15.44], [47.27, 11.2], [46.62, 14.3], [47.38, 8.54], [48.58, 7.4], [50.08, 14.43], [50.85, 4.35]] }))
    for (const [la, lo] of orte) assert.ok(!inArea(AREA[land], la, lo), `${land} ${la}, ${lo}`);
});
