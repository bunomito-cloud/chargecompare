"""Ladestationen aus OpenStreetMap mit belegtem Standortkontext (Teil von build_poi.py).

Je OSM-Ladestation (amenity=charging_station): Position, Name, Betreiber/Marke/Netz, Kapazität (gleichzeitig ladbare
Fahrzeuge laut OSM), DC-Hinweis, Zugang, Überdachung – und ein Standortname NUR, wenn die Ladestation innerhalb einer
benannten Fläche liegt (Kundenparkplatz, Markt-/Tankstellen-/Hotelgelände, Raststätte, Einzelhandelsfläche).
Bloße Nähe zu einem Geschäft ergibt keinen Standortnamen.
Ausgabe: Kacheln 0,25° (wie die Ladedaten) – {"c": [[lat, lon, name, betreiber, kapazität, standort, standortart, extra]],
 "a": [[lat, lon, name, art, straße_norm, hausnr, plz]]} – a: benannte Betriebe mit Adresse für den Adressabgleich
(Standortname nur bei identischer Straße + Hausnummer wie in der Ladepunktmeldung, nie wegen bloßer Nähe).
"""
import math, re
from collections import defaultdict

SDEG = 0.25
GENERIC_PARK = re.compile(r'^(p\s?\d*|(e-?|elektro(fahrzeug|auto)?-?|kunden-?|besucher-?|mitarbeiter-?|öffentlicher\s)?(parkplatz|parkplätze|parking|parkdeck|tiefgarage|parkhaus|stellplätze?|ladeparkplatz))$', re.I)
GENERIC_CS = re.compile(r'^(e-?)?(lade(station|säule|punkt)|charging( station| point)?|elektrotankstelle|stromtankstelle|e-?tankstelle|wallbox)$', re.I)
SITE_KIND = {
    'parking': 'Parkplatz', 'fuel': 'Tankstelle', 'hotel': 'Hotel', 'motel': 'Motel', 'services': 'Raststätte', 'rest_area': 'Rastplatz',
    'retail': 'Einkaufsgelände', 'car': 'Autohaus', 'supermarket': 'Supermarkt', 'mall': 'Einkaufszentrum', 'department_store': 'Kaufhaus',
    'doityourself': 'Baumarkt', 'furniture': 'Möbelhaus', 'restaurant': 'Restaurant', 'fast_food': 'Schnellrestaurant', 'cafe': 'Café',
}
SITE_FILTER = ['wr/amenity=parking', 'wr/shop', 'wr/tourism=hotel,motel', 'wr/landuse=retail', 'wr/building=retail,supermarket,commercial,hotel',
               # Adressabgleich: Betriebe, an deren Adresse Ladepunkte typischerweise gemeldet werden
               'n/shop=supermarket,mall,department_store,doityourself,hardware,furniture,car,garden_centre', 'n/tourism=hotel,motel']
PAY_KEYS = {'credit_cards', 'debit_cards', 'girocard', 'visa', 'mastercard', 'maestro', 'v_pay', 'american_express', 'contactless', 'apple_pay', 'google_pay', 'paypal', 'app', 'cash', 'coins', 'notes', 'membership_card', 'charging_cards', 'cards', 'sms'}
AUTH_KEYS = {'none', 'app', 'membership_card', 'nfc', 'phone_call', 'short_message', 'money_card', 'debit_card', 'credit_card', 'contactless', 'qr_code'}
ADDR_SHOP = {'supermarket', 'mall', 'department_store', 'doityourself', 'hardware', 'furniture', 'car', 'garden_centre'}
ADDR_RANK = {'Einkaufszentrum': 0, 'Parkplatz': 2, 'Restaurant': 2, 'Schnellrestaurant': 2}


def street_norm(s):
    """gleiche Regel wie app/js/sites.js streetNorm"""
    s = (s or '').lower().replace('ß', 'ss').replace('strasse', 'str').replace('str.', 'str')
    return re.sub(r'[^a-z0-9äöüàèéìòù]+', '', s)


def hn_norm(s): return re.sub(r'\s+', '', (s or '').lower())


