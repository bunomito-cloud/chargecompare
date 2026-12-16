#!/usr/bin/env python3
"""2.22: Ortsverzeichnis für Orts-/PLZ-Vorschläge (Autocomplete) aus GeoNames (CC BY 4.0, https://www.geonames.org).
Quellen: download.geonames.org/export/dump/cities1000.zip, admin1CodesASCII.txt, export/zip/<CC>.zip (Postleitzahlen).
Umfang: DE/AT/CH/LU alle Orte ≥ 1.000 Einwohner, übrige Nachbar-/Reiseländer ≥ 5.000; PLZ für DE/AT/CH/LU.
Kein Abruf je Tastendruck: die App lädt die Datei einmal und sucht lokal. Aufruf: python pipeline/build_places.py --out app/data/places/places.json
"""
from __future__ import annotations
import argparse, csv, io, json, sys, urllib.request, zipfile
from datetime import datetime, timezone
from pathlib import Path

DUMP = 'https://download.geonames.org/export/dump/'
ZIPS = 'https://download.geonames.org/export/zip/'
CORE = {'DE', 'AT', 'CH', 'LU'}
MORE = {'FR', 'IT', 'NL', 'BE', 'DK', 'PL', 'CZ', 'SI', 'HR'}
# deutsche Namen der Länder/Bundesländer/Kantone (GeoNames liefert englische Admin-1-Namen)
DE_ADMIN = {'DE': {'01': 'Baden-Württemberg', '02': 'Bayern', '16': 'Berlin', '11': 'Brandenburg', '03': 'Bremen', '04': 'Hamburg', '05': 'Hessen', '12': 'Mecklenburg-Vorpommern', '06': 'Niedersachsen', '07': 'Nordrhein-Westfalen', '08': 'Rheinland-Pfalz', '09': 'Saarland', '13': 'Sachsen', '14': 'Sachsen-Anhalt', '10': 'Schleswig-Holstein', '15': 'Thüringen'},
            'AT': {'01': 'Burgenland', '02': 'Kärnten', '03': 'Niederösterreich', '04': 'Oberösterreich', '05': 'Salzburg', '06': 'Steiermark', '07': 'Tirol', '08': 'Vorarlberg', '09': 'Wien'}}
UA = {'User-Agent': 'ChargeCompare-pipeline (+https://github.com/bunomito-cloud/chargecompare)'}

def get(url: str) -> bytes:
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=300) as r:
        return r.read()

def main() -> int:
    ap = argparse.ArgumentParser(); ap.add_argument('--out', required=True, type=Path); a = ap.parse_args()
    admin: dict[str, dict[str, str]] = {}
    for line in get(DUMP + 'admin1CodesASCII.txt').decode('utf-8').splitlines():
        code, name, *_ = line.split('\t'); cc, a1 = code.split('.', 1)
        if cc in CORE | MORE: admin.setdefault(cc, {})[a1] = DE_ADMIN.get(cc, {}).get(a1, name)
    places = []
    z = zipfile.ZipFile(io.BytesIO(get(DUMP + 'cities1000.zip')))
    for row in csv.reader(io.TextIOWrapper(z.open('cities1000.txt'), encoding='utf-8'), delimiter='\t', quoting=csv.QUOTE_NONE):
        gid, name, ascii_, alts, lat, lon, fcl, fcode, cc, _, a1, *_r = row
        pop = int(row[14] or 0)
        if fcl != 'P' or (cc not in CORE and (cc not in MORE or pop < 5000)): continue
        rec = [name, round(float(lat), 4), round(float(lon), 4), cc, a1, pop]
        if pop >= 50000:  # wenige gebräuchliche Exonyme (z. B. Prag, Venedig, Mailand) aus den Alternativnamen (lateinische Schrift)
            al = [x for x in alts.split(',') if x and x != name and x.isascii() is False or (x and x != name and x.replace('-', '').replace(' ', '').isalpha())]
            al = [x for x in dict.fromkeys(al) if 3 <= len(x) <= 30 and all(ord(c) < 0x250 for c in x)][:6]
            if al: rec.append(al)
        places.append(rec)
    places.sort(key=lambda r: -r[5])
    zips = []
    for cc in sorted(CORE):
        zz = zipfile.ZipFile(io.BytesIO(get(ZIPS + cc + '.zip')))
        seen = set()
        for row in csv.reader(io.TextIOWrapper(zz.open(cc + '.txt'), encoding='utf-8'), delimiter='\t', quoting=csv.QUOTE_NONE):
            plz, name, a1 = row[1], row[2], row[4]
            if (plz, name) in seen or not row[9]: continue
            seen.add((plz, name)); zips.append([plz, name, round(float(row[9]), 4), round(float(row[10]), 4), cc, a1, DE_ADMIN.get(cc, {}).get(a1) or row[3]])
    out = {'v': 1, 'generated': datetime.now(timezone.utc).isoformat(timespec='seconds'), 'source': 'GeoNames (cities1000, admin1, Postleitzahlen)',
           'license': 'CC BY 4.0', 'attribution': 'Ortsdaten © GeoNames (geonames.org), CC BY 4.0', 'admin': admin, 'p': places, 'z': zips}
    a.out.parent.mkdir(parents=True, exist_ok=True)
    a.out.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'Orte {len(places)}, PLZ {len(zips)}, {a.out.stat().st_size // 1024} KB', file=sys.stderr)
    return 0

if __name__ == '__main__':
    raise SystemExit(main())
