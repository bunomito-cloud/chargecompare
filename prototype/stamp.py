"""3.5.2 Kennzeichnung einer Auslieferung (von deploy_tech.py und deploy_prod.py benutzt).
Jede Programmdatei meldet beim Laden ihre Kennung; bestand.json nennt die Prüfsumme jeder Datei. Damit erkennen App und Service Worker eine gemischte Auslieferung
(GitHub Pages lieferte nach 3.5.1 rund eine Minute lang alte und neue Dateien nebeneinander; Neuladen ergab eine tote Seite)."""
import hashlib, json
from pathlib import Path

def stamp(root: Path, build: str, dirs=('js', 'cockpit')) -> None:
    b = root / 'js/build.js'; t = b.read_text(encoding='utf-8'); assert '__CC_BUILD__' in t, 'Kennung fehlt'
    b.write_text(t.replace('__CC_BUILD__', build), encoding='utf-8')
    js = [f for d in dirs for f in sorted((root / d).glob('*.js'))]
    for f in js: f.write_text(f.read_text(encoding='utf-8') + f"\n;(globalThis.__ccb ??= []).push('{build}');\n", encoding='utf-8')
    files = js + [f for d in dirs for f in sorted((root / d).glob('*.css'))] + [root / 'styles.css']
    (root / 'bestand.json').write_text(json.dumps({'commit': build, 'files': {f.relative_to(root).as_posix(): hashlib.sha256(f.read_bytes()).hexdigest() for f in files}}) + '\n', encoding='utf-8')
