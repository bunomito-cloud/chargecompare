// 3.0 Reiseplaner: unabhängige Sollwerte (Handrechnung, vollständige Suche), Energieerhaltung, Vorlieben, Pausen, Maut, Zielladen, Routing-Zeitbudget; Referenzfall Venedig aus eingefrorenen Live-Daten.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CAR_DEFAULTS, STATUS, planStops, planMetrics, tripModel, costOf, chargeMinutes, timeRate, priceClass, parseToll, elevEnergy } from '../app/js/core.js';
import { planRoute, tripCosts, tripOptions, stressPlan, planCand, prefBonus, prefSpec, tollsFor, ASSUMED_EUR } from '../app/js/planner.js';
import { tollModel, roadSegments, motorwayRef } from '../app/js/tolls.js';
import { corridorCandidates, relevantRoutes, routeLabel, difference } from '../app/js/routes.js';
import { tripHtml } from '../app/js/tripview.js';
const mk = (id, km, price, x = {}) => ({ st: { id, op: x.op || id, name: x.name || id, addr: x.addr || '', maxKw: x.kw || 150, lat: 49 - km / 111, lon: 11, isTesla: !!x.tesla }, kmAlong: km, detourKm: x.det ?? 0, detourDir: true, cur: 'dc', offer: price == null ? null : { energy: price, status: x.hint ? STATUS.HINT : STATUS.OK, payOk: true, kind: 'adhoc' }, payOk: price == null ? undefined : true, useOk: true, avail: { kind: 'free' }, access: { cls: 'public' }, offers: [], ...x.o });
const car = { ...CAR_DEFAULTS, capacityKWh: 50, consumption: 20, socPct: 100, reservePct: 10, targetPct: 10, minStopPct: 10, tempC: null, lossDcPct: 0 };
const near = (a, b, e, m = '') => assert.ok(Math.abs(a - b) <= e, `${m} ${a} ≠ ${b}`);
const conserved = p => near(p.energy.startKWh + p.energy.chargedKWh - p.energy.tractionKWh, p.energy.endKWh, 0.01, 'Energieerhaltung');

