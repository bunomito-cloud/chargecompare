#!/usr/bin/env python3
"""Letzte Prüfung vor der Veröffentlichung (pages.yml): Kein Datenstand geht schlechter hinaus, als er veröffentlicht ist.

Fehlt ein Stand (Quelle ausgefallen, Zwischenspeicher geräumt), ist er unvollständig, älter als der veröffentlichte oder plötzlich
viel kleiner (leere oder abgeschnittene Antwort), wird der veröffentlichte Stand mit seinem eigenen Datum weitergegeben. Die App zeigt
dieses Datum, datenwacht.yml meldet zu alte Stände. Ist auch der veröffentlichte Stand nicht ladbar, endet das Programm mit
Fehler: Dann wird nichts veröffentlicht, und die bisherige Fassung bleibt vollständig online.
Aufruf: python pipeline/bewahren.py app/data https://…/data
"""
import json, os, shutil, sys, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

SHARE, HOLD_H = 0.7, 72  # weniger als 70 % des veröffentlichten Bestands gilt als Störung der Quelle. Als echt gilt ein Rückgang erst, wenn er mindestens 72 h besteht und ein späterer Abruf ihn bestätigt
LOG = 'halten.json'  # seit wann ein Rückgang besteht, welcher Abruf ihn zuerst zeigte und wie weit; wird mit den Daten veröffentlicht. Das Alter des veröffentlichten Stands taugt dafür nicht: OSM wird wöchentlich erneuert, Orte monatlich
# Quelle: (Verzeichnis je Kachelliste, Bestand)
STATIONS = (lambda m: {'tiles': m['tiles'], 'dc': m['tiles']}, lambda m: m['stations'])  # dc: dieselben Kacheln nur mit Schnellladern
TILED = {
    'nl': STATIONS, 'ch': STATIONS, 'odh': STATIONS, 'fr': STATIONS,
    'poi': (lambda m: {'t': m['tiles'], 'cs': m.get('cs_tiles', [])}, lambda m: m.get('stats', {}).get('cs', 0), lambda m: {r: s['cs'] for r, s in m.get('sources', {}).items() if 'cs' in s}),  # dazu je Region: Ein fast leeres Länderpaket fällt in der Summe nicht auf
}
FILES = {
    'fx.json': lambda d: len(d['rates']), 'qwello/de.json': lambda d: len(d['entries']), 'contracts/status.json': lambda d: len(d['plans']),
    'places/places.json': lambda d: len(d['p']), 'places/plz.json': lambda d: len(d['z']), 'tesla/sites.json': lambda d: len(d['sites']),
}


class Missing(Exception):
    """Stand ist gar nicht veröffentlicht (404)."""


def fetch(url, tries=4):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'Cache-Control': 'no-cache', 'User-Agent': 'chargecompare-bewahren'}), timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 404: raise Missing(url)
            err = e
        except Exception as e: err = e
        if i < tries - 1: time.sleep(PAUSE * (i + 1))
    raise err


PAUSE = float(os.environ.get('BEWAHREN_PAUSE', 5))  # Sekunden zwischen den Versuchen, je Versuch länger


def stamp(m):
    t = datetime.fromisoformat(str(m.get('generated') or m.get('checked') or m.get('date') or m.get('meta', {}).get('generated')).replace('Z', '+00:00'))
    return t if t.tzinfo else t.replace(tzinfo=timezone.utc)


def read(path):
    with open(path, encoding='utf-8') as f: return json.load(f)


def local_tiled(d, spec):
    """→ meta, wenn der Stand vollständig ist; sonst Ausnahme"""
    m = read(os.path.join(d, 'meta.json'))
    gone = [f'{sub}/{k}' for sub, keys in spec[0](m).items() for k in keys if not os.path.isfile(os.path.join(d, sub, k + '.json'))]
    if gone: raise ValueError(f'{len(gone)} gelistete Kacheln fehlen')
    return m


