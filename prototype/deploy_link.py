#!/usr/bin/env python3
"""Dauerhafter Testzugang: ersetzt den ausgelieferten Praxistest <app>/<alt>/ durch eine Weiterleitung auf die isolierte Testversion <app>/<ziel>/cockpit/.
Der Zielpfad ist fest, sein Inhalt folgt dem freigegebenen TECH_COMMIT – bei neuen Testversionen ist hier nichts anzupassen.
- <alt>/ → <ziel>/cockpit/ (Parameter und #-Teil bleiben, also auch ?ui=tesla); <alt>/tesla/ → <ziel>/cockpit/?ui=tesla.
- sw.js (gleiche Adresse wie bisher) löst den alten Praxistest-Service-Worker ab, löscht nur dessen Cache (cc3t-shell-*) und hält allein die Weiterleitung offline bereit.
- Fehlt die Testversion, wird nichts geändert: der bisherige Praxistest bleibt erreichbar. Andere Dateien (Produktivversion) werden nicht berührt.
Aufruf: python prototype/deploy_link.py <app-Verzeichnis> <alt> <ziel>"""
import re, shutil, sys
from pathlib import Path

PAGE = """<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="robots" content="noindex,nofollow,noarchive">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#090F1B">
<title>ChargeCompare – aktuelle Testversion</title>
<link rel="manifest" href="{up}manifest.webmanifest">
<link rel="apple-touch-icon" href="{up}icon-180.png">
<style>body{{margin:0;padding:32px;background:#090F1B;color:#E8EEF7;font:20px system-ui,sans-serif}}a{{color:#4FE3C8}}</style>
<script>
(function () {{
  var u = new URL('{to}', location.href), q = new URLSearchParams(location.search);
  {force}u.search = q.toString(); u.hash = location.hash;
  location.replace(u.href);
}})();
</script>
</head>
<body><p>Die aktuelle Testversion wird geöffnet …</p><p><a href="{to}{qs}">Hier tippen, falls nichts passiert</a></p></body>
</html>
"""
SW = """// ChargeCompare Testzugang – löst den bisherigen Praxistest-Service-Worker ab. Immer Netzwerk zuerst; Cache nur für die Weiterleitung ohne Netz.
const C = 'cc3t-shell-weiterleitung-1', R = new URL('./', self.registration.scope).href, PAGES = [R, R + 'tesla/'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => Promise.allSettled(PAGES.map(u => fetch(u, { cache: 'no-cache' }).then(r => { if (r.ok && !r.redirected) return c.put(u, r); })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('cc3t-shell') && k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.mode !== 'navigate') return;
  const page = new URL(e.request.url).href.startsWith(PAGES[1]) ? PAGES[1] : PAGES[0];
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).catch(() => caches.open(C).then(c => c.match(page)).then(r => r || Response.error())));
});
"""

def main(app: Path, old: str, new: str) -> int:
    for s in (old, new): assert re.fullmatch(r'[a-z0-9][a-z0-9-]{9,60}', s), 'Pfad ungültig'
    assert old != new
    out, tmp = app / old, app / (old + '-neu')
    if not all((app / new / f).is_file() for f in ('build.json', 'cockpit/index.html', 'sw.js')):
        print('::warning::Testversion nicht vorhanden – bisheriger Praxistest bleibt unverändert'); return 0
    shutil.rmtree(tmp, ignore_errors=True); (tmp / 'tesla').mkdir(parents=True)
    try:
        (tmp / 'index.html').write_text(PAGE.format(up='', to=f'../{new}/cockpit/', force='', qs=''), encoding='utf-8')
        (tmp / 'tesla/index.html').write_text(PAGE.format(up='../', to=f'../../{new}/cockpit/', force="q.set('ui', 'tesla'); ", qs='?ui=tesla'), encoding='utf-8')
        (tmp / 'sw.js').write_text(SW, encoding='utf-8')
        for f in ('icon-180.png', 'icon-512.png'): shutil.copy(app / f, tmp / f)
        (tmp / 'manifest.webmanifest').write_text('{"name":"ChargeCompare Test","short_name":"CC Test","start_url":"./","scope":"./","display":"standalone","background_color":"#090F1B","theme_color":"#090F1B","lang":"de","icons":[{"src":"icon-180.png","sizes":"180x180","type":"image/png"},{"src":"icon-512.png","sizes":"512x512","type":"image/png"}]}\n', encoding='utf-8')
    except Exception:
        shutil.rmtree(tmp, ignore_errors=True); raise
    if out.exists(): shutil.rmtree(out)
    tmp.rename(out)
    print(f'Testzugang {old}/ führt zu {new}/cockpit/'); return 0

if __name__ == '__main__':
    raise SystemExit(main(Path(sys.argv[1]), sys.argv[2], sys.argv[3]))
