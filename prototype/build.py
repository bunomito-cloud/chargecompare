#!/usr/bin/env python3
"""ChargeCompare 3.0 – Designprototyp. Erzeugt prototype/index.html aus app/index.html (Referenz 2.27.0).
Die Seite enthält die unveränderte 2.27-Oberfläche als Rechen- und Datenkern (gleiche Module, gleiche Berechnung);
die neue Gestaltungsebene (tokens.css, cockpit.css, cockpit.js) legt sich darüber. Nicht Teil der Veröffentlichung (Pages lädt nur app/).
Aufruf: python prototype/build.py [--check]   ·   Ansicht: im Repository-Wurzelverzeichnis `python3 -m http.server 8766`, dann /prototype/ bzw. /prototype/?ui=tesla"""
import re
import sys
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
VERSION = re.search(r"export const VERSION = '([\d.]+)'", (ROOT / 'app/js/app.js').read_text(encoding='utf-8')).group(1) # einzige Stelle der Versionsnummer

def build(src: str) -> str:
    for need in ('<html lang="de">', '<head>', '<title>ChargeCompare</title>', '<link rel="stylesheet" href="styles.css">', '</body>'):
        assert need in src, need
    out = src.replace('<html lang="de">', '<html lang="de" data-cockpit="3.0">', 1).replace('<head>', '<head>\n<base href="../app/">', 1)
    out = out.replace('<title>ChargeCompare</title>', f'<title>ChargeCompare {VERSION} – Praxistest</title>', 1)
    # Datenursprung: veröffentlichter Datenstand der Produktivversion (Pages) – gleiche Daten wie die Referenz live
    out = out.replace('<meta name="cc-data" content="">', '<meta name="cc-data" content="https://bunomito-cloud.github.io/chargecompare/">', 1)
    out = out.replace('<meta name="theme-color" content="#0b5d63">', '<meta name="theme-color" content="#090F1B">', 1)
    out = out.replace('<link rel="stylesheet" href="styles.css">', '<link rel="stylesheet" href="styles.css">\n<link rel="stylesheet" href="../prototype/tokens.css">\n<link rel="stylesheet" href="../prototype/cockpit.css">', 1)
    out = out.replace('</body>', '<script type="module" src="../prototype/cockpit.js"></script>\n</body>', 1)
    return out.replace('<!DOCTYPE html>\n', '<!DOCTYPE html>\n<!-- automatisch erzeugt aus app/index.html (prototype/build.py) – nicht von Hand ändern -->\n', 1)

def main() -> int:
    want = build((ROOT / 'app' / 'index.html').read_text(encoding='utf-8'))
    tgt = ROOT / 'prototype' / 'index.html'
    if '--check' in sys.argv:
        ok = tgt.exists() and tgt.read_text(encoding='utf-8') == want
        print('Prototyp aktuell' if ok else 'Prototyp veraltet – python prototype/build.py ausführen'); return 0 if ok else 1
    tgt.write_text(want, encoding='utf-8'); print('geschrieben:', tgt); return 0

if __name__ == '__main__':
    raise SystemExit(main())
