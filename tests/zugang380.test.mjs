// 3.8.0: Zugang betreiberübergreifend. Praxisfehler: Ein Werksparkplatz („nur für Kunden/Besucher“) war beste Empfehlung. Alle Betriebe, Adressen und Koordinaten sind erfunden.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { accessClass, accessShown, openOnly } from '../app/js/tariff.js';
import { evidence, opTokens, hash, attachLimits } from '../app/js/access.js';
import { gateOf, stayMin } from '../app/js/wish.js';
import { isRetail, USABLE } from '../app/js/core.js';
import { aliasDuplicate, shortOp, stTitle } from '../app/js/sites.js'; import { normOCM, plainAddr } from '../app/js/data.js';
const CUST = 1, FREE = 2, DC = 4, HOURS = 8, PRIV = 16, OPEN = 32, ROAD = 64, ALWAYS = 128, SELF = 256, SHOP = 512, GUEST = 1024, FIRM = 2048, TRUCKS = 4096, MIX = 8192;
const tok = op => opTokens(op).map(hash).join(' '), AD = 'Werkstraße 1, 12345 Musterstadt', meta = { ops: { [opTokens('Flussland Netz').map(hash).sort().join('+')]: 'net' }, stand: '2026-12-08' };
const st = (op, x = {}) => ({ id: op, src: 'afir', cc: 'DE', op, name: op, addr: AD, lat: 51, lon: 10, groups: [{ n: 2, cur: 'ac', kw: 22, conn: ['type2'], r: [] }], ...x });
const hpc = { groups: [{ n: 2, cur: 'dc', kw: 300, conn: ['ccs'], r: [] }] };
const row = (op, f, dLat = 0.0001, oh = null, ad = '') => [51 + dLat, 10, f, tok(op), ad, ...(oh ? [oh] : [])];
const cls = (s, rows) => { s.reg = evidence(s, rows, meta); return accessClass(s); };
const nie = (a, m) => assert.ok(!accessShown(a, false) && !accessShown(a, true), `${m}: ${a.cls}/${a.kind} ${a.text}`);

