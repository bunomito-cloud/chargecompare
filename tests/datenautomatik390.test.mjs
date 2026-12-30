// 3.9.0: Datenautomatik unter simulierten Ausfällen – ausgeführt gegen einen kleinen lokalen „veröffentlichten Stand“, erfundene Daten.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http';
import { execFile, execFileSync } from 'node:child_process'; import { promisify } from 'node:util';
const root = new URL('..', import.meta.url).pathname, run = promisify(execFile), tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cc-auto-'));
const put = (d, f, o) => { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), JSON.stringify(o)); }, get = (d, f) => JSON.parse(fs.readFileSync(path.join(d, f), 'utf8'));
const ago = h => new Date(Date.now() - h * 36e5).toISOString();
const stations = (d, k, n, h, tiles = ['1_1', '1_2']) => { put(d, `${k}/meta.json`, { generated: ago(h), stations: n, tiles }); for (const t of tiles) for (const s of ['tiles', 'dc']) put(d, `${k}/${s}/${t}.json`, { von: h }); };
const osm = (d, n, h) => { put(d, 'poi/meta.json', { generated: ago(h), schema: 3, tiles: ['470_154'], cs_tiles: ['188_61'], stats: { cs: n }, sources: {} }); put(d, 'poi/t/470_154.json', [h]); put(d, 'poi/cs/188_61.json', { c: [h] }); put(d, 'poi/LICENSE.txt', 'ODbL'); };
const files = (d, h, n = 10) => { const l = Array(n).fill(1); put(d, 'fx.json', { date: ago(h).slice(0, 10), rates: { CHF: 1, CZK: 2 } }); put(d, 'qwello/de.json', { generated: ago(h), entries: l }); put(d, 'contracts/status.json', { checked: ago(h), plans: { a: 1 } }); put(d, 'places/places.json', { generated: ago(h), p: l }); put(d, 'places/plz.json', { generated: ago(h), z: l }); put(d, 'tesla/sites.json', { meta: {}, sites: l }); };
const all = (d, h) => { for (const k of ['nl', 'ch', 'odh', 'fr']) stations(d, k, 1000, h); osm(d, 90000, h); files(d, h); return d; };
async function guard(neu, live, gone = () => false) {
  const srv = http.createServer((q, a) => { const f = path.join(live, q.url); if (gone(q.url)) { a.writeHead(503); return a.end(); } fs.readFile(f, (e, b) => { a.writeHead(e ? 404 : 200); a.end(e ? '' : b); }); }); await new Promise(r => srv.listen(0, '127.0.0.1', r));
  try { const r = await run('python3', ['pipeline/bewahren.py', neu, `http://127.0.0.1:${srv.address().port}`], { cwd: root, env: { ...process.env, no_proxy: '127.0.0.1', NO_PROXY: '127.0.0.1', BEWAHREN_PAUSE: '0' } }); return { code: 0, out: r.stdout }; }
  catch (e) { return { code: e.code, out: e.stdout + e.stderr }; } finally { srv.close(); }
}

