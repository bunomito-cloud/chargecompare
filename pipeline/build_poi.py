#!/usr/bin/env python3
"""Infrastruktur rund um Ladestationen aus OpenStreetMap (Geofabrik-Länderauszüge).

Lädt je Land den aktuellen Geofabrik-Auszug (*.osm.pbf), filtert mit osmium-tool nur die
benötigten Kategorien und schreibt kompakte Kacheln (0,1° × 0,1°) für die App:
  t Toilette · c Café/Bäckerei · r Restaurant/Imbiss · s Einkauf · g Grünfläche · d Dach/Wetterschutz

Ausgabe:  OUT/meta.json, OUT/t/<y>_<x>.json, OUT/LICENSE.txt
Datensatz: [kat, art, lat, lon, name, öffnungszeiten, extra?]  (extra nur wenn vorhanden)
Lizenz der Ausgabe: ODbL 1.0 (abgeleitete Datenbank aus OpenStreetMap), getrennt von allen anderen App-Daten.

Keine Live-Abfrageserver (Overpass/Nominatim) – nur die frei herunterladbaren Geofabrik-Dateien,
ein Abruf pro Land und Lauf (wöchentlich), ohne Registrierung.
"""
import argparse, re, json, math, os, subprocess, sys, time, urllib.request
from osm_sites import Sites, SITE_FILTER
from collections import defaultdict
from datetime import datetime, timezone

GEOFABRIK = 'https://download.geofabrik.de/europe/{c}-latest.osm.pbf'
UA = 'ChargeCompare-pipeline/1.0 (weekly; +https://github.com/bunomito-cloud/chargecompare)'
DEG = 0.1

FILTER = [
    'nwr/amenity=toilets,cafe,ice_cream,restaurant,fast_food,biergarten,food_court,shelter,fuel',
    'nwr/shop=bakery,pastry,supermarket,convenience,kiosk,department_store,mall,chemist,variety_store',
    'nwr/leisure=park,picnic_site',
    'nwr/landuse=village_green,recreation_ground',
    'wr/parking=multi-storey,underground',
    'nwr/amenity=charging_station',
    'nwr/highway=services,rest_area',
    'nwr/toilets=yes',  # Toiletten in Tankstellen, Gastronomie, Einkaufszentren usw. – nur wenn ausdrücklich erfasst
] + SITE_FILTER  # benannte Flächen für den Standortnamen von Ladestationen (osm_sites.py)
CLOSED = {'private', 'no'}


def classify(t):
    """-> (kat, art) oder None"""
    a, s, l, lu = t.get('amenity'), t.get('shop'), t.get('leisure'), t.get('landuse')
    if a == 'toilets': return 't', 'wc'
    if a in ('cafe', 'ice_cream'): return 'c', a
    if s in ('bakery', 'pastry'): return 'c', s
    if a in ('restaurant', 'fast_food', 'biergarten', 'food_court'): return 'r', a
    if s in ('supermarket', 'convenience', 'kiosk', 'department_store', 'mall', 'chemist', 'variety_store'): return 's', s
    if a == 'fuel': return 's', 'fuel'
    if l in ('park', 'picnic_site'): return 'g', l
    if lu in ('village_green', 'recreation_ground'): return 'g', lu
    if a == 'shelter' and t.get('shelter_type') != 'public_transport': return 'd', 'shelter:' + (t.get('shelter_type') or '')  # Bus-Wartehäuschen: für Ladepausen ohne Belang
    if a == 'parking' and t.get('parking') in ('multi-storey', 'underground'): return 'd', t['parking']
    if a == 'charging_station' and t.get('covered') in ('yes', 'roof', 'partial'): return 'd', 'cs:' + t['covered']
    hw = t.get('highway')
    if hw == 'services': return 'r', 'services'          # Raststätte (Autobahn)
    if hw == 'rest_area' and t.get('toilets') == 'yes': return 't', 'rest_area'  # Parkplatz/Rastplatz mit WC
    if t.get('toilets') == 'yes':                        # sonstiger Ort mit ausdrücklich erfasster Toilette
        for k in ('amenity', 'shop', 'tourism', 'leisure', 'building'):
            if t.get(k): return 't', f'in:{k}={t[k]}'[:40]
        return 't', 'in:other'
    return None


