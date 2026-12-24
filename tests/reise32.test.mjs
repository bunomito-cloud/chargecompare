// 3.2: einmalige Übernahme gespeicherter Fahrzeugwerte in die Testversion, Alter des Akkustands, Sicherheitsabstand am Lader, Laden über 90 %
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { CAR_DEFAULTS, ownCar, planStops, elevEnergy, tripModel, STATUS } from '../app/js/core.js'; import { planRoute } from '../app/js/planner.js';
class Mem { constructor(o = {}) { this.m = new Map(Object.entries(o)); this.w = []; } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.w.push(k); this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } }
const { adoptSettings, loadSettings } = await import('../app/js/store.js'); const J = JSON.stringify, key = n => 'cc4t.' + n, out = st => JSON.parse(st.getItem('cc4t.settings'));
const OLD = { v: 3, ocmKey: 'proxy-injected', car: { ...CAR_DEFAULTS, name: 'Standardprofil (änderbar)', capacityKWh: 52.5, consumption: 17.3, minStopPct: 10, socPct: 88, tempC: 20 }, contracts: { a: 'b' }, rt: { on: true, when: '2026-01-01T10:00' } };

test('Übernahme: Fahrzeugwerte zuerst aus dem bisherigen Praxistest, sonst Produktivversion; Quellen bleiben byte-identisch; nur einmal', () => {
  const src = { 'cc3t.settings': J(OLD), 'cc2.settings': J({ ...OLD, car: { ...OLD.car, capacityKWh: 60 } }), 'cc2.research': J([{ id: 'x' }]) }, st = new Mem(src);
  assert.deepEqual(adoptSettings(st, key), { from: 'cc3t.', car: true }); const s = out(st);
  assert.equal(s.car.capacityKWh, 52.5); assert.equal(s.car.consumption, 17.3); assert.equal(s.contracts.a, 'b'); assert.equal(s.ocmKey, 'proxy-injected'); assert.equal(s.car.socPct, null, 'alter Akkustand nicht'); assert.equal(s.car.tempC, null); assert.equal(s.rt.on, false);
  assert.ok(st.w.every(k => k.startsWith('cc4t.'))); for (const k in src) assert.equal(st.getItem(k), src[k]); assert.equal(st.getItem('cc4t.research'), src['cc2.research']);
  assert.equal(adoptSettings(st, key), null, 'kein zweites Mal');
  const p = new Mem({ 'cc3t.settings': J({ v: 3, car: { ...CAR_DEFAULTS } }), 'cc2.settings': J(OLD) }); assert.equal(adoptSettings(p, key).from, 'cc2.'); assert.equal(out(p).car.capacityKWh, 52.5);
});
test('Übernahme: eigene Werte der Testversion gewinnen, Standardwerte nicht; ohne Quelle und in der Produktivversion passiert nichts', () => {
  const own = new Mem({ 'cc3t.settings': J(OLD), 'cc4t.settings': J({ v: 3, car: { ...CAR_DEFAULTS, capacityKWh: 75, socPct: 40 } }) }); assert.equal(adoptSettings(own, key).car, false); assert.equal(out(own).car.capacityKWh, 75); assert.equal(out(own).car.socPct, 40); assert.equal(out(own).ocmKey, 'proxy-injected');
  const std = new Mem({ 'cc3t.settings': J(OLD), 'cc4t.settings': J({ v: 3, car: { ...CAR_DEFAULTS }, hist: [{ label: 'E', energy: 0.4 }] }) }); assert.equal(adoptSettings(std, key).car, true); assert.equal(out(std).car.capacityKWh, 52.5); assert.equal(out(std).hist.length, 1); assert.ok(std.getItem('cc4t.vorUebernahme'), 'Rückfallkopie');
  assert.equal(adoptSettings(new Mem(), key), null); assert.equal(adoptSettings(new Mem({ 'cc4t.settings': 'kaputt', 'cc2.settings': '{' }), key), null);
  const prod = new Mem({ 'cc3t.settings': J(OLD) }); assert.equal(adoptSettings(prod, n => 'cc2.' + n), null); assert.equal(prod.w.length, 0);
  assert.equal(ownCar({ ...CAR_DEFAULTS }), false); assert.equal(ownCar({ ...CAR_DEFAULTS, minStopPct: 10, optMode: 'price' }), false); assert.equal(ownCar({ ...CAR_DEFAULTS, consumption: 17.3 }), true);
});
test('Akkustand gilt nur 3 Stunden als „jetzt“', () => {
  const load = car => { globalThis.localStorage = new Mem({ 'cc2.settings': J({ v: 4, car }) }); return loadSettings().car.socPct; };
  assert.equal(load({ socPct: 63, socAt: Date.now() - 36e5 }), 63); assert.equal(load({ socPct: 63, socAt: Date.now() - 4 * 36e5 }), null); assert.equal(load({ socPct: 63 }), null);
});
const F = JSON.parse(fs.readFileSync(new URL('./fixtures/venedig-20261223.json', import.meta.url), 'utf8'));
test('Energieplausibilität: unabhängig nachgerechnet, trägt 12 % Mehrverbrauch, selten über 90 % (54 Fälle auf echten Stationsdaten)', () => {
  let n = 0, hi = 0; for (const f of F.routes) for (const [cap, cons, dc] of [[57.5, 16, 170], [52.5, 17.5, 160], [75, 17, 250]]) for (const t of [-5, 2, 20]) for (const soc of [100, 80, 60]) {
    const S = { car: { ...CAR_DEFAULTS, capacityKWh: cap, consumption: cons, dcMaxKw: dc, tempC: t, socPct: soc }, rt: {}, pref: {}, trip: {} }, r = { ...f, back: null, mode: 'route', trip: tripModel(S.car, f.routeKm), when: new Date('2027-01-13T05:30:00Z'), pts: [{ short: 'A' }, { short: 'B' }], sources: [] };
    planRoute(r, S); const p = r.outPlan; n++; assert.ok(!p.infeasible); const run = x => { let s = soc, k = 0, h = 0, lo = 100; const c = cons * (1 + Math.max(0, 15 - t) * 0.01) / 100 * x, el = km => { const e = r.elev; let i = 0; while (i < e.length - 2 && e[i + 1].km < km) i++; return e[i].kWh + (e[i + 1].kWh - e[i].kWh) * Math.min(1, Math.max(0, (km - e[i].km) / (e[i + 1].km - e[i].km || 1))); };
      for (const q of [...p.stops, null]) { const km = q ? q.c.kmAlong : f.routeKm, hh = q ? (q.c.detourKm || 0) / 2 : 0, a = s - ((km - k + h + hh) * c + el(km) - el(k)) / cap * 100; lo = Math.min(lo, a); if (q && x === 1) assert.ok(Math.abs(a - q.arrivePct) < 0.1, `${a} ${q.arrivePct}`); s = q ? Math.max(a, q.departPct) : a; k = km; h = hh; } return lo; };
    assert.ok(run(1) >= 14.9, `Mindestakku ${run(1)}`); assert.ok(run(1.12) >= 4.5, `Belastung ${run(1.12)}`); assert.equal(r.stress.state === 'risk' || r.stress.state === 'fail', false);
    if (p.stops.some(q => q.departPct > 90.5)) hi++; for (const q of p.stops) assert.ok(q.departPct <= 100.01 && q.E / (q.cost.minutes / 60) <= dc + 1);
  } assert.equal(n, 54); assert.ok(hi <= 12, `über 90 %: ${hi}`);
});
test('Dünnes Ladenetz: Sicherheitsabstand sinkt auf 10 %, bevor kein Plan entsteht', () => {
  const car = { ...CAR_DEFAULTS, capacityKWh: 50, consumption: 20, socPct: 100, reservePct: 10 }, c = (id, km) => ({ st: { id, op: id, name: id, addr: '', maxKw: 200, lat: 49 - km / 111, lon: 11 }, kmAlong: km, detourKm: 0, detourDir: true, cur: 'dc', offer: { energy: 0.5, status: STATUS.OK, payOk: true, kind: 'adhoc' }, payOk: true, useOk: true, avail: { kind: 'unk' }, cost: { total: 1 } });
  const S = { car, rt: {}, pref: {}, trip: {} }, r = { mode: 'route', cands: [c('A', 220)], routeKm: 330, routeMin: 200, trip: tripModel(car, 330), when: new Date(), pts: [{ short: 'A' }, { short: 'B' }], sources: [] };
  assert.equal(planStops(r.cands, car, 330).infeasible, true); planRoute(r, S); assert.equal(r.outPlan.infeasible, false); assert.ok(Math.abs(r.outPlan.stops[0].arrivePct - 12) < 1e-6); assert.ok(['risk', 'fail'].includes(r.stress.state), 'Risiko wird ausgewiesen');
});
test('Länderzuordnung: Zellenabkürzung liefert exakt dasselbe wie die Punktprüfung (6000 Zufallspunkte, auch an Grenzen)', async () => {
  const { prep, countryAt } = await import('../app/js/region.js'), raw = JSON.parse(fs.readFileSync(new URL('../app/data/geo/regions.json', import.meta.url), 'utf8')), a = prep(raw), b = prep(raw); b._cells = { get: () => null }; // ohne Abkürzung
  let s = 11, hit = 0; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 6000; i++) { const la = 44 + rnd() * 10, lo = 4 + rnd() * 13, m = i % 2 ? 2.5 : 8, x = countryAt(a, la, lo, m); assert.equal(x, countryAt(b, la, lo, m), `${la},${lo}`); if (x) hit++; } assert.ok(hit > 2000);
});
