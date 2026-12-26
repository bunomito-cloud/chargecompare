// 3.7.9: Belegung und Störungen über MobiData BW. Synthetische Kennungen und Antworten im Format der Schnittstelle.
import { test, beforeEach } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { liveKey, hasLive, pointState, parseLive, liveStatus, pointQuery, cellQuery, cellOf, needPoints, needCells, loadLive, liveOf, resetLive, LIVE_HOST, LIMIT } from '../app/js/live.js';
import { planCand } from '../app/js/planner.js';
import { stationStatus, occText, USABLE } from '../app/js/core.js';
const now = Date.now(), iso = h => new Date(now - h * 36e5).toISOString(), SRC = 'datex2_chargecloud', ST = { [SRC]: iso(0.05) };
const ev = (status, h = 1, dc = true, x = {}) => ({ status, presence: 'PRESENT', status_last_updated: iso(h), connectors: [{ power_type: dc ? 'DC' : 'AC_3_PHASE' }], ...x });
const loc = (id, ...pools) => ({ source: SRC, original_id: id, charging_pool: pools.map(([uid, ...evses]) => ({ original_uid: uid, evses })) });
const st = (id, x = {}) => ({ id: `chargecloud:${id}`, src: 'afir', lat: 49.4521, lon: 11.0767, ...x });
beforeEach(resetLive);