def extra(t, kat):
    x = {}
    if kat == 't' and t.get('toilets') == 'yes' and t.get('amenity') != 'toilets':  # Toilette in einem Betrieb
        x['wc'] = 'yes'
        for k, short in (('toilets:access', 'wa'), ('toilets:fee', 'wf'), ('toilets:wheelchair', 'ww')):
            if t.get(k): x[short] = t[k][:40]
    elif kat == 't':
        for k, short in (('access', 'a'), ('fee', 'f'), ('charge', 'ch'), ('wheelchair', 'w'), ('changing_table', 'b'), ('unisex', 'u')):
            if t.get(k): x[short] = t[k][:40]
    elif t.get('toilets') in ('yes', 'no'):
        x['wc'] = t['toilets']
        for k, short in (('toilets:access', 'wa'), ('toilets:fee', 'wf'), ('toilets:wheelchair', 'ww')):
            if t.get(k): x[short] = t[k][:40]
    if kat in ('c', 'r') and t.get('outdoor_seating'): x['o'] = t['outdoor_seating'][:10]
    if kat == 'd' and t.get('access'): x['a'] = t['access'][:20]
    if t.get('fee') and kat in ('g', 'd'): x['f'] = t['fee'][:20]
    if kat in ('t', 'c', 'r', 's'):
        ad = address(t)
        if ad: x['ad'] = ad
        web = website(t)
        if web: x['web'] = web
        cd = (t.get('opening_hours:check_date') or t.get('check_date:opening_hours') or t.get('check_date') or '')[:10]
        if re.match(r'^\d{4}-\d{2}(-\d{2})?$', cd): x['cd'] = cd
        if t.get('access') in ('customers', 'permissive', 'private') and kat != 't': x['a'] = t['access'][:20]
    return x


def address(t):
    st, hn = t.get('addr:street') or t.get('addr:place'), t.get('addr:housenumber')
    if not st: return ''
    a = f'{st} {hn}' if hn else st
    if t.get('addr:postcode') or t.get('addr:city'): a += ', ' + ' '.join(x for x in (t.get('addr:postcode'), t.get('addr:city')) if x)
    return a[:90]


def website(t):
    for k in ('website', 'contact:website', 'url'):
        v = (t.get(k) or '').strip().split(';')[0].strip()
        if v and not v.startswith(('http://', 'https://')) and '.' in v and ' ' not in v: v = 'https://' + v
        if re.match(r'^https?://[^\s"<>]+$', v) and len(v) <= 160: return v
    return ''


def ring_of(geom):
    if geom['type'] == 'Polygon': return geom['coordinates'][0]
    if geom['type'] == 'MultiPolygon': return max((p[0] for p in geom['coordinates']), key=len)
    return None


def centroid(ring):
    a = cx = cy = 0.0
    for (x0, y0), (x1, y1) in zip(ring, ring[1:]):
        f = x0 * y1 - x1 * y0; a += f; cx += (x0 + x1) * f; cy += (y0 + y1) * f
    if abs(a) < 1e-14:
        return sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring)
    return cx / (3 * a), cy / (3 * a)


def thin(ring, n=12):
    if len(ring) <= n: pts = ring
    else:
        step = (len(ring) - 1) / (n - 1)
        pts = [ring[round(i * step)] for i in range(n)]
    out = []
    for lon, lat in pts: out += [round(lat, 4), round(lon, 4)]  # ≈ 11 m – genügt für „Abstand zur Fläche“
    return out


def tile(lat, lon): return f'{math.floor(lat / DEG)}_{math.floor(lon / DEG)}'


