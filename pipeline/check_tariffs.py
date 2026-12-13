#!/usr/bin/env python3
"""2.8: Vertragstarife automatisch gegen die offizielle Tarifseite des Anbieters prüfen (eine Seite je Tarif, täglich).

Für jeden Tarif mit `verify` im Katalog wird die Seite einmal abgerufen und geprüft, ob alle erwarteten Preisangaben
(z. B. „0,52“) im Seitentext stehen. Ergebnis: app/data/contracts/status.json {plans: {"anbieter/tarif": {ok, at, missing}}}.
- ok=true  -> App zeigt den Tarif als BESTÄTIGT (amtliche Seite, ≤ 10 Tage)
- ok=false -> App nimmt den Tarif aus dem Vergleich (Preis vermutlich geändert)
- nicht abrufbar -> kein Eintrag (App bleibt bei HINWEIS mit Prüfdatum des Katalogs)
Keine Massenabrufe, keine App-Schnittstellen, keine Anmeldung.
"""
import argparse, html, json, re, sys, urllib.request
from datetime import datetime, timezone

UA = 'ChargeCompare-Tarifpruefung (+https://github.com/bunomito-cloud/chargecompare)'


def page_text(url):
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept-Language': 'de-DE,de'})
    with urllib.request.urlopen(req, timeout=30) as r:
        raw = r.read(3_000_000).decode('utf-8', 'replace')
    raw = re.sub(r'(?is)<(script|style)[^>]*>.*?</\1>', ' ', raw)
    return html.unescape(re.sub(r'<[^>]+>', ' ', raw))


def check(text, expect):
    norm = re.sub(r'\s+', ' ', text)
    return [e for e in expect if not re.search(r'(?<![\d,.])' + re.escape(e) + r'(?!\d)', norm)]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--catalog', default='app/data/contracts/catalog.json')
    ap.add_argument('--out', default='app/data/contracts/status.json')
    a = ap.parse_args()
    cat = json.load(open(a.catalog, encoding='utf-8'))
    now = datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    plans, cache = {}, {}
    for p in cat['providers']:
        for pl in p['plans']:
            v = pl.get('verify')
            if not v: continue
            key = f"{p['id']}/{pl['id']}"
            try:
                if v['url'] not in cache: cache[v['url']] = page_text(v['url'])
                text = cache[v['url']]
                miss = check(text, v['expect'])
                found = sorted(set(re.findall(r'(?<![\d,.])\d,\d{2}(?=\s*(?:€|Euro|EUR|ct))', re.sub(r'\s+', ' ', text))))
                if miss and not found:
                    # Seite enthält gar keine Preise (z. B. per JavaScript nachgeladen) -> kein Urteil, Katalogstand bleibt HINWEIS
                    print(f'{key}: keine Preise im Seiten-HTML (vermutlich nachgeladen) – nicht prüfbar')
                    continue
                plans[key] = {'ok': not miss, 'at': now, 'missing': miss, 'url': v['url']}
                print(f'{key}: {"bestätigt" if not miss else "ABWEICHUNG, fehlt " + ", ".join(miss)} · Seite nennt: {", ".join(found[:12])}')
            except Exception as e:  # nicht abrufbar -> kein Urteil
                print(f'{key}: nicht abrufbar ({type(e).__name__})')
    json.dump({'checked': now, 'plans': plans}, open(a.out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    return 0


if __name__ == '__main__':
    sys.exit(main())
