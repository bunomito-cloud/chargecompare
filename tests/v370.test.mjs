// 3.7: Wettermodell, Hotelstandorte, Belegungstext, Reiseantritt (synthetische Werte)
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { wxPoints, wxUrl, wxParse, wxProfile, fetchWeather, windExtra, roadShare, mergeEnergy, wxLine, wxDetail, wxTemp, passMin, MARGIN } from '../app/js/weather.js';
import { tempFactor, elevAt, occText, planStops, occRelevant } from '../app/js/core.js';
import { gateOf, hotelBound } from '../app/js/wish.js';
const N = 400, prof = { km: N, pts: Array.from({ length: 81 }, (_, i) => ({ km: i * 5, lat: 48 + i * 5 / 111.2, lon: 10 })) }; // genau nach Norden
const car = { consumption: 16, capacityKWh: 60, tempC: 5, tempAuto: true, socPct: 90, reservePct: 20 }, now = Date.UTC(2026, 11, 28, 10), trip = { min: 240, rangeKm: 250 };
const wx = (o = {}, at = now) => ({ at: now, pts: wxPoints(prof, trip, at).map(p => ({ ...p, t: 5, u: 0, v: 0, rain: 0, snow: 0, h: 300, ...o })) });
const run = (w, c = car, o = {}) => wxProfile(w, { car: c, prof, routeKm: N, routeMin: 240, ...o }).info, near = (a, b, e = 0.02) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);

