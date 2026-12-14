import test from 'node:test'; import assert from 'node:assert/strict';
import { windowInfo, changeDuring, payMatrix, payFits, usability, requirements, spread, kindLabel } from '../app/js/tariff.js';
import { offersFor } from '../app/js/data.js';
import { recommend, evalRate, STATUS } from '../app/js/core.js';

const at = s => new Date(s + ':00+01:00');
const now = new Date();
// Ladepunkt-Station im AFIR-Format, ohne Zeitfenster (generisch – keine Sonderlösung für einzelne Standorte)
const plain = (extra = {}) => ({ id: 'afir:1', src: 'afir', op: 'Beispiel Energie GmbH', cc: 'DE', lat: 49.43, lon: 11.04, gen: now.toISOString(),
  groups: [{ n: 4, cur: 'dc', kw: 150, conn: ['ccs'], r: [0] }], rates: [{ p: [{ t: 'kwh', v: 0.32 }], u: now.toISOString() }], extra: [], ...extra });
const ctx = (profile, research = []) => ({ date: now, now, filters: { current: 'dc', minKw: 50, ccsOnly: true }, research, profile, fxRates: {} });
const P_CC = { visa: true, mastercard: true, girocard: true, applepay: true, apps: true };

test('Ad-hoc (AFIR) ohne Zeitfenster: „Keine Zeitfenster ausgewiesen“, kein Terminal behauptet', () => {
  const o = offersFor(plain(), ctx(P_CC));
  const b = o.best;
  assert.equal(b.payBasis, 'afir');
  const w = windowInfo(b, now);
  assert.equal(w.timed, false); assert.equal(w.short, 'Keine Zeitfenster ausgewiesen'); assert.match(w.text, /Kein garantierter Festpreis/);
  const pm = payMatrix(b, plain());
  for (const r of pm.rows) assert.equal(r.s, '?', `${r.label} darf ohne Beleg nicht als vorhanden gelten`);
  assert.match(pm.notes.join(' '), /Kartenleser am Gerät oder per QR-Code\/Browser, meldet die Quelle nicht/);
  assert.equal(b.use, 'gesetzlich');
  assert.doesNotMatch(b.payText, /^Kartenterminal/);
});

test('Ad-hoc ohne Visa/Mastercard im Profil: ungeklärt, nicht ausgeschlossen', () => {
  const o = offersFor(plain(), ctx({ girocard: true, applepay: true }));
  assert.equal(o.all[0].use, 'unklar'); assert.equal(o.all[0].payOk, null);
});

test('OSM-Community-Zahlungsangaben nur bei gesicherter Zuordnung', () => {
  const x = { pay: { girocard: 'yes', apple_pay: 'no', credit_cards: 'yes' }, auth: { none: 'yes', app: 'yes' }, cd: '2025-04-01' };
  const st = plain({ osm: { how: 'op', x } });
  const b = offersFor(st, ctx(P_CC)).best;
  const pm = payMatrix(b, st), row = k => pm.rows.find(r => r.k === k);
  assert.equal(row('giroTerm').s, 'ja'); assert.equal(row('applepay').s, 'nein'); assert.equal(row('app').s, 'ja');
  assert.equal(row('ccTerm').s, '?', 'payment:credit_cards belegt keine Terminal-Form');
  assert.match(pm.notes.join(' '), /ohne Registrierung/); assert.match(row('giroTerm').src, /Community, geprüft 2025-04-01/);
  const near = plain({ osm: { how: 'near', x } });
  assert.ok(payMatrix(b, near).rows.every(r => r.s === '?'));
});

test('Direktzahlung im Browser mit Kartenreservierung (Recherche): kein Terminal, Reservierung sichtbar', () => {
  const e = { id: 'r1', stationId: 'afir:1', operator: 'Beispiel', kind: 'adhoc', energy: 0.32, currency: 'EUR', payment: ['online-cc', 'qr'], preauth: 50, payUrl: 'https://example.org/pay',
    checked: now.toISOString(), confidence: 'bestaetigt', source: { title: 'Betreiberseite', url: 'https://example.org' } };
  const st = plain({ rates: [] , groups: [{ n: 4, cur: 'dc', kw: 150, conn: ['ccs'], r: [] }] });
  const b = offersFor(st, ctx(P_CC, [e])).best;
  const pm = payMatrix(b, st), row = k => pm.rows.find(r => r.k === k);
  assert.equal(row('onlineCc').s, 'ja'); assert.equal(row('qr').s, 'ja'); assert.equal(row('ccTerm').s, '?'); assert.equal(row('giroTerm').s, '?');
  assert.equal(b.use, 'belegt');
  const rq = Object.fromEntries(requirements(b, st).map(r => [r[0], r[1]]));
  assert.match(rq.Kartenreservierung, /50,00 €/); assert.equal(rq['Zahlungs-/Betreiberseite'], 'https://example.org/pay');
  assert.match(rq['Konto/App/Karte'], /kein Konto/);
});

