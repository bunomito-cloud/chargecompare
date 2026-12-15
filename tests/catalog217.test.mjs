// 2.17 Katalog: A22 rEVcharge (Leistungsklassen, nur A22, Tesla getrennt), IKB e-laden (Eigen-/Partnernetz, Kundenrabatt nur Eigennetz)
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs';
import { offersFor } from '../app/js/data.js';
const catalog = { ...JSON.parse(fs.readFileSync(new URL('../app/data/contracts/catalog.json', import.meta.url))), status: {} };
const now = new Date('2026-11-08T08:00:00+01:00');
const st = (op, cc, cur, kw, extra = {}) => ({ id: op + cur + kw, src: 'ocm', op, name: op, addr: '', lat: 46.6, lon: 11.5, cc, groups: [{ n: 2, cur, kw, conn: ['ccs'], r: [] }], rates: [], extra: [], ...extra });
const off = (s, mine, pid) => offersFor(s, { date: now, now, filters: { current: 'any', minKw: 0 }, research: [], profile: { visa: true, mastercard: true, tesla: true }, fxRates: {}, contracts: { catalog, mine } }).all.find(o => o.providerId === pid && o.energy != null);
test('A22: Tarifklassen nach Leistung, nur mit rEVcharge-Profil', () => {
  assert.equal(off(st('Autostrada del Brennero S.p.A.', 'IT', 'dc', 150), { a22: 'app' }, 'a22').energy, 0.43);
  assert.equal(off(st('Autostrada del Brennero S.p.A.', 'IT', 'dc', 50), { a22: 'app' }, 'a22').energy, 0.38);
  assert.equal(off(st('Autostrada del Brennero S.p.A.', 'IT', 'ac', 43), { a22: 'app' }, 'a22').energy, 0.38);
  assert.equal(off(st('Brennerautobahn', 'IT', 'ac', 22), { a22: 'app' }, 'a22').energy, 0.33);
  assert.ok(!off(st('Autostrada del Brennero S.p.A.', 'IT', 'dc', 150), {}, 'a22'), 'ohne Profil kein App-Preis');
  assert.ok(!off(st('Tesla', 'IT', 'dc', 250, { isTesla: true }), { a22: 'app' }, 'a22'), 'Tesla am selben Standort nicht');
  assert.ok(!off(st('Neogy', 'IT', 'dc', 150), { a22: 'app' }, 'a22'), 'keine Übertragung auf fremde Betreiber');
});
test('IKB: Eigennetz/Partnernetz, Kundenrabatt nur im Eigennetz, nicht an Fremdbetreibern', () => {
  const own = st('e-laden Tirol GmbH', 'AT', 'ac', 22), ownDc = st('e-laden Tirol GmbH', 'AT', 'dc', 100), part = st('da emobil', 'AT', 'dc', 100), foreign = st('SMATRICS', 'AT', 'dc', 100);
  assert.equal(off(own, { ikb: 'card' }, 'ikb').energy, 0.39); assert.equal(off(ownDc, { ikb: 'card' }, 'ikb').energy, 0.54);
  assert.equal(off(part, { ikb: 'card' }, 'ikb').energy, 0.69);
  assert.equal(off(own, { ikb: 'kunde' }, 'ikb').energy, 0.351); assert.equal(off(part, { ikb: 'kunde' }, 'ikb').energy, 0.69);
  assert.ok(!off(foreign, { ikb: 'card' }, 'ikb'), 'SMATRICS ist kein IKB-Partner');
  assert.ok(!off(own, {}, 'ikb'), 'keine automatische Profilaktivierung');
  assert.equal(off(ownDc, { ikb: 'card' }, 'ikb').minute.from, 60);
});
