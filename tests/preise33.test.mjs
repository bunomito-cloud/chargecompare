// 3.3: selbstständige Preisaktualisierung – Datenstände, Ausfall mit Bestandsdaten, Tesla-Änderungsprüfung
import test from 'node:test'; import assert from 'node:assert/strict';
globalThis.location ??= { href: 'https://x.test/' };
let now = Date.parse('2026-12-24T10:00:00Z'); const real = Date.now; Date.now = () => now;
const D = await import('../app/js/data.js'), C = await import('../app/js/contracts.js'); let fail = false, gen = '2026-12-24T09:00:00Z', calls = [];
globalThis.fetch = async u => { calls.push(String(u)); if (fail) throw new TypeError('x'); const j = /meta\.json/.test(u) ? { generated: gen, tiles: [] } : /status\.json/.test(u) ? { checked: gen, plans: {} } : /catalog/.test(u) ? { providers: [] } : /sites\.json/.test(u) ? { meta: { generated: gen }, sites: [] } : { generated: gen, entries: [] }; return { ok: true, status: 200, json: async () => j }; };
const metas = () => calls.filter(u => /meta\.json/.test(u)).length;
test('Bedarfsabruf: Datenstände gleichzeitig nur einmal, höchstens alle 15 min; neuer Stand wird erkannt', async () => {
  const [a, b] = await Promise.all([D.freshenPrices(), D.freshenPrices()]); assert.equal(a, b); assert.equal(metas(), 6);
  now += 14 * 6e4; await D.freshenPrices(); assert.equal(metas(), 6); now += 2 * 6e4; gen = '2026-12-24T10:10:00Z'; assert.notEqual(await D.freshenPrices(), a); assert.equal(metas(), 12);
});
test('Ausfall: geladener Stand bleibt mit echtem Zeitstempel, nächster Bedarf versucht es erneut', async () => {
  const s = D.priceStamp(), q = await D.qwelloPrices(), c = await C.loadCatalog(); now += 40 * 6e4; fail = true; assert.equal(await D.freshenPrices(), s); assert.equal((await D.qwelloPrices()).meta.generated, q.meta.generated); assert.equal(await C.loadCatalog(), c, 'Tarifkatalog bleibt');
  fail = false; gen = '2026-12-24T11:00:00Z'; assert.notEqual(await D.freshenPrices(), s); assert.equal((await C.loadCatalog()).statusAt, gen);
});
test('Takt und überfällige Aktualisierung werden benannt', () => {
  const t = h => new Date(now - h * 36e5).toISOString(); assert.match(D.feedNote('fr', t(5), now), /alle 6 Stunden$/); assert.match(D.feedNote('fr', t(20), now), /überfällig – Bestandsdaten, 20 h alt/); assert.match(D.feedNote('afir', t(96), now), /4 Tage alt/); assert.equal(D.feedNote('kwi', t(1), now), ''); assert.equal(D.feedNote('fr', null, now), '');
});
const row = v => [Array(24).fill(v)], st = (v, u, kwi = {}, g = {}) => ({ isTesla: true, cc: 'DE', lat: 49, lon: 11, gen: '2026-12-24T09:00:00Z', groups: [{ r: [0], cur: 'dc', kw: 250 }], rates: [{ p: [{ t: 'kwh', v }], u }], kwi: { tz: 'Europe/Berlin', checked: '2026-12-10T00:00:00Z', T: row(0.4), N: row(0.55), ...kwi }, ...g });
test('Tesla: Registermeldung zeigt Preisänderungen an, ersetzt aber nie den Fahrertarif', () => {
  const at = new Date('2026-12-24T10:00:00Z'); assert.equal(D.teslaCheck(st(0.55, '2026-11-06T00:00:00Z'), at).state, 'same'); assert.equal(D.teslaCheck(st(0.62, '2026-12-20T00:00:00Z'), at).state, 'changed');
  assert.equal(D.teslaCheck(st(0.62, '2026-11-06T00:00:00Z'), at), null, 'Abweichung mit älterer Meldung: keine Aussage'); assert.equal(D.teslaCheck(st(0.55, 'x', {}, { gen: '2026-12-20T09:00:00Z' }), at), null, 'Register selbst veraltet'); assert.equal(D.teslaCheck(st(0.55, 'x', { N: null }), at), null); assert.equal(D.teslaCheck({ isTesla: true }, at), null);
  const s = st(0.62, '2026-12-20T00:00:00Z'); D.teslaCheck(s, at); assert.equal(s.kwi.T[0][0], 0.4); const o = D.offersFor({ ...s, kwi: undefined, name: 'T', op: 'Tesla', addr: '', maxKw: 250, extra: [] }, { date: at, now: at, filters: { current: 'dc' }, research: [], profile: { tesla: true } });
  assert.equal(o.best, null, 'Fremdfahrzeugpreis nie Fahrertarif');
});
test.after(() => { Date.now = real; });