def verdict(new, live, counts, now, seen):
    """→ (Grund, den veröffentlichten Stand zu behalten, oder None; Vermerk für LOG oder None)"""
    gen = None
    try:
        gen = stamp(new)
        if gen < stamp(live): return 'älter als der veröffentlichte Stand', seen
    except Exception: pass
    a, b = counts(new), counts(live); less = [(k, a[k], o) for k, o in b.items() if k in a and a[k] < SHARE * o]  # fehlende Regionen prüft check_poi.py
    if not less: return None, None
    was = (seen or {}).get('n', {})  # Bestand beim ersten Mal. Fehlt eine Region dort oder ist sie seither noch einmal stark gefallen, ist es eine neue Störung
    if any(k not in was or n < SHARE * was[k] for k, n, _ in less): seen = {'seit': now.isoformat(), 'stand': gen.isoformat() if gen else '', 'n': {k: n for k, n, _ in less}}
    k, n, o = min(less, key=lambda x: x[1] / x[2]); later = not gen or not seen['stand'] or gen > datetime.fromisoformat(seen['stand'])
    if all(x[1] for x in less) and later and (now - datetime.fromisoformat(seen['seit'])).total_seconds() / 3600 >= HOLD_H: return None, None
    return f'nur {n} statt {o} Einträge' + (f' in {k}' if k else ''), seen


def mirror(name, meta_raw, spec, root, dst):
    m = json.loads(meta_raw); tmp = dst + '.neu'; shutil.rmtree(tmp, ignore_errors=True)
    jobs = [(sub, k) for sub, keys in spec[0](m).items() for k in keys]
    for sub in {s for s, _ in jobs}: os.makedirs(os.path.join(tmp, sub), exist_ok=True)

    def one(j):
        sub, k = j; b = fetch(f'{root}/{name}/{sub}/{k}.json'); json.loads(b)
        with open(os.path.join(tmp, sub, k + '.json'), 'wb') as f: f.write(b)
    with ThreadPoolExecutor(16) as ex: list(ex.map(one, jobs))
    if name == 'poi':
        with open(os.path.join(tmp, 'LICENSE.txt'), 'wb') as f: f.write(fetch(f'{root}/{name}/LICENSE.txt'))
    with open(os.path.join(tmp, 'meta.json'), 'wb') as f: f.write(meta_raw)
    local_tiled(tmp, spec); shutil.rmtree(dst, ignore_errors=True); os.replace(tmp, dst)


def run(data, root, now=None):
    now = now or datetime.now(timezone.utc); bad = 0; log = {}
    try: before = json.loads(fetch(f'{root}/{LOG}'))
    except Exception: before = {}  # noch keiner veröffentlicht oder nicht lesbar: Die Frist beginnt neu
    for name, spec in list(TILED.items()) + [(k, None) for k in FILES]:
        path = os.path.join(data, name); new = why = live = None; count = spec[1] if spec else FILES[name]
        counts = lambda m: {'': count(m), **(spec[2](m) if spec and len(spec) > 2 else {})}
        try: new = local_tiled(path, spec) if spec else read(path); count(new)
        except Exception as e: new, why = None, 'kein neuer Stand' if isinstance(e, FileNotFoundError) else f'neuer Stand unbrauchbar ({e or type(e).__name__})'
        try:
            raw = fetch(f'{root}/{name}' + ('/meta.json' if spec else '')); live = json.loads(raw); count(live)
        except Missing: live = None
        except Exception as e:
            if new is not None and count(new) > 0: print(f'{name}: neuer Stand, Vergleich nicht möglich ({e})'); continue
            print(f'::error::{name}: {why or "leer"}, veröffentlichter Stand nicht ladbar ({e})'); bad += 1; continue
        if live is None: print(f'{name}: ' + ('erster Stand' if new is not None else 'bisher nicht veröffentlicht')); continue
        if not why: why, note = verdict(new, live, counts, now, before.get(name))
        else: note = before.get(name)
        if note: log[name] = note
        if not why: print(f'{name}: neu, {count(new)} Einträge'); continue
        try:
            if spec: mirror(name, raw, spec, root, path)
            else:
                os.makedirs(os.path.dirname(path), exist_ok=True)
                with open(path, 'wb') as f: f.write(raw)
            print(f'::warning::{name}: {why} – veröffentlichter Stand vom {stamp(live):%d.%m.%Y %H:%M} bleibt')
        except Exception as e: print(f'::error::{name}: {why}, Übernahme des veröffentlichten Stands gescheitert ({type(e).__name__}: {e})'); bad += 1
    with open(os.path.join(data, LOG), 'w', encoding='utf-8') as f: json.dump(log, f)
    return bad


if __name__ == '__main__':
    sys.exit(1 if run(sys.argv[1], sys.argv[2].rstrip('/')) else 0)
