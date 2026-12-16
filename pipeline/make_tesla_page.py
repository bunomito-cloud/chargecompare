#!/usr/bin/env python3
"""2.20: Tesla-Modus unter fester Adresse …/chargecompare/tesla/ – erzeugt aus app/index.html (gleiche App, gleiche Rechenlogik).
Unterschiede: <base href="../"> (alle Pfade wie in der Hauptseite), <html data-ui="tesla">, Titel. Aufruf: python pipeline/make_tesla_page.py [--check]"""
import sys
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent / 'app'

def build(src: str) -> str:
    assert '<html lang="de">' in src and '<head>' in src and '<title>ChargeCompare</title>' in src
    out = src.replace('<html lang="de">', '<html lang="de" data-ui="tesla">', 1).replace('<head>', '<head>\n<base href="../">', 1)
    out = out.replace('<title>ChargeCompare</title>', '<title>ChargeCompare – Tesla</title>', 1)
    return out.replace('<!DOCTYPE html>\n', '<!DOCTYPE html>\n<!-- automatisch erzeugt aus index.html (pipeline/make_tesla_page.py) – nicht von Hand ändern -->\n', 1)  # Kommentar nach DOCTYPE (sonst Quirks-Modus)

def main() -> int:
    want = build((ROOT / 'index.html').read_text(encoding='utf-8'))
    tgt = ROOT / 'tesla' / 'index.html'
    if '--check' in sys.argv:
        ok = tgt.exists() and tgt.read_text(encoding='utf-8') == want
        print('Tesla-Seite aktuell' if ok else 'Tesla-Seite veraltet – python pipeline/make_tesla_page.py ausführen'); return 0 if ok else 1
    tgt.parent.mkdir(exist_ok=True); tgt.write_text(want, encoding='utf-8'); print('geschrieben:', tgt); return 0

if __name__ == '__main__':
    raise SystemExit(main())