test('Ungestörter Lauf: alle neuen Stände gehen unverändert hinaus', async () => {
  const live = all(tmp(), 5), neu = all(tmp(), 0), r = await guard(neu, live); assert.equal(r.code, 0, r.out); assert.doesNotMatch(r.out, /warning|error/); assert.equal(get(neu, 'nl/tiles/1_1.json').von, 0);
});
test('Ausgefallene, leere, abgeschnittene und unvollständige Quellen behalten den veröffentlichten Stand mit seinem Datum, die übrigen werden erneuert', async () => {
  const live = all(tmp(), 5), neu = all(tmp(), 0);
  fs.rmSync(path.join(neu, 'nl'), { recursive: true });                  // Abruf gescheitert
  stations(neu, 'ch', 0, 0, []);                                         // leere Antwort mit Status 200
  fs.rmSync(path.join(neu, 'odh/tiles/1_2.json'));                       // unvollständig
  fs.rmSync(path.join(neu, 'poi'), { recursive: true });                 // Zwischenspeicher geräumt: sonst verschwänden alle nur in OpenStreetMap geführten Stationen
  put(neu, 'qwello/de.json', { generated: ago(0), entries: [] }); put(neu, 'contracts/status.json', { plans: {} });
  const r = await guard(neu, live); assert.equal(r.code, 0, r.out);
  for (const k of ['nl', 'ch', 'odh']) { assert.equal(get(neu, `${k}/meta.json`).stations, 1000, k); assert.equal(get(neu, `${k}/dc/1_2.json`).von, 5, k); assert.equal(get(neu, `${k}/meta.json`).generated, get(live, `${k}/meta.json`).generated); }
  assert.equal(get(neu, 'poi/meta.json').stats.cs, 90000); assert.deepEqual(get(neu, 'poi/cs/188_61.json'), { c: [5] }); assert.ok(fs.existsSync(path.join(neu, 'poi/LICENSE.txt')));
  assert.equal(get(neu, 'qwello/de.json').entries.length, 10); assert.ok(get(neu, 'contracts/status.json').plans.a); assert.equal(get(neu, 'fr/tiles/1_1.json').von, 0, 'gesunde Quelle wird erneuert');
  assert.equal((r.out.match(/::warning::/g) || []).length, 6, r.out);
});
// Vorher zählte das Alter des veröffentlichten Stands statt der Dauer der Störung. Bei Quellen im Wochen- oder Monatstakt ging deshalb schon der erste schlechte Abruf hinaus.
test('Starker Rückgang bleibt eine Störung, bis er drei Tage besteht und ein späterer Abruf ihn bestätigt – auch bei Quellen im Wochen- und Monatstakt', async () => {
  const live = all(tmp(), 5), neu = all(tmp(), 0); osm(live, 90000, 168); put(live, 'places/places.json', { generated: ago(720), p: Array(50000).fill(1) }); stations(live, 'nl', 50000, 96);
  osm(neu, 31000, 1); put(neu, 'places/places.json', { generated: ago(1), p: Array(500).fill(1) }); stations(neu, 'nl', 1, 1);
  let r = await guard(neu, live); assert.equal(r.code, 0, r.out); assert.equal(get(neu, 'poi/meta.json').stats.cs, 90000); assert.equal(get(neu, 'places/places.json').p.length, 50000); assert.equal(get(neu, 'nl/meta.json').stations, 50000);
  const log = get(neu, 'halten.json'); assert.deepEqual(Object.keys(log).sort(), ['nl', 'places/places.json', 'poi']); assert.ok(Date.now() - new Date(log.poi.seit) < 6e4); // geht mit den Daten hinaus
  const again = async (seit, stand, n, h) => { put(live, 'halten.json', { poi: { seit: ago(seit), stand: ago(stand), n: { '': 31000 } } }); const d = all(tmp(), 0); osm(d, n, h); const x = await guard(d, live); assert.equal(x.code, 0, x.out); return [get(d, 'poi/meta.json').stats.cs, get(d, 'halten.json').poi]; };
  let [cs, note] = await again(100, 101, 31000, 101.01); assert.equal(cs, 90000, 'derselbe Abruf bestätigt sich nicht selbst'); assert.ok(Math.abs(new Date(note.seit) - new Date(ago(100))) < 6e4, 'Frist läuft weiter');
  [cs] = await again(50, 51, 31000, 1); assert.equal(cs, 90000, 'noch keine drei Tage'); [cs, note] = await again(100, 101, 31000, 1); assert.equal(cs, 31000, 'bestätigt'); assert.equal(note, undefined);
  [cs, note] = await again(100, 101, 88000, 1); assert.equal(cs, 88000); assert.equal(note, undefined, 'erholt: Vermerk entfällt'); [cs] = await again(1000, 1001, 0, 1); assert.equal(cs, 90000, 'leer wird nie übernommen');
});
// Vorher bestätigte jeder beliebige spätere Rückgang den ersten: Nach einer Woche mit wenig Österreich ging ein fast leeres Deutschland hinaus.
test('Bestätigt wird nur derselbe Rückgang: Eine andere Region oder ein deutlich tieferer Fall beginnt die Frist neu', async () => {
  const live = all(tmp(), 200), S = (d, h, de, at) => { osm(d, de + at, h); put(d, 'poi/meta.json', { ...get(d, 'poi/meta.json'), sources: { germany: { cs: de }, austria: { cs: at } } }); }; S(live, 200, 50000, 12000);
  const lauf = async (seit, n, de, at) => { put(live, 'halten.json', { poi: { seit: ago(seit), stand: ago(seit + 1), n } }); const d = all(tmp(), 0); S(d, 1, de, at); const x = await guard(d, live); assert.equal(x.code, 0, x.out); return [get(d, 'poi/meta.json').sources, get(d, 'halten.json').poi]; }, frisch = v => Date.now() - new Date(v.seit) < 6e4, alt = { germany: { cs: 50000 }, austria: { cs: 12000 } };
  let [s, v] = await lauf(168, { austria: 5000 }, 300, 12000); assert.deepEqual(s, alt, 'andere Region'); assert.ok(frisch(v)); assert.equal(v.n.germany, 300);
  [s, v] = await lauf(168, { '': 44000, germany: 32000 }, 1, 12000); assert.deepEqual(s, alt, 'viel tiefer als beim ersten Mal'); assert.ok(frisch(v)); assert.equal(v.n.germany, 1);
  [s, v] = await lauf(168, { '': 44000, germany: 32000 }, 31000, 12000); assert.equal(s.germany.cs, 31000, 'derselbe Rückgang, bestätigt'); assert.equal(v, undefined);
});
test('OSM: Ein fast leeres Länderpaket fällt auf, auch wenn die Summe kaum sinkt; ein älterer Stand ersetzt keinen neueren (auch Tesla-Preise mit Datum unter meta)', async () => {
  const live = all(tmp(), 5), neu = all(tmp(), 0), R = (d, at) => { const m = get(d, 'poi/meta.json'); put(d, 'poi/meta.json', { ...m, sources: { germany: { cs: 80000 }, austria: { cs: at } } }); }; R(live, 9000); osm(neu, 85000, 0); R(neu, 40);
  const r = await guard(neu, live); assert.match(r.out, /poi: nur 40 statt 9000 Einträge in austria/); assert.equal(get(neu, 'poi/meta.json').stats.cs, 90000);
  const l2 = all(tmp(), 2), n2 = all(tmp(), 0); osm(n2, 95000, 200); put(l2, 'tesla/sites.json', { meta: { generated: ago(400) }, sites: Array(10).fill(1) }); put(n2, 'tesla/sites.json', { meta: { generated: ago(4000) }, sites: Array(10).fill(2) });
  await guard(n2, l2); assert.equal(get(n2, 'poi/meta.json').stats.cs, 90000); assert.equal(get(n2, 'tesla/sites.json').sites[0], 1);
});
test('Neue Quelle ausgefallen und veröffentlichter Stand nicht ladbar: Lauf bricht ab, die bisherige Fassung bleibt online', async () => {
  const live = all(tmp(), 5), neu = all(tmp(), 0); fs.rmSync(path.join(neu, 'poi'), { recursive: true }); assert.equal((await guard(neu, live, u => u.startsWith('/poi/cs'))).code, 1);
  const n2 = all(tmp(), 0); assert.equal((await guard(n2, live, () => true)).code, 0, 'gesunde neue Stände brauchen den Vergleich nicht');
});
const pkg = (d, region, rec, stamp) => { const cs = {}, t = {}; for (const [la, lo, n] of rec) { (cs[`${Math.floor(la / 0.25)}_${Math.floor(lo / 0.25)}`] ||= []).push([la, lo, n, n, 2, '', '']); (t[`${Math.floor(la / 0.1)}_${Math.floor(lo / 0.1)}`] ||= []).push(['t', 't', la, lo, n, '']); }
  put(d, 'meta.json', { generated: ago(1), schema: 3, sources: Object.fromEntries([].concat(region).map(r => [r, { osm_timestamp: stamp }])), stats: { cs: rec.length }, tiles: Object.keys(t), cs_tiles: Object.keys(cs) }); for (const k in cs) put(d, `cs/${k}.json`, { c: cs[k], a: [] }); for (const k in t) put(d, `t/${k}.json`, t[k]); return d; };
