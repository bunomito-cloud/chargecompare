// 3.9.1: Stationssuche – Zugang in Ländern ohne amtliches Verzeichnis, mehrdeutige Ortsnamen, nichts verschwindet ohne Hinweis. Alle Betreiber und Standorte erfunden.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { attachNets, osmNet, netKey, hash, BIKE, freeOfRegister } from '../app/js/access.js';
import { accessClass, accessShown } from '../app/js/tariff.js';
import { listedOnly, recommend } from '../app/js/core.js';
import { prep, likelyCountry } from '../app/js/region.js';
import { buildIndex, named, doubtful, typedPlace, suggest } from '../app/js/places.js';
import { osmSupplements, attachOSM } from '../app/js/sites.js';
import { unsureGroups, matchingGroups } from '../app/js/data.js';
import { networks, nameKey, RULE } from '../pipeline/build_osmnets.mjs';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), geo = prep(JSON.parse(read('app/data/geo/regions.json')));
const AT = { lat: 47.0707, lon: 15.4395 }, DE = { lat: 49.4521, lon: 11.0767 }, OPS = { [hash(netKey('Musterwerke AG'))]: 'net', [hash(netKey('Schnellnetz GmbH'))]: 'dc' };
const st = (op, pos = AT, o = {}) => ({ id: 'osm:1', src: 'osm', op, name: op, ...pos, groups: [{ cur: o.cur || 'dc', kw: o.kw ?? 150, n: 2 }], osm: { how: 'op', kind: o.kind || '', name: o.name || '', x: { ...(o.a ? { a: o.a } : {}) } }, ...(o.usage ? { usage: o.usage } : {}) });
const cls = (s, g = geo) => { attachNets([s], g, OPS); return accessClass(s); };

