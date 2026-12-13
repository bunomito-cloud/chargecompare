#!/usr/bin/env python3
"""Frankreich: nationale konsolidierte IRVE-Basis (transport.data.gouv.fr, Licence Ouverte 2.0) -> Kacheln wie NL/CH/DE.

Quelle: https://www.data.gouv.fr/datasets/base-nationale-des-points-de-recharge-pour-vehicules-electriques-en-france-irve
(statische, dedoublonnierte Datei, täglich konsolidiert). Je Ladepunkt eine Zeile; hier je Station zusammengefasst.
Preise: nur das Freitextfeld „tarification“. Übernommen wird ausschließlich ein eindeutig lesbarer Energiepreis
(z. B. „0,29€ / kWh“, „36 cts/kWh“, „par défaut : 0.4667€ par kwh de charge“). Zeitfenster („entre … et …“),
mehrere unterschiedliche kWh-Preise, Spannen oder Verweise auf Webseiten -> kein Preis (unbekannt).
Weitere Bestandteile (Zeit-/Anschlussgebühren) im Text -> Preis mit Hinweis „weitere Gebühren laut Text“.
Zahlung: paiement_cb / paiement_acte laut Betreibermeldung.
Aufruf: python pipeline/build_fr.py --out app/data/fr [--src irve.csv]
"""
from __future__ import annotations
import argparse, csv, io, json, math, re, sys, urllib.request
from datetime import datetime, timezone
from pathlib import Path

URL = 'https://proxy.transport.data.gouv.fr/resource/consolidation-transport-irve-statique'
TILE = 0.25
NUM = r'(\d+(?:[.,]\d+)?)'


def parse_price(txt: str):
    """-> (eur_per_kwh, extra_fees: bool) oder None"""
    t = (txt or '').strip().lower().replace('€', '€')
    if not t or len(t) > 400 or 'http' in t or 'www.' in t:
        return None
    if re.search(r'entre \d|de \d{1,2}h|\bà partir de\b|\bdès\b|\bjusqu|\bheures? creuses|\bmin(imum)?\b.*€', t):
        return None  # Zeitfenster/Spannen/Mindestpreise -> nicht eindeutig
    vals = set()
    for m in re.finditer(NUM + r'\s*(€|eur|euros?)?\s*(ttc\s*)?(/|par|le|du)\s*kwh', t):
        vals.add(float(m.group(1).replace(',', '.')))
    for m in re.finditer(NUM + r'\s*(cts?|centimes?|c€|cents?)\s*(ttc\s*)?(/|par|le|du)?\s*kwh', t):
        vals.add(float(m.group(1).replace(',', '.')) / 100)
    vals = {round(v, 4) for v in vals if 0.05 <= v <= 1.5}
    if len(vals) != 1:
        return None
    rest = re.sub(NUM + r'\s*(€|eur|euros?|cts?|centimes?|c€|cents?)?\s*(ttc\s*)?(/|par|le|du)?\s*kwh( de charge)?', ' ', t)
    extra = bool(re.search(r'\d+([.,]\d+)?\s*(€|eur|cts?)', rest))
    return vals.pop(), extra


