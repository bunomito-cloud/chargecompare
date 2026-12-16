import csv, json, sys, collections, random
csv.field_size_limit(10**9)
random.seed(1)
T = list(csv.DictReader(open('tarifs.csv', encoding='utf-8')))
print('tarif rows', len(T), 'cols', list(T[0].keys()))
types = collections.Counter(); restr = collections.Counter(); cur = collections.Counter(); open_end = 0; pdcs = set(); multi = 0; comp = collections.Counter(); dims = collections.Counter(); pdc_rows = collections.Counter()
for r in T:
    o = json.loads(r['raw']); cur[o.get('currency')] += 1
    if not r['end']: open_end += 1
    ids = json.loads(r['id_pdc_itinerance'] or '[]')
    for i in ids: pdcs.add(i); pdc_rows[i] += 1
    els = o.get('elements', [])
    if len(els) > 1: multi += 1
    sig = []
    for e in els:
        for k in (e.get('restrictions') or {}): restr[k] += 1
        for pc in e.get('price_components', []): types[pc['type']] += 1; sig.append(pc['type'])
    comp[tuple(sorted(set(sig)))] += 1
    for k in o: dims[k] += 1
print('currency', cur); print('open end', open_end); print('unique pdc', len(pdcs)); print('rows>1 elements', multi)
print('pdc with >1 row', sum(1 for v in pdc_rows.values() if v > 1))
print('component types', types); print('restrictions', restr); print('combos', comp.most_common(15)); print('top-level keys', dims)
print('start range', min(r['start'] for r in T), max(r['start'] for r in T))
ends = [r['end'] for r in T if r['end']]; print('end sample', ends[:5])
# Abdeckung gegen Statik
S = {}
for r in csv.DictReader(open('stat.csv', encoding='utf-8')):
    S[r['id_pdc_itinerance']] = r
print('qualicharge static pdc', len(S), 'cols', list(next(iter(S.values())).keys()))
I = set()
for r in csv.DictReader(open('irve.csv', encoding='utf-8')):
    I.add(r['id_pdc_itinerance'])
print('irve consolidated pdc', len(I))
print('tarif pdc in qc static', len(pdcs & set(S)), 'in irve consolidated', len(pdcs & I))
print('qc static not in irve', len(set(S) - I), 'irve not in qc', len(I - set(S)))
ops = collections.Counter(S[i]['nom_operateur'] for i in pdcs if i in S); print('tarif pdc by operator', ops.most_common(25))
# Stichproben verschiedener Kombinationen
seen = collections.Counter()
for r in random.sample(T, len(T)):
    o = json.loads(r['raw']); k = tuple(sorted({pc['type'] for e in o.get('elements', []) for pc in e.get('price_components', [])})) + tuple(sorted({k for e in o.get('elements', []) for k in (e.get('restrictions') or {})}))
    if seen[k] >= 2: continue
    seen[k] += 1
    print('SAMPLE', r['start'], r['end'] or '-', len(json.loads(r['id_pdc_itinerance'])), json.dumps(o, ensure_ascii=False)[:900])
    if sum(seen.values()) > 40: break
# Paris / Strasbourg / Luxembourg-Grenze: Anteil Ladepunkte mit Tarif
import math
def near(xy, la, lo, km):
    try: x, y = json.loads(xy)
    except Exception: return False
    return math.hypot((y - la) * 111, (x - lo) * 111 * math.cos(math.radians(la))) <= km
for name, la, lo in (('Paris', 48.8566, 2.3522), ('Strasbourg', 48.5734, 7.7521)):
    ids = [i for i, r in S.items() if near(r['coordonneesXY'], la, lo, 10)]
    print(name, 'qc pdc', len(ids), 'mit tarif', sum(1 for i in ids if i in pdcs), 'stations', len({S[i]['id_station_itinerance'] for i in ids}))
