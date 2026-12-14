// 2.9: LadeVerbundPlus/N-ERGIE, MAINGAU-Preisstufen, Fremdwährung (EZB), Schweiz (OCPI/BFE), öffentliche Ad-hoc-Angebote.
// Stationsobjekte hier sind SYNTHETISCH (nur Betreibername/Leistung), Tarifwerte aus dem Katalog bzw. echtem BFE-Tarif.
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs';
import { normTile, offersFor } from '../app/js/data.js';
import { costOf, CAR_DEFAULTS, STATUS } from '../app/js/core.js';
import { feeRisks, payMatrix } from '../app/js/tariff.js';
const catalog = { ...JSON.parse(fs.readFileSync(new URL('../app/data/contracts/catalog.json', import.meta.url))), status: {} };
const now = new Date('2026-12-13T12:00:00+01:00');
const ecb = { CHF: 0.9297, CZK: 24.495, _src: 'EZB-Referenzkurs', _date: '2026-12-11' }; // EZB 11.12.2026 (Prüflauf)
const base = { date: now, now, filters: { current: 'any', minKw: 0, ccsOnly: false }, research: [], profile: { visa: true, mastercard: true, apps: true }, fxRates: ecb };
const stn = (op, groups, cc = 'DE') => ({ id: 'x:' + op + JSON.stringify(groups), src: 'afir', op, name: op, addr: '', lat: 49.45, lon: 11.08, cc, groups: groups.map(([cur, kw]) => ({ n: 2, cur, kw, conn: [cur === 'dc' ? 'ccs' : 'type2'], r: [] })), rates: [], extra: [] });
const best = (st, mine, extra = {}) => offersFor(st, { ...base, contracts: { catalog, mine }, ...extra });
const mineOf = (r) => r.all.find(o => o.mine && o.kind === 'contract');

test('N-ERGIE-Stromkundentarif: eigene AC 0,42 · andere Verbundstation 0,44 · Schnellladen 0,52 · 50-kW-DC nach AC-Modell', () => {
  assert.equal(mineOf(best(stn('N-ERGIE Aktiengesellschaft', [['ac', 22]]), { nergie: 'strom' })).energy, 0.42);
  assert.equal(mineOf(best(stn('infra fürth service gmbh', [['ac', 22]]), { nergie: 'strom' })).energy, 0.44);
  assert.equal(mineOf(best(stn('Stadtwerke Bamberg Verkehrs- und Park GmbH', [['dc', 150]]), { nergie: 'strom' }, { filters: { current: 'dc', minKw: 50, ccsOnly: true } })).energy, 0.52);
  assert.equal(mineOf(best(stn('N-ERGIE Aktiengesellschaft', [['dc', 50]]), { nergie: 'strom' }, { filters: { current: 'dc', minKw: 50, ccsOnly: true } })).energy, 0.42, '50-kW-DC an N-ERGIE-Station = Normalladen');
  assert.equal(mineOf(best(stn('Gemeindewerke Wendelstein Breitband GmbH', [['dc', 50]]), { nergie: 'strom' }, { filters: { current: 'dc', minKw: 50, ccsOnly: true } })).energy, 0.44, '50-kW-DC an anderer Verbundstation = Normalladen 0,44');
  const out = best(stn('Allego', [['ac', 22]]), { nergie: 'strom' });
  assert.equal(mineOf(out), undefined, 'außerhalb des Verbunds kein Preis'); assert.match(out.all.find(o => o.mine).why, /0,65 AC \/ 0,75 DC/);
});

test('LadeVerbundPlus Standard 0,55/0,68 und Partner-Tarif 0,44/0,52; Blockiergebühren Normal 240 min, Schnell 60 min', () => {
  const ac = mineOf(best(stn('Stadtwerke Forchheim', [['ac', 22]]), { ladeverbund: 'standard' }));
  assert.equal(ac.energy, 0.55); assert.equal(ac.idle.from, 240); assert.match(ac.idle.note, /20:00 und 08:00/);
  const dc = mineOf(best(stn('Erlanger Stadtwerke Energiedienst GmbH', [['dc', 150]]), { ladeverbund: 'standard' }, { filters: { current: 'dc', minKw: 50, ccsOnly: true } }));
  assert.equal(dc.energy, 0.68); assert.equal(dc.idle.from, 60);
  assert.equal(mineOf(best(stn('Stadtwerke Forchheim', [['ac', 22]]), { ladeverbund: 'partner' })).energy, 0.44);
  assert.match(feeRisks(ac).map(x => x.text).join(' '), /0,10 €\/min ab 240 min/);
  assert.equal(mineOf(best(stn('Herzo Energie GmbH', [['ac', 22]]), { ladeverbund: 'standard' })), undefined, 'nicht eindeutig zugeordneter Partner -> kein Preis');
});

