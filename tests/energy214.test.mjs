// 2.14 Energiemodell: Bilanz, Ladekurve, Verluste, Kurzstopps, Umwege, Hin-/Rückfahrt (reine Rechentests, keine Netzabrufe)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planStops, roundTrip, chargeMinutes, lossFor, curveFrac, costOf, tempFactor, CAR_DEFAULTS, STATUS } from '../app/js/core.js';
const car = { ...CAR_DEFAULTS, capacityKWh: 57.5, consumption: 16, socPct: 100, reservePct: 20, targetPct: 50, minStopPct: 20, tempC: 5 };
// Lader alle 40 km, gleicher Preis, DC 150 kW
const mk = (km, price = 0.45, extra = {}) => ({ st: { id: 's' + km, maxKw: 150, op: 'X' }, kmAlong: km, detourKm: 2, cur: 'dc', offer: { energy: price, status: STATUS.OK, payOk: true }, payOk: true, useOk: true, avail: { kind: 'unk' }, ...extra });
const cands = Array.from({ length: 18 }, (_, i) => mk(40 + i * 40));
test('Ladekurve: monoton fallend, Ende < Anfang', () => { assert.equal(curveFrac(10), 1); assert.ok(curveFrac(50) > curveFrac(80) && curveFrac(80) > curveFrac(95)); });
test('Ladezeit: 10→80 % schneller als 80→100 % je kWh', () => { const a = chargeMinutes(car, 10, 80, 150) / 70, b = chargeMinutes(car, 80, 100, 150) / 20; assert.ok(b > 2 * a); });
test('Verluste getrennt AC/DC, lossPct übersteuert', () => { assert.equal(lossFor(car, 'dc'), 6); assert.equal(lossFor(car, 'ac'), 10); assert.equal(lossFor({ ...car, lossPct: 0 }, 'ac'), 0); });
test('Temperaturfaktor einmalig (5 °C → +10 %, 0 °C → +15 %)', () => { assert.equal(tempFactor(5), 1.1); assert.equal(tempFactor(0), 1.15); });
test('Energiebilanz geschlossen: Start − Ende + geladen = Fahrenergie', () => {
  const p = planStops(cands, car, 702);
  assert.ok(!p.infeasible); const e = p.energy;
  assert.ok(Math.abs(e.startKWh - e.endKWh + e.chargedKWh - e.tractionKWh) < 0.05, JSON.stringify(e));
  assert.ok(p.arrivePct >= 49.5, 'Ziel-SoC 50 % erreicht');
  for (const s of p.stops) { assert.ok(s.arrivePct >= 19.9, 'Mindest-SoC 20 % an jedem Stopp'); assert.ok(s.departPct <= 100.01); assert.ok(s.E <= 57.5); }
  assert.ok(e.paidKWh > e.chargedKWh, 'bezahlt > geladen (Verluste)');
});
test('Keine Kurzstopps: kein Stopp < 5 kWh, wenn Alternative mit weniger Stopps günstiger ist', () => {
  const p = planStops(cands, { ...car, targetPct: 20, socPct: 80 }, 703);
  assert.ok(p.stops.every(s => s.E >= 5) || p.alt, p.stops.map(s => Math.round(s.E)).join(','));
});
test('Umwege > 20 km nur ohne Alternative', () => {
  const c2 = cands.map(c => c.kmAlong === 200 ? { ...c, detourKm: 60, offer: { ...c.offer, energy: 0.10 } } : c);
  const p = planStops(c2, car, 702); assert.ok(p.stops.every(s => s.c.detourKm <= 20));
});
test('Ladezeit im Plan über Ladekurve (SoC-abhängig)', () => {
  const p = planStops(cands, car, 702); const s = p.stops[0];
  const ref = chargeMinutes(car, s.arrivePct, s.arrivePct + (s.E) / 57.5 * 100, 150, 'dc');
  assert.ok(Math.abs(s.cost.minutes - ref) < 3, `${s.cost.minutes} vs ${ref}`);
});
test('Hin-/Rückfahrt: Zielnachladung und Heimnachladung, vergleichbare Summe', () => {
  const out = planStops(cands, car, 702), back = planStops(cands, { ...car, socPct: 80, targetPct: 20 }, 702);
  const rt = roundTrip(out, back, car, { returnSocPct: 80, destKm: 50, destPrice: 0.5, homePrice: 0.3 });
  const cons = 16 * 1.1 / 100;
  assert.ok(Math.abs(rt.dest.kWh - (57.5 * 0.8 - out.energy.endKWh + 50 * cons)) < 0.01);
  assert.ok(Math.abs(rt.home.kWh - (57.5 - back.energy.endKWh)) < 0.01);
  assert.ok(Math.abs(rt.total - (out.total + back.total + rt.dest.paidKWh * 0.5 + rt.home.paidKWh * 0.3)) < 1e-6);
  const rt2 = roundTrip(out, back, car, { returnSocPct: 80 }); assert.equal(rt2.total, null); // unbekannte Preise → keine Scheinsumme
});
