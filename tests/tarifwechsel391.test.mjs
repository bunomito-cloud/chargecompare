// 3.9.1: Tarifwechsel zu einem Datum – ohne Lücke und ohne falschen Preis, in jeder Zeitzone von Station und Gerät, auch bei künftigen Änderungen und Zeitumstellung.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evalRate, lapsedRate, researchStatus, STATUS, stationTz, localParts } from '../app/js/core.js';
import { contractOffers } from '../app/js/contracts.js';
import { windowInfo, changeDuring } from '../app/js/tariff.js';
import { offersFor } from '../app/js/data.js';
import { tollModel } from '../app/js/tolls.js';

const DEVICES = ['Europe/Berlin', 'Europe/London', 'America/New_York', 'Asia/Tokyo'];
const onEach = fn => { const old = process.env.TZ; try { for (const z of DEVICES) { process.env.TZ = z; fn(z); } } finally { if (old === undefined) delete process.env.TZ; else process.env.TZ = old; } };
const Q = 9e5;
// Zeitpunkt „Ortstag Mitternacht“ einer Zeitzone
const midnight = (ymd, tz) => { for (let t = Date.parse(ymd + 'T00:00:00Z') - 14 * 36e5; ; t += Q) if (localParts(new Date(t), tz).ymd === ymd) return t; };
const RULE = (energy, extra) => ({ scope: 'own', cur: 'any', energy, op: '^musterstrom', ...extra });
const CAT = (from, to) => ({ providers: [{ id: 'muster', name: 'Musterstrom', plans: [{ id: 'basis', name: 'Basis', type: 'adhoc', source: { quality: 'official', checked: to }, rules: [RULE(.49, { to }), RULE(.59, { from })] }] }] });
const ST = cc => ({ id: 'x:' + cc, src: 'osm', op: 'Musterstrom', name: 'Musterstrom', cc, lat: 47.07, lon: 15.44, groups: [{ cur: 'dc', kw: 150, n: 2, conn: ['ccs'], r: [] }], rates: [] });
const adhoc = (st, cat, t) => contractOffers(st, st.groups, cat, {}, new Date(t), {}, new Date(t)).filter(o => o.kind === 'adhoc' && o.energy != null);

test('Tarifkatalog: am Wechseltag gilt ab 0 Uhr Ortszeit genau ein Preis – für jede Station und jedes Gerät', () => {
  onEach(dev => {
    for (const cc of ['DE', 'AT', 'GB', 'FI', 'PT']) for (const [to, from] of [['2026-12-31', '2027-01-01'], ['2027-03-27', '2027-03-28'], ['2027-06-30', '2027-07-01'], ['2027-10-30', '2027-10-31']]) {
      const st = ST(cc), m = midnight(from, stationTz(st)), cat = CAT(from, to);
      for (let t = m - 4 * 36e5; t < m + 4 * 36e5; t += Q) {
        const o = adhoc(st, cat, t); assert.equal(o.length, 1, `${dev}/${cc} ${from} ${new Date(t).toISOString()}: ${o.length} Preise`);
        assert.equal(o[0].energy, t < m ? .49 : .59, `${dev}/${cc} ${new Date(t).toISOString()}`);
      }
      assert.equal(adhoc(st, cat, m - 1)[0].energy, .49); assert.equal(adhoc(st, cat, m)[0].energy, .59);
    }
  });
});

test('Ausgelieferter Tarifkatalog: kein datierter Tarifwechsel hat eine Lücke oder Überschneidung', () => {
  const cat = JSON.parse(readFileSync(new URL('../app/data/contracts/catalog.json', import.meta.url))), day = (s, n) => new Date(Date.parse(s) + n * 864e5).toISOString().slice(0, 10), sig = r => JSON.stringify(['scope', 'op', 'ops', 'opIds', 'cc', 'cur', 'minKw', 'maxKw', 'motorway', 'region', 'notRegion'].map(k => r[k] ?? null));
  let n = 0;
  for (const p of cat.providers) for (const pl of p.plans) for (const r of pl.rules || []) {
    for (const k of ['from', 'to']) if (r[k]) assert.match(r[k], /^\d{4}-\d\d-\d\d$/, `${p.id}/${pl.id}: Datum ohne Uhrzeit`);
    if (r.from && r.to) assert.ok(r.from <= r.to, `${p.id}/${pl.id}`);
    if (!r.to) continue; const same = pl.rules.filter(x => x !== r && sig(x) === sig(r) && x.from);
    if (same.length) { n++; assert.ok(same.some(x => x.from === day(r.to, 1)), `${p.id}/${pl.id}: nach ${r.to} beginnt kein Nachfolger am Folgetag`); }
  }
  assert.ok(n >= 15, `nur ${n} Tarifwechsel gefunden`);
});

