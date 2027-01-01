// 3.4.0 Produktivversion: Auslieferung (Startseite und /tesla/), Umstieg ohne Datenverlust.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
class Mem { constructor(o = {}) { this.m = new Map(Object.entries(o)); } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } }
globalThis.localStorage ??= new Mem();
const { adoptSettings } = await import('../app/js/store.js'), { CAR_DEFAULTS } = await import('../app/js/core.js'), J = JSON.stringify, key = n => 'cc2.' + n, root = new URL('..', import.meta.url).pathname;
const car = o => ({ ...CAR_DEFAULTS, ...o });
test('Umstieg: eigene Produktivwerte bleiben, Stand vorher wird einmalig gesichert, Testspeicher unverändert', () => {
  const P = J({ v: 3, ocmKey: 'proxy-injected', contracts: { a: 'strom' }, hist: [{ label: 'E', energy: .4 }], car: car({ capacityKWh: 60, consumption: 18 }) }), T = J({ v: 4, ocmKey: 'x', car: car({ capacityKWh: 52.5 }) }), st = new Mem({ 'cc2.settings': P, 'cc4t.settings': T });
  adoptSettings(st, key); const s = JSON.parse(st.getItem('cc2.settings')); assert.equal(s.car.capacityKWh, 60); assert.equal(s.car.consumption, 18); assert.equal(s.ocmKey, 'proxy-injected'); assert.deepEqual(s.contracts, { a: 'strom' });
  assert.equal(st.getItem('cc2.vor34'), P); assert.equal(st.getItem('cc4t.settings'), T); assert.equal(adoptSettings(st, key), null); assert.equal(st.getItem('cc2.vor34'), P);
});
test('Umstieg: ohne eigene Produktivwerte werden Fahrzeug und Listen aus der Testversion ergänzt', () => {
  const st = new Mem({ 'cc2.settings': J({ v: 3, car: car({}) }), 'cc4t.settings': J({ v: 4, car: car({ capacityKWh: 52.5, socPct: 40 }) }), 'cc4t.journal': J([{ id: 'a' }]) });
  assert.deepEqual(adoptSettings(st, key), { from: 'cc4t.', car: true }); const s = JSON.parse(st.getItem('cc2.settings')); assert.equal(s.car.capacityKWh, 52.5); assert.equal(s.car.socPct, null); assert.equal(JSON.parse(st.getItem('cc2.journal')).length, 1);
});
const V = fs.readFileSync(new URL('../app/js/app.js', import.meta.url), 'utf8').match(/VERSION = '([\d.]+)'/)[1];
test('Auslieferung: Startseite und /tesla/ mit neuer Oberfläche, ohne Testkennzeichen, Produktivspeicher, alle Dateien der App-Hülle vorhanden', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prod34-')), app = path.join(tmp, 'app'); fs.cpSync(root + 'app', app, { recursive: true });
  const js = path.join(app, 'js/app.js'), src = fs.readFileSync(js, 'utf8'), mini = src.replace(/VERSION = '(3[\d.]+)'/, 'VERSION="$1"'); assert.notEqual(mini, src); fs.writeFileSync(js, mini); // Schreibweise nach dem Minifizieren im Workflow
  const r = spawnSync('python3', [root + 'prototype/deploy_prod.py', app], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); const rd = f => fs.readFileSync(path.join(app, f), 'utf8');
  for (const f of ['index.html', 'tesla/index.html']) { const h = rd(f), dir = f === 'index.html' ? app : path.join(app, 'tesla', '..'); assert.ok(h.includes(`data-release="${V}"`), f); assert.match(h, /cc-data" content=""/); assert.ok(!/noindex|Praxistest|Testversion|prototype/i.test(h), f); assert.equal(/<base href="\.\.\/">/.test(h), f !== 'index.html'); assert.equal(/data-ui="tesla"/.test(h), f !== 'index.html'); for (const [, u] of h.matchAll(/(?:src|<link[^>]*href)="([^"#:]+)"/g)) assert.ok(fs.existsSync(path.join(dir, u)), `${f}: ${u}`); }
  assert.match(rd('js/config.js'), /cc2\./); const shell = rd('sw.js').match(/const SHELL = \[(.*?)\]/s)[1].match(/'[^']+'/g).map(x => x.slice(1, -1));
  for (const u of shell.filter(x => !/^data\//.test(x))) assert.ok(fs.existsSync(path.join(app, u)), u); for (const f of fs.readdirSync(path.join(app, 'js'))) assert.ok(shell.includes('js/' + f), 'fehlt in der Hülle: ' + f);
  fs.rmSync(tmp, { recursive: true, force: true });
});
