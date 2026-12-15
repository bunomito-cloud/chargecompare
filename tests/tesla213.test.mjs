// 2.13.2 Regressionstest: Tesla-Supercharger-Erkennung für das Tesla-T auf der Karte (darf nicht erneut verloren gehen)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isSC } from '../app/js/core.js';
const st = (o) => ({ isTesla: false, src: 'afir', groups: [], ...o });
test('Supercharger (AFIR, Tesla, DC 250 kW) erkannt', () => assert.equal(isSC(st({ isTesla: true, op: 'Tesla, Inc.', groups: [{ cur: 'dc', kw: 250 }] })), true));
test('Supercharger aus Kilowatt Index erkannt (auch ohne Leistung)', () => assert.equal(isSC(st({ isTesla: true, kwi: { id: 1 }, groups: [] })), true));
test('OCM „Tesla (including non-tesla)“ DC 150 kW erkannt', () => assert.equal(isSC(st({ src: 'ocm', isTesla: true, groups: [{ cur: 'dc', kw: 150 }] })), true));
test('Destination Charger (Tesla, nur AC) ohne T', () => assert.equal(isSC(st({ src: 'ocm', isTesla: true, groups: [{ cur: 'ac', kw: 22 }] })), false));
test('Tesla ohne bekannte Leistung und ohne KWI: nicht eindeutig → kein T', () => assert.equal(isSC(st({ src: 'osm', isTesla: true, groups: [] })), false));
test('Fremdanbieter mit DC (Ionity) ohne T', () => assert.equal(isSC(st({ op: 'IONITY', groups: [{ cur: 'dc', kw: 350 }] })), false));
test('T unabhängig von Preis/Belegung/Zahlung (keine Abhängigkeit von offer/status)', () => {
  const base = st({ isTesla: true, groups: [{ cur: 'dc', kw: 250 }] });
  for (const extra of [{ status: null }, { status: { src: 'ocm', code: 100 } }, { offer: null }, { payCaps: [] }]) assert.equal(isSC({ ...base, ...extra }), true);
});