def truthy(v):
    return str(v).strip().lower() in ('true', '1', 'oui', 'yes')


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', required=True, type=Path)
    ap.add_argument('--src', type=Path)
    a = ap.parse_args()
    if a.src:
        text = a.src.read_text(encoding='utf-8')
    else:
        req = urllib.request.Request(URL, headers={'User-Agent': 'ChargeCompare-pipeline (+https://github.com/bunomito-cloud/chargecompare)'})
        with urllib.request.urlopen(req, timeout=600) as r:
            text = r.read().decode('utf-8')
    stations: dict[str, dict] = {}
    n_rows = 0
    for row in csv.DictReader(io.StringIO(text)):
        n_rows += 1
        try:
            la = float(row.get('consolidated_latitude') or 'x'); lo = float(row.get('consolidated_longitude') or 'x')
        except ValueError:
            continue
        if not (41.0 < la < 51.5 and -5.5 < lo < 10.0):
            continue
        sid = row.get('id_station_itinerance') or row.get('id_station_local') or f'{la:.5f},{lo:.5f}'
        st = stations.setdefault(sid, {'la': round(la, 5), 'lo': round(lo, 5), 'o': (row.get('nom_operateur') or row.get('nom_enseigne') or row.get('nom_amenageur') or '').split(' | ')[0].strip(),
                                       'a': (row.get('adresse_station') or '').strip()[:120], 'groups': {}, 'prices': set(), 'extra': False, 'txt': '', 'cb': False, 'acte': False,
                                       'free': False, 'u': row.get('date_maj') or '', 'oh': (row.get('horaires') or '').strip()[:60]})
        try:
            kw = round(float(row.get('puissance_nominale') or 0), 1) or None
        except ValueError:
            kw = None
        if kw and kw > 1000:
            kw = round(kw / 1000, 1)  # teils in W gemeldet
        dc = truthy(row.get('prise_type_combo_ccs')) or truthy(row.get('prise_type_chademo'))
        cur = 'dc' if dc else 'ac'
        conn = 'ccs' if truthy(row.get('prise_type_combo_ccs')) else 'chademo' if truthy(row.get('prise_type_chademo')) else 'type2'
        g = st['groups'].setdefault((cur, kw, conn), {'n': 0, 'c': cur, 'kw': kw, 'k': [conn], 'r': []})
        g['n'] += 1
        if truthy(row.get('gratuit')):
            st['free'] = True
        p = parse_price(row.get('tarification'))
        if p:
            st['prices'].add(p[0]); st['extra'] |= p[1]; st['txt'] = (row.get('tarification') or '')[:160]
        st['cb'] |= truthy(row.get('paiement_cb')); st['acte'] |= truthy(row.get('paiement_acte'))
        st['u'] = max(st['u'], row.get('date_maj') or '')
    tiles: dict[str, list] = {}
    n_st = n_pr = 0
    for sid, s in stations.items():
        groups = list(s['groups'].values())
        rates = []
        if len(s['prices']) == 1 and not s['free']:
            v = next(iter(s['prices']))
            rates = [{'p': [{'t': 'kwh', 'v': v}], 'u': s['u'] or None, 'vq': 'unklar', 'vhi': 1.0, 'alt': s['txt'], 'ft': True, **({'xf': 1} if s['extra'] else {})}]
            for g in groups:
                g['r'] = [0]
        rec = {'id': f'fr:{sid}', 's': 'fr', 'la': s['la'], 'lo': s['lo'], 'o': s['o'], 'a': s['a'], 'g': groups, 'r': rates, 'u': s['u'] or None, 'cc': 'FR'}
        pc = (['CB'] if s['cb'] else []) + (['ACTE'] if s['acte'] else [])  # IRVE: paiement_cb / paiement_acte
        if pc:
            rec['pc'] = pc
        if s['oh'] and s['oh'] != '24/7':
            rec['oh'] = s['oh']
        elif s['oh'] == '24/7':
            rec['oh'] = '24/7'
        n_st += 1; n_pr += bool(rates)
        tiles.setdefault(f"{math.floor(s['la'] / TILE)}_{math.floor(s['lo'] / TILE)}", []).append(rec)
    gen = datetime.now(timezone.utc).isoformat(timespec='seconds')
    for d in ('tiles', 'dc'):
        (a.out / d).mkdir(parents=True, exist_ok=True)
        for old in (a.out / d).glob('*.json'):
            old.unlink()
    for key, sts in tiles.items():
        (a.out / 'tiles' / f'{key}.json').write_text(json.dumps({'v': 1, 'tile': key, 'generated': gen, 'stations': sts}, ensure_ascii=False, separators=(',', ':')))
        (a.out / 'dc' / f'{key}.json').write_text(json.dumps({'v': 1, 'tile': key, 'generated': gen, 'stations': [x for x in sts if any(g['c'] == 'dc' for g in x['g'])]}, ensure_ascii=False, separators=(',', ':')))
    meta = {'v': 1, 'generated': gen, 'tile_deg': TILE, 'tiles': sorted(tiles), 'stations': n_st, 'with_price': n_pr, 'rows': n_rows,
            'source': 'Base nationale consolidée IRVE (transport.data.gouv.fr)', 'license': 'Licence Ouverte 2.0 (Etalab)', 'url': URL}
    (a.out / 'meta.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1))
    print(f'FR: {n_rows} Ladepunkte -> {n_st} Stationen, {n_pr} mit eindeutig lesbarem Energiepreis, {len(tiles)} Kacheln', file=sys.stderr)
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