def download(c, dst):
    url = GEOFABRIK.format(c=c)
    for attempt in range(6):  # Wartezeiten 30 s bis 150 s: kurze Netzausfälle des Runners überbrücken
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=120) as r, open(dst, 'wb') as f:
                while True:
                    b = r.read(1 << 22)
                    if not b: break
                    f.write(b)
            return
        except Exception as e:
            print(f'  Download {c} Versuch {attempt + 1} fehlgeschlagen: {e}', file=sys.stderr)
            # Rückfall: curl über IPv4 (Runner melden gelegentlich „Network is unreachable“ auf IPv6-Routen)
            if subprocess.run(['curl', '-4', '-fsSL', '--retry', '2', '-A', UA, '-o', dst, url]).returncode == 0: return
            time.sleep(30 * (attempt + 1))
    raise RuntimeError(f'Download {c} fehlgeschlagen')


def osm_timestamp(pbf):
    r = subprocess.run(['osmium', 'fileinfo', '-g', 'header.option.osmosis_replication_timestamp', pbf], capture_output=True, text=True)
    return r.stdout.strip() or None


def process(pbf, tiles, stats, cc, cstiles):
    flt = pbf + '.flt.pbf'
    subprocess.run(['osmium', 'tags-filter', '--overwrite', '-o', flt, pbf, *FILTER], check=True)
    p = subprocess.Popen(['osmium', 'export', '-f', 'geojsonseq', '-x', 'print_record_separator=false',
                          '--geometry-types=point,polygon', '-a', 'type,id', flt], stdout=subprocess.PIPE, text=True, bufsize=1 << 20)
    sites = Sites()
    for line in p.stdout:
        f = json.loads(line)
        t = f['properties']
        g0 = f['geometry']
        if t.get('amenity') == 'charging_station':
            if g0['type'] == 'Point': sites.add_cs(t, *g0['coordinates'])
            else:
                r0 = ring_of(g0)
                if r0: sites.add_cs(t, *centroid(r0))
        elif g0['type'] != 'Point': sites.add_poly(t, g0)
        if t.get('addr:housenumber') and t.get('amenity') != 'charging_station':
            if g0['type'] == 'Point': sites.add_addr(t, *g0['coordinates'])
            else:
                r1 = ring_of(g0)
                if r1: sites.add_addr(t, *centroid(r1))
        k = classify(t)
        if not k: continue
        kat, art = k
        if t.get('access') in CLOSED: stats['closed'] += 1; continue
        g = f['geometry']; poly = None
        if g['type'] == 'Point': lon, lat = g['coordinates']
        else:
            ring = ring_of(g)
            if not ring: continue
            lon, lat = centroid(ring)
            if kat in ('g', 'd'): poly = ring
        name = (t.get('name') or t.get('brand') or '')[:60]
        oh = (t.get('opening_hours') or '')[:160]
        rec = [kat, art, round(lat, 5), round(lon, 5), name, oh]
        x = extra(t, kat)
        if poly:
            x['id'] = f"{t.get('@type', '?')[0]}{t.get('@id', '')}"
            x['p'] = thin(poly)
        if x: rec.append(x)
        keys = {tile(lat, lon)}
        if poly:
            la = [q[1] for q in poly]; lo = [q[0] for q in poly]
            ts = {f'{y}_{x2}' for y in range(math.floor(min(la) / DEG), math.floor(max(la) / DEG) + 1)
                  for x2 in range(math.floor(min(lo) / DEG), math.floor(max(lo) / DEG) + 1)}
            if len(ts) <= 30: keys |= ts
        for key in keys: tiles[key].append(rec)
        stats[kat] += 1; stats['oh_' + kat] += bool(oh); stats['name_' + kat] += bool(name)
        if kat == 't': stats['t_access'] += bool(t.get('access')); stats['t_fee'] += bool(t.get('fee'))
        stats['cc_' + cc] += 1
    if p.wait() != 0: raise RuntimeError('osmium export fehlgeschlagen')
    sites.resolve(cstiles, stats)
    os.remove(flt)


