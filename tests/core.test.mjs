import test from 'node:test'; import assert from 'node:assert/strict';
import { evalRate, costOf, parseFreeText, machineStatus, researchStatus, recommend, tripModel, CAR_DEFAULTS, STATUS, cheapestAhead, parseToll, planStops } from '../app/js/core.js';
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
  const car = {...CAR_DEFAULTS, lossPct: 0}; // Gebührenlogik ohne Ladeverlust (2.14: Standard jetzt DC 6 %, AC 10 %)
  const c = costOf(p, {energyKWh:40, detourKm:0, kw:50, current:'dc', car});
  // 3.7.8 Ladekurve: 40 kWh in 57,5 kWh ab 15 % bis 84,6 %. Bis 80,9 % liefert das Fahrzeug mindestens 50 kW, der Lader begrenzt; danach fällt die Kurve leicht darunter: 48,2 min bei vollen 50 kW, höchstens 1 min mehr
  assert.ok(c.minutes > 48 && c.minutes < 49.2, String(c.minutes)); assert.ok(Math.abs(c.timeFee - (c.minutes - 30) * 0.24) < 1e-9); assert.ok(Math.abs(c.energyCost - 31.6) < 1e-9);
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
test('Tesla: ohne Fahrertarif UNBEKANNT, Fremdfahrzeugpreis nie Ersatz', () => {
  const st = { id: 'tesla:1', src: 'afir', op: 'Tesla, Inc.', cc: 'DE', lat: 49.49, lon: 10.99, isTesla: true, gen: new Date().toISOString(), groups: [{ n: 8, cur: 'dc', kw: 250, conn: ['ccs'], r: [0] }], rates: [{ p: [{ t: 'kwh', v: 0.65 }], u: new Date().toISOString() }], extra: [] };
  const ctx = { date: new Date(), now: new Date(), filters: { current: 'dc', minKw: 50, ccsOnly: true }, research: [], profile: { tesla: true, visa: true }, fxRates: {} };
  const o = offersFor(st, ctx);
  assert.equal(o.best, null);
  assert.ok(o.all.some(x => x.kind === 'tesla-unknown' && x.status === 'UNBEKANNT' && x.energy == null));
  assert.ok(!o.all.some(x => x.kind === 'tesla-bound'));
  assert.ok(o.all.some(x => x.kind === 'tesla-adhoc' && /Fremdfahrzeuge/.test(x.label)));
  const u = { id: 'u', stationId: 'tesla:1', operator: 'Tesla', kind: 'tesla', energy: 0.31, currency: 'EUR', payment: ['tesla'], checked: new Date().toISOString(), confidence: 'bestaetigt', origin: 'user' };
  const o2 = offersFor(st, { ...ctx, research: [u] });
  assert.equal(o2.best.kind, 'tesla'); assert.equal(o2.best.energy, 0.31); assert.equal(o2.best.status, 'BESTÄTIGT');
});

test('Maut-Eingabe: Originalwährung, Umrechnung, fehlender Kurs, leer', () => {
  assert.equal(parseToll(''), null);
  assert.deepEqual(parseToll('12,80 EUR; 11 €', {}).eur.toFixed(2), '23.80');
  const r = parseToll('EUR 10; 40 CHF', { CHF: 0.93 }); assert.equal(r.eur.toFixed(2), '53.01');
  assert.deepEqual(parseToll('9 HRK', {}).missing, ['HRK']);
  assert.ok(Number.isNaN(parseToll('zehn Euro').eur));
});

import { kwiPrice } from '../app/js/data.js';
const KWI = { u: 'https://kilowattindex.com/site/300671/', cc: 'DE', name: 'EDEKA', la: 49.494394, lo: 10.994375, tz: 'Europe/Berlin', cur: 'EUR', model: 'time-of-use',
  T: [[0.24,0.24,0.24,0.24,0.29,0.29,0.29,0.29,0.46,0.46,0.46,0.46,0.46,0.46,0.46,0.46,0.46,0.46,0.46,0.46,0.41,0.41,0.41,0.41]],
  N: [[0.34,0.34,0.34,0.34,0.4,0.4,0.4,0.4,0.65,0.65,0.65,0.65,0.65,0.65,0.65,0.65,0.65,0.65,0.65,0.65,0.58,0.58,0.58,0.58]] };
