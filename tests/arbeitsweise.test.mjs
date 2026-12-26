// Regeln und Übergabe bleiben kurz, der Verlauf bleibt erhalten. Verbindliche Grenzen dürfen beim Kürzen nicht verloren gehen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const lies = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), regeln = lies('CLAUDE.md'), stand = lies('HANDOVER.md'), einzeln = lies('docs/REGELN.md');

test('Startkontext bleibt klein: CLAUDE.md und HANDOVER.md je höchstens 8 KB', () => { for (const t of [regeln, stand]) assert.ok(Buffer.byteLength(t) <= 8192, String(Buffer.byteLength(t))); });
test('Verbindliche Grenzen stehen weiter in CLAUDE.md, die vollständige Firewall in docs/REGELN.md', () => {
  for (const x of ['Dieses Repository ist öffentlich', 'Keine erfundenen Daten', 'keine Git-Historie umschreiben', 'keine Änderung der Repository-Sichtbarkeit', 'Keine kostenpflichtigen Dienste', 'KWI_FETCH: paused', 'PUBLIC_APP', "'proxy-injected'", 'keine realen Reisetermine', 'ist nie eine Freigabe', '`accessClass()`', '`docs/REGELN.md`']) assert.ok(regeln.includes(x), x);
  for (const x of ['Nur nachweislich öffentlich nutzbare Ladepunkte', 'Klasse `conflict` = ausgeschlossen', 'keine Betreiber-Whitelist/-Blacklist', 'Status UNBEKANNT', 'nie eine parallele, vereinfachte Preislogik bauen', 'planRoute()']) assert.ok(einzeln.toLowerCase().includes(x.toLowerCase()), x);
});
test('Alle genannten Dateien sind vorhanden', () => { for (const t of [regeln, stand, einzeln]) for (const [, f] of t.matchAll(/`((?:docs|app\/js|pipeline|prototype|intelligence)\/[\w./-]+|[A-Z][A-Z-]+\.md)`/g)) assert.ok(fs.existsSync(new URL(`../${f}`, import.meta.url)), f); });
test('CLAUDE.md nennt keine internen Angaben zur privaten Zentrale und behält die eigenen Regeln', () => {
  assert.doesNotMatch(regeln, /bunomito-cloud\/(?!chargecompare)|zentrale\.mjs|db_write|session_|artifact|agentenprofil/i);
  for (const t of ['Fassung 2026-12-25e', 'Agenten nach OLYMP Agent Standard', '**Gegenprüfung:**', 'Fertig heißt auffindbar und bedienbar', 'nur den ChargeCompare-Eintrag', 'KWI_FETCH: paused', 'Produktivversion nur nach ausdrücklicher Freigabe']) assert.ok(regeln.includes(t), t);
});
