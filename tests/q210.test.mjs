// 2.10: Preisqualität, Zeitzonen, neue offizielle Betreiberpreislisten, Länder-/Regionszuordnung, Kontrollrechnungen.
// Stationsobjekte sind SYNTHETISCH (Betreibername, Lage, Leistung); Tarifwerte stammen aus dem Katalog (offizielle Quellen).
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs';
import { offersFor } from '../app/js/data.js';
import { costOf, CAR_DEFAULTS, STATUS, priceClass, priceMark, timeAt, clock, recommend } from '../app/js/core.js';
import { windowInfo } from '../app/js/tariff.js';
import { prep, placeStation, countryAt } from '../app/js/region.js';
const catalog = { ...JSON.parse(fs.readFileSync(new URL('../app/data/contracts/catalog.json', import.meta.url))), status: {} };
const geo = prep(JSON.parse(fs.readFileSync(new URL('../app/data/geo/regions.json', import.meta.url))));
const ecb = { CHF: 0.9297, CZK: 24.495, DKK: 7.46, GBP: 0.84, _src: 'EZB-Referenzkurs', _date: '2026-12-11' };
const now = new Date('2026-12-14T12:00:00+01:00');
const base = { date: now, now, filters: { current: 'any', minKw: 0, ccsOnly: false }, research: [], profile: { visa: true, mastercard: true, applepay: true }, fxRates: ecb };
const DC = { filters: { current: 'dc', minKw: 50, ccsOnly: true } };
const stn = (op, groups, cc, { lat = 45.8, lon = 15.97, addr = 'Ulica grada Vukovara 37, Zagreb', name } = {}) => ({ id: 'x:' + op + JSON.stringify(groups) + lat, src: 'ocm', op, name: name || op, addr, lat, lon, cc, groups: groups.map(([cur, kw]) => ({ n: 2, cur, kw, conn: [cur === 'dc' ? 'ccs' : 'type2'], r: [] })), rates: [], extra: [] });
const run = (st, mine = {}, extra = {}) => offersFor(st, { ...base, contracts: { catalog, mine }, ...extra });
const of = (r, id) => r.all.find(o => o.providerId === id);
const car0 = { ...CAR_DEFAULTS, lossPct: 0, tempC: 20 };

test('Kontrollrechnung HEP ELEN: außerhalb der Autobahn, 50 kW, 40 kWh, 70 min Belegung = 19,80 €', () => {
  const o = of(run(stn('ELEN', [['dc', 50]], 'HR'), {}, DC), 'elen');
  assert.equal(o.energy, 0.48); assert.deepEqual(o.minute, { v: 0.06, from: 60 });
  assert.equal(priceClass(o), 'hint', 'ohne automatische Bestätigung: unverbindlich');
  const conf = offersFor(stn('ELEN', [['dc', 50]], 'HR'), { ...base, ...DC, contracts: { catalog: { ...catalog, status: { 'elen/adhoc': { ok: true, at: now.toISOString() } } }, mine: {} } });
  assert.equal(priceClass(of(conf, 'elen')), 'ok', 'Preisliste automatisch bestätigt + Zahlungsweg (QR/Karte) im Profil -> bestätigt');
  const k = costOf(o, { energyKWh: 40, kw: 50, current: 'dc', car: car0, occupancyMin: 70 });
  assert.equal(Math.round(k.total * 100) / 100, 19.80);
});

test('Kontrollrechnung Petrol Kroatien: Ad-hoc, 150 kW, 40 kWh, 50 min = 30,70 €', () => {
  const o = of(run(stn('PETROL', [['dc', 150]], 'HR'), {}, DC), 'petrol');
  assert.equal(o.energy, 0.73); assert.deepEqual(o.minute, { v: 0.15, from: 40 });
  const k = costOf(o, { energyKWh: 40, kw: 150, current: 'dc', car: car0, occupancyMin: 50 });
  assert.equal(Math.round(k.total * 100) / 100, 30.70);
});

