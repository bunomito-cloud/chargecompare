#!/usr/bin/env python3
"""Zentraler Open-Charge-Map-Abruf (VORBEREITET, nur nach ausdrücklicher Freigabe aktiv).

Aktivierung: Repository-Secret OCM_API_KEY (eigener Schlüssel nur für die Action) UND Repository-Variable
OCM_CENTRAL=on (siehe .github/workflows/ocm.yml). Ohne beides läuft nichts; die App nutzt dann wie bisher
den persönlichen Schlüssel des Geräts.

- Erstabruf je Land, danach nur Änderungen (modifiedsince) – wenige Anfragen pro Tag.
- Übernommen werden nur Einträge mit offener Lizenz des Datenanbieters (OCM selbst: CC BY-SA 4.0).
- Der Schlüssel wird nur im Header gesendet und nie geschrieben oder ausgegeben.
Ausgabe: <out>/meta.json, <out>/tiles/<y>_<x>.json (0,25°-Kacheln, Felder wie die OCM-API, auf das Nötige gekürzt).
"""
import argparse, json, math, os, sys, time, urllib.parse, urllib.request
from collections import defaultdict
from datetime import datetime, timezone

API = 'https://api.openchargemap.io/v3/poi'
DEG = 0.25
OPEN = ('cc by', 'cc0', 'odbl', 'open database', 'open government', 'public domain', 'datenlizenz deutschland')


def fetch(params, key):
    q = urllib.parse.urlencode({'maxresults': '100000', 'compact': 'false', 'verbose': 'false', 'output': 'json', **params})
    req = urllib.request.Request(f'{API}?{q}', headers={'X-API-Key': key, 'User-Agent': 'ChargeCompare-Datenaufbereitung'})
    for i in range(3):
        try:
            with urllib.request.urlopen(req, timeout=120) as r: return json.load(r)
        except Exception as e:  # noqa
            if i == 2: raise RuntimeError(f'OCM-Abruf fehlgeschlagen ({params.get("countrycode")}): {type(e).__name__}') from None
            time.sleep(5 * (i + 1))


def slim(p):
    a = p.get('AddressInfo') or {}
    dp = p.get('DataProvider') or {}
    lic = (dp.get('License') or '').lower()
    return {
        'ID': p['ID'], 'NumberOfPoints': p.get('NumberOfPoints'), 'UsageCost': p.get('UsageCost'), 'StatusTypeID': p.get('StatusTypeID'),
        'DateLastVerified': p.get('DateLastVerified'), 'DateLastStatusUpdate': p.get('DateLastStatusUpdate'),
        'UsageType': {'Title': (p.get('UsageType') or {}).get('Title')}, 'OperatorInfo': {'Title': (p.get('OperatorInfo') or {}).get('Title')},
        'AddressInfo': {k: a.get(k) for k in ('Title', 'AddressLine1', 'Postcode', 'Town', 'Latitude', 'Longitude')} | {'Country': {'ISOCode': (a.get('Country') or {}).get('ISOCode')}},
        'Connections': [{k: c.get(k) for k in ('ConnectionTypeID', 'CurrentTypeID', 'PowerKW', 'Quantity')} for c in p.get('Connections') or []],
        '_lic': dp.get('License') or '', '_open': p.get('DataProviderID') == 1 or any(x in lic for x in OPEN),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--countries', default='AT,IT,CH,SI,HR,ES,FR,BE,LU,CZ,PL,DK')
    ap.add_argument('--out', default='app/data/ocm')
    ap.add_argument('--prev', help='vorheriger Stand (all.json) für inkrementellen Abruf')
    a = ap.parse_args()
    key = os.environ.get('OCM_API_KEY', '')
    if not key: print('Kein OCM_API_KEY – zentraler Abruf nicht freigegeben, nichts zu tun.'); return 0
    prev = {}
    if a.prev and os.path.exists(a.prev):
        with open(a.prev, encoding='utf-8') as f: prev = json.load(f)
    pois = {int(k): v for k, v in prev.get('pois', {}).items()}
    since = prev.get('fetched')
    stats = defaultdict(int)
    for cc in a.countries.split(','):
        params = {'countrycode': cc}
        if since: params['modifiedsince'] = since
        for p in fetch(params, key):
            s = slim(p); stats['received'] += 1
            if s['_open'] and s['AddressInfo']['Latitude'] is not None: pois[s['ID']] = s
            else: pois.pop(s['ID'], None); stats['not_open'] += 1
        time.sleep(1)
    tiles = defaultdict(list)
    for s in pois.values():
        la, lo = s['AddressInfo']['Latitude'], s['AddressInfo']['Longitude']
        tiles[f'{math.floor(la / DEG)}_{math.floor(lo / DEG)}'].append({k: v for k, v in s.items() if not k.startswith('_')})
    os.makedirs(os.path.join(a.out, 'tiles'), exist_ok=True)
    for k, v in tiles.items():
        with open(os.path.join(a.out, 'tiles', k + '.json'), 'w', encoding='utf-8') as f: json.dump(v, f, ensure_ascii=False, separators=(',', ':'))
    now = datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    meta = {'generated': now, 'deg': DEG, 'tiles': sorted(tiles), 'count': len(pois), 'countries': a.countries.split(','), 'stats': dict(stats),
            'license': 'Open Charge Map (CC BY-SA 4.0) bzw. offene Lizenz des jeweiligen Datenanbieters', 'source': 'https://openchargemap.org'}
    with open(os.path.join(a.out, 'meta.json'), 'w', encoding='utf-8') as f: json.dump(meta, f, ensure_ascii=False)
    with open(os.path.join(a.out, 'all.json'), 'w', encoding='utf-8') as f: json.dump({'fetched': now, 'pois': pois}, f, ensure_ascii=False, separators=(',', ':'))
    print(f'{len(pois)} Stationen in {len(tiles)} Kacheln; {json.dumps(dict(stats))}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
