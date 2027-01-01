#!/usr/bin/env python3
"""Alter aller veröffentlichten Datenstände (datenwacht.yml, täglich). Liest nur die öffentlichen Stände der Auslieferung.

Ergebnis: Tabelle (Markdown) nach stdout; mit --github zusätzlich „pages=1|0“, „poi=1|0“ (neu anstoßen) und „alarm=1|0“ nach
$GITHUB_OUTPUT. Alarm nur, wo ein automatischer Abruf überfällig ist; bewusst angehaltene oder von Hand erneuerte Stände werden
nur ausgewiesen. Aufruf: python pipeline/datenalter.py [Wurzel] [--github]
"""
import json, os, sys, urllib.request
from datetime import datetime, timezone

ROOT = 'https://bunomito-cloud.github.io/chargecompare/data'
# Name, Datei, Feld, Höchstalter in Stunden, erneuert durch (pages | poi | None = nur ausweisen)
SOURCES = [
    ('Niederlande (NDW)', 'nl/meta.json', 'generated', 12, 'pages'),
    ('Schweiz (BFE)', 'ch/meta.json', 'generated', 12, 'pages'),
    ('Südtirol/Trentino', 'odh/meta.json', 'generated', 12, 'pages'),
    ('Frankreich (IRVE/QualiCharge)', 'fr/meta.json', 'generated', 36, 'pages'),
    ('Qwello-Preise', 'qwello/de.json', 'generated', 36, 'pages'),
    ('Wechselkurse (EZB)', 'fx.json', 'date', 120, 'pages'),
    ('Vertragstarif-Prüfung', 'contracts/status.json', 'checked', 36, 'pages'),
    ('OpenStreetMap', 'poi/meta.json', 'osm_timestamp', 240, 'poi'),
    ('Zugangsnachweis (Register, von Hand)', 'access/meta.json', 'stand', 1080, None),
]


def parse(stamp):
    t = datetime.fromisoformat(str(stamp).replace('Z', '+00:00'))
    return t if t.tzinfo else t.replace(tzinfo=timezone.utc)


def stamp_of(data, field):
    if field == 'osm_timestamp':  # ältestes Länderpaket zählt
        parts = {k: parse(v['osm_timestamp']) for k, v in data['sources'].items()}
        k = min(parts, key=parts.get)
        return parts[k], k
    return parse(data[field]), ''


def check(loader, now):
    rows = []
    for name, path, field, limit, by in SOURCES:
        try:
            data = loader(path); t, part = stamp_of(data, field)
            age = (now - t).total_seconds() / 3600
            empty = any(data.get(k) in (0, [], {}) for k in ('stations', 'entries', 'rates', 'plans', 'tiles'))  # leer veröffentlicht: auch frisch ein Ausfall
            rows.append({'name': name + (f' – ältestes Paket {part}' if part else '') + (' – LEER' if empty else ''), 'age': age, 'limit': limit, 'by': by, 'late': age > limit or empty})
        except Exception as e:  # fehlt oder unlesbar gilt als überfällig
            rows.append({'name': name, 'age': None, 'limit': limit, 'by': by, 'late': True, 'error': type(e).__name__})
    return rows


def table(rows):
    age = lambda h: 'nicht lesbar' if h is None else (f'{h:.0f} h' if h < 48 else f'{h / 24:.0f} Tage')
    state = lambda r: 'aktuell' if not r['late'] else ('überfällig' if r['by'] else 'fällig (von Hand)')
    return '\n'.join(['| Datenstand | Alter | Grenze | Zustand |', '|---|---|---|---|'] +
                     [f"| {r['name']} | {age(r['age'])} | {age(r['limit'])} | {state(r)} |" for r in rows])


def main(argv):
    root = next((a for a in argv if not a.startswith('--')), ROOT).rstrip('/')

    def load(path):
        req = urllib.request.Request(f'{root}/{path}', headers={'Cache-Control': 'no-cache', 'User-Agent': 'chargecompare-datenwacht'})
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.load(r)

    rows = check(load, datetime.now(timezone.utc))
    print(table(rows))
    if '--github' in argv:
        late = {r['by'] for r in rows if r['late']}
        with open(os.environ['GITHUB_OUTPUT'], 'a', encoding='utf-8') as f:
            f.write(f"pages={int('pages' in late)}\npoi={int('poi' in late)}\nalarm={int(bool(late - {None}))}\n")


if __name__ == '__main__':
    main(sys.argv[1:])
