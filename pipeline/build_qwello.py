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


DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY']
EMPTY = (None, '', [], {})
ENERGY, MINUTE, FLAT = (0.05, 1.3), 0.6, 10  # €/kWh, €/min und € je Vorgang: außerhalb liegt eine falsch verstandene Einheit vor (gleiche Grenzen wie PRICE_LIMITS der App)


# Bekannte Felder ohne Einfluss auf den Preis; ein unbekanntes Feld, das nach Preis, Grenze oder Gültigkeit klingt, macht den Tarif unverwertbar statt still übergangen zu werden
KNOWN = {'name', 'currency', 'elements', 'prices_include_vat', 'tax_included', 'vat_percent', 'grace_period_minutes', 'type', 'start_date_time', 'end_date_time',
         'prices', 'price_components', 'restrictions', 'max_cost', 'dimension', 'unit', 'price', 'vat', 'step_size', 'last_updated'}
DECIDES = re.compile(r'price|cost|fee|min|max|cap|valid|date|start|end|percent|discount|surcharge|tax|vat|type', re.I)


def known(o: dict) -> None:
    odd = [k for k, v in o.items() if k not in KNOWN and v not in EMPTY and DECIDES.search(k) and not re.match(r'(last_?)?(updated?|created)', k, re.I)]
    if odd:
        raise ValueError('unbekanntes Feld ' + ','.join(sorted(odd))[:60])


def period(t: dict, now: datetime | None = None) -> dict | None:
    """Gültigkeit des ganzen Tarifs (fester Zeitpunkt). Abgelaufen -> ValueError, künftig -> Zeitfenster."""
    now, w = now or datetime.now(timezone.utc), {}
    for key, name in (('s', 'start_date_time'), ('e', 'end_date_time')):
        if t.get(name) in EMPTY:
            continue
        at = datetime.fromisoformat(str(t[name]).replace('Z', '+00:00'))
        at = (at if at.tzinfo else at.replace(tzinfo=timezone.utc)).astimezone(timezone.utc)
        if key == 'e' and at <= now:
            raise ValueError('Tarif abgelaufen')
        if key == 'e' or at > now:
            w[key] = at.strftime('%Y-%m-%dT%H:%M:%SZ')
    return w or None


def cost(r: dict) -> float:
    """Vergleichswert zweier Säulentarife an einer Adresse: 40 kWh in 60 Minuten, je Preisart der höchste gemeldete Wert. Ein erst künftig geltender Tarif verdrängt nie den heutigen."""
    top = lambda k: max([c['v'] for c in r['p'] if c['t'] == k] or [0])
    return 40 * top('kwh') + 60 * top('min') + top('flat') - (1000 if (r.get('w') or {}).get('s') else 0)


def window(r: dict) -> dict | None:
    """Einschränkungen eines Preises -> Zeitfenster. 3.9.1: leere Felder („day_of_week“: null) sind keine Einschränkung; Wochentage und Datumsgrenzen
    werden übernommen. Alles andere (Dauer, Leistung, Energiemenge) bildet die App nicht ab -> ValueError, also kein Preis statt eines falschen."""
    r = {k: v for k, v in (r or {}).items() if v not in EMPTY}
    per, w = {}, {}
    s, e = hm(r.pop('start_time', '00:00')), hm(r.pop('end_time', '24:00'))
    if not (s == e or (s == '00:00' and e in ('23:59', '24:00'))):
        per['t'] = [[s, '24:00' if e in ('23:59', '00:00') else e]] if s < e or e == '00:00' else [[s, '24:00'], ['00:00', e]]
    days = r.pop('day_of_week', None)
    if days:
        d = sorted({DAYS.index(str(x).upper()) for x in days})
        if len(d) < 7:
            per['d'] = d
    if per:
        w['in'] = [per]
    for k, name, t in (('s', 'start_date', '00:00:00'), ('e', 'end_date', '23:59:59')):
        if r.get(name):
            w[k] = f"{datetime.strptime(r.pop(name)[:10], '%Y-%m-%d'):%Y-%m-%d}T{t}"
    if r:
        raise ValueError('Einschränkung ' + ','.join(sorted(r)))
    return w or None


