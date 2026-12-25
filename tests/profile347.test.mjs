// 3.4.7 Ladeprofile – ausschließlich synthetische Daten
import test from 'node:test';
import assert from 'node:assert/strict';
import { comfortCost, isPark, STATUS } from '../app/js/core.js';
import { planRoute, effMode, LONG_KM } from '../app/js/planner.js';
import { stopAdvice } from '../app/js/advice.js';

const car = { capacityKWh: 57.5, consumption: 16, socPct: 80, targetPct: 20, reservePct: 20, minStopPct: 10, acMaxKw: 11, dcMaxKw: 170, energyKWh: 40, massKg: 1900, optMode: 'balanced' };
const mk = (id, km, price, x = {}) => ({ st: { id, op: x.op || 'Netz ' + id, name: 'Station ' + id, lat: 50, lon: 10 + km / 70, maxKw: x.kw ?? 250, oh: x.oh ?? null }, points: 'pt' in x ? x.pt : 12, cur: 'dc', kmAlong: km, detourKm: x.det ?? 0, detourDir: true, offRoute: false, offers: [], payOk: true, useOk: true, access: { cls: x.acc || 'public' }, offer: { kind: 'adhoc', energy: price, session: 0, minute: null, status: STATUS.HINT, payOk: true } });
const run = (cands, o = {}) => planRoute({ mode: 'route', routeKm: o.km ?? 340, routeMin: (o.km ?? 340) * 0.6, cands, trip: { noStop: false }, when: new Date('2026-06-10T08:00:00+02:00'), sources: [] }, { car: { ...car, ...o.car }, trip: {}, pref: o.pref || {}, rt: {} });
const ids = r => r.plan.stops.map(s => s.c.st.id);
const PARK = () => mk('PARK', 188, 0.59, { op: 'IONITY', pt: 12 }), CHEAP = () => mk('SMALL', 185, 0.39, { pt: 2 });

test('Standard: lange Strecke ohne eigene Wahl = Reisekomfort, kurze = Ausgewogen; eigene Wahl gilt immer', () => {
  assert.equal(effMode(car, LONG_KM), 'comfort'); assert.equal(effMode(car, LONG_KM - 1), 'balanced');
  assert.equal(effMode({ ...car, optChosen: true }, 700), 'balanced'); assert.equal(effMode({ optMode: 'price' }, 700), 'price'); assert.equal(effMode({ optMode: 'comfort', optChosen: true }, 50), 'comfort');
});
test('Reisekomfort wählt den Schnellladepark, Sparsam den günstigen kleinen Standort; Preisunterschied wird genannt', () => {
  const k = run([CHEAP(), PARK()]); assert.equal(k.profile, 'comfort'); assert.deepEqual(ids(k), ['PARK']);
  assert.deepEqual(ids(run([CHEAP(), PARK()], { car: { optMode: 'price' } })), ['SMALL']);
  assert.match(k.balNote, /„Sparsam“ wäre \d+,\d\d € günstiger/);
  const a = stopAdvice(k, { car }).stops[0]; assert.match(a.short, /Schnellladepark · 12 Ladepunkte/); assert.match(a.benefit.text, /Günstiger: .*€.*min.*2 Ladepunkte/); assert.ok(a.benefit.deltaCostEUR < -2);
});
test('Kleiner Standort bleibt zulässig: bei echtem Reisevorteil (großer Umweg zum Park) oder wenn der Park nicht erreichbar ist', () => {
  assert.deepEqual(ids(run([CHEAP(), mk('PARK', 188, 0.59, { op: 'IONITY', det: 19 })])), ['SMALL']);
  assert.deepEqual(ids(run([mk('SMALL', 100, 0.45, { pt: 2 }), mk('PARK', 270, 0.45, { op: 'IONITY' })], { car: { socPct: 40 } })), ['SMALL'], 'knapper Akku: Park zu weit');
});
test('Unbekanntes ist neutral; gleichwertige Anbieter zählen wie bekannte Netze', () => {
  assert.equal(comfortCost(mk('u', 1, 1, { pt: null })), 0); assert.ok(comfortCost(mk('e', 1, 1, { pt: 1 })) > comfortCost(mk('z', 1, 1, { pt: 2 })));
  assert.equal(comfortCost(mk('n', 1, 1, { pt: null }), () => null), 0);
  assert.ok(isPark(mk('x', 1, 1, { op: 'Stadtwerk', pt: 8 }))); assert.ok(isPark(mk('t', 1, 1, { op: 'Fastned', pt: null }))); assert.ok(!isPark(mk('y', 1, 1, { op: 'Stadtwerk', pt: null })));
  assert.ok(comfortCost(mk('k', 1, 1, { pt: 12, acc: 'restricted' })) > comfortCost(mk('o', 1, 1, { pt: 12 }))); assert.ok(comfortCost(mk('h', 1, 1, { pt: 12, oh: 'Mo-Sa 07:00-20:00' })) > comfortCost(mk('i', 1, 1, { pt: 12, oh: '24/7' })));
  assert.ok(comfortCost(mk('a', 1, 1), () => ({ t: true, f: true })) < comfortCost(mk('a', 1, 1)));
  assert.deepEqual(ids(run([mk('NIX', 185, 0.45, { pt: null })])), ['NIX'], 'fehlende Angaben schließen nichts aus');
});
test('Handels- und Institutsparkplätze gelten auch mit vielen Ladepunkten nicht als Ladepark, bleiben aber bei echtem Vorteil möglich', () => {
  const aldi = x => mk('ALDI', 185, 0.45, { op: 'ALDI SE & Co. KG', pt: 8, ...x }), frau = mk('F', 185, 0.40, { op: 'Fraunhofer-Institut', pt: 1 });
  assert.ok(!isPark(aldi())); assert.ok(!isPark(mk('x', 1, 1, { op: 'Fraunhofer', pt: 8 }))); assert.ok(isPark(mk('n', 1, 1, { op: 'Nettetal Energie', pt: 8 })));
  assert.deepEqual(ids(run([aldi(), frau, mk('PARK', 188, 0.55, { op: 'EnBW', pt: 8 })])), ['PARK']);
  assert.deepEqual(ids(run([aldi(), mk('PARK', 188, 0.55, { op: 'EnBW', det: 19 })])), ['ALDI']);
});
test('Wunschstation wird in Reisekomfort ohne Aufschlag berücksichtigt', () => {
  assert.deepEqual(ids(run([mk('W', 183, 0.55, { pt: 2 }), PARK()], { pref: { st: 'Station W' } })), ['W']);
});