test('Abfrage: gerundete Punkte ohne Start und Ziel, Zeit = Durchfahrt mit Ladepausen', () => {
  const P = wxPoints(prof, trip, now), u = new URL(wxUrl(P)); assert.equal(P.length, 10); assert.ok(P[0].km > 10 && P.at(-1).km < N - 10); assert.match(u.searchParams.get('latitude'), /^\d+\.\d(,\d+\.\d)+$/);
  assert.equal(u.searchParams.get('start_hour'), '2026-12-28T10:00'); assert.equal(passMin(100, { km: 400, ...trip }), 60); assert.equal(passMin(400, { km: 400, ...trip }), 265); assert.ok(P.at(-1).at > now + 240 * 6e4 * 0.95);
});
test('Antwort: Wind als Vektor, Niederschlag der laufenden Stunde, Lücken und Unsinn verworfen', () => {
  const P = [{ km: 50, at: now + 30 * 6e4 }], t0 = now / 1e3, h = { time: [t0, t0 + 3600], temperature_2m: [2, 4], precipitation: [0, 1.5], snowfall: [0, 0], wind_speed_10m: [10, 10], wind_direction_10m: [0, 0] }, r = wxParse({ elevation: 100, hourly: h }, P);
  near(r[0].t, 3); near(r[0].v, -10); near(r[0].u, 0); assert.equal(r[0].rain, 1.5);
  assert.equal(wxParse({ hourly: { ...h, temperature_2m: [null, 4] } }, P), null); assert.equal(wxParse({ hourly: { ...h, temperature_2m: [90, 95] } }, P), null); assert.equal(wxParse([{ hourly: h }, { hourly: h }], P), null);
});
test('Gleiche Temperatur, windstill, trocken: exakt der bisherige Verbrauch – kein Zuschlag doppelt', () => { near(run(wx()).total, 16 * tempFactor(5), 1e-9); near(wxProfile(wx(), { car, prof, routeKm: N, routeMin: 240 }).cum.at(-1).kWh, 0, 1e-9); });
test('Kälte nur einmal: Vorhersage ersetzt die Annahme', () => { near(run(wx({ t: -5 })).total, 16 * 1.2); near(run(wx({ t: -5 }), { ...car, tempC: -5 }).total, 16 * 1.2); near(run(wx({ t: -30 })).total, 16 * 1.3); });
test('Wind relativ zur Fahrtrichtung: Gegenwind kostet, Rückenwind nur halb gutgeschrieben, Seitenwind wenig', () => {
  const b = run(wx()).total, g = run(wx({ v: -8 })), r = run(wx({ v: 8 })), s = run(wx({ u: 8 })); assert.ok(g.total > b + 1.5 && g.total < b + 4, String(g.total - b)); assert.ok(r.total < b && b - r.total < (g.total - b) * 0.55); assert.ok(s.total > b && s.total - b < (g.total - b) / 2);
  near(g.head, 28.8, 0.1); near(r.head, -28.8, 0.1); near(windExtra(16, 100, 0, 0), 0, 1e-9); assert.ok(windExtra(24, 100, 5, 0) / windExtra(16, 100, 5, 0) - 1.5 < 1e-9); // fahrzeugspezifisch über den eigenen Grundverbrauch
});
test('Nässe und Schnee: gestufter Fahrbahnzuschlag', () => { assert.equal(roadShare(0, 0, 5), 0); assert.equal(roadShare(0.5, 0, 5), 0.03); assert.equal(roadShare(5, 0, 5), 0.08); assert.equal(roadShare(1, 0.5, 0), 0.10); assert.equal(roadShare(1, 2, 0), 0.15); const i = run(wx({ t: 0, snow: 1, rain: 1 })); near(i.total, 16 * 1.3); assert.ok(i.snowKm > 390 && i.rainKm === 0); });
test('Höhenlage: Temperatur wird auf die Streckenhöhe umgerechnet', () => { const E = [{ km: 0, h: 1300 }, { km: N, h: 1300 }]; near(run(wx({ t: 5 }), car, { elevSamples: E }).temp, -1.5, 0.05); });
test('Eigene Angaben gewinnen: Temperatur ersetzt die Vorhersage, Zuschlag ersetzt alles', () => {
  near(run(wx({ t: -10 }), { ...car, tempAuto: false, tempC: 12 }).total, 16 * tempFactor(12)); const o = run(wx({ t: -10, v: -10 }), { ...car, wxPct: 0 }); near(o.total, 16); assert.equal(o.state, 'own'); near(run(wx(), { ...car, wxPct: 25 }).total, 20); near(run(null, { ...car, wxPct: '' }).total, 16 * (1.1 + MARGIN));
});
test('Ohne Daten vorsichtig und gekennzeichnet; ab Tag 6 kein Rückenwind und 2 °C kälter', () => {
  const n = run({ pts: null, why: 'Wetterdienst nicht erreichbar' }); near(n.total, 16 * (1.1 + MARGIN)); assert.equal(n.state, 'none'); assert.ok(wxLine(n).warn && /ohne Wetterdaten/.test(wxLine(n).text));
  const f = wx({ v: 8 }, now + 7 * 864e5), i = run(f); assert.ok(i.unsure); near(i.total, 16 * tempFactor(3)); assert.match(wxLine(i).text, /Vorhersage unsicher/);
});
test('Abruf: außerhalb der Vorhersage, Fehler und Zeitgrenze liefern einen Grund statt einer Ausnahme', async () => {
  let n = 0; const get = async () => { n++; throw new Error('x'); }; assert.match((await fetchWeather(prof, trip, new Date(now + 20 * 864e5), { now, get })).why, /außerhalb/); assert.equal(n, 0); assert.match((await fetchWeather(prof, trip, new Date(now), { now, get })).why, /nicht erreichbar/); assert.match((await fetchWeather(prof, trip, new Date(now), { now, get: async () => ({ ok: false, status: 429 }) })).why, /429/);
  assert.match((await fetchWeather(prof, trip, new Date(now), { now, ms: 20, get: (u, o) => new Promise((_, r) => o.signal.addEventListener('abort', () => r(new Error('ab')))) })).why, /nicht erreichbar/);
});
test('Höhe und Wetter auf einer Kurve; Anzeige trennt beides', () => {
  const E = Object.assign([{ km: 0, kWh: 0 }, { km: N, kWh: 2 }], { up: 300, down: 100, net: 2 }), w = [{ km: 0, kWh: 0 }, { km: N, kWh: 5 }], m = mergeEnergy(E, w); near(elevAt(m, 200), 3.5); assert.equal(m.up, 300); assert.equal(m.wxKWh, 5); assert.equal(mergeEnergy(null, w).at(-1).kWh, 5);
  const p = planStops([], { ...car, socPct: 100, reservePct: 0, minStopPct: 0 }, 200, { elev: m }).energy; near(p.elevKWh + p.wxKWh, 3.5); assert.match(wxDetail(run(wx({ v: -8 }))), /Basis 16,0 · Temperatur \+1,6 · Wind \+\d,\d · Nässe\/Schnee \+0,0 = /); assert.equal(wxTemp(wx({ t: 4.6 })), 5);
});

