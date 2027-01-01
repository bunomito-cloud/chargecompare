// 3.9.2: Schweigende Dienste (Verbindung steht, Antwort bleibt aus) halten Route und Umwege nicht mehr bis zur vollen Zeitgrenze auf.
import test from 'node:test'; import assert from 'node:assert/strict';
const J = o => ({ ok: true, status: 200, json: async () => o }), KM = 111, ROUTE = { code: 'Ok', routes: [{ distance: 5e5, duration: 18000, geometry: { coordinates: [[11, 49], [11, 53]] } }] };
const hang = o => new Promise((_, no) => o.signal.addEventListener('abort', () => no(new DOMException('aborted', 'AbortError'))));
const table = u => { const q = new URL(u).searchParams, s = q.get('sources').split(';'), d = q.get('destinations').split(';'); return J({ code: 'Ok', distances: s.map(() => d.map(() => 4000)) }); };
const F = 20, echt = { st: globalThis.setTimeout, now: Date.now }; // Zeit 20-fach gerafft: gleiche Abläufe, ohne echte Wartezeit
let nr = 0; // je Fall ein frisches Modul, damit der gemerkte Ausfall des Hauptdienstes nicht in den nächsten Fall reicht
async function mit(dienst, lauf) { const alt = globalThis.fetch, calls = []; const D = await import(`../app/js/data.js?f=${++nr}`); globalThis.fetch = (u, o = {}) => { calls.push(String(u)); return dienst(String(u), o); }; const t0 = echt.now(); globalThis.setTimeout = (f, ms, ...a) => echt.st(f, (ms || 0) / F, ...a); Date.now = () => t0 + (echt.now() - t0) * F; const t = Date.now(); try { return await lauf(D, calls, () => Date.now() - t); } finally { await new Promise(f => echt.st(f, 100)); globalThis.fetch = alt; globalThis.setTimeout = echt.st; Date.now = echt.now; } }
const HAUPT = /router\.project-osrm\.org/, PTS = [{ lat: 49, lon: 11 }, { lat: 53, lon: 11 }], items = n => Array.from({ length: n }, (_, i) => ({ a: { lat: 49 + i / KM, lon: 11 }, st: { lat: 49 + i / KM, lon: 11.01 }, b: { lat: 49.05 + i / KM, lon: 11 }, baseKm: 6 }));

