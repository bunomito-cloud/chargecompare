#!/usr/bin/env python3
"""Prüft einen aufbereiteten Infrastruktur-Datenstand vor der Übernahme (poi.yml) bzw. vor der Veröffentlichung (pages.yml).

- Kompatibilität: meta.schema muss von der App unterstützt werden (POI_SCHEMA_MAX in app/js/poi.js; ältere Stände
  ohne schema gelten als Format 2 und werden von der App mit gekennzeichneten Lücken gelesen).
- Vollständigkeit (--require): alle erwarteten Regionen vorhanden, Mindestmengen erreicht, jede gelistete Kachel existiert.
Exit-Code ≠ 0 = Stand nicht übernehmen.
"""
import argparse, json, os, re, sys

ap = argparse.ArgumentParser()
ap.add_argument('dir')
ap.add_argument('--require', default='')
ap.add_argument('--app', default='app/js/poi.js')
a = ap.parse_args()
fail = []
mp = os.path.join(a.dir, 'meta.json')
if not os.path.exists(mp):
    if a.require: print('NICHT ÜBERNEHMEN: kein Datenstand'); sys.exit(1)
    print('Hinweis: kein Infrastruktur-Datenstand vorhanden – App zeigt „nicht verfügbar“'); sys.exit(0)
meta = json.load(open(mp, encoding='utf-8'))
mx = int(re.search(r'POI_SCHEMA_MAX\s*=\s*(\d+)', open(a.app, encoding='utf-8').read()).group(1))
schema = meta.get('schema', 2)
if schema > mx: fail.append(f'Datenformat {schema} neuer als von der App unterstützt ({mx})')
if a.require:
    need = set(a.require.split(','))
    miss = need - set(meta.get('sources', {}))
    if miss: fail.append(f'fehlende Regionen: {sorted(miss)}')
    if len(meta.get('tiles', [])) < 3000: fail.append(f'zu wenige Infrastruktur-Kacheln: {len(meta.get("tiles", []))}')
    if meta.get('stats', {}).get('cs', 0) < 30000: fail.append(f'zu wenige Ladestationen: {meta.get("stats", {}).get("cs", 0)}')
    for d, key in (('t', 'tiles'), ('cs', 'cs_tiles')):
        absent = [k for k in meta.get(key, []) if not os.path.exists(os.path.join(a.dir, d, k + '.json'))]
        if absent: fail.append(f'{len(absent)} gelistete Kacheln fehlen in {d}/')
print(f'Datenformat {schema} (App bis {mx}), {len(meta.get("tiles", []))} Kacheln, Regionen: {", ".join(sorted(meta.get("sources", {})))}')
if fail:
    print('NICHT ÜBERNEHMEN: ' + '; '.join(fail)); sys.exit(1)
print('OK')
