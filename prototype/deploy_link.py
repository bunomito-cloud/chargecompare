#!/usr/bin/env python3
"""Dauerhafter Testzugang: <app>/<alt>/ zeigt die isolierte Testversion <app>/<ziel>/cockpit/ direkt unter der bisherigen Adresse.
Bis 3.4.3 war das eine Weiterleitung. Als Symbol auf dem Home-Bildschirm verließ die App damit ihren Geltungsbereich (Manifest scope); iOS behandelt solche Seiten anders.
- <alt>/ = Startseite der Testversion mit <base href="../<ziel>/">: gleiche Programmdateien, gleicher Speicher (cc4t.); Parameter wie ?ui=tesla gelten unverändert.
- <alt>/tesla/ führt innerhalb des Geltungsbereichs zu <alt>/?ui=tesla.
- sw.js (gleiche Adresse wie bisher) ist der Service Worker der Testversion mit erweitertem Bereich: Netzwerk zuerst, ohne Netz der zuletzt geladene Stand.
- Der Inhalt folgt dem freigegebenen TECH_COMMIT; fehlt die Testversion, wird nichts geändert. Andere Dateien (Produktivversion) werden nicht berührt.
Aufruf: python prototype/deploy_link.py <app-Verzeichnis> <alt> <ziel>"""
import re, shutil, sys
from pathlib import Path

TESLA = """<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="robots" content="noindex,nofollow,noarchive">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>ChargeCompare – aktuelle Testversion</title>
<script>
(function () { var q = new URLSearchParams(location.search); q.set('ui', 'tesla'); location.replace(new URL('../?' + q.toString() + location.hash, location.href).href); })();
</script>
</head>
<body><p>Die aktuelle Testversion wird geöffnet …</p><p><a href="../?ui=tesla">Hier tippen, falls nichts passiert</a></p></body>
</html>
"""

def swap(t: str, a: str, b: str) -> str:
    assert t.count(a) == 1, f'{a!r}: {t.count(a)}x'; return t.replace(a, b)

def main(app: Path, old: str, new: str) -> int:
    for s in (old, new): assert re.fullmatch(r'[a-z0-9][a-z0-9-]{9,60}', s), 'Pfad ungültig'
    assert old != new
    out, tmp = app / old, app / (old + '-neu')
    if not all((app / new / f).is_file() for f in ('build.json', 'cockpit/index.html', 'sw.js')):
        print('::warning::Testversion nicht vorhanden – bisheriger Praxistest bleibt unverändert'); return 0
    shutil.rmtree(tmp, ignore_errors=True); (tmp / 'tesla').mkdir(parents=True)
    try:
        h = (app / new / 'cockpit/index.html').read_text(encoding='utf-8')
        h = swap(h, '<base href="../">', f'<base href="../{new}/">')
        h = swap(h, '<link rel="manifest" href="manifest.webmanifest">', f'<link rel="manifest" href="../{old}/manifest.webmanifest">\n<script src="../{old}/start.js" defer></script>')
        if (app / new / 'standort.html').is_file(): # 3.7.3: Standortseite im eigenen Geltungsbereich (Symbol auf dem Home-Bildschirm)
            h = swap(h, '<meta charset="utf-8">', f'<meta charset="utf-8">\n<meta name="cc-standort" content="../{old}/standort.html">')
            s = swap((app / new / 'standort.html').read_text(encoding='utf-8'), '<meta charset="utf-8">', f'<meta charset="utf-8">\n<base href="../{new}/">')
            (tmp / 'standort.html').write_text(s, encoding='utf-8')
        (tmp / 'index.html').write_text(h, encoding='utf-8')
        (tmp / 'start.js').write_text(f"if ('serviceWorker' in navigator) navigator.serviceWorker.register('../{old}/sw.js', {{ updateViaCache: 'none' }}).catch(function () {{ }});\n", encoding='utf-8')
        (tmp / 'tesla/index.html').write_text(TESLA, encoding='utf-8')
        sw = (app / new / 'sw.js').read_text(encoding='utf-8')
        sw = swap(sw, "P = new URL('./', self.registration.scope).pathname;", f"OWN = new URL('./', self.registration.scope).pathname, P = new URL('../{new}/', self.registration.scope).pathname;")
        sw = swap(sw, 'SHELL.map(u =>', 'SHELL.map(u => P + u).concat(OWN).map(u =>')
        sw = swap(sw, "k.startsWith('cc4t-shell') && k !== C", "(k.startsWith('cc4t-shell') || k.startsWith('cc3t-shell')) && k !== C")
        sw = swap(sw, '!u.pathname.startsWith(P)', '!(u.pathname.startsWith(P) || u.pathname.startsWith(OWN))')
        sw = swap(sw, '.catch(() => caches.match(e.request))', ".catch(() => caches.match(e.request).then(r => r || (e.request.mode === 'navigate' ? caches.match(e.request, { ignoreSearch: true }) : null)).then(r => r || Response.error()))")
        (tmp / 'sw.js').write_text(sw, encoding='utf-8')
        for f in ('icon-180.png', 'icon-512.png'): shutil.copy(app / f, tmp / f)
        (tmp / 'manifest.webmanifest').write_text('{"name":"ChargeCompare Test","short_name":"CC Test","start_url":"./","scope":"./","display":"standalone","background_color":"#090F1B","theme_color":"#090F1B","lang":"de","icons":[{"src":"icon-180.png","sizes":"180x180","type":"image/png"},{"src":"icon-512.png","sizes":"512x512","type":"image/png"}]}\n', encoding='utf-8')
    except Exception:
        shutil.rmtree(tmp, ignore_errors=True); raise
    if out.exists(): shutil.rmtree(out)
    tmp.rename(out)
    print(f'Testzugang {old}/ zeigt {new}/cockpit/ unter eigener Adresse'); return 0

if __name__ == '__main__':
    raise SystemExit(main(Path(sys.argv[1]), sys.argv[2], sys.argv[3]))
