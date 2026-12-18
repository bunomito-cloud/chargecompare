#!/usr/bin/env python3
"""Stellt den 3.0-Designprototyp als separate Testadresse bereit: <app>/<pfad>/ (Pfad = Repository-Variable TEST30_PATH, nicht im Repository).
Läuft in der Pages-Pipeline NACH dem Minifizieren und VOR dem Hochladen; erzeugt das Test-Unterverzeichnis; nach Erfolg erhalten nur die beiden ausgelieferten Einstiegsseiten einen optionalen Testlink.
- Programm- und Stildateien werden kopiert (gleicher Rechenkern wie die Produktivversion im selben Lauf); Daten kommen vom veröffentlichten Datenstand (cc-data).
- Eigene Speicherbereiche: localStorage-Präfix cc3t., Infrastruktur-Cache cc3t-poi, Service Worker nur für dieses Verzeichnis mit Cache cc3t-shell-*.
- Keine Schlüssel/Zugangsdaten; nicht indexierbar (noindex); optionaler, ausdrücklich freigegebener Testlink; keine automatische Weiterleitung.
Aufruf: python prototype/deploy_test.py <app-Verzeichnis> <pfad>"""
import re, shutil, sys
from pathlib import Path

def add_preview_links(app: Path, slug: str) -> None:
    # Nur die ausgelieferten HTML-Dateien ändern; Berechnung, Profile und Quellseiten bleiben unverändert.
    # Tesla-HTML besitzt <base href="../">, daher ist derselbe relative Pfad dort korrekt.
    originals = {}
    replacements = {}
    for rel, suffix in (('index.html', ''), ('tesla/index.html', '?ui=tesla')):
        p = app / rel
        h = p.read_text(encoding='utf-8')
        assert h.count('<main>') == 1 and 'id="cc-preview-link"' not in h, rel
        originals[p] = h
        link = f'<p id="cc-preview-link" style="margin:8px 0 12px;text-align:right;font-size:14px"><a href="{slug}/{suffix}">Neues Cockpit 3.0 testen</a> <small>(Testversion)</small></p>'
        replacements[p] = h.replace('<main>', '<main>\n' + link, 1)
    try:
        for p, h in replacements.items():
            p.write_text(h, encoding='utf-8')
    except Exception:
        for p, h in originals.items():
            p.write_text(h, encoding='utf-8')
        raise