LICENSE = """Diese Daten (Ordner data/poi) sind eine abgeleitete Datenbank aus OpenStreetMap.
© OpenStreetMap-Mitwirkende – https://www.openstreetmap.org/copyright
Lizenz: Open Database License (ODbL) 1.0 – https://opendatacommons.org/licenses/odbl/1-0/
Quelle der Rohdaten: Geofabrik-Länderauszüge (https://download.geofabrik.de/), Stand siehe meta.json.
Verarbeitung: pipeline/build_poi.py im Repository (Filter auf Toiletten, Gastronomie, Einkauf,
Grünflächen, Wetterschutz; Koordinaten auf 5 Nachkommastellen gerundet, Flächen vereinfacht).
Ordner cs/: Ladestationen (Position, Name, Betreiber, Kapazität, umgebende benannte Fläche) und
benannte Betriebe mit Adresse für den Standortabgleich (pipeline/osm_sites.py).
Diese Datenbank steht unter derselben Lizenz (ODbL) zur Weiterverwendung zur Verfügung.
Die Lizenz der App selbst (siehe LICENSE im Repository) gilt nicht für diese Daten.
"""


SCHEMA = 3  # 2.6: Adressen (ad), Websites (web), Prüfdaten (cd), Zahlungs-/Anmeldeangaben an Ladestationen


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--countries', default='germany,austria,italy,netherlands')
    ap.add_argument('--work', default='/tmp/osm')
    ap.add_argument('--out', default='app/data/poi')
    ap.add_argument('--pbf', help='lokale Datei statt Download (Tests); Format land=pfad[,land=pfad]')
    ap.add_argument('--merge', help='Länderausgaben zusammenführen statt bauen: verzeichnis[,verzeichnis …]')
    ap.add_argument('--previous', help='letzter Gesamtstand: ersetzt Regionen, die in --merge fehlen'); ap.add_argument('--require', default='')
    a = ap.parse_args()
    if a.merge: return merge(a.merge.split(','), a.out, a.previous, a.require.split(',') if a.require else [])
    os.makedirs(a.work, exist_ok=True)
    local = dict(x.split('=', 1) for x in a.pbf.split(',')) if a.pbf else {}
    tiles, stats, sources, cstiles = defaultdict(list), defaultdict(int), {}, defaultdict(list)
    for c in a.countries.split(','):
        t0 = time.time()
        pbf = local.get(c) or os.path.join(a.work, c.replace('/', '-') + '.osm.pbf')
        if c not in local:
            print(f'{c}: Download …', flush=True); download(c, pbf)
        size = os.path.getsize(pbf)
        ts = osm_timestamp(pbf)
        process(pbf, tiles, stats, c, cstiles)
        if c not in local: os.remove(pbf)
        sources[c] = {'url': GEOFABRIK.format(c=c), 'osm_timestamp': ts, 'bytes': size, 'seconds': round(time.time() - t0)}
        print(f'{c}: {size / 1e6:.0f} MB, Stand {ts}, {stats["cc_" + c]} Objekte, {time.time() - t0:.0f} s', flush=True)
    write_out(a.out, tiles, cstiles, stats, sources)


# Umriss (S, N, W, O) je Region, nur um eine ausgefallene Region aus dem letzten Gesamtstand zu ergänzen
AREA = {'germany': (47.2, 55.1, 5.8, 15.1), 'austria': (46.3, 49.1, 9.5, 17.2), 'netherlands': (50.7, 53.8, 3.2, 7.3), 'italy/nord-ovest': (43.7, 46.7, 6.6, 11.5), 'italy/nord-est': (43.7, 47.1, 9.1, 14.0),
        'italy/centro': (40.7, 44.5, 9.6, 14.0), 'italy/sud': (37.9, 42.9, 13.0, 18.6), 'italy/isole': (35.4, 41.4, 8.0, 15.7)}


