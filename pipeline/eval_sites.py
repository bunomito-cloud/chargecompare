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
    cs = defaultdict(list)
    for f in tiles:
        pass
    import glob, os
    for p in glob.glob(os.path.join(out_dir, 'cs', '*.json')):
        k = os.path.basename(p)[:-5]; cs[k] = json.load(open(p))
    sites = group_afir(rows)
    st = Counter(); dist_b = Counter(); capcmp = Counter(); refs = []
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
        if 'Kurt-Triest' in (s['addr'] or '') or (len(refs) < 40 and len(s['members']) > 1 and m and hash(s['addr']) % 37 == 0):
            refs.append({'op': s['op'], 'addr': s['addr'], 'afir': [s['la'], s['lo']], 'eintraege': len(s['members']), 'evse': s['evse'],
                         'osm': m and {'dist_m': round(m[0]), 'wie': m[1], 'pos': m[2][:2], 'name': m[2][2], 'op': m[2][3], 'kapazitaet': m[2][4], 'standort': m[2][5], 'art': m[2][6]},
                         'osm_kandidaten_150m': [(round(hav(s['la'], s['lo'], c[0], c[1])), c[3], c[5], c[4]) for c in near if hav(s['la'], s['lo'], c[0], c[1]) < 150][:6]})
    res = {'afir_eintraege': len(rows), 'stats': dict(st), 'abstand': dict(dist_b), 'kapazitaet_vs_afir_evse': dict(capcmp), 'refs': refs}
    json.dump(res, open(os.path.join(out_dir, 'eval_sites.json'), 'w'), ensure_ascii=False, indent=1)
    n = st['sites'] or 1
    print(f"AFIR {len(rows)} Einträge -> {st['sites']} Standorte ({st['merged']} zusammengeführt) · OSM-Treffer {st['matched']} ({100 * st['matched'] / n:.0f} %, Betreiber {st['matched_op']}, nur Nähe {st['matched_near']}) · "
          f"Standortname {st['site_name']} ({100 * st['site_name'] / n:.0f} %) · Kapazität {st['cap']} {dict(capcmp)} · Abstand {dict(dist_b)}")


if __name__ == '__main__':
    main(sys.argv[1])