test('Der Wechsel ist vorher sichtbar: Zeitfenster und Ladevorgang über Mitternacht nennen den neuen Preis', () => {
  onEach(() => {
    const st = ST('AT'), m = midnight('2027-01-01', 'Europe/Vienna'), at = new Date(m - 6e5), o = adhoc(st, CAT('2027-01-01', '2026-12-31'), at)[0];
    assert.equal(o.priceAt(new Date(m)), .59); assert.equal(o.priceAt(new Date(m - 1)), .49);
    const w = windowInfo(o, at); assert.equal(+w.next.at, m); assert.equal(w.next.energy, .59);
    const c = changeDuring(o, at, 30, 40); assert.equal(+c.at, m); assert.equal(c.energy, .59);
    const früh = adhoc(st, CAT('2027-01-01', '2026-12-31'), m - 3 * 864e5)[0]; assert.equal(windowInfo(früh, new Date(m - 3 * 864e5)).timed, false, 'drei Tage vorher kein Zeitfenster');
  });
});

const kwh = (v, w) => ({ t: 'kwh', v, ...(w ? { w } : {}) });
test('Gemeldete Preise ohne Zeitzone gelten in der Ortszeit der Station, nicht des Geräts', () => {
  const r = { p: [kwh(.40, { s: '2026-10-01T00:00:00', e: '2026-12-31T23:59:59' }), kwh(.45, { s: '2027-01-01T00:00:00' })] };
  onEach(dev => { for (const tz of ['Europe/Amsterdam', 'Europe/London', 'Europe/Helsinki']) {
    const m = midnight('2027-01-01', tz);
    for (const [dt, v] of [[-36e5, .40], [-500, .40], [0, .45], [1, .45], [36e5, .45]]) assert.equal(evalRate(r, new Date(m + dt), tz)?.energy, v, `${dev}/${tz} ${dt}`);
  } });
});

test('Enddatum = Beginn des Nachfolgers: am Wechseltag zählt nur der neue Preis; ohne Nachfolger ist der Endtag eingeschlossen', () => {
  onEach(() => {
    const two = { p: [kwh(.30, { s: '2026-12-30T00:00:00', e: '2026-12-31T23:59:59' }), kwh(.20, { s: '2026-12-31T00:00:00', e: '2027-01-01T23:59:59' })] }, one = { p: [kwh(.30, { s: '2026-12-30T00:00:00', e: '2026-12-31T23:59:59' })] };
    const at = s => new Date(s);
    assert.equal(evalRate(two, at('2026-12-30T12:00:00+01:00'), 'Europe/Amsterdam').energy, .30);
    assert.equal(evalRate(two, at('2026-12-31T12:00:00+01:00'), 'Europe/Amsterdam').energy, .20, 'vorher galt der höhere, abgelaufene Preis');
    // Verkettete Tage: das Ende ist ausschließlich gemeint, auch beim letzten Glied – dort gilt der Grundpreis des Tarifs oder, ohne ihn, der letzte Preis als abgelaufen
    const last = at('2027-01-01T12:00:00+01:00'); assert.equal(evalRate(two, last, 'Europe/Amsterdam'), null); assert.equal(lapsedRate(two, last, 'Europe/Amsterdam').energy, .20);
    assert.equal(evalRate({ p: [...two.p, kwh(.90)] }, last, 'Europe/Amsterdam').energy, .90, 'Tagespreis des Vortags galt sonst weiter');
    const tag = { in: [{ t: [['07:00', '22:00']] }] }, nacht = { in: [{ t: [['22:00', '24:00'], ['00:00', '07:00']] }] }, dn = { p: [kwh(.30), kwh(.60, { ...tag, s: '2026-10-01T00:00:00', e: '2026-12-31T23:59:59' }), kwh(.45, { ...nacht, s: '2026-12-31T00:00:00' })] };
    assert.equal(evalRate(dn, at('2026-12-31T12:00:00+01:00'), 'Europe/Amsterdam').energy, .60, 'Beginn eines Nachtpreises beendet nicht den Tagpreis'); assert.equal(evalRate(dn, at('2026-12-31T23:00:00+01:00'), 'Europe/Amsterdam').energy, .45); assert.equal(evalRate(dn, last, 'Europe/Amsterdam').energy, .30);
    const min = (v, w) => ({ t: 'min', v, w }), q = { p: [kwh(.55, { s: '2026-10-01T00:00:00', e: '2027-01-01T23:59:59' }), min(.02, two.p[0].w), min(.03, two.p[1].w)] }; assert.equal(evalRate(q, last, 'Europe/Amsterdam')?.energy, .55, 'Tageskette der Zeitgebühr beendet nicht den Quartalspreis');
    assert.equal(evalRate(one, at('2026-12-31T12:00:00+01:00'), 'Europe/Amsterdam').energy, .30);
    assert.equal(evalRate(one, at('2027-01-01T00:00:00+01:00'), 'Europe/Amsterdam'), null);
  });
});