def land(memo={}):
    """→ Land eines Punkts laut mitgelieferten Grenzen (Raster 0,05°); None in Grenznähe (≈ 5 km), auf See oder außerhalb"""
    if not memo:
        with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'app', 'data', 'geo', 'regions.json'), encoding='utf-8') as f: memo['g'] = [(cc, r, min(r[1::2]), max(r[1::2]), min(r[::2]), max(r[::2])) for cc, rs in json.load(f)['countries'].items() for r in rs]

    def raw(la, lo):
        for cc, r, s, n, w, o in memo['g']:
            if not (s <= la <= n and w <= lo <= o): continue
            c = False; j = len(r) - 2
            for i in range(0, len(r), 2):
                if (r[i + 1] > la) != (r[j + 1] > la) and lo < (r[j] - r[i]) * (la - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]: c = not c
                j = i
            if c: return cc

    def at(la, lo):
        k = (round(la * 20), round(lo * 20))
        if k not in memo: s = {raw(k[0] / 20 + a, k[1] / 20 + b) for a, b in ((0, 0), (.05, .07), (-.05, .07), (.05, -.07), (-.05, -.07))}; memo[k] = s.pop() if len(s) == 1 else None
        return memo[k]
    return at


LAND = {'germany': 'DE', 'austria': 'AT', 'netherlands': 'NL'}  # übrige Regionen: Italien


def fill(prev, regions, tiles, cstiles, sources):
    """3.9.0: Eine Region ohne Paket (Abruf gescheitert, Paket-Zwischenspeicher geräumt) hielt vorher die Aktualisierung aller anderen auf. Ihre
    Einträge kommen jetzt aus dem letzten Gesamtstand, mit dessen Datum; was die neuen Pakete an derselben Stelle führen, gilt."""
    with open(os.path.join(prev, 'meta.json'), encoding='utf-8') as f: m = json.load(f)
    if m.get('schema') != SCHEMA: return
    regions = [r for r in regions if r in m['sources'] and r in AREA]
    if not regions: return
    # Was eindeutig in einem Land mit neuem Paket liegt, gehört nicht zur fehlenden Region (die Gebiete überlappen): sonst kehrten dort abgebaute Stationen zurück und versetzte erschienen doppelt
    box = lambda la, lo: any(s <= la <= n and w <= lo <= o for s, n, w, o in (AREA[r] for r in regions)); at = land()
    want = {LAND.get(r, 'IT') for r in regions}; fresh = {LAND.get(r, 'IT') for r in sources} - want; inside = lambda la, lo: box(la, lo) and at(la, lo) not in fresh
    for k in m['tiles']:
        y, x = (int(v) * DEG for v in k.split('_'))
        if not any(box(y + a * DEG, x + b * DEG) for a in (0, 1) for b in (0, 1)): continue
        have = {(r[0], r[2], r[3]) for r in tiles.get(k, [])}
        with open(os.path.join(prev, 't', k + '.json'), encoding='utf-8') as f: add = [r for r in json.load(f) if (r[0], r[2], r[3]) not in have and inside(r[2], r[3])]
        if add: tiles[k] += add
    for k in m.get('cs_tiles', []):
        with open(os.path.join(prev, 'cs', k + '.json'), encoding='utf-8') as f: b = json.load(f)
        for key, part in ((k, 'c'), ('a:' + k, 'a')):
            have = {(r[0], r[1]) for r in cstiles.get(key, [])}; add = [r for r in b.get(part, []) if (r[0], r[1]) not in have and inside(r[0], r[1])]
            if add: cstiles[key] += add
    for r in regions: sources[r] = {**m['sources'][r], 'kept': True}; print(f'{r}: aus dem letzten Gesamtstand, OSM {m["sources"][r].get("osm_timestamp")}', flush=True)


