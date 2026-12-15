// 2.15 Optimierungsziele: zusätzliche nutzbare Angebote (Ladekarten) verschlechtern das Kostenminimum nicht; „nur bestätigt“ ohne unverbindliche Preise
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planStops, priceClass, CAR_DEFAULTS, STATUS } from '../app/js/core.js';
const car = { ...CAR_DEFAULTS, socPct: 100, reservePct: 20, targetPct: 50, minStopPct: 20, tempC: 5 };
const mk = (id, km, price, ok, kw = 150) => ({ st: { id, maxKw: kw, op: id }, kmAlong: km, detourKm: 3, cur: 'dc', offer: { energy: price, status: ok ? STATUS.OK : STATUS.HINT, payOk: true }, payOk: true, useOk: true, avail: { kind: 'unk' } });
// „ohne Karten“: unverbindliche Tesla-Preise; „Kern“: zusätzlich bestätigte Vertragsstationen (teurer)
const base = [mk('t1', 150, 0.32, false), mk('t2', 330, 0.39, false), mk('t3', 520, 0.46, false), mk('t4', 640, 0.49, false), mk('a1', 260, 0.59, true), mk('a2', 450, 0.55, true)];
const kern = [...base, mk('e1', 140, 0.52, true), mk('e2', 300, 0.52, true), mk('e3', 500, 0.52, true), mk('e4', 640, 0.52, true)];
for (const temp of [5, 0]) test(`Preisoptimiert ${temp} °C: Kern ≤ ohne Karten`, () => {
  const c = { ...car, tempC: temp }, a = planStops(base, c, 755, { mode: 'price' }), b = planStops(kern, c, 755, { mode: 'price' });
  assert.ok(!a.infeasible && !b.infeasible); assert.ok(b.total <= a.total + 0.01, `${b.total} > ${a.total}`);
});
test('Ausgewogen darf bestätigte Preise vorziehen (dokumentierter Unterschied), Preisoptimiert nie teurer', () => {
  const bal = planStops(kern, car, 755, { mode: 'balanced' }), pr = planStops(kern, car, 755, { mode: 'price' });
  assert.ok(pr.total <= bal.total + 0.01); assert.equal(pr.mode, 'Preisoptimiert'); assert.equal(bal.mode, 'Ausgewogen');
});
test('Nur bestätigte Preise: kein unverbindlicher Stopp', () => {
  const p = planStops(kern, car, 755, { mode: 'confirmed' });
  assert.ok(!p.infeasible); assert.ok(p.stops.every(s => priceClass(s.c.offer) === 'ok'));
});
test('Zeitoptimiert: nicht mehr Ladezeit+Stopps als Preisoptimiert', () => {
  const t = planStops(kern, car, 755, { mode: 'time' }), p = planStops(kern, car, 755, { mode: 'price' });
  const tm = x => x.minutes + x.stops.length * 10; assert.ok(tm(t) <= tm(p) + 0.5, `${tm(t)} vs ${tm(p)}`);
});