test('Leistungsgrenzen 22 / 50 / 99 / 100 kW und unbekannte Leistung', () => {
  assert.equal(of(run(stn('ELEN', [['ac', 22]], 'HR')), 'elen').energy, 0.37);
  assert.equal(of(run(stn('ELEN', [['dc', 50]], 'HR'), {}, DC), 'elen').energy, 0.48);
  assert.equal(of(run(stn('ELEN', [['dc', 150]], 'HR'), {}, DC), 'elen'), undefined, 'außerhalb der Autobahn über 50 kW: keine Preisklasse veröffentlicht -> kein Preis');
  const ua = of(run(stn('ELEN', [['ac', null]], 'HR')), 'elen');
  assert.equal(ua.energy, 0.48); assert.equal(ua.upTo, true, 'AC-Leistung unbekannt: beide AC-Klassen veröffentlicht -> nur Obergrenze, keine geratene Klasse');
  const rome = { lat: 45.49, lon: 12.24, addr: 'Via Torino 1, Mestre' }, day = { date: new Date('2026-12-15T12:00:00+01:00') };
  const enel = kw => of(run(stn('Enel X', [['dc', kw]], 'IT', rome), { enelx: 'ppu' }, { ...DC, ...day }), 'enelx');
  assert.equal(enel(99).energy, 0.79); assert.equal(enel(99).upTo, false);
  assert.equal(enel(100).energy, 0.82); assert.equal(enel(100).upTo, true, '100 kW zwischen „fino a 99“ und „oltre 100“: Obergrenze');
  assert.equal(enel(150).energy, 0.82); assert.equal(enel(150).upTo, false);
});

test('Enel Tag-/Nachtpreise in italienischer Ortszeit (Winter- und Sommerzeit), Fremdbetreiber ohne Nachtpreis', () => {
  const rome = { lat: 45.49, lon: 12.24, addr: 'Via Torino 1, Mestre' };
  const at = (iso, grp, op = 'Enel X') => of(run(stn(op, [grp], 'IT', rome), { enelx: 'ppu' }, { date: new Date(iso), filters: { current: grp[0], minKw: 0, ccsOnly: false } }), 'enelx')?.energy;
  assert.equal(at('2026-12-15T12:00:00+01:00', ['ac', 22]), 0.73);
  assert.equal(at('2026-12-15T21:30:00+01:00', ['ac', 22]), 0.57);
  assert.equal(at('2026-12-15T20:30:00+01:00', ['dc', 150]), 0.82, 'HPC-Nacht erst ab 21 Uhr');
  assert.equal(at('2026-12-15T21:30:00+01:00', ['dc', 150]), 0.61);
  assert.equal(at('2026-07-15T18:30:00Z', ['ac', 22]), 0.57, '20:30 Sommerzeit (UTC+2) = Nacht');
  assert.equal(at('2026-07-15T17:30:00Z', ['ac', 22]), 0.73, '19:30 Sommerzeit = Tag');
  assert.equal(at('2026-12-15T21:30:00+01:00', ['ac', 22], 'Be Charge (Italy)'), 0.73, 'Nachtpreise nicht auf andere Betreiber übertragen');
});

test('Zeitangaben: Ortszeit der Station, gleiche Angabe überall, Kennzeichnung bei abweichender Gerätezeit', () => {
  const d = new Date('2026-12-15T08:00:00Z');
  assert.equal(clock(d, 'Europe/Rome'), '09:00'); assert.equal(clock(d, 'Europe/London'), '08:00');
  assert.equal(timeAt(d, 'Europe/Rome'), process.env.TZ === 'Europe/Rome' || process.env.TZ === 'Europe/Berlin' ? '09:00' : '09:00 Ortszeit');
  // Udine-Fall: Fahrertarif 0,30 bis 09:00, danach 0,49 – Text nennt durchgehend 09:00 (Ortszeit)
  const rows = [[...Array(9).fill(0.3), ...Array(12).fill(0.49), 0.3, 0.3, 0.3]];
  const hour = t => +clock(t, 'Europe/Rome').slice(0, 2);
  const o = { kind: 'tesla', kwiRows: rows, tz: 'Europe/Rome', priceAt: t => rows[0][hour(t)] };
  const w = windowInfo(o, new Date('2026-12-15T06:30:00Z'));
  assert.match(w.text, /Jetzt 0,30 €\/kWh bis 09:00, danach 0,49/); assert.match(w.short, /^bis 09:00( Ortszeit)?, danach 0,49/);
});