def main(app: Path, slug: str) -> int:
    assert re.fullmatch(r'[a-z0-9][a-z0-9-]{9,60}', slug), 'Pfad ungültig'
    proto = Path(__file__).resolve().parent
    out = app / slug
    if out.exists(): shutil.rmtree(out)
    try:
        (out / 'js').mkdir(parents=True)
        for f in (app / 'js').glob('*.js'): shutil.copy(f, out / 'js' / f.name)
        shutil.copytree(app / 'vendor', out / 'vendor')
        for f in ('styles.css', 'icon-180.png', 'icon-512.png'): shutil.copy(app / f, out / f)
        for f in ('tokens.css', 'cockpit.css'): shutil.copy(proto / f, out / f)
        # getrennte Speicherbereiche (Zeichenketten im – ggf. minifizierten – Programm ersetzen, Anzahl prüfen)
        def sub(rel: str, old: str, new: str, n: int):
            p = out / rel; t = p.read_text(encoding='utf-8'); assert t.count(old) == n, f'{rel}: {old!r} {t.count(old)}x statt {n}x'
            p.write_text(t.replace(old, new), encoding='utf-8')
        sub('js/poi.js', 'cc2-poi', 'cc3t-poi', 1)
        cfg = (out / 'js/config.js').read_text(encoding='utf-8'); assert cfg.count('cc2.') == 2, 'config.js: lsKey-Präfix nicht eindeutig'
        sub('js/config.js', 'cc2.', 'cc3t.', 2)
        # Cockpit-Logik: Importpfade
        js = (proto / 'cockpit.js').read_text(encoding='utf-8'); assert js.count("'../app/js/") >= 2
        shutil.copy(proto / 'profile30.js', out / 'profile30.js')
        (out / 'journey.js').write_text((proto / 'journey.js').read_text(encoding='utf-8').replace("'../app/js/", "'./js/"), encoding='utf-8')
        # Der bestehende Rücklink zeigte im veröffentlichten Testverzeichnis auf sich selbst.
        old = 'href="./" target="_blank" rel="noopener">Referenzansicht 2.27 öffnen<span>neues Fenster</span>'
        new = 'href="${wide() ? \'../tesla/\' : \'../\'}">Stabile Version 2.27 öffnen<span>zurück</span>'
        assert js.count(old) == 1, 'Rücklink nicht eindeutig'
        js = js.replace(old, new, 1)
        (out / 'cockpit.js').write_text(js.replace("'../app/js/", "'./js/"), encoding='utf-8')
        # Seite aus dem erzeugten Prototyp ableiten
        h = (proto / 'index.html').read_text(encoding='utf-8')
        for a, b in [('<base href="../app/">\n', ''), ('href="../prototype/tokens.css"', 'href="tokens.css"'), ('href="../prototype/cockpit.css"', 'href="cockpit.css"'),
                     ('src="../prototype/cockpit.js"', 'src="cockpit.js"'),
                     ('<meta name="viewport"', '<meta name="robots" content="noindex,nofollow,noarchive">\n<meta name="viewport"')]:
            assert h.count(a) == 1, a; h = h.replace(a, b)
        (out / 'index.html').write_text(h, encoding='utf-8')
        (out / 'manifest.webmanifest').write_text('{"name":"ChargeCompare 3.0 Test","short_name":"CC 3.0 Test","start_url":"./","scope":"./","display":"standalone","background_color":"#090F1B","theme_color":"#090F1B","lang":"de","icons":[{"src":"icon-180.png","sizes":"180x180","type":"image/png"},{"src":"icon-512.png","sizes":"512x512","type":"image/png"}]}\n', encoding='utf-8')
        # eigener Service Worker: nur dieses Verzeichnis, eigener Cache, löscht nie fremde Caches
        shell = ['./', 'index.html', 'styles.css', 'tokens.css', 'cockpit.css', 'cockpit.js', 'profile30.js', 'journey.js'] + [f'js/{f.name}' for f in sorted((out / 'js').glob('*.js'))]
        (out / 'sw.js').write_text(f"""// ChargeCompare 3.0 Praxistest – eigener Service Worker (Geltungsbereich nur dieses Verzeichnis, eigener Cache cc3t-shell-*).
// Netzwerk zuerst, Cache nur als Offline-Rückfall für die App-Hülle. Berührt keine Caches der Produktivversion.
const C = 'cc3t-shell-1', P = new URL('./', self.registration.scope).pathname;
const SHELL = {shell!r};
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => Promise.allSettled(SHELL.map(u => fetch(new Request(u, {{ cache: 'no-cache' }})).then(r => {{ if (r.ok) return c.put(u, r); }})))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('cc3t-shell') && k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {{
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || !u.pathname.startsWith(P) || e.request.method !== 'GET') return; // Daten und Fremdes: unberührt (Netzwerk)
  e.respondWith(fetch(e.request.mode === 'navigate' ? e.request.url : e.request, {{ cache: 'no-cache' }}).then(r => {{ if (r.ok) {{ const cp = r.clone(); caches.open(C).then(c => c.put(e.request, cp)); }} return r; }}).catch(() => caches.match(e.request)));
}});
""", encoding='utf-8')
        add_preview_links(app, slug)
    except Exception:
        shutil.rmtree(out, ignore_errors=True); raise
    print(f'Testadresse bereitgestellt: {out} ({sum(1 for _ in out.rglob("*") if _.is_file())} Dateien)'); return 0

if __name__ == '__main__':
    raise SystemExit(main(Path(sys.argv[1]), sys.argv[2]))
