// Praxisfehler 26.12.2026: Produktion und Testzugang mit gleicher Version, aber anderen Einstellungen. Alle Werte synthetisch.
import test from 'node:test'; import assert from 'node:assert/strict';
class Mem { constructor(o = {}) { this.m = new Map(Object.entries(o)); this.w = []; } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.w.push(k); this.m.set(k, String(v)); } removeItem(k) { this.w.push('-' + k); this.m.delete(k); } }
globalThis.localStorage = new Mem(); const { adoptSettings, testDiff, takeTest } = await import('../app/js/store.js'), { CAR_DEFAULTS } = await import('../app/js/core.js'), J = JSON.stringify, K = n => 'cc2.' + n, get = (st, k) => JSON.parse(st.getItem(k)), P = st => get(st, 'cc2.settings');
const voll = { at: '2026-12-25T10:00:00.000Z', from: 'cc4t.', voll: 1 }, prod = (car = {}, x = {}) => ({ v: 4, adopted: voll, contracts: {}, ...x, car: { ...CAR_DEFAULTS, optMode: 'balanced', ...car } }), T = (car = {}, x = {}) => ({ v: 4, contracts: { anbieterA: 'planA' }, ...x, car: { ...CAR_DEFAULTS, energyKWh: 80, current: 'ac', optMode: 'balanced', optChosen: true, ...car } });
const mem = (p, t, x = {}) => new Mem({ 'cc2.settings': J(p), 'cc4t.settings': J(t), ...x });
test('Praxisfehler: frühere Übernahme sperrt neuere Werte nicht mehr; je Version genau einmal', () => {
  const st = mem(prod(), T()), t0 = st.getItem('cc4t.settings'), r = adoptSettings(st, K, '3.7.7'); assert.deepEqual(P(st).contracts, { anbieterA: 'planA' }); assert.equal(P(st).car.energyKWh, 80); assert.equal(P(st).car.current, 'ac'); assert.equal(P(st).car.optChosen, true);
  assert.ok(['Tarife', 'Energiemenge', 'Ladeprofil', 'AC/DC'].every(n => r.names.includes(n)), J(r)); assert.deepEqual(testDiff(st, K), []); { const s = P(st); Object.assign(s.car, { pauseEveryMin: 0, pauseMin: 20, consHi: null, timeEurH: null, tempAuto: true }); st.setItem('cc2.settings', J(s)); assert.deepEqual(testDiff(st, K), [], 'ausgeschriebene Standardwerte sind keine Abweichung'); }
  assert.equal(st.getItem('cc4t.settings'), t0, 'Testzugang nur gelesen'); assert.ok(!st.w.some(k => k[0] === '-' || k.startsWith('cc4t.')), 'nichts gelöscht'); assert.equal(st.getItem('cc2.vorUebernahme'), J(prod()));
  const s = P(st); s.car.energyKWh = 40; s.contracts = {}; st.setItem('cc2.settings', J(s)); assert.equal(adoptSettings(st, K, '3.7.7'), null); assert.equal(P(st).car.energyKWh, 40);
  adoptSettings(st, K, '3.8.0'); assert.equal(P(st).car.energyKWh, 40, 'bewusste Rückkehr zum Standard bleibt auch bei der nächsten Version'); assert.deepEqual(P(st).contracts, {});
});
test('Eigene Produktionswerte gewinnen; Abweichung wird benannt und lässt sich mit einem Tippen übernehmen', () => {
  const st = mem(prod({ energyKWh: 30, optMode: 'price', optChosen: true }, { contracts: { anbieterB: 'planB' } }), T()); adoptSettings(st, K, '3.7.7'); const s = P(st); assert.equal(s.car.energyKWh, 30); assert.equal(s.car.optMode, 'price'); assert.deepEqual(s.contracts, { anbieterB: 'planB', anbieterA: 'planA' });
  assert.deepEqual(testDiff(st, K).sort(), ['Energiemenge', 'Ladeprofil']); assert.equal(takeTest(st, K), true); assert.equal(P(st).car.energyKWh, 80); assert.equal(P(st).car.optMode, 'balanced'); assert.equal(P(st).car.optChosen, true); assert.equal(P(st).contracts.anbieterB, 'planB', 'eigener Tarif bleibt'); assert.deepEqual(testDiff(st, K), []);
});
test('Nächste Freigabe: im Testzugang Geändertes kommt mit, in der Produktion Geändertes bleibt', () => {
  const st = mem(prod(), T({ radiusKm: 20 })); adoptSettings(st, K, '3.7.7'); const s = P(st); s.car.radiusKm = 25; st.setItem('cc2.settings', J(s)); st.setItem('cc4t.settings', J(T({ radiusKm: 30, energyKWh: 60 }))); adoptSettings(st, K, '3.8.0'); assert.equal(P(st).car.energyKWh, 60); assert.equal(P(st).car.radiusKm, 25);
  const a = mem(prod({ energyKWh: 30 }), T()); adoptSettings(a, K, '3.7.7'); adoptSettings(a, K, '3.8.0'); assert.equal(P(a).car.energyKWh, 30, 'einmal behaltener eigener Wert wird später nicht überschrieben');
});
test('Zwei Fahrzeuge werden nie gemischt, Fahrtwerte nicht übernommen, Listen ergänzt ohne Gelöschtes zurückzuholen', () => {
  const st = mem(prod({ capacityKWh: 60, consumption: 17 }), T({ capacityKWh: 75, consumption: 21, dcMaxKw: 250, socPct: 44, tempC: -3 }), { 'cc4t.journal': J([{ id: 'alt', created: '2026-12-20T10:00' }, { id: 'neu', created: '2026-12-26T06:00' }]), 'cc2.journal': J([{ id: 'eigen' }]) }); adoptSettings(st, K, '3.7.7');
  const c = P(st).car; assert.equal(c.capacityKWh, 60); assert.equal(c.consumption, 17); assert.equal(c.dcMaxKw, CAR_DEFAULTS.dcMaxKw); assert.equal(c.socPct, null); assert.equal(c.tempC, null); assert.equal(c.energyKWh, 80); assert.deepEqual(get(st, 'cc2.journal').map(x => x.id), ['eigen', 'neu']); assert.ok(testDiff(st, K).includes('Fahrzeug'));
  st.setItem('cc2.journal', J([])); adoptSettings(st, K, '3.8.0'); assert.deepEqual(get(st, 'cc2.journal'), []);
});
test('Erstübernahme sichert den gemeinsamen Stand; ohne Testzugang, im Testzugang selbst und bei defekten Daten passiert nichts', () => {
  const st = new Mem({ 'cc4t.settings': J(T()) }); adoptSettings(st, K, '3.7.7'); const s = P(st); assert.equal(s.adopted.ver, '3.7.7'); s.contracts = {}; st.setItem('cc2.settings', J(s)); adoptSettings(st, K, '3.8.0'); assert.deepEqual(P(st).contracts, {});
  const leer = new Mem({ 'cc2.settings': J(prod()) }); assert.equal(adoptSettings(leer, K, '3.7.7'), null); assert.equal(testDiff(leer, K), null); assert.equal(leer.getItem('cc2.settings'), J(prod()));
  const t = new Mem({ 'cc4t.settings': J({ ...T(), adopted: voll }), 'cc2.settings': J(prod({ energyKWh: 20 })) }); assert.equal(adoptSettings(t, n => 'cc4t.' + n, '3.7.7'), null); assert.equal(testDiff(t, n => 'cc4t.' + n), null); assert.equal(takeTest(t, n => 'cc4t.' + n), false);
  const d = new Mem({ 'cc2.settings': J(prod()), 'cc4t.settings': '{kaputt' }); assert.equal(adoptSettings(d, K, '3.7.7'), null); assert.equal(testDiff(d, K), null); assert.ok(!(get(mem(prod(), T()), 'cc2.settings').ocmKey));
});
test('Der gemeinsame Stand enthält keinen Schlüssel', () => { const st = mem(prod(), T({}, { ocmKey: 'proxy-injected' })); adoptSettings(st, K, '3.7.7'); assert.equal(P(st).ocmKey, 'proxy-injected'); assert.ok(!st.getItem('cc2.basis').includes('proxy-injected')); });