def addr_candidate(t):
    """benannter Betrieb mit vollständiger Adresse -> (name, art) oder None"""
    if not (t.get('addr:street') and t.get('addr:housenumber')): return None
    name = t.get('name') or t.get('brand')
    if not name: return None
    sh, a, tour, hw = t.get('shop'), t.get('amenity'), t.get('tourism'), t.get('highway')
    if sh in ADDR_SHOP: return name, SITE_KIND.get(sh, 'Geschäft')
    if a == 'fuel': return name, 'Tankstelle'
    if a == 'parking' and t.get('name') and not GENERIC_PARK.match(t['name'].strip()): return t['name'], 'Parkplatz'
    if tour in ('hotel', 'motel'): return name, SITE_KIND[tour]
    if hw == 'services': return name, 'Raststätte'
    if a in ('restaurant', 'fast_food') and (t.get('brand') or t.get('drive_through') == 'yes'): return name, SITE_KIND[a]
    return None


def stile(lat, lon): return f'{math.floor(lat / SDEG)}_{math.floor(lon / SDEG)}'


def norm(s): return re.sub(r'[^a-z0-9äöüß]+', ' ', (s or '').lower()).strip()


def site_candidate(t, geom_type):
    """benannte Fläche, die einen Standort beschreibt -> (name, art) oder None"""
    if geom_type == 'Point': return None
    a, sh, tour, hw, lu, b = t.get('amenity'), t.get('shop'), t.get('tourism'), t.get('highway'), t.get('landuse'), t.get('building')
    if a == 'parking':
        nm = t.get('name') if t.get('name') and not GENERIC_PARK.match(t['name'].strip()) else None
        nm = nm or t.get('operator') or t.get('brand')
        return (nm, 'Parkplatz') if nm else None
    name = t.get('name') or t.get('brand')
    if not name: return None
    if sh: return name, SITE_KIND.get(sh, 'Geschäft')
    if a in ('fuel', 'restaurant', 'fast_food', 'cafe'): return name, SITE_KIND[a]
    if tour in ('hotel', 'motel'): return name, SITE_KIND[tour]
    if hw in ('services', 'rest_area'): return name, SITE_KIND[hw]
    if lu == 'retail': return name, 'Einkaufsgelände'
    if b in ('retail', 'supermarket', 'commercial', 'hotel'): return name, {'hotel': 'Hotel', 'supermarket': 'Supermarkt'}.get(b, 'Geschäftsgebäude')
    return None


DC_SOCKETS = ('socket:type2_combo', 'socket:chademo', 'socket:tesla_supercharger_ccs')


def power_kw(v):
    """OSM-Leistungsangabe (z. B. '300 kW', '22', '11000 W') -> kW; unplausible Werte -> None"""
    m = re.match(r'^\s*([0-9]+(?:[.,][0-9]+)?)\s*(kw|w|kva)?\s*$', str(v).split(';')[0].lower())
    if not m: return None
    x = float(m.group(1).replace(',', '.'))
    if m.group(2) == 'w': x /= 1000
    return round(x) if 1 <= x <= 1000 else None


def cs_record(t, lon, lat):
    op = t.get('operator') or ''
    brand = t.get('brand') or t.get('network') or ''
    name = (t.get('name') or '').strip()
    if name and (GENERIC_CS.match(name) or norm(name) in (norm(op), norm(brand))): name = ''
    cap = None
    try: cap = int(str(t.get('capacity', '')).split(';')[0])
    except ValueError: pass
    sockets = 0; dc = False; kw = 0; akw = 0
    for k, v in t.items():
        if k.startswith('socket:') and k.count(':') == 1:
            try: sockets += int(v)
            except ValueError: pass
            if k in DC_SOCKETS: dc = True
        elif k.startswith('socket:') and k.endswith(':output') and k.count(':') == 2:
            p = power_kw(v)
            if p and k.rsplit(':', 1)[0] in DC_SOCKETS: kw = max(kw, p)
            elif p: akw = max(akw, p)
    # 3.8.2: ohne Leistung je Stecker zählt die Angabe zur ganzen Säule; ab 40 kW ist es ein Schnelllader
    if not (kw or akw):
        p = power_kw(t.get('charging_station:output') or t.get('maxpower') or '')
        if p and (dc or p >= 40): kw, dc = p, True
        elif p: akw = p
    x = {}
    if brand and norm(brand) != norm(op): x['b'] = brand[:40]
    if t.get('access'): x['a'] = t['access'][:20]
    if t.get('covered'): x['c'] = t['covered'][:10]
    if sockets: x['s'] = sockets
    if dc: x['dc'] = 1
    if kw: x['kw'] = kw
    if akw: x['akw'] = akw
    # Zahlung/Freischaltung laut OSM (Community-Angabe je Ladestation, nur ausdrückliche yes/no-Werte)
    pay = {k[8:]: v for k, v in t.items() if k.startswith('payment:') and k[8:] in PAY_KEYS and v in ('yes', 'no')}
    if pay: x['pay'] = pay
    auth = {k[15:]: v for k, v in t.items() if k.startswith('authentication:') and k[15:] in AUTH_KEYS and v in ('yes', 'no')}
    if auth: x['auth'] = auth
    for k, short in (('fee', 'fee'), ('charge', 'chg'), ('opening_hours', 'oh'), ('parking:fee', 'pf'), ('maxstay', 'ms'),
                     # 2.17: weitere Zugangs-/Parkmerkmale (Community-Angaben, nur Anzeige bzw. Zugangsbewertung)
                     ('access:conditional', 'ac'), ('parking:fee:conditional', 'pfc'), ('barrier', 'bar'), ('ref', 'ref'), ('operator:wikidata', 'wd')):
        if t.get(k): x[short] = t[k][:80]
    for k in ('website', 'contact:website', 'url'):
        v = (t.get(k) or '').strip().split(';')[0]
        if re.match(r'^https?://[^\s"<>]+$', v) and len(v) <= 160: x['web'] = v; break
    cd = (t.get('check_date') or t.get('survey:date') or '')[:10]
    if re.match(r'^\d{4}-\d{2}(-\d{2})?$', cd): x['cd'] = cd
    return {'lat': lat, 'lon': lon, 'name': name[:60], 'op': op[:60], 'cap': cap, 'x': x}