test('Land ohne amtliches Verzeichnis: Station eines nachweislich öffentlichen Ladenetzes wird gezeigt, auch ohne Zugangsangabe', () => {
  const a = cls(st('Musterwerke AG')); assert.equal(a.cls, 'public'); assert.equal(a.level, 'onet'); assert.ok(accessShown(a, false)); assert.match(a.text + a.note, /nicht einzeln angegeben/);
  assert.equal(cls(st('Unbekannte Firma GmbH')).cls, 'unknown', 'Betreiber ohne Nachweis bleibt ungeklärt');
  assert.equal(cls(st('Schnellnetz GmbH')).cls, 'public'); assert.equal(cls(st('Schnellnetz GmbH', AT, { cur: 'ac', kw: 11 })).cls, 'unknown', 'nur Schnelllader nachgewiesen');
  assert.equal(cls(st('', AT, { kind: 'Rastplatz' })).cls, 'public', 'Rastanlage'); assert.equal(cls(st('', AT, { kind: 'Supermarkt' })).cls, 'unknown');
});
test('Die Angabe am Standort geht immer vor; Betriebsgelände und Firmen bleiben ausgeblendet', () => {
  for (const a of ['private', 'no', 'customers', 'permit', 'employees', 'residents']) assert.ok(!accessShown(cls(st('Musterwerke AG', AT, { a })), false), a);
  assert.equal(cls(st('Musterwerke AG', AT, { a: 'yes' })).level, 'dir'); assert.ok(!accessShown(cls(st('Musterwerke AG', AT, { usage: 'Private - Restricted Access' })), true));
  for (const o of [{ kind: 'Hotel' }, { name: 'Mitarbeiterparkplatz' }, { name: 'Firmenparkplatz Beispielbau' }]) { const a = cls(st('Musterwerke AG', AT, o)); assert.ok(!accessShown(a, true), JSON.stringify(o) + a.text); }
});
test('Deutschland, Niederlande, Schweiz, Frankreich: dort zählt weiter allein das amtliche Verzeichnis', () => {
  for (const p of [DE, { lat: 52.09, lon: 5.12 }, { lat: 46.95, lon: 7.44 }, { lat: 47.32, lon: 5.04 }]) { const s = st('Musterwerke AG', p); assert.equal(cls(s).cls, 'unknown', JSON.stringify(p)); assert.equal(s.onet, undefined); }
  assert.equal(likelyCountry(geo, AT), 'AT'); assert.equal(likelyCountry(geo, DE), 'DE');
});
test('Ländergrenzen nicht ladbar: ungeklärt und als offen gezählt, nicht still übergangen', () => { const l = [st('Musterwerke AG'), st('Unbekannte Firma GmbH')]; assert.equal(attachNets(l, null, OPS), 1); assert.equal(accessClass(l[0]).cls, 'unknown'); });
test('Ladenetz ist nur, wer an vielen Orten fast durchgehend öffentlich gekennzeichnet ist', () => {
  const rows = (op, n, a, off = 0, x = {}) => Array.from({ length: n }, (_, i) => [47.2 + i * .06, 14.6 + off, '', op, 2, '', '', { a, dc: 1, kw: 100, ...x }]), k = (...r) => { const { ops } = networks(r.flat(), geo); return ops[hash(netKey('Musterwerke AG'))]; };
  assert.equal(k(rows('Musterwerke AG', 12, 'yes')), 'net'); assert.equal(k(rows('Musterwerke AG', 4, 'yes')), undefined, 'zu wenige Standorte');
  assert.equal(k(rows('Musterwerke AG', 12, 'yes'), rows('Musterwerke AG', 4, 'private', .3)), undefined, 'ein Viertel nicht öffentlich'); assert.equal(k(rows('Musterwerke AG', 40, 'yes').map(r => [47.2, 14.6, ...r.slice(2)])), undefined, 'viele Säulen an einem Ort sind ein Standort');
  assert.equal(k(rows('Musterwerke AG', 12, 'yes').map(r => [49.4 + (r[0] - 47.2) / 4, 11.0, ...r.slice(2)])), undefined, 'Angaben aus Ländern mit Verzeichnis zählen nicht'); assert.equal(k(rows('Musterwerke AG', 12, undefined)), undefined, 'ohne Angaben kein Nachweis');
  assert.ok(RULE.share >= .9 && RULE.open >= .8 && RULE.min >= 8);
});
// Befunde der unabhängigen Gegenprüfung (31.12.2026)
test('Betreiber zählt nur in genau erfasster Schreibweise: ein Orts- oder Gattungswort macht keinen Fremden zum öffentlichen Netz', () => {
  const rows = (op, n, a, off = 0) => Array.from({ length: n }, (_, i) => [47.2 + i * .06, 14.6 + off, '', op, 2, '', '', { a, dc: 1, kw: 100 }]), places = new Set(['musterstadt']), { ops } = networks([...rows('Musterstadt AG', 12, 'yes'), ...rows('Musterstadt Energie', 12, 'yes'), ...rows('Musterwerke AG', 12, 'yes'), ...rows('Musterwerke', 1, ''), ...rows('MUSTERWERKE Ladestation', 1, '')], geo, {}, { places }), ok = op => !!ops[hash(netKey(op))];
  assert.ok(ok('Musterstadt AG') && ok('Musterwerke AG') && ok('Musterwerke') && ok('Musterwerke Ladestation'), 'erfasste Schreibweisen desselben Betreibers gehören zusammen');
  for (const op of ['Musterstadt', 'Stadt Musterstadt', 'TU Musterstadt', 'AK Musterstadt', 'Elektrotechnik Musterstadt', 'Musterwerke Immobilien', 'Energie', 'AG', '']) assert.ok(!ok(op), op || '(leer)');
  assert.equal(nameKey('Linz AG', new Set(['linz'])), '=ag+linz'); assert.equal(nameKey('Energie GmbH'), '=energie+gmbh'); assert.equal(nameKey('Beispielnetz GmbH & Co KG'), 'beispielnetz');
});
test('Betriebs-, Büro- und Hotelgelände bleibt auch bei einem öffentlichen Ladenetz ausgeblendet; Wörter des Betreibernamens und öffentliche Orte zählen nicht', () => {
  for (const name of ['Sporthotel Beispiel', 'Landgasthof Post', 'Kirchenwirt', 'Bürogebäude Nord', 'Betriebsparkplatz', 'Personalgarage', 'Beispielbau AG', 'Beispielbau e.U.', 'Riservato al personale', 'Uffici Beispiel', 'Werk 2', 'Logistikzentrum Süd', 'Firmenzentrale', 'Mieterparkplatz', 'P2 Besucher Parkplatz', 'Reserviert Außendienst', 'Bediensteten-Parkplatz', 'Parkplatz Mitarbeitende', 'Lehrerparkplatz', 'Beispiel Zentrale', 'Beispiel Werke', 'Beispiel SE', 'Wohnhausanlage Beispiel', 'Residenzen am Park', 'Condominio Rossi', 'Hauptsitz Beispiel', 'Verwaltung Beispiel', 'Beispielbau eU', 'Parcheggio Ospiti', 'Musterwerke Textil GmbH']) { const s = st('Musterwerke AG', AT, { name }); s.name = name; const a = cls(s); assert.ok(!accessShown(a, true), name + ': ' + a.text); }
  for (const name of ['Raststation Beispiel', 'Lagerhaus Beispiel', 'P+R Beispielstraße', 'Parkhaus Zentrum', 'Marktplatz', 'Piazza Garibaldi', 'Parcheggio di Beispiel Centrale', 'Musterwerke AG Hypercharger', 'Einkaufszentrum Nord', 'Lagerstraße 5', 'Feuerwehrplatz', 'Parkhaus 1. OG', 'Wohnmobilstellplatz', 'Musterwerke AG Ladepark',  'Kraftwerk Beispiel', 'E-Werk Beispiel', 'Canicatti (AG)']) { const s = st('Musterwerke AG', AT, { name }); s.name = name; assert.equal(cls(s).level, 'onet', name); }
  const own = st('Musterbetriebe AG'); attachNets([own], geo, { [hash(netKey('Musterbetriebe AG'))]: 'net' }); assert.equal(accessClass(own).level, 'onet');
});
test('Gemeinsames Ortswort macht eine fremde Firma nicht zum Betreiber', () => {
  const ops = Object.fromEntries(['Musterstadt AG', 'Musterstadt Energie', 'e-laden Musterland GmbH'].map(o => [hash(netKey(o)), 'net'])), lv = (op, name) => { const s = st(op, AT, { name }); s.name = name; attachNets([s], geo, ops); return accessClass(s).level; };
  for (const [o, n] of [['Musterstadt AG', 'Musterstadt Textil GmbH'], ['Musterstadt AG', 'Musterstadt Textil AG'], ['Musterstadt Energie', 'Flughafen Musterstadt AG'], ['e-laden Musterland GmbH', 'Musterland Kliniken GmbH']]) assert.equal(lv(o, n), undefined, o + ' / ' + n);
  for (const [o, n] of [['Musterstadt AG', 'Musterstadt AG'], ['Musterstadt AG', 'Musterstadt AG Ladepark Nord'], ['Musterstadt Energie', 'Musterstadt Energie GmbH & Co KG'], ['e-laden Musterland GmbH', 'e-laden Musterland GmbH']]) assert.equal(lv(o, n), 'onet', o + ' / ' + n);
});
test('Einschränkung daneben gilt auch für Stationen aus anderen Verzeichnissen; ohne OpenStreetMap ist der Zugang nicht prüfbar', () => {
  const ocm = () => ({ ...st('Musterwerke AG'), id: 'ocm:1', src: 'ocm', osm: undefined }), row = (m, a, op) => [+(AT.lat + m / 111320).toFixed(6), AT.lon, '', op, 2, '', '', { dc: 1, kw: 100, ...(a ? { a } : {}) }], run = (rows, ok = true) => { const s = ocm(); attachOSM([s], new Map([['188_61', rows]]), ok); attachNets([s], geo, OPS); return accessClass(s); };
  assert.equal(run([]).level, 'onet'); assert.equal(run([row(5, '', 'Musterwerke AG')]).level, 'onet');
  for (const a of ['private', 'customers', 'employees']) { assert.ok(!accessShown(run([row(5, a, '')]), false), a); assert.ok(!accessShown(run([row(3, '', 'Musterwerke AG'), row(20, a, 'Musterwerke')]), false), a + ' zweite Säule'); }
  assert.equal(run([row(20, 'private', 'Anderer Betreiber')]).level, 'onet'); const z = run([], false); assert.equal(z.cls, 'unknown'); assert.match(z.text, /nicht prüfbar/);
});
test('Einschränkung einer Säule gilt am selben Platz auch für Säulen desselben Betreibers ohne Angabe, in jeder Reihenfolge', () => {
  const at = m => [+(AT.lat + m / 111320).toFixed(6), AT.lon], row = (m, a, op = 'Musterwerke AG') => [...at(m), '', op, 2, '', '', { dc: 1, kw: 100, ...(a ? { a } : {}) }], out = (...l) => { const r = osmSupplements([], new Map([['188_61', l]]), ['188_61']); attachNets(r, geo, OPS); return r.filter(s => accessShown(accessClass(s), false)).length; };
  assert.equal(out(row(0)), 1);
  for (const a of ['employees', 'private', 'no', 'customers', 'permit']) { assert.equal(out(row(0), row(11, a)), 0, a); assert.equal(out(row(11, a), row(0)), 0, a + ' zuerst'); assert.equal(out(row(0), row(11, a, '')), 0, a + ' ohne Betreiber'); }
  assert.equal(out(row(0), row(11, 'private', 'Anderer Betreiber')), 1, 'fremder Betreiber nebenan'); assert.equal(out(row(0), row(200, 'private')), 1, 'anderer Platz');
  assert.equal(out(row(0, 'yes'), row(11, 'customers')), 1, 'ausdrücklich öffentliche Säule bleibt sichtbar'); assert.equal(out(row(11, 'customers'), row(0, 'yes')), 1);
});
test('Grenznah zu einem Land mit amtlichem Verzeichnis zählt dessen Regel', () => {
  assert.equal(freeOfRegister(geo, { lat: 48.25, lon: 13.03 }), false); assert.equal(freeOfRegister(geo, { lat: 48.25, lon: 13.2 }), true); const s = st('Musterwerke AG', { lat: 48.25, lon: 13.03 }); assert.equal(cls(s).cls, 'unknown');
  assert.equal(freeOfRegister(geo, { lat: 48.25, lon: 13.03, cc: 'AT' }), false, 'falsches Land in der Quelle'); assert.equal(freeOfRegister(geo, { ...AT, cc: 'AT' }), true);
  assert.equal(freeOfRegister(geo, AT), true); assert.equal(freeOfRegister(geo, { lat: 48.2, lon: 16.37 }), true); assert.equal(freeOfRegister(geo, { lat: 45.44, lon: 12.33 }), true, 'Küste'); assert.equal(freeOfRegister(null, AT), null);
});
test('Die ausgelieferte Liste enthält nur Prüfkürzel und liegt im Offline-Vorrat', async () => {
  const { OSMNETS } = await import('../app/js/osmnets.js'), v = Object.entries(OSMNETS.ops); assert.ok(v.length >= 40, String(v.length)); assert.ok(v.every(([k, x]) => /^[0-9a-z]{4,8}$/.test(k) && /^(net|dc)$/.test(x))); assert.match(read('app/sw.js'), /js\/osmnets\.js/);
});
test('Ein nur über das Ladenetz belegter Zugang trägt keine bestätigte Hauptempfehlung', () => {
  assert.ok(listedOnly({ level: 'onet' }) && listedOnly({ level: 'dir' }) && !listedOnly({ level: 'reg' }) && !listedOnly({ level: 'net' }) && !listedOnly(null));
  for (const f of ['app/js/app.js', 'app/js/wishui.js']) { const t = read(f); assert.ok(/import \{[^}]*\blistedOnly\b[^}]*\} from '\.\/core\.js'/.test(t), f + ' bindet die Regel ein'); assert.ok(!/level === 'dir'/.test(t), f); } assert.ok(typeof recommend === 'function');
});
test('Ladepunkte für Fahrräder erscheinen nicht als Ladestation', () => {
  for (const t of ['E-Bike Station', 'Radlader Fahrrad', 'Pedelec-Ladepunkt', 'ricarica bici']) assert.ok(BIKE.test(t), t); for (const t of ['Bikernetz Energie', 'Musterwerke AG', 'Bicester Energy']) assert.ok(!BIKE.test(t), t);
  const row = (n, x) => ['a', [[AT.lat, AT.lon, n, 'Musterrad', 4, '', '', x]]], sup = (n, x) => osmSupplements([], new Map([row(n, x)].map(([, l]) => ['188_61', l])), ['188_61']).length;
  assert.equal(sup('Muster E-Bike Station', { s: 1, a: 'yes' }), 0); assert.equal(sup('Musterstation', { s: 1, a: 'yes' }), 1);
});
test('Fehlt Stromart oder Leistung, ist der Filter weder erfüllt noch widerlegt: Station bleibt sichtbar', () => {
  const f = { current: 'dc', minKw: 50, plugs: [] }, s = g => ({ src: 'odh', groups: [{ n: 2, conn: [], ...g }] });
  assert.equal(unsureGroups(s({ cur: 'dc', kw: null }), f).length, 1); assert.equal(unsureGroups(s({ cur: 'unk', kw: null }), f).length, 1); assert.equal(unsureGroups(s({ cur: 'ac', kw: null }), f).length, 0); assert.equal(unsureGroups(s({ cur: 'dc', kw: 20 }), f).length, 0); assert.ok(Array.isArray(matchingGroups(s({ cur: 'dc', kw: 150 }), f)));
});

