// 2.25: Zugang (privat/ungeklärt), AC/DC-Auswahl (Mindestleistung nur DC), Suchvollständigkeit (Stromart in Dubletten-/Abdeckungslogik)
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs';
import { accessClass } from '../app/js/tariff.js';
import { curDisjoint, ocmDuplicate, osmSupplements } from '../app/js/sites.js';
import { matchingGroups } from '../app/js/data.js';
const G = (cur, kw = null, n = 2) => ({ cur, kw, n, conn: cur === 'dc' ? ['ccs'] : ['type2'], r: [] });
const S = (o) => ({ lat: 49.45, lon: 11.08, op: 'N-ERGIE', name: 'x', addr: '', groups: [G('ac', 22)], ...o });

test('Zugang: privat/betriebsintern/ungeklärt werden nie als öffentlich eingestuft', () => {
  assert.equal(accessClass(S({ src: 'ocm', usage: 'Private - For Staff, Visitors or Customers' })).cls, 'private');
  assert.equal(accessClass(S({ src: 'ocm', usage: 'Privately Owned - Notice Required' })).cls, 'private');
  assert.equal(accessClass(S({ src: 'ocm', usage: null })).cls, 'unknown');
  assert.equal(accessClass(S({ src: 'ocm', usage: 'Unknown' })).cls, 'unknown');
  assert.equal(accessClass(S({ src: 'osm', osm: { how: 'self', x: {} } })).cls, 'unknown');
  assert.equal(accessClass(S({ src: 'osm', osm: { how: 'self', x: { a: 'yes' } } })).cls, 'public');
  assert.equal(accessClass(S({ src: 'osm', osm: { how: 'self', x: { a: 'permit' } } })).kind, 'permit');
  assert.equal(accessClass(S({ src: 'osm', osm: { how: 'self', x: { a: 'customers' } } })).kind, 'customers');
  assert.equal(accessClass(S({ src: 'afir' })).cls, 'public');
  assert.equal(accessClass(S({ src: 'kwi', isTesla: true })).cls, 'public');
});
test('App: private/Genehmigung ausgeschlossen, ungeklärter Zugang nie empfehlbar, Kundenparkplatz nur mit Freigabe', () => {
  const app = fs.readFileSync(new URL('../app/js/app.js', import.meta.url), 'utf8');
  assert.match(app, /acc\.cls === 'private' \|\| \(acc\.cls === 'restricted' && acc\.kind === 'permit'\)\) \{ FO\.priv\+\+; return null; \}/);
  assert.match(app, /const restricted = acc\.cls === 'unknown' \|\|/);
  assert.match(app, /'2\.25\.0'/);
});
test('AC/DC: AC nur AC, DC nur DC, Alle beides; Mindestleistung gilt nur für DC', () => {
  const st = { groups: [G('ac', 11), G('dc', 22), G('dc', 150)] };
  const f = (current, minKw) => matchingGroups(st, { current, minKw, ccsOnly: true }).map(g => g.cur + g.kw);
  assert.deepEqual(f('ac', 0), ['ac11']);
  assert.deepEqual(f('dc', 50), ['dc150']);
  assert.deepEqual(f('dc', 0), ['dc22', 'dc150']);
  assert.deepEqual(f('any', 0), ['ac11', 'dc22', 'dc150']);
  assert.deepEqual(f('any', 50), ['ac11', 'dc150'], 'AC bleibt in „Alle“ trotz DC-Mindestleistung, 22-kW-DC fällt weg');
  assert.deepEqual(matchingGroups({ groups: [G('ac', 11)] }, { current: 'dc', minKw: 0, ccsOnly: true }), []);
});
test('Quell-Auswahl identisch in Standard- und Tesla-Ansicht: AC | DC | Alle', () => {
  for (const p of ['../app/index.html', '../app/tesla/index.html']) {
    const h = fs.readFileSync(new URL(p, import.meta.url), 'utf8');
    assert.match(h, /<option value="ac">AC<\/option><option value="dc">DC<\/option><option value="any">Alle<\/option>/);
    assert.match(h, /id="tAc"[^>]*>AC</); assert.match(h, /id="tDc"[^>]*>DC</); assert.match(h, /id="tAll"[^>]*>Alle</);
  }
});
test('Suchvollständigkeit: AC-Station neben DC-Station ist keine Dublette', () => {
  const dcHub = S({ groups: [G('dc', 150)], lat: 49.45, lon: 11.08 });
  const acPost = S({ groups: [G('ac', 22)], lat: 49.45003, lon: 11.08 }); // ≈ 3 m, gleicher Betreiber
  assert.ok(curDisjoint(acPost, dcHub));
  assert.ok(!ocmDuplicate(acPost, [dcHub]), 'AC-Säule darf nicht von DC-Hub verdeckt werden');
  assert.ok(ocmDuplicate(S({ groups: [G('ac', 22)], lat: 49.45003 }), [S({ groups: [G('ac', 11)] })]), 'gleiche Stromart bleibt Dublette');
  assert.ok(ocmDuplicate(S({ groups: [G('unk')], lat: 49.45003 }), [dcHub]), 'unbekannte Stromart bleibt vorsichtig Dublette');
});
test('Suchvollständigkeit: OSM-AC-Punkt wird ergänzt, auch ohne Betreiber und neben reiner DC-Station', () => {
  const tiles = new Map([['k', { c: [
    [49.4500, 11.0800, '', '', 2, '', '', { s: 2 }],            // AC, ohne Betreiber/Marke, neben DC-Hub
    [49.4600, 11.1000, '', '', 2, '', '', { s: 2 }],            // AC, ohne Betreiber, frei stehend
    [49.4700, 11.1100, '', 'Stadtwerke', 2, '', '', { s: 2, a: 'private' }], // privat -> nie
    [49.4800, 11.1200, 'Ladestation für E-Bike', '', null, '', '', {}], // ohne Steckerangabe/Betreiber -> weiterhin nicht
  ], a: [] }]]);
  const hub = S({ groups: [G('dc', 150)], lat: 49.45003, lon: 11.0800, src: 'afir' });
  const out = osmSupplements([hub], tiles, ['k']);
  assert.equal(out.length, 2);
  assert.ok(out.every(s => s.groups[0].cur === 'ac' && s.name === 'Ladepunkt (Betreiber unbekannt)'));
  const cov = osmSupplements([S({ groups: [G('ac', 22)], lat: 49.45003, lon: 11.0800 })], tiles, ['k']);
  assert.equal(cov.length, 1, 'AC-Station am selben Ort deckt den AC-Punkt ab');
});