test('Route: Hauptdienst schweigt → Ausweichdienst nach 5 s, nicht erst nach 25–75 s; antwortet er, bleibt es bei einer Abfrage', async () => {
  await mit((u, o) => HAUPT.test(u) ? hang(o) : Promise.resolve(J(ROUTE)), async (D, calls, ms) => { const r = await D.route(PTS, { probe: false }); assert.equal(r.service, 'fossgis'); assert.ok(ms() < 6500, `${ms()} ms`); assert.equal(calls.length, 2); });
  await mit(() => Promise.resolve(J(ROUTE)), async (D, calls) => { assert.equal((await D.route(PTS, { probe: false })).service, 'osrm'); assert.equal(calls.length, 1); });
});
test('Route: langsamer Hauptdienst gewinnt weiterhin, wenn der Ausweichdienst absagt', async () => {
  await mit((u, o) => HAUPT.test(u) ? new Promise(f => setTimeout(f, 5600, J(ROUTE))) : Promise.reject(new TypeError('Failed to fetch')), async (D, calls, ms) => { assert.equal((await D.route(PTS, { probe: false })).service, 'osrm'); assert.ok(ms() < 7000); });
});
test('Umwege: Hauptdienst schweigt → gemessene Umwege vom Ausweichdienst nach rund 2,5 s, danach direkt dort', async () => {
  await mit((u, o) => HAUPT.test(u) ? hang(o) : Promise.resolve(table(u)), async (D, calls, ms) => { const r = await D.detoursDir(items(40)); assert.ok(r.every(x => x === 2), JSON.stringify(r.slice(0, 4))); assert.ok(ms() < 4000, `${ms()} ms`); const n = calls.length; await D.detoursDir(items(5)); assert.ok(calls.slice(n).every(u => !HAUPT.test(u))); });
});
test('Umwege: beide Dienste schweigen → nach 9 s ohne Messung weiter, ohne weitere Warterunden', async () => {
  await mit((u, o) => hang(o), async (D, calls, ms) => { const r = await D.detoursDir(items(33 * 9)); assert.ok(r.every(x => x === null)); assert.ok(ms() < 10000, `${ms()} ms`); assert.equal(calls.length, 8); });
});
test('Umwege: Absage wegen der Fahrtrichtung → dieselbe Abfrage ohne Richtung wie bisher', async () => {
  const it = items(3).map(x => ({ ...x, a: { ...x.a, brg: 10 }, b: { ...x.b, brg: 10 } }));
  await mit(u => Promise.resolve(/bearings=/.test(u) ? { ok: false, status: 400, json: async () => ({}) } : table(u)), async (D, calls) => { assert.deepEqual(await D.detoursDir(it), [2, 2, 2]); assert.equal(calls.length, 2); });
});
test('Umwege: Hauptdienst schweigt, Ausweichdienst lehnt nur die Fahrtrichtung ab → trotzdem alle Umwege gemessen', async () => {
  const it = items(99).map(x => ({ ...x, a: { ...x.a, brg: 10 }, b: { ...x.b, brg: 10 } })), nein = { ok: false, status: 400, json: async () => ({}) };
  await mit((u, o) => HAUPT.test(u) ? hang(o) : Promise.resolve(/bearings=/.test(u) ? nein : table(u)), async (D, calls, ms) => { const r = await D.detoursDir(it); assert.ok(r.every(x => x === 2)); assert.ok(ms() < 4000, `${ms()} ms`); });
});
test('Umwege: Hauptdienst schweigt, Ausweichdienst ist einmal ausgelastet → übrige Abfragen laufen weiter', async () => {
  let n = 0; await mit((u, o) => HAUPT.test(u) ? hang(o) : Promise.resolve(++n === 1 ? { ok: false, status: 429, json: async () => ({}) } : table(u)), async (D, calls, ms) => { const r = await D.detoursDir(items(33 * 6)); assert.equal(r.filter(x => x === 2).length, 33 * 5); assert.ok(ms() < 10000, `${ms()} ms`); });
  for (const [haupt, zweit] of [[(u, o) => hang(o), () => Promise.resolve({ ok: false, status: 429, json: async () => ({}) })], [() => Promise.resolve({ ok: false, status: 503, json: async () => ({}) }), (u, o) => hang(o)]])
    await mit((u, o) => (HAUPT.test(u) ? haupt : zweit)(u, o), async (D, calls, ms) => { await D.detoursDir(items(33 * 20)); assert.ok(ms() < 10000, `einer stumm, einer lehnt ab: ${ms()} ms`); });
});
test('Route: „keine Straßenverbindung“ kommt auch bei schweigendem anderem Dienst zügig und mit richtigem Text', async () => {
  const nein = () => Promise.resolve(J({ code: 'NoRoute' }));
  await mit(u => HAUPT.test(u) ? new Promise(f => setTimeout(f, 7000, J({ code: 'NoRoute' }))) : Promise.resolve({ ok: false, status: 403, json: async () => ({}) }), async D => assert.rejects(D.route(PTS, { probe: false }), e => e.kind === 'noroute'));
  await mit((u, o) => HAUPT.test(u) ? hang(o) : nein(), async (D, calls, ms) => { await assert.rejects(D.route(PTS, { probe: false }), e => e.kind === 'noroute' && /keine befahrbare Straßenverbindung/.test(e.message)); assert.ok(ms() < 17000, `${ms()} ms`); });
});
test('Route: langsamer Hauptdienst zählt, auch wenn der Ausweichdienst die Anfrage abweist oder keine Verbindung findet', async () => {
  for (const nein of [{ ok: false, status: 403, json: async () => ({}) }, J({ code: 'NoRoute' })]) await mit((u, o) => HAUPT.test(u) ? new Promise(f => setTimeout(f, 11000, J(ROUTE))) : Promise.resolve(nein), async D => { assert.equal((await D.route(PTS, { probe: false })).service, 'osrm'); });
});
test('Rückfahrt: Neuplanung ohne Höhenprofil zählt das Wetter nicht mehrfach', async () => {
  const { planRoute } = await import('../app/js/planner.js'), { tripModel, elevAt } = await import('../app/js/core.js'), km = 500, S = { car: { capacityKWh: 57.5, consumption: 16.5, socPct: 80, reservePct: 10, targetPct: 10, optMode: 'comfort', tempC: 5, energyKWh: 30, maxChargePct: 80, minStopPct: 10, dcMaxKw: 170 }, trip: {}, rt: { on: true, soc: 80 }, profile: {}, pref: {}, filt: {} };
  const wx = v => ({ at: Date.now(), pts: Array.from({ length: 12 }, (_, i) => ({ km: km * (i + .5) / 12, at: Date.now() + 3e6, t: 5, u: 0, v, rain: 0, snow: 0, h: 300 })) }), prof = { km, pts: Array.from({ length: 101 }, (_, i) => ({ lat: 48 + i * .045, lon: 11, km: i * 5 })) };
  const neu = () => ({ mode: 'route', routeKm: km, routeMin: 300, prof, cands: [], trip: tripModel(S.car, km), when: new Date(), wx: wx(-6), elevSamples: null, back: { when: new Date(), wx: wx(-6), cands: [], reprice: () => null }, optSet: null }), kwh = r => [r.elev, r.elevBack].map(x => +elevAt(x, km).toFixed(3));
  const r = neu(); planRoute(r, S); const soll = kwh(r); assert.ok(Math.abs(soll[1]) > 1, String(soll)); for (let i = 0; i < 3; i++) { r.elev = null; planRoute(r, S); } assert.deepEqual(kwh(r), soll);
});
