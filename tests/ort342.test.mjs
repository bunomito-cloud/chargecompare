// 3.4.2 Ortssuche: Ausfall des Ortsdienstes endet nicht mehr in einer Sackgasse, wenn der Ort im lokalen Verzeichnis genau passt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex, addZips, exactPlace } from '../app/js/places.js';
const idx = addZips(buildIndex({ admin: { DE: { '02': 'Bayern', '01': 'Baden-Württemberg' } }, p: [['Bamberg', 49.9, 10.9, 'DE', '02', 77000], ['Neustadt', 49.6, 10.6, 'DE', '02', 12000], ['München', 48.14, 11.58, 'DE', '02', 1500000]] }), { z: [['96047', 'Bamberg', 49.89, 10.88, 'DE', 'Bayern']] });
test('Genau passender Name oder PLZ wird gefunden, Ähnliches nicht stillschweigend übernommen', () => {
  assert.equal(exactPlace(idx, 'bamberg').lat, 49.9); assert.equal(exactPlace(idx, 'Muenchen').name, 'München'); assert.equal(exactPlace(idx, 'Bamberg, Bayern, Deutschland').cc, 'DE'); assert.equal(exactPlace(idx, '96047').name, '96047 Bamberg');
  for (const q of ['Bamburg', 'Bamb', '96048', 'Bamberg, Hauptstraße 3', '']) assert.equal(exactPlace(idx, q), null, q);
});