const at = new Date('2026-12-28T23:30:00+01:00'), day = new Date('2026-12-28T14:00:00+01:00'), H = { name: 'Beispielhotel Seeblick', op: 'Tesla', cc: 'AT', lat: 47, lon: 13 };
test('Hotelstandort: ohne belegte Zugangszeit keine Empfehlung, tags wie nachts', () => { for (const t of [at, day]) { const g = gateOf(H, t, 30); assert.equal(g.k, 'hotel'); assert.ok(g.shut); assert.match(g.text, /ohne Übernachtung/); } });
test('Hotelstandort: belegte Zeiten zählen zur Ankunft, auch die eigene Notiz', () => {
  assert.equal(gateOf({ ...H, cc: 'DE', reg: { k: 'reg', always: true } }, at).k, 'always'); assert.equal(gateOf({ ...H, oh: 'Mo-Su,PH 07:00-22:00' }, day, 30).k, 'open'); assert.equal(gateOf({ ...H, oh: 'Mo-Su,PH 07:00-22:00' }, at, 30).k, 'closed');
  const O = { ...H, src: 'osm' }; assert.equal(gateOf({ ...O, oh: '24/7' }, day, 30).k, 'hotel'); assert.equal(gateOf({ ...O, oh: 'Mo-Su,PH 07:00-22:00' }, at, 30).k, 'closed'); assert.equal(gateOf({ ...O, name: 'Ladepark Nord', oh: '24/7' }, day, 30).k, 'always'); // OpenStreetMap allein belegt am Hotel nichts
  const n = [{ lat: 47, lon: 13, oh: 'Mo-Su,PH 00:00-24:00' }]; assert.ok(!gateOf(H, at, 30, { notes: n }).shut); assert.equal(gateOf(H, at, 30, { guest: true }).k, 'unsure');
});
test('Hotelstandort: Erkennung über Gattung und Fläche, nicht über Orte; der Fluss Inn ist kein Gasthaus', () => {
  for (const s of [{ name: 'Talhotel' }, { name: 'Beispiel Inn' }, { name: 'Gasthof Post' }, { name: 'X', siteKind: 'Hotel' }, { siteName: 'Pension Anna', op: 'Y' }]) assert.ok(hotelBound(s), JSON.stringify(s));
  for (const s of [{ name: 'Neuhaus am Inn' }, { name: 'Raststätte Inntal' }, { name: 'Innviertel Ost' }, { name: 'Kaufland' }, { name: 'Ladepark', addr: 'Hotelstraße 5' }, { name: 'Autohof Motel', reg: { road: true } }, {}]) assert.ok(!hotelBound(s), JSON.stringify(s));
  const src = fs.readFileSync(new URL('../app/js/wish.js', import.meta.url), 'utf8'); assert.equal((src.match(/const LODGING = .*/)[0].match(/schloss|hilton|marriott|ibis|accor/gi) || []).length, 0);
});
test('Belegung: Zahlen mit Uhrzeit, spätere Ankunft nie als Prognose, fehlende Daten unbekannt', () => {
  const t = Date.now(), a = { kind: 'part', live: true, free: 3, busy: 1, down: 1, unknown: 0, at: new Date(t).toISOString() }; assert.match(occText({ avail: a, eta: new Date(t + 6e5) }).text, /^3 frei · 1 belegt · 1 außer Betrieb \(\d\d:\d\d\)$/);
  const l = occText({ avail: a, eta: new Date(t + 5 * 36e5) }); assert.match(l.text, /^jetzt 3 frei/); assert.equal(l.note, 'Belegung bei Ankunft offen'); assert.ok(!occRelevant({ avail: a, eta: new Date(t + 5 * 36e5) }));
  for (const c of [{}, { avail: { kind: 'unk' } }, { avail: { kind: 'free', live: false, free: 2 } }]) assert.equal(occText(c).text, 'Belegung unbekannt'); assert.match(occText({ avail: { kind: 'down' } }).text, /außer Betrieb/);
});
test('Auslieferung: Wetterdienst in der Sicherheitsrichtlinie, Modul in der App-Hülle, Abfahrt im Formular', () => {
  const h = fs.readFileSync(new URL('../app/index.html', import.meta.url), 'utf8'); assert.match(h, /connect-src[^;]*https:\/\/api\.open-meteo\.com/); assert.match(fs.readFileSync(new URL('../app/sw.js', import.meta.url), 'utf8'), /'js\/weather\.js'/); assert.ok(h.indexOf('id="dep"') < h.indexOf('id="carOpts"')); assert.equal(h.match(/id="when"/g).length, 1);
});