test('Tesla-Fahrertarif (Kilowatt Index): Stundenpreis in Ortszeit, Wochentagsreihen', () => {
  // 12.12.2026 = Samstag; Winterzeit UTC+1
  assert.equal(kwiPrice(KWI.T, 'Europe/Berlin', new Date('2026-12-12T01:30:00Z')), 0.24); // 02:30 lokal
  assert.equal(kwiPrice(KWI.T, 'Europe/Berlin', new Date('2026-12-12T04:30:00Z')), 0.29); // 05:30
  assert.equal(kwiPrice(KWI.T, 'Europe/Berlin', new Date('2026-12-12T11:00:00Z')), 0.46); // 12:00
  assert.equal(kwiPrice(KWI.T, 'Europe/Berlin', new Date('2026-12-12T20:00:00Z')), 0.41); // 21:00
  const week = [0,1,2,3,4,5,6].map(d => Array(24).fill(d / 10));
  assert.equal(kwiPrice(week, 'Europe/Berlin', new Date('2026-12-12T11:00:00Z')), 0.5); // Samstag = Index 5
  assert.equal(kwiPrice(week, 'Europe/Berlin', new Date('2026-12-14T11:00:00Z')), 0); // Montag
});
test('Tesla-Station mit Kilowatt-Index-Daten: Fahrertarif rangfähig, Fremdpreis nur Vergleich', () => {
  const now = new Date('2026-12-12T11:00:00Z');
  const x = { ...KWI, checked: '2026-12-11T08:11:00+00:00', lm: '2026-11-06', _gen: '2026-12-12T05:00:00Z', _fx: {} };
  const st = { id: 'tesla:1', src: 'afir', op: 'Tesla, Inc.', cc: 'DE', lat: 49.49, lon: 10.99, isTesla: true, gen: now.toISOString(), groups: [{ n: 8, cur: 'dc', kw: 250, conn: ['ccs'], r: [0] }], rates: [{ p: [{ t: 'kwh', v: 0.65 }], u: now.toISOString() }], extra: [], kwi: x };
  const o = offersFor(st, { date: now, now, filters: { current: 'dc', minKw: 50, ccsOnly: true }, research: [], profile: { tesla: true }, fxRates: {} });
  assert.equal(o.best.kind, 'tesla'); assert.equal(o.best.energy, 0.46); assert.equal(o.best.status, 'BESTÄTIGT'); assert.equal(o.best.source, 'Kilowatt Index');
  assert.ok(o.best.ahead && o.best.ahead.energy === 0.24);
  const n = o.all.find(y => y.kind === 'tesla-adhoc' && y.energy === 0.65); assert.ok(n);
  // Nacht 02:00: 0,24
  const night = new Date('2026-12-12T01:00:00Z');
  assert.equal(offersFor(st, { date: night, now, filters: { current: 'dc', minKw: 50, ccsOnly: true }, research: [], profile: { tesla: true }, fxRates: {} }).best.energy, 0.24);
  // Daten älter als 10 Tage -> VERALTET, nicht rangfähig
  const st2 = { ...st, kwi: { ...x, checked: '2026-11-20T00:00:00Z' } };
  assert.equal(offersFor(st2, { date: now, now, filters: { current: 'dc', minKw: 50, ccsOnly: true }, research: [], profile: { tesla: true }, fxRates: {} }).best, null);
  // Fremdwährung ohne Kurs -> UNBEKANNT; mit Kurs aus Datenstand umgerechnet
  const st3 = { ...st, kwi: { ...x, cur: 'CHF', _fx: { CHF: 0.92 } } };
  const o3 = offersFor(st3, { date: now, now, filters: { current: 'dc', minKw: 50, ccsOnly: true }, research: [], profile: { tesla: true }, fxRates: {} });
  assert.ok(Math.abs(o3.best.energy - 0.46 / 0.92) < 1e-9); assert.equal(o3.best.energyOrig, 0.46);
});
test('Bequemste Option: nur wenn schneller als die günstigste, Aufpreis korrekt (München-Fall)', () => {
  const mk = (id, total, minutes, detourKm, op) => ({ st: { id, op, lat: 48.1 + id.length / 100, lon: 11.5, maxKw: 150 }, offer: { status: STATUS.OK, kind: 'adhoc', energy: 0.5 }, cost: { total, minutes }, detourKm, payOk: true });
  const fraun = mk('f', 18.42, 30, 9.2, 'Fraunhofer'), bmw = mk('bb', 22.93, 96, 13.2, 'BMW');
  let r = recommend([fraun, bmw], { mode: 'place', car: { ...CAR_DEFAULTS } });
  assert.ok(!r.some(x => x.key === 'fast'), 'langsamere/teurere Option darf nicht „bequemste“ sein');
  const quick = mk('qqq', 20.5, 12, 2, 'Schnell');
  r = recommend([fraun, bmw, quick], { mode: 'place', car: { ...CAR_DEFAULTS } });
  const f = r.find(x => x.key === 'fast'); assert.equal(f.c.st.id, 'qqq');
  assert.match(f.why, /11,3 % teurer/); // (20,50-18,42)/18,42 = 11,29 %
  r = recommend([fraun, bmw, quick], { mode: 'place', car: { ...CAR_DEFAULTS, comfortPct: 10 } });
  assert.ok(!r.some(x => x.key === 'fast'), 'Komfortgrenze 10 % schließt 11,3 % aus');
});

