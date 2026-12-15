// 2.16 Katalog: Gremo na elektriko (Obergrenze über Tarifzonen, Gebühr je Ladevorgang), SMATRICS-Vertragstarife, Alperia ohne künstliche Aktualisierung
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs';
import { offersFor } from '../app/js/data.js';
import { costOf, CAR_DEFAULTS, STATUS } from '../app/js/core.js';
const catalog = { ...JSON.parse(fs.readFileSync(new URL('../app/data/contracts/catalog.json', import.meta.url))), status: {} };
const now = new Date('2026-12-16T12:00:00+01:00');
const st = (op, cc, lat, lon, cur, kw) => ({ id: op + kw, src: 'ocm', op, name: op, addr: '', lat, lon, cc, groups: [{ n: 2, cur, kw, conn: ['ccs'], r: [] }], rates: [], extra: [] });
const run = (s, mine = {}) => offersFor(s, { date: now, now, filters: { current: 'any', minKw: 0 }, research: [], profile: { visa: true, mastercard: true }, fxRates: {}, contracts: { catalog, mine } });
test('GNE ohne Registrierung: Obergrenze je Leistungsklasse + Gebühr je Ladevorgang, Zahlungsweg unbelegt', () => {
  const ac = run(st('Gremo na elektriko', 'SI', 46.05, 14.5, 'ac', 22)).all.find(o => o.providerId === 'gne');
  assert.equal(ac.energyHi ?? ac.energy, 0.45); assert.equal(ac.upTo, true); assert.equal(ac.session, 0.5); assert.ok(ac.payOk !== true);
  const dc = run(st('Elektro Ljublana', 'SI', 46.05, 14.5, 'dc', 50)).all.find(o => o.providerId === 'gne');
  assert.equal(dc.energyHi ?? dc.energy, 0.7); assert.equal(dc.session, 1);
  const dcs = run(st('Gremo na elektriko', 'SI', 46.05, 14.5, 'dc', 22)).all.find(o => o.providerId === 'gne');
  assert.equal(dcs.energyHi ?? dcs.energy, 0.65);
  const k = costOf(dc, { energyKWh: 30, kw: 50, current: 'dc', car: { ...CAR_DEFAULTS, lossPct: 0 } });
  assert.ok(Math.abs(k.total - (30 * 0.7 + 1)) < 0.5, 'Gebühr je Ladevorgang in den Kosten');
  assert.ok(!run(st('Petrol', 'SI', 46.05, 14.5, 'dc', 50)).all.some(o => o.providerId === 'gne'), 'nicht an Fremdstationen');
});
test('SMATRICS: nur mit Vertrag und nur an SMATRICS-Stationen; DC-Blockiergebühr je Leistungsklasse', () => {
  const s80 = st('SMATRICS', 'AT', 48.2, 16.37, 'dc', 150), s50 = st('SMATRICS', 'AT', 48.2, 16.37, 'dc', 50);
  assert.ok(!run(s80).all.some(o => o.providerId === 'smatrics' && o.energy != null));
  const a = run(s80, { smatrics: 'simple' }).all.find(o => o.providerId === 'smatrics'), b = run(s50, { smatrics: 'simple' }).all.find(o => o.providerId === 'smatrics');
  assert.equal(a.energy, 0.65); assert.equal(a.minute.from, 61); assert.equal(b.minute.from, 181);
  assert.equal(run(s80, { smatrics: 'roamplus' }).all.find(o => o.providerId === 'smatrics').energy, 0.55);
});
test('Alperia: Preisstand 02/2025 → veraltet, nicht künstlich aktualisiert', () => {
  const pl = catalog.providers.find(p => p.id === 'alperia').plans[0];
  assert.equal(pl.source.checked, '2025-02-28');
  const o = run(st('Alperia (IT)', 'IT', 46.498, 11.354, 'ac', 22)).all.find(o => o.providerId === 'alperia');
  if (o) assert.equal(o.status, STATUS.OLD);
});
