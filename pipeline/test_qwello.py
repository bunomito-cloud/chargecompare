#!/usr/bin/env python3
"""2.18: Qwello-Tariffeed -> Kachel-Tarif (Zeitfenster, Deckelung, MwSt, unbekannte Einschränkungen -> kein Preis)."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from build_qwello import convert, addr_key, cost  # noqa: E402
ok = True
def check(c, m):
    global ok
    print(('OK   ' if c else 'FAIL ') + m); ok &= bool(c)
t = {"currency": "EUR", "vat_percent": 19, "prices_include_vat": True, "grace_period_minutes": 0, "elements": [
    {"restrictions": {"start_time": "07:00", "end_time": "21:00"}, "prices": [{"dimension": "ENERGY", "price": "0.59", "unit": "KWH"}, {"dimension": "TIME", "price": "0.02", "unit": "MINUTE"}]},
    {"restrictions": {"start_time": "21:00", "end_time": "07:00"}, "prices": [{"dimension": "ENERGY", "price": "0.59", "unit": "KWH"}, {"dimension": "TIME", "price": "0.02", "unit": "MINUTE"}], "max_cost": "3.6"}]}
r = convert(t)
night = [c for c in r['p'] if c['t'] == 'min' and c.get('cap')]
check(r['vq'] == 'incl' and len(night) == 1 and night[0]['cap'] == 3.6 and night[0]['w']['in'][0]['t'] == [['21:00', '24:00'], ['00:00', '07:00']], 'Nachtdeckelung 3,60 € nur 21–7 Uhr')
r = convert({**t, "prices_include_vat": False, "elements": [{"prices": [{"dimension": "ENERGY", "price": "0.50", "unit": "KWH"}, {"dimension": "TIME", "price": "1.2", "unit": "HOUR"}]}]})
check(abs(r['p'][0]['v'] - 0.595) < 1e-6 and abs(r['p'][1]['v'] - 0.0238) < 1e-4, 'netto + 19 %, Stundenpreis -> je Minute')
E5 = [{"dimension": "ENERGY", "price": "0.5", "unit": "KWH"}]
one = lambda restr, prices=E5, **x: convert({**t, **x, "elements": [{"restrictions": restr, "prices": prices}]})
check(one({"min_duration": 3600}) is None and one({"max_power": 11}) is None, 'nicht abgebildete Einschränkung -> kein Preis')
# 3.9.1: Ein neues, leeres Feld machte bisher jeden Eintrag unbrauchbar; Wochentage und Datumsgrenzen sind abgebildet
leer = {"start_time": None, "end_time": None, "start_date": None, "end_date": None, "day_of_week": [], "min_duration": None, "max_power": None}
check((one(leer) or {}).get('p') == [{'t': 'kwh', 'v': 0.5}], 'leere Einschränkungsfelder schränken nichts ein')
check((one({**leer, "day_of_week": ["SATURDAY", "SUNDAY"], "start_time": "22:00", "end_time": "06:00"}) or {'p': [{}]})['p'][0].get('w') == {'in': [{'t': [['22:00', '24:00'], ['00:00', '06:00']], 'd': [5, 6]}]}, 'Wochentage und Nachtfenster')
check((one({"start_date": "2027-01-01", "end_date": "2027-03-31"}) or {'p': [{}]})['p'][0].get('w') == {'s': '2027-01-01T00:00:00', 'e': '2027-03-31T23:59:59'}, 'künftige Preisänderung mit Datum')
o = convert({"currency": "EUR", "tax_included": "NO", "elements": [{"price_components": [{"type": "ENERGY", "price": 0.5, "vat": 19}, {"type": "TIME", "price": 1.2, "vat": 19}], "restrictions": None}]})
check(o and abs(o['p'][0]['v'] - 0.595) < 1e-6 and abs(o['p'][1]['v'] - 0.0238) < 1e-4, 'OCPI-Schreibweise: netto + MwSt, Zeitpreis je Stunde')
check(one(None, [{"dimension": "ENERGY", "price": "50", "unit": "KWH"}]) is None and one(None, E5 + [{"dimension": "TIME", "price": "2", "unit": "MINUTE"}]) is None, 'Cent statt Euro bzw. falsche Zeiteinheit -> kein Preis')
check(one(None, [{"dimension": "ENERGY", "price": "0.5"}]) is None and one(None, [{"dimension": "ENERGY", "price": "0.5", "unit": "WH"}]) is None, 'Einheit fehlt oder unbekannt -> kein Preis')
check(convert({**t, "prices_include_vat": None}) is None, 'MwSt-Angabe fehlt -> kein Preis')
check(convert({**t, "elements": [{"prices": [{"dimension": "TIME", "price": "0.02", "unit": "MINUTE"}]}]}) is None, 'ohne Energiepreis -> kein Preis')
# Befunde der Gegenprüfung 3.9.1: Tarifzeitraum, unbekannte Preisfelder, falscher MwSt-Satz und unplausible Gebühren dürfen nie als gültiger Preis erscheinen
check(one(None, end_date_time="2020-01-01T00:00:00Z") is None and (one(None, start_date_time="2099-01-01T00:00:00Z") or {}).get('w') == {'s': '2099-01-01T00:00:00Z'}, 'abgelaufener Tarif -> kein Preis, künftiger erst ab Beginn')
check(all(one(None, **x) is None for x in ({"min_price": 5}, {"type": "PROFILE_CHEAP"}, {"valid_until": "2020-01-01"}, {"service_fee": 1})), 'unbekanntes Feld mit Preis- oder Zeitwirkung -> kein Preis')
check(one(None, internal_note="x", display_color="blue") is not None, 'unbekanntes Feld ohne Wirkung stört nicht')
check(one(None, updated_at="2026-12-30T00:00:00Z") is not None, 'Zeitstempel der Änderung stört nicht')
cap = lambda v: convert({**t, "elements": [{"prices": E5 + [{"dimension": "TIME", "price": "0.02", "unit": "MINUTE"}], "max_cost": v}]})
check(cap("0") is None and cap("-1") is None and cap("3.6") is not None, 'Deckel 0 oder negativ -> kein Preis statt kostenloser Zeit')
check(max(one(None, start_date_time="2099-01-01T00:00:00Z", prices=[{"dimension": "ENERGY", "price": "0.9", "unit": "KWH"}]), one(None), key=cost).get('w') is None, 'künftiger Tarif verdrängt den geltenden nicht')
check(one(None, prices_include_vat=False, vat_percent=0.19) is None, 'MwSt-Satz 0,19 statt 19 -> kein Preis')
check(one(None, E5 + [{"dimension": "FLAT", "price": "500"}]) is None and one(None, E5 + [{"dimension": "TIME", "price": "-6", "unit": "HOUR"}]) is None, 'unplausible Startgebühr, negativer Zeitpreis -> kein Preis')
a, b = one(None), one(None, [{"dimension": "ENERGY", "price": "0.49", "unit": "KWH"}, {"dimension": "TIME", "price": "0.20", "unit": "MINUTE"}])
check(max(a, b, key=cost) is b, 'zwei Säulen einer Adresse: der insgesamt teurere Tarif samt Zeitgebühr')
check(addr_key('Kieler Straße', '615', '22525') == 'kielerstrasse|615|22525' and addr_key('X', '', '22525') is None, 'Adressschlüssel')
sys.exit(0 if ok else 1)