test('Durchschnittswerte nie als Ladepunktpreis; Preisunterschiede sichtbar', () => {
  const avg = { id: 'avg', stationId: 'afir:1', operator: 'x', kind: 'average', energy: 0.48, currency: 'EUR', checked: now.toISOString(), confidence: 'hinweis', source: { title: 'Roaming-App (Durchschnitt)' } };
  const o = offersFor(plain(), ctx(P_CC, [avg]));
  assert.equal(o.best.energy, 0.32);
  const a = o.all.find(x => x.kind === 'average');
  assert.equal(a.use, 'unklar'); assert.match(kindLabel(a), /kein verbindlicher Ladepunktpreis/);
  const only = offersFor(plain({ rates: [], groups: [{ n: 4, cur: 'dc', kw: 150, conn: ['ccs'], r: [] }] }), ctx(P_CC, [avg]));
  assert.equal(only.best, null);
  assert.match(spread(o.all).text, /0,32 €\/kWh.*0,48 €\/kWh.*0,16 €\/kWh/);
});

test('Vertrags-/Roamingtarif ohne belegte Voraussetzungen: ungeklärt; eigene Erfassung: belegt', () => {
  const base = { stationId: 'afir:1', operator: 'x', energy: 0.29, currency: 'EUR', payment: ['app'], checked: now.toISOString(), confidence: 'bestaetigt', source: { title: 'x' } };
  const o = offersFor(plain(), ctx(P_CC, [{ ...base, id: 'r', kind: 'roaming' }]));
  const r = o.all.find(x => x.kind === 'roaming');
  assert.equal(r.use, 'unklar'); assert.equal(o.best.kind, 'adhoc', 'gesicherter Ad-hoc-Tarif vor ungeklärtem günstigeren');
  const own = offersFor(plain(), ctx(P_CC, [{ ...base, id: 'user-x', origin: 'user', kind: 'app' }]));
  assert.equal(own.all.find(x => x.kind === 'app').use, 'belegt');
});

test('Zeitfenster: aktuelles, weitere, nächster Wechsel und Wechsel während des Ladens', () => {
  const rate = { p: [{ t: 'kwh', v: 0.39, w: { in: [{ t: [['22:00', '06:00']] }] } }, { t: 'kwh', v: 0.59, w: { in: [{ t: [['06:00', '22:00']] }] } }], u: now.toISOString() };
  const o = { kind: 'adhoc', rate, priceAt: t => evalRate(rate, t)?.energy ?? null };
  const w = windowInfo(o, at('2026-12-14T21:00'));
  assert.equal(w.timed, true); assert.match(w.text, /Jetzt 0,59 €\/kWh bis 22:00, danach 0,39 €\/kWh/); assert.match(w.text, /22:00–06:00: 0,39/);
  const c = changeDuring(o, at('2026-12-14T21:40'), 45);
  assert.ok(c); assert.match(c.text, /22:00( Ortszeit)? auf 0,39/); assert.match(c.text, /nicht veröffentlicht/);
  assert.equal(changeDuring(o, at('2026-12-14T12:00'), 45), null);
});

test('Empfehlung: Günstigstes uneingeschränkt nur bei belegtem Zahlungsweg, ungeklärtes bleibt sichtbar', () => {
  const car = { energyKWh: 30, comfortPct: 15, current: 'dc', minKw: 50 };
  const mk = (id, total, useOk, lat) => ({ st: { id, op: 'Op' + id, lat, lon: 11, maxKw: 150 }, cur: 'dc', payOk: useOk ? true : null, useOk, offer: { energy: total / 30, status: STATUS.OK, kind: 'adhoc', useText: 'Zahlungsweg nicht belegt' }, offers: [], cost: { total, minutes: 30 }, detourKm: 1, avail: { kind: 'unk' } });
  const recs = recommend([mk('a', 9, false, 49.1), mk('b', 11, true, 49.2), mk('c', 12, true, 49.3)], { mode: 'place', car });
  assert.equal(recs[0].key, 'cheap'); assert.equal(recs[0].c.st.id, 'b');
  const u = recs.find(r => r.key === 'unclear'); assert.ok(u); assert.equal(u.c.st.id, 'a'); assert.match(u.why, /2,00 € günstiger/);
});