test('Handrechnung: ein Stopp – Ankunft, Lademenge und Kosten stimmen mit unabhängigem Sollwert überein', () => {
  // 50 kWh, 20 kWh/100 km, 300 km, Lader bei km 200: Ankunft 50−40=10 kWh=20 %; Rest 100 km = 20 kWh + Ziel 5 kWh (+1 kWh Rundungsreserve des Kerns) → 16 kWh laden → 8,00 € bei 0,50 €/kWh
  const p = planStops([mk('A', 200, 0.5)], car, 300, { mode: 'price' });
  assert.equal(p.stops.length, 1); near(p.stops[0].arrivePct, 20, 1e-6); near(p.stops[0].E, 16, 1e-6); near(p.total, 8, 1e-6); near(p.arrivePct, 12, 1e-6); conserved(p);
});
test('Optimierung = vollständige Suche (unabhängige Gegenrechnung über alle Stoppfolgen und Ladestände, 40 Zufallsfälle)', () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, G = 2.5, c = { ...car, consumption: 20 }, km = 420;
  for (let t = 0; t < 40; t++) {
    const st = [80, 140, 190, 260, 330].map((k, i) => mk('S' + i, k + Math.round(rnd() * 20), 0.3 + Math.round(rnd() * 40) / 100, { kw: [50, 150, 250][Math.floor(rnd() * 3)] }));
    const W = 0.25, stopEur = 5, use = d => d * 0.2; let best = Infinity;
    const minutes = (a, d, kw) => { let s = 0; for (let x = a; x < d - 1e-9; x += 0.5) s += chargeMinutes(c, x, x + 0.5, kw, 'dc'); return s; };
    const go = (i, arrPct, cost) => { if (cost >= best) return; const s = st[i], a = Math.floor(arrPct / G + 1e-9); if (a < 4) return;
      for (let d = a + 1; d <= 36; d++) { const E = (d - a) * G / 100 * 50, tot = cost + E * s.offer.energy + (minutes(a * G, d * G, s.st.maxKw) + 10) * W + stopEur + (s.st.maxKw >= 150 ? 0 : 3) + Math.max(0, a * G - 30) * 0.12, dep = d * G / 2; if (dep - use(km - s.kmAlong) >= 5 - 1e-6) { best = Math.min(best, tot); break; } for (let j = i + 1; j < st.length; j++) if (st[j].kmAlong - s.kmAlong >= 5) go(j, (dep - use(st[j].kmAlong - s.kmAlong)) * 2, tot); } };
    for (let i = 0; i < st.length; i++) go(i, (50 - use(st[i].kmAlong)) * 2, 0);
    const p = planStops(st, { ...c, maxChargePct: 90 }, km, { noAlt: true, maxPct: 90 }); assert.ok(!p.infeasible); near(p.obj, best, 0.02, `Fall ${t}`); conserved(p); assert.ok(p.stops.every(s => s.arrivePct >= 10 - 1e-6 && s.departPct <= 90 + 2.1));
  }
});
test('Station mit großem Umweg verdeckt keine erreichbare Station dahinter; nie negative Akkustände', () => {
  const p = planStops([mk('Umweg', 218, 0.3, { det: 20 }), mk('Direkt', 220, 0.5)], { ...car, socPct: 100 }, 350, { mode: 'price' });
  assert.ok(!p.infeasible); assert.equal(p.stops[0].c.st.id, 'Direkt'); assert.ok(p.stops.every(s => s.arrivePct >= 10 - 1e-6));
});
test('Zeitwert: Standard 15 €/h, höherer Wert wählt schnelleren Lader; Preisoptimierung bleibt unverändert', () => {
  assert.equal(timeRate({}) * 60, 15); assert.equal(timeRate({ timeEurH: 40 }) * 60, 40); assert.equal(timeRate({ timeEurH: '' }) * 60, 15); assert.equal(timeRate({ timeEurH: 0 }), 0);
  const L = [mk('langsam', 200, 0.35, { kw: 50 }), mk('schnell', 202, 0.55, { kw: 250 })], w = v => planStops(L, { ...car, timeEurH: v }, 360).stops[0].c.st.id;
  assert.equal(w(2), 'langsam'); assert.equal(w(60), 'schnell'); assert.equal(planStops(L, { ...car, timeEurH: 60 }, 360, { mode: 'price' }).stops[0].c.st.id, 'langsam');
});
test('Pause: ohnehin gewünschte Pause zählt nicht als Zeitverlust – begrenzt auf Pausendauer', () => {
  const K = [mk('A', 200, 0.4)], k = planStops(K, car, 330).stops[0].cost.minutes; assert.ok(k < 15); near(planStops(K, car, 330).obj - planStops(K, car, 330, { pause: { everyMin: 120, min: 15 }, minPerKm: 0.6 }).obj, k * 0.25, 0.15, 'nur tatsächliche Ladezeit wird angerechnet');
  const L = [mk('A', 200, 0.4, { kw: 50 })], a = planStops(L, car, 330), b = planStops(L, car, 330, { pause: { everyMin: 120, min: 15 }, minPerKm: 0.6 });
  near(a.obj - b.obj, 15 * 0.25, 0.02); assert.equal(a.total, b.total, 'ausgewiesene Kosten unverändert');
});
const S0 = { car, rt: {}, pref: {}, trip: {}, corridorKm: 5 };
const mkRes = (cands, km, S, x = {}) => ({ mode: 'route', cands, routeKm: km, routeMin: km * 0.6, trip: tripModel(S.car, km), when: new Date('2026-11-08T05:30:00+01:00'), pts: [{ short: 'A' }, { short: 'B' }], sources: [], ...x });
test('Wunschstation wird bevorzugt, bei Unerreichbarkeit nie erzwungen und begründet', () => {
  const L = [mk('Normal', 200, 0.45), mk('Wunsch Teststation Alpha', 205, 0.50), mk('Fern', 290, 0.4)];
  let r = planRoute(mkRes(L, 330, S0), { ...S0, pref: { st: 'Teststation Alpha' } }); assert.equal(r.plan.stops[0].c.st.id, 'Wunsch Teststation Alpha'); assert.deepEqual(r.prefInfo[0].state, 'used');
  assert.equal(planRoute(mkRes(L, 330, S0), S0).plan.stops[0].c.st.id, 'Normal');
  r = planRoute(mkRes([mk('Normal', 200, 0.45), mk('Teststation Alpha', 203, 0.5)], 330, S0), { ...S0, car: { ...car, socPct: 91 }, pref: { st: 'Teststation Alpha' } }); assert.equal(r.prefInfo[0].state, 'unreachable'); assert.equal(r.plan.stops[0].c.st.id, 'Normal');
  r = planRoute(mkRes([...L, mk('Teurer Wunsch', 203, 1.2)], 330, S0), { ...S0, pref: { st: 'Teurer' } }); assert.equal(r.prefInfo[0].state, 'worse'); assert.ok(r.prefInfo[0].dCost > 5);
  r = planRoute(mkRes([...L, mk('Ohnepreis', 203, null)], 330, S0), { ...S0, pref: { st: 'Ohnepreis' } }); assert.equal(r.prefInfo[0].state, 'noprice');
  assert.ok(prefBonus(prefSpec({ pref: { avoid: 'Teststation Beta' } }))(mk('x', 1, 1, { addr: 'Str 1, 85386 Teststation Beta' })) < 0); assert.equal(prefBonus(prefSpec({})), null);
});
test('Ausgelassener Ladestopp: Folgeplan konsistent neu, Station kommt nicht mehr vor', () => {
  const L = [mk('A', 200, 0.40), mk('B', 195, 0.45), mk('C', 380, 0.4), mk('D', 370, 0.5)], r = mkRes(L, 560, S0); r.skip = new Map(); planRoute(r, S0); const id = r.plan.stops[0].c.st.id; r.skip.set(id, id); planRoute(r, S0);
  assert.ok(!r.plan.infeasible && !r.plan.stops.some(s => s.c.st.id === id)); conserved(r.plan); assert.equal(r.planRev, 2);
});
test('Belastungsprobe: höherer Verbrauch bei gleichen Abfahrtsständen, Handrechnung', () => {
  const p = planStops([mk('A', 200, 0.5)], car, 300, { mode: 'price' }), s = stressPlan(p, { ...car, consHi: 22 }, 300, null);
  near(s.legs[0].arrivePct, 12, 1e-6); near(s.legs[1].arrivePct, 52 - 44, 1e-6); assert.equal(s.state, 'tight'); assert.equal(stressPlan(p, { ...car, consHi: 26 }, 300, null).state, 'fail');
});
test('Preisstatus: gespeicherter Tesla-Preis nur in der Planung und nie „bestätigt“; ohne Preis nur als Rückfallebene mit „unbekannt“', () => {
  const sv = { energy: 0.4, status: STATUS.HINT, aged: true, agedDays: 13, kind: 'tesla', payOk: true, fetched: '2026-12-10T00:00:00Z' }, T = { ...mk('T', 200, null, { tesla: true }), saved: sv, savedCost: { total: 16 } };
  assert.equal(priceClass(sv), 'old'); assert.equal(T.offer, null); const r = planRoute(mkRes([T], 330, S0), S0); assert.equal(r.plan.stops.length, 1); assert.equal(r.assumed, false); r.costs = tripCosts(r, S0); assert.equal(r.costs.items[0].status, 'saved'); assert.match(r.costs.items[0].why, /gespeicherte Tesla-Preise/); assert.equal(T.offer, null, 'Kandidat (Karte/Liste/Rangfolge) unverändert');
  const off = planRoute(mkRes([T], 330, S0), { ...S0, trip: { saved: false } }); assert.equal(off.assumed, true);
  const U = planRoute(mkRes([mk('U', 200, null)], 330, S0), S0); assert.equal(U.assumed, true); const c = tripCosts(U, S0); assert.equal(c.complete, false); assert.equal(c.mid, 0); assert.ok(c.items.some(i => i.status === 'unk' && i.lo === null)); near(c.assumed, U.plan.stops[0].E * ASSUMED_EUR, 1e-6); assert.equal(priceClass(U.plan.stops[0].c.offer), 'unk');
  assert.equal(planRoute(mkRes([mk('U', 200, null), mk('K', 201, 0.9)], 330, S0), S0).plan.stops[0].c.st.id, 'K', 'bekannter Preis hat Vorrang');
});
const line = (a, b, n = 200) => Array.from({ length: n + 1 }, (_, i) => ({ lat: a[0] + (b[0] - a[0]) * i / n, lon: a[1] + (b[1] - a[1]) * i / n, km: i * 2 }));
const profT = { km: 400, pts: [...line([48.1, 11.6], [47.1602, 13.4830], 100), ...line([47.1602, 13.4830], [47.0094, 13.6195], 20), ...line([47.0094, 13.6195], [45.5, 12.3], 100)].map((p, i) => ({ ...p, km: i * 1.8 })) };
const segT = [{ cc: 'DE', ref: 'A8', km: 120 }, { cc: 'AT', ref: 'A10', km: 180 }, { cc: 'AT', ref: 'A2', km: 25 }, { cc: 'IT', ref: 'A23', km: 120 }, { cc: 'IT', ref: 'A4', km: 80 }, { cc: 'IT', ref: 'A57', km: 12 }];
test('Maut: Vignette je Reise einmal, Sondermaut je Richtung, Italien als Spanne nur mautpflichtiger Kilometer, vorhandene Vignette 0 € (kein „unbekannt“)', () => {
  const d1 = new Date('2026-11-08T05:30:00+01:00'), d2 = new Date('2026-11-11T10:00:00+01:00'), by = (m, k) => m.items.find(i => i.key.startsWith(k));
  const o = tollModel({ segments: segT, prof: profT, when: d1 }), rt = tollModel({ segments: segT, prof: profT, when: d1, backWhen: d2 });
  near(by(o, 'vig-AT').lo, 9.6, 1e-9); near(by(rt, 'vig-AT').lo, 12.8, 1e-9); near(by(o, 'at-A10').hi, 15, 1e-9); near(by(rt, 'at-A10').hi, 30, 1e-9);
  near(by(o, 'it').lo, 120 * 0.077 + 80 * 0.068, 1e-6); near(by(rt, 'it').hi, 2 * (120 * 0.117 + 80 * 0.085), 1e-6); assert.ok(!o.items.some(i => i.cc === 'DE'));
  assert.equal(by(tollModel({ segments: segT, prof: profT, when: d1, have: { AT: true } }), 'vig-AT').status, 'have');
  near(by(tollModel({ segments: segT, prof: profT, when: new Date('2026-12-31T08:00'), backWhen: new Date('2027-01-03T08:00') }), 'at-A10').hi, 15 + 15.5, 1e-9, 'Jahreswechsel je Richtung');
  const fr = tollModel({ segments: [{ cc: 'FR', ref: 'A4', km: 300 }], prof: profT, when: d1 }).items[0]; assert.equal(fr.status, 'unk'); assert.equal(fr.lo, null);
  assert.equal(tollModel({ segments: null, prof: profT, when: d1 }).items[0].status, 'unk'); assert.equal(by(tollModel({ segments: [{ cc: 'CH', ref: 'A2', km: 200 }], prof: profT, when: d1 }), 'vig-CH').lo, null, 'ohne Wechselkurs unbekannt');
  const u = tollsFor({ segments: segT, prof: profT, when: d1 }, { toll: '12,80 EUR; 30 EUR', trip: {} }, {}, parseToll); near(u.items[0].lo, 42.8, 1e-9); assert.equal(u.items.length, 1); assert.equal(u.items[0].status, 'user');
});
test('Straßenabschnitte: Zuordnung nach Land entlang der Strecke, Straßennummern robust', () => {
  assert.equal(motorwayRef('DE', 'A 8;E 52'), 'A8'); assert.equal(motorwayRef('AT', 'B 2'), null); const p = { km: 100, pts: Array.from({ length: 101 }, (_, i) => ({ lat: 48 - i / 100, lon: 11, km: i })) };
  const s = roadSegments([{ ref: 'A 8', km: 60 }, { ref: '', km: 10 }, { ref: 'A10', km: 30 }], p, la => la > 47.5 ? 'DE' : 'AT'); near(s.reduce((a, x) => a + x.km, 0), 100, 1e-6); near(s.find(x => x.cc === 'DE' && x.ref === 'A8').km, 50, 3); near(s.find(x => x.cc === 'AT' && x.ref === 'A10').km, 30, 1e-6); assert.equal(roadSegments(null, p, () => 'DE'), null);
});
test('Straßenalternativen: Korridore nur bei Alpenquerung, in Fahrtrichtung, ohne eigene Zwischenziele; ähnliche/klar schlechtere Routen entfallen', () => {
  const N = { lat: 49.45, lon: 11.08 }, M = { lat: 45.48, lon: 12.24 }, via = [[11.08, 49.45], [13.392, 47.300], [12.24, 45.48]];
  assert.ok(corridorCandidates([N, M], via).some(k => k.id === 'brenner')); assert.ok(!corridorCandidates([N, M], via).some(k => k.id === 'tauern' || k.id === 'gotthard'));
  assert.equal(corridorCandidates([N, M], via)[0].via.bearing, 182); assert.equal(corridorCandidates([M, N], via)[0].via.bearing, 359); assert.equal(corridorCandidates([N, { lat: 52.5, lon: 13.4 }], via).length, 0); assert.equal(corridorCandidates([N, N, M], via).length, 0);
  const c = lon => Array.from({ length: 100 }, (_, i) => [lon, 49 - i / 30]), main = { coords: c(11), km: 400, min: 240 };
  assert.equal(relevantRoutes(main, [{ coords: c(11.005), km: 401, min: 241 }]).length, 0, 'gleiche Straße'); assert.equal(relevantRoutes(main, [{ coords: c(12), km: 400, min: 320 }]).length, 0, '> 25 % langsamer'); assert.equal(relevantRoutes(main, [{ coords: c(12), km: 390, min: 250 }]).length, 1); assert.equal(relevantRoutes(main, [{ coords: c(12), km: 600, min: 400, wanted: true }]).length, 1, 'ausdrücklich gewünscht'); assert.ok(difference(c(11), c(12)) > 0.9);
});
// ---------- Referenzfall Venedig (eingefrorene Live-Daten vom 23.12.2026) ----------
const F = JSON.parse(fs.readFileSync(new URL('./fixtures/venedig-20261223.json', import.meta.url), 'utf8'));
const carV = { ...CAR_DEFAULTS, capacityKWh: 51.5, consumption: 20.5, consHi: 22, socPct: 100, reservePct: 15, targetPct: 15, minStopPct: 10, dcMaxKw: 160 };
const routesV = (S, mod = c => c) => F.routes.map(f => { const prof = { km: f.routeKm, pts: f.coords.map(([lon, lat], i, a) => ({ lat, lon, km: f.routeKm * i / (a.length - 1) })) }, r = { ...f, cands: f.cands.map(mod), mode: 'route', prof, trip: tripModel(S.car, f.routeKm), when: new Date('2026-11-08T05:30:00+01:00'), pts: [{ short: 'Nürnberg' }, { short: 'Mestre' }], sources: [], reprice: x => x };
  r.back = S.rt?.on ? { when: new Date('2026-11-11T10:00:00+01:00'), cands: f.back.map(mod), reprice: x => x } : null; planRoute(r, S); r.tolls = tollsFor(r, S, {}, parseToll); r.costs = tripCosts(r, S); return r; });