def vat_of(t: dict) -> tuple[float, float]:
    """-> (Faktor auf Brutto, MwSt-Satz); ohne eindeutige Angabe ValueError."""
    incl = t.get('prices_include_vat')
    if incl is None:  # Schreibweise nach OCPI 2.3
        incl = {'YES': True, 'NO': False}.get(str(t.get('tax_included') or '').upper())
    vat = float(t.get('vat_percent') or 0)
    if not vat:
        rates = {float(p['vat']) for el in t.get('elements') or [] for p in prices(el) if p.get('vat') not in EMPTY}
        vat = rates.pop() if len(rates) == 1 else 0
    if vat and not 5 <= vat <= 30:
        raise ValueError(f'MwSt-Satz {vat}')
    if incl is True:
        return 1.0, vat
    if incl is False and vat:
        return 1 + vat / 100, vat
    raise ValueError('MwSt')


def prices(el: dict) -> list:
    return el.get('prices') or el.get('price_components') or []


def convert(t: dict) -> dict | None:
    """Tarif -> Kachelschema oder None. Der Grund einer Ablehnung steht im Protokoll des Abrufs (reason)."""
    try:
        return read(t)
    except (ValueError, TypeError, KeyError, AttributeError) as e:
        convert.reason = str(e)[:80] or type(e).__name__
        return None


convert.reason = ''


def read(t: dict) -> dict:
    if (t.get('currency') or 'EUR') != 'EUR':
        raise ValueError('Währung')
    if str(t.get('type') or 'REGULAR').upper() not in ('REGULAR', 'AD_HOC_PAYMENT'):
        raise ValueError(f"Tarifart {str(t['type'])[:20]}")
    known(t); whole = period(t)
    f, vat = vat_of(t)
    grace = int(t.get('grace_period_minutes') or 0)
    comps = []
    for el in t.get('elements') or []:
        w = window(el.get('restrictions')); known(el)
        for p in prices(el):
            known(p)
            ocpi = not p.get('dimension') and p.get('type')  # OCPI-Schreibweise: Einheit ist festgelegt (kWh bzw. Stunde)
            dim = str(p.get('dimension') or p.get('type') or '').upper()
            unit = str(p.get('unit') or ({'ENERGY': 'KWH', 'TIME': 'HOUR', 'PARKING_TIME': 'HOUR'}.get(dim, '') if ocpi else '')).upper()
            v = float(p.get('price'))
            if dim == 'ENERGY' and unit == 'KWH':
                c = {'t': 'kwh', 'v': round(v * f, 4)}
                if not ENERGY[0] <= c['v'] <= ENERGY[1]:
                    raise ValueError(f"Energiepreis {c['v']} unplausibel")
            elif dim in ('TIME', 'PARKING_TIME') and unit in ('MINUTE', 'MIN', 'HOUR'):
                if not v:
                    continue
                c = {'t': 'min', 'v': round(v * f / (60 if unit == 'HOUR' else 1), 4)}
                if not 0 < c['v'] <= MINUTE:
                    raise ValueError(f"Zeitpreis {c['v']} unplausibel")
                if grace:
                    c['f'] = grace
                if el.get('max_cost') not in EMPTY:
                    c['cap'] = round(float(el['max_cost']) * f, 2)
                    if c['cap'] <= 0:
                        raise ValueError(f"Deckel {c['cap']} unplausibel")
            elif dim in ('FLAT', 'SESSION') and v:
                c = {'t': 'flat', 'v': round(v * f, 4)}
                if not 0 < c['v'] <= FLAT:
                    raise ValueError(f"Startgebühr {c['v']} unplausibel")
            elif not v:
                continue
            else:
                raise ValueError(f'Preisart {dim[:20]}/{unit[:10]}')
            if w:
                c['w'] = w
            comps.append(c)
    if not any(c['t'] == 'kwh' for c in comps):
        raise ValueError('kein Energiepreis')
    return {'p': comps, 'vq': 'incl', 'vat': vat, 'q': 'qwello', 'alt': (t.get('name') or '')[:80], **({'w': whole} if whole else {})}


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
            skipped += 1; w = 'Adresse' if not k else 'kein Tarif' if not e.get('tariff') else 'Tarifform ' + ','.join(sorted(e['tariff']))[:200] + ': ' + convert.reason; why[w] = why.get(w, 0) + 1; continue
        same = lambda x: json.dumps([x['p'], x.get('w')], sort_keys=True)
        if k in by and same(by[k]['r']) != same(r):
            by[k] = {'k': k, 'r': {**max(by[k]['r'], r, key=cost), 'mix': 1}}  # unterschiedliche Säulentarife: konservativ der insgesamt teurere, samt Zeitgebühr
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
