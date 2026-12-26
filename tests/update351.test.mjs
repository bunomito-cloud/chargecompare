// 3.5.1 Versionswächter. Praxisfehler 25.12.2026: Eine offene App rechnete nach der Auslieferung mit dem alten Programm weiter und empfahl weiter Firmenlader. Ablauf im Browser: tests/update351-e2e.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
globalThis.localStorage ??= { getItem: () => null, setItem() { } };
const { compare, mixed, complete, nextTry, MAX_TRIES, TRY_MS, live, BUILD } = await import('../app/js/build.js'), root = new URL('..', import.meta.url).pathname, A = 'a'.repeat(40), B = 'b'.repeat(40);
const { openOnly } = await import('../app/js/tariff.js');
const src = f => fs.readFileSync(root + f, 'utf8');
test('Vergleich: nur ein eindeutig anderer Stand gilt als veraltet, Ausfall und Unlesbares nie', () => {
  assert.equal(compare(A, { commit: B }), 'old'); assert.equal(compare(A, { commit: A }), 'ok');
  for (const r of [null, undefined, {}, { commit: '' }, { commit: 5 }, { commit: '<html>' }]) assert.equal(compare(A, r), 'unknown');
  assert.equal(live(BUILD), false, 'im Quelltext steht nur der Platzhalter'); assert.equal(compare(BUILD, { commit: B }), 'unknown');
});
test('Keine Endlosschleife: höchstens zwei Neuladungen je Zielstand, neuer Stand oder Zeitablauf zählt neu', () => {
  let t = null, n = 0; while ((t = nextTry(t, B, 1000 + n)) && n < 9) n++; assert.equal(n, MAX_TRIES);
  const full = { to: B, n: MAX_TRIES, at: 0 }; assert.equal(nextTry(full, B, 1), null); assert.equal(nextTry(full, A, 1).n, 1); assert.equal(nextTry(full, B, TRY_MS).n, 1);
});
test('App fragt vor der Suche, bei Rückkehr und beim Start; Neubewertung entfernt unzulässige Stationen; Sammelpunkt prüft den Zugang', () => {
  const s = src('app/js/app.js'); assert.match(s, /if \(await outdated\(2500\)\) return;/); assert.match(s, /visibilitychange', \(\) => \{ if \(!document\.hidden\) \{ outdated\(/); assert.match(s, /resume\([^;]*\); geoReturn\(\); outdated\(\);/);
  assert.ok(!/Object\.assign\(x, candidate\(x\.st, c, x\.detourKm, \{ (dist|kmAlong)/.test(s), 'candidate() = null darf die Station nicht stehen lassen'); assert.match(s, /res\.base = openOnly\(res\.base, [^)]*\); res\.cands = openOnly\(res\.cands, /);
  const c = (op, reg) => ({ st: { src: 'afir', op, name: op, cc: 'DE', groups: [], reg } }), l = [c('Techem Energy Services GmbH', { k: 'none' }), c('SKF', { k: 'none' }), c('Netz', { k: 'net', net: true })]; assert.deepEqual(openOnly(l, false).map(x => x.st.op), ['Netz']);
});
test('Gemischte Auslieferung: Programm aus zwei Fassungen gilt als veraltet; neu geladen wird erst, wenn jede Prüfsumme stimmt', async () => {
  assert.equal(mixed(A, [A, A]), false); assert.equal(mixed(A, [A, B]), true); assert.equal(mixed(BUILD, [A]), false); assert.equal(mixed(A, undefined), false);
  const sha = x => createHash('sha256').update(x).digest('hex'), real = globalThis.fetch; let body = 'neu', best = { commit: B, files: { 'js/a.js': sha('neu') } }, code = 200;
  globalThis.fetch = async u => String(u).includes('bestand.json') ? new Response(code === 200 ? JSON.stringify(best) : '', { status: code }) : new Response(body);
  try { assert.equal(await complete(B, 'https://x.test/'), true); body = 'alt'; assert.equal(await complete(B, 'https://x.test/'), false); body = 'neu'; assert.equal(await complete(A, 'https://x.test/'), false, 'Bestand gehört zu anderem Stand'); code = 404; assert.equal(await complete(B, 'https://x.test/'), true); code = 500; assert.equal(await complete(B, 'https://x.test/'), false); } finally { globalThis.fetch = real; }
  for (const f of ['app/index.html', 'app/tesla/index.html', 'prototype/index.html']) { const h = src(f); assert.ok(h.indexOf('<script src="js/boot.js">') > 0 && h.indexOf('js/boot.js') < h.indexOf('type="module"'), f + ': Startschutz vor dem Programm'); assert.ok(!/<script>/.test(h), f + ': Skripte im HTML sperrt die Sicherheitsrichtlinie'); }
});
test('Auslieferung: Kennung im Programm; Service Worker liefert build.json nie aus dem Speicher und lädt Seiten ohne Wächter neu', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'upd351-')), app = path.join(tmp, 'app'), rd = f => fs.readFileSync(path.join(app, f), 'utf8'); fs.cpSync(root + 'app', app, { recursive: true });
  const T = 'techtest-1234567890', r = spawnSync('python3', [root + 'prototype/deploy_tech.py', app, T], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr);
  const head = spawnSync('git', ['-C', root, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout.trim(); if (/^[0-9a-f]{40}$/.test(head)) assert.match(rd(T + '/js/build.js'), new RegExp(`BUILD = '${head}'`));
  const sums = d => { const j = JSON.parse(rd(d + 'bestand.json')); assert.ok(Object.keys(j.files).length > 30); for (const [f, h] of Object.entries(j.files)) { const b = rd(d + f); assert.equal(createHash('sha256').update(b).digest('hex'), h, f); if (f.endsWith('.js')) assert.ok(b.includes(`push('${j.commit}')`), f); } for (const f of ['js/app.js', 'js/tariff.js', 'js/access.js', 'cockpit/cockpit.js']) assert.ok(j.files[f], f); };
  sums(T + '/'); assert.match(rd('js/build.js'), /__CC_BUILD__/); fs.rmSync(path.join(app, T), { recursive: true });
  const prod = () => { const p = spawnSync('python3', [root + 'prototype/deploy_prod.py', app], { encoding: 'utf8' }); assert.equal(p.status, 0, p.stderr); return JSON.parse(rd('build.json')).commit; };
  const one = prod(); assert.ok(live(one)); assert.ok(rd('js/build.js').includes(`'${one}'`)); sums('');
  fs.cpSync(root + 'app', app, { recursive: true }); assert.equal(prod(), one, 'gleiches Programm, gleiche Kennung: Datenläufe laden niemanden neu');
  fs.cpSync(root + 'app', app, { recursive: true }); fs.appendFileSync(path.join(app, 'js/core.js'), '\n// geändert\n'); assert.notEqual(prod(), one);
  for (const f of ['app/sw.js', 'prototype/deploy_tech.py']) { const s = src(f); assert.match(s, /\(build\|bestand\)\\+\.json\$\/\.test\(u\.pathname\)\) return;/); assert.match(s, /c\.navigate\(c\.url\)/); assert.ok(!/\.then\(heal\)/.test(s), 'nicht in waitUntil: Aktivierung und Navigation würden aufeinander warten'); }
  fs.rmSync(tmp, { recursive: true, force: true });
});
