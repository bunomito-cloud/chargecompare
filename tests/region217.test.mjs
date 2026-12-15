// 2.17 Länderzuordnung: Registerstationen außerhalb des Registerlandes (IRVE-Station in Luxemburg) eindeutig korrigiert, grenznah unverändert
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs';
import { prep, placeStation } from '../app/js/region.js';
const url = 'https://bunomito-cloud.github.io/chargecompare/data/geo/regions.json';
test('IRVE-Station in Luxemburg-Stadt → LU, Ursprungsangabe bleibt erhalten', async () => {
  const g = prep(await (await fetch(url)).json());
  const st = placeStation(g, { src: 'fr', cc: 'FR', lat: 49.58367, lon: 6.12295 });
  assert.equal(st.cc, 'LU'); assert.equal(st.ccWas, 'FR');
  const fr = placeStation(g, { src: 'fr', cc: 'FR', lat: 48.8566, lon: 2.3522 }); assert.equal(fr.cc, 'FR');
  const near = placeStation(g, { src: 'fr', cc: 'FR', lat: 49.4675, lon: 6.0999 }); assert.equal(near.cc, 'FR', 'grenznah: Angabe der Quelle bleibt');
  const rhein = placeStation(g, { src: 'afir', cc: 'DE', lat: 47.55331, lon: 7.65836 }); assert.equal(rhein.cc, 'DE', 'AFIR-Station Grenzach-Wyhlen (Hochrhein) bleibt DE');
  const ocm = placeStation(g, { src: 'ocm', cc: 'DE', lat: 47.0502, lon: 8.3093 }); assert.equal(ocm.cc, 'CH', 'Community-Quelle mit falschem Land weiter korrigiert');
});
