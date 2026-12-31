#!/usr/bin/env python3
"""2.18: QualiCharge-Tarifregister -> FR-Kacheln (Registertarif vor Freitext, MwSt-Regeln, Ablauf, Zuordnung je Ladepunkt)."""
import csv, io, json, subprocess, sys, tempfile
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from build_fr import qc_tariff  # noqa: E402

NOW = datetime(2026, 12, 16, tzinfo=timezone.utc)
ok = True
def check(cond, msg):
    global ok
    print(('OK   ' if cond else 'FAIL ') + msg); ok &= bool(cond)

def el(*pcs, **restr):
    return {'price_components': list(pcs), **({'restrictions': restr} if restr else {})}

# Monta: netto 0,2916… × 1,2 = 0,35 (glatt) -> belegt netto -> brutto 0,35
r = qc_tariff({'id': 'A', 'currency': 'EUR', 'elements': [el({'vat': 20, 'type': 'ENERGY', 'price': 0.2916666666666667, 'step_size': 1})], 'party_id': 'MON', 'country_code': 'DK', 'last_updated': '2026-12-05T00:22:17Z', 'type': 'AD_HOC_PAYMENT'}, NOW)
check(r['vq'] == 'incl' and r['p'][0]['v'] == 0.35 and r['tt'] == 'AD_HOC_PAYMENT' and r['q'] == 'qc', f'netto belegt -> 0,35 brutto ({r})')
# 0,29 mit MwSt 20, ohne tax_included: Brutto 0,348 nicht glatt -> unklar, Obergrenze ×1,2
r = qc_tariff({'id': 'B', 'currency': 'EUR', 'elements': [el({'vat': 20, 'type': 'ENERGY', 'price': 0.29, 'step_size': 1})], 'party_id': 'MON', 'country_code': 'DK', 'last_updated': '2026-12-08T00:46:40Z'}, NOW)
check(r['vq'] == 'unklar' and r['p'][0]['v'] == 0.29 and r['vhi'] == 1.2, 'MwSt unklar -> Obergrenze brutto')
# tax_included YES -> brutto unverändert; Auslastungsgebühr nur Hinweis
r = qc_tariff({'id': 'C', 'currency': 'EUR', 'tax_included': 'YES', 'elements': [el({'type': 'CONGESTION_TIME', 'price': 30.0, 'step_size': 60}, min_vehicle_soc=80), el({'type': 'ENERGY', 'price': 0.46, 'step_size': 1})], 'party_id': 'TSL', 'country_code': 'FR', 'last_updated': '2026-11-05T23:00:00Z'}, NOW)
check(r['vq'] == 'incl' and [c['t'] for c in r['p']] == ['kwh'] and 'Auslastungsgebühr' in r['alt'], 'Tesla: brutto, Auslastungsgebühr nicht eingerechnet, aber genannt')
# tax_included NO mit Satz: netto + 20 %; Zeit- und Parkgebühr, Startgebühr
r = qc_tariff({'id': 'D', 'currency': 'EUR', 'tax_included': 'NO', 'elements': [el({'vat': 20, 'type': 'ENERGY', 'price': 0.5083, 'step_size': 1000}), el({'vat': 20, 'type': 'TIME', 'price': 20.0, 'step_size': 60}, {'vat': 20, 'type': 'PARKING_TIME', 'price': 20.0, 'step_size': 60}, min_duration=3600, max_duration=18600), el({'vat': 20, 'type': 'FLAT', 'price': 1.0})], 'party_id': 'ELC', 'country_code': 'FR', 'last_updated': '2026-12-07T14:23:30Z'}, NOW)
kw = [c for c in r['p'] if c['t'] == 'kwh'][0]; mn = [c for c in r['p'] if c['t'] == 'min'][0]; fl = [c for c in r['p'] if c['t'] == 'flat'][0]
check(r['vq'] == 'incl' and abs(kw['v'] - 0.61) < 0.001 and mn['f'] == 60 and abs(mn['v'] - 0.4) < 0.001 and fl['v'] == 1.2, f'Electra: 0,61 €/kWh, 0,40 €/min ab 60 min, Start 1,20 € ({r["p"]})')
# tax_included NO ohne Satz -> 20 % angenommen, nur Obergrenze
r = qc_tariff({'id': 'E', 'currency': 'EUR', 'tax_included': 'NO', 'elements': [el({'type': 'ENERGY', 'price': 0.46, 'step_size': 100})], 'party_id': 'PLN', 'country_code': 'FR', 'last_updated': '2026-10-28T14:48:47Z'}, NOW)
check(r['vq'] == 'unklar' and abs(r['p'][0]['v'] - 0.552) < 0.001, 'netto ohne MwSt-Satz -> Obergrenze mit 20 %')
# abgelaufen -> None; künftig -> Gültigkeitsfenster
check(qc_tariff({'id': 'F', 'currency': 'EUR', 'tax_included': 'YES', 'end_date_time': '2026-12-07T00:00:00Z', 'elements': [el({'type': 'ENERGY', 'price': 0.551})]}, NOW) is None, 'abgelaufener Tarif entfällt')
r = qc_tariff({'id': 'G', 'currency': 'EUR', 'tax_included': 'YES', 'start_date_time': '2027-01-01T00:00:00Z', 'elements': [el({'type': 'ENERGY', 'price': 0.5})]}, NOW)
check(r['w'] == {'s': '2027-01-01T00:00:00Z'}, 'künftiger Tarif mit Startzeitpunkt samt Zeitzone')
from build_nl import convert_tariff  # noqa: E402
O = {'id': 'I', 'currency': 'EUR', 'elements': [el({'type': 'ENERGY', 'price': 0.36, 'vat': 21.0})]}
check(convert_tariff({**O, 'start_date_time': '2026-12-31T23:00:00Z'}, now=NOW).get('w') == {'s': '2026-12-31T23:00:00Z'}, 'OCPI (NL/CH): künftiger Tarif gilt nicht sofort')
check(convert_tariff({**O, 'start_date_time': '2026-01-01T00:00:00Z', 'end_date_time': '2027-03-31T22:00:00Z'}, now=NOW).get('w') == {'e': '2027-03-31T22:00:00Z'}, 'OCPI (NL/CH): Tarifende bleibt erhalten')
check('w' not in convert_tariff({**O, 'start_date_time': '2026-01-01T00:00:00Z'}, now=NOW), 'OCPI: längst begonnener Tarif ohne Fenster')
# Tageszeitfenster
r = qc_tariff({'id': 'H', 'currency': 'EUR', 'type': 'AD_HOC_PAYMENT', 'elements': [el({'type': 'ENERGY', 'price': 0.4916, 'step_size': 1}, start_time='06:00', end_time='21:59'), el({'type': 'ENERGY', 'price': 0.325, 'step_size': 1}, start_time='22:00', end_time='23:59')], 'party_id': 'DRV', 'country_code': 'FR', 'last_updated': '2026-12-10T16:01:25Z'}, NOW)
check(len([c for c in r['p'] if c['t'] == 'kwh' and c.get('w')]) == 2, 'Zeitfenster bleiben erhalten')

