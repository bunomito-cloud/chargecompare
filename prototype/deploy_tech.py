#!/usr/bin/env python3
"""TECH 02 – isolierte Fahrzeug-/Praxis-Testversion des Technikzweigs (Standardoberfläche + Tesla-Modus mit canonicalResult/TECH-Absicherungen).
Erzeugt NUR das neue Unterverzeichnis <app>/<pfad>/ (Smartphone: <pfad>/, Tesla: <pfad>/tesla/). Ändert keine bestehende Datei, keinen bestehenden Link
(auch nicht die Einstiegsseiten der Produktivversion oder der UX-Testadresse) und leitet nicht weiter. Prüft das selbst per Hash-Vergleich.
- Eigene Speicherbereiche: localStorage-Präfix cc4t., Infrastruktur-Cache cc4t-poi, eigener Service Worker (nur dieses Verzeichnis, Cache cc4t-shell-*).
- Daten vom veröffentlichten Datenstand (cc-data); keine Schlüssel; noindex; sichtbares Kennzeichen „nicht freigegeben“.
- Einbindung in die Pages-Pipeline und Veröffentlichung sind NICHT Teil dieses Skripts (Workflow-/main-Änderung = gesonderte Freigabe).
Aufruf: python prototype/deploy_tech.py <app-Verzeichnis> <pfad>"""
import hashlib, os, re, shutil, subprocess, sys
from pathlib import Path
from stamp import stamp

DATA = 'https://bunomito-cloud.github.io/chargecompare/'

def tree_hash(root: Path, skip: Path) -> str:
    h = hashlib.sha256()
    for p in sorted(root.rglob('*')):
        if p.is_file() and skip not in p.parents:
            h.update(str(p.relative_to(root)).encode()); h.update(p.read_bytes())
    return h.hexdigest()

