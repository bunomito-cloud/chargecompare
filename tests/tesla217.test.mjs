// 2.17 persönliche Tesla-Preise: Station, Zeitfenster, Wochentage, Gültigkeit, Fahrer/Fremdfahrer, keine Übertragung, Kennzeichnung
import test from 'node:test'; import assert from 'node:assert/strict';
import { validateEntry } from '../app/js/store.js';
import { offersFor } from '../app/js/data.js';
const sc = (id, lat, lon) => ({ id, src: 'afir', op: 'Tesla, Inc.', name: 'Tesla', addr: '', lat, lon, cc: 'DE', isTesla: true, groups: [{ n: 8, cur: 'dc', kw: 250, conn: ['ccs'], r: [] }], rates: [], extra: [] });
const A = sc('sc-fuerth', 49.49438, 10.9943), B = sc('sc-erlangen', 49.54436, 11.02839);
const mk = (o) => validateEntry({ stationId: A.id, stationName: 'Fürth', lat: A.lat, lon: A.lon, operator: 'Tesla, Inc.', currency: 'EUR', kind: 'tesla', payment: ['tesla'], checked: '2026-12-14T10:00:00', confidence: 'bestaetigt', source: { title: 'Tesla-App/Fahrzeug (eigene Ablesung)' }, ...o }, 'user').entry;
const research = [mk({ energy: 0.29, window: { from: '00:00', to: '06:00' }, id: 'u1' }), mk({ energy: 0.49, window: { from: '16:00', to: '20:00' }, days: [1, 2, 3, 4, 5], id: 'u2' }), mk({ energy: 0.39, id: 'u3', validUntil: '2026-12-20' }), mk({ energy: 0.58, kind: 'tesla-adhoc', payment: ['app'], id: 'u4' })];
const best = (st, iso) => offersFor(st, { date: new Date(iso), now: new Date('2026-12-15T12:00:00+01:00'), filters: { current: 'dc', minKw: 0 }, research, profile: { tesla: true, visa: true }, fxRates: {}, contracts: null });
test('Zeitfenster und Wochentage (Ortszeit) – passender eigener Fahrertarif', () => {
  assert.equal(best(A, '2026-12-16T03:00:00+01:00').best.energy, 0.29, 'Nachtfenster');
  assert.equal(best(A, '2026-12-16T17:00:00+01:00').best.energy, 0.49, 'Mittwoch 17 Uhr');
  assert.equal(best(A, '2026-12-19T17:00:00+01:00').best.energy, 0.39, 'Samstag 17 Uhr: Wochentagsfenster gilt nicht');
});
test('Gültigkeit abgelaufen → veraltet; keine Übertragung auf andere Supercharger; Fremdfahrertarif nie für Tesla-Fahrer', () => {
  const r = best(A, '2026-12-22T12:00:00+01:00'); assert.ok(!r.all.some(o => o.researchId === 'u3' && o.status === 'BESTÄTIGT'));
  assert.ok(!best(B, '2026-12-16T03:00:00+01:00').all.some(o => o.researchId), 'Erlangen erhält keine Fürther Ablesung');
  const x = best(A, '2026-12-16T12:00:00+01:00'); assert.notEqual(x.best?.kind, 'tesla-adhoc');
  assert.ok(x.all.some(o => o.researchId === 'u4' && /Fremdfahrzeuge/.test(o.label)), 'Fremdfahrertarif sichtbar, nur Vergleich');
});
test('Kennzeichnung: eigene Ablesung mit Datum, nicht offiziell', () => {
  const o = best(A, '2026-12-16T03:00:00+01:00').best; assert.equal(o.own, true); assert.match(o.why, /Eigene Ablesung vom 14\.12\.2026.*nicht offiziell bestätigt/);
});