const IDX = buildIndex({ admin: { AT: { '05': 'Salzburg', '06': 'Steiermark' }, DE: { '09': 'Saarland' } }, p: [['St. Muster im Testgau', 47.1, 13.6, 'AT', '05', 3500], ['Sankt Muster am Berg', 47.3, 15.1, 'AT', '06', 900], ['Sankt Probe', 49.4, 7.1, 'DE', '09', 26000], ['Beispielstadt', 49.4, 11, 'DE', '09', 90000], ['Beispieldorf', 48.4, 11, 'DE', '09', 900]] });
test('Mehrdeutiger Ortsname: „St.“ und „Sankt“ finden einander, das Verzeichnis der App entscheidet statt eines Treffers in Übersee', () => {
  assert.equal(typedPlace(IDX, 'St. Muster').name, 'St. Muster im Testgau'); assert.equal(typedPlace(IDX, 'Sankt Muster').name, 'Sankt Muster am Berg'); assert.equal(typedPlace(IDX, 'St. Probe').name, 'Sankt Probe'); assert.equal(typedPlace(IDX, 'sankt muster im testgau').name, 'St. Muster im Testgau');
  assert.deepEqual(suggest(IDX, 'St. Muster', 5).map(x => x.name).sort(), ['Sankt Muster am Berg', 'St. Muster im Testgau']); assert.equal(typedPlace(IDX, 'Beispiel'), null, 'angefangenes Wort ist noch kein Ort'); assert.ok(typedPlace(IDX, 'Beispiel', true)); assert.equal(typedPlace(IDX, 'Teststraße 5, Beispielstadt'), null, 'Adressen entscheidet der Ortsdienst');
  assert.ok(named({ type: 'village', nm: 'Sankt Muster im Testgau' }, 'St. Muster')); assert.ok(!named({ type: 'amenity', nm: 'St. Muster' }, 'St. Muster'), 'Kirche ist kein Ort'); assert.ok(!named({ type: 'town', nm: 'Anderswo', label: 'Anderswo, AT' }, 'St. Muster')); assert.ok(!named(undefined, 'x'));
  const eu = cc => ['DE', 'AT', 'FR', 'IT', 'BE'].includes(cc), d = (type, nm, cc, q) => doubtful({ type, nm, cc, label: nm }, q, eu);
  assert.ok(!d('city', 'Beispielstadt', 'DE', 'Exampletown') && !d('water', 'Beispielsee', 'AT', 'Beispielsee') && !d('county', 'Provinz Beispiel', 'IT', 'Beispiel'), 'Ortschaft, See und Provinz bleiben, auch mit anderem Namen'); assert.ok(d('amenity', 'St. Muster', 'DE', 'St. Muster') && d('state', 'Saint Muster', 'BB', 'St. Muster') && d('village', 'Saint-Muster', 'FR', 'St. Muster') && doubtful(undefined, 'x', eu)); assert.ok(!d('tourism', 'Beispielpark', 'DE', 'Beispielpark') && !d('railway', 'Musterbahnhof', 'DE', 'Muster') && d('tourism', 'St. Muster', 'DE', 'St. Muster'), 'bekanntes Ziel bleibt'); assert.ok(!d('village', 'Sankt Muster', 'AT', 'St. Muster'));
});