def main(app: Path, slug: str) -> int:
    assert re.fullmatch(r'[a-z0-9][a-z0-9-]{9,60}', slug), 'Pfad ungültig'
    assert (app / 'index.html').is_file() and (app / 'tesla' / 'index.html').is_file(), 'app-Verzeichnis unvollständig'
    out = app / slug
    assert not out.exists(), 'Zielverzeichnis existiert bereits – nichts überschrieben'
    before = tree_hash(app, out)
    try:
        (out / 'js').mkdir(parents=True); (out / 'tesla').mkdir()
        for f in (app / 'js').glob('*.js'): shutil.copy(f, out / 'js' / f.name)
        shutil.copytree(app / 'vendor', out / 'vendor')
        for f in ('styles.css', 'standort.html', 'icon-180.png', 'icon-512.png'): shutil.copy(app / f, out / f)
        (out / 'katalog').mkdir(); shutil.copy(app / 'data' / 'contracts' / 'catalog.json', out / 'katalog' / 'catalog.json'); shutil.copytree(app / 'data' / 'access', out / 'data' / 'access'); (out / 'data' / 'qwello').mkdir(); shutil.copy(app / 'data' / 'qwello' / 'bestand.json', out / 'data' / 'qwello' / 'bestand.json') # 3.5: eigener Tarifkatalog dieser Version, Produktivdaten bleiben unverändert
        def sub(rel: str, old: str, new: str, n: int):
            p = out / rel; t = p.read_text(encoding='utf-8'); assert t.count(old) == n, f'{rel}: {old!r} {t.count(old)}x statt {n}x'
            p.write_text(t.replace(old, new), encoding='utf-8')
        sub('js/config.js', 'cc2.', 'cc4t.', 2); sub('js/poi.js', 'cc2-poi', 'cc4t-poi', 1)
        badge = '<div id="cc-tech-badge" style="margin:6px 0;padding:6px 10px;border:1px dashed #b86e00;border-radius:10px;font:600 13px system-ui">TECH-Testversion (nicht freigegeben, eigener Speicher)</div>'
        for rel in ('index.html', 'tesla/index.html'):
            h = (app / rel).read_text(encoding='utf-8')
            for a, b in [('<meta name="cc-data" content="">', f'<meta name="cc-data" content="{DATA}">\n<meta name="cc-catalog" content="../katalog/catalog.json">'), ('<meta name="viewport"', '<meta name="robots" content="noindex,nofollow,noarchive">\n<meta name="viewport"'), ('<main>', '<main>\n' + badge)]:
                assert h.count(a) == 1, f'{rel}: {a}'; h = h.replace(a, b)
            if rel == 'index.html': h = h.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<script src="js/symbol.js"></script>', 1); assert 'js/symbol.js' in h
            (out / rel).write_text(h, encoding='utf-8')
        # 3.4.4: Bereits angelegte Home-Bildschirm-Symbole starten auf dieser Seite: in der App gleich zur aktuellen Oberfläche (gleicher Geltungsbereich, gleicher Speicher)
        (out / 'js/symbol.js').write_text("if ((navigator.standalone || matchMedia('(display-mode: standalone)').matches) && !/[?&]ansicht=klassisch/.test(location.search)) location.replace('cockpit/' + location.search + location.hash);\n", encoding='utf-8')
        (out / 'manifest.webmanifest').write_text('{"name":"ChargeCompare TECH Fahrzeugtest","short_name":"CC TECH Test","start_url":"./cockpit/","scope":"./","display":"standalone","background_color":"#ffffff","theme_color":"#0b5d63","lang":"de","icons":[{"src":"icon-180.png","sizes":"180x180","type":"image/png"},{"src":"icon-512.png","sizes":"512x512","type":"image/png"}]}\n', encoding='utf-8')
        # 3.0: Cockpit-Ansicht (cockpit/) – gleiche Module, gleicher Speicher (cc4t.), gleiche Rechenlogik; Tesla: cockpit/?ui=tesla
        proto = Path(__file__).resolve().parent; ck = out / 'cockpit'; ck.mkdir()
        try: short = subprocess.run(['git', '-C', str(proto), 'rev-parse', '--short=7', 'HEAD'], capture_output=True, text=True, check=True).stdout.strip()
        except Exception: short = 'unbekannt'
        for f in ('tokens.css', 'cockpit.css'): shutil.copy(proto / f, ck / f)
        for f in ('cockpit.js', 'journey.js', 'profile30.js'):
            js = (proto / f).read_text(encoding='utf-8').replace("'../app/js/", "'../js/").replace('cc3t.', 'cc4t.').replace('ccx-build"> · Vorschau', f'ccx-build"> · {short}').replace('href="./?ansicht=klassisch" target="_blank" rel="noopener">Klassische Ansicht öffnen<span>neues Fenster</span>', 'href="${wide() ? \'tesla/\' : \'./?ansicht=klassisch\'}">Standardansicht dieser Testversion<span>öffnen</span>')
            assert '../app/' not in js, f; (ck / f).write_text(js, encoding='utf-8')
        h = (proto / 'index.html').read_text(encoding='utf-8')
        for a, b in [('<base href="../app/">', '<base href="../">'), ('href="../prototype/tokens.css"', 'href="cockpit/tokens.css"'), ('href="../prototype/cockpit.css"', 'href="cockpit/cockpit.css"'), ('src="../prototype/cockpit.js"', 'src="cockpit/cockpit.js"'), ('Praxistest</title>', f'Testversion {short}</title>'), ('<meta name="cc-data"', '<meta name="cc-catalog" content="../katalog/catalog.json">\n<meta name="cc-data"'), ('<meta name="viewport"', '<meta name="robots" content="noindex,nofollow,noarchive">\n<meta name="viewport"')]:
            assert h.count(a) == 1, a; h = h.replace(a, b)
        (ck / 'index.html').write_text(h, encoding='utf-8')
        for rel, to in (('index.html', 'cockpit/'), ('tesla/index.html', 'cockpit/?ui=tesla')): # Wechsel zwischen den Ansichten derselben Testversion
            sub(rel, '</div>\n<form id="search"', f' · <a href="{to}" style="color:inherit">Cockpit-Ansicht</a></div>\n<form id="search"', 1)
        shell = ['./', 'katalog/catalog.json', 'index.html', 'standort.html', 'cockpit/', 'cockpit/index.html', 'cockpit/cockpit.js', 'cockpit/journey.js', 'cockpit/profile30.js', 'cockpit/tokens.css', 'cockpit/cockpit.css', 'tesla/', 'tesla/index.html', 'styles.css'] + [f'js/{f.name}' for f in sorted((out / 'js').glob('*.js'))] + sorted(str(f.relative_to(out)) for f in (out / 'vendor').rglob('*') if f.suffix in ('.js', '.css', '.png'))
        (out / 'sw.js').write_text(f"""// ChargeCompare TECH-Fahrzeugtest – eigener Service Worker (nur dieses Verzeichnis, eigener Cache cc4t-shell-*), Netzwerk zuerst, berührt keine fremden Caches.
const C = 'cc4t-shell-1', P = new URL('./', self.registration.scope).pathname;
const SHELL = {shell!r};
// 3.3: Preisdaten: immer zuerst aktuell aus dem Netz; nur bei Ausfall (Fehler, Serverstörung, keine Antwort in 12 s) der zuletzt auf diesem Gerät geladene Stand. Die Zeitstempel in den Daten bleiben unverändert, die App kennzeichnet das Alter.
const D = 'cc4t-preise', MAX = 500; let puts = 0;
const isPrice = u => (u.origin === 'https://uekala.github.io' && u.pathname.startsWith('/ladekrone/')) || (u.origin === location.origin && /\\/data\\/(nl|ch|fr|odh|mobi|qwello|tesla|contracts|research|access|fx\\.json)/.test(u.pathname));
async function price(req, u, e) {{
  const key = u.origin + u.pathname, old = async r => (await (await caches.open(D)).match(key)) || r || Response.error();
  const net = fetch(req).then(r => {{ if (r.ok) {{ const cp = r.clone(); e.waitUntil(caches.open(D).then(async c => {{ await c.put(key, cp); if (++puts % 100 === 0) {{ const ks = await c.keys(); await Promise.all(ks.slice(0, Math.max(0, ks.length - MAX)).map(k => c.delete(k))); }} }}).catch(() => {{ }})); }} return r.status >= 500 || r.status === 429 ? old(r) : r; }}, () => old());
  let t; const late = new Promise(f => {{ t = setTimeout(async () => {{ const c = await (await caches.open(D)).match(key); if (c) f(c); }}, 12000); }});
  return Promise.race([net, late]).finally(() => clearTimeout(t));
}}
// 3.5.2: neue Fassung erst übernehmen, wenn alle Programmdateien vollständig und unverändert ankommen (Prüfsummen in bestand.json); sonst bleibt die bisherige aktiv
const LIST = SHELL.map(u => u), hex = async r => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await r.arrayBuffer()))].map(x => x.toString(16).padStart(2, '0')).join('');
const load = async () => {{
  for (let i = 0; ; i++) {{
    const j = await fetch(P + 'bestand.json', {{ cache: 'no-store' }}).then(r => r.ok ? r.json() : null).catch(() => null), got = []; let bad = 0;
    await Promise.all(LIST.map(async u => {{ const want = j?.files?.[new URL(u, location.href).pathname.slice(P.length)]; try {{ const r = await fetch(new Request(u, {{ cache: i ? 'reload' : 'no-cache' }})); if (!r.ok || r.redirected || (want && await hex(r.clone()) !== want)) {{ if (want) bad++; return; }} got.push([u, r]); }} catch {{ if (want) bad++; }} }}));
    if (!bad || !self.registration.active) {{ const c = await caches.open(C); await Promise.allSettled(got.map(([u, r]) => c.put(u, r))); return; }}
    if (i >= 8) throw new Error('Auslieferung unvollständig');
    await new Promise(r => setTimeout(r, 8000));
  }}
}};
self.addEventListener('install', e => e.waitUntil(load().then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('cc4t-shell') && k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim()).then(() => {{ heal(); }})));
// 3.5.1: offene Seiten älterer Fassungen (ohne Versionswächter) antworten nicht und werden einmalig neu geladen
const heal = async () => {{
  for (const c of (await self.clients.matchAll({{ type: 'window' }})).filter(c => c.frameType === 'top-level')) (async () => {{
    for (let i = 0; i < 5; i++) if (await new Promise(r => {{ const m = new MessageChannel(); m.port1.onmessage = () => r(true); c.postMessage({{ cc: 'build?' }}, [m.port2]); setTimeout(() => r(false), 3000); }})) return;
    await c.navigate(c.url);
  }})().catch(() => {{ }});
}};
// 3.9.8: Safari/WebKit verwirft für Seitenaufrufe jede Antwort, der eine Weiterleitung vorausging; der Browser bekommt deshalb die Weiterleitung selbst.
const page = (req, r) => req.mode === 'navigate' && r?.redirected ? Response.redirect(r.url, 302) : r;
self.addEventListener('fetch', e => {{
  const u = new URL(e.request.url);
  if (e.request.method === 'GET' && isPrice(u)) return e.respondWith(price(e.request, u, e));
  if (/\\/(build|bestand)\\.json$/.test(u.pathname)) return; // Versionsprüfung nie aus dem Gerätespeicher
  if (u.origin !== location.origin || !u.pathname.startsWith(P) || e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request.mode === 'navigate' ? e.request.url : e.request, {{ cache: 'no-cache' }}).then(r => {{ if (r.ok && !r.redirected) {{ const cp = r.clone(); caches.open(C).then(c => c.put(e.request, cp)); }} return r; }}).catch(() => caches.match(e.request)).then(r => page(e.request, r)));
}});
""", encoding='utf-8')
        full = os.environ.get('CC_BUILD') or subprocess.run(['git', '-C', str(proto), 'rev-parse', 'HEAD'], capture_output=True, text=True).stdout.strip() # Versionswächter: gleiche Kennung wie build.json (Workflow, TECH_COMMIT)
        assert re.fullmatch(r'[0-9a-f]{40}', full), 'Kennung (Commit) nicht bestimmbar'; stamp(out, full)
        assert tree_hash(app, out) == before, 'bestehende Dateien wurden verändert'
    except Exception:
        shutil.rmtree(out, ignore_errors=True); raise
    print(f'TECH-Testversion bereitgestellt: {out} ({sum(1 for _ in out.rglob("*") if _.is_file())} Dateien); bestehende Dateien unverändert'); return 0

if __name__ == '__main__':
    raise SystemExit(main(Path(sys.argv[1]), sys.argv[2]))
