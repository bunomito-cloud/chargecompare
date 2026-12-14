#!/usr/bin/env python3
"""2.10: Grenzen für die Länder-/Regionszuordnung von Stationen ohne (oder mit fragwürdiger) Länderangabe.

Quellen (einmalig erzeugt, Ergebnis im Repository, keine Abrufe zur Laufzeit):
- Länder: Natural Earth 1:50 Mio. „Admin 0 – Countries“ (gemeinfrei), Europa-Ausschnitt.
- Südtirol (Autonome Provinz Bozen): OpenStreetMap-Relation 47046 über Nominatim (ODbL), vereinfacht.
Vereinfachung mit Douglas-Peucker; die App weist ein Land nur zu, wenn der Punkt UND alle Prüfpunkte im Umkreis
(Abstand > Vereinfachungsfehler) im selben Gebiet liegen – grenznahe Punkte bleiben „unbekannt“.
Aufruf: build_geo.py ne_50m_admin_0_countries.geojson suedtirol_nominatim.json app/data/geo/regions.json
"""
import json, sys

EU = set('DE AT IT CH NL BE LU FR CZ SI HR ES PT PL DK SE NO FI IE GB HU SK LI SM MC VA AD BA RS ME MK AL GR RO BG EE LV LT'.split())
BBOX = (-11.0, 34.0, 32.0, 71.5)


def dp(pts, tol):
    if len(pts) < 4: return pts
    keep = [False] * len(pts); keep[0] = keep[-1] = True; stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop(); (x1, y1), (x2, y2) = pts[a], pts[b]; dx, dy = x2 - x1, y2 - y1; L = (dx * dx + dy * dy) or 1e-12
        best, bi = -1, -1
        for i in range(a + 1, b):
            x, y = pts[i]; t = max(0, min(1, ((x - x1) * dx + (y - y1) * dy) / L)); px, py = x1 + t * dx, y1 + t * dy
            d = (x - px) ** 2 + (y - py) ** 2
            if d > best: best, bi = d, i
        if best > tol * tol: keep[bi] = True; stack += [(a, bi), (bi, b)]
    return [p for p, k in zip(pts, keep) if k]


def rings(geom):
    polys = geom['coordinates'] if geom['type'] == 'MultiPolygon' else [geom['coordinates']]
    for poly in polys:
        for r in poly[:1]:  # nur Außenringe (Exklaven als eigene Polygone; Löcher wie San Marino/Vatikan als eigene Länder)
            yield r


def ring_out(r, tol):
    s = dp([(round(x, 4), round(y, 4)) for x, y in r], tol)
    xs, ys = [p[0] for p in s], [p[1] for p in s]
    if max(xs) < BBOX[0] or min(xs) > BBOX[2] or max(ys) < BBOX[1] or min(ys) > BBOX[3] or len(s) < 4: return None
    return [v for p in s for v in (round(p[0], 3), round(p[1], 3))]


def main(ne, bz, out):
    d = json.load(open(ne, encoding='utf-8'))
    countries = {}
    for f in d['features']:
        p = f['properties']; cc = p.get('ISO_A2_EH') if p.get('ISO_A2_EH') not in (None, '-99') else p.get('ISO_A2')
        if cc not in EU: continue
        rr = [x for x in (ring_out(r, 0.005) for r in rings(f['geometry'])) if x]
        if rr: countries[cc] = rr
    n = json.load(open(bz, encoding='utf-8'))[0]
    reg = {'IT-BZ': [x for x in (ring_out(r, 0.002) for r in rings(n['geojson'])) if x]}
    res = {'v': 1, 'tol_km': 1.0, 'source': 'Natural Earth 1:50m Admin-0 (gemeinfrei); Südtirol: © OpenStreetMap-Mitwirkende (ODbL), Relation 47046', 'countries': countries, 'regions': reg}
    json.dump(res, open(out, 'w', encoding='utf-8'), separators=(',', ':'))
    print(len(countries), 'Länder,', sum(len(v) for v in countries.values()), 'Ringe; Südtirol', sum(len(r) // 2 for r in reg['IT-BZ']), 'Punkte')


if __name__ == '__main__':
    main(*sys.argv[1:4])
