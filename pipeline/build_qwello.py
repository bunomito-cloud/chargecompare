#!/usr/bin/env python3
"""2.18: Qwello-Direktpreise je Ladestation aus dem Tariffeed der offiziellen Qwello-Preissuche (qwello.de/de/preise).

Quelle: https://tariff.qwello.eu/data/DE.json – dieselbe Datei, die die Preissuche auf qwello.de im Browser lädt
(ein Abruf je Tag, keine Einzelabfragen). Je Ladesäule: EVSE-IDs, Adresse, Tarif (Energiepreis, Infrastruktur-
Nutzungsgebühr je Minute, Tageszeitfenster, Deckelung, Karenzzeit, MwSt-Angabe).
Zuordnung in der App ausschließlich über die Adresse (Straße + Hausnummer + PLZ) zu AFIR-Stationen des Betreibers
Qwello – keine Umkreiszuordnung. Mehrere Säulen mit unterschiedlichem Tarif an derselben Adresse -> höchster Wert (konservativ).
Ausgabe: app/data/qwello/de.json {generated, source, url, n, entries: [{k, r}]} (r im Kachel-Tarifschema).
Aufruf: python pipeline/build_qwello.py --out app/data/qwello/de.json [--src DE.json]
"""
from __future__ import annotations
import argparse, json, re, sys, unicodedata, urllib.request
from datetime import datetime, timezone
from pathlib import Path

URL = 'https://tariff.qwello.eu/data/DE.json'


def norm(s: str) -> str:
    s = unicodedata.normalize('NFKD', (s or '').lower().replace('ß', 'ss'))
    s = ''.join(c for c in s if not unicodedata.combining(c))
    s = re.sub(r'str\.?(?=\s|$)', 'strasse', s)
    return re.sub(r'[^a-z0-9]', '', s)


def addr_key(street: str, num: str, zipcode: str) -> str | None:
    n = re.match(r'\s*(\d+)\s*([a-z]?)', (num or '').lower())
    if not street or not n or not re.fullmatch(r'\d{5}', (zipcode or '').strip()):
        return None
    return f"{norm(street)}|{n.group(1)}{n.group(2)}|{zipcode.strip()}"


def hm(x: str) -> str:
    return x[:5]


def convert(t: dict) -> dict | None:
    if (t.get('currency') or 'EUR') != 'EUR':
        return None
    incl = t.get('prices_include_vat')
    vat = float(t.get('vat_percent') or 0)
    f = 1.0 if incl is True else (1 + vat / 100 if incl is False and vat else None)
    if f is None:
        return None
    grace = int(t.get('grace_period_minutes') or 0)
    comps = []
    for el in t.get('elements') or []:
        r = el.get('restrictions') or {}
        w = None
        if r.get('start_time') and r.get('end_time'):
            s, e = hm(r['start_time']), hm(r['end_time'])
            if not (s == e or (s == '00:00' and e in ('23:59', '24:00'))):
                w = {'in': [{'t': [[s, '24:00' if e in ('23:59', '00:00') else e]] if s < e or e == '00:00' else [[s, '24:00'], ['00:00', e]]}]}
        if set(r) - {'start_time', 'end_time'}:
            return None  # weitere Einschränkungen (Wochentag, Dauer, Leistung) nicht abgebildet -> kein Preis statt falscher Preis
        for p in el.get('prices') or []:
            dim, unit = (p.get('dimension') or '').upper(), (p.get('unit') or '').upper()
            try:
                v = float(p.get('price'))
            except (TypeError, ValueError):
                return None
            if dim == 'ENERGY' and unit == 'KWH':
                c = {'t': 'kwh', 'v': round(v * f, 4)}
            elif dim in ('TIME', 'PARKING_TIME') and unit in ('MINUTE', 'MIN', 'HOUR'):
                if not v:
                    continue
                c = {'t': 'min', 'v': round(v * f / (60 if unit == 'HOUR' else 1), 4)}
                if grace:
                    c['f'] = grace
                if el.get('max_cost') not in (None, ''):
                    c['cap'] = round(float(el['max_cost']) * (1 if incl else f), 2)
            elif dim in ('FLAT', 'SESSION') and v:
                c = {'t': 'flat', 'v': round(v * f, 4)}
            elif not v:
                continue
            else:
                return None
            if w:
                c['w'] = w
            comps.append(c)
    if not any(c['t'] == 'kwh' for c in comps):
        return None
    return {'p': comps, 'vq': 'incl', 'vat': vat, 'q': 'qwello', 'alt': (t.get('name') or '')[:80]}


def main() -> int:
    ap = argparse.ArgumentParser(); ap.add_argument('--out', required=True, type=Path); ap.add_argument('--src', type=Path)
    a = ap.parse_args()
    if a.src:
        data = json.loads(a.src.read_text(encoding='utf-8'))
    else:
        req = urllib.request.Request(URL, headers={'User-Agent': 'ChargeCompare-pipeline (+https://github.com/bunomito-cloud/chargecompare)'})
        with urllib.request.urlopen(req, timeout=120) as r:
            data = json.loads(r.read().decode('utf-8'))
    by: dict[str, dict] = {}
    skipped = 0; why: dict[str, int] = {}
    for e in data:
        ad = e.get('address') or {}
        k = addr_key(ad.get('street'), ad.get('num'), ad.get('zipcode'))
        r = convert(e.get('tariff') or {})
        if not k or not r:
            skipped += 1; w = 'Adresse' if not k else 'kein Tarif' if not e.get('tariff') else 'Tarifform ' + ','.join(sorted(e['tariff']))[:200]; why[w] = why.get(w, 0) + 1; continue
        if k in by and json.dumps(by[k]['r']['p'], sort_keys=True) != json.dumps(r['p'], sort_keys=True):
            hi = max(by[k]['r'], r, key=lambda x: max(c['v'] for c in x['p'] if c['t'] == 'kwh'))
            by[k] = {'k': k, 'r': {**hi, 'mix': 1}}  # unterschiedliche Säulentarife: konservativ höherer Energiepreis
        elif k not in by:
            by[k] = {'k': k, 'r': r}
    # 3.9.0: seit 30.12.2026 war kein Eintrag mehr verwertbar, und die leere Datei ersetzte 878 Preise. Ein solcher Abruf gilt als gescheitert, der letzte Stand bleibt (bewahren.py)
    if skipped * 2 > len(data) or not data:
        print(f'Qwello: {skipped} von {len(data)} Einträgen nicht verwertbar – Format geändert? {dict(sorted(why.items(), key=lambda x: -x[1])[:5])}', file=sys.stderr); return 1
    gen = datetime.now(timezone.utc).isoformat(timespec='seconds')
    out = {'v': 1, 'generated': gen, 'source': 'Qwello – offizielle Preissuche (qwello.de/de/preise), Tariffeed DE', 'url': URL, 'info': 'https://qwello.de/de/preise',
           'n': len(data), 'skipped': skipped, 'entries': sorted(by.values(), key=lambda x: x['k'])}
    a.out.parent.mkdir(parents=True, exist_ok=True)
    a.out.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
    print(f'Qwello: {len(data)} Säulen -> {len(by)} Adressen mit Tarif, {skipped} ohne verwertbaren Tarif', file=sys.stderr)
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
