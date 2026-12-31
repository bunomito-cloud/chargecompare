"""python3 pipeline/test_due.py – Fälligkeit (6-h-Takt) und Übernahme bestätigter Tarifprüfungen bei Ausfall einer Seite"""
import sys
from datetime import datetime, timezone
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from due import due
from check_tariffs import carry

now = datetime(2026, 12, 24, 12, tzinfo=timezone.utc)
f = lambda **k: (lambda _: k)
assert due('x', now, f(generated='2026-12-24T07:00:00Z'))[0] is False
assert due('x', now, f(generated='2026-12-24T06:29:00+00:00'))[0] is True
assert due('x#checked', now, f(checked='2026-12-24T11:00:00Z'))[0] is False
assert due('x', now, f(anderes=1))[0] is True and due('gibt-es-nicht.json', now)[0] is True
assert due('x', now, f(generated='2026-12-25T07:00:00Z'))[0] is True, 'Zukunft'
# Ein gescheiterter Abruf zählt für den Takt: Sonst fordert jeder stündliche Lauf eine dauerhaft unlesbare Quelle erneut an (24 statt 4 Abrufe am Tag)
assert due('x', now, f(generated='2026-12-01T00:00:00Z', tried='2026-12-24T07:00:00Z'))[0] is False
assert due('x', now, f(generated='2026-12-01T00:00:00Z', tried='2026-12-24T06:00:00Z'))[0] is True
assert due('x', now, f(generated='2026-12-24T07:00:00Z', tried='2026-12-25T07:00:00Z'))[0] is True, 'Vermerk in der Zukunft hält nichts an'
import json, tempfile
from datetime import timedelta
from due import note
with tempfile.TemporaryDirectory() as d:
    q = Path(d) / 'de.json'; put = lambda n: q.write_text(json.dumps({'generated': '2026-12-01T00:00:00+00:00', 'entries': [1] * n})); get = lambda: json.loads(q.read_text())
    put(3); note(str(q), now); assert get() == {'generated': '2026-12-01T00:00:00+00:00', 'entries': [1] * 3, 'tried': now.isoformat()}, 'Preisstand behält sein Datum'
    put(0); note(str(q), now); assert get()['generated'] == now.isoformat(), 'leerer Stand nennt den letzten Abruf'
    q.write_text('<html>'); note(str(q), now); note(d + '/fehlt.json', now); assert q.read_text() == '<html>', 'unlesbar oder fehlend: nichts anfassen, kein Abbruch'
    n = 0
    put(0)
    for h in range(24):
        t = now + timedelta(hours=h)
        if due(str(q), t)[0]: n += 1; note(str(q), t)
    assert n == 4, f'{n} Abrufe am Tag bei dauerhaftem Ausfall'
v = {'url': 'https://a', 'rows': [1]}
from check_tariffs import spec_sig
p = {'ok': True, 'at': '2026-12-20T00:00:00Z', 'sig': spec_sig([v])}
assert carry(p, [v], now) == {**p, 'carried': True}, 'Ausfall: letzte Prüfung mit ihrem Datum'
assert carry(p, [{**v, 'rows': [2]}], now) is None, 'geänderter Katalog: keine Übernahme'
assert carry({**p, 'at': '2026-12-01T00:00:00Z'}, [v], now) is None and carry(None, [v], now) is None and carry({'ok': True, 'at': p['at']}, [v], now) is None
print('OK')
