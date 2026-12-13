#!/usr/bin/env python3
"""Wechselkurse: offizielle EZB-Referenzkurse (täglich, kostenlos, frei nutzbar mit Quellenangabe).
Ausgabe app/data/fx.json: {"date", "source", "rates": {"CHF": 0.93, ...}} mit 1 EUR = r Fremdwährung.
"""
import argparse, json, re, sys, urllib.request

URL = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml'


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--out', default='app/data/fx.json'); a = ap.parse_args()
    req = urllib.request.Request(URL, headers={'User-Agent': 'ChargeCompare-pipeline'})
    xml = urllib.request.urlopen(req, timeout=30).read().decode('utf-8')
    date = re.search(r"time=['\"](\d{4}-\d{2}-\d{2})['\"]", xml).group(1)
    rates = {c: float(r) for c, r in re.findall(r"currency=['\"]([A-Z]{3})['\"]\s+rate=['\"]([0-9.]+)['\"]", xml)}
    if not {'CHF', 'CZK'} <= rates.keys(): raise SystemExit('EZB-Kurse unvollständig')
    json.dump({'date': date, 'source': 'EZB-Referenzkurs', 'url': URL, 'rates': rates}, open(a.out, 'w'), indent=1)
    print(f'EZB {date}: {len(rates)} Kurse (CHF {rates["CHF"]}, CZK {rates["CZK"]})', file=sys.stderr)


if __name__ == '__main__':
    main()