def point_in_ring(lon, lat, ring):
    inside = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i]; xj, yj = ring[j]
        if (yi > lat) != (yj > lat) and lon < (xj - xi) * (lat - yi) / (yj - yi) + xi: inside = not inside
        j = i
    return inside


def ring_area(ring):
    return abs(sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(ring, ring[1:]))) / 2


class Sites:
    """sammelt Ladestationen und benannte Flächen eines Landes; ordnet am Ende per Enthaltensein zu"""
    def __init__(self):
        self.cs, self.polys, self.grid, self.addrs = [], [], defaultdict(list), []

    def add_addr(self, t, lon, lat):
        c = addr_candidate(t)
        if not c: return
        rec = [round(lat, 5), round(lon, 5), c[0][:60], c[1], street_norm(t['addr:street'])[:60], hn_norm(t['addr:housenumber'])[:15], (t.get('addr:postcode') or '')[:8]]
        self.addrs.append(rec)

    def add_cs(self, t, lon, lat): self.cs.append(cs_record(t, lon, lat))

    def add_poly(self, t, geom):
        c = site_candidate(t, geom['type'])
        if not c: return
        rings = [geom['coordinates'][0]] if geom['type'] == 'Polygon' else [p[0] for p in geom['coordinates']]
        for ring in rings:
            if len(ring) < 4 or len(ring) > 5000: continue
            lo = [p[0] for p in ring]; la = [p[1] for p in ring]
            bb = (min(lo), min(la), max(lo), max(la))
            if (bb[2] - bb[0]) > 0.05 or (bb[3] - bb[1]) > 0.05: continue  # > ~4 km: kein Standort
            idx = len(self.polys); self.polys.append((c[0][:60], c[1], ring, bb, ring_area(ring)))
            for gy in range(math.floor(bb[1] * 100), math.floor(bb[3] * 100) + 1):
                for gx in range(math.floor(bb[0] * 100), math.floor(bb[2] * 100) + 1): self.grid[(gy, gx)].append(idx)

    def resolve(self, out, stats):
        for s in self.cs:
            best = None
            for idx in self.grid.get((math.floor(s['lat'] * 100), math.floor(s['lon'] * 100)), ()):
                name, kind, ring, bb, area = self.polys[idx]
                if bb[0] <= s['lon'] <= bb[2] and bb[1] <= s['lat'] <= bb[3] and point_in_ring(s['lon'], s['lat'], ring):
                    if best is None or area < best[2]: best = (name, kind, area)
            site, kind = (best[0], best[1]) if best else ('', '')
            rec = [round(s['lat'], 6), round(s['lon'], 6), s['name'], s['op'], s['cap'], site, kind]
            if s['x']: rec.append(s['x'])
            out[stile(s['lat'], s['lon'])].append(rec)
            stats['cs'] += 1; stats['cs_op'] += bool(s['op']); stats['cs_cap'] += s['cap'] is not None
            stats['cs_name'] += bool(s['name']); stats['cs_site'] += bool(site)
        for a in self.addrs:
            out['a:' + stile(a[0], a[1])].append(a); stats['addr'] += 1
        self.cs, self.polys, self.grid, self.addrs = [], [], defaultdict(list), []