test('Ladeplan: Ankunftszeit späterer Stopps enthält vorherige Ladepausen (zeitabhängiger Tarif)', () => {
  const car = { ...CAR_DEFAULTS, socPct: 50, reservePct: 20, tempC: null };
  const mk = (id, km, v) => ({ st: { id, op: 'Op' + id, maxKw: 150 }, kmAlong: km, detourKm: 1, cur: 'dc', payOk: true, offer: { energy: v, status: STATUS.OK } });
  const cands = [mk('a', 120, 0.40), mk('b', 150, 0.45), mk('c', 330, 0.30), mk('d', 360, 0.50)];
  const seen = [];
  // Tarif ab 30 min Verzögerung teurer: d wird nach der ersten Ladepause günstiger als c
  const reprice = (c, delay) => { seen.push([c.st.id, delay]); const v = c.st.id === 'c' && delay > 20 ? 0.60 : c.offer.energy; return { ...c, delayMin: delay, offer: { ...c.offer, energy: v } }; };
  const p = planStops(cands, car, 560, { reprice });
  assert.ok(p.stops.length >= 2);
  assert.equal(p.stops[0].delayMin, 0);
  assert.ok(p.stops[1].delayMin > 20, 'zweiter Stopp mit Verzögerung durch erste Ladepause');
  assert.ok(seen.every(([, d]) => d > 0));
  assert.equal(p.stops[1].c.st.id, 'd', 'teurer gewordener Stopp c wird gemieden');
  const p0 = planStops(cands, car, 560);
  assert.equal(p0.stops[1].c.st.id, 'c', 'ohne Verzögerung wäre c gewählt');
});