const SV = (x = {}) => ({ car: { ...carV, ...x.car }, rt: { on: true, dest: 'unk', soc: 90, park: 58, ...x.rt }, pref: { st: 'Teststation Alpha', avoid: 'Teststation Beta', ...x.pref }, trip: { ...x.trip }, corridorKm: 5 });
const sane = (r, S) => { for (const p of [r.outPlan, r.backPlan].filter(Boolean)) { assert.ok(!p.infeasible); conserved(p); assert.ok(p.stops.every(s => s.arrivePct >= S.car.minStopPct - 1e-6 && s.departPct <= 100 + 1e-6 && s.departPct > s.arrivePct)); assert.ok(p.stops.every((s, i, a) => !i || s.c.kmAlong > a[i - 1].c.kmAlong)); } };
test('Venedig: Hin- und Rückfahrt über Tauern UND Brenner je mit eigenem Plan, eigener Maut, Wunschstopp Teststation Alpha, plausibler Mindest-Energie', () => {
  const S = SV(), R = routesV(S); assert.equal(R.length, 2); R.forEach(r => sane(r, S));
  assert.match(routeLabel(R[0], [R[1]]), /Tauern/); assert.match(routeLabel(R[1], [R[0]]), /Brenner/); assert.equal(R[0].prefInfo[0].state, 'used'); assert.equal(R[0].plan.stops[0].c.st.addr.includes('Teststation Alpha'), true); assert.ok(R[0].plan.stops[0].arrivePct >= 10 && R[0].plan.stops[0].arrivePct < 20);
  // unabhängige Untergrenze: 729 km × 20,5 kWh/100 km ohne Höhengewinn
  assert.ok(R[0].plan.energy.tractionKWh > 7.29 * 20.5); near(R[0].plan.energy.tractionKWh, (R[0].routeKm + R[0].plan.energy.detourKm) * 0.205 + R[0].plan.energy.elevKWh, 0.01);
  const sm = r => r.costs.items.filter(i => i.cc).map(i => i.label).join(' | '); assert.match(sm(R[0]), /Tauern/); assert.match(sm(R[1]), /Brenner/); for (const r of R) assert.equal(r.costs.items.filter(i => /Vignette/.test(i.label)).length, 1);
  assert.ok(R[0].costs.complete); assert.ok(R[0].costs.lo > 200 && R[0].costs.hi < 330, `${R[0].costs.lo}–${R[0].costs.hi}`);
  const o = tripOptions(R, S); assert.ok(o.fastest.min <= o.balanced.min && o.cheapest.cost.mid <= o.balanced.cost.mid + 0.01 || o.cheapest.cost.assumed === 0); assert.equal(o.cheapest.cost.assumed, 0); assert.ok(o.all.length >= 6);
});
test('Venedig: Zielladen – beide Szenarien; ohne Ladezusage geplant; mit Preis, Leistung und Standzeit nachvollziehbar begrenzt', () => {
  let S = SV(), r = routesV(S)[0]; assert.equal(r.dest.chosen.kind, 'no'); assert.ok(r.dest.yes.feasible && r.dest.breakEven != null); near(r.dest.breakEven, (r.dest.no.enRoute - r.dest.yes.enRoute) / r.dest.yes.paidKWh, 1e-9); assert.ok(r.dest.stayH > 60 && r.dest.stayH < 72); assert.ok(!r.costs.items.some(i => i.key === 'dest'));
  S = SV({ rt: { dest: 'yes', kw: 3.7 } }); r = routesV(S)[0]; assert.equal(r.dest.chosen.kind, 'yes'); near(r.dest.startSoc, 90, 1e-6); assert.ok(r.costs.unknown.includes('Laden am Ziel'), 'Preis unbekannt bleibt unbekannt');
  S = SV({ rt: { dest: 'yes', kw: 0.2 }, car: { destPrice: 0.5 } }); r = routesV(S)[0]; assert.ok(r.dest.chosen.limited && r.dest.startSoc < 45); near(r.costs.items.find(i => i.key === 'dest').lo, r.dest.chosen.paidKWh * 0.5, 1e-6);
  S = SV({ rt: { dest: 'no', park: null } }); r = routesV(S)[0]; assert.equal(r.dest.yes, null); assert.ok(r.costs.unknown.includes('Parken am Ziel'));
});
test('Venedig-Varianten: ungünstiger Winter, niedriger Start-Akku, Teststation Alpha fällt aus, fehlende Preise', () => {
  let S = SV({ car: { consumption: 22, consHi: 24 } }); routesV(S).forEach(r => sane(r, S));
  S = SV({ car: { socPct: 70 } }); const lo = routesV(S)[0]; sane(lo, S); assert.ok(lo.plan.stops[0].c.kmAlong < 170);
  S = SV(); const r = routesV(S)[0], id = r.plan.stops[0].c.st.id; r.skip = new Map([[id, 'x']]); planRoute(r, S); sane(r, S); assert.ok(![...r.outPlan.stops, ...r.backPlan.stops].some(s => s.c.st.id === id));
  const no = routesV(S, c => ({ ...c, offer: null, saved: null }))[0]; assert.equal(no.assumed, true); sane(no, S); assert.equal(no.costs.complete, false); assert.ok(no.costs.unknown.some(u => /Hinfahrt/.test(u)));
});
test('Reiseansicht: alle Entscheidungsgrößen als Text, Unbekanntes benannt, keine NaN/undefined', () => {
  const S = SV({ rt: { park: null } }), R = routesV(S), set = { routes: R, status: 'done' }; R.forEach(r => { r.optSet = set; }); const h = tripHtml(R[0], S), t = h.replace(/<[^>]+>/g, ' ');
  for (const x of [/Ladestopps/, /Ladezeit/, /Reisezeit/, /Akku Start → Ziel/, /mind\. /, /Teststation Alpha/, /über Tauern/, /über Brenner/, /Parken am Ziel/, /unbekannt/, /Ausgewogen/, /Schnellste/, /Günstigste/, /Ohne Laden am Ziel/, /lohnt sich bis/]) assert.match(t, x); assert.doesNotMatch(t, /NaN|undefined|null/);
});
test('Rechenzeit: kompletter Reiseplan (Hin/Rück, Szenarien, 4 Ziele) bleibt fahrzeugtauglich', () => { const t = performance.now(); routesV(SV()); assert.ok(performance.now() - t < 4000); });
test('Routing: Ausweichdienst bleibt auch bei Zeitüberschreitung des ersten Dienstes im Zeitbudget erreichbar; Tabellen weichen aus', async () => {
  const D = await import('../app/js/data.js'), old = globalThis.fetch, hits = [], g = { coordinates: [[11, 49], [11.1, 49], [12, 48]] };
  globalThis.fetch = (u, { signal } = {}) => { u = String(u); hits.push(u); if (/project-osrm/.test(u)) return new Promise((_, rej) => signal.addEventListener('abort', () => rej(new Error('abort')))); return Promise.resolve({ ok: true, status: 200, json: async () => /table/.test(u) ? { distances: [[0, 5000]] } : { code: 'Ok', routes: [{ distance: 1e5, duration: 3600, geometry: g }] } }); };
  try { const t = Date.now(), r = await D.route([{ lat: 49, lon: 11 }, { lat: 48, lon: 12 }], { budgetMs: 300, probe: false }); assert.equal(r.service, 'fossgis'); assert.ok(Date.now() - t < 300); assert.equal(hits.filter(u => /project-osrm/.test(u)).length, 1, 'langsamer Dienst wird nicht erneut abgewartet'); } finally { globalThis.fetch = old; }
  globalThis.fetch = async u => /project-osrm/.test(String(u)) ? Promise.reject(new TypeError('x')) : { ok: true, status: 200, json: async () => ({ distances: [[0, 5000]] }) };
  try { assert.deepEqual(await D.roadDistances({ lat: 49, lon: 11 }, [{ lat: 48, lon: 12 }]), [5]); } finally { globalThis.fetch = old; }
});
test('Fahrzeugvorgabe Model 3 SR+ LFP: mittlere Ladeleistung 20–80 % liegt nahe am veröffentlichten Messwert (81 kW, InsideEVs)', () => {
  const m = chargeMinutes({ ...CAR_DEFAULTS, capacityKWh: 52.5, dcMaxKw: 160, lossDcPct: 0 }, 20, 80, 250, 'dc'), kw = 0.6 * 52.5 / (m / 60); near(kw, 81, 12, 'mittlere Leistung');
});
test('Ortszeit: schnelle Berechnung identisch mit Intl – über Sommer-/Winterzeitwechsel, Jahreswechsel und alle Zonen', async () => {
  const { localParts, localPartsIntl, TZ_BY_CC } = await import('../app/js/core.js'), eq = (d, z) => assert.deepEqual(localParts(d, z), localPartsIntl(d, z), `${z} ${d.toISOString()}`);
  for (const z of new Set(Object.values(TZ_BY_CC))) { for (const s of ['2026-03-29T00:00:00Z', '2026-10-25T00:00:00Z', '2026-12-31T20:00:00Z']) for (let m = 0; m < 300; m += 7) eq(new Date(+new Date(s) + m * 6e4), z); for (let i = 0; i < 200; i++) eq(new Date(1.76e12 + i * 1.7e8 + i * 61e3), z); }
});
test('3.9.7: Ohne lückenlosen Plan wird die letzte erreichbare Ladestation genannt, nicht immer „ab km 0“', () => {
  const p = planStops([mk('A', 150, 0.5), mk('B', 300, 0.5), mk('C', 700, 0.5)], car, 800, { mode: 'price' }); assert.equal(p.infeasible, true); assert.equal(p.atKm, 300);
  assert.equal(planStops([mk('A', 400, 0.5)], car, 800, { mode: 'price' }).atKm, 0);
});
