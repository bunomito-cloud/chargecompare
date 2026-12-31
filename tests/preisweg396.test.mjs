// 3.9.6: Preisweg – gemeldete Gebühren, Betreiberschreibweisen und Küstenlage dürfen keinen Preis verlieren oder verfälschen (erfundene Werte)
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { evalRate, timeFee, listedOffer } from '../app/js/core.js';
import { operatorIds, contractOffers } from '../app/js/contracts.js';
import { prep, placeStation } from '../app/js/region.js';

const cat = JSON.parse(fs.readFileSync(new URL('../app/data/contracts/catalog.json', import.meta.url)));
const day = new Date('2026-06-10T10:00:00Z'), night = new Date('2026-06-10T23:30:00Z'), tz = 'Europe/Berlin';
const win = { in: [{ t: [['06:00', '22:00']] }] }, kwh = { t: 'kwh', v: 0.5 };

test('eine freie Vorstufe verschluckt die spätere Blockiergebühr nicht; außerhalb des Zeitfensters keine Gebühr', () => {
  const r = { p: [kwh, { t: 'min', v: 0 }, { t: 'min', v: 0.1, f: 240, w: win }] };
  assert.deepEqual(evalRate(r, day, tz).minute, { v: 0.1, from: 240, cap: null });
  assert.equal(evalRate(r, night, tz).minute.v, 0);
  assert.equal(evalRate({ p: [kwh, { t: 'idle', v: 0 }, { t: 'idle', v: 0.2, f: 30 }] }, day, tz).idle.v, 0.2);
});
test('gestaffelte Zeitgebühr wird je Stufe gerechnet', () => {
  const m = evalRate({ p: [kwh, { t: 'min', v: 0.16, f: 180 }, { t: 'min', v: 0.08, f: 120 }] }, day, tz).minute;
  assert.deepEqual(m, { v: 0.08, from: 120, cap: null, more: [{ v: 0.16, from: 180 }] });
  assert.equal(+timeFee(m, 200).toFixed(2), 8);
  assert.equal(timeFee(m, 100), 0);
});
test('Startgebühr je Ladevorgang einmal, nicht zusätzlich aus dem allgemeinen Eintrag; Pauschale ab Ladedauer ist keine Startgebühr', () => {
  assert.equal(evalRate({ p: [kwh, { t: 'flat', v: 2, w: win }, { t: 'flat', v: 2 }] }, day, tz).session, 2);
  assert.equal(evalRate({ p: [kwh, { t: 'flat', v: 0.3 }, { t: 'flat', v: 0.3 }, { t: 'base', v: 1 }] }, day, tz).session, 1.3);
  assert.equal(evalRate({ p: [kwh, { t: 'flat', v: 0.6, f: 240 }] }, day, tz).session, 0);
});
test('Schreibweisen desselben Betreibers treffen denselben Tarif, andere Firmen nicht', () => {
  const grp = [{ cur: 'ac', kw: 22, n: 2, r: [] }], price = (op, cc, mine) => contractOffers({ op, cc, groups: grp, rates: [] }, grp, cat, mine, day).some(o => o.energy != null);
  for (const op of ['Enel X', 'EnelX', 'EnelX Way', 'Enel X Way', 'EnelWay', 'Enel']) assert.ok(price(op, 'IT', { enelx: 'ppu' }), op);
  for (const op of ['Salzburg AG', 'SalzburgAG']) assert.ok(price(op, 'AT', { salzburgag: 'easy' }), op);
  assert.ok(!price('Enelight', 'IT', { enelx: 'ppu' }));
  for (const [op, id] of [['da-emobil', 'daemobil'], ['ELaden.tirol', 'eladentirol'], ['EnergieAG', 'energieag']]) assert.ok(operatorIds({ op, cc: 'AT' }, cat.operators).includes(id), op);
});
test('Küstenpunkt knapp im Meer bekommt das einzige Land der Umgebung; an der Grenze weiterhin keines', () => {
  const sq = (w, e) => [w, 40, e, 40, e, 41, w, 41];
  const g = prep({ countries: { IT: [sq(10, 11)], FR: [sq(11.02, 12)] }, regions: {}, tol_km: 1 }), at = lon => placeStation(g, { lat: 40.5, lon, src: 'osm', cc: '' }).cc;
  assert.equal(at(9.995), 'IT'); // westlich der Küste (Meer)
  assert.equal(at(11.01), '');   // zwischen zwei Ländern
});
test('Als Preis der Station wird weder der Fremdfahrzeugpreis eines Tesla-Standorts noch ein auffälliger Preis genannt', () => {
  assert.equal(listedOffer([{ energy: 0.55, kind: 'tesla-adhoc' }], { isTesla: true }), undefined);
  assert.equal(listedOffer([{ energy: 2.5, kind: 'adhoc', sanity: 'x' }], {}), undefined);
  assert.equal(listedOffer([{ energy: 0.55, kind: 'adhoc' }], {}).energy, 0.55);
});
test('Staffelenden, spätere 0-€-Stufe, allgemeine erste Stufe und Startgebühr „ab Minute 2“', () => {
  const fee = (p, min) => +timeFee(evalRate({ p: [kwh, ...p] }, day, tz).minute, min).toFixed(2);
  assert.equal(fee([{ t: 'min', v: 0.1, f: 60, to: 210 }], 400), 15);
  assert.equal(fee([{ t: 'min', v: 0.15, f: 241 }, { t: 'min', v: 0, f: 407 }], 600), 24.9);
  assert.equal(fee([{ t: 'min', v: 0.02 }, { t: 'min', v: 0.02, f: 180, w: win }], 60), 1.2);
  assert.equal(evalRate({ p: [kwh, { t: 'base', v: 0.5, f: 2 }] }, day, tz).session, 0.5);
  assert.equal(+evalRate({ p: [kwh, { t: 'flat', v: 0.8 }, { t: 'flat', v: 1.2 }] }, day, tz).session.toFixed(2), 2);
});
test('Bei gleicher Schwelle gilt die zuerst gemeldete Angabe; ein später Nachtrag erfindet keine Gebühr', () => {
  assert.equal(evalRate({ p: [{ t: 'min', v: 0 }, kwh, { t: 'min', v: 0.3, e: { fromKWh: 0 } }] }, day, tz).minute.v, 0);
});
