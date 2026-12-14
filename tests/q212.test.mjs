// 2.12: Empfehlungslogik – bestätigte Option vor unverbindlicher, „potenziell günstiger“ getrennt, Routenplanung einheitlich.
import test from 'node:test'; import assert from 'node:assert/strict';
import { recommend, planStops, STATUS, CAR_DEFAULTS } from '../app/js/core.js';
const car = { ...CAR_DEFAULTS, energyKWh: 50 };
const mk = (id, total, cls, o = {}) => ({ st: { id, op: 'Op' + id, lat: 49.4 + (o.d || 0), lon: 11.08, maxKw: 150 }, cur: 'dc', payOk: true, useOk: true, kmAlong: o.km,
  offer: { energy: total / 50, status: cls === 'ok' ? STATUS.OK : STATUS.HINT, kind: 'adhoc', payOk: true, ...(cls === 'cap' ? { upTo: true, energyHi: total / 50 } : {}) }, offers: [], cost: { total, minutes: 30 }, detourKm: 1, avail: { kind: 'unk' } });

test('Bestätigte Option bleibt Hauptempfehlung; günstigerer unverbindlicher Preis gesondert', () => {
  const recs = recommend([mk('h', 15, 'hint'), mk('k', 18, 'cap', { d: 0.01 }), mk('a', 20, 'ok', { d: 0.02 })], { mode: 'place', car });
  assert.equal(recs[0].c.st.id, 'a'); assert.equal(recs[0].label, 'Günstigste bestätigte Option'); assert.equal(recs[0].pclass, 'ok');
  const pot = recs.find(r => r.key === 'potential'); assert.ok(pot); assert.equal(pot.c.st.id, 'h'); assert.match(pot.label, /Potenziell günstiger – Preis unverbindlich/); assert.match(pot.why, /5,00 € günstiger/);
});

test('Ohne bestätigte Option: günstigste unverbindliche, klar gekennzeichnet', () => {
  const recs = recommend([mk('h', 15, 'hint'), mk('k', 18, 'cap', { d: 0.01 })], { mode: 'place', car });
  assert.equal(recs[0].c.st.id, 'h'); assert.match(recs[0].label, /^Günstigste Option – Preis unverbindlich/); assert.match(recs[0].why, /Keine Option mit bestätigtem Preis/);
  assert.ok(!recs.some(r => r.key === 'potential'));
});

test('Routenplanung bevorzugt bestätigte Preise wie die Empfehlungen', () => {
  const c = { ...car, socPct: 80, reservePct: 10, consumption: 16, capacityKWh: 57.5, tempC: 20 };
  const p = planStops([mk('h', 12, 'hint', { km: 150 }), mk('a', 20, 'ok', { km: 160, d: 0.1 })], c, 400);
  assert.equal(p.stops[0].c.st.id, 'a');
});

test('Roaming: Länderbindung unterdrückt keine belegten internationalen Angebote; Fremdstationen nur als „grundsätzlich möglich“', async () => {
  const fs = await import('node:fs'); const { offersFor } = await import('../app/js/data.js');
  const catalog = { ...JSON.parse(fs.readFileSync(new URL('../app/data/contracts/catalog.json', import.meta.url))), status: {} };
  const now = new Date('2026-12-14T12:00:00+01:00');
  const st = (op, cc, lat, lon, kw = 150) => ({ id: op + cc, src: 'ocm', op, name: op, addr: '', lat, lon, cc, groups: [{ n: 2, cur: 'dc', kw, conn: ['ccs'], r: [] }], rates: [], extra: [] });
  const run = (s, mine) => offersFor(s, { date: now, now, filters: { current: 'dc', minKw: 50 }, research: [], profile: { visa: true, mastercard: true }, fxRates: {}, contracts: { catalog, mine } });
  const ewe = run(st('SMATRICS', 'AT', 48.2, 16.37), { ewego: 'card' }).all.find(o => o.providerId === 'ewego');
  assert.equal(ewe.kind, 'info'); assert.equal(ewe.roaming, 'grundsätzlich möglich'); assert.match(ewe.why, /0,62/);
  const ion = run(st('IONITY', 'AT', 47.26, 11.39, 350), {}).all.find(o => o.providerId === 'ionity');
  assert.ok(ion && ion.energy > 0, 'internationales Eigennetz (IONITY Ad-hoc je Land) bleibt bepreist');
  const fast = run(st('Fastned', 'BE', 50.85, 4.35, 300), {}).all.find(o => o.providerId === 'fastned');
  assert.equal(fast.energy, 0.77, 'Fastned je Land');
});

test('Routenplanung: keine Zusatzstopps kurz hintereinander, nur weil weiter hinten kein bestätigter Preis existiert', () => {
  const c = { ...car, socPct: 90, reservePct: 10, consumption: 16, capacityKWh: 57.5, tempC: 20 };
  const p = planStops([mk('near', 10, 'ok', { km: 60 }), mk('late', 18, 'hint', { km: 260, d: 0.1 })], c, 450);
  assert.equal(p.stops[0].c.st.id, 'late', 'im sinnvollen hinteren Reichweitenfenster laden, auch wenn dort nur ein unverbindlicher Preis vorliegt');
});
