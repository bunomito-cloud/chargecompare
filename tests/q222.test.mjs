// 2.22: Orts-/PLZ-Vorschläge – ab 3 Zeichen, höchstens 5, tippfehlertolerant, Name mit Region/Land, PLZ, gewählter Vorschlag ohne Geocodierung
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildIndex, addZips, suggest, norm, dist, pickedPlace } from '../app/js/places.js';
const data = { admin: { DE: { '02': 'Bayern', '05': 'Hessen', '16': 'Berlin' }, AT: { '09': 'Wien', '07': 'Tirol' }, IT: { '20': 'Venetien' } }, p: [
  ['Berlin', 52.52, 13.405, 'DE', '16', 3426354], ['Wien', 48.2085, 16.3721, 'AT', '09', 1691468, 'Vienna'], ['Nürnberg', 49.4542, 11.0775, 'DE', '02', 518365],
  ['Fürth', 49.4759, 10.9886, 'DE', '02', 132036], ['Fürth', 49.6508, 8.7847, 'DE', '05', 11181], ['Frensdorf', 49.8167, 10.8667, 'DE', '02', 4827],
  ['Venedig', 45.4371, 12.3326, 'IT', '20', 51298, 'Venezia'], ['Innsbruck', 47.2626, 11.3945, 'AT', '07', 112467], ['Fürstenfeldbruck', 48.1789, 11.2549, 'DE', '02', 34000],
  ['Fürstenzell', 48.52, 13.32, 'DE', '02', 7800], ['Fürsteneck', 48.71, 13.46, 'DE', '02', 1000], ['Fürth am Berg', 50.2, 11.1, 'DE', '02', 1000]] };
const idx = addZips(buildIndex(data), { z: [['96158', 'Frensdorf', 49.8167, 10.8667, 'DE', 'Bayern'], ['90762', 'Fürth', 49.47, 10.99, 'DE', 'Bayern'], ['90763', 'Fürth', 49.46, 10.98, 'DE', 'Bayern'], ['6020', 'Amras', 47.25, 11.41, 'AT', 'Tirol'], ['6020', 'Innsbruck', 47.26, 11.39, 'AT', 'Tirol']] });
const L = q => suggest(idx, q).map(x => x.label);
test('ab 3 Zeichen, höchstens 5, Name mit Region und Land', () => {
  assert.deepEqual(suggest(idx, 'Fü'), []);
  const r = L('Für'); assert.ok(r.length <= 5 && r.length >= 4); assert.equal(r[0], 'Fürth, Bayern, Deutschland');
  assert.ok(r.includes('Fürth, Hessen, Deutschland'), 'gleichnamige Orte durch Region unterscheidbar');
});
test('Umlaute/ß und Tippfehler tolerant; deutsche und Originalnamen', () => {
  assert.equal(L('Fuerth')[0], 'Fürth, Bayern, Deutschland'); assert.equal(L('furth')[0], 'Fürth, Bayern, Deutschland');
  assert.equal(L('Nürnbrg')[0], 'Nürnberg, Bayern, Deutschland'); assert.equal(L('Nuernberg')[0], 'Nürnberg, Bayern, Deutschland');
  assert.equal(L('Frensdof')[0], 'Frensdorf, Bayern, Deutschland'); assert.equal(L('Insbruck')[0], 'Innsbruck, Tirol, Österreich');
  assert.equal(L('Venezia')[0], 'Venedig, Venetien, Italien'); assert.equal(L('Vienna')[0], 'Wien, Wien, Österreich');
  assert.deepEqual(L('xqzw'), []);
  assert.ok(dist('nurnbrg', 'nurnberg') === 1 && norm('Straße Müller') === 'strasse muller');
});
test('PLZ ab 3 Ziffern, exakte PLZ zuerst', () => {
  assert.deepEqual(L('961'), ['96158 Frensdorf, Bayern, Deutschland']);
  assert.equal(L('90763')[0], '90763 Fürth, Bayern, Deutschland'); assert.equal(L('907').length, 2);
  assert.equal(L('602')[0], '6020 Innsbruck, Tirol, Österreich');
});
test('gewählter Vorschlag wird ohne erneute Geocodierung verwendet; geänderter Text nicht', () => {
  const x = suggest(idx, 'Frensd')[0];
  const el = { value: x.label, dataset: { ac: JSON.stringify({ label: x.label, lat: x.lat, lon: x.lon, short: x.short, name: x.name, cc: x.cc }) } };
  assert.deepEqual(pickedPlace(x.label, [el]), { lat: 49.8167, lon: 10.8667, short: 'Frensdorf', name: 'Frensdorf', label: x.label, cc: 'DE', src: 'geonames' });
  assert.equal(pickedPlace('Frensdorf 2', [{ ...el, value: 'Frensdorf 2' }]), null);
});
test('Einbindung: beide Modi, Start/Ziel/Zwischenziel, Quellenhinweis, keine Nominatim-Abfrage je Tastendruck', () => {
  const app = fs.readFileSync(new URL('../app/js/app.js', import.meta.url), 'utf8'), pl = fs.readFileSync(new URL('../app/js/places.js', import.meta.url), 'utf8');
  assert.match(app, /for \(const sel of \['#place', '#from', '#to'\]\) attachAutocomplete/); assert.match(app, /attachAutocomplete\(d\.querySelector\('\.viaIn'\)\)/);
  assert.doesNotMatch(pl, /https?:\/\/[^'"`]*(nominatim|photon)/i, 'keine externe Abfrage');
  for (const f of ['../app/index.html', '../app/tesla/index.html']) assert.match(fs.readFileSync(new URL(f, import.meta.url), 'utf8'), /GeoNames/);
});
