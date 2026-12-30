// Datenaktualisierung: Alter jedes Stands wird geprüft, ein ausgefallenes Paket verwirft nicht den ganzen Lauf, Wiederholung ist begrenzt.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const root = new URL('..', import.meta.url).pathname, read = p => fs.readFileSync(root + p, 'utf8');
const py = code => JSON.parse(execFileSync('python3', ['-c', `import json,sys; sys.path.insert(0,"pipeline"); ${code}`], { encoding: 'utf8', cwd: root }));

test('Überfällige und unlesbare Stände werden erkannt, das älteste OSM-Paket zählt', () => {
  const rows = py(`
from datetime import datetime, timezone
import datenalter as d
now = datetime(2026, 6, 20, 12, tzinfo=timezone.utc)
def load(p):
    if p == "nl/meta.json": return {"generated": "2026-06-20T11:00:00Z"}
    if p == "ch/meta.json": return {"generated": "2026-06-18T11:00:00Z"}
    if p == "poi/meta.json": return {"generated": "2026-06-20T00:00:00Z", "sources": {"germany": {"osm_timestamp": "2026-06-19T00:00:00Z"}, "austria": {"osm_timestamp": "2026-06-01T00:00:00Z"}}}
    if p == "access/meta.json": return {"stand": "2026-01-01"}
    raise FileNotFoundError(p)
print(json.dumps(d.check(load, now)))`);
  const by = n => rows.find(r => r.name.startsWith(n));
  assert.equal(by('Niederlande').late, false);
  assert.equal(by('Schweiz').late, true);
  assert.equal(by('Frankreich').late, true, 'nicht lesbar gilt als überfällig');
  assert.match(by('OpenStreetMap').name, /austria/); assert.equal(by('OpenStreetMap').late, true);
  assert.equal(by('Zugangsnachweis').by, null, 'von Hand erneuert: nie selbst anstoßen');
});

test('OSM-Stand: das älteste Paket steht vorn (so nennt ihn die App)', () => {
  assert.deepEqual(py('import build_poi as b; print(json.dumps(list(b.oldest_first({"germany": {"osm_timestamp": "2026-06-19"}, "austria": {"osm_timestamp": "2026-06-01"}}))))'), ['austria', 'germany']);
});

test('Ein ausgefallenes Paket verwirft nicht den ganzen Lauf und bleibt sichtbar fehlgeschlagen', () => {
  const y = read('.github/workflows/poi.yml');
  assert.match(y, /continue-on-error: true/); assert.match(y, /restore-keys: poi-part-/);
  assert.match(y, /Fehlschlag melden\n {8}if: steps\.build\.outcome != 'success'\n {8}run: exit 1/);
  assert.match(y, /if: \$\{\{ !cancelled\(\) \}\}/); assert.match(y, /check_poi\.py app\/data\/poi --require/);
});

test('Datenwacht wiederholt begrenzt und prüft täglich', () => {
  const y = read('.github/workflows/datenwacht.yml');
  assert.match(y, /run_attempt == 1/); assert.match(y, /for pause in 900 3600/); assert.match(y, /schedule:/);
  assert.match(y, new RegExp(read('.github/workflows/poi.yml').match(/^name: (.*)$/m)[1].replace(/[()]/g, '\\$&')));
});
