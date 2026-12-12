import test from 'node:test'; import assert from 'node:assert/strict';
import { evalRate, costOf, parseFreeText, machineStatus, researchStatus, recommend, tripModel, CAR_DEFAULTS, STATUS, cheapestAhead, parseToll } from '../app/js/core.js';
const tesla = {p:[{t:'kwh',v:0.55},{t:'kwh',v:0.34,w:{s:'2026-11-05T23:00:00Z',in:[{t:[['00:00','04:00']]}]}},{t:'kwh',v:0.4,w:{s:'2026-11-05T23:00:00Z',in:[{t:[['04:00','08:00']]}]}},{t:'kwh',v:0.65,w:{s:'2026-11-05T23:00:00Z',in:[{t:[['08:00','20:00']]}]}},{t:'kwh',v:0.58,w:{s:'2026-11-05T23:00:00Z',in:[{t:[['20:00','00:00']]}]}}],u:'2026-11-06T03:50:25Z'};
test('Tesla Fürth Zeitfenster (Ortszeit)', () => {
  assert.equal(evalRate(tesla, new Date('2026-12-12T12:00:00+01:00')).energy, 0.65);
  assert.equal(evalRate(tesla, new Date('2026-12-12T02:00:00+01:00')).energy, 0.34);
  assert.equal(evalRate(tesla, new Date('2026-12-12T21:30:00+01:00')).energy, 0.58);
  assert.equal(evalRate(tesla, new Date('2026-12-12T05:00:00+01:00')).energy, 0.40);
  const a = cheapestAhead(tesla, new Date('2026-12-12T12:00:00+01:00')); assert.equal(a.energy, 0.34);
});
test('EnBW Minutengebühr ab 30 min in Kosten', () => {
  const p = evalRate({p:[{t:'kwh',v:0.79},{t:'min',v:0.24,f:30,to:0}]}, new Date());
  const car = {...CAR_DEFAULTS};
  const c = costOf(p, {energyKWh:40, detourKm:0, kw:50, current:'dc', car});
  // 40 kWh / (50*0.65) kW = 73.8 min -> 43.8 min * 0.24
  assert.ok(Math.abs(c.timeFee - (40/32.5*60-30)*0.24) < 1e-6); assert.ok(Math.abs(c.energyCost - 31.6) < 1e-9);
  const c2 = costOf(p, {energyKWh:40, detourKm:10, kw:150, current:'dc', car});
  assert.ok(Math.abs(c2.detourKWh - 1.6) < 1e-9); assert.equal(c2.timeFee, 0);
});
test('Unbekannt nie 0, HRK veraltet, ct/kWh', () => {
  assert.equal(parseFreeText('paid'), null); assert.equal(parseFreeText('2,98 HRK per kWh').obsolete, true);
  assert.equal(parseFreeText('35 ct/kWh').energy, 0.35); assert.equal(parseFreeText('€0.37/kWh peak 0.41').energy, 0.37);
  assert.equal(parseFreeText('0,50 €/kWh').energy, 0.5);
});
test('Statusstufen', () => {
  const now = new Date('2026-12-12T12:00:00Z');
  assert.equal(machineStatus({generated:'2026-12-12T08:00:00Z', updated:'2026-12-01', now}).status, STATUS.OK);
  assert.equal(machineStatus({generated:'2026-12-01T08:00:00Z', updated:'2026-12-01', now}).status, STATUS.OLD);
  assert.equal(machineStatus({generated:'2026-12-12T08:00:00Z', updated:'2026-12-01', now, vq:'unklar'}).status, STATUS.HINT);
  assert.equal(researchStatus({checked:'2026-01-26T12:00:00+01:00', confidence:'hinweis'}, now).status, STATUS.OLD);
  assert.equal(researchStatus({checked:'2026-12-10T12:00:00+01:00', confidence:'bestaetigt'}, now).status, STATUS.OK);
  assert.equal(researchStatus({checked:'2026-12-10T12:00:00+01:00', confidence:'hinweis', upTo:true}, now).status, STATUS.HINT);
});
test('Kein Ladestopp / Ladestopp nötig', () => {
  const car = {...CAR_DEFAULTS, socPct:90, reservePct:15, consumption:16};
  assert.equal(tripModel(car, 170).noStop, true);
  assert.equal(tripModel(car, 600).noStop, false);
  assert.equal(tripModel({...car, socPct:null}, 170), null);
});
test('Empfehlungen: veraltet/unbekannt nie im Ranking', () => {
  const mk = (id, e, st, op='X') => ({ st:{id, op, lat:49, lon:11, maxKw:150}, offer:{energy:e, status:st, kind:'adhoc'}, cost:{total:e*40, minutes:20}, detourKm:1 });
  const r = recommend([mk('a',0.2,STATUS.OLD), mk('b',0.5,STATUS.OK,'Y'), mk('c',0.6,STATUS.HINT,'Z'), mk('d',0.1,STATUS.UNK)], {mode:'place', car:CAR_DEFAULTS});
  assert.equal(r[0].c.st.id, 'b'); assert.ok(!r.some(x => ['a','d'].includes(x.c.st.id)));
});
import { normOCM, matchingGroups } from '../app/js/data.js';
test('AC/DC-Filter: OCM-Stromarten korrekt', () => {
  const st = normOCM({ ID: 1, AddressInfo: { Latitude: 46, Longitude: 11, Country: { ISOCode: 'IT' } }, Connections: [
    { ConnectionTypeID: 33, CurrentTypeID: 30, PowerKW: 150, Quantity: 2 }, { ConnectionTypeID: 25, CurrentTypeID: 20, PowerKW: 22, Quantity: 2 }, { ConnectionTypeID: 33, CurrentTypeID: null, PowerKW: 50 }] });
  assert.deepEqual(st.groups.map(g => g.cur), ['dc', 'ac', 'dc']);
  assert.equal(matchingGroups(st, { current: 'dc', minKw: 50, ccsOnly: true }).length, 2);
  assert.equal(matchingGroups(st, { current: 'ac', minKw: 0 }).length, 1);
  assert.equal(matchingGroups(st, { current: 'dc', minKw: 100, ccsOnly: true }).length, 1);
});
import { offersFor } from '../app/js/data.js';
test('Fremdwährung: ohne Kurs UNBEKANNT, mit Kurs umgerechnet, Original bleibt erhalten', () => {
  const st = { id: 'ocm:9', src: 'ocm', op: 'GOFAST', name: 'GOFAST', cc: 'CH', lat: 47, lon: 8.5, groups: [{ n: 2, cur: 'dc', kw: 150, conn: ['ccs'], r: [] }], rates: [], extra: [] };
  const e = { id: 'x', operator: 'GOFAST', match: 'gofast', country: 'CH', current: 'dc', kind: 'adhoc', energy: 0.69, currency: 'CHF', payment: ['card'], checked: new Date().toISOString(), confidence: 'bestaetigt', source: { title: 't', url: 'https://example.org' } };
  const base = { date: new Date(), now: new Date(), filters: { current: 'dc', minKw: 50, ccsOnly: true }, research: [e], profile: { visa: true } };
  const a = offersFor(st, { ...base, fxRates: {} });
  assert.equal(a.all[0].status, 'UNBEKANNT'); assert.equal(a.best, null);
  const b = offersFor(st, { ...base, fxRates: { CHF: 0.92 } });
  assert.ok(Math.abs(b.best.energy - 0.69 / 0.92) < 1e-9); assert.equal(b.best.energyOrig, 0.69); assert.equal(b.best.currency, 'CHF');
});
test('Tesla: Fahrertarif getrennt, ohne Erfassung Obergrenze = Ad-hoc (HINWEIS)', () => {
  const st = { id: 'tesla:1', src: 'afir', op: 'Tesla, Inc.', cc: 'DE', lat: 49.49, lon: 10.99, isTesla: true, gen: new Date().toISOString(), groups: [{ n: 8, cur: 'dc', kw: 250, conn: ['ccs'], r: [0] }], rates: [{ p: [{ t: 'kwh', v: 0.65 }], u: new Date().toISOString() }], extra: [] };
  const ctx = { date: new Date(), now: new Date(), filters: { current: 'dc', minKw: 50, ccsOnly: true }, research: [], profile: { tesla: true, visa: true }, fxRates: {} };
  const o = offersFor(st, ctx);
  assert.equal(o.best.kind, 'tesla-bound'); assert.equal(o.best.status, 'HINWEIS'); assert.equal(o.best.energy, 0.65);
  assert.ok(o.all.some(x => x.kind === 'tesla-adhoc' && /Fremdfahrzeuge/.test(x.label)));
  const u = { id: 'u', stationId: 'tesla:1', operator: 'Tesla', kind: 'tesla', energy: 0.31, currency: 'EUR', payment: ['tesla'], checked: new Date().toISOString(), confidence: 'bestaetigt', origin: 'user' };
  const o2 = offersFor(st, { ...ctx, research: [u] });
  assert.equal(o2.best.kind, 'tesla'); assert.equal(o2.best.energy, 0.31); assert.equal(o2.best.status, 'BESTÄTIGT');
});

test('Maut-Eingabe: Originalwährung, Umrechnung, fehlender Kurs, leer', () => {
  assert.equal(parseToll(''), null);
  assert.deepEqual(parseToll('12,80 EUR; 11 €', {}).eur.toFixed(2), '23.80');
  const r = parseToll('EUR 10; 40 CHF', { CHF: 0.93 }); assert.equal(r.eur.toFixed(2), '47.20');
  assert.deepEqual(parseToll('9 HRK', {}).missing, ['HRK']);
  assert.ok(Number.isNaN(parseToll('zehn Euro').eur));
});