test('MAINGAU: namentlich genannte Betreiber je Stufe; nicht genannte ohne Preis', () => {
  assert.equal(mineOf(best(stn('Lidl Dienstleistung GmbH & Co. KG', [['ac', 22]]), { maingau: 'standard' })).energy, 0.52);
  assert.equal(mineOf(best(stn('Kaufland', [['dc', 150]]), { maingau: 'vorteil' }, { filters: { current: 'dc', minKw: 50, ccsOnly: true } })).energy, 0.52);
  assert.equal(mineOf(best(stn('EWE Go GmbH', [['ac', 22]]), { maingau: 'standard' })).energy, 0.82);
  assert.equal(mineOf(best(stn('Unbekannte Ladegesellschaft', [['ac', 22]]), { maingau: 'standard' })), undefined);
});

test('Fremdwährung: ČEZ in CZK mit EZB-Kurs umgerechnet, Original und Quelle ausgewiesen; Gültigkeitswechsel 2027', () => {
  const cz = stn('ČEZ', [['dc', 150]], 'CZ');
  const a = best(cz, {}, { filters: { current: 'dc', minKw: 50, ccsOnly: true } }).all.find(o => o.providerId === 'cez');
  assert.ok(a && !a.mine, 'öffentliches Ad-hoc-Angebot auch ohne Ladekarte');
  assert.ok(Math.abs(a.energy - 22.90 / 24.495) < 1e-9); assert.equal(a.energyOrig, 22.90); assert.equal(a.currency, 'CZK');
  assert.match(a.why, /22,9 CZK\/kWh, umgerechnet mit EZB-Referenzkurs vom 11\.12\.2026/);
  const b26 = mineOf(best(cz, { cez: 'basic' }, { filters: { current: 'dc', minKw: 50, ccsOnly: true } }));
  assert.ok(Math.abs(b26.energy - 15.90 / 24.495) < 1e-9);
  const d27 = new Date('2027-01-05T12:00:00+01:00');
  const b27 = mineOf(offersFor(cz, { ...base, date: d27, now: d27, filters: { current: 'dc', minKw: 50, ccsOnly: true }, contracts: { catalog, mine: { cez: 'basic' } } }));
  assert.ok(Math.abs(b27.energy - 17.00 / 24.495) < 1e-9, 'ab 2027 neuer Basic-Preis');
  const nofx = offersFor(cz, { ...base, fxRates: {}, filters: { current: 'dc', minKw: 50, ccsOnly: true }, contracts: { catalog, mine: {} } });
  assert.ok(!nofx.all.some(o => o.providerId === 'cez' && o.energy != null), 'ohne Kurs kein erfundener Europreis');
});

test('IONITY ohne Registrierung: Länder-Obergrenze als „bis zu“, nie als Mindestpreis', () => {
  const at = best(stn('IONITY', [['dc', 350]], 'AT'), {}, { filters: { current: 'dc', minKw: 50, ccsOnly: true } });
  assert.equal(at.best.energy, 0.75); assert.equal(at.best.energyHi, 0.75); assert.equal(at.best.status, STATUS.HINT); assert.match(at.best.why, /Obergrenze/);
  const ch = best(stn('IONITY', [['dc', 350]], 'CH'), {}, { filters: { current: 'dc', minKw: 50, ccsOnly: true } });
  assert.ok(Math.abs(ch.best.energy - 0.86 / 0.9297) < 1e-9);
  assert.ok(!best(stn('IONITY', [['dc', 350]], 'DE'), {}).all.some(o => o.providerId === 'ionity' && !o.mine), 'DE: echte AFIR-Daten statt Obergrenze');
});

test('Schweiz (echter BFE-Tarif): CHF brutto -> EUR, Zeitpreis erst ab 240 min tagsüber, keine AFIR-Annahme', () => {
  const raw = JSON.parse(fs.readFileSync(new URL('./fixtures/ch/station.json', import.meta.url)));
  const st = normTile({ ...raw, _gen: '2026-12-13T08:00:00Z' }, 'ch');
  const r = offersFor(st, { ...base, filters: { current: 'dc', minKw: 50, ccsOnly: true }, contracts: { catalog, mine: {} } });
  assert.ok(Math.abs(r.best.energy - 0.5405 / 0.9297) < 1e-9); assert.equal(r.best.currency, 'CHF'); assert.equal(r.best.source, 'ich-tanke-strom.ch (BFE, Schweiz)');
  assert.equal(r.best.payBasis, null, 'Schweiz: keine AFIR-Ad-hoc-Pflicht');
  assert.equal(r.best.minute.from, 240);
  const k = costOf(r.best, { energyKWh: 40, detourKm: 0, kw: 150, current: 'dc', car: { ...CAR_DEFAULTS, lossPct: 0 } });
  assert.equal(k.timeFee, 0, '40 kWh in ≈ 25 min: keine Zeitgebühr');
  assert.equal(r.best.use, 'unklar', 'Zahlungsweg nicht gemeldet -> nicht als sicher nutzbar');
  const withCard = normTile({ ...raw, pc: ['CREDIT_CARD_PAYABLE', 'CONTACTLESS_CARD_SUPPORT'], _gen: '2026-12-13T08:00:00Z' }, 'ch');
  const w = offersFor(withCard, { ...base, filters: { current: 'dc', minKw: 50, ccsOnly: true }, contracts: { catalog, mine: {} } });
  // 2.10: kontaktlos belegt; ein Chip-Terminal wird ohne CHIP_CARD_SUPPORT nicht behauptet
  const pmw = payMatrix(w.best, withCard);
  assert.equal(w.best.use, 'belegt'); assert.equal(pmw.rows.find(x => x.k === 'contactless').s, 'ja'); assert.equal(pmw.rows.find(x => x.k === 'ccTerm').s, '?');
  assert.doesNotMatch(w.best.payText, /unbekannt/, 'Zahlungstext widerspricht nicht der Zahlungsmatrix');
});