test('OSM: Eine Region ohne Paket kommt aus dem letzten Gesamtstand und hält die anderen nicht auf', () => {
  const at = pkg(tmp(), 'austria', [[47.07, 15.43, 'neu AT']], '2026-12-29'), alt = pkg(tmp(), ['austria', 'italy/isole'], [[47.07, 15.43, 'alt AT'], [47.2, 15.2, 'abgebaut AT'], [38.1, 13.3, 'Insel']], '2026-12-20'), out = tmp();
  const log = execFileSync('python3', ['pipeline/build_poi.py', '--merge', at, '--out', out, '--previous', alt, '--require', 'austria,italy/isole'], { cwd: root, encoding: 'utf8' }), m = get(out, 'meta.json');
  assert.match(log, /italy\/isole: aus dem letzten Gesamtstand/); assert.deepEqual(Object.keys(m.sources), ['italy/isole', 'austria'], 'ältestes zuerst'); assert.equal(m.sources['italy/isole'].osm_timestamp, '2026-12-20'); assert.equal(m.sources.austria.osm_timestamp, '2026-12-29');
  const names = m.cs_tiles.flatMap(k => get(out, `cs/${k}.json`).c.map(x => x[2])).sort(); assert.deepEqual(names, ['Insel', 'neu AT']); assert.equal(m.stats.cs, 2); assert.deepEqual(m.tiles.flatMap(k => get(out, `t/${k}.json`).map(x => x[4])).sort(), ['Insel', 'neu AT']);
  const o2 = tmp(); execFileSync('python3', ['pipeline/build_poi.py', '--merge', at, '--out', o2, '--previous', '/gibt/es/nicht', '--require', 'austria,italy/isole'], { cwd: root }); assert.throws(() => execFileSync('python3', ['pipeline/check_poi.py', o2, '--require', 'austria,italy/isole'], { cwd: root, stdio: 'pipe' }), 'ohne Gesamtstand weiterhin keine Übernahme');
});
test('OSM: Beim Auffüllen kehrt im Nachbarland nichts zurück, was dessen neues Paket nicht mehr führt', () => {
  const de = pkg(tmp(), 'germany', [[48.14, 11.58, 'bleibt DE'], [48.301, 11.9, 'versetzt DE']], '2026-12-29'), alt = pkg(tmp(), ['germany', 'austria'], [[48.14, 11.58, 'bleibt DE'], [48.2, 11.8, 'abgebaut DE'], [48.3, 11.9, 'versetzt DE'], [47.07, 15.43, 'Graz AT'], [47.8, 13.04, 'Grenze AT']], '2026-12-20'), out = tmp();
  execFileSync('python3', ['pipeline/build_poi.py', '--merge', de, '--out', out, '--previous', alt, '--require', 'germany,austria'], { cwd: root }); const m = get(out, 'meta.json');
  assert.deepEqual(m.cs_tiles.flatMap(k => get(out, `cs/${k}.json`).c.map(x => x[2])).sort(), ['Graz AT', 'Grenze AT', 'bleibt DE', 'versetzt DE']); assert.equal(m.stats.cs, 4); assert.equal(m.sources.germany.cs, 2, 'Bestand je Region für bewahren.py');
});
test('Qwello: Ändert die Quelle ihr Format, gilt der Abruf als gescheitert statt eine leere Preisdatei zu liefern', () => {
  const d = tmp(), src = path.join(d, 'DE.json'), out = path.join(d, 'de.json'), good = { address: { street: 'Testweg', num: '1', zipcode: '90001' }, tariff: { currency: 'EUR', prices_include_vat: true, elements: [{ prices: [{ dimension: 'ENERGY', unit: 'KWH', price: '0.5' }] }] } };
  const go = l => { fs.writeFileSync(src, JSON.stringify(l)); try { execFileSync('python3', ['pipeline/build_qwello.py', '--out', out, '--src', src], { cwd: root, stdio: 'pipe' }); return ''; } catch (e) { return String(e.stderr); } };
  assert.equal(go([good]), ''); assert.equal(get(d, 'de.json').entries.length, 1); fs.rmSync(out);
  assert.match(go(Array(5).fill({ address: good.address, tariff: { neu: 1, form: 2 } })), /5 von 5 Einträgen nicht verwertbar.*form,neu/); assert.ok(!fs.existsSync(out)); assert.match(go([]), /nicht verwertbar/);
});
test('Datenwacht: leer veröffentlichter Stand ist auch frisch ein Ausfall', () => {
  const r = JSON.parse(execFileSync('python3', ['-c', `import json,sys; sys.path.insert(0,"pipeline"); import datenalter as d
from datetime import datetime, timezone
n=datetime(2026,6,20,12,tzinfo=timezone.utc); L={"qwello/de.json":{"generated":"2026-06-20T11:00:00Z","entries":[]},"nl/meta.json":{"generated":"2026-06-20T11:00:00Z","stations":5,"tiles":["1_1"]}}
print(json.dumps(d.check(lambda p: L[p], n)))`], { cwd: root, encoding: 'utf8' })); assert.ok(r.find(x => /Qwello.*LEER/.test(x.name)).late); assert.equal(r.find(x => /NDW/.test(x.name)).late, false);
});
test('Abläufe nutzen die Sicherungen', () => {
  const y = f => fs.readFileSync(root + `.github/workflows/${f}.yml`, 'utf8'), p = y('pages'), i = s => { const x = p.indexOf(s); assert.ok(x > 0, s); return x; };
  assert.ok(i('build_nl.py --out app/data/nl ||') < i('bewahren.py app/data https://') && i('check_tariffs.py --prev') < i('bewahren.py app/data https://') && i('bewahren.py app/data https://') < i('check_poi.py app/data/poi') && i('check_poi.py app/data/poi') < i('upload-pages-artifact'));
  const step = p.slice(p.indexOf('- name: Kein Datenstand geht')).split('\n      - ')[0]; assert.doesNotMatch(step, /continue-on-error: true/);
  assert.match(y('poi'), /--previous \/tmp\/alt-poi --require germany,austria/); assert.match(y('datenwacht'), /"\$last" = "failure"/);
});