test('Neogy Direktzahlung: Südtirol 0,55 vs. übriges Italien ≤ 0,98; günstigere Direktzahlung trotz Enel-App (Ersparnis 22,50 € bei 50 kWh)', () => {
  const bz = placeStation(geo, stn('Neogy', [['dc', 150]], '', { lat: 46.4983, lon: 11.3548, addr: 'Via Galvani, Bozen' }));
  assert.equal(bz.cc, 'IT'); assert.equal(bz.regions['IT-BZ'], true);
  const r = run(bz, { enelx: 'ppu' }, DC);
  assert.equal(of(r, 'neogy').energy, 0.55); assert.equal(of(r, 'enelx').energy, 1.0);
  assert.equal(r.best.providerId, 'neogy', 'günstigere Direktzahlung wird bewertet');
  assert.equal(Math.round((of(r, 'enelx').energy - of(r, 'neogy').energy) * 50 * 100) / 100, 22.5);
  const tn = placeStation(geo, stn('Neogy', [['dc', 150]], '', { lat: 46.0679, lon: 11.1211, addr: 'Via Brennero, Trento' }));
  assert.equal(tn.regions['IT-BZ'], false); const o = of(run(tn, {}, DC), 'neogy'); assert.equal(o.energy, 0.98); assert.equal(priceMark(o), '≤ 0,98');
  const ac = of(run(tn, {}, { filters: { current: 'ac', minKw: 0 } }), 'neogy'); assert.equal(ac, undefined, 'Station ohne AC-Ladepunkt: kein AC-Preis');
});

test('Länderzuordnung aus Koordinaten: fehlend, widersprüchlich, grenznah, nie aus dem Suchort', () => {
  assert.equal(countryAt(geo, 45.815, 15.982), 'HR'); assert.equal(countryAt(geo, 46.056, 14.506), 'SI'); assert.equal(countryAt(geo, 47.376, 8.54), 'CH');
  assert.equal(countryAt(geo, 47.0035, 11.5065), null, 'Brennerpass (Grenze) -> unbekannt');
  const wrong = placeStation(geo, stn('Alperia', [['dc', 50]], 'AT', { lat: 46.4983, lon: 11.3548 }));
  assert.equal(wrong.cc, 'IT'); assert.equal(wrong.ccWas, 'AT');
  const afir = placeStation(geo, { ...stn('X', [['dc', 50]], 'DE', { lat: 47.56, lon: 7.59 }), src: 'afir' });
  assert.equal(afir.cc, 'DE', 'amtliche Registerangabe wird nicht überschrieben');
});

test('Autobahn/Nicht-Autobahn (HEP ELEN): Rastplatzliste, Straßenadresse, unklare Lage = Obergrenze', () => {
  const mw = of(run(stn('ELEN', [['dc', 150]], 'HR', { addr: 'Lučko Jug, A3' }), {}, DC), 'elen');
  assert.equal(mw.energy, 0.82); assert.deepEqual(mw.minute, { v: 0.14, from: 45 });
  assert.equal(of(run(stn('ELEN', [['dc', 50]], 'HR', { addr: 'Trg Luke Botića 1, 10000 Zagreb', name: 'ELEN Botićev trg' }), {}, DC), 'elen').energy, 0.48, '„Botića 1“ ist keine Autobahn A1');
  assert.equal(of(run(stn('ELEN', [['dc', 50]], 'HR', { addr: 'Novi Zagreb - zapad', name: 'Odmorište Plitvice - jug' }), {}, DC), 'elen').energy, 0.60, 'Odmorište = Autobahnrastplatz');
  const un = of(run(stn('ELEN', [['ac', 22]], 'HR', { addr: 'Zagreb' }), {}), 'elen');
  assert.equal(un.energy, 0.44); assert.equal(un.upTo, true);
  assert.equal(of(run(stn('ELEN', [['dc', 150]], 'HR', { addr: 'Zagreb' }), {}, DC), 'elen'), undefined, 'Lage unklar über 50 kW: kein Preis ableitbar');
});