// ---- 2.3 Betriebsstatus: technische Testfälle (konstruierte Daten, klar gekennzeichnet) ----
import { stationStatus, USABLE, withFullAlt } from '../app/js/core.js';
const NOW = new Date('2026-12-12T17:00:00Z');
const ndw = (dc, minAgo = 10) => ({ status: { src: 'ndw', at: new Date(NOW - minAgo * 6e4).toISOString(), dc } });
test('TECHNISCHER TESTFALL Status: frei / teilweise / voll / defekt', () => {
  assert.equal(stationStatus(ndw([4, 0, 0, 0]), 'dc', NOW).kind, 'free');
  const p = stationStatus(ndw([1, 3, 0, 0]), 'dc', NOW); assert.equal(p.kind, 'part'); assert.match(p.belegung, /1 von 4 funktionsfähigen Ladepunkten frei/);
  const f = stationStatus(ndw([0, 4, 0, 0]), 'dc', NOW); assert.equal(f.kind, 'full'); assert.match(f.belegung, /vollständig belegt/);
  const d = stationStatus(ndw([0, 0, 4, 0]), 'dc', NOW); assert.equal(d.kind, 'down'); assert.match(d.betrieb, /außer Betrieb/);
  assert.equal(USABLE({ avail: d }), false); assert.equal(USABLE({ avail: f }), true);
});
test('TECHNISCHER TESTFALL Status: teilweise defekter Park', () => {
  const s = stationStatus(ndw([2, 0, 2, 0]), 'dc', NOW);
  assert.equal(s.kind, 'free'); assert.ok(s.partDown);
  assert.match(s.betrieb, /2 von 4 Ladepunkten außer Betrieb, 2 funktionsfähig/);
  assert.match(s.belegung, /2 von 2 funktionsfähigen/);
  assert.equal(stationStatus(ndw([0, 2, 2, 0]), 'dc', NOW).kind, 'full');
});
test('TECHNISCHER TESTFALL Status: veraltet / unbekannt / Quellenausfall / anderer Stromtyp', () => {
  const old = stationStatus(ndw([4, 0, 0, 0], 120), 'dc', NOW);
  assert.equal(old.kind, 'unk', 'Momentaufnahme > 90 min nie als live'); assert.match(old.belegung, /älter als 90 min/); assert.ok(!old.live);
  const vold = stationStatus(ndw([0, 0, 4, 0], 2000), 'dc', NOW);
  assert.equal(vold.kind, 'unk', 'alte Störungsmeldung ist nicht „defekt“'); assert.match(vold.betrieb, /veraltet/);
  assert.equal(stationStatus(ndw([0, 0, 0, 3]), 'dc', NOW).kind, 'unk', 'alle Ladepunkte ohne Meldung');
  assert.equal(stationStatus({ status: null }, 'dc', NOW).kind, 'unk', 'Quelle ohne Status / nicht erreichbar');
  assert.equal(stationStatus({}, 'dc', NOW).kind, 'unk');
  assert.equal(stationStatus({ status: { src: 'ndw', at: NOW.toISOString(), ac: [2, 0, 0, 0] } }, 'dc', NOW).kind, 'unk', 'kein DC-Status → unbekannt');
  assert.equal(stationStatus({ status: { src: 'ndw', at: NOW.toISOString(), ac: [2, 0, 0, 0] } }, 'ac', NOW).kind, 'free');
});
test('TECHNISCHER TESTFALL Status: Open Charge Map (Community, nie Belegung)', () => {
  const o = (code, daysAgo) => stationStatus({ status: { src: 'ocm', code, at: daysAgo == null ? null : new Date(NOW - daysAgo * 864e5).toISOString() } }, 'dc', NOW);
  assert.equal(o(100, 0.5).kind, 'down'); assert.match(o(100, 0.5).betrieb, /Community-Meldung.*nicht live/);
  assert.equal(o(100, 10).kind, 'unk', '3.7.9: ältere Störung schließt nicht aus'); assert.ok(o(100, 10).outHint && USABLE({ avail: o(100, 10) })); assert.match(o(100, 10).betrieb, /zuletzt gestört gemeldet.*nicht aktuell bestätigt/);
  assert.equal(o(100, 400).kind, 'unk', 'alte Meldung nicht als defekt');
  assert.equal(o(30, 0.2).kind, 'down'); assert.ok(o(30, 5).outHint); assert.equal(o(30, 60).kind, 'unk');
  assert.equal(o(50, 1).kind, 'unk'); assert.match(o(50, 1).belegung, /keine Live-Belegung/);
  assert.equal(o(0, null).kind, 'unk'); assert.equal(o(20, 0).kind, 'unk', 'OCM „in use“ nie als Live-Belegung');
});
test('TECHNISCHER TESTFALL Empfehlung: defekt nie, voll mit Alternative', () => {
  const car = { ...CAR_DEFAULTS, energyKWh: 30 };
  // 2.11: Belegung stammt aus einer aktuellen Momentaufnahme (live) und die Alternative muss Preis und Zahlungsweg belegen
  const mk = (id, v, kind, lat = 52.37) => ({ st: { id, op: 'Op' + id, lat, lon: 4.9, maxKw: 150 }, cur: 'dc', payOk: true, useOk: true, offer: { energy: v, status: STATUS.OK, kind: 'adhoc', payOk: true }, offers: [], cost: { total: v * 30, minutes: 30 }, detourKm: 2, avail: { kind, live: kind !== 'unk' } });
  const recs = recommend([mk('d', 0.20, 'down'), mk('f', 0.30, 'full'), mk('x', 0.40, 'free', 52.38), mk('u', 0.45, 'unk', 52.39)], { mode: 'place', car });
  assert.ok(!recs.some(r => r.c.st.id === 'd'), 'defekte Station nie empfohlen');
  assert.equal(recs[0].c.st.id, 'f', 'wirtschaftliches Ranking bleibt');
  assert.match(recs[0].why, /vollständig belegt – Alternative: Opx/);
  const p = planStops([{ ...mk('d', 0.1, 'down'), kmAlong: 200 }, { ...mk('x', 0.4, 'free'), kmAlong: 210 }], { ...CAR_DEFAULTS, socPct: 50 }, 500);
  assert.ok(p.stops.every(s => s.c.st.id !== 'd'));
});
