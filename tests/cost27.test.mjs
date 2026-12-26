// 2.7 Rechentests (deterministisch). Alle Tarife hier sind SYNTHETISCH und dienen nur der Prüfung der Rechenlogik –
// sie werden nie veröffentlicht und nie als reale aktuelle Angebote angezeigt.
import test from 'node:test'; import assert from 'node:assert/strict';
import { costOf, recommend, CAR_DEFAULTS, STATUS, evalRate } from '../app/js/core.js';
import { changeDuring, billingRule, feeRisks, feeStatus } from '../app/js/tariff.js';

const car = { ...CAR_DEFAULTS, lossPct: 0 };
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);

test('Pflicht-Rechentests: 40 kWh zu 0,29 / 0,32 / 0,48 €/kWh', () => {
  for (const [p, want] of [[0.29, 11.60], [0.32, 12.80], [0.48, 19.20]]) {
    const k = costOf({ energy: p, session: 0, minute: null }, { energyKWh: 40, detourKm: 0, kw: 150, current: 'dc', car });
    near(k.total, want, 1e-9); near(k.energyCost, want, 1e-9); assert.equal(k.timeFee, 0); assert.equal(k.session, 0);
  }
});

test('Synthetischer Tarif: Energie + Startgebühr + Minutenpreis (geschätzte Dauer, nicht Nennleistung)', () => {
  const p = evalRate({ p: [{ t: 'kwh', v: 0.50 }, { t: 'base', v: 1.00 }, { t: 'min', v: 0.10 }] }, new Date('2026-12-13T12:00:00Z'));
  const k = costOf(p, { energyKWh: 40, detourKm: 0, kw: 150, current: 'dc', car });
  // 3.7.8: Dauer aus der Ladekurve (hier unabhängig integriert: 15 → 84,565 %, 57,5 kWh, 150 kW Station, 170 kW Fahrzeug), nicht aus der Nennleistung (16 min)
  const f = s => s <= 15 ? 1 : s <= 50 ? 1 - (s - 15) / 35 * 0.35 : s <= 80 ? 0.65 - (s - 50) / 30 * 0.35 : 0.30 - (s - 80) / 20 * 0.20, n = 5000, span = 40 / 57.5 * 100; let want = 0; for (let i = 0; i < n; i++) want += 40 / n / Math.min(150, 170 * f(15 + span * (i + 0.5) / n)) * 60;
  near(k.minutes, want, 0.05); assert.ok(want > 25 && want < 28, String(want));
  near(k.timeFee, k.minutes * 0.10, 1e-9);
  near(k.total, 20 + 1 + k.minutes * 0.10, 1e-9);
  // Minutenpreis erst ab 30 min: bei rund 26 min Ladedauer fällt nichts an (bedingt, nicht pauschal eingerechnet)
  const p2 = evalRate({ p: [{ t: 'kwh', v: 0.50 }, { t: 'min', v: 0.10, f: 30 }] }, new Date());
  assert.equal(costOf(p2, { energyKWh: 40, detourKm: 0, kw: 150, current: 'dc', car }).timeFee, 0);
  // AC: Fahrzeuggrenze 11 kW statt 22 kW Nennleistung
  near(costOf({ energy: 0.4, session: 0, minute: null }, { energyKWh: 22, detourKm: 0, kw: 22, current: 'ac', car }).minutes, 120, 1e-9);
});

// Preisverlauf: 0,40 bis 22:00 Ortszeit, danach 0,30 (synthetisch)
const priceAt = t => (+new Date(t) < +new Date('2026-12-13T22:00:00+01:00') ? 0.40 : 0.30);
const start = new Date('2026-12-13T21:55:00+01:00');

test('Tarifwechsel bei Tesla kurz nach Ladebeginn: Preis zum Anschlusszeitpunkt gilt', () => {
  const o = { kind: 'tesla', priceAt, kwiRows: [[0.4, 0.3]] };
  assert.equal(billingRule(o).rule, 'start');
  const ch = changeDuring(o, start, 30, 40);
  assert.ok(ch && ch.noEffect, 'Wechsel erkannt, aber ohne Wirkung');
  assert.match(ch.text, /ohne Wirkung/); assert.match(ch.text, /0,40 €\/kWh \(Preis bei Anschluss\)/);
  // die Regel wird nicht auf Fremdanbieter-/Roamingtarife übertragen
  assert.equal(billingRule({ kind: 'roaming' }).rule, 'unknown');
  assert.equal(billingRule({ kind: 'adhoc' }).rule, 'unknown');
});

