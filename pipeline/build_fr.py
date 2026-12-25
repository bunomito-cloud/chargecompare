#!/usr/bin/env python3
"""Frankreich: nationale konsolidierte IRVE-Basis (transport.data.gouv.fr, Licence Ouverte 2.0) -> Kacheln wie NL/CH/DE.

Quelle: https://www.data.gouv.fr/datasets/base-nationale-des-points-de-recharge-pour-vehicules-electriques-en-france-irve
(statische, dedoublonnierte Datei, täglich konsolidiert). Je Ladepunkt eine Zeile; hier je Station zusammengefasst.
Preise: nur das Freitextfeld „tarification“. Übernommen wird ausschließlich ein eindeutig lesbarer Energiepreis
(z. B. „0,29€ / kWh“, „36 cts/kWh“, „par défaut : 0.4667€ par kwh de charge“). Zeitfenster („entre … et …“),
mehrere unterschiedliche kWh-Preise, Spannen oder Verweise auf Webseiten -> kein Preis (unbekannt).
Weitere Bestandteile (Zeit-/Anschlussgebühren) im Text -> Preis mit Hinweis „weitere Gebühren laut Text“.
Zahlung: paiement_cb / paiement_acte laut Betreibermeldung.
2.18: Strukturierte Tarife aus dem staatlichen QualiCharge-Register (qualicharge-irve-ocpi-tarifs, Licence Ouverte 2.0):
OCPI-Tarifobjekte je Ladepunkt (id_pdc_itinerance). Vorrang vor dem Freitext; Freitextpreis bleibt für Ladepunkte ohne
Registertarif. MwSt: tax_included=YES -> brutto; tax_included=NO -> netto + gemeldeter Satz; ohne Angabe nur dann netto,
wenn der Bruttowert (Preis × (1 + MwSt)) glatt ist und der gemeldete Wert nicht – sonst „unklar“ (Obergrenze brutto).
Abgelaufene Tarife (end/end_date_time in der Vergangenheit) entfallen; künftige erhalten ein Gültigkeitsfenster.
Aufruf: python pipeline/build_fr.py --out app/data/fr [--src irve.csv] [--tarifs tarifs.csv]
"""
from __future__ import annotations
import argparse, csv, io, json, math, re, sys, urllib.request
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from build_nl import convert_tariff  # noqa: E402  (OCPI -> Kachelschema, wie NDW)

URL = 'https://proxy.transport.data.gouv.fr/resource/consolidation-transport-irve-statique'
TARIF_URL = 'https://proxy.transport.data.gouv.fr/resource/qualicharge-irve-ocpi-tarifs'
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


def _clean(v: float) -> bool:
    return abs(v * 100 - round(v * 100)) < 0.05


def qc_tariff(raw: dict, now: datetime) -> dict | None:
    """QualiCharge-OCPI-Tarif -> Kachel-Tarif (convert_tariff aus build_nl) mit FR-MwSt-Regel."""
    t = dict(raw)
    if t.get('end_date_time'):
        try:
            if datetime.fromisoformat(t['end_date_time'].replace('Z', '+00:00')) < now:
                return None
        except ValueError:
            pass
    tax = (t.get('tax_included') or '').upper()
    if not tax:
        vats = {float(pc['vat']) for el in t.get('elements') or [] for pc in el.get('price_components') or [] if pc.get('vat') is not None}
        kwh = [float(pc['price']) for el in t.get('elements') or [] for pc in el.get('price_components') or [] if pc.get('type') == 'ENERGY' and pc.get('price')]
        if len(vats) == 1 and kwh:
            vat = vats.pop()
            if all(_clean(v * (1 + vat / 100)) for v in kwh) and not all(_clean(v) for v in kwh):
                t['tax_included'] = 'NO'  # OCPI 2.2.1: Preise netto; Bruttowert glatt -> belegt
    rate = convert_tariff(t, default_vat=20.0)
    if not rate:
        return None
    if tax == 'NO' and not any(pc.get('vat') is not None for el in t.get('elements') or [] for pc in el.get('price_components') or []):
        rate['vq'] = 'unklar'; rate['vhi'] = 1.0  # netto ohne gemeldeten Satz: 20 % angenommen -> nur Obergrenze
    if t.get('start_date_time'):
        try:
            if datetime.fromisoformat(t['start_date_time'].replace('Z', '+00:00')) > now:
                rate['w'] = {'s': t['start_date_time'].replace('Z', '')[:19]}
        except ValueError:
            pass
    if any(pc.get('type') == 'CONGESTION_TIME' and pc.get('price') for el in t.get('elements') or [] for pc in el.get('price_components') or []):
        rate['alt'] = ((rate.get('alt') or '') + ' · Auslastungsgebühr möglich (CONGESTION_TIME, nur bei hoher Auslastung; nicht eingerechnet)').strip(' ·')
    rate['q'] = 'qc'
    return rate


