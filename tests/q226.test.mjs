// 2.26 Globale Datenqualitäts-Firewall – Regressionstests (CLAUDE.md „Datenqualitäts-Firewall“).
// Nürnberger Praxisbefunde werden nur über allgemeine Regeln geprüft: reale OSM-Punkte aus den Nürnberger Kacheln laufen durch dieselbe Regel wie alle anderen.
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs';
import { accessClass, accessShown } from '../app/js/tariff.js';
import { priceSanity, PRICE_LIMITS, RANKABLE, STATUS, recommend, CAR_DEFAULTS } from '../app/js/core.js';
const ST = o => ({ name: 'x', groups: [{ cur: 'ac', kw: 22 }], ...o });
const shown = (st, cust = false) => accessShown(accessClass(st), cust);
const osm = (a, extra = {}) => ST({ src: 'osm', osm: { how: 'self', x: { a, ...extra } } });

test('Regel 2/3: nur nachweislich öffentliche Ladepunkte; privat, Mitarbeiter, Flotte, ungeklärt, widersprüchlich entfallen', () => {
  assert.ok(shown(ST({ src: 'afir', reg: { k: 'reg', by: 'op' } }))); assert.ok(!shown(ST({ src: 'afir' })), '3.5: AFIR-Meldung ohne Registerbeleg');
  assert.ok(shown(ST({ src: 'ocm', usage: 'Public - Pay At Location' })));
  assert.ok(shown(osm('yes')) && shown(osm('permissive')));
  for (const a of ['private', 'no', 'employees', 'staff', 'residents', 'permit', 'delivery']) assert.ok(!shown(osm(a)), a);
  assert.ok(!shown(ST({ src: 'ocm', usage: null })), 'OCM ohne Nutzungsangabe');
  assert.ok(!shown(ST({ src: 'ocm', usage: 'Unknown' })));
  assert.ok(!shown(osm('')), 'OSM ohne access-Tag = ungeklärt');
  assert.ok(!shown(ST({ src: 'ocm', usage: 'Private - For Staff, Visitors or Customers' })));
  for (const n of ['Mitarbeiterparkplatz Werk 2', 'Fuhrpark Ladepunkt', 'Flottenladepunkt', 'Firmenfahrzeuge Lader', 'Employee charging', 'Staff only', 'Privatparkplatz', 'nur für Mieter'])
    assert.ok(!shown(ST({ src: 'ocm', usage: 'Public', name: n })) && !shown(ST({ src: 'afir', name: n })), n);
  assert.ok(shown(ST({ src: 'afir', name: 'Staffelstein Marktplatz', reg: { k: 'reg', by: 'op' } })), 'kein Teilwort-Treffer (Staffel…)');
});
test('Regel 4: AFIR-Meldung allein übersteuert keine widersprüchliche Zugangsinformation', () => {
  const c = accessClass({ ...ST({ src: 'afir' }), osm: { how: 'op', x: { a: 'private' } } });
  assert.equal(c.cls, 'conflict'); assert.ok(!accessShown(c, true));
  const c2 = accessClass({ ...ST({ src: 'afir' }), osm: { how: 'op', x: { a: 'customers' } } });
  assert.equal(c2.cls, 'conflict'); assert.ok(!accessShown(c2, true), 'auch mit Kundenfreigabe: widersprüchlich bleibt draußen');
  assert.ok(!shown(ST({ src: 'afir', name: 'Betriebshof Mitarbeiter' })));
});
test('Regel 5: Kommunal, Supermarkt, Parkhaus, kleine Betreiber – ohne Betreiber-Whitelist', () => {
  for (const op of ['Stadtwerke Kleinstadt', 'Lidl', 'Parkhaus Mitte GmbH', 'Dorfladen eG', 'Beliebiger Betreiber'])
    assert.ok(shown(ST({ src: 'ocm', usage: 'Public - Membership Required', op, name: op })), op);
  const markt = { ...osm('customers'), siteKind: 'Supermarkt' }; assert.ok(shown(markt, true) && !shown(markt, false) && !shown(osm('customers'), true), 'Kundenparkplatz nur mit Freigabe, gekennzeichnet');
  const code = fs.readFileSync(new URL('../app/js/tariff.js', import.meta.url), 'utf8');
  assert.doesNotMatch(code.slice(code.indexOf('export function accessClass')).replace(/\/\/.*$/gm, ''), /ionity|tesla|enbw|aral|shell/i, 'Zugangsregel kennt keine Anbieternamen');
});
test('Regel 7: Preisplausibilität (Einheit, Währung, Tarifbestandteile)', () => {
  const o = (energy, x = {}) => ({ kind: 'adhoc', energy, currency: 'EUR', status: STATUS.OK, ...x });
  assert.equal(priceSanity(o(0.59)), null); assert.equal(priceSanity(o(0)), null); assert.equal(priceSanity(o(1.19)), null);
  assert.equal(priceSanity(o(0.59, { minute: { v: 0.1 }, session: 1 })), null);
  for (const bad of [o(59), o(5.9), o(2.6), o(1.45), o(0.0059), o(-0.3), o(NaN), o(0.59, { minute: { v: 3 } }), o(0.59, { session: 99 }), o(0.5, { energyHi: 1.9 }), o(0.5, { currency: 'CHF' })])
    assert.ok(priceSanity(bad), JSON.stringify(bad));
  assert.equal(priceSanity(o(0.5, { currency: 'CHF', energyOrig: 0.45 })), null, 'umgerechnet ist zulässig');
  assert.equal(priceSanity(o(9, { userEntry: true })), null, 'eigene Ablesung wird nicht überstimmt');
  assert.ok(PRICE_LIMITS.energyMax <= 1.5);
  const src = fs.readFileSync(new URL('../app/js/data.js', import.meta.url), 'utf8');
  assert.match(src, /const bad = priceSanity\(o\); if \(bad\) \{ o\.sanity = bad; o\.status = STATUS\.UNK;/);
  assert.ok(!RANKABLE(STATUS.UNK), 'auffälliger Preis wird nie bewertet/empfohlen');
});
test('Regel 7: auffälliger Preis wird nicht empfohlen', () => {
  const mk = (id, price, status) => ({ st: { id, name: id, op: id, lat: 49, lon: 11, maxKw: 50 }, cur: 'dc', detourKm: 2, dist: 1, offer: { energy: price, status, kind: 'adhoc' }, offers: [], cost: { total: price * 40, minutes: 30, energyOnly: 0 }, payOk: true, useOk: true, avail: { kind: 'unk' } });
  const good = mk('gut', 0.6, STATUS.OK), bad = mk('auff', 0.02, STATUS.UNK);
  const r = recommend([bad, good], { mode: 'place', routeKm: null, car: { ...CAR_DEFAULTS } });
  assert.ok(r.length && r.every(x => x.c.st.id !== 'auff'));
});
test('Regel 8: eine einzige Zugangs-/Preisentscheidung für Karte, Liste, Detail, Empfehlung', () => {
  const app = fs.readFileSync(new URL('../app/js/app.js', import.meta.url), 'utf8');
  assert.equal((app.match(/accessClass\(/g) || []).length, 1, 'Zugang wird nur in candidate() bewertet – alle Ansichten nutzen dessen Ergebnis');
  assert.equal((app.match(/accessShown\(/g) || []).length, 1);
  assert.match(app, /const restricted = false;/);
});
test('Regel 9: keine lokalen Sonderregeln oder adressbezogenen Ausnahmen im Programmcode', () => {
  for (const f of fs.readdirSync(new URL('../app/js/', import.meta.url)).filter(f => f.endsWith('.js') && f !== 'places.js')) {
    const t = fs.readFileSync(new URL('../app/js/' + f, import.meta.url), 'utf8');
    assert.doesNotMatch(t, /Sigmundstr|Nürnberg|Fürth|Erlangen|Hauptmarkt/i, f);
  }
  const g = fs.readFileSync(new URL('../CLAUDE.md', import.meta.url), 'utf8');
  assert.match(g, /Datenqualitäts-Firewall/);
});
test('Nürnberger Praxisbefund: reale nicht öffentliche OSM-Punkte (Firmen-/Privatlader, ohne Zugangsangabe) werden durch die allgemeine Regel ausgeschlossen', () => {
  const fx = JSON.parse(fs.readFileSync(new URL('./fixtures/nbg-osm-nonpublic.json', import.meta.url), 'utf8')).punkte;
  let closed = 0;
  for (const [lat, lon, name, op, , , , x] of fx) {
    if (x.a) closed++;
    assert.ok(!shown(ST({ src: 'osm', name, osm: { how: 'self', x, name } })), `${op || name} ${lat},${lon}`);
    assert.ok(!shown({ ...ST({ src: 'afir', name }), osm: { how: 'op', x, name } }) || !x.a, 'AFIR-Meldung am selben Ort übersteuert die OSM-Einschränkung nicht');
  }
  assert.ok(fx.length >= 8 && closed >= 3, `Fixture: ${fx.length} Punkte, ${closed} mit Einschränkung`);
});
