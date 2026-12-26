// 2.18: EZE-App-Profil (Zeitgebühr nach Ladebeginn), Zugangsfreigaben, Zugangskonflikt als unverzichtbarer Stopp
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs';
import { offersFor } from '../app/js/data.js';
import { accessClass } from '../app/js/tariff.js';
import { planStops, costOf, CAR_DEFAULTS, STATUS } from '../app/js/core.js';
const catalog = { ...JSON.parse(fs.readFileSync(new URL('../app/data/contracts/catalog.json', import.meta.url))), status: {} };
const st = (op, cur, kw, extra = {}) => ({ id: op + cur + kw, src: 'afir', op, name: op, addr: 'Löwentorstraße 36, 70191 Stuttgart', lat: 48.8, lon: 9.18, cc: 'DE', groups: [{ n: 2, cur, kw, conn: ['type2'], r: [] }], rates: [], extra: [], ...extra });
const off = (s, mine, at) => { const d = new Date(at); return offersFor(s, { date: d, now: d, filters: { current: 'any', minKw: 0 }, research: [], profile: { visa: true, mastercard: true }, fxRates: {}, contracts: { catalog, mine } }).all.find(o => o.providerId === 'eze' && o.energy != null); };

test('EZE: 0,38 €/kWh, Zeitgebühr 1,20 €/h bei Ladebeginn 4–20 Uhr, 0,60 €/h bei 20–4 Uhr (Ortszeit)', () => {
  const day = off(st('eze.network GmbH', 'ac', 22), { eze: 'app' }, '2026-12-16T10:00:00+01:00');
  assert.equal(day.energy, 0.38); assert.equal(day.minute.v, 0.02); assert.equal(day.minute.from, 0);
  const night = off(st('eze.network GmbH', 'ac', 22), { eze: 'app' }, '2026-12-16T21:30:00+01:00');
  assert.equal(night.energy, 0.38); assert.equal(night.minute.v, 0.01);
  assert.equal(off(st('eze.network GmbH', 'ac', 22), { eze: 'app' }, '2026-12-16T03:59:00+01:00').minute.v, 0.01);
  assert.equal(off(st('eze.network GmbH', 'ac', 22), { eze: 'app' }, '2026-12-16T04:00:00+01:00').minute.v, 0.02);
});
test('EZE: nur mit Profil, nur EZE-Stationen, keine Übertragung auf Ad-hoc/andere Betreiber', () => {
  assert.ok(!off(st('eze.network GmbH', 'ac', 22), {}, '2026-12-16T10:00:00+01:00'), 'ohne Profil kein App-Preis');
  assert.ok(!off(st('Qwello Germany', 'ac', 22), { eze: 'app' }, '2026-12-16T10:00:00+01:00'), 'nicht an Qwello');
  assert.ok(!off(st('EnBW mobility+', 'ac', 22), { eze: 'app' }, '2026-12-16T10:00:00+01:00'));
  const d = new Date('2026-12-16T10:00:00+01:00');
  const adhoc = offersFor(st('eze.network GmbH', 'ac', 22), { date: d, now: d, filters: { current: 'any', minKw: 0 }, research: [], profile: {}, fxRates: {}, contracts: { catalog, mine: {} } }).all.filter(o => o.kind === 'adhoc' && o.energy != null);
  assert.equal(adhoc.length, 0, 'App-Preis wird nicht zum Ad-hoc-Preis');
});
test('EZE: Zeitgebühr in den Gesamtkosten (40 kWh an 11 kW ≈ 3,6 h)', () => {
  const o = off(st('eze.network GmbH', 'ac', 22), { eze: 'app' }, '2026-12-16T10:00:00+01:00');
  const c = costOf(o, { energyKWh: 40, kw: 22, current: 'ac', car: { capacityKWh: 57.5, acMaxKw: 11, dcMaxKw: 170, consumption: 15, tempC: 15 } });
  assert.ok(c.timeFee > 3.5 && c.timeFee < 6, `Zeitgebühr ${c.timeFee}`);
  assert.ok(c.total > 40 * 0.38 + 3.5);
});
test('Zugang: Kundenparkplatz-Freigabe nur für Kunden/Gäste – nie privat, Mitarbeiter, Genehmigung, Lieferverkehr', () => {
  const s = a => ({ src: 'osm', siteKind: 'Hotel', osm: { how: 'op', x: { a } } });
  assert.equal(accessClass(s('customers')).kind, 'customers');
  assert.equal(accessClass(s('destination')).kind, 'customers');
  assert.equal(accessClass({ ...s('customers'), siteKind: null }).kind, 'company', '3.8.0: ohne belegte Standortart (Handel, Gastronomie, Hotel, Parkhaus) keine Freigabe');
  assert.equal(accessClass(s('permit')).kind, 'permit');
  assert.equal(accessClass(s('delivery')).kind, 'permit');
  for (const a of ['private', 'no', 'employees', 'staff', 'residents']) assert.equal(accessClass(s(a)).cls, 'private', a);
  assert.equal(accessClass({ src: 'ocm', usage: 'Private - For Staff, Visitors or Customers' }).cls, 'private');
  assert.equal(accessClass({ src: 'ocm' }).cls, 'unknown', 'unbekannt bleibt eigene Kategorie');
  assert.equal(accessClass({ src: 'ocm', usage: 'Public - Membership Required', osm: { how: 'op', x: { a: 'customers' } } }).cls, 'conflict');
  const app = fs.readFileSync(new URL('../app/js/app.js', import.meta.url), 'utf8');
  assert.match(app, /accessShown\(acc, S\.profile\.customerSites\)/, 'Freigabe in candidate() über die zentrale Zugangsregel');
  const tf = fs.readFileSync(new URL('../app/js/tariff.js', import.meta.url), 'utf8');
  assert.match(tf, /acc\.kind === 'customers' && !!customerSites/, 'Freigabe nur für kind customers');
});
const car = { ...CAR_DEFAULTS, socPct: 100, reservePct: 20, targetPct: 20, minStopPct: 15, tempC: 5 };
const mk = (id, km, price, acc) => ({ st: { id, name: id, maxKw: 150, op: id }, kmAlong: km, detourKm: 3, cur: 'dc', offer: { energy: price, status: STATUS.OK, payOk: true }, payOk: true, useOk: true, avail: { kind: 'unk' }, access: { cls: acc } });
test('Widersprüchlicher Zugang: kein unverzichtbarer Stopp ohne Hinweis; mit Alternative kein Hinweis', () => {
  // nur eine Station in Reichweite, und die ist widersprüchlich -> Plan wird als zugangsabhängig gekennzeichnet
  const only = [mk('konflikt', 250, 0.40, 'conflict'), mk('frueh', 60, 0.45, 'public')];
  const p = planStops(only, car, 450, { mode: 'balanced' });
  assert.ok(!p.infeasible); assert.deepEqual(p.accessGap, ['konflikt']);
  // erreichbare öffentliche Alternative vorhanden -> Ausgewogen meidet den Konflikt (Aufschlag) bzw. kein Hinweis
  const alt = [...only, mk('pub', 240, 0.42, 'public')];
  const q = planStops(alt, car, 450, { mode: 'balanced' });
  assert.equal(q.accessGap, null); assert.ok(!q.stops.some(s => s.c.st.id === 'konflikt'), 'Ausgewogen wählt die öffentliche Alternative');
  const pr = planStops(alt, car, 450, { mode: 'price' });
  assert.equal(pr.accessGap, null, 'Preisoptimiert darf den günstigeren Konflikt nutzen, Alternative existiert');
});
test('Enovos/Chargy (LU): 0,568 €/kWh nur AC an Chargy, nur mit Profil; Vorautorisierung keine Ladekosten; SuperChargy nicht belegt', () => {
  const lu = (op, cur, kw) => ({ ...st(op, cur, kw), src: 'ocm', cc: 'LU', lat: 49.61, lon: 6.13 });
  const o = (s, mine) => { const d = new Date('2026-12-16T10:00:00+01:00'); return offersFor(s, { date: d, now: d, filters: { current: 'any', minKw: 0 }, research: [], profile: {}, fxRates: {}, contracts: { catalog, mine } }).all.find(x => x.providerId === 'enovos' && x.energy != null); };
  const a = o(lu('Chargy (LU)', 'ac', 22), { enovos: 'app' });
  assert.equal(a.energy, 0.568); assert.equal(a.session || 0, 0, '75 € Reservierung nicht als Ladekosten');
  assert.match(a.why, /Vorautorisierung/); assert.equal(a.preauth, 75, 'Kartenreservierung ausgewiesen');
  assert.ok(!o(lu('Chargy (LU)', 'ac', 22), {}), 'nur mit Profil');
  assert.ok(!o(lu('Chargy (LU)', 'dc', 150), { enovos: 'app' }), 'DC/SuperChargy nicht belegt');
  assert.ok(!o(lu('SuperChargy', 'dc', 150), { enovos: 'app' }));
  assert.ok(!o(lu('Enovos', 'ac', 22), { enovos: 'app' }), 'Betreibername Enovos allein belegt keine Chargy-Station');
  assert.ok(!o(lu('Chargy OK', 'ac', 22), { enovos: 'app' }), 'Chargy OK (halböffentlich) nicht belegt');
});
import { addrKey, afirAddrKey, enrichQwello } from '../app/js/data.js';
test('Qwello: Adresszuordnung exakt (Straße+Nr.+PLZ), keine Übertragung auf andere Betreiber/Adressen', () => {
  assert.equal(afirAddrKey('Kieler Straße 615 Hamburg, 22525 Hamburg'), addrKey('Kieler Straße', '615', '22525'));
  assert.equal(afirAddrKey('Jessenstraße 10a Hamburg, 22767 Hamburg'), 'jessenstrasse|10a|22767');
  assert.equal(afirAddrKey('Hauptstr. 5, 10115 Berlin'), addrKey('Hauptstraße', '5', '10115'));
  assert.equal(afirAddrKey('ohne Hausnummer, 10115 Berlin'), null);
  const r = { p: [{ t: 'kwh', v: 0.59 }, { t: 'min', v: 0.02 }], vq: 'incl', q: 'qwello' };
  const q = { meta: { generated: '2026-12-16T00:30:00Z' }, map: new Map([['kielerstrasse|615|22525', r]]) };
  const sts = [
    { s: 'qwello', o: 'Qwello Germany', a: 'Kieler Straße 615 Hamburg, 22525 Hamburg', g: [{ n: 2, c: 'ac', kw: 22.1 }] },
    { s: 'qwello', o: 'Qwello Germany', a: 'Kieler Straße 617 Hamburg, 22525 Hamburg', g: [{ n: 2, c: 'ac', kw: 22.1 }] },
    { s: 'eround', o: 'eze.network GmbH', a: 'Kieler Straße 615 Hamburg, 22525 Hamburg', g: [{ n: 2, c: 'ac', kw: 22 }] },
  ];
  assert.equal(enrichQwello(sts, q), 1);
  assert.equal(sts[0].r[0].p[0].v, 0.59); assert.deepEqual(sts[0].g[0].r, [0]);
  assert.ok(!sts[1].r && !sts[2].r, 'Nachbaradresse und Fremdbetreiber bleiben ohne Preis');
});
test('Zeitoptimiert übernimmt den schnellsten berechneten Plan (Rasterabweichung, Abnahme Hamburg)', () => {
  const app = fs.readFileSync(new URL('../app/js/planner.js', import.meta.url), 'utf8');
  assert.match(app, /x\.tripMin < tmx\.tripMin - 0\.5/);
});