test('Werk mit „nur für Kunden/Besucher“ und 24/7: nie anzeigen, auch nicht mit „Kundenparkplätze einbeziehen“', () => {
  for (const x of [{}, hpc]) { const s = st('Muster Maschinenbau AG', x), a = cls(s, [row('Muster Maschinenbau AG', CUST | ALWAYS | (x.groups ? DC : 0))]); assert.equal(a.kind, 'company'); nie(a, 'Werk'); assert.equal(openOnly([{ st: s }], true).length, 0, 'Sammelpunkt vor jeder Ausgabe'); }
});
test('Widerspruch desselben Betriebs am Standort: „nur Kunden“ gilt, auch wenn die nächste Säule „Keine Beschränkung“ meldet; andere Stromart zählt nicht', () => {
  const op = 'Muster Maschinenbau AG', a = cls(st(op), [row(op, FREE), row(op, CUST, .0008)]); nie(a, 'Widerspruch'); assert.match(a.text, /widersprechen sich/);
  assert.equal(cls(st(op, hpc), [row(op, FREE | DC), row(op, CUST, .0008)]).cls, 'public', 'Schnelllader ausdrücklich frei, nur die Wechselstromsäule ist beschränkt');
  assert.equal(cls(st(op), [row(op, FREE), row('Andere Firma', CUST, .0003)]).cls, 'public', 'fremder Betreiber nebenan ändert nichts');
  nie(cls(st(op), [row(op, MIX)]), 'Betreiber meldet überwiegend „nur Kunden“');
});
test('Kundenparkplatz mit belegter Standortart (Markt, Hotel, Parkhaus): nur mit Freigabe; ohne Beleg nie', () => {
  for (const [x, f] of [[{}, SHOP], [{}, GUEST], [{ siteKind: 'Supermarkt' }, 0], [{ siteKind: 'Hotel' }, 0], [{ siteName: 'REWE Musterstadt' }, 0]]) { const a = cls(st('Beispiel GmbH', x), [row('Beispiel GmbH', CUST | f)]); assert.equal(a.kind, 'customers'); assert.ok(accessShown(a, true) && !accessShown(a, false)); }
  for (const x of [{ siteKind: 'Autohaus' }, { siteKind: 'Geschäftsgebäude' }, { siteName: 'Parkhaus Nordtor' }]) nie(cls(st('Beispiel GmbH', x), [row('Beispiel GmbH', CUST)]), JSON.stringify(x));
});
test('Öffentliches Ladenetz mit „nur Kunden“: am Markt, im Parkhaus, als Schnelllader und an der Rastanlage sichtbar; auf dem Besucherparkplatz eines Betriebs nie', () => {
  const N = 'Flussland Netz', o = (x, f) => cls(st(N, x), [row(N, CUST | OPEN | f)]);
  assert.equal(o({}, SHOP).cls, 'public'); assert.equal(o({ siteName: 'Parkhaus Mitte' }, 0).cls, 'public'); assert.equal(o(hpc, DC).cls, 'public'); assert.equal(o(hpc, DC | ROAD).cls, 'public');
  nie(o({}, 0), 'Wechselstrom ohne belegte Standortart'); nie(o({}, FIRM), 'Besucherparkplatz (Register)'); nie(o({ siteName: 'Musterfirma Besucher' }, 0), 'Besucherparkplatz (OpenStreetMap)');
  nie(cls(st(N), [row(N, FREE | OPEN | FIRM)]), 'Besucherparkplatz trotz „Keine Beschränkung“'); assert.equal(cls(st(N), [row(N, FREE | OPEN)]).cls, 'public');
});
test('Betriebsinterne Bezeichnungen und Lkw-Plätze entfallen; Straßen- und Hallennamen lösen nichts aus', () => {
  const op = 'Flussland Netz', free = [row(op, FREE | OPEN)];
  for (const n of ['Betriebshof', 'Haupttor', 'Werkstatthof', 'Parkplatz Tor Nordheim', 'BT05 - Fahrzeughalle', 'Firmengelände', 'Werksparkplatz']) nie(cls(st(op, { name: n }), free), n);
  for (const n of ['Stadthalle', 'Kölner Tor', 'Raststätte Musterer Tor Ost', 'Stadtwerk Mitte', 'Parkhaus am Tor']) assert.equal(cls(st(op, { name: n }), free).cls, 'public', n);
  nie(cls(st(op, hpc), [row(op, FREE | OPEN | DC | TRUCKS)]), 'Lkw (Register)'); nie(cls(st(op, { ...hpc, name: 'Hub Nord Truck Only' }), [row(op, FREE | OPEN | DC)]), 'Lkw (Name)');
  assert.equal(cls(st(op, hpc), [row(op, FREE | OPEN | DC | TRUCKS), row(op, FREE | OPEN | DC, .0004)]).cls, 'public', 'daneben Pkw-Säulen desselben Betreibers');
  nie(cls(st(op), [row(op, FREE | OPEN | PRIV)]), 'Register-Standortangabe');
});
const at = s => new Date(s), TAG = at('2026-12-08T14:00:00+01:00'), NACHT = at('2026-12-08T23:30:00+01:00');
const cf = { items: [{ kat: 's', onsite: true, name: 'Markt', oh: 'Mo-Sa 07:00-21:00', state: { open: true } }] };
test('Supermarkt „nur für Kunden“ mit 24/7-Angabe: nach Ladenschluss keine Empfehlung bei bekannten Ladenzeiten, sonst ungewiss; tagsüber transparent', () => {
  const s = st('Flussland Netz', { siteName: 'REWE Musterstadt' }); s.reg = { k: 'reg', cust: true, always: true, stand: '2026-12-08' };
  const zu = gateOf(s, NACHT, 30, { cf }); assert.equal(zu.k, 'closed'); assert.ok(!USABLE({ gate: zu })); assert.match(zu.text, /Nur für Kunden des Markts.*bei Ankunft geschlossen/);
  assert.equal(gateOf(s, NACHT, 30).k, 'unsure'); const tag = gateOf(s, TAG, 30, { cf }); assert.equal(tag.shut, false); assert.match(tag.text, /geöffnet.*nicht angegeben/);
  assert.equal(gateOf({ ...s, reg: { ...s.reg, cust: false } }, NACHT, 30).k, 'always', 'ohne Kundenbindung gilt die amtliche Angabe „rund um die Uhr“');
  assert.equal(gateOf({ ...s, reg: { ...s.reg, road: true } }, NACHT, 30).k, 'always', 'Rastanlage');
  assert.equal(gateOf({ ...s, reg: { ...s.reg, oh: 'Mo-Sa 07:00-20:00' } }, NACHT, 30).k, 'closed'); assert.equal(gateOf(s, NACHT, 30, { notes: [{ lat: 51, lon: 10, oh: '24/7' }] }).k, 'always', 'eigene Notiz geht vor');
});
test('Markt nur aus der amtlichen Bezeichnung bekannt; zeitliche Einschränkung ohne Uhrzeiten; Höchstparkdauer', () => {
  const s = st('Flussland Netz'); s.reg = { k: 'reg', shop: true }; assert.ok(isRetail(s)); assert.equal(gateOf(s, NACHT, 30).k, 'unsure');
  const h = st('Beispiel GmbH'); h.reg = { k: 'reg', free: true, hours: true }; assert.equal(gateOf(h, NACHT, 30).k, 'unsure'); assert.equal(gateOf(h, TAG, 30).k, 'unk'); assert.match(gateOf(h, TAG, 30).text, /Uhrzeiten dort nicht angegeben/);
  assert.deepEqual(['2 hours', '90 minutes', '1.5 hours', '2 hours @ (08:00-20:00)', 'unlimited', '241', null].map(stayMin), [120, 90, 90, null, null, null, null]);
  const p = st('Flussland Netz', { osm: { how: 'op', x: { ms: '2 hours' } } }); p.reg = { k: 'reg', free: true, always: true }; assert.equal(gateOf(p, TAG, 60).k, 'always');
  const l = gateOf(p, TAG, 200); assert.equal(l.k, 'unsure'); assert.equal(l.shut, false); assert.match(l.text, /Höchstparkdauer 2 h/);
  assert.equal(isRetail(st('Muster-Institut', { siteName: 'Institut Musterstadt' })), false);
});
test('Niederlande und Schweiz: dieselbe Regel; Kennzeichen aus der Aufbereitung oder aus der Liste, Ausfall der Liste ist gekennzeichnet', async () => {
  const nl = (id, x = {}) => ({ ...st('Voorbeeld', { src: 'ndw', cc: 'NL' }), id, ...x }), L = JSON.parse(fs.readFileSync(new URL('../app/data/access/ndw.json', import.meta.url)));
  assert.ok(L.f.length > 1000 && L.p.length > 50 && L.s.length > 50); assert.deepEqual(Object.keys(L).sort(), ['f', 'g', 'p', 's', 'stand']); assert.ok([...L.f, ...L.p, ...L.s, ...L.g].every(k => /^[0-9a-z]{1,6}$/.test(k)), 'nur Prüfkürzel, keine Namen');
  let ok = false; globalThis.fetch = async () => { if (!ok) throw new TypeError('offline'); return { ok: true, json: async () => ({ stand: 'x', p: [hash('ndw:p')], f: [hash('ndw:f')], s: [hash('ndw:s')], g: [hash('ndw:g')] }) }; };
  const aus = nl('ndw:f'); assert.equal((await attachLimits([aus])).ok, false); assert.equal(accessClass(aus).cls, 'public'); assert.match(accessClass(aus).text, /Einschränkungen gerade nicht prüfbar/, 'Ausfall wird gekennzeichnet'); ok = true;
  const [p, f, s, g, o] = ['p', 'f', 's', 'g', 'o'].map(k => nl('ndw:' + k)), feld = nl('ndw:neu', { lim: 'f' }), ch = nl('ch:1', { src: 'ch', cc: 'CH', lim: 'p' }); await attachLimits([p, f, s, g, o, feld, ch]);
  for (const x of [p, f, feld, ch]) nie(accessClass(x), x.id); assert.match(accessClass(f).text, /NDW-Verzeichnis/); assert.equal(accessClass(s).cls, 'public'); assert.equal(gateOf(s, NACHT, 30, { cf }).k, 'closed'); assert.equal(accessClass(g).kind, 'customers'); assert.equal(accessClass(o).cls, 'public');
});
test('Zugangsregel und Oberfläche: keine Anbieternamen, Einstellung nennt die Grenze', () => {
  const a = fs.readFileSync(new URL('../app/js/access.js', import.meta.url), 'utf8') + fs.readFileSync(new URL('../app/js/tariff.js', import.meta.url), 'utf8').split('export function accessClass')[1].split('export const openOnly')[0];
  assert.doesNotMatch(a.replace(/\/\/.*$/gm, ''), /bosch|rexroth|volkswagen|milence|audi\b/i);
  for (const f of ['app/index.html', 'prototype/index.html']) assert.match(fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'), /id="fCust"> Kundenparkplätze[^<]*<span class="small">\(Firmen- und Besucherparkplätze bleiben ausgeschlossen\)/);
});
test('Anzeige: Gerätekürzel, Postanschrift im Betreibernamen und Bundesland in der Adresse entfallen; normale Namen bleiben', () => {
  assert.deepEqual(['Beispiel_Multi_Cluster', 'MUSTER SOFTWARE SE Musterstrasse 7 01234 Musterstadt GERMANY', 'Stadtwerke Musterstadt GmbH', 'Autohaus Muster 2023'].map(shortOp), ['Beispiel', 'MUSTER SOFTWARE', 'Stadtwerke Musterstadt', 'Autohaus Muster 2023']);
  assert.equal(stTitle({ op: 'Beispiel_Multicluster' }), 'Beispiel'); assert.equal(stTitle({ op: 'Muster GmbH' }), 'Muster GmbH', 'unverändert');
  assert.deepEqual(['Musterweg 7 Hessen, 60528 Musterstadt', 'Musterstr. 1 Bayern Die Ladestation befindet sich am Bahnhof, 94032 Musterstadt', 'Hamburger Str. 5, 12345 Ort', 'Platz am Hamburg Tor 3, 12345 Ort'].map(plainAddr), ['Musterweg 7, 60528 Musterstadt', 'Musterstr. 1, 94032 Musterstadt', 'Hamburger Str. 5, 12345 Ort', 'Platz am Hamburg Tor 3, 12345 Ort']);
  // Platzhalter des Community-Verzeichnisses: kein Zugangsnachweis, aber Dublette der amtlich gemeldeten Station
  const o = normOCM({ ID: 1, OperatorInfo: { Title: '(Business Owner at Location)' }, AddressInfo: { Title: 'Musterweg 5', AddressLine1: 'Musterweg 5', Postcode: '12345', Town: 'Musterstadt', Latitude: 50.1, Longitude: 10.1, Country: { ISOCode: 'DE' } }, Connections: [{ ConnectionTypeID: 25, CurrentTypeID: 20, PowerKW: 22, Quantity: 2 }] });
  assert.equal(accessClass(o).cls, 'unknown'); assert.equal(stTitle(o), 'Betreiber vor Ort');
  assert.ok(aliasDuplicate(o, { op: 'Markt GmbH', addr: 'Musterweg 5, 12345 Musterstadt', lat: 50.1004, lon: 10.1, groups: [{ cur: 'ac', kw: 22, n: 2 }] }, 43));
});
// ---------- Befunde der unabhängigen Gegenprüfung ----------
test('Mitarbeiter- oder Besucherplatz neben unauffälliger Säule desselben Betreibers: gilt für den Standort; ein Ladenetz mit ausdrücklich freier Säule bleibt sichtbar', () => {
  const op = 'Muster Maschinenbau AG', N = 'Flussland Netz', a = hash('werkstr1|12345');
  for (const m of [PRIV, FIRM]) nie(cls(st(op), [row(op, FREE | OPEN | SELF), row(op, FREE | m | OPEN | SELF, .00012)]), 'Betrieb, Merkmal ' + m);
  nie(cls(st(N), [row(N, OPEN, .0001, null, a), row(N, OPEN | PRIV, .0008, null, a)]), 'Ladenetz ohne eigene Angabe, gleiche Adresse');
  assert.equal(cls(st(N), [row(N, FREE | OPEN), row(N, FREE | OPEN | PRIV, .0002)]).cls, 'public', 'diese Säule ist ausdrücklich frei'); assert.equal(cls(st(N), [row(N, OPEN), row(N, OPEN | PRIV, .001)]).cls, 'public', '100 m weiter, andere Adresse');
  assert.equal(cls(st(op, hpc), [row(op, FREE | DC), row(op, FREE | PRIV, .0002)]).cls, 'public', 'andere Stromart');
  assert.equal(cls(st(op, hpc), [row(op, FREE | DC), row(op, CUST | DC | TRUCKS, .0004)]).cls, 'public', 'Lkw-Säule nebenan ist kein Widerspruch');
});
test('Zusätze in der Adresse: „nicht öffentlich“ und „(LKW)“ zählen, Straßennamen und Ortsangaben nicht', () => {
  const N = 'Flussland Netz', o = addr => cls(st(N, { addr }), [row(N, FREE | OPEN)]);
  nie(o('Musterstraße ( nicht öffentlich ) 4, 12345 Musterstadt'), 'nicht öffentlich'); nie(o('Gebäude 5, 12345 Musterstadt (LKW)'), 'Lkw');
  for (const x of ['Am Werkstor 1, 12345 Musterstadt', 'Betriebshof 3, 12345 Musterstadt', 'Musterstr. 25 LKW Autohof, 12345 Musterstadt']) assert.equal(o(x).cls, 'public', x);
});
test('Mehr Belege für eine Einschränkung lockern nie: „nur Kunden“ aus Register und OpenStreetMap; Schnelllader fremder Betriebe; Parkhaus eines Versorgers', () => {
  const N = 'Flussland Netz', osm = { how: 'op', x: { a: 'customers' } };
  nie(cls(st(N, { osm }), [row(N, CUST | OPEN)]), 'OSM „customers“ macht aus dem Betrieb keinen öffentlichen Standort'); assert.equal(cls(st(N, { osm }), [row(N, CUST | OPEN | SHOP)]).cls, 'public', 'am Markt'); assert.equal(cls(st(N, { osm, ...hpc }), [row(N, CUST | OPEN | DC)]).cls, 'public', 'Schnelllader eines Ladenetzes');
  const site = (op, f = 0) => cls(st(op, { ...hpc, addr: AD }), [[51.0001, 10, CUST | OPEN | DC | f, tok('Fremdes Regionalwerk'), hash('werkstr1|12345')]]);
  nie(site('Beispiel Bau GmbH'), 'Schnelllader eines Betriebs, „öffentlich“ nur wegen des fremden Registerbetreibers'); for (const op of ['Beispiel Ladeservice GmbH', 'Beispiel Charging']) assert.equal(site(op).cls, 'public', op);
  const p = cls(st('Beispiel Stadtwerk', { siteName: 'Parkhaus Mitte' }), [row('Beispiel Stadtwerk', CUST | OPEN)]); assert.equal(p.kind, 'customers'); nie(cls(st('Beispiel GmbH', { siteName: 'Parkhaus Nordtor' }), [row('Beispiel GmbH', CUST | OPEN | SELF)]), 'Werksparkhaus');
});
test('Zugangszeiten über die ganze Ladedauer: Nacht dazwischen, Ende genau zur Schließzeit, Markt schließt vor Ladeende', () => {
  const s = (reg, x = {}) => ({ ...st('Flussland Netz', x), reg: { k: 'reg', stand: '2026-12-08', ...reg } }), T = h => at(`2026-12-08T${h}:00+01:00`);
  assert.equal(gateOf(s({ free: true, oh: 'Mo-Sa 07:00-22:00' }), T('21:00'), 660).k, 'closing', 'über Nacht, morgens wieder offen'); assert.equal(gateOf(s({ free: true, oh: 'Mo-Sa 07:00-22:00' }), T('20:00'), 60).k, 'open');
  assert.equal(gateOf(s({ free: true, oh: 'Mo-Sa 06:00-24:00' }), T('23:30'), 30).k, 'open', 'Ende genau um 24:00'); assert.equal(gateOf(s({ free: true, oh: 'Mo-Sa 06:00-24:00' }), T('23:30'), 32).k, 'closing');
  const m = s({ cust: true, always: true }, { siteName: 'REWE Musterstadt' }), z = gateOf(m, T('20:30'), 60, { cf }); assert.equal(z.k, 'unsure'); assert.match(z.text, /schließt vor Ladeende/);
  assert.equal(gateOf(s({ cust: true, oh: 'Mo-Su 05:00-24:00' }, { siteName: 'REWE Musterstadt' }), T('23:30'), 20, { cf }).k, 'closed', 'Registerzeit weiter als die Ladenzeit');
});
test('Mehrere Läden am Standort: Der namensgleiche Markt zählt; ein geschlossener Nebenladen macht den Standort nicht „geschlossen“', () => {
  const l = (name, oh) => ({ kat: 's', onsite: true, name, oh, state: oh ? { open: true } : undefined }), s = { ...st('Flussland Netz', { siteName: 'REWE Musterstadt' }), reg: { k: 'reg', cust: true, always: true, stand: '2026-12-08' } }, g = (items, x = s) => gateOf(x, at('2026-12-08T19:30:00+01:00'), 30, { cf: { items } });
  assert.equal(g([l('Blumen Muster', 'Mo-Fr 09:00-18:00'), l('REWE', 'Mo-Sa 07:00-22:00')]).k, 'unk'); assert.equal(g([l('Blumen Muster', 'Mo-Fr 09:00-22:00'), l('REWE', 'Mo-Sa 07:00-19:00')]).k, 'closed');
  const o = { ...s, siteName: 'Einkaufszentrum Mitte' }; assert.equal(g([l('Blumen Muster', 'Mo-Fr 09:00-18:00'), l('Supermarkt', 'Mo-Sa 07:00-22:00')], o).k, 'unk'); assert.equal(g([l('Blumen Muster', 'Mo-Fr 09:00-18:00'), l('Supermarkt', null)], o).k, 'unsure', 'Zeiten des größeren Markts unbekannt'); assert.equal(g([l('Blumen Muster', 'Mo-Fr 09:00-18:00')], o).k, 'closed');
});
test('Ausfall des Registers: eingeschränkte Standorte bekannter Ladenetze bleiben ausgeblendet', async () => {
  const { NETS } = await import('../app/js/accessnets.js'), { addrKey } = await import('../app/js/access.js'); assert.ok(NETS.lim.length > 100 && NETS.lim.length < 3000); assert.ok(NETS.lim.every(k => /^[0-9a-z]{1,6}$/.test(k)), 'nur Prüfkürzel');
  const src = fs.readFileSync(new URL('../app/js/access.js', import.meta.url), 'utf8'); assert.equal(src.match(/limited\(s\)/g).length, 2, 'beide Ausfallwege'); assert.match(fs.readFileSync(new URL('../app/sw.js', import.meta.url), 'utf8'), /'data\/access\/ndw\.json'/, 'Liste liegt nach dem ersten Start auf dem Gerät'); assert.ok(addrKey(AD));
});
