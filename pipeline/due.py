#!/usr/bin/env python3
"""Fälligkeit der Preisquellen mit Sechs-Stunden-Takt (Frankreich, Qwello, Vertragstarif-Prüfung).

Der Workflow läuft etwa stündlich; GitHub lässt geplante Läufe aber gelegentlich aus oder startet sie verspätet. Deshalb entscheidet
nicht die Uhrzeit, sondern das Alter des zuletzt erzeugten Stands: ab 5,5 h wird neu abgerufen, sonst nicht (höchstens vier- bis fünfmal
täglich je Quelle). Ausgefallene Läufe und fehlgeschlagene Abrufe holt so der nächste Lauf von selbst nach. Trägt ein Stand zusätzlich
„tried“ (letzter Abruf, auch ein gescheiterter; --versuch), zählt der jüngere Zeitpunkt: Eine dauerhaft unlesbare Quelle wird nicht stündlich angefordert.
Fehlt ein Stand oder ist er unlesbar, gilt die Quelle als fällig. --force (Änderung am Programm, manueller Start): alles neu.
Aufruf: python pipeline/due.py name=pfad-oder-url#feld … [--force]  → „name=1|0“ je Zeile (für $GITHUB_OUTPUT)
        python pipeline/due.py --versuch datei.json  → Abrufzeitpunkt im Stand vermerken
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
        d = loader(path)
        ages = [age_h(d[k], now) for k in (field or 'generated', 'tried') if k != 'tried' or d.get(k)]
    except Exception:  # fehlt, unlesbar, ohne Datum
        return True, None
    h = min(ages)
    return h >= MAX_AGE_H or h < 0, h


def note(path, now):
    """Letzten Abruf vermerken. Ein Stand mit Preisen behält sein Datum; ein leerer hat kein Preisalter und nennt den Abruf selbst."""
    try:
        with open(path, encoding='utf-8') as f:
            d = json.load(f)
        d['tried'] = now.isoformat(timespec='seconds')
        if not d['entries']:
            d['generated'] = d['tried']
    except Exception as e:  # fehlt oder unlesbar: darüber entscheidet bewahren.py, nicht dieser Vermerk
        print(f'{path}: kein Vermerk ({type(e).__name__})', file=sys.stderr); return
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(d, f, ensure_ascii=False, separators=(',', ':'))


def main(argv):
    if argv[:1] == ['--versuch']:
        return note(argv[1], datetime.now(timezone.utc))
    force = '--force' in argv
    for a in (x for x in argv if x != '--force'):
        name, _, ref = a.partition('=')
        d, h = due(ref, datetime.now(timezone.utc))
        print(f'{name}={int(d or force)}')
        print(f"{name}: Stand {'unbekannt' if h is None else f'{h:.1f} h alt'} → {'Abruf' if d or force else 'noch aktuell'}", file=sys.stderr)


if __name__ == '__main__':
    main(sys.argv[1:])
