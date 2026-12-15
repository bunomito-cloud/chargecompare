// 2.15 Katalog: Salzburg AG (Vertrag, nur eigene Stationen) und Alperia (nur unverbindlicher Hinweis, Südtirol)
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs';
import { offersFor } from '../app/js/data.js';
import { priceClass } from '../app/js/core.js';
const catalog = { ...JSON.parse(fs.readFileSync(new URL('../app/data/contracts/catalog.json', import.meta.url))), status: {} };
const now = new Date('2026-12-16T12:00:00+01:00');
const st = (op, cc, lat, lon, cur = 'ac', kw = 22) => ({ id: op + lat, src: 'ocm', op, name: op, addr: '', lat, lon, cc, groups: [{ n: 2, cur, kw, conn: ['type2'], r: [] }], rates: [], extra: [] });
const run = (s, mine = {}, current = 'any') => offersFor(s, { date: now, now, filters: { current, minKw: 0 }, research: [], profile: { visa: true, mastercard: true }, fxRates: {}, contracts: { catalog, mine } });
test('Salzburg AG EASY nur mit Vertrag und nur an Salzburg-AG-Stationen', () => {
  const s = st('Salzburg AG', 'AT', 47.8, 13.04);
  assert.ok(!run(s).all.some(o => o.providerId === 'salzburgag' && o.energy != null), 'ohne Vertrag kein Salzburg-AG-Preis');
  const o = run(s, { salzburgag: 'easy' }).all.find(o => o.providerId === 'salzburgag');
  assert.equal(o.energy, 0.5); assert.equal(o.kind, 'contract');
  assert.ok(!run(st('SMATRICS', 'AT', 47.8, 13.04), { salzburgag: 'easy' }).all.some(o => o.providerId === 'salzburgag' && o.energy != null), 'nicht an Fremdstationen');
});
test('Alperia Südtirol: nur unverbindlich, Zahlungsweg unbelegt, nicht außerhalb Südtirols', async () => {
  const { loadRegions } = await import('../app/js/region.js').catch(() => ({}));
  const r = run(st('Alperia (IT)', 'IT', 46.498, 11.354));
  const o = r.all.find(o => o.providerId === 'alperia');
  if (o) { assert.notEqual(o.status, 'BESTÄTIGT'); assert.notEqual(priceClass(o), 'ok'); assert.ok(o.payOk !== true); }
  const away = run(st('Alperia (IT)', 'IT', 45.44, 12.33)).all.find(o => o.providerId === 'alperia' && o.energy != null);
  assert.ok(!away, 'keine Südtirol-Preise in Venedig');
});
