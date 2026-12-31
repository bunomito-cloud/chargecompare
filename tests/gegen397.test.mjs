// 3.9.7: Befunde der unabhängigen Gegenprüfung (erfundene Betriebe, Orte und Preise)
import test from 'node:test'; import assert from 'node:assert/strict';
const mem = new Map(); globalThis.localStorage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) };
const { offersFor, normTile, researchMatches } = await import('../app/js/data.js'); const { groupSites, stripLegal } = await import('../app/js/sites.js');
const { evalRate, priceState, STATUS } = await import('../app/js/core.js'); const { liveStatus } = await import('../app/js/live.js'); const { addUserPrice, loadResearch, saveResearch, PROFILE_DEFAULTS } = await import('../app/js/store.js');
const now = new Date(), iso = now.toISOString(), k = v => ({ t: 'kwh', v }), rate = (p, x = {}) => ({ p: Array.isArray(p) ? p : [k(p)], u: iso, vq: 'incl', ...x });
const go = (rates, more = {}, groups = null) => offersFor({ id: 'x:1', src: 'afir', cc: 'NL', op: 'Musterladen', gen: iso, lat: 52, lon: 5, groups: groups || [{ cur: 'ac', kw: 11, n: 2, r: rates.map((_, i) => i) }], rates }, { date: now, now, filters: { current: 'any', minKw: 0 }, research: [], profile: PROFILE_DEFAULTS, fxRates: { CHF: 0.9 }, ...more });
const roh = (id, o, g, r = [], x = {}) => normTile({ id, o, la: 50, lo: 9, a: 'Musterweg 1, 12345 Musterstadt', g: g.map(([n, kw, ...ix]) => ({ n, c: 'dc', kw, k: ['ccs'], r: ix })), r: r.map(v => rate(v)), u: iso, _gen: iso, ...x }, x.src || 'afir');
const n = s => s.groups.reduce((a, g) => a + g.n, 0);

