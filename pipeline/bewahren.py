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

SHARE, HOLD_H = 0.7, 72  # weniger als 70 % des veröffentlichten Bestands gilt höchstens 72 h lang als Störung der Quelle, danach als echt
# Quelle: (Verzeichnis je Kachelliste, Bestand)
STATIONS = (lambda m: {'tiles': m['tiles'], 'dc': m['tiles']}, lambda m: m['stations'])  # dc: dieselben Kacheln nur mit Schnellladern
TILED = {
    'nl': STATIONS, 'ch': STATIONS, 'odh': STATIONS, 'fr': STATIONS,
    'poi': (lambda m: {'t': m['tiles'], 'cs': m.get('cs_tiles', [])}, lambda m: m.get('stats', {}).get('cs', 0)),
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
    t = datetime.fromisoformat(str(m.get('generated') or m.get('checked') or m.get('date')).replace('Z', '+00:00'))
    return t if t.tzinfo else t.replace(tzinfo=timezone.utc)


def read(path):
    with open(path, encoding='utf-8') as f: return json.load(f)


def local_tiled(d, spec):
    """→ meta, wenn der Stand vollständig ist; sonst Ausnahme"""
    m = read(os.path.join(d, 'meta.json'))
    gone = [f'{sub}/{k}' for sub, keys in spec[0](m).items() for k in keys if not os.path.isfile(os.path.join(d, sub, k + '.json'))]
    if gone: raise ValueError(f'{len(gone)} gelistete Kacheln fehlen')
    return m


def verdict(new, live, count, now):
    """→ None (neuer Stand gilt) oder der Grund, den veröffentlichten zu behalten"""
    n, o = count(new), count(live)
    try:
        if stamp(new) < stamp(live): return 'älter als der veröffentlichte Stand'
        held = (now - stamp(live)).total_seconds() / 3600
    except Exception: held = 0
    if n < SHARE * o and (held < HOLD_H or not n): return f'nur {n} statt {o} Einträge'
    return None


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
    now = now or datetime.now(timezone.utc); bad = 0
    for name, spec in list(TILED.items()) + [(k, None) for k in FILES]:
        path = os.path.join(data, name); new = why = live = None; count = spec[1] if spec else FILES[name]
        try: new = local_tiled(path, spec) if spec else read(path); count(new)
        except Exception as e: new, why = None, 'kein neuer Stand' if isinstance(e, FileNotFoundError) else f'neuer Stand unbrauchbar ({e or type(e).__name__})'
        try:
            raw = fetch(f'{root}/{name}' + ('/meta.json' if spec else '')); live = json.loads(raw); count(live)
        except Missing: live = None
        except Exception as e:
            if new is not None and count(new) > 0: print(f'{name}: neuer Stand, Vergleich nicht möglich ({e})'); continue
            print(f'::error::{name}: {why or "leer"}, veröffentlichter Stand nicht ladbar ({e})'); bad += 1; continue
        if live is None: print(f'{name}: ' + ('erster Stand' if new is not None else 'bisher nicht veröffentlicht')); continue
        why = why or verdict(new, live, count, now)
        if not why: print(f'{name}: neu, {count(new)} Einträge'); continue
        try:
            if spec: mirror(name, raw, spec, root, path)
            else:
                os.makedirs(os.path.dirname(path), exist_ok=True)
                with open(path, 'wb') as f: f.write(raw)
            print(f'::warning::{name}: {why} – veröffentlichter Stand vom {stamp(live):%d.%m.%Y %H:%M} bleibt')
        except Exception as e: print(f'::error::{name}: {why}, Übernahme des veröffentlichten Stands gescheitert ({type(e).__name__}: {e})'); bad += 1
    return bad


if __name__ == '__main__':
    sys.exit(1 if run(sys.argv[1], sys.argv[2].rstrip('/')) else 0)
