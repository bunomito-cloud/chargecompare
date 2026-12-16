// 2.21: OCM-Dubletten mit Kartenanbieter-, historischem oder Familiennamen auch in Ländern mit amtlichem Register (DE)
// – reale Paare aus der Betreiberanalyse 2.21; Schutz gegen andere Straße, Autobahn, andere Stromart, echte Fremdbetreiber
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs';
import { aliasDuplicate, HISTORIC_NAME, sameFamily } from '../app/js/sites.js';
const P = (op, addr, cur, lat = 50, lon = 10) => ({ op, name: op, addr, lat, lon, groups: cur.map(c => ({ cur: c })) });
test('reale Paare ≤ 80 m werden als Dublette erkannt', () => {
  assert.ok(aliasDuplicate(P('ladenetz.de', 'Pacellistr. 1a, 80333 München', ['ac']), P('SWM Versorgungs GmbH', 'Pacellistraße 1, 80333 München', ['ac']), 62));
  assert.ok(aliasDuplicate(P('Stromnetz Hamburg', 'Heidi-Kabel-Platz 2, 20099 Hamburg', ['ac']), P('Hamburger Energiewerke Mobil GmbH', 'Heidi-Kabel-Platz, 20099 Hamburg', ['ac']), 44));
  assert.ok(aliasDuplicate(P('Stromnetz Hamburg', 'Banksstraße 28, 20097 Hamburg', ['dc', 'ac']), P('Hamburger Energiewerke Mobil GmbH', 'Banksstr 26, 20097 Hamburg', ['dc']), 60));
  assert.ok(aliasDuplicate(P('be emobil', 'Voßstraße 24, 10117 Berlin', ['ac']), P('Berliner Stadtwerke GmbH', 'Voßstr. 24, 10117 Berlin', ['ac']), 59));
  assert.ok(aliasDuplicate(P('RheinEnergie AG', 'Johannisstraße 76-80, 50668 Köln', ['ac']), P('TankE GmbH', 'Johannisstraße 74, 50667 Köln', ['ac']), 66));
  assert.ok(aliasDuplicate(P('Innogy SE (RWE eMobility)', 'Hauptstr. 3, 10827 Berlin', ['ac']), P('Berliner Stadtwerke GmbH', 'Hauptstraße 3, 10827 Berlin', ['ac']), 50));
});
test('keine Dublette: über 80 m, andere Straße, Autobahn, andere Stromart, aktiver Fremdbetreiber', () => {
  const reg = P('Hamburger Energiewerke Mobil GmbH', 'Banksstr 26, 20097 Hamburg', ['dc']);
  assert.ok(!aliasDuplicate(P('Stromnetz Hamburg', 'Banksstraße 28, 20097 Hamburg', ['dc']), reg, 95), '> 80 m');
  assert.ok(!aliasDuplicate(P('Stromnetz Hamburg', 'Amsinckstraße 1, 20097 Hamburg', ['dc']), reg, 60), 'andere Straße');
  assert.ok(!aliasDuplicate({ ...P('Vattenfall InCharge', 'Rastanlage Stillhorn A1', ['dc']), name: 'Rastanlage Stillhorn Ost' }, P('Hamburger Energiewerke', 'Rastanlage Stillhorn West A1', ['dc']), 70), 'Autobahn');
  assert.ok(!aliasDuplicate(P('be emobil', 'Voßstraße 24, 10117 Berlin', ['dc']), P('Berliner Stadtwerke GmbH', 'Voßstr. 24, 10117 Berlin', ['ac']), 40), 'andere Stromart');
  assert.ok(!aliasDuplicate(P('EnBW (D)', 'Urbanstraße 20, 70182 Stuttgart', ['ac']), P('eze.network GmbH', 'Urbanstraße 20, 70182 Stuttgart', ['ac']), 60), 'EnBW ist aktiver Betreiber, keine Nachfolge belegt');
  for (const n of ['E.ON Drive', 'Berliner Stadtwerke GmbH', 'Hamburger Energiewerke Mobil GmbH', 'EnBW (D)']) assert.ok(!HISTORIC_NAME.test(n), n);
  assert.ok(sameFamily('TankE GmbH', 'RheinEnergie AG') && !sameFamily('TankE GmbH', 'SWM'));
});
test('Register-Länder nutzen die Regel (nearWide)', () => {
  const src = fs.readFileSync(new URL('../app/js/data.js', import.meta.url), 'utf8');
  assert.match(src, /sameOperator\(s\.op, m\.op\)\)\) \|\| aliasDuplicate\(s, m, d\)\) return true;/);
});
