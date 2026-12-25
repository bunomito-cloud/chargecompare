#!/usr/bin/env python3
"""Produktivversion: Startseite und /tesla/ mit der Reiseplaner-Oberfläche ausliefern (gleicher Rechenkern, gleicher Speicher cc2. wie bisher).
Läuft in der Pages-Pipeline als letzter Schritt vor dem Hochladen und ändert nur das ausgelieferte Verzeichnis: index.html, tesla/index.html, neu cockpit/ (Programm und Stile).
Daten kommen aus demselben Verzeichnis (cc-data leer). Schlägt etwas fehl, wird nichts veröffentlicht und die bisherige Fassung bleibt online.
Rückweg: Merge auf main zurücknehmen (git revert -m 1) oder den Stand des Zweigs sicherung-2.27-vor-3.4 wieder nach main übernehmen.
Aufruf: python prototype/deploy_prod.py <app-Verzeichnis>"""
import hashlib, json, re, sys
from pathlib import Path

def main(app: Path) -> int:
    proto = Path(__file__).resolve().parent
    # Version aus dem Service Worker (wird nicht minifiziert); sie muss auch im – ggf. minifizierten – Programm stehen
    ver = re.search(r"'cc2-shell-v(\d+\.\d+\.\d+)'", (app / 'sw.js').read_text(encoding='utf-8')).group(1)
    assert re.search(rf'''["']{re.escape(ver)}["']''', (app / 'js/app.js').read_text(encoding='utf-8')), 'Service Worker und Version stimmen nicht überein'
    files = {}
    for f in ('tokens.css', 'cockpit.css'): files[f'cockpit/{f}'] = (proto / f).read_text(encoding='utf-8')
    for f in ('cockpit.js', 'journey.js', 'profile30.js'):
        js = (proto / f).read_text(encoding='utf-8').replace("'../app/js/", "'../js/"); assert '../app/' not in js, f; files[f'cockpit/{f}'] = js
    src = re.sub(r'<!-- automatisch erzeugt[^>]*-->\n', '', (proto / 'index.html').read_text(encoding='utf-8'), count=1)
    for rel, base, attrs, title in (('index.html', '', '', 'ChargeCompare'), ('tesla/index.html', '<base href="../">\n', ' data-ui="tesla"', 'ChargeCompare – Tesla')):
        h = src
        for a, b in [('<base href="../app/">\n', base), ('<html lang="de" data-cockpit="3.0">', f'<html lang="de" data-cockpit="3.0" data-release="{ver}"{attrs}>'),
                     ('href="../prototype/tokens.css"', 'href="cockpit/tokens.css"'), ('href="../prototype/cockpit.css"', 'href="cockpit/cockpit.css"'), ('src="../prototype/cockpit.js"', 'src="cockpit/cockpit.js"'),
                     ('<meta name="cc-data" content="https://bunomito-cloud.github.io/chargecompare/">', '<meta name="cc-data" content="">')]:
            assert h.count(a) == 1, f'{rel}: {a}'; h = h.replace(a, b)
        h, n = re.subn(r'<title>[^<]*</title>', f'<title>{title}</title>', h); assert n == 1 and '../prototype/' not in h and 'Praxistest' not in h, rel
        files[rel] = h
    (app / 'cockpit').mkdir(exist_ok=True)
    for rel, t in files.items(): (app / rel).write_text(t, encoding='utf-8')
    # Versionswächter: Kennung = Inhalt des Programms (nicht der Commit), damit reine Datenläufe und Teständerungen keine Neuladung auslösen
    code = sorted([*(app / 'js').glob('*.js'), *(app / 'cockpit').glob('*'), app / 'index.html', app / 'tesla/index.html', app / 'styles.css', app / 'geo.html', app / 'sw.js'])
    h = hashlib.sha256()
    for f in code: h.update(str(f.relative_to(app)).encode() + b'\0' + f.read_bytes() + b'\0')
    build, b = h.hexdigest()[:40], app / 'js/build.js'; t = b.read_text(encoding='utf-8'); assert '__CC_BUILD__' in t, 'Kennung fehlt'
    b.write_text(t.replace('__CC_BUILD__', build), encoding='utf-8'); (app / 'build.json').write_text(json.dumps({'commit': build, 'version': ver}) + '\n', encoding='utf-8')
    print(f'Produktivversion {ver}: {", ".join(files)}'); return 0

if __name__ == '__main__':
    raise SystemExit(main(Path(sys.argv[1])))
