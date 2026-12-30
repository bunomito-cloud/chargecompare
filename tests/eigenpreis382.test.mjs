// 3.8.2: Ein selbst erfasster Stationspreis gehört zu genau dieser Station bzw. ihrem Betreiber – nie zum Nachbarn am selben Standort.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { offersFor } from '../app/js/data.js';

const P = { lat: 49.4521, lon: 11.0767 }, north = m => ({ lat: P.lat + m / 111200, lon: P.lon });
const station = (id, op, m, isTesla = false) => ({ id, op, name: op, ...north(m), cc: 'AT', isTesla, groups: [{ n: 4, cur: 'dc', kw: 150, conn: ['ccs'], r: [] }], rates: [], extra: [] });
const now = new Date('2026-06-10T10:00:00Z');
const entry = (st, extra = {}) => ({ id: `user-${st.id}-adhoc`, origin: 'user', stationId: st.id, stationName: st.name, operator: st.op, lat: st.lat, lon: st.lon, current: 'dc', energy: 0.55, currency: 'EUR', kind: 'adhoc', payment: ['card'], checked: '2026-06-10', confidence: 'bestaetigt', ...extra });
const own = (st, research) => offersFor(st, { date: now, now, filters: {}, research, profile: {}, fxRates: {} }).all.filter(o => o.userEntry);

const a = station('osm:a', 'Stadtwerke Beispiel', 0);

test('Eigener Preis gilt an der erfassten Station', () => assert.equal(own(a, [entry(a)]).length, 1));
test('Eigener Preis gilt nicht für einen anderen Betreiber nebenan', () => assert.equal(own(station('x1', 'Andere Energie GmbH', 48), [entry(a)]).length, 0));
test('Eigener Preis springt nicht zwischen Tesla und fremdem Lader', () => {
  const t = station('tsla:1', 'Tesla', 40, true);
  assert.equal(own(t, [entry(a)]).length, 0);
  assert.equal(own(a, [entry(t, { kind: 'tesla', operator: 'Tesla' })]).length, 0);
});
test('Gleicher Betreiber unter neuer Kennung (Datenquelle gewechselt) behält den Preis', () => assert.equal(own(station('afir:neu', 'Stadtwerke Beispiel GmbH', 20), [entry(a)]).length, 1));
test('Ohne Betreiberangabe auf einer Seite zählt nur die unmittelbare Nähe', () => {
  assert.equal(own(station('osm:neu', '', 10), [entry(a)]).length, 1);
  assert.equal(own(station('osm:weit', '', 60), [entry(a)]).length, 0);
});

test('Selbst abgelesene Leistung ergänzt nur fehlende Angaben dieser Station', () => {
  const u = { ...station('osm:u', 'Stadtwerke Beispiel', 0), groups: [{ n: 4, cur: 'dc', kw: null, conn: ['ccs'], r: [] }] };
  const r = offersFor(u, { date: now, now, filters: {}, research: [entry(u, { stationKw: 300 })], profile: {}, fxRates: {} });
  assert.equal(r.maxKw, 300); assert.equal(r.ownKw, 300); assert.equal(u.groups[0].kw, null, 'Stationsdaten bleiben unverändert');
  const gemeldet = offersFor(a, { date: now, now, filters: {}, research: [entry(a, { stationKw: 300 })], profile: {}, fxRates: {} });
  assert.equal(gemeldet.maxKw, 150); assert.equal(gemeldet.ownKw, null);
});

test('OSM-Aufbereitung: Leistung der ganzen Säule zählt, wenn keine je Stecker angegeben ist', () => {
  const py = 'import json,sys; sys.path.insert(0,"pipeline"); from osm_sites import cs_record; print(json.dumps([cs_record(t,13.0,47.0) for t in json.loads(sys.argv[1])]))';
  const out = execFileSync('python3', ['-c', py, JSON.stringify([{ amenity: 'charging_station', 'charging_station:output': '300 kW' }, { amenity: 'charging_station', maxpower: '22 kW' }, { amenity: 'charging_station', 'socket:type2_combo': '2', 'socket:type2_combo:output': '150 kW', maxpower: '300 kW' }])], { encoding: 'utf8', cwd: new URL('..', import.meta.url).pathname });
  const x = JSON.parse(out).map(r => JSON.stringify(r));
  assert.match(x[0], /"dc": ?1/); assert.match(x[0], /"kw": ?300/);
  assert.match(x[1], /"akw": ?22/); assert.doesNotMatch(x[1], /"dc"/);
  assert.match(x[2], /"kw": ?150/);
});
