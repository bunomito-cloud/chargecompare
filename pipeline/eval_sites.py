#!/usr/bin/env python3
"""Machbarkeitsauswertung Standortdaten: AFIR (Ladekrone) gruppieren und gegen OSM-Ladestationen (build_poi.py -> cs/) abgleichen.
Gleiche Regeln wie die App (app/js/sites.js). Ausgabe: Kennzahlen + Referenzfälle als JSON und Text."""
import json, math, re, sys, urllib.request
from collections import defaultdict, Counter

LK = 'https://uekala.github.io/ladekrone/v1'
STOP = set('gmbh ag se co kg mbh kgaa ug aktiengesellschaft gesellschaft und the of service services solutions solution mobility emobility e mobil mobilität elektromobilität energie energy energies charging charge charger stadtwerke werke gruppe group deutschland germany holding international europe netz netze strom ladeinfrastruktur smart power plus gmbh co. inc ltd bv b v nv sa spa srl s r l stations station de der die das für fuer'.split())


def toks(s):
    return {w for w in re.sub(r'[^a-z0-9äöüß]+', ' ', (s or '').lower().replace('n-ergie', 'nergie')).split() if len(w) >= 3 and w not in STOP}


def hav(a, b, c, d):
    r = math.pi / 180; h = math.sin((c - a) * r / 2) ** 2 + math.cos(a * r) * math.cos(c * r) * math.sin((d - b) * r / 2) ** 2
    return 2 * 6371008.8 * math.asin(math.sqrt(h))


def get(u):
    with urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'ChargeCompare-eval'}), timeout=60) as r: return json.load(r)


def group_afir(rows):
    """gleicher Betreiber (Tokens) + ≤ 30 m (oder gleiche Adresse ≤ 120 m) -> ein Standort"""
    rows = sorted(rows, key=lambda s: (s['la'], s['lo']))
    sites = []
    grid = defaultdict(list)
    for s in rows:
        k = (round(s['la'] * 500), round(s['lo'] * 500)); best = None
        for a in (-1, 0, 1):
            for b in (-1, 0, 1):
                for site in grid.get((k[0] + a, k[1] + b), ()):
                    if site['ops'] & toks(s.get('o')) or (site['op'] == s.get('o')):
                        d = hav(site['la'], site['lo'], s['la'], s['lo'])
                        same_addr = re.sub(r'\W', '', (site['addr'] or '').lower()) == re.sub(r'\W', '', (s.get('a') or '').lower())
                        if d <= 30 or (same_addr and d <= 120): best = site
        if best: best['members'].append(s); best['evse'] += sum(g.get('n', 1) for g in s.get('g', []))
        else:
            site = {'la': s['la'], 'lo': s['lo'], 'op': s.get('o'), 'ops': toks(s.get('o')), 'addr': s.get('a'), 'members': [s], 'evse': sum(g.get('n', 1) for g in s.get('g', []))}
            sites.append(site); grid[k].append(site)
    return sites


ADDR_RE = re.compile(r'^(.*?)\s+(\d+\s*[a-zA-Z]?(?:\s*[-/]\s*\d+\s*[a-zA-Z]?)?)$')
RANK = {'Einkaufszentrum': 0, 'Parkplatz': 2, 'Restaurant': 2, 'Schnellrestaurant': 2}
sys.path.insert(0, __import__('os').path.dirname(__file__))
from osm_sites import street_norm, hn_norm


def parse_addr(a):
    parts = (a or '').split(',')
    m = ADDR_RE.match(parts[0].strip())
    if m: st_, hn = m.group(1), m.group(2)
    else:
        m = re.match(r'^(\d+[a-zA-Z]?)\s+(\D.*)$', parts[0].strip())
        if not m: return None
        st_, hn = m.group(2), m.group(1)
    pc = re.search(r'\b(\d{4,5})\b', ','.join(parts[1:]))
    return street_norm(st_), hn_norm(hn), pc.group(1) if pc else ''


def hn_eq(a, b):
    if a == b: return True
    def rng(x):
        m = re.match(r'^(\d+)[a-z]?-(\d+)[a-z]?$', x)
        return (int(m.group(1)), int(m.group(2))) if m else None
    def num(x):
        m = re.match(r'^(\d+)$', x); return int(m.group(1)) if m else None
    for r, n in ((rng(a), num(b)), (rng(b), num(a))):
        if r and n is not None and r[0] <= n <= r[1]: return True
    return False


def addr_match(site, addrs_near):
    """wie app/js/sites.js addrMatch: gleiche Straße + Hausnummer (+ PLZ, falls beidseitig), ≤ 300 m, eindeutiger Betrieb höchster Stufe"""
    pa = parse_addr(site['addr'])
    if not pa: return None, 'unparsed'
    hits = [a for a in addrs_near if a[4] == pa[0] and hn_eq(a[5], pa[1]) and not (a[6] and pa[2] and a[6] != pa[2]) and hav(site['la'], site['lo'], a[0], a[1]) <= 300]
    if not hits: return None, 'none'
    best = min(RANK.get(a[3], 1) for a in hits)
    top = {a[2] for a in hits if RANK.get(a[3], 1) == best}
    if len(top) > 1: return None, 'ambiguous'
    return [a for a in hits if a[2] in top][0], 'ok'


