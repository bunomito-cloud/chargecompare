#!/usr/bin/env python3
"""Tesla-Supercharger-Preise (Fahrertarif + Fremdfahrzeuge) aus Kilowatt Index.

Quelle: https://kilowattindex.com – Wiedergabe der Zahlen mit Nennung „Kilowatt Index“
und Link auf die jeweilige Seite erlaubt (https://kilowattindex.com/about/).
Abgerufen werden nur in robots.txt erlaubte Seiten (/site/…, Sitemap), nicht /data/ oder /k/.

Inkrementell: Die Sitemap nennt je Station das Datum der letzten Preisänderung (lastmod).
Seiten werden nur neu geladen, wenn lastmod neuer ist als im Cache (vorheriger Stand,
z. B. von der veröffentlichten App) oder die Station neu ist.

Ausgabe: <out>/sites.json (nur Europa, von der App geladen) und <out>/cache.json (alle Stationen).
"""
import argparse, concurrent.futures as cf, html, json, os, re, sys, time, urllib.request
from datetime import datetime, timezone

BASE = 'https://kilowattindex.com'
UA = 'ChargeCompare/2.1 (+https://github.com/bunomito-cloud/chargecompare)'
EUROPE = set('DE AT IT NL CH FR BE LU DK CZ PL SI HR ES PT HU SK NO SE FI GB IE GR RO BG EE LV LT'.split())


def get(url, tries=2):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=20) as r:
                return r.read().decode('utf-8', 'replace')
        except Exception as e:  # noqa
            if i == tries - 1:
                raise
            time.sleep(2 + 3 * i)


def sitemap():
    s = get(BASE + '/sitemap-site-0.xml')
    return {u: lm for u, lm in re.findall(r'<loc>([^<]+)</loc><lastmod>([^<]+)</lastmod>', s)}


