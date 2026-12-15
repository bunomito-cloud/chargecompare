// 2.16 Vergleich der Optimierungsziele: Kennzahlen konsistent, identische Rahmenbedingungen
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { planStops, planMetrics, savingPerHour, CAR_DEFAULTS, STATUS } from '../app/js/core.js';
const car = { ...CAR_DEFAULTS, socPct: 100, reservePct: 20, targetPct: 50, minStopPct: 20, tempC: 5 };
const mk = (id, km, p, ok, kw = 150, d = 3) => ({ st: { id, maxKw: kw, op: id }, kmAlong: km, detourKm: d, detourDir: true, cur: 'dc', offer: { energy: p, status: ok ? STATUS.OK : STATUS.HINT, payOk: true }, payOk: true, useOk: true, avail: { kind: 'unk' } });
const c = [mk('a', 150, 0.30, false, 50), mk('b', 170, 0.55, true, 300), mk('c', 330, 0.32, false, 50, 9), mk('d', 340, 0.60, true, 300), mk('e', 500, 0.35, false, 50), mk('f', 520, 0.62, true, 300), mk('g', 640, 0.40, false, 50), mk('h', 650, 0.65, true, 300)];
test('Kennzahlen: Kosten/Zeit/Anteile konsistent; Preisplan günstiger, Zeitplan schneller', () => {
  const M = Object.fromEntries(['price', 'balanced', 'time'].map(m => [m, planMetrics([planStops(c, car, 755, { mode: m })], 480)]));
  for (const m of Object.values(M)) { assert.ok(m.feasible); assert.ok(m.confirmedShare >= 0 && m.confirmedShare <= 1); assert.ok(m.tripMin > 480 + m.chargeMin - 0.01); }
  assert.ok(M.price.cost <= M.balanced.cost + 0.01 && M.price.cost <= M.time.cost + 0.01);
  assert.ok(M.time.tripMin <= M.price.tripMin + 0.5);
  const sph = savingPerHour(M.price, M.time); if (sph != null) assert.ok(sph >= 0);
});
test('Zufahrt ungeprüft wird gezählt', () => {
  const c2 = c.map(x => x.st.id === 'a' || x.st.id === 'c' ? { ...x, detourDir: false } : x);
  const m = planMetrics([planStops(c2, car, 755, { mode: 'price' })], 480);
  assert.ok(m.unchecked >= 0 && m.unchecked <= m.stops);
});