test('Zuordnung nur über die amtliche Kennung, unbekannte Betreiber bleiben ohne Zustand', () => {
  assert.equal(liveKey('chargecloud:a-1'), `${SRC}|a-1`); assert.equal(liveKey('eco_movement:x:y'), 'datex2_ecomovement|x:y'); for (const id of ['lichtblick:a', 'ocm:12', 'osm:n1', '', null, 'constructor:a']) assert.equal(liveKey(id), null, String(id));
  assert.equal(hasLive(st('a')), true); assert.equal(hasLive({ id: 'ndw:1', src: 'ndw' }), false);
  const m = parseLive([loc('a', ['p', ev('AVAILABLE')])], ST, now); assert.equal(liveStatus(st('b'), m), null, 'Nachbarstation ohne eigene Kennung bekommt nichts');
});
test('Ladepunkte: frei, belegt, gestört, unbekannt, entfernt', () => {
  const s = (a, h, x) => pointState(ev(a, h, true, x), now);
  assert.deepEqual(['AVAILABLE', 'CHARGING', 'BLOCKED', 'RESERVED', 'OUTOFORDER', 'INOPERATIVE', 'UNKNOWN', 'STATIC', 'NEU'].map(a => s(a, 1)), [0, 1, 1, 1, 2, 2, 3, 3, 3]);
  assert.equal(s('REMOVED', 1), null); assert.equal(s('AVAILABLE', 1, { presence: 'REMOVED' }), null);
  assert.equal(s('CHARGING', 72), 3, 'lädt seit Tagen: nicht verlässlich'); assert.equal(s('AVAILABLE', 24 * 40), 3); assert.equal(s('OUTOFORDER', 24 * 40), 2, 'Störung gilt, solange sie gemeldet wird');
  assert.equal(s('AVAILABLE', 1, { status_last_updated: null }), 3);
});
test('Zusammengefasste Station: Meldungen addiert, fehlende Meldung zählt als „ohne Meldung“', () => {
  const m = parseLive([loc('a', ['p1', ev('AVAILABLE'), ev('CHARGING')], ['p2', ev('OUTOFORDER')]), loc('b', ['q', ev('CHARGING', 1, false)])], ST, now);
  assert.deepEqual(liveStatus(st('a'), m).dc, [1, 1, 1, 0]); assert.deepEqual(liveStatus(st('p2'), m).dc, [0, 0, 1, 0], 'Kennung des Ladeparks');
  const g = st('a', { ids: ['chargecloud:a', 'chargecloud:b', 'chargecloud:weg'], reports: [{ id: 'chargecloud:weg', n: 2 }] }), x = liveStatus(g, m); assert.deepEqual([x.dc, x.ac, x.u], [[1, 1, 1, 0], [0, 1, 0, 0], [0, 0, 0, 2]]);
});
test('Anzeige: Zahlen mit Uhrzeit, voll nur bei vollständiger Meldung, gestört nie empfohlen, alte Meldung ist „unbekannt“', () => {
  const av = (evs, at = iso(0.05)) => stationStatus({ status: liveStatus(st('a'), parseLive([loc('a', ['p', ...evs])], { [SRC]: at }, now)) }, 'dc', new Date(now));
  const c = a => ({ avail: a, eta: new Date(now) });
  assert.match(occText(c(av([ev('AVAILABLE'), ev('CHARGING'), ev('OUTOFORDER')])), now).text, /^1 frei · 1 belegt · 1 außer Betrieb \(\d\d:\d\d\)$/);
  assert.equal(av([ev('CHARGING'), ev('BLOCKED')]).kind, 'full'); assert.notEqual(av([ev('CHARGING'), ev('UNKNOWN')]).kind, 'full'); assert.equal(av([ev('CHARGING'), ev('OUTOFORDER')]).kind, 'full');
  const d = av([ev('OUTOFORDER'), ev('INOPERATIVE')]); assert.equal(d.kind, 'down'); assert.equal(USABLE({ avail: d }), false); assert.match(d.betrieb, /MobiData BW/);
  const old = av([ev('AVAILABLE')], iso(4)); assert.equal(old.kind, 'unk'); assert.equal(USABLE({ avail: old }), true); assert.equal(av([ev('OUTOFORDER')], iso(4)).kind, 'down', 'Störung gilt bis 24 h');
  assert.equal(liveStatus(st('a'), parseLive([loc('a', ['p', ev('AVAILABLE')])], {}, now)), null, 'Quelle ohne Zeitstempel zählt nicht');
});
test('Abfragen: nur Stationspunkte und feste Felder, unter 500 Einträgen, ohne Blättern', () => {
  const s = st('a'), q = pointQuery(s), z = cellQuery(cellOf(s)); assert.ok(LIMIT < 500); assert.match(q, /lat=49\.4521&lon=11\.0767&radius=150&limit=60/); assert.match(z, /lat_min=49\.45&lat_max=49\.50&lon_min=11\.04&lon_max=11\.12&limit=450/); assert.doesNotMatch(q + z, /offset/);
  const far = Array.from({ length: 200 }, (_, i) => st('x' + i, { lat: 45 + i / 10 })); assert.equal(needCells(far).length, 24); assert.equal(needCells([s, st('b')]).length, 1);
});
const api = (over = {}) => { const log = []; let run = 0, max = 0; const f = async u => { log.push(u); max = Math.max(max, ++run); await new Promise(r => setTimeout(r, 5)); run--; if (over.status) return { ok: false, status: over.status }; const j = /sources/.test(u) ? { items: [{ uid: SRC, realtime_status: 'ACTIVE', realtime_data_updated_at: iso(0) }] } : { items: [loc('a', ['p', ev('AVAILABLE')])] }; return { ok: true, status: 200, json: async () => j }; }; return { f, log, max: () => max }; };
test('Abruf: gemeinsam genutzt, höchstens 3 gleichzeitig, danach aus dem Zwischenspeicher', async () => {
  const a = api(), s = st('a'), q = Array.from({ length: 9 }, (_, i) => pointQuery(st('x', { lat: 50 + i }))).concat(pointQuery(s)); assert.equal(needPoints([s]).length, 1);
  assert.deepEqual(await loadLive(q, { f: a.f }), { ok: 10, bad: 0 }); assert.ok(a.max() <= 3); assert.deepEqual(liveOf(s).dc, [1, 0, 0, 0]); assert.equal(needPoints([s]).length, 0); assert.ok(a.log.every(u => u.startsWith(LIVE_HOST)));
});
test('Störung der Quelle: kein Fehler, Zustand bleibt unbekannt, bei „zu viele Anfragen“ Pause', async () => {
  assert.deepEqual(await loadLive(['/a', '/b'], { f: api({ status: 503 }).f }), { ok: 0, bad: 2 }); assert.equal(liveOf(st('a')), null);
  const t = api({ status: 429 }); await loadLive(['/a', '/b'], { f: t.f }); const n = t.log.length; await loadLive(['/a'], { f: t.f }); assert.equal(t.log.length, n, 'keine weitere Anfrage');
});
test('Zustand ist nie Zugangsnachweis; Quelle freigegeben und in der App-Hülle', () => {
  const js = fs.readFileSync(new URL('../app/js/live.js', import.meta.url), 'utf8'); assert.doesNotMatch(js.replace(/\/\/.*$/gm, ''), /access|usage/i);
  for (const f of ['app/index.html', 'app/tesla/index.html', 'prototype/index.html']) assert.match(fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'), /connect-src[^;]*https:\/\/api\.mobidata-bw\.de/); assert.match(fs.readFileSync(new URL('../app/sw.js', import.meta.url), 'utf8'), /'js\/live\.js'/);
});
test('Praxisfehler: nachgeladene Störung erreicht auch den gemerkten Eintrag mit gespeichertem Preis', () => {
  const c = { st: st('sc'), offer: null, saved: { energy: 0.4, aged: true }, savedCost: { total: 16 }, avail: { kind: 'unk' } }, a = planCand(c); assert.notEqual(a, c); assert.equal(USABLE(a), true);
  c.avail = { kind: 'down' }; assert.equal(USABLE(planCand(c)), false);
});
