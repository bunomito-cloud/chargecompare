// 3.4: Akkukurve (nur Werte des Ladeplans als Stützpunkte) und Hinweis auf die bessere Route
import test from 'node:test'; import assert from 'node:assert/strict';
globalThis.location ??= { href: 'https://x.test/' };
const { socSeries } = await import('../prototype/journey.js'), { betterOption } = await import('../app/js/tripview.js');
const car = { capacityKWh: 57.5, consumption: 17, tempC: 20, socPct: 80 }, j = { state: 'planned', km: 600, start: 80, arrive: 22, stops: [{ c: { kmAlong: 200 }, arrivePct: 20, departPct: 75 }, { c: { kmAlong: 400 }, arrivePct: 14, departPct: 80 }] };
test('Akkukurve trifft Start, Ankunft, Abfahrt und Ziel exakt, auch mit Höhenprofil', () => {
  for (const elev of [null, [{ km: 0, kWh: 0 }, { km: 300, kWh: 6 }, { km: 600, kWh: 1 }]]) {
    const p = socSeries(j, { elev }, car), at = (km, leg) => p.filter(x => x.leg === leg && Math.abs(x.km - km) < 1e-9)[0].soc;
    assert.equal(p[0].soc, 80); assert.ok(Math.abs(at(200, 0) - 20) < 1e-9); assert.equal(at(200, 1), 75); assert.ok(Math.abs(at(400, 1) - 14) < 1e-9); assert.equal(at(400, 2), 80); assert.equal(p.at(-1).soc, 22);
    assert.ok(p.every((x, i) => !i || x.km >= p[i - 1].km) && p.every(x => x.soc >= 0 && x.soc <= 100));
  }
  assert.deepEqual(socSeries({ state: 'infeasible' }, {}, car), []);
});
const plan = (total, min, n) => ({ infeasible: false, total, minutes: min, arrivePct: 20, stops: Array.from({ length: n }, (_, i) => ({ c: { offer: { status: 'BESTÄTIGT', energy: .4 }, detourKm: 0, st: { id: 's' + i } }, cost: { total: total / n, minutes: min / n, bought: 10 }, E: 10 })) });
test('Bessere Route wird nur bei deutlichem Vorteil auf anderer Straße angeboten', () => {
  const S = { car: { ...car, optMode: 'balanced' }, rt: {}, trip: {} }, mk = (cost, min, n, drive) => { const outPlan = plan(cost, min, n), r = { routeKm: 700, routeMin: drive, outPlan, pts: [{}, {}], coords: [[11, 49], [12, 46]], segments: [] }; return r; };
  const a = mk(43, 80, 4, 460), b = mk(35, 70, 3, 455); const set = { routes: [a, b], status: 'done' }; a.optSet = b.optSet = set;
  const x = betterOption(a, S); assert.ok(x && x.eur < -7 && x.min < 0 && x.stops === -1 && x.use.startsWith('1|')); assert.equal(betterOption(b, S), null); 
  const c = mk(42, 80, 4, 460); a.optSet = c.optSet = { routes: [a, c] }; assert.equal(betterOption(a, S), null, 'kleiner Vorteil: kein Hinweis'); assert.equal(betterOption({ optSet: { routes: [a] }, outPlan: a.outPlan }, S), null);
});