def load_tarifs(text: str, now: datetime) -> dict[str, list[dict]]:
    """id_pdc_itinerance -> [Tarife] (aktuelle Zeilen)."""
    out: dict[str, list[dict]] = {}
    csv.field_size_limit(10 ** 8)
    for row in csv.DictReader(io.StringIO(text)):
        if row.get('end'):
            try:
                if datetime.fromisoformat(row['end']) < now:
                    continue
            except ValueError:
                pass
        try:
            raw = json.loads(row['raw']); ids = json.loads(row.get('id_pdc_itinerance') or '[]')
        except (ValueError, KeyError):
            continue
        rate = qc_tariff(raw, now)
        if not rate:
            continue
        for i in ids:
            lst = out.setdefault(i, [])
            if not any(json.dumps(x, sort_keys=True) == json.dumps(rate, sort_keys=True) for x in lst):
                lst.append(rate)
    return out


def truthy(v):
    return str(v).strip().lower() in ('true', '1', 'oui', 'yes')


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', required=True, type=Path)
    ap.add_argument('--src', type=Path)
    ap.add_argument('--tarifs', type=Path)
    a = ap.parse_args()
    if a.src:
        text = a.src.read_text(encoding='utf-8')
    else:
        req = urllib.request.Request(URL, headers={'User-Agent': 'ChargeCompare-pipeline (+https://github.com/bunomito-cloud/chargecompare)'})
        with urllib.request.urlopen(req, timeout=600) as r:
            text = r.read().decode('utf-8')
    now = datetime.now(timezone.utc)
    try:
        if a.tarifs:
            ttext = a.tarifs.read_text(encoding='utf-8')
        else:
            req = urllib.request.Request(TARIF_URL, headers={'User-Agent': 'ChargeCompare-pipeline (+https://github.com/bunomito-cloud/chargecompare)'})
            with urllib.request.urlopen(req, timeout=600) as r:
                ttext = r.read().decode('utf-8')
        qc = load_tarifs(ttext, now)
    except Exception as e:  # Registerausfall: Freitextpreise bleiben (keine Verschlechterung)
        print(f'::warning::QualiCharge-Tarife nicht abrufbar: {e}', file=sys.stderr)
        qc = {}
    stations: dict[str, dict] = {}
    n_rows = n_res = 0
    for row in csv.DictReader(io.StringIO(text)):
        n_rows += 1
        try:
            la = float(row.get('consolidated_latitude') or 'x'); lo = float(row.get('consolidated_longitude') or 'x')
        except ValueError:
            continue
        if not (41.0 < la < 51.5 and -5.5 < lo < 10.0):
            continue
        if 'réserv' in (row.get('condition_acces') or '').lower():
            n_res += 1; continue  # 3.5: „Accès réservé“ ist kein öffentlicher Zugang (eine Preismeldung ändert daran nichts)
        sid = row.get('id_station_itinerance') or row.get('id_station_local') or f'{la:.5f},{lo:.5f}'
        st = stations.setdefault(sid, {'la': round(la, 5), 'lo': round(lo, 5), 'o': (row.get('nom_operateur') or row.get('nom_enseigne') or row.get('nom_amenageur') or '').split(' | ')[0].strip(),
                                       'a': (row.get('adresse_station') or '').strip()[:120], 'b': (row.get('nom_enseigne') or '').strip()[:60], 'groups': {}, 'prices': set(), 'extra': False, 'txt': '', 'cb': False, 'acte': False,
                                       'free': False, 'u': row.get('date_maj') or '', 'oh': (row.get('horaires') or '').strip()[:60], 'qr': [], 'qk': {}})
        try:
            kw = round(float(row.get('puissance_nominale') or 0), 1) or None
        except ValueError:
            kw = None
        if kw and kw > 1000:
            kw = round(kw / 1000, 1)  # teils in W gemeldet
        dc = truthy(row.get('prise_type_combo_ccs')) or truthy(row.get('prise_type_chademo'))
        if dc and truthy(row.get('prise_type_2')) and kw and kw <= 24:
            dc = False  # 2.19: Ladepunkt ≤ 24 kW mit Typ-2-Steckdose und CCS-Kennung (z. B. Belib' BOOST 22 kW) = AC-Ladung
        cur = 'dc' if dc else 'ac'
        conn = 'ccs' if truthy(row.get('prise_type_combo_ccs')) else 'chademo' if truthy(row.get('prise_type_chademo')) else 'type2'
        tix = []
        for rate in qc.get(row.get('id_pdc_itinerance') or '', []):
            k = json.dumps(rate, sort_keys=True)
            if k not in st['qk']:
                st['qk'][k] = len(st['qr']); st['qr'].append(rate)
            tix.append(st['qk'][k])
        g = st['groups'].setdefault((cur, kw, conn, tuple(sorted(tix))), {'n': 0, 'c': cur, 'kw': kw, 'k': [conn], 'r': sorted(tix)})
        g['n'] += 1
        if truthy(row.get('gratuit')):
            st['free'] = True
        p = parse_price(row.get('tarification'))
        if p:
            st['prices'].add(p[0]); st['extra'] |= p[1]; st['txt'] = (row.get('tarification') or '')[:160]
        st['cb'] |= truthy(row.get('paiement_cb')); st['acte'] |= truthy(row.get('paiement_acte'))
        st['u'] = max(st['u'], row.get('date_maj') or '')
    tiles: dict[str, list] = {}
    n_st = n_pr = n_qc = 0
    for sid, s in stations.items():
        groups = list(s['groups'].values())
        rates = list(s['qr'])  # 2.18: Registertarife (Vorrang je Ladepunkt)
        if len(s['prices']) == 1 and not s['free'] and any(not g['r'] for g in groups):
            v = next(iter(s['prices']))
            rates.append({'p': [{'t': 'kwh', 'v': v}], 'u': s['u'] or None, 'vq': 'unklar', 'vhi': 1.0, 'alt': s['txt'], 'ft': True, **({'xf': 1} if s['extra'] else {})})
            for g in groups:
                if not g['r']:
                    g['r'] = [len(rates) - 1]  # Freitextpreis nur für Ladepunkte ohne Registertarif
        rec = {'id': f'fr:{sid}', 's': 'fr', 'la': s['la'], 'lo': s['lo'], 'o': s['o'], 'a': s['a'], **({'b': s['b']} if s['b'] and s['b'] != s['o'] else {}), 'g': groups, 'r': rates, 'u': s['u'] or None, 'cc': 'FR'}
        pc = (['CB'] if s['cb'] else []) + (['ACTE'] if s['acte'] else [])  # IRVE: paiement_cb / paiement_acte
        if pc:
            rec['pc'] = pc
        if s['oh'] and s['oh'] != '24/7':
            rec['oh'] = s['oh']
        elif s['oh'] == '24/7':
            rec['oh'] = '24/7'
        n_st += 1; n_pr += bool(rates); n_qc += bool(s['qr'])
        tiles.setdefault(f"{math.floor(s['la'] / TILE)}_{math.floor(s['lo'] / TILE)}", []).append(rec)
    gen = datetime.now(timezone.utc).isoformat(timespec='seconds')
    for d in ('tiles', 'dc'):
        (a.out / d).mkdir(parents=True, exist_ok=True)
        for old in (a.out / d).glob('*.json'):
            old.unlink()
    for key, sts in tiles.items():
        (a.out / 'tiles' / f'{key}.json').write_text(json.dumps({'v': 1, 'tile': key, 'generated': gen, 'stations': sts}, ensure_ascii=False, separators=(',', ':')))
        (a.out / 'dc' / f'{key}.json').write_text(json.dumps({'v': 1, 'tile': key, 'generated': gen, 'stations': [x for x in sts if any(g['c'] == 'dc' for g in x['g'])]}, ensure_ascii=False, separators=(',', ':')))
    meta = {'v': 1, 'generated': gen, 'tile_deg': TILE, 'tiles': sorted(tiles), 'stations': n_st, 'with_price': n_pr, 'rows': n_rows, 'reserved': n_res,
            'with_register_tariff': n_qc, 'register_pdc': len(qc),
            'source': 'Base nationale consolidée IRVE + QualiCharge-Tarifregister (transport.data.gouv.fr)', 'license': 'Licence Ouverte 2.0 (Etalab)', 'url': URL, 'tariff_url': TARIF_URL}
    (a.out / 'meta.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1))
    print(f'FR: {n_rows} Ladepunkte -> {n_st} Stationen, {n_pr} mit Preis, davon {n_qc} mit QualiCharge-Registertarif ({len(qc)} Ladepunkte im Register), {len(tiles)} Kacheln', file=sys.stderr)
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