def parse(url, s):
    place = None
    for m in re.findall(r'<script type="application/ld\+json">(.*?)</script>', s, re.S):
        try:
            d = json.loads(m)
        except Exception:
            continue
        if 'Place' in str(d.get('@type')):
            place = d
    if not place:
        return None
    addr = place.get('address') or {}
    geo = place.get('geo') or {}
    rec = {'u': url, 'cc': addr.get('addressCountry'), 'name': place.get('name', '').replace('Tesla Supercharger ', ''),
           'city': addr.get('addressLocality'), 'street': addr.get('streetAddress'),
           'la': geo.get('latitude'), 'lo': geo.get('longitude')}
    km = re.search(r'data-km="([^"]+)"', s)
    if km:
        d = json.loads(html.unescape(km.group(1)))
        rec.update(tz=d.get('tz'), cur=d.get('cur'), unit=d.get('unit'), perDay=d.get('perDay'))
        w = d.get('w') or {}
        for k in ('T', 'N', 'M'):
            if w.get(k):
                rec[k] = w[k]
    text = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', re.sub(r'<script.*?</script>|<style.*?</style>', '', s, flags=re.S))))
    m = re.search(r'Last checked (\d{1,2} \w{3} \d{4}), (\d{2}:\d{2}) UTC', text)
    if m:
        rec['checked'] = datetime.strptime(m.group(1) + ' ' + m.group(2), '%d %b %Y %H:%M').replace(tzinfo=timezone.utc).isoformat()
    m = re.search(r'(Time-of-use|Flat|Dynamic) pricing', text)
    rec['model'] = m.group(1).lower() if m else None
    m = re.search(r'up to (\d+) kW', text)
    rec['kw'] = int(m.group(1)) if m else None
    m = re.search(r'(\d+) stalls', text)
    rec['stalls'] = int(m.group(1)) if m else None
    rec['open'] = 'all' if 'Open to all EVs' in text else ('tesla' if 'Tesla only' in text or 'Tesla vehicles only' in text else None)
    m = re.search(r'Idle fee €?([\d.]+) ?/min', text)
    rec['idle'] = float(m.group(1)) if m else None
    return rec


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', required=True)
    ap.add_argument('--prev', help='URL oder Pfad des vorherigen cache.json')
    ap.add_argument('--workers', type=int, default=3)
    ap.add_argument('--limit', type=int, default=0)
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    cache = {}
    for src in [a.prev, os.path.join(a.out, 'cache.json'), os.path.join(a.out, 'cache.partial.json')]:
        if not src:
            continue
        try:
            raw = get(src) if src.startswith('http') else open(src).read()
            cache = json.loads(raw).get('sites', {})
            print(f'Cache: {len(cache)} Einträge aus {src}')
            break
        except Exception as e:
            print(f'Kein Cache aus {src}: {e}')
    sm = sitemap()
    todo = [u for u, lm in sm.items() if u not in cache or cache[u].get('lm') != lm]
    if a.limit:
        todo = todo[:a.limit]
    print(f'Sitemap: {len(sm)} Stationen, neu/geändert: {len(todo)}')
    errors = 0

    def work(u):
        time.sleep(0.25)
        return u, parse(u, get(u))

    with cf.ThreadPoolExecutor(a.workers) as ex:
        for i, f in enumerate(cf.as_completed([ex.submit(work, u) for u in todo])):
            try:
                u, rec = f.result()
            except Exception as e:
                errors += 1
                if errors <= 10:
                    print('  Fehler:', e, flush=True)
                continue
            if rec:
                rec['lm'] = sm[u]
                cache[u] = rec if rec.get('cc') in EUROPE else {'lm': sm[u], 'cc': rec.get('cc')}
            if i % 200 == 0:
                print(f'  {i}/{len(todo)} {time.strftime("%H:%M:%S")} Fehler {errors}', flush=True)
                json.dump({'sites': cache}, open(os.path.join(a.out, 'cache.partial.json'), 'w'), separators=(',', ':'))
    for u in list(cache):
        if u not in sm:
            del cache[u]  # von der Quelle entfernt
    now = datetime.now(timezone.utc).isoformat(timespec='seconds')
    eu = []
    for u, r in cache.items():
        if r.get('cc') in EUROPE and r.get('la') is not None and r.get('T'):
            eu.append({k: r.get(k) for k in ('u', 'cc', 'name', 'city', 'street', 'la', 'lo', 'tz', 'cur', 'model', 'kw', 'stalls', 'open', 'idle', 'checked', 'lm', 'T', 'N')})
    try:  # EZB-Referenzkurse (1 EUR = x Fremdwährung) für Supercharger außerhalb des Euroraums
        fxr = json.loads(get('https://api.frankfurter.dev/v1/latest?base=EUR')).get('rates', {})
    except Exception as e:
        fxr = {}
        print('Keine Wechselkurse:', e)
    meta = {'v': 1, 'fx': fxr, 'fxSource': 'EZB-Referenzkurse via frankfurter.dev', 'generated': now, 'source': 'Kilowatt Index', 'sourceUrl': BASE + '/',
            'license': 'Zahlen mit Nennung „Kilowatt Index“ und Link auf die Stationsseite (kilowattindex.com/about/)',
            'fetched': len(todo), 'errors': errors, 'count': len(eu)}
    print(json.dumps(meta, ensure_ascii=False))
    if len(eu) < 100 or errors > max(50, len(todo) // 5):
        print('Zu wenige Stationen oder zu viele Fehler – Abbruch, alter Stand bleibt', file=sys.stderr)
        sys.exit(1)
    json.dump({'generated': now, 'sites': cache}, open(os.path.join(a.out, 'cache.json'), 'w'), separators=(',', ':'))
    json.dump({'meta': meta, 'sites': eu}, open(os.path.join(a.out, 'sites.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    if os.path.exists(os.path.join(a.out, 'cache.partial.json')):
        os.remove(os.path.join(a.out, 'cache.partial.json'))


if __name__ == '__main__':
    main()
