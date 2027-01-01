// 3.9.7: Kennungen, die mehrere Betreiber vergeben, und Säulen, die zwei Plattformen melden. Erfundene Betriebe und Orte.
import test from 'node:test'; import assert from 'node:assert/strict';
const { normTile, researchMatches, offersFor } = await import('../app/js/data.js');
const { groupSites } = await import('../app/js/sites.js');
const { attachLimits } = await import('../app/js/access.js');
const g = (n, r = [], kw = 150) => [{ n, c: 'dc', kw, k: ['ccs'], r }], rate = v => ({ p: [{ t: 'kwh', v }], u: new Date().toISOString() });
const roh = (id, o, la, lo, x = {}) => ({ id, o, la, lo, a: 'Musterweg 1, 12345 Musterstadt', g: g(2), r: [], u: new Date().toISOString(), _gen: new Date().toISOString(), ...x });

test('Gleiche Standortnummer zweier Betreiber ergibt zwei Kennungen (NL, CH)', () => {
  for (const src of ['ndw', 'ch']) { const a = normTile(roh(src + ':77', 'Beispielnetz', 52, 5), src), b = normTile(roh(src + ':77', 'Musterstrom', 52.1, 5.1), src);
    assert.notEqual(a.id, b.id); assert.equal(a.id, normTile(roh(src + ':77', 'Beispielnetz', 52, 5), src).id); }
  assert.equal(normTile(roh('ndw:6b2cf53aaa80c0742eaf7915', 'Beispielnetz', 52, 5), 'ndw').id, 'ndw:6b2cf53aaa80c0742eaf7915');
  assert.equal(normTile(roh('ewe:77', 'Beispielnetz', 52, 9), 'afir').id, 'ewe:77');
});
test('Eigener Preis gilt nur an der Station, an der er erfasst wurde', () => {
  const a = normTile(roh('ndw:77', 'Beispielnetz', 52, 5), 'ndw'), b = normTile(roh('ndw:77', 'Musterstrom', 52.1, 5.1), 'ndw');
  const alt = { stationId: 'ndw:77', lat: 52, lon: 5, operator: 'Beispielnetz', energy: 0.4 }, neu = { ...alt, stationId: a.id };
  for (const e of [alt, neu]) { assert.equal(researchMatches(e, a, []), true); assert.equal(researchMatches(e, b, []), false); }
});
test('Kennzeichen eingeschränkter Standorte wird weiter über die gemeldete Nummer gefunden', async () => {
  const a = normTile(roh('ndw:77', 'Beispielnetz', 52, 5, { ac: 'f' }), 'ndw'); await attachLimits([a]); assert.equal(a.reg?.firm, true); assert.equal(a.rid, 'ndw:77');
});
const zwei = (r1, r2, n1 = 2, n2 = 2) => groupSites([normTile(roh('platta:1', 'Beispielnetz GmbH', 50, 9, { g: g(n1, r1 ? [0] : []), r: r1 ? [rate(r1)] : [] }), 'afir'), normTile(roh('plattb:9', 'Beispielnetz GmbH', 50, 9, { g: g(n2, r2 ? [0] : []), r: r2 ? [rate(r2)] : [] }), 'afir')]);
const sum = s => s.groups.reduce((x, y) => x + y.n, 0);
test('Zwei Plattformen melden dieselben Säulen: ein Standort, Ladepunkte nicht doppelt', () => {
  for (const [a, b] of [[.6, null], [null, .6], [.6, .6], [null, null]]) { const o = zwei(a, b); assert.equal(o.length, 1); assert.equal(sum(o[0]), 2, `${a}/${b}`); assert.equal(o[0].twins, 0); }
  assert.equal(sum(zwei(.6, null, 2, 4)[0]), 4);
});
test('Verschiedene Preise zweier Plattformen: ein Standort, höherer Preis, als widersprüchlich gekennzeichnet', () => {
  const o = zwei(.84, .85); assert.equal(o.length, 1); assert.equal(sum(o[0]), 2);
  const b = offersFor(o[0], { date: new Date(), now: new Date(), filters: { current: 'dc', minKw: 0 }, research: [], profile: { visa: true }, fxRates: {} }).best; assert.equal(b.energy, .85); assert.ok(b.clash);
});
test('Dieselbe Plattform: mehrere Meldungen bleiben zusätzliche Ladepunkte, andere Betreiber bleiben getrennt', () => {
  const a = roh('platta:1', 'Beispielnetz GmbH', 50, 9), z = groupSites([a, { ...a, id: 'platta:2' }].map(s => normTile(s, 'afir'))); assert.equal(z.length, 1); assert.equal(sum(z[0]), 4);
  assert.equal(groupSites([a, { ...a, id: 'plattb:2', o: 'Musterstrom AG' }].map(s => normTile(s, 'afir'))).length, 2);
  const p = v => ({ ...a, id: 'platta:' + v, g: g(2, [0]), r: [rate(v)] }); assert.equal(groupSites([p(.5), p(.6)].map(s => normTile(s, 'afir'))).length, 2);
});
const { liveStatus } = await import('../app/js/live.js');
test('Belegung zweier Plattformen für dieselben Säulen wird nicht addiert', () => {
  const s = n => ({ at: '2026-12-31T10:00:00Z', dc: n, ac: [0, 0, 0, 0], old: { dc: 0, ac: 0 }, oldAt: null }), map = new Map([['datex2_ewe|1', s([1, 1, 0, 0])], ['datex2_enbw|2', s([0, 1, 0, 0])]]);
  const st = { ids: ['ewe:1', 'enbw:2'], groups: [{ n: 2, cur: 'dc' }] }, x = liveStatus({ ...st, multi: true }, map); assert.deepEqual(x.dc, [1, 1, 0, 0]); assert.equal(x.u, undefined);
  assert.deepEqual(liveStatus(st, map).dc, [1, 2, 0, 0]);
});
const { stripLegal } = await import('../app/js/sites.js'), { priceState } = await import('../app/js/core.js');
test('Rechtsformen werden nur als ganzes Wort entfernt', () => {
  for (const [a, b] of [['Aral pulse', 'Aral pulse'], ['Beispiel Volt Suisse AG', 'Beispiel Volt Suisse'], ['Musterwag AG', 'Musterwag'], ['Muster SE & Co. KG', 'Muster'], ['Muster GmbH & Co. KG Nord', 'Muster Nord'], ['Musterdienste gGmbH', 'Musterdienste'], ['Muster AG, Weg 1', 'Muster, Weg 1']]) assert.equal(stripLegal(a), b);
});
test('Aktueller Tarif für Karte oder App heißt nicht „zuletzt bekannt“', () => {
  const s = tt => normTile(roh('ndw:abc', 'Beispielnetz', 52, 5, { g: g(2, [0]), r: [{ ...rate(.5), tt }], cc: 'NL' }), 'ndw'), o = tt => offersFor(s(tt), { date: new Date(), now: new Date(), filters: { current: 'dc', minKw: 0 }, research: [], profile: { visa: true, apps: true, rfid: true }, fxRates: {} }).best;
  assert.equal(priceState(o('REGULAR')).text, 'Karten-/App-Tarif'); assert.notEqual(priceState(o('AD_HOC_PAYMENT')).text, 'Karten-/App-Tarif');
});
test('Eine reine Nummer ist kein Betreibername', async () => { const { shortOp } = await import('../app/js/sites.js'); assert.equal(shortOp('0012345'), 'Betreiber nicht genannt'); assert.equal(shortOp('Strom 24 GmbH'), 'Strom 24'); });