test('Tarifwechsel bei Betreiber mit unbekannter Abrechnungsregel: Unsicherheit und Spanne statt exakter Prognose', () => {
  const o = { kind: 'adhoc', priceAt, window: true };
  const ch = changeDuring(o, start, 30, 40);
  assert.ok(ch && !ch.noEffect);
  assert.match(ch.text, /nicht veröffentlicht/); assert.match(ch.text, /keine exakte Prognose/);
  assert.match(ch.text, /zwischen 12,00 € und 16,00 €/); // 40 kWh × 0,30 … 0,40
  assert.match(ch.text, /gerechnet: 16,00 €/);
});

test('Tesla-Überlastungsgebühr: Warnung erst ab geplantem Ladeende ≥ 80 %, sonst nur Hinweis nach Ladeende; nie in Gesamtkosten', () => {
  const o = { kind: 'tesla', idleNote: 'Blockiergebühr bis 0,50 €/min bei Auslastung' };
  const hi = feeRisks(o, { endPct: 85 }), lo = feeRisks(o, { endPct: 60 }), none = feeRisks(o, {});
  assert.equal(hi.filter(x => x.level === 'warn').length, 1); assert.match(hi[0].text, /85 %/); assert.match(hi[0].text, /5 Minuten Karenz/);
  assert.equal(lo.filter(x => x.level === 'warn').length, 0); assert.equal(lo.length, 1); assert.match(lo[0].text, /Nach Ladeende/);
  assert.equal(none.filter(x => x.level === 'warn').length, 0);
  assert.match(lo[0].text, /0,50 €\/min/); assert.match(lo[0].text, /nicht in den Gesamtkosten/);
  assert.ok(!/Obergrenze \d/.test(lo[0].text), 'keine erfundene Obergrenze');
  // genau ein Hinweis zur Gebühr nach Ladeende – keine Doppelberechnung Blockier-/Überlastungsgebühr
  assert.equal(lo.filter(x => /Nach Ladeende/.test(x.text)).length, 1);
  // Kosten unverändert: bedingte Gebühren werden nicht eingerechnet
  near(costOf({ energy: 0.4, session: 0, minute: null }, { energyKWh: 40, detourKm: 0, kw: 250, current: 'dc', car }).total, 16);
  // Fremdanbieter: keine Tesla-Regel
  assert.equal(feeRisks({ kind: 'adhoc' }, { endPct: 90 }).length, 0);
});

test('Unbekannte Gebühren nie als 0 ausgegeben', () => {
  assert.equal(feeStatus({ source: 'Open Charge Map' }).known, false);
  assert.match(feeStatus({ source: 'Recherche' }).text, /nicht 0/);
  assert.equal(feeStatus({ source: 'Mobilithek AFIR (via Ladekrone)' }).known, true);
});

test('Empfehlungsvergleich: höherer Preis, kürzere Ladezeit, geringerer Umweg', () => {
  // A: 0,39 €/kWh, 50-kW-Säule (≈ 74 min), 12 km Umweg  |  B: 0,45 €/kWh, 300-kW-Säule (≈ 22 min), 1 km Umweg
  const mk = (id, p, kw, detourKm, op) => {
    const cost = costOf({ energy: p, session: 0, minute: null }, { energyKWh: 40, detourKm, kw, current: 'dc', car });
    return { st: { id, op, lat: 49.4 + id.length / 100, lon: 11, maxKw: kw }, offer: { energy: p, status: STATUS.OK, kind: 'adhoc' }, cost, detourKm, payOk: true, useOk: true };
  };
  const A = mk('a', 0.39, 50, 12, 'A'), B = mk('bb', 0.45, 300, 1, 'B');
  // Umweg geht als Energie in die Kosten ein: A lädt 40 + 12 × 0,16 = 41,92 kWh
  near(A.cost.bought, 41.92); near(A.cost.total, 41.92 * 0.39); near(B.cost.total, 40.16 * 0.45);
  const r = recommend([A, B], { mode: 'place', car });
  assert.equal(r[0].key, 'cheap'); assert.equal(r[0].c.st.id, 'a'); // günstigste bleibt sichtbar
  const f = r.find(x => x.key === 'fast'); assert.ok(f, 'Ladezeit + Umweg fließen in die bequeme Option ein');
  assert.equal(f.c.st.id, 'bb'); assert.match(f.why, /min Standzeit inkl\. Umweg/);
  // Komfortgrenze 5 %: Aufpreis (18,07 vs. 16,35 = 10,5 %) zu hoch -> keine „bequemste“, günstigste bleibt
  const r2 = recommend([A, B], { mode: 'place', car: { ...car, comfortPct: 5 } });
  assert.ok(!r2.some(x => x.key === 'fast')); assert.equal(r2[0].c.st.id, 'a');
});