test('Neue Ad-hoc-Tarife: je ein positiver und ein negativer Zuordnungstest', () => {
  const cases = [
    ['omv', stn('OMV', [['dc', 150]], 'AT', { lat: 48.2, lon: 16.37 }), 0.69, stn('SMATRICS', [['dc', 150]], 'AT', { lat: 48.2, lon: 16.37 })],
    ['freetox', stn('Free To X', [['dc', 300]], 'IT', { lat: 44.5, lon: 11.3 }), 0.79, stn('Free To X', [['dc', 300]], 'DE', { lat: 49.4, lon: 11.1 })],
    ['fastned', stn('Fastned', [['dc', 300]], 'BE', { lat: 50.85, lon: 4.35 }), 0.77, stn('Allego', [['dc', 300]], 'BE', { lat: 50.85, lon: 4.35 })],
    ['petrol', stn('PETROL', [['dc', 150]], 'SI', { lat: 46.05, lon: 14.5 }), 0.73, stn('MOL', [['dc', 150]], 'SI', { lat: 46.05, lon: 14.5 })],
    ['elen', stn('ELEN', [['dc', 50]], 'HR'), 0.48, stn('ELEN', [['dc', 50]], 'SI', { lat: 46.05, lon: 14.5 })],
    ['neogy', placeStation(geo, stn('Neogy', [['ac', 22]], '', { lat: 46.4983, lon: 11.3548 })), 0.45, stn('Neogy', [['ac', 22]], 'AT', { lat: 47.26, lon: 11.39 })],
  ];
  for (const [id, pos, price, neg] of cases) {
    const f = pos.groups[0].cur === 'dc' ? DC : { filters: { current: 'ac', minKw: 0 } };
    assert.equal(of(run(pos, {}, f), id)?.energy, price, id + ' positiv');
    assert.equal(of(run(neg, {}, f), id), undefined, id + ' negativ');
  }
  const ch = of(run(stn('Fastned', [['dc', 300]], 'CH', { lat: 47.4, lon: 8.5 }), {}, DC), 'fastned');
  assert.ok(Math.abs(ch.energy - 0.75 / 0.9297) < 1e-9); assert.equal(ch.currency, 'CHF');
  assert.equal(of(run(stn('OMV', [['ac', 22]], 'AT', { lat: 48.2, lon: 16.37 }), {}, { filters: { current: 'ac', minKw: 0 } }), 'omv'), undefined, 'OMV: kein AC-Ad-hoc-Preis veröffentlicht');
  const ftx = of(run(stn('Free To X', [['dc', 300]], 'IT', { lat: 44.5, lon: 11.3 }), {}, DC), 'freetox');
  assert.equal(ftx.upTo, true); assert.equal(ftx.preauth, 60); assert.equal(ftx.payBasis, null); assert.deepEqual(ftx.methods, ['terminal-cc', 'contactless', 'applepay', 'googlepay']);
});

