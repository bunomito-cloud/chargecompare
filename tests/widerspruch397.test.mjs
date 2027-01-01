// 3.9.7: Widersprüchliche Preisangaben werden nie still übernommen (erfundene Werte)
import test from 'node:test'; import assert from 'node:assert/strict';
import { evalRate, priceState, priceMark, STATUS } from '../app/js/core.js';
import { offersFor } from '../app/js/data.js';
import { PROFILE_DEFAULTS } from '../app/js/store.js';

const now = new Date('2026-06-10T10:00:00Z'), u = '2026-05-01T00:00:00Z', rate = (v, x = {}) => ({ p: [{ t: 'kwh', v }, ...(x.p || [])], u, vq: 'incl', ...(x.tt ? { tt: x.tt } : {}), ...(x.u ? { u: x.u } : {}) });
const go = (rates, groups, more = {}) => offersFor({ id: 'x:1', src: 'afir', cc: 'NL', op: 'Musterladen', gen: '2026-06-10T00:00:00Z', lat: 52, lon: 5, groups: groups || [{ cur: 'ac', kw: 11, n: 2, r: rates.map((_, i) => i) }], rates },
  { date: now, now, filters: { current: 'any', minKw: 0 }, research: [], profile: PROFILE_DEFAULTS, fxRates: {}, ...more });

test('verschiedene Preise für denselben Ladepunkt: der höchste zählt, gekennzeichnet; der andere bleibt sichtbar, aber außer Vergleich', () => {
  const o = go([rate(0.32), rate(0.36)]);
  assert.equal(o.best.energy, 0.36); assert.equal(o.best.status, STATUS.HINT); assert.equal(priceMark(o.best), '≤ 0,36'); assert.equal(priceState(o.best).k, 'conflict');
  assert.match(o.best.why, /0,32 \/ 0,36/); assert.equal(o.all.filter(x => x.energy === 0.32 && x.aside).length, 1);
});
test('auch bei gleichem kWh-Preis entscheidet die höhere Nebengebühr', () => {
  const o = go([rate(0.5), rate(0.5, { p: [{ t: 'flat', v: 1.99 }] })]);
  assert.equal(o.best.session, 1.99); assert.equal(o.best.status, STATUS.HINT); assert.ok(o.best.clash);
});
test('gleichlautende Meldungen sind kein Widerspruch und erscheinen einmal', () => {
  const o = go([rate(0.4), rate(0.4, { u: '2026-06-01T00:00:00Z' }), rate(0.4)]);
  assert.equal(o.best.status, STATUS.OK); assert.equal(o.all.filter(x => x.energy === 0.4).length, 1); assert.equal(o.best.updated, '2026-06-01T00:00:00Z');
});
test('verschiedene Leistungsklassen mit eigenem Preis sind kein Widerspruch', () => {
  const o = go([rate(0.4), rate(0.6)], [{ cur: 'ac', kw: 22, n: 2, r: [0] }, { cur: 'dc', kw: 150, n: 2, r: [1] }]);
  assert.equal(o.best.energy, 0.4); assert.equal(o.best.status, STATUS.OK); assert.ok(!o.all.some(x => x.clash));
});
test('ausdrücklicher Ad-hoc-Tarif geht je Ladepunkt vor, auch einem ohne Tarifart; ein veralteter verdrängt nichts still', () => {
  assert.equal(go([rate(0.33), rate(0.4, { tt: 'AD_HOC_PAYMENT' })]).best.energy, 0.4);
  assert.equal(go([rate(0.33), rate(0.4, { tt: 'AD_HOC_PAYMENT' })]).best.status, STATUS.OK);
  const old = go([rate(0.33), rate(0.4, { tt: 'AD_HOC_PAYMENT', u: '2023-01-01T00:00:00Z' })]);
  assert.deepEqual([old.best.energy, old.best.energyHi, old.best.status], [0.33, 0.4, STATUS.HINT]);
  // Der andere Ladepunkt derselben Station behält seinen eigenen Tarif
  const two = go([rate(0.33, { tt: 'REGULAR' }), rate(0.6, { tt: 'AD_HOC_PAYMENT' })], [{ cur: 'ac', kw: 22, n: 1, r: [0] }, { cur: 'dc', kw: 150, n: 1, r: [1] }]);
  assert.deepEqual(two.all.filter(x => x.energy != null).map(x => [x.energy, x.status]), [[0.33, STATUS.HINT], [0.6, STATUS.OK]]);
});
test('Tarif nur für Karte oder App heißt nie „bestätigter“ Ad-hoc-Preis', () => {
  const o = go([rate(0.45, { tt: 'REGULAR' })]); assert.equal(o.best.energy, 0.45); assert.equal(o.best.status, STATUS.HINT); assert.match(o.best.why, /Ladekarte oder App/);
});
test('Widerspruch innerhalb einer Meldung: höherer Wert, nie bestätigt', () => {
  assert.equal(evalRate({ p: [{ t: 'kwh', v: 0.29 }, { t: 'kwh', v: 0.39 }] }, now).energy, 0.39);
  const o = go([{ ...rate(0.29), p: [{ t: 'kwh', v: 0.29 }, { t: 'kwh', v: 0.39 }] }]); assert.equal(o.best.status, STATUS.HINT); assert.match(o.best.why, /0,29 und 0,39 €\/kWh/);
  const m = evalRate({ p: [{ t: 'min', v: 0 }, { t: 'kwh', v: 0.5 }, { t: 'min', v: 0.3, e: { fromKWh: 0 } }] }, now); assert.equal(m.minute.v, 0.3); assert.match(m.clash, /Zeitgebühr/);
  assert.equal(evalRate({ p: [{ t: 'kwh', v: 0.5 }, { t: 'kwh', v: 0.5 }, { t: 'min', v: 0.1, f: 60 }, { t: 'min', v: 0.1, f: 60 }] }, now).clash, undefined);
});
test('mit Zeit- oder Startgebühr entscheidet der Gesamtbetrag, nicht der kWh-Preis allein', () => {
  const g = [{ cur: 'ac', kw: 11, n: 1, r: [0] }, { cur: 'ac', kw: 22, n: 1, r: [1] }], r = [rate(0.4, { p: [{ t: 'flat', v: 5 }] }), rate(0.45)], total = o => 20 * o.energy + (o.session || 0);
  assert.equal(go(r, g, { total }).best.energy, 0.45); assert.equal(go([rate(0.4), rate(0.45)], g, { total }).best.energy, 0.4);
});
test('0 € ohne jede Gebühr ist keine belegte Kostenfreiheit: sichtbar, aber nie Empfehlung; reiner Zeitpreis bleibt wertbar', () => {
  const o = go([rate(0)]); assert.equal(o.best, null); assert.match(o.all[0].sanity, /kostenlos/);
  assert.equal(go([rate(0, { p: [{ t: 'min', v: 0.1 }] })]).best.minute.v, 0.1); assert.equal(go([rate(0), rate(0.4)]).best.energy, 0.4);
});
