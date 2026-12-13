// 2.7 Ladeprotokoll – Soll-Ist-Vergleich (SYNTHETISCHE Testwerte, nur Rechenlogik)
import test from 'node:test'; import assert from 'node:assert/strict';
const mem = new Map();
globalThis.localStorage = { getItem: k => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) };
const J = await import('../app/js/journal.js');
const { exportAll, importAll } = await import('../app/js/store.js');
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);
const st = { id: 'afir:test', name: 'Teststation', op: 'Testbetreiber', addr: 'Teststr. 1', lat: 49.4, lon: 11 };
const o = { kind: 'adhoc', label: 'Ad-hoc', status: 'BESTÄTIGT', source: 'Mobilithek AFIR (via Ladekrone)', energy: 0.50, session: 1.00, minute: { v: 0.10, from: 0 }, payText: 'Karte' };
const k = { bought: 40, minutes: 25, energyCost: 20, timeFee: 2.5, total: 23.5 };

test('Prognose als unveränderliche Momentaufnahme', () => {
  mem.clear();
  const e = J.snapshot({ st, offer: o, cost: k, when: new Date('2026-12-13T12:00:00Z'), kindLabel: 'Ad-hoc ohne Registrierung' });
  J.addSnapshot(e);
  o.energy = 0.99; k.total = 99; // spätere Preisänderung
  const saved = J.loadJournal()[0];
  assert.equal(saved.forecast.energy, 0.50); assert.equal(saved.forecast.total, 23.5); assert.equal(saved.station.name, 'Teststation');
  o.energy = 0.50; k.total = 23.5;
});

test('Soll-Ist bei abweichender Lademenge: fixe Gebühr nicht skaliert, Zeitpreis nach tatsächlicher Dauer', () => {
  const id = J.loadJournal()[0].id;
  J.setActual(id, { kWh: '30', amount: '18.50', minutes: '20' });
  const v = J.evaluate(J.loadJournal()[0]);
  // normalisiert: 30 × 0,50 + 1,00 (fix) + 20 min × 0,10 = 18,00 €
  near(v.normalized, 18.00, 1e-9); near(v.original, 23.5); near(v.diff, 0.50, 1e-9); near(v.pct, 0.5 / 18 * 100, 1e-9);
  near(v.effective, 18.5 / 30, 1e-9); assert.equal(v.limited, false);
});

test('Fehlende Dauer bei Zeitpreis: Vergleich eingeschränkt gekennzeichnet', () => {
  mem.clear();
  const e = J.snapshot({ st, offer: o, cost: k, when: new Date(), kindLabel: 'Ad-hoc' }); J.addSnapshot(e);
  J.setActual(e.id, { kWh: 50, amount: 30 });
  const v = J.evaluate(J.loadJournal()[0]);
  near(v.normalized, 50 * 0.5 + 1 + 2.5, 1e-9); assert.equal(v.limited, true); assert.match(v.why[0], /ohne tatsächliche Ladedauer/);
});

test('Pflichtangaben, Beobachtung ohne Ladevorgang, Löschen, Aggregation mit Anzahl', () => {
  assert.throws(() => J.validateActual({ kWh: '', amount: 10 }), /kWh/);
  J.addObservation({ place: 'Teststation', note: 'Säule 2 defekt' });
  const ag = J.aggregate();
  assert.equal(ag.total.n, 1); assert.match(ag.total.note, /nur 1 Ladevorgang/); assert.equal(ag.groups[0].n, 1);
  const n0 = J.loadJournal().length; J.removeEntry(J.loadJournal()[0].id); assert.equal(J.loadJournal().length, n0 - 1);
});

test('Export kennzeichnet persönliche Daten, ohne API-Schlüssel; Import führt zusammen', () => {
  localStorage.setItem('cc2.settings', JSON.stringify({ ocmKey: 'GEHEIM-TEST', car: {} }));
  const t = exportAll();
  assert.ok(!t.includes('GEHEIM-TEST')); assert.match(t, /PERSÖNLICHE VERLAUFSDATEN/);
  const n = J.loadJournal().length;
  J.clearJournal(); assert.equal(J.loadJournal().length, 0);
  importAll(t); assert.equal(J.loadJournal().length, n);
  importAll(t); assert.equal(J.loadJournal().length, n, 'keine Doppelungen');
  assert.equal(JSON.parse(localStorage.getItem('cc2.settings')).ocmKey, 'GEHEIM-TEST', 'Schlüssel bleibt erhalten');
  assert.ok(!exportAll({ withJournal: false }).includes('journal'));
});
