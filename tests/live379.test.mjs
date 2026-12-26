// 3.7.9: Belegung und Störungen über MobiData BW. Synthetische Kennungen und Antworten im Format der Schnittstelle.
import { test, beforeEach } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { liveKey, hasLive, pointState, parseLive, liveStatus, pointQuery, cellQuery, cellOf, needPoints, needCells, loadLive, liveOf, resetLive, LIVE_HOST, LIMIT } from '../app/js/live.js';
import { planCand } from '../app/js/planner.js';
import { stationStatus, availAt, recommend, occText, USABLE, STATUS, CAR_DEFAULTS, OUT_EUR } from '../app/js/core.js';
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
  assert.equal(s('CHARGING', 72), 3, 'lädt seit Tagen: nicht verlässlich'); assert.equal(s('AVAILABLE', 24 * 40), 3); assert.equal(s('OUTOFORDER', 23), 2); assert.equal(s('OUTOFORDER', 25), 4, 'ältere Störung ist nur noch ein Hinweis');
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
  const old = av([ev('AVAILABLE')], iso(4)); assert.equal(old.kind, 'unk'); assert.equal(USABLE({ avail: old }), true); { const x = av([ev('OUTOFORDER')], iso(4)); assert.equal(x.kind, 'unk', 'Quelle liefert seit Stunden nichts Neues: kein Ausschluss'); assert.ok(x.outHint); }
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
const zust = (evs, at = iso(0.05)) => stationStatus({ status: liveStatus(st('a'), parseLive([loc('a', ['p', ...evs])], { [SRC]: at }, now)) }, 'dc', new Date(now));
test('Veraltete Störung schließt nie aus und bleibt als Hinweis mit Datum erkennbar', () => {
  for (const h of [25, 72, 24 * 60]) { const a = zust([ev('OUTOFORDER', h), ev('INOPERATIVE', h)]); assert.equal(a.kind, 'unk'); assert.equal(USABLE({ avail: a }), true); assert.ok(a.outHint); assert.match(a.betrieb, /alle 2 Ladepunkte zuletzt am \d\d\.\d\d\. gestört gemeldet, nicht aktuell bestätigt, möglicherweise wieder verfügbar/); assert.match(occText({ avail: a }, now).text, /^Störung gemeldet \(\d\d\.\d\d\.\), nicht aktuell bestätigt$/); }
  const m = zust([ev('OUTOFORDER', 2), ev('OUTOFORDER', 90)]); assert.equal(m.kind, 'unk', 'nur ein Punkt aktuell gestört'); assert.match(m.betrieb, /1 von 2 .*1 aktuell gestört/);
  assert.equal(zust([ev('OUTOFORDER', 2), ev('OUTOFORDER', 3)]).kind, 'down', 'aktuell und vollständig: weiter ausgeschlossen');
  const g = zust([ev('AVAILABLE'), ev('OUTOFORDER', 90)]); assert.equal(g.kind, 'free'); assert.ok(!g.outHint); assert.equal(g.unknown, 1, 'alter Defekt zählt als ohne Meldung');
  assert.match(zust([ev('OUTOFORDER', 72)]).betrieb, /der einzige Ladepunkt zuletzt/);
  assert.ok(!zust([ev('UNKNOWN')]).outHint, 'fehlende Meldung ist kein Störungshinweis');
});
test('Störung von jetzt schließt einen späteren Ladebeginn nicht aus', () => {
  const s = { status: liveStatus(st('a'), parseLive([loc('a', ['p', ev('OUTOFORDER')])], ST, now)) }, a = h => availAt(s, 'dc', new Date(now + h * 36e5), new Date(now));
  assert.equal(a(3).kind, 'down'); assert.equal(a(20).kind, 'unk'); assert.ok(a(20).outHint); assert.match(a(20).betrieb, /späteren Ladebeginn/); assert.equal(availAt(s, 'dc', null, new Date(now)).kind, 'down');
});
test('Rangfolge: Störungshinweis zählt als Risiko, nicht als Ausschluss, und wird als Grund genannt', () => {
  const alt = zust([ev('OUTOFORDER', 72)]), mk = (id, v, avail, lat) => ({ st: { id, op: 'Op' + id, lat, lon: 11.07, maxKw: 150 }, cur: 'dc', payOk: true, useOk: true, eta: new Date(now), offer: { energy: v, status: STATUS.OK, kind: 'adhoc', payOk: true }, offers: [], cost: { total: v * 30, minutes: 30 }, detourKm: 1, avail });
  const wish = { eur: c => c.avail.outHint ? OUT_EUR : 0, fav: () => false, risk: () => '', why: () => [] }, r = (a, b) => recommend([mk('A', a, alt, 49.45), mk('B', b, { kind: 'unk' }, 49.46)], { mode: 'place', car: { ...CAR_DEFAULTS, energyKWh: 30 }, profile: 'price', wish });
  const nah = r(0.40, 0.42); assert.equal(nah[0].c.st.id, 'B'); assert.match(nah[0].label, /ohne Störungshinweis/); assert.match(nah[0].why, /OpA: Störung gemeldet/); assert.doesNotMatch(nah[0].why, /ausgestattet/); assert.ok(nah.some(x => x.c.st.id === 'A'), 'bleibt als Möglichkeit sichtbar');
  assert.equal(r(0.40, 0.80)[0].c.st.id, 'A', 'deutlich günstiger: weiter auf Platz 1, mit Hinweis');
  const e = recommend([mk('H', 0.40, { kind: 'unk' }, 49.45), mk('A', 0.41, alt, 49.455), mk('B', 0.50, { kind: 'unk' }, 49.46)], { mode: 'place', car: { ...CAR_DEFAULTS, energyKWh: 30 }, profile: 'price', wish }).find(x => x.key === 'backup'); assert.equal(e.c.st.id, 'B', 'Ersatzlader ohne offene Störungsmeldung');
});