def merge(dirs, out, prev=None, require=()):
    """Getrennt (parallel) gebaute Länderausgaben zu einem Datenbestand vereinen – Ergebnis wie ein Gesamtlauf."""
    tiles, stats, sources, cstiles = defaultdict(list), defaultdict(int), {}, defaultdict(list)
    for d in dirs:
        with open(os.path.join(d, 'meta.json'), encoding='utf-8') as f: m = json.load(f)
        if m.get('schema') != SCHEMA: raise RuntimeError(f'{d}: Schema {m.get("schema")} statt {SCHEMA}')
        if len(m['sources']) == 1: next(iter(m['sources'].values()))['cs'] = m['stats'].get('cs', 0)  # Bestand je Region: bewahren.py erkennt damit ein fast leeres Paket
        sources.update(m['sources'])
        for k, v in m['stats'].items():
            if k != 'cs_bytes': stats[k] += v
        for k in m['tiles']:
            with open(os.path.join(d, 't', k + '.json'), encoding='utf-8') as f: tiles[k] += json.load(f)
        for k in m.get('cs_tiles', []):
            with open(os.path.join(d, 'cs', k + '.json'), encoding='utf-8') as f: b = json.load(f)
            cstiles[k] += b.get('c', []); cstiles['a:' + k] += b.get('a', [])
    if not sources: raise RuntimeError('keine Länderausgaben')
    miss = [r for r in require if r not in sources]
    if miss and prev and os.path.exists(os.path.join(prev, 'meta.json')): fill(prev, miss, tiles, cstiles, sources); stats['cs'] = sum(len(v) for k, v in cstiles.items() if not k.startswith('a:'))
    write_out(out, tiles, cstiles, stats, sources)


def oldest_first(sources):
    """Ältestes Paket zuerst: Die App nennt als „OSM-Stand“ den ersten Eintrag – bei gemischten Ständen also den vorsichtigen."""
    return dict(sorted(sources.items(), key=lambda kv: str(kv[1].get('osm_timestamp') or '')))


def write_out(out, tiles, cstiles, stats, sources):
    os.makedirs(os.path.join(out, 't'), exist_ok=True)
    os.makedirs(os.path.join(out, 'cs'), exist_ok=True)
    cskeys = sorted({k.split(':', 1)[-1] for k in cstiles}); csbytes = 0
    for k in cskeys:
        body = json.dumps({'c': cstiles.get(k, []), 'a': cstiles.get('a:' + k, [])}, ensure_ascii=False, separators=(',', ':'))
        csbytes += len(body.encode())
        with open(os.path.join(out, 'cs', k + '.json'), 'w', encoding='utf-8') as f: f.write(body)
    stats['cs_bytes'] = csbytes
    total = 0
    for k, recs in tiles.items():
        recs.sort(key=lambda r: (r[0], r[2], r[3]))
        s = json.dumps(recs, ensure_ascii=False, separators=(',', ':'))
        total += len(s.encode())
        with open(os.path.join(out, 't', k + '.json'), 'w', encoding='utf-8') as f: f.write(s)
    meta = {'generated': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), 'schema': SCHEMA, 'deg': DEG, 'license': 'ODbL-1.0',
            'attribution': '© OpenStreetMap-Mitwirkende (ODbL) · Auszüge: Geofabrik', 'sources': oldest_first(sources),
            'tiles': sorted(tiles), 'cs_deg': 0.25, 'cs_tiles': cskeys, 'stats': dict(stats), 'bytes': total}
    with open(os.path.join(out, 'meta.json'), 'w', encoding='utf-8') as f: json.dump(meta, f, ensure_ascii=False, separators=(',', ':'))
    with open(os.path.join(out, 'LICENSE.txt'), 'w', encoding='utf-8') as f: f.write(LICENSE)
    print(f'{len(tiles)} Kacheln, {total / 1e6:.1f} MB gesamt', flush=True)
    print(json.dumps(dict(stats), sort_keys=True))


if __name__ == '__main__':
    main()
