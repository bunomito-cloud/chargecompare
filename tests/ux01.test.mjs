// UX 01 / Praxisfall „Ladestation an einem Kundenparkplatz“ (AFIR „öffentlich“, OSM-Standortname „Kundenparkplatz …“, Tarif des Betreibers für berechtigte Kunden).
// Charakterisierung des Verhaltens von 2.27.0 (unverändert): Tarif wird korrekt zugeordnet, die Station fällt aber durch die Zugangsregel (Klasse conflict) aus den Ergebnissen.
// Ob ein Standortname allein („Kundenparkplatz“) als Zugangsbeschränkung der Ladesäule gelten soll, ist eine fachliche Entscheidung (siehe docs/verlauf/HANDOVER.md) – bis dahin kein Eingriff.
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs';
import { normTile, offersFor } from '../app/js/data.js';
import { accessClass, accessShown } from '../app/js/tariff.js';
const fx = JSON.parse(fs.readFileSync(new URL('./fixtures/praxisfall-kundenparkplatz.json', import.meta.url), 'utf8'));
const cat = JSON.parse(fs.readFileSync(new URL('../app/data/contracts/catalog.json', import.meta.url), 'utf8'));
const mk = (site = fx.osmSite) => ({ ...normTile(fx.stationen[0], 'afir'), cc: 'DE', gen: '2026-12-17T17:00:00+00:00', siteName: site, osm: { how: 'op', x: {} } });
const ctx = mine => ({ date: new Date('2026-12-18T10:00'), now: new Date('2026-12-18T10:00'), filters: { current: 'any', minKw: 0, ccsOnly: true }, research: [], profile: { visa: true, mastercard: true, girocard: true, apps: true }, fxRates: {}, tariffMode: 'all', contracts: { catalog: cat, mine } });
test('Rohdaten: Station vorhanden, Betreiber N-ERGIE, AC, Ad-hoc 0,52 €/kWh (AFIR)', () => {
  const st = mk(); assert.match(st.op, /N-ERGIE/); assert.ok(st.groups.every(g => g.cur === 'ac'));
  const o = offersFor(st, ctx({})).best; assert.equal(o.kind, 'adhoc'); assert.equal(o.energy, 0.52);
});
test('Tarif: N-ERGIE-Stromkundentarif im Profil → 0,42 €/kWh (Vertrag), ohne Profil kein Vertragspreis', () => {
  const pid = cat.providers.find(p => /n-?ergie/i.test(p.name)).id;
  const o = offersFor(mk(), ctx({ [pid]: 'strom' })).best; assert.equal(o.kind, 'contract'); assert.equal(o.energy, 0.42); assert.equal(o.mine, true);
  assert.notEqual(offersFor(mk(), ctx({})).best.kind, 'contract');
});
test('Zugang (Befund): Standortname „Kundenparkplatz“ gegen AFIR „öffentlich“ = conflict → ausgeschlossen, auch mit Kundenparkplatz-Freigabe (unverändert zu 2.27.0)', () => {
  const a = accessClass(mk()); assert.equal(a.cls, 'conflict'); assert.ok(!accessShown(a, false) && !accessShown(a, true));
  assert.equal(accessClass({ ...mk('Parkplatz Nord'), reg: { k: 'reg', by: 'op' } }).cls, 'public', 'ohne Kundenhinweis im Namen bleibt die Station sichtbar');
});
