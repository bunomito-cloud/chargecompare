#!/usr/bin/env python3
"""2.22: Ortsverzeichnis für Orts-/PLZ-Vorschläge (Autocomplete) aus GeoNames (CC BY 4.0, https://www.geonames.org).
Quellen: download.geonames.org/export/dump/cities1000.zip, admin1CodesASCII.txt, export/zip/<CC>.zip (Postleitzahlen).
Umfang: DE/AT/CH/LU alle Orte ≥ 1.000 Einwohner, übrige Nachbar-/Reiseländer ≥ 5.000; PLZ für DE/AT/CH/LU.
Deutsche Namen (Orte und Regionen) aus alternateNamesV2 (Sprache de, bevorzugt, nicht historisch/umgangssprachlich); Originalname bleibt Suchbegriff.
Kein Abruf je Tastendruck: die App lädt die Dateien einmal und sucht lokal. Aufruf: python pipeline/build_places.py --out app/data/places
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
    a1rows = {}
    for line in get(DUMP + 'admin1CodesASCII.txt').decode('utf-8').splitlines():
        code, name, _ascii, gid = line.split('\t'); cc, a1 = code.split('.', 1)
        if cc in CORE | MORE: a1rows[(cc, a1)] = (name, gid)
    rows = []
    z = zipfile.ZipFile(io.BytesIO(get(DUMP + 'cities1000.zip')))
    for row in csv.reader(io.TextIOWrapper(z.open('cities1000.txt'), encoding='utf-8'), delimiter='\t', quoting=csv.QUOTE_NONE):
        gid, name, cc, a1, pop = row[0], row[1], row[8], row[10], int(row[14] or 0)
        if row[6] != 'P' or (cc not in CORE and (cc not in MORE or pop < 5000)): continue
        rows.append((gid, name, round(float(row[4]), 4), round(float(row[5]), 4), cc, a1, pop))
    want = {r[0] for r in rows} | {g for _, g in a1rows.values()}
    de: dict[str, tuple[int, str]] = {}  # geonameid -> (Rang, deutscher Name)
    za = zipfile.ZipFile(io.BytesIO(get(DUMP + 'alternateNamesV2.zip')))
    for line in io.TextIOWrapper(za.open('alternateNamesV2.txt'), encoding='utf-8'):
        f = line.rstrip('\n').split('\t')
        if len(f) < 8 or f[2] != 'de' or f[1] not in want or f[6] == '1' or f[7] == '1': continue
        rank = 0 if f[4] == '1' else 1 if f[5] != '1' else 2
        if f[1] not in de or rank < de[f[1]][0]: de[f[1]] = (rank, f[3])
    admin: dict[str, dict[str, str]] = {}
    en2de: dict[tuple[str, str], str] = {}
    for (cc, a1), (name, gid) in a1rows.items():
        dn = DE_ADMIN.get(cc, {}).get(a1) or (de.get(gid) or (0, name))[1]
        admin.setdefault(cc, {})[a1] = dn; en2de[(cc, name)] = dn
    places = []
    for gid, name, lat, lon, cc, a1, pop in rows:
        dn = (de.get(gid) or (0, name))[1]
        rec = [dn, lat, lon, cc, a1, pop]
        if dn != name: rec.append(name)  # Originalname zusätzlich suchbar (z. B. Wien/Vienna, Venedig/Venezia)
        places.append(rec)
    places.sort(key=lambda r: -r[5])
    zips = []
    for cc in sorted(CORE):
        zz = zipfile.ZipFile(io.BytesIO(get(ZIPS + cc + '.zip')))
        seen = set()
        for row in csv.reader(io.TextIOWrapper(zz.open(cc + '.txt'), encoding='utf-8'), delimiter='\t', quoting=csv.QUOTE_NONE):
            plz, name = row[1], row[2]
            if (plz, name) in seen or not row[9]: continue
            seen.add((plz, name)); zips.append([plz, name, round(float(row[9]), 4), round(float(row[10]), 4), cc, en2de.get((cc, row[3])) or row[3]])
    gen = datetime.now(timezone.utc).isoformat(timespec='seconds')
    meta = {'v': 1, 'generated': gen, 'source': 'GeoNames (cities1000, admin1, alternateNamesV2, Postleitzahlen)', 'license': 'CC BY 4.0', 'attribution': 'Ortsdaten © GeoNames (geonames.org), CC BY 4.0'}
    a.out.mkdir(parents=True, exist_ok=True)
    (a.out / 'places.json').write_text(json.dumps({**meta, 'admin': admin, 'p': places}, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    (a.out / 'plz.json').write_text(json.dumps({**meta, 'z': zips}, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f"Orte {len(places)} ({(a.out / 'places.json').stat().st_size // 1024} KB), PLZ {len(zips)} ({(a.out / 'plz.json').stat().st_size // 1024} KB), deutsche Namen {sum(1 for r in places if len(r) > 6)}", file=sys.stderr)
    return 0

if __name__ == '__main__':
    raise SystemExit(main())
