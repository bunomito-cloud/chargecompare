#!/usr/bin/env python3
"""2.18: Qwello-Tariffeed -> Kachel-Tarif (Zeitfenster, Deckelung, MwSt, unbekannte Einschränkungen -> kein Preis)."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from build_qwello import convert, addr_key  # noqa: E402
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
check(convert({**t, "elements": [{"restrictions": {"day_of_week": ["MONDAY"]}, "prices": [{"dimension": "ENERGY", "price": "0.5", "unit": "KWH"}]}]}) is None, 'nicht abgebildete Einschränkung -> kein Preis')
check(convert({**t, "prices_include_vat": None}) is None, 'MwSt-Angabe fehlt -> kein Preis')
check(convert({**t, "elements": [{"prices": [{"dimension": "TIME", "price": "0.02", "unit": "MINUTE"}]}]}) is None, 'ohne Energiepreis -> kein Preis')
check(addr_key('Kieler Straße', '615', '22525') == 'kielerstrasse|615|22525' and addr_key('X', '', '22525') is None, 'Adressschlüssel')
sys.exit(0 if ok else 1)