test('Angaben mit Zeitzone: genau ein Preis zum Wechselzeitpunkt, gleiche Grenze auf jedem Gerät', () => {
  const r = { p: [kwh(.40, { e: '2026-12-31T23:00:00Z' }), kwh(.45, { s: '2026-12-31T23:00:00Z' })] }, r2 = { w: { s: '2026-12-31T23:00:00Z' }, p: [kwh(.36)] }, t = Date.parse('2026-12-31T23:00:00Z');
  onEach(() => {
    assert.equal(evalRate(r, new Date(t - 1)).energy, .40); assert.equal(evalRate(r, new Date(t)).energy, .45);
    assert.equal(evalRate({ p: [r.p[0]] }, new Date(t)), null, 'zum Ende gilt der alte Preis nicht mehr'); assert.equal(evalRate(r2, new Date(t - 1)), null); assert.equal(evalRate(r2, new Date(t)).energy, .36);
  });
});

test('Fehlendes Nachtfenster: der Preis steht im Text derselben Betreibermeldung – keine Lücke; ohne Bestätigung durch den Tagespreis kein Preis', () => {
  const alt = n => `Day (07:00-23:00): 0.62 EUR/kWh + 0.05 EUR per 1 min Night (23:00-07:00): ${n} EUR/kWh`, day = kwh(.6183, { in: [{ t: [['07:00', '23:00']] }] }), at = h => new Date(`2026-12-31T${h}:30:00+01:00`), E = (r, h) => evalRate(r, at(h), 'Europe/Amsterdam')?.energy ?? null;
  assert.equal(E({ p: [day], alt: alt('0.62') }, '12'), .6183); assert.equal(E({ p: [day], alt: alt('0.62') }, '23'), .6183); assert.equal(E({ p: [day], alt: alt('0.49') }, '02'), .49);
  assert.equal(E({ p: [day] }, '23'), null); assert.equal(E({ p: [kwh(.51, day.w)], alt: alt('0.49') }, '23'), null, 'Text ohne MwSt-Bezug zum gemeldeten Preis');
  // nur die eine eindeutige Form; jeder Zusatz macht den Text unbrauchbar (Befund der Gegenprüfung)
  for (const t of ['Day (07:00-23:00): 0.62 EUR/kWh Night (23:00-07:00): 0.62 EUR/kWh + 0.20 EUR per 1 min', 'Day (07:00-23:00): 0.62 EUR/kWh Night (23:00-07:00): 0.62 EUR/kWh + 2.00 EUR per session', 'AC Day (07:00-23:00): 0.62 EUR/kWh AC Night (23:00-07:00): 0.35 EUR/kWh DC Night (23:00-07:00): 0.55 EUR/kWh', 'Night (23:00-07:00): 0.62 EUR/kWh', 'Day (07:00-22:00): 0.62 EUR/kWh Night (23:00-07:00): 0.62 EUR/kWh', 'Weekend Day (07:00-23:00): 0.62 EUR/kWh Night (23:00-07:00): 0.62 EUR/kWh']) assert.equal(E({ p: [day], alt: t }, '23'), null, t);
  assert.equal(E({ p: [kwh(.6183, { ...day.w, e: '2026-12-30T23:59:59' })], alt: alt('0.62') }, '23'), null, 'abgelaufener Tarif lebt nicht über den Text weiter');
});

