#!/usr/bin/env python3
"""Fälligkeit der Preisquellen mit Sechs-Stunden-Takt (Frankreich, Qwello, Vertragstarif-Prüfung).

Der Workflow läuft etwa stündlich; GitHub lässt geplante Läufe aber gelegentlich aus oder startet sie verspätet. Deshalb entscheidet
nicht die Uhrzeit, sondern das Alter des zuletzt erzeugten Stands: ab 5,5 h wird neu abgerufen, sonst nicht (höchstens vier- bis fünfmal
täglich je Quelle). Ausgefallene Läufe und fehlgeschlagene Abrufe holt so der nächste Lauf von selbst nach.
Fehlt ein Stand oder ist er unlesbar, gilt die Quelle als fällig. --force (Änderung am Programm, manueller Start): alles neu.
Aufruf: python pipeline/due.py name=pfad-oder-url#feld … [--force]  → „name=1|0“ je Zeile (für $GITHUB_OUTPUT)
"""
import json, sys, urllib.request
from datetime import datetime, timezone

MAX_AGE_H = 5.5


def load(ref):
    if ref.startswith('https://'):
        with urllib.request.urlopen(urllib.request.Request(ref, headers={'Cache-Control': 'no-cache'}), timeout=30) as r:
            return json.load(r)
    with open(ref, encoding='utf-8') as f:
        return json.load(f)


def age_h(stamp, now):
    t = datetime.fromisoformat(stamp.replace('Z', '+00:00'))
    return (now - (t if t.tzinfo else t.replace(tzinfo=timezone.utc))).total_seconds() / 3600


def due(ref, now, loader=load):
    """→ (fällig, Alter in Stunden oder None)"""
    path, _, field = ref.partition('#')
    try:
        h = age_h(loader(path)[field or 'generated'], now)
    except Exception:  # fehlt, unlesbar, ohne Datum
        return True, None
    return h >= MAX_AGE_H or h < 0, h


def main(argv):
    force = '--force' in argv
    for a in (x for x in argv if x != '--force'):
        name, _, ref = a.partition('=')
        d, h = due(ref, datetime.now(timezone.utc))
        print(f'{name}={int(d or force)}')
        print(f"{name}: Stand {'unbekannt' if h is None else f'{h:.1f} h alt'} → {'Abruf' if d or force else 'noch aktuell'}", file=sys.stderr)


if __name__ == '__main__':
    main(sys.argv[1:])