# Ende-zu-Ende: Station mit 2 Ladepunkten, einer mit Registertarif, einer nur Freitext
irve = io.StringIO(); w = csv.writer(irve)
w.writerow(['id_station_itinerance', 'id_pdc_itinerance', 'consolidated_latitude', 'consolidated_longitude', 'nom_operateur', 'adresse_station', 'puissance_nominale', 'prise_type_combo_ccs', 'prise_type_chademo', 'prise_type_2', 'gratuit', 'tarification', 'paiement_cb', 'paiement_acte', 'date_maj', 'horaires', 'condition_acces'])
w.writerow(['FRX1', 'FRXE1', '48.5734', '7.7521', 'Opérateur X', '1 rue Test', '150', 'true', 'false', 'false', 'false', '0,40€ / kWh', 'true', 'true', '2026-12-01', '24/7'])
w.writerow(['FRX2', 'FRXE3', '48.8566', '2.3522', 'TotalEnergies', '1 Quai', '22', 'true', 'false', 'true', 'false', '', 'true', 'true', '2026-12-01', '24/7'])
w.writerow(['FRX1', 'FRXE2', '48.5734', '7.7521', 'Opérateur X', '1 rue Test', '22', 'false', 'false', 'true', 'false', '0,40€ / kWh', 'true', 'true', '2026-12-01', '24/7'])
w.writerow(['FRX3', 'FRXE4', '48.5735', '7.7525', 'Entreprise Y', '2 rue Test', '22', 'false', 'false', 'true', 'false', '0,20€ / kWh', 'true', 'true', '2026-12-01', '24/7', 'Accès réservé'])
w.writerow(['FRX4', 'FRXE5', '48.5736', '7.7526', 'Opérateur Z', '3 rue Test', '22', 'false', 'false', 'true', 'false', '0,30€ / kWh', 'true', 'true', '2026-12-01', '24/7', 'Accès libre'])
tar = io.StringIO(); w = csv.writer(tar)
w.writerow(['raw', 'start', 'end', 'id_pdc_itinerance'])
w.writerow([json.dumps({'id': 'T1', 'currency': 'EUR', 'tax_included': 'YES', 'type': 'AD_HOC_PAYMENT', 'elements': [el({'type': 'ENERGY', 'price': 0.49})], 'last_updated': '2026-12-10T00:00:00Z'}), '2026-12-10 00:00:00+00:00', '', json.dumps(['FRXE1'])])
w.writerow([json.dumps({'id': 'T0', 'currency': 'EUR', 'tax_included': 'YES', 'elements': [el({'type': 'ENERGY', 'price': 0.99})], 'last_updated': '2026-11-10T00:00:00Z'}), '2026-11-10 00:00:00+00:00', '2026-12-01 00:00:00+00:00', json.dumps(['FRXE1'])])
with tempfile.TemporaryDirectory() as d:
    d = Path(d); (d / 'irve.csv').write_text(irve.getvalue()); (d / 't.csv').write_text(tar.getvalue())
    p = subprocess.run([sys.executable, str(Path(__file__).parent / 'build_fr.py'), '--out', str(d / 'out'), '--src', str(d / 'irve.csv'), '--tarifs', str(d / 't.csv')], capture_output=True, text=True)
    print(p.stderr.strip())
    tiles = list((d / 'out' / 'tiles').glob('*.json'))
    st = [x for t in tiles for x in json.loads(t.read_text())['stations'] if x['id'] == 'fr:FRX1'][0]
    dc = [g for g in st['g'] if g['c'] == 'dc'][0]; ac = [g for g in st['g'] if g['c'] == 'ac'][0]
    check(st['r'][dc['r'][0]]['p'][0]['v'] == 0.49 and st['r'][dc['r'][0]].get('q') == 'qc', 'DC-Ladepunkt: Registertarif 0,49 (abgelaufener 0,99 entfällt)')
    check(st['r'][ac['r'][0]].get('ft') and st['r'][ac['r'][0]]['p'][0]['v'] == 0.40, 'AC-Ladepunkt ohne Registertarif: Freitextpreis bleibt')
    st2 = [x for t in tiles for x in json.loads(t.read_text())['stations'] if x['id'] == 'fr:FRX2'][0]
    check([g['c'] for g in st2['g']] == ['ac'], '22 kW mit Typ 2 und CCS-Kennung -> AC (Fahrzeug-AC-Leistung zählt)')
    ids = {x['id'] for f in tiles for x in json.loads(f.read_text())['stations']}
    check('fr:FRX3' not in ids and 'fr:FRX4' in ids, 'Accès réservé trotz Preis ausgeschlossen, Accès libre bleibt')
    meta = json.loads((d / 'out' / 'meta.json').read_text())
    check(meta['with_register_tariff'] == 1, 'Meta zählt Stationen mit Registertarif')
sys.exit(0 if ok else 1)