test('Zeitumstellung: jede Viertelstunde des Umstellungstags hat genau den veröffentlichten Tagespreis', () => {
  const r = { p: [kwh(.30, { in: [{ t: [['00:00', '06:00']] }] }), kwh(.50, { in: [{ t: [['06:00', '24:00']] }] })] };
  onEach(() => { for (const [d, h] of [['2027-03-28', 23], ['2027-10-31', 25]]) {
    const a = midnight(d, 'Europe/Berlin'); let n = 0, low = 0;
    for (let t = a; localParts(new Date(t), 'Europe/Berlin').ymd === d; t += Q) { const p = evalRate(r, new Date(t), 'Europe/Berlin'); assert.ok(p, new Date(t).toISOString()); n++; if (p.energy === .30) low++; }
    assert.equal(n, h * 4); assert.equal(low, (h - 18) * 4);
  } });
});

test('Abgelaufener Preis ohne gemeldeten Nachfolger: mit Enddatum gezeigt, nie im Vergleich; sehr alte Preise gar nicht', () => {
  const rate = { u: '2026-12-31T01:00:00Z', vq: 'incl', p: [kwh(.49, { s: '2026-10-01T00:00:00', e: '2026-12-31T23:59:59' })] };
  const st = { ...ST('NL'), src: 'ndw', gen: '2027-01-01T05:00:00Z', rates: [rate], groups: [{ cur: 'dc', kw: 150, n: 2, conn: ['ccs'], r: [0] }] };
  const run = iso => offersFor(st, { date: new Date(iso), now: new Date(iso), filters: { current: 'dc', minKw: 50 }, research: [], profile: {}, fxRates: {} });
  const vor = run('2026-12-31T22:30:00Z'), nach = run('2027-01-01T06:00:00Z');
  assert.equal(vor.best?.energy, .49); assert.equal(nach.best, null);
  const o = nach.all.find(x => x.energy === .49); assert.ok(o, 'letzter Preis bleibt sichtbar'); assert.equal(o.status, STATUS.OLD); assert.match(o.why, /galt bis 31\.12\.2026.*neuer Preis liegt noch nicht vor/);
  assert.equal(lapsedRate(rate, new Date('2027-06-01T12:00:00Z'), 'Europe/Amsterdam'), null); assert.equal(lapsedRate({ p: [kwh(.5, { s: '2027-02-01T00:00:00' })] }, new Date('2027-01-01T12:00:00Z')), null, 'künftiger Preis ist nicht abgelaufen');
});

test('Eigene und recherchierte Preise: „gültig bis“ schließt den ganzen Ortstag der Station ein', () => {
  const e = { energy: .5, checked: '2026-12-30T10:00:00Z', validUntil: '2026-12-31', confidence: 'hinweis' };
  onEach(() => { for (const tz of ['Europe/Vienna', 'Europe/London']) { const m = midnight('2027-01-01', tz); assert.equal(researchStatus(e, new Date(m - 1), new Date(m - 1), tz).status, STATUS.HINT); assert.equal(researchStatus(e, new Date(m), new Date(m), tz).status, STATUS.OLD, tz); } });
});

test('Maut: Preisjahr und Vignettentage zählen nach Kalendertag in Mitteleuropa, nicht nach Gerätezeit', () => {
  const segments = [{ cc: 'AT', ref: 'A1', km: 200 }], prof = { pts: [{ lat: 48.2, lon: 16.3, km: 0 }, { lat: 47.8, lon: 13.0, km: 290 }], km: 290 };
  const v = (a, b) => tollModel({ segments, prof, when: new Date(a), backWhen: b && new Date(b) }).items.find(x => x.key === 'vig-AT');
  onEach(dev => {
    assert.equal(v('2026-12-31T23:30:00Z').lo, 9.8, `${dev}: 0:30 Uhr am 1.1.`); assert.equal(v('2026-12-31T22:30:00Z').lo, 9.6, dev);
    // 1. bis 11. Tag sind 11 Kalendertage, auch wenn weniger als zehnmal 24 h dazwischenliegen
    assert.match(v('2026-06-01T18:00:00+02:00', '2026-06-11T08:00:00+02:00').label, /× 2/, dev); assert.match(v('2026-06-01T18:00:00+02:00', '2026-06-10T20:00:00+02:00').label, /10-Tages-Vignette \(deckt/, dev);
  });
});