test('Preisqualität: bestätigt / unverbindlich / Obergrenze / veraltet / unbekannt; Kennzeichnung und Empfehlungstext', () => {
  assert.equal(priceClass({ energy: 0.5, status: STATUS.OK, payOk: true }), 'ok');
  assert.equal(priceClass({ energy: 0.5, status: STATUS.OK, payOk: null }), 'hint');
  assert.equal(priceClass({ energy: 0.3, status: STATUS.HINT, payOk: true }), 'hint');
  assert.equal(priceClass({ energy: 0.79, upTo: true, status: STATUS.HINT, payOk: true }), 'cap');
  assert.equal(priceClass({ energy: 0.5, status: STATUS.OLD }), 'old'); assert.equal(priceClass({ energy: null, status: STATUS.UNK }), 'unk');
  assert.equal(priceMark({ energy: 0.3, status: STATUS.HINT, payOk: true }), '≈ 0,30'); assert.equal(priceMark({ energy: 0.79, upTo: true, status: STATUS.HINT }), '≤ 0,79');
  const car = { energyKWh: 50, comfortPct: 15, current: 'dc', minKw: 50 };
  const mk = (id, total, o) => ({ st: { id, op: 'Op' + id, lat: 46 + total / 100, lon: 13, maxKw: 150 }, cur: 'dc', payOk: true, useOk: true, offer: { energy: total / 50, kind: 'tesla', payOk: true, ...o }, offers: [], cost: { total, minutes: 30 }, detourKm: 1, avail: { kind: 'unk' } });
  const recs = recommend([mk('t', 15, { status: STATUS.HINT, why: 'Kilowatt Index, geprüft vor 5 Tagen' })], { mode: 'place', car });
  assert.match(recs[0].label, /Preis unverbindlich/); assert.equal(recs[0].pclass, 'hint'); assert.match(recs[0].why, /unverbindlicher Hinweis/);
});

test('Veralteter Tesla-Preis wird nicht als aktuell gewertet; Leistung/Preis nicht aus verschiedenen Ladepunkten', () => {
  const kwi = { T: [Array(24).fill(0.3)], N: [Array(24).fill(0.41)], tz: 'Europe/Rome', cur: 'EUR', checked: '2026-12-01T10:00:00Z', model: 'fixed', u: 'x' };
  const st = { ...stn('Tesla', [['dc', 250]], 'IT', { lat: 46.08, lon: 13.18 }), isTesla: true, kwi };
  const r = offersFor(st, { ...base, ...DC, profile: { tesla: true } });
  assert.equal(r.all.find(o => o.kind === 'tesla').status, STATUS.OLD); assert.equal(r.best, null);
  const mixed = run(stn('PETROL', [['ac', 22], ['dc', 150]], 'SI', { lat: 46.05, lon: 14.5 }));
  const p = of(mixed, 'petrol'); assert.equal(p.energy, 0.41); assert.deepEqual(p.grp, { kw: 22, cur: 'ac' }, 'AC-Preis gehört zum 22-kW-Ladepunkt, nicht zum 150-kW-Ladepunkt');
});

test('Unbekannte Leistung: Obergrenze nur bei lückenloser Abdeckung aller Leistungsklassen; 100 kW bei Fremdbetreibern', () => {
  const unk = (op, cc, o = {}) => ({ ...stn(op, [['unk', null]], cc, o), src: 'osm', supplement: true });
  const ne = run(unk('N-ERGIE Nürnberg', 'DE', { lat: 49.45, lon: 11.08, addr: 'Nürnberg' }), { nergie: 'strom' });
  const m = ne.all.find(o => o.providerId === 'nergie' && o.kind === 'contract');
  assert.ok(m, 'N-ERGIE: alle Klassen veröffentlicht -> Obergrenze'); assert.equal(m.energy, 0.52); assert.equal(m.upTo, true);
  assert.equal(of(run(stn('ELEN', [['dc', null]], 'HR'), {}), 'elen'), undefined, 'ELEN außerhalb Autobahn: Klasse über 50 kW fehlt -> keine Obergrenze');
  const at = of(run(stn('Atlante', [['dc', 100]], 'IT', { lat: 46.06, lon: 13.23, addr: 'Via Roma 1, Udine' }), { enelx: 'ppu' }, DC), 'enelx');
  assert.equal(at.energy, 0.88); assert.equal(at.upTo, true);
});
