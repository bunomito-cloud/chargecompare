// Übergabedatei bleibt gültig: Schema, vorhandene Dateien, keine persönlichen Daten/Schlüssel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root = new URL('../', import.meta.url), raw = fs.readFileSync(new URL('intelligence/stand.json', root), 'utf8'), s = JSON.parse(raw);
test('Projektstand: Schema 1, Commits, genannte Dateien vorhanden, keine persönlichen Angaben', () => {
  assert.equal(s.schemaVersion, 1); assert.equal(s.kind, 'chargecompare.project-state'); assert.match(s.state.testedCommit, /^[0-9a-f]{40}$/); assert.match(s.state.rollbackCommit, /^[0-9a-f]{40}$/);
  for (const f of [...s.tests.browserEmulation, ...s.reusable.map(r => r.module), 'TECH_HANDOVER.md']) assert.ok(fs.existsSync(new URL(f, root)), f);
  assert.doesNotMatch(raw.replaceAll("tests/venedig-e2e.mjs", ""), /@[\w.-]+\.\w{2,}|api[_-]?key|secret|Mestre|Venedig|Nürnberg/i);
});