// 2.9.2: offizielle Preislisten Petrol (SI) und Enel On Your Way (IT); Zeitpreis ab Minute X fließt in die Kosten ein
test('Petrol SI: Ad-hoc für alle 0,41/0,51/0,73 inkl. Zeitpreis; registriert 0,37/0,66; 2.10: Kroatien laut eigener Preisliste', () => {
  const dc = { filters: { current: 'dc', minKw: 50, ccsOnly: true } };
  const ad = best(stn('PETROL', [['dc', 150]], 'SI'), {}, dc).all.find(o => o.providerId === 'petrol');
  assert.equal(ad.energy, 0.73); assert.equal(ad.kind, 'adhoc'); assert.deepEqual(ad.minute, { v: 0.15, from: 40 });
  assert.equal(best(stn('PETROL', [['ac', 22]], 'SI'), {}).all.find(o => o.providerId === 'petrol').energy, 0.41);
  assert.equal(best(stn('PETROL', [['dc', 50]], 'SI'), {}, dc).all.find(o => o.providerId === 'petrol').energy, 0.51);
  assert.equal(mineOf(best(stn('PETROL', [['dc', 150]], 'SI'), { petrol: 'reg' }, dc)).energy, 0.66);
  assert.equal(best(stn('PETROL', [['dc', 150]], 'HR'), {}, dc).all.find(o => o.providerId === 'petrol').energy, 0.73, '2.10: offizielle HR-Preisliste');
  assert.equal(best(stn('PETROL', [['dc', 150]], 'AT'), {}, dc).all.find(o => o.providerId === 'petrol'), undefined);
  // Zeitpreis ab 40 min erhöht die Gesamtkosten einer langen Ladung
  const c = costOf(ad, { energyKWh: 40, kw: 50, current: 'dc', car: { ...CAR_DEFAULTS, tempC: 20 } }); assert.ok(c.minutes > 40 && c.timeFee > 0 && Math.abs(c.timeFee - (c.minutes - 40) * 0.15) < 1e-9, JSON.stringify(c));
});

test('Enel On Your Way (IT): Enel/Ewiva Tagespreis (2.10: Tag/Nacht statt Obergrenze), Fremdbetreiber laut Tabelle, nur mit Auswahl, unbekannter Betreiber nur Hinweis', () => {
  const dc = { filters: { current: 'dc', minKw: 50, ccsOnly: true } };
  const e = mineOf(best(stn('Enel X', [['dc', 75]], 'IT'), { enelx: 'ppu' }, dc)); assert.equal(e.energy, 0.79); assert.equal(e.upTo, false);
  assert.equal(mineOf(best(stn('Be Charge (Italy)', [['dc', 150]], 'IT'), { enelx: 'ppu' }, dc)).energy, 0.84);
  assert.equal(mineOf(best(stn('HeraRicarica Pubblica', [['ac', 22]], 'IT'), { enelx: 'ppu' })).energy, 0.75);
  assert.equal(mineOf(best(stn('Neogy', [['dc', 150]], 'IT'), { enelx: 'ppu' }, dc)).energy, 1.0);
  assert.equal(best(stn('Enel X', [['dc', 75]], 'IT'), {}, dc).all.find(o => o.providerId === 'enelx'), undefined, 'ohne Auswahl kein Enel-Angebot (App-Konto nötig)');
  assert.equal(mineOf(best(stn('Enel X', [['dc', 75]], 'DE'), { enelx: 'ppu' }, dc)), undefined, 'nur Italien');
  const info = best(stn('Alperia (IT)', [['dc', 150]], 'IT'), { enelx: 'ppu' }, dc).all.find(o => o.providerId === 'enelx');
  assert.equal(info.kind, 'info'); assert.equal(info.energy, null);
});

test('Katalog: LadeVerbundPlus/N-ERGIE mit Auswahlhilfe und Hinweis bei Doppelauswahl', () => {
  const P = Object.fromEntries(catalog.providers.map(p => [p.id, p]));
  assert.match(P.ladeverbund.hint, /Partner-Tarif/); assert.match(P.ladeverbund.hint, /N-ERGIE/);
  assert.match(P.nergie.hint, /42 ct/); assert.equal(P.nergie.overlap.with, 'ladeverbund');
});
