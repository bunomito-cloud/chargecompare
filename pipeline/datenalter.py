#!/usr/bin/env python3
"""Alter aller veröffentlichten Datenstände (datenwacht.yml, täglich). Liest nur die öffentlichen Stände der Auslieferung.

Ergebnis: Tabelle (Markdown) nach stdout; mit --github zusätzlich „pages=1|0“, „poi=1|0“ (neu anstoßen) und „alarm=1|0“ nach
$GITHUB_OUTPUT. Alarm nur, wo ein automatischer Abruf überfällig ist; bewusst angehaltene oder von Hand erneuerte Stände werden
nur ausgewiesen. Quellen in EINMAL (bekannter Ausfall, Freigabe vom 01.01.2027) alarmieren je Zustand nur einmal; der Zustand steht in
der Merkerdatei, ohne sie wird erneut alarmiert. Aufruf: python pipeline/datenalter.py [Wurzel] [--github] [--merker=Datei]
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


EINMAL = {'Qwello-Preise'}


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
            unread = empty and data.get('n', 0) > 0 and data.get('skipped') == data.get('n')  # Quelle antwortet, kein Eintrag verwertbar
            state = ', '.join(s for s, on in (('veraltet', age > limit), ('unlesbar' if unread else 'leer', empty)) if on) or 'ok'
            rows.append({'key': name, 'name': name + (f' – ältestes Paket {part}' if part else '') + (' – LEER' if empty else ''), 'age': age, 'limit': limit, 'by': by, 'late': age > limit or empty, 'state': state})
        except Exception as e:  # fehlt oder unlesbar gilt als überfällig
            rows.append({'key': name, 'name': name, 'age': None, 'limit': limit, 'by': by, 'late': True, 'state': 'nicht lesbar', 'error': type(e).__name__})
    return rows


def remember(rows, before, today):
    """Vermerkt je Quelle in EINMAL den Zustand: 'known' = derselbe Ausfall wie zuletzt, 'back' = wieder in Ordnung."""
    after = {}
    for r in rows:
        if r['key'] not in EINMAL:
            continue
        old = before.get(r['key']) or {}
        same = old.get('state') == r['state']
        r['seit'] = old.get('seit', today) if same else today
        r['known'] = same and r['late']
        r['back'] = not r['late'] and old.get('state') not in (None, 'ok')
        after[r['key']] = {'state': r['state'], 'seit': r['seit']}
    return after


def table(rows):
    age = lambda h: 'nicht lesbar' if h is None else (f'{h:.0f} h' if h < 48 else f'{h / 24:.0f} Tage')

    def state(r):
        if r.get('known'):
            return f"bekannter Ausfall ({r['state']}) seit {r['seit']}, kein erneuter Alarm"
        if not r['late']:
            return 'wieder in Ordnung' if r.get('back') else 'aktuell'
        return 'überfällig' if r['by'] else 'fällig (von Hand)'
    return '\n'.join(['| Datenstand | Alter | Grenze | Zustand |', '|---|---|---|---|'] +
                     [f"| {r['name']} | {age(r['age'])} | {age(r['limit'])} | {state(r)} |" for r in rows])


def main(argv):
    root = next((a for a in argv if not a.startswith('--')), ROOT).rstrip('/')
    memo = next((a.split('=', 1)[1] for a in argv if a.startswith('--merker=')), None)

    def load(path):
        req = urllib.request.Request(f'{root}/{path}', headers={'Cache-Control': 'no-cache', 'User-Agent': 'chargecompare-datenwacht'})
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.load(r)

    now = datetime.now(timezone.utc)
    rows = check(load, now)
    if memo:
        try:
            with open(memo, encoding='utf-8') as f:
                before = dict(json.load(f))
        except (OSError, ValueError, TypeError):
            before = {}  # ohne Merker lieber einmal zu viel alarmieren
        after = remember(rows, before, now.date().isoformat())
        os.makedirs(os.path.dirname(memo) or '.', exist_ok=True)
        with open(memo, 'w', encoding='utf-8') as f:
            json.dump(after, f, ensure_ascii=False)
        for r in rows:
            if r.get('known'):
                print(f"::warning::{r['key']}: bekannter Ausfall ({r['state']}) seit {r['seit']}", file=sys.stderr)
            elif r.get('back'):
                print(f"::notice::{r['key']} wieder in Ordnung", file=sys.stderr)
    print(table(rows))
    if '--github' in argv:
        # unlesbar: die Quelle antwortet, ein zusätzlicher Abruf ändert nichts (der Sechs-Stunden-Takt läuft weiter)
        late = {r['by'] for r in rows if r['late'] and not (r['key'] in EINMAL and r['state'] == 'unlesbar')}
        alarm = any(r['late'] and r['by'] and not r.get('known') for r in rows)
        with open(os.environ['GITHUB_OUTPUT'], 'a', encoding='utf-8') as f:
            f.write(f"pages={int('pages' in late)}\npoi={int('poi' in late)}\nalarm={int(alarm)}\n")


if __name__ == '__main__':
    main(sys.argv[1:])
