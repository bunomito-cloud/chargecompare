// 2.27 Datenqualitäts-Firewall, offene Anforderungen: Zugang (FIRMENLADEN), Gesamtpreis-Validierung (Rohdaten-Befund 3,40*), Sprungmarken, Testvoraussetzungen.
// Rohdaten: unveränderte AFIR-Stationen aus der Nürnberger Kachel – geprüft über die allgemeinen Regeln (keine Adress-/Ortsausnahme).
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs';
import { normTile } from '../app/js/data.js';
import { accessClass, accessShown } from '../app/js/tariff.js';
import { costOf, effPerKWh, effSanity, PRICE_LIMITS, CAR_DEFAULTS, evalRate } from '../app/js/core.js';
const raw = JSON.parse(fs.readFileSync(new URL('./fixtures/afir-raw-nbg.json', import.meta.url), 'utf8')).stationen;
const byId = id => normTile(raw.find(s => s.id.endsWith(id)), 'afir');
test('FIRMENLADEN (AFIR-Rohdaten, Sigmundstr. 175/177): Betreibername „Firmenladen“ = nicht öffentlich nachweisbar → ausgeschlossen', () => {
  const st = byId('91115101');
  assert.match(st.op, /FIRMENLADEN/); assert.match(st.addr, /Sigmundstr\. 175\/177/);
  const acc = accessClass(st);
  assert.ok(['private', 'conflict'].includes(acc.cls), acc.cls);
  assert.ok(!accessShown(acc, true), 'auch mit Kundenfreigabe nie sichtbar');
});
test('Allgemeine Wirkung: Firmen-/Betriebs-Namen in jeder Quelle (afir, ocm, osm, fr, ch …) schließen aus – öffentliche Namen bleiben', () => {
  for (const src of ['afir', 'ocm', 'osm', 'fr', 'ch', 'ndw', 'odh', 'mobi'])
    for (const op of ['FIRMENLADEN', 'Firmenladestation GmbH', 'Firmenparkplatz Nord', 'Mitarbeiterladen', 'Fuhrpark Süd'])
      assert.ok(!accessShown(accessClass({ src, op, name: op, groups: [], usage: src === 'ocm' ? 'Public' : undefined }), true), `${src} ${op}`);
  for (const op of ['Stadtwerke Musterstadt', 'reev GmbH', 'Allego', 'Dorfladen eG', 'Firmenich Energie'])
    assert.ok(accessShown(accessClass({ src: 'afir', op, name: op, groups: [], reg: { k: 'reg', by: 'op' } }), false), op);
});
test('Rohdaten-Befund 3,40*: Minutengebühr ab Minute 30 (0,595 €/min) auf eine 4-h-AC-Ladung hochgerechnet ist kein bestätigter Preis', () => {
  const st = byId('DECPIL6871655');
  assert.deepEqual(raw.find(s => s.id.endsWith('DECPIL6871655')).r[0].p, [{ t: 'min', v: 0.595, f: 30 }, { t: 'kwh', v: 0.4701 }]);
  const offer = { energy: 0.4701, minute: { v: 0.595, from: 30, cap: null }, session: 0 };
  const car = { ...CAR_DEFAULTS, acMaxKw: 11 };
  const cost = costOf(offer, { energyKWh: 40, detourKm: 4, kw: st.groups[0].kw, current: 'ac', car });
  const eff = effPerKWh(cost);
  assert.ok(eff > 3 && eff < 3.6, `effektiv ${eff}`);
  assert.match(effSanity(eff), /Gesamtpreis inkl\. Zeit-\/Startgebühr/);
});
test('Gesamtpreis-Validierung global: plausible Tarife bleiben, auffällige entfallen (alle Quellen/Länder)', () => {
  const car = { ...CAR_DEFAULTS, acMaxKw: 11, dcMaxKw: 120 };
  const eff = (offer, cur, kw) => effPerKWh(costOf(offer, { energyKWh: 40, detourKm: 4, kw, current: cur, car }));
  assert.equal(effSanity(eff({ energy: 0.59 }, 'dc', 150)), null);
  assert.equal(effSanity(eff({ energy: 0.7616, minute: { v: 0.25, from: 45 } }, 'dc', 150)), null, 'Blockiergebühr nach Ladeende wirkt nicht bei schneller DC-Ladung');
  assert.equal(effSanity(eff({ energy: 0.45, session: 1 }, 'ac', 22)), null);
  assert.ok(effSanity(eff({ energy: 0.65, minute: { v: 0.238, from: 60 } }, 'ac', 22)), 'TotalEnergies-Rohdaten-Muster');
  assert.ok(effSanity(3.4) && effSanity(PRICE_LIMITS.effMax + 0.01) && !effSanity(PRICE_LIMITS.effMax) && !effSanity(null));
  const app = fs.readFileSync(new URL('../app/js/app.js', import.meta.url), 'utf8');
  assert.match(app, /effSanity\(effPerKWh\(cost\)\)/); assert.match(app, /status: STATUS\.UNK/);
  assert.match(app, /effPerKWh\(c\.cost\)/, 'Kartenpreis nutzt dieselbe Berechnung');
});
test('Sprungmarken „Zur Suche“/„Zur Karte“ in Ergebnisansicht, Tesla-Modus und Dialogen', () => {
  for (const p of ['../app/index.html', '../app/tesla/index.html']) {
    const h = fs.readFileSync(new URL(p, import.meta.url), 'utf8');
    assert.ok((h.match(/data-jump="search"/g) || []).length >= 4 && (h.match(/data-jump="map"/g) || []).length >= 4, p);
    const dlgs = h.split('<dialog').slice(1).filter(d => /dlgPrice|dlgSettings/.test(d.slice(0, 40)));
    assert.equal(dlgs.length, 2); for (const d of dlgs) assert.match(d.split('</dialog>')[0], /data-jump="map"/);
  }
  assert.match(fs.readFileSync(new URL('../app/js/app.js', import.meta.url), 'utf8'), /closest\('\[data-jump\]'\)/);
});
test('Testvoraussetzung Ortsverzeichnis wird automatisch bereitgestellt; Daten nicht eingecheckt', () => {
  assert.match(fs.readFileSync(new URL('./e2e-lib.mjs', import.meta.url), 'utf8'), /export function ensurePlaces/);
  assert.match(fs.readFileSync(new URL('../.gitignore', import.meta.url), 'utf8'), /app\/data\/places\//);
});
