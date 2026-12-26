// 3.7.8: Ortssuche und Reiseplan nennen für dieselbe Ladung dieselbe Dauer; Zeitpreise folgen dieser Dauer. Synthetische Werte.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { placeSuperchargerHint } from '../app/js/planner.js';
import { costOf, freshOwn, priceClass, siteMinutes, chargeMinutes, recommend, CAR_DEFAULTS, STATUS } from '../app/js/core.js';
const car = { ...CAR_DEFAULTS }, O = { energy: 0.5, session: 0, minute: null }, near = (a, b, e, m = '') => assert.ok(Math.abs(a - b) < e, `${m} ${a} ≠ ${b}`);

test('Gleiche Ladung, gleiche Dauer: Ortssuche und Reiseplan stimmen für jede Leistung und Akkugröße überein', () => {
  let n = 0; for (const cap of [52.5, 57.5, 75]) for (const kw of [50, 75, 100, 150, 250, 400]) for (const E of [10, 20, 30, 40]) {
    const c = { ...car, capacityKWh: cap }, from = Math.min(15, 100 - E / cap * 100), a = costOf(O, { energyKWh: E, kw, current: 'dc', car: c }), b = costOf(O, { energyKWh: E, kw, current: 'dc', car: c, fromPct: from }); near(a.minutes, b.minutes, 1e-9, `${cap}/${kw}/${E}`); near(a.total, b.total, 1e-9); n++;
  } assert.equal(n, 72);
});
test('Kein Lader ist schneller als seine Leistung; mehr Leistung dauert nie länger; mehr Energie dauert nie kürzer', () => {
  for (const E of [5, 20, 40, 57, 80]) { let last = Infinity; for (const kw of [50, 75, 100, 150, 250, 400]) { const m = siteMinutes(car, E, kw, 'dc'); assert.ok(m >= E / 0.94 / kw * 60 - 1e-9, `${E} kWh ${kw} kW`); assert.ok(m <= last + 1e-9); last = m; } }
  for (const kw of [50, 150, 300]) { let last = 0; for (let E = 1; E <= 90; E++) { const m = siteMinutes(car, E, kw, 'dc'); assert.ok(Number.isFinite(m) && m > last - 0.35, `${E} kWh ${kw} kW: ${m} nach ${last}`); last = m; } }
});
test('Bekannter Akkustand zählt, passt die Menge sonst nicht mehr in den Akku, beginnt die Ladung entsprechend früher', () => {
  near(siteMinutes(car, 10, 150, 'dc', 60), chargeMinutes(car, 60, 60 + 10 / 57.5 * 100, 150, 'dc'), 1e-9); assert.ok(siteMinutes(car, 10, 150, 'dc', 60) > siteMinutes(car, 10, 150, 'dc') * 1.4);
  near(siteMinutes(car, 40, 150, 'dc', 90), chargeMinutes(car, 100 - 40 / 57.5 * 100, 100, 150, 'dc'), 1e-9); for (const x of [null, '', undefined, NaN]) near(siteMinutes(car, 20, 150, 'dc', x), siteMinutes(car, 20, 150, 'dc'), 1e-9); assert.equal(siteMinutes(car, 0, 150, 'dc'), 0);
});
test('AC bleibt unverändert: begrenzt durch Säule oder Bordlader', () => { near(costOf(O, { energyKWh: 22, kw: 22, current: 'ac', car: { ...car, lossPct: 0 } }).minutes, 120, 1e-9); near(costOf(O, { energyKWh: 80, kw: 11, current: 'ac', car: { ...car, lossPct: 0 } }).minutes, 80 / 11 * 60, 1e-9); });
test('Zeitpreis ab Minute 45: ein 50-kW-Lader mit 36 kWh bleibt darunter (pauschal gerechnet wären es 70 min und 25 min Zuschlag)', () => { const k = costOf({ energy: 0.4, session: 0, minute: { v: 0.1, from: 45, cap: null } }, { energyKWh: 34, kw: 50, current: 'dc', car }); assert.ok(k.minutes < 45 && k.timeFee === 0, String(k.minutes)); });
test('Rangfolge: 50-kW-Lader mit 5 € Preisvorteil wird nicht mehr wegen überhöhter Ladezeit verdrängt', () => {
  const mk = (id, kw, e, lon) => { const offer = { energy: e, session: 0, minute: null, status: STATUS.OK, kind: 'adhoc', payOk: true }; return { st: { id, op: id, name: id, lat: 49.4, lon, maxKw: kw }, cur: 'dc', detourKm: 4, dist: 2, offer, offers: [offer], payOk: true, useOk: true, cost: costOf(offer, { energyKWh: 40, detourKm: 4, kw, current: 'dc', car }) }; };
  const c = { ...car, comfortPct: 50 }, r = recommend([mk('Langsam', 50, 0.40, 11), mk('Schnell', 300, 0.55, 11.1)], { mode: 'place', car: c, profile: 'balanced' }); assert.equal(r[0].c.st.id, 'Langsam', JSON.stringify(r.map(x => [x.key, x.c.st.id])));
});
test('Fahrzeugangaben sind an die Neuberechnung der Ortssuche angeschlossen', () => { const s = fs.readFileSync(new URL('../app/js/app.js', import.meta.url), 'utf8'), l = s.split('\n').find(x => /forEach\(id => \$\(id\)\.addEventListener\('change', repriceHere\)\)/.test(x)); for (const id of ['#cons', '#temp', '#tCap', '#soc', '#minStop', '#carPreset']) assert.ok(l?.includes(`'${id}'`), id); assert.ok(!/keine Ladekurve/.test(s)); });
test('Ortssuche: Supercharger mit zu altem Fahrertarif fehlt nie stillschweigend; Rangfolge und Preisstatus bleiben unberührt', () => {
  const sc = (id, km, e, o = {}) => ({ st: { id, op: 'Tesla', name: id, isTesla: true, lat: 49.5, lon: 11, maxKw: 250, groups: [{ cur: 'dc', kw: 250, n: 8 }] }, cur: 'dc', detourKm: km, offer: null, offers: [], saved: { energy: e, fetched: '2026-12-11T08:11:00Z', agedDays: 15 }, savedCost: { total: e * 43, minutes: 25 }, ...o }), res = { mode: 'place', recs: [], cands: [sc('weit', 40, 0.38), sc('nah', 5, 0.46)] }, S = { car, profile: { tesla: true } }, copy = JSON.stringify(res);
  const h = placeSuperchargerHint(res, S); assert.equal(h.c.st.id, 'nah', 'nächster sinnvoller Standort trotz etwas höherem Preis'); assert.equal(h.n, 2); assert.equal(JSON.stringify(res), copy);
  assert.equal(placeSuperchargerHint(res, { ...S, profile: { tesla: false } }), null); assert.equal(placeSuperchargerHint({ ...res, mode: 'route' }, S), null); assert.equal(placeSuperchargerHint({ ...res, recs: [{ c: res.cands[1] }] }, S), null, 'schon empfohlen');
  assert.equal(placeSuperchargerHint({ ...res, cands: [sc('zu', 5, 0.3, { gate: { shut: true } }), sc('fern', 5, 0.3, { tooFar: true }), sc('ohne', 5, 0.3, { saved: null })] }, S), null);
});
test('Heute selbst abgelesener Preis nimmt an der Rangfolge teil, ohne „bestätigt“ zu heißen; ältere Ablesungen und Strecke wie bisher', () => {
  const now = Date.now(), mk = (id, kw, e, km, lon, o = {}) => { const offer = { energy: e, session: 0, minute: null, status: STATUS.OK, kind: 'adhoc', payOk: true, ...o }; return { st: { id, op: id, name: id, lat: 49.4, lon, maxKw: kw }, cur: 'dc', detourKm: km, offer, offers: [offer], payOk: true, useOk: true, cost: costOf(offer, { energyKWh: 40, detourKm: km, kw, current: 'dc', car }) }; };
  const own = h => mk('SC', 250, 0.46, 5, 11, { kind: 'tesla', userEntry: true, fetched: new Date(now - h * 36e5).toISOString() }), other = mk('Markt', 50, 0.44, 13, 11.1), rec = (l, o = {}) => recommend(l, { mode: 'place', car, profile: 'balanced', ...o });
  const r = rec([other, own(1)]); assert.equal(r[0].c.st.id, 'SC'); assert.match(r[0].label, /eigene Ablesung/); assert.match(r[0].why, /nicht offiziell bestätigt/); assert.ok(!/Preis bestätigt\./.test(r[0].why), r[0].why); assert.equal(r[0].pclass, 'own');
  assert.equal(rec([other, own(30)])[0].c.st.id, 'Markt', 'älter als 24 h: wie bisher'); assert.ok(freshOwn(own(23).offer) && !freshOwn(own(25).offer) && !freshOwn({ ...own(1).offer, fetched: null }) && !freshOwn(other.offer)); assert.equal(priceClass(own(1).offer), 'own');
  const cheapOwn = rec([other, { ...own(1), cost: { ...own(1).cost, total: 10 } }]).find(x => x.key === 'cheap'); assert.ok(!/bestätigte Option/.test(cheapOwn.label), cheapOwn.label);
  const dir = { ...own(1), access: { level: 'dir' }, cost: { ...own(1).cost, total: 10 } }; assert.equal(rec([other, dir])[0].c.st.id, 'Markt', 'Zugang nur laut Verzeichnis: nie Hauptempfehlung'); assert.ok(rec([other, dir]).some(x => x.key === 'potential' && x.c.st.id === 'SC'), 'bleibt als „potenziell günstiger“ sichtbar');
  const route = c => ({ ...c, kmAlong: 50 }); assert.notEqual(rec([other, { ...own(1), cost: { ...own(1).cost, total: 10 } }].map(route), { mode: 'route', routeKm: 100, profile: null })[0].c.st.id, 'SC', 'Strecke unverändert');
});
test('Akku am Ziel: jeder erreichbare Wunsch wird eingehalten, sonst nennt der Plan den höchsten möglichen', async () => {
  const { planMain } = await import('../app/js/planner.js'), mk = (i, k, p) => ({ st: { id: 's' + i, op: 'X', name: 's' + i, maxKw: 250, lat: 49 + i * .1, lon: 11 }, cur: 'dc', points: 8, kmAlong: k, detourKm: 1, detourDir: true, offer: { energy: p, session: 0, minute: null, status: STATUS.OK, payOk: true, kind: 'adhoc' }, offers: [], payOk: true, useOk: true });
  const run = t => { const c = { ...car, capacityKWh: 52.5, consumption: 17.5, socPct: 80, targetPct: t, optMode: 'balanced', optChosen: true }; return planMain({ mode: 'route', routeKm: 420, routeMin: 240, trip: {}, cands: [mk(1, 80, .5), mk(2, 160, .4), mk(3, 240, .55), mk(4, 300, .45)] }, { car: c, profile: {}, trip: {}, rt: {} }); };
  let max = 0; for (let t = 5; t <= 100; t += 5) { const r = run(t); if (!r.outPlan.infeasible) { assert.ok(r.outPlan.arrivePct >= t - 0.5, `${t}: ${r.outPlan.arrivePct}`); assert.equal(r.arriveMax, null); max = t; } else assert.equal(r.arriveMax, max, `Wunsch ${t}`); } assert.ok(max >= 40 && max < 100, String(max));
});
