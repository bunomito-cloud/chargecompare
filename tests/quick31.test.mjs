// 3.1: Quick-Planung, Schnelllade-Auswahl, Preisalter, Zeitmodell – nur synthetische Daten
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { nearestOnRoute, planStops, siteEffort, RISK_EUR_KWH, STATUS, haversine } from '../app/js/core.js';
import { planRoute, planMain, planRest, seasonTemp } from '../app/js/planner.js';
import { stopTimes, socBar } from '../app/js/tripview.js';
import { fromHash } from '../app/js/vehicle.js';
import { stopAdvice } from '../app/js/advice.js';
const car = { capacityKWh: 50, consumption: 18, socPct: 80, targetPct: 20, reservePct: 20, minStopPct: 10, acMaxKw: 11, dcMaxKw: 170, lossPctAc: 10, lossPctDc: 5, energyKWh: 40, massKg: 1900, optMode: 'balanced' }, S0 = { car, trip: {}, pref: {}, rt: {} };
const mk = (id, km, price, x = {}) => ({ st: { id, op: x.op || 'Netz ' + id, name: 'Station ' + id, addr: 'Teststraße 1, 00000 Musterort', lat: 50, lon: 10 + km / 70, maxKw: x.kw ?? 250, points: 8 }, points: x.points ?? 8, cur: x.cur || 'dc', kmAlong: km, detourKm: x.det ?? 0, detourDir: true, offRoute: false, offers: [], payOk: true, useOk: true, offer: price == null ? null : { kind: 'adhoc', energy: price, session: 0, minute: null, status: STATUS.OK, payOk: true, ...x.offer } });
const mkRes = (cands, km = 600) => ({ mode: 'route', routeKm: km, routeMin: km * 0.6, cands, trip: { noStop: false }, when: new Date('2026-06-10T08:00:00+02:00'), sources: [] });
test('Nächster Routenpunkt: Rasterindex liefert innerhalb der Grenze exakt das Ergebnis der vollständigen Suche', () => {
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, pts = []; let la = 48, lo = 9, km = 0;
  for (let i = 0; i < 4000; i++) { const p = { lat: la, lon: lo, km }; pts.push(p); la += 0.0012 + (rnd() - 0.5) * 0.002; lo += (rnd() - 0.45) * 0.004; km += haversine(p, { lat: la, lon: lo }); }
  const prof = { pts, km }; let hit = 0;
  for (let i = 0; i < 400; i++) { const b = pts[Math.floor(rnd() * pts.length)], q = { lat: b.lat + (rnd() - 0.5) * 0.2, lon: b.lon + (rnd() - 0.5) * 0.3 }, a = nearestOnRoute(prof, q, Infinity), c = nearestOnRoute(prof, q, 6);
    if (a.d <= 6) { hit++; assert.ok(Math.abs(a.d - c.d) < 1e-9 && Math.abs(a.km - c.km) < 1e-9); } else assert.ok(!(c.d <= 6)); }
  assert.ok(hit > 50);
});
test('Planung in zwei Schritten ergibt denselben Plan wie die Gesamtplanung', () => {
  const L = () => [mk('A', 120, 0.5), mk('B', 190, 0.44), mk('C', 330, 0.39), mk('D', 350, 0.6), mk('E', 480, 0.5)], a = planRoute(mkRes(L()), S0), b = mkRes(L()); planMain(b, S0); const first = b.plan.stops.map(s => s.c.st.id); planRest(b, S0);
  assert.deepEqual(first, a.plan.stops.map(s => s.c.st.id)); assert.deepEqual(b.plan.stops.map(s => [s.c.st.id, s.E]), a.plan.stops.map(s => [s.c.st.id, s.E])); assert.equal(b.cmp.length, a.cmp.length);
});
test('Unterwegs kein AC, solange Schnelllader vorhanden sind; Rückfall auf AC nur ohne DC', () => {
  const p = planRoute(mkRes([mk('AC', 180, 0.2, { cur: 'ac', kw: 11 }), mk('DC', 185, 0.6)], 330), S0).plan; assert.deepEqual(p.stops.map(s => s.c.st.id), ['DC']);
  const q = planRoute(mkRes([mk('AC', 180, 0.2, { cur: 'ac', kw: 11 })], 330), S0).plan; assert.deepEqual(q.stops.map(s => s.c.st.id), ['AC']);
});
test('Lader ab 150 kW bevorzugt, langsamer nur bei echtem Vorteil', () => {
  assert.equal(siteEffort(mk('h', 1, 1)), 0); assert.ok(siteEffort(mk('s', 1, 1, { kw: 50 })) > siteEffort(mk('m', 1, 1, { kw: 120 })));
  const pick = d => planRoute(mkRes([mk('HPC', 185, 0.45), mk('50', 185, 0.45 - d, { kw: 50 })], 330), S0).plan.stops[0].c.st.id;
  assert.equal(pick(0), 'HPC'); assert.equal(pick(0.05), 'HPC'); 
});
test('Gespeicherter Stationspreis: datiert, aber nicht mit 20–30 ct bestraft – gewinnt bei deutlichem, nicht bei winzigem Vorteil', () => {
  assert.ok(RISK_EUR_KWH.saved30 < RISK_EUR_KWH.saved60 && RISK_EUR_KWH.saved60 < RISK_EUR_KWH.hint);
  const go = p => { const T = { ...mk('T', 185, null), saved: { energy: p, session: 0, minute: null, status: STATUS.HINT, aged: true, agedDays: 13, kind: 'tesla', payOk: true, fetched: '2026-06-01T00:00:00Z' }, savedCost: { total: 10 } }; return planRoute(mkRes([T, mk('OK', 185, 0.50)], 330), S0).plan.stops[0].c.st.id; };
  assert.equal(go(0.36), 'T'); assert.equal(go(0.48), 'OK');
});
test('Kurze Strecke ohne Ladebedarf: kein Stopp, keine Ladekosten', () => { const r = planRoute(mkRes([mk('A', 40, 0.3)], 90), S0); assert.equal(r.plan, null); assert.equal(r.trip.noStop, true); assert.ok(r.trip.arrivePct > 40); });
test('Lange Strecke: keine Ladung über 90 % ohne deutlichen Gesamtvorteil, kein Stopp mit viel Restakku', () => {
  const L = []; for (let k = 40; k < 720; k += 30) L.push(mk('S' + k, k, 0.45)); const p = planRoute(mkRes(L, 740), S0).plan;
  assert.ok(p.stops.length >= 3); for (const s of p.stops) { assert.ok(s.departPct <= 90.5); } for (const s of p.stops.slice(1)) assert.ok(s.arrivePct <= 45); assert.ok(p.arrivePct >= 20 - 1e-6);
});
test('Jahreszeit-Temperatur: Winter kälter als Sommer, plausible Spanne; ungültiges Datum ergibt eine Zahl', () => {
  const w = seasonTemp('2026-01-15T08:00'), s = seasonTemp('2026-07-15T08:00'); assert.ok(w < 8 && s > 14 && s < 28); assert.ok(Number.isFinite(seasonTemp('')));
});
test('Ankunftszeiten je Stopp: Fahrzeit + Umwege + vorherige Ladestopps (Handrechnung); Balken bleibt in 0–100 %', () => {
  const res = { routeKm: 300, routeMin: 180 }, t = stopTimes(res, { stops: [{ c: { kmAlong: 100, detourKm: 0 }, cost: { minutes: 20 } }, { c: { kmAlong: 200, detourKm: 0 }, cost: { minutes: 10 } }] }, '2026-06-10T08:00:00Z');
  assert.equal(t[0].toISOString(), '2026-06-10T09:00:00.000Z'); assert.equal(t[1].toISOString(), '2026-06-10T10:30:00.000Z');
  assert.match(socBar(10, 80), /width:10\.0%.*width:70\.0%/); assert.match(socBar(-3, 120), /width:0\.0%.*width:100\.0%/);
});
test('Hinweis auf eine Alternative nur bei echtem Vorteil', () => {
  const S = { ...S0, car: { ...S0.car, optChosen: true } }, adv = p => { const r = planRoute(mkRes([mk('A', 185, 0.45), mk('B', 190, p)], 330), S); return [r, stopAdvice(r, S)]; };
  const [r1, a1] = adv(0.45); // Wortlaut „Ausgewogen“ assert.equal(a1.stops[0].benefit, null); assert.match(a1.stops[0].short, /unter 2 Schnellladern/); assert.ok(r1.plan.stops.length === 1);
});
test('Formular: drei Pflichtangaben sichtbar beschriftet, Einstellungen eingeklappt, Annahmenzeile vorhanden; beide Seiten gleich', () => {
  for (const f of ['index.html', 'tesla/index.html']) { const h = fs.readFileSync(new URL('../app/' + f, import.meta.url), 'utf8'), r = h.slice(h.indexOf('<div class="mode-route"'), h.indexOf('id="carOpts"'));
    for (const l of ['>Start<', '>Ziel<', '>Akku jetzt<']) assert.ok(r.includes(l), f + l); assert.ok(r.includes('id="assume"')); assert.ok(/<label class="only-place">Zu ladende Energie/.test(h)); for (const id of ['carOpts', 'tripOpts', 'fltOpts']) assert.ok(!new RegExp(`id="${id}"[^>]* open`).test(h));
    const ids = [...h.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]); assert.equal(new Set(ids).size, ids.length, 'doppelte id'); }
});
test('Akkustand aus Link: nur gültige, frische Werte; sonst keine Übernahme', () => {
  const now = new Date('2026-06-10T10:00:00Z'); assert.equal(fromHash('#soc=63', now).socPct, 63); assert.equal(fromHash('#soc=63&at=2026-06-10T09:30:00Z', now).at, '2026-06-10T09:30:00.000Z');
  for (const h of ['', '#', '#soc=', '#soc=0', '#soc=101', '#soc=abc', '#soc=-5', '#soc=60&at=2026-06-10T05:00:00Z', '#soc=60&at=quatsch', '#soc=60&at=2026-06-11T10:00:00Z']) assert.equal(fromHash(h, now), null, h);
});