def match(site, cs_near):
    """OSM-Ladestation: Betreiber/Marke passt und ≤ 80 m; ohne Betreiberangabe nur eindeutig ≤ 25 m"""
    cands = []
    for c in cs_near:
        d = hav(site['la'], site['lo'], c[0], c[1])
        ot = toks(c[3]) | toks((c[7] if len(c) > 7 else {}).get('b'))
        if ot and site['ops'] & ot and d <= 80: cands.append((d, 'op', c))
        elif not ot and d <= 25: cands.append((d, 'near', c))
    if not cands: return None
    ops = [x for x in cands if x[1] == 'op']
    if ops: return min(ops, key=lambda x: x[0])
    return cands[0] if len(cands) == 1 else None


def main(out_dir, cc='DE'):
    meta = get(f'{LK}/meta.json')
    tiles = [t for t in meta['tiles']]
    rows = []
    for t in tiles:
        try: d = get(f'{LK}/tiles/{t}.json')
        except Exception: continue
        rows += d if isinstance(d, list) else d.get('stations', [])
    rows = [r for r in rows if 47 < r['la'] < 55.2 and 5.8 < r['lo'] < 15.1]
    cs = defaultdict(list); ad = defaultdict(list)
    import glob, os
    for p in glob.glob(os.path.join(out_dir, 'cs', '*.json')):
        k = os.path.basename(p)[:-5]; d = json.load(open(p)); cs[k] = d['c'] if isinstance(d, dict) else d; ad[k] = d.get('a', []) if isinstance(d, dict) else []
    sites = group_afir(rows)
    st = Counter(); dist_b = Counter(); capcmp = Counter(); refs = []; addr_samples = []
    for s in sites:
        st['sites'] += 1; st['merged'] += len(s['members']) > 1
        y, x = math.floor(s['la'] / 0.25), math.floor(s['lo'] / 0.25)
        near = [c for a in (-1, 0, 1) for b in (-1, 0, 1) for c in cs.get(f'{y + a}_{x + b}', []) if abs(c[0] - s['la']) < 0.002 and abs(c[1] - s['lo']) < 0.003]
        m = match(s, near)
        if m:
            d, how, c = m
            st['matched'] += 1; st['matched_' + how] += 1
            dist_b['≤10 m' if d <= 10 else '10–30 m' if d <= 30 else '30–80 m'] += 1
            if c[5]: st['site_name'] += 1
            if c[4] is not None:
                st['cap'] += 1
                capcmp['gleich' if c[4] == s['evse'] else 'OSM kleiner' if c[4] < s['evse'] else 'OSM größer'] += 1
        an = [c for a in (-1, 0, 1) for b in (-1, 0, 1) for c in ad.get(f'{y + a}_{x + b}', []) if abs(c[0] - s['la']) < 0.004 and abs(c[1] - s['lo']) < 0.006]
        am, why = addr_match(s, an)
        st['addr_' + why] += 1
        named = bool(m and m[1] == 'op' and (m[2][5] or m[2][2])) or bool(am)
        st['named_any'] += named
        if am and len(addr_samples) < 60 and hash(s['addr']) % 53 == 0: addr_samples.append({'op': s['op'], 'addr': s['addr'], 'name': am[2], 'art': am[3], 'dist_m': round(hav(s['la'], s['lo'], am[0], am[1]))})
        if 'Kurt-Triest' in (s['addr'] or '') or (len(refs) < 40 and len(s['members']) > 1 and m and hash(s['addr']) % 37 == 0):
            refs.append({'adresse_osm': am and am[2:4], 'op': s['op'], 'addr': s['addr'], 'afir': [s['la'], s['lo']], 'eintraege': len(s['members']), 'evse': s['evse'],
                         'osm': m and {'dist_m': round(m[0]), 'wie': m[1], 'pos': m[2][:2], 'name': m[2][2], 'op': m[2][3], 'kapazitaet': m[2][4], 'standort': m[2][5], 'art': m[2][6]},
                         'osm_kandidaten_150m': [(round(hav(s['la'], s['lo'], c[0], c[1])), c[3], c[5], c[4]) for c in near if hav(s['la'], s['lo'], c[0], c[1]) < 150][:6]})
    res = {'afir_eintraege': len(rows), 'stats': dict(st), 'abstand': dict(dist_b), 'kapazitaet_vs_afir_evse': dict(capcmp), 'refs': refs, 'adress_stichprobe': addr_samples}
    json.dump(res, open(os.path.join(out_dir, 'eval_sites.json'), 'w'), ensure_ascii=False, indent=1)
    n = st['sites'] or 1
    print(f"AFIR {len(rows)} Einträge -> {st['sites']} Standorte ({st['merged']} zusammengeführt) · OSM-Treffer {st['matched']} ({100 * st['matched'] / n:.0f} %, Betreiber {st['matched_op']}, nur Nähe {st['matched_near']}) · "
          f"Standortname OSM-Fläche {st['site_name']} · Adresse {st['addr_ok']} (mehrdeutig {st['addr_ambiguous']}, nicht lesbar {st['addr_unparsed']}) · benannt gesamt {st['named_any']} ({100 * st['named_any'] / n:.0f} %) · Kapazität {st['cap']} {dict(capcmp)} · Abstand {dict(dist_b)}")


if __name__ == '__main__':
    main(sys.argv[1])
