// Praxisfehler: Das Banner nannte 3.9.1, „Mehr“ 3.9.2, der Seitentitel 3.8.0 – drei von Hand gepflegte Stellen. Die Nummer steht nur noch in app/js/app.js; angezeigte Texte lesen sie aus dem laufenden Programm.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const read = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'), V = read('app/js/app.js').match(/export const VERSION = '([\d.]+)'/)[1];
const code = s => s.replace(/(^|[\s;,{}()])\/\/[^\n]*/g, '$1').replace(/\/\*[\s\S]*?\*\//g, ''); // ohne Kommentare
test('keine feste Versionsnummer in angezeigten Texten der Oberfläche', () => {
  for (const f of ['prototype/cockpit.js', 'prototype/journey.js', 'prototype/profile30.js', 'prototype/build.py', 'app/index.html', 'app/tesla/index.html']) { const hit = code(read(f)).match(/\b3\.\d{1,2}\.\d{1,2}\b/g); assert.equal(hit, null, `${f}: ${hit}`); }
});
test('erzeugte Startseite und Gerätespeicher tragen die Programmversion', () => {
  assert.match(read('prototype/index.html'), new RegExp(`<title>ChargeCompare ${V.replaceAll('.', '\\.')} – Praxistest</title>`)); assert.match(read('app/sw.js'), new RegExp(`cc2-shell-v${V.replaceAll('.', '\\.')}'`));
});
test('Qwello: letzter bekannter Stand nur für eigene Stationen ohne Preis, höchstens 60 Tage, nie als bestätigter Preis', async () => {
  const { lastQwello, afirAddrKey, offersFor, normTile } = await import('../app/js/data.js');
  const a = 'Beispielring 7, 90402 Musterstadt', q = { meta: { generated: '2026-12-25T06:00:00Z' }, map: new Map([[afirAddrKey(a), { p: [{ t: 'kwh', v: 0.59 }], vq: 'incl', q: 'qwello' }]]) };
  const mk = r => ({ i: 'qwello:1', s: 'qwello', o: 'Qwello Germany', a, la: 49.45, lo: 11.07, cc: 'DE', g: [{ n: 2, c: 'ac', kw: 22 }], ...(r ? { r } : {}) });
  const now = new Date('2026-12-31T21:00:00Z'), leer = mk(), hat = mk([{ p: [{ t: 'kwh', v: 0.49 }] }]), fremd = { ...mk(), a: 'Beispielring 9, 90402 Musterstadt' };
  assert.equal(lastQwello([leer, hat, fremd], q, now), 1); assert.equal(hat.r[0].p[0].v, 0.49); assert.ok(!fremd.r);
  assert.equal(lastQwello([mk()], q, new Date('2027-03-01T00:00:00Z')), 0);
  const o = offersFor({ ...normTile(leer, 'afir'), gen: '2026-12-31T20:00:00Z' }, { date: now, now, filters: { current: 'any', minKw: 0, connector: 'any' }, research: [], profile: {} }).all.find(o => o.kind === 'adhoc');
  assert.equal(o.status, 'VERALTET'); assert.equal(o.fetched, q.meta.generated); assert.equal(o.last, 'Qwello');
});
test('Mitgelieferter Qwello-Stand: gültige Preise, Stand angegeben, in der Testversion enthalten', () => {
  const d = JSON.parse(fs.readFileSync(new URL('../app/data/qwello/bestand.json', import.meta.url), 'utf8'));
  assert.ok(d.entries.length > 500 && !Number.isNaN(+new Date(d.generated)));
  assert.ok(d.entries.every(e => e.k.split('|').length === 3 && e.r.p.some(p => p.t === 'kwh' && p.v > 0.1 && p.v < 1.5)));
  assert.match(fs.readFileSync(new URL('../prototype/deploy_tech.py', import.meta.url), 'utf8'), /'qwello' \/ 'bestand\.json'/);
});