test('Neue eigene Ablesung ersetzt die alte unter der früheren Kennung und nach Umbenennung des Betreibers', () => {
  const st = roh('ndw:77', 'Beispielnetz', [[2, 50]], [], { src: 'ndw' }); st.cc = 'NL'; const p = { visa: true };
  for (const alt of ['ndw:77', 'ndw:77~altername']) {
    saveResearch([]); const r = addUserPrice({ ...st, id: alt }, { energy: .4, kind: 'adhoc', payment: ['card'], kw: 50 }); assert.ok(r.ok, JSON.stringify(r)); const l = loadResearch(); l[0].operator = st.op; saveResearch(l);
    assert.equal(researchMatches(loadResearch()[0], st, []), true); addUserPrice(st, { energy: .6, kind: 'adhoc', payment: ['card'] });
    assert.deepEqual(loadResearch().map(e => [e.energy, e.stationKw]), [[.6, 50]]);
  }
  saveResearch([{ id: 'user-ndw:77-adhoc', stationId: 'ndw:77', lat: 52.5, lon: 5.5, energy: .3 }]); addUserPrice(st, { energy: .6, kind: 'adhoc', payment: ['card'] }); assert.equal(loadResearch().length, 2); // andere Station mit derselben Nummer bleibt
  assert.equal(researchMatches({ stationId: 'ndw:77', operator: 'Beispielnetz' }, st, []), true); assert.equal(researchMatches({ stationId: 'ndw:77', operator: 'Musterstrom' }, st, []), false);
});
test('Gesamtkostenvergleich kennt die Stromart der Station', () => {
  const seen = []; go([rate([k(.4), { t: 'flat', v: 1 }]), rate(.5)], { total: (o, kw, gs) => (seen.push(gs?.every(g => g.cur === 'ac')), o.energy) }, [{ cur: 'ac', kw: 11, n: 1, r: [0] }, { cur: 'ac', kw: 22, n: 1, r: [1] }]); assert.ok(seen.length && seen.every(Boolean));
});
test('Belegung: Plattform mit Zustandsangaben geht einer voller „unbekannt“ vor', () => {
  const s = dc => ({ at: iso, dc, ac: [0, 0, 0, 0], old: { dc: 0, ac: 0 }, oldAt: null }), m = new Map([['datex2_ewe|1', s([2, 1, 0, 0])], ['datex2_enbw|2', s([0, 0, 0, 4])]]);
  assert.deepEqual(liveStatus({ ids: ['ewe:1', 'enbw:2'], multi: true, groups: [{ n: 4, cur: 'dc' }] }, m).dc, [2, 1, 0, 0]);
});
test('Gleicher kWh-Preis: späte Zeitgebühr und Blockiergebühr zählen beim „höchsten“ mit', () => {
  const o = go([rate(.4), rate([k(.4), { t: 'min', v: .1, f: 240 }])]); assert.equal(o.best.minute?.v, .1);
  const i = go([rate(.4), rate([k(.4), { t: 'idle', v: .1, f: 60 }])]); assert.equal(i.best.idle?.v, .1);
});
test('Obergrenze ist nie höher als der höchste gemeldete Preis', () => {
  assert.equal(go([rate(.5, { vq: 'unklar', vhi: 1.2 }), rate(.59)]).best.energyHi, .6);
});
test('Widerspruchstexte: Währung, Startgebühr, Rundung, Mehrwertsteuer', () => {
  assert.match(evalRate({ cur: 'CHF', p: [k(.3), k(.5)] }, now).clash, /CHF\/kWh/); assert.equal(evalRate({ p: [k(.5), { t: 'flat', v: .8 }, { t: 'flat', v: 1.2 }] }, now).session, 1.2);
  const r = go([rate(.5899), rate(.59)]); assert.equal(r.best.status, STATUS.OK); assert.equal(r.best.energy, .59); assert.equal(r.best.clash, undefined);
  assert.match(go([rate(.5, { vq: 'unklar', vhi: 1.2 }), rate(.5)]).best.clash, /MwSt/);
});
test('Ein unplausibler Wert löscht den plausiblen Preis nicht, macht ihn aber nie „bestätigt“', () => {
  for (const x of [rate(59), rate([k(.5), { t: 'min', v: 9 }]), rate(0)]) { const o = go([rate(.59), x]); assert.equal(o.best?.energy, .59); assert.equal(o.best.status, STATUS.HINT); assert.ok(o.best.clash); assert.ok((o.best.energyHi ?? .59) < .6); }
});
test('Ad-hoc-Platzhalter von 0 € verdrängt keinen gemeldeten Preis', () => {
  const o = go([rate(0, { tt: 'AD_HOC_PAYMENT' }), rate(.17)]); assert.equal(o.best?.energy, .17); assert.equal(o.best.status, STATUS.HINT); assert.ok(o.best.clash);
});
test('Veraltet geht vor widersprüchlich', () => { assert.equal(priceState({ energy: .5, energyHi: .5, status: STATUS.OLD, clash: 'x' }).k, 'old'); });
test('Zwei Plattformen: nur derselbe Betreibername gilt als dieselbe Säule', () => {
  const z = groupSites([roh('platta:1', 'Stadtwerke Musterstadt', [[2, 50]]), roh('plattb:1', 'Autohaus Musterstadt', [[2, 50]])]); assert.equal(z.reduce((a, s) => a + n(s), 0), 4);
});
test('Zwei Plattformen: Ergebnis hängt nicht von der Reihenfolge ab', () => {
  const o = 'Beispielnetz GmbH', L = [roh('platta:1', o, [[2, 50, 0]], [.5]), roh('platta:2', o, [[2, 50, 0]], [.6]), roh('plattb:1', o, [[2, 50, 0]], [.55])], perm = [[0, 1, 2], [2, 0, 1], [1, 2, 0], [2, 1, 0]];
  const f = p => JSON.stringify(groupSites(p.map(i => structuredClone(L[i]))).map(s => [(s.ids || [s.id]).slice().sort(), n(s)]).sort()); assert.equal(new Set(perm.map(f)).size, 1, perm.map(f).join('\n'));
});
test('Zwei Plattformen: abweichender Preis je Säulengruppe wird erkannt; fehlende oder gerundete Leistung ist dieselbe Säule', () => {
  const o = 'Beispielnetz GmbH', z = groupSites([roh('platta:1', o, [[2, 50, 0], [2, 50, 1]], [.5, .6]), roh('plattb:1', o, [[4, 50, 0]], [.6])]); assert.equal(z.length, 1); assert.equal(n(z[0]), 4);
  const b = offersFor(z[0], { date: now, now, filters: { current: 'any', minKw: 0 }, research: [], profile: PROFILE_DEFAULTS, fxRates: {} }).best; assert.ok(b.clash); assert.equal(b.energyHi, .6);
  for (const kw of [null, 149]) { const y = groupSites([roh('platta:1', o, [[2, 150, 0]], [.5]), roh('plattb:1', o, [[2, kw]])]); assert.equal(y.length, 1); assert.equal(n(y[0]), 2); assert.equal(y[0].groups[0].kw, 150); }
  const g = groupSites([roh('platta:1', o, [[2, 50, 0], [2, 50, 1]], [.5, .6]), roh('plattb:1', o, [[2, 50, 0], [2, 50, 1]], [.5, .6])])[0]; assert.ok(!offersFor(g, { date: now, now, filters: { current: 'any', minKw: 0 }, research: [], profile: PROFILE_DEFAULTS, fxRates: {} }).best.clash);
});
test('Rechtsform ohne Leerzeichen', () => { assert.equal(stripLegal('Muster mbH&Co.KG'), 'Muster'); });
test('Zusammengeführter Standort: Die eigene Ablesung an der genauen Station ersetzt die unter der Kennung der anderen Plattform', () => {
  const o = 'Beispielnetz GmbH', L = [roh('platz:9', o, [[2, 50, 0]], [.5]), roh('platta:1', o, [[2, 50, 0]], [.5])], z = groupSites(structuredClone(L))[0], p = { energy: .4, kind: 'adhoc', payment: ['card'], kw: 60 };
  const best = () => offersFor(z, { date: now, now, filters: { current: 'any', minKw: 0 }, research: loadResearch(), profile: PROFILE_DEFAULTS, fxRates: {} }).best.energy; assert.equal(z.id, 'platta:1');
  saveResearch([]); addUserPrice(L[0], p); assert.equal(best(), .4); addUserPrice(z, { ...p, energy: .6, kw: null }); assert.deepEqual(loadResearch().map(e => [e.energy, e.stationKw]), [[.6, 60]]); assert.equal(best(), .6);
  // frühere, nicht mehr gemeldete Kennung am selben Ort: bleibt erhalten, die genaue Ablesung geht aber vor
  saveResearch([]); addUserPrice({ ...L[0], id: 'altquelle:5' }, p); assert.equal(best(), .4); addUserPrice(z, { ...p, energy: .6 }); assert.equal(loadResearch().length, 2); assert.equal(best(), .6);
});
test('Zahl als stationId legt die Suche nicht lahm', () => {
  const e = { stationId: 4711, operator: 'M', country: 'FR', energy: .4, currency: 'EUR', kind: 'adhoc', payment: ['card'], checked: iso.slice(0, 10), confidence: 'bestaetigt', source: { title: 't' } };
  assert.doesNotThrow(() => go([rate(.5)], { research: [e] }));
});
test('Unplausibel auch erst durch Mehrwertsteuer oder ohne Wechselkurs: der plausible Preis bleibt', () => {
  for (const x of [rate(1.15, { vq: 'unklar' }), rate(.5, { cur: 'SEK' })]) { const o = go([rate(.59), x]); assert.equal(o.best?.energy, .59); assert.ok(o.best.clash); }
});
test('In sich widersprüchliche Meldung wird nicht hinter einer gleich teuren versteckt', () => {
  for (const r of [[rate(.5), rate([k(.3), k(.5)])], [rate([k(.3), k(.5)]), rate(.5)]]) { const o = go(r); assert.equal(o.best.energy, .5); assert.equal(o.best.status, STATUS.HINT); assert.ok(o.best.clash); }
});
test('Zwei Plattformen: Reihenfolge ähnlicher Leistungen, fehlende Leistung und zwei Teilmeldungen zählen nicht doppelt', () => {
  const o = 'Beispielnetz GmbH', sum = l => l.reduce((a, s) => a + n(s), 0), best = s => offersFor(s, { date: now, now, filters: { current: 'any', minKw: 0 }, research: [], profile: PROFILE_DEFAULTS, fxRates: {} }).best;
  const a = groupSites([roh('platta:1', o, [[2, 50, 0], [2, 52, 1]], [.5, .6]), roh('plattb:1', o, [[2, 52, 1], [2, 50, 0]], [.5, .6])]); assert.equal(sum(a), 4); assert.ok(!best(a[0]).clash);
  const b = groupSites([roh('platta:1', o, [[1, 300], [1, 50]]), roh('plattb:1', o, [[2, null, 0]], [.59])]); assert.equal(b.length, 1); assert.deepEqual(b[0].groups.map(g => [g.n, g.kw, g.r.length]).sort(), [[1, 300, 1], [1, 50, 1]].sort());
  for (const B of [roh('plattb:1', o, [[4, 50, 0]], [.6]), roh('plattb:1', o, [[2, 50, 0], [2, 50, 1]], [.5, .6])]) { const c = groupSites([roh('platta:1', o, [[2, 50, 0]], [.5]), roh('platta:2', o, [[2, 50, 0]], [.6]), B]); assert.equal(sum(c), 4, JSON.stringify(c.map(n))); assert.equal(c.length, 1); }
  const d = groupSites([roh('platta:1', o, [[2, 50, 0]], [.5]), roh('platta:2', o, [[2, 50, 0]], [.6]), roh('plattb:1', o, [[2, 50, 0]], [.6])]); assert.equal(d.length, 2); assert.equal(sum(d), 4); // die zweite Plattform kennt nur einen Teil: der andere bleibt eigenständig
});
