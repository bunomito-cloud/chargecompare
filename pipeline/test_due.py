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
v = {'url': 'https://a', 'rows': [1]}
from check_tariffs import spec_sig
p = {'ok': True, 'at': '2026-12-20T00:00:00Z', 'sig': spec_sig([v])}
assert carry(p, [v], now) == {**p, 'carried': True}, 'Ausfall: letzte Prüfung mit ihrem Datum'
assert carry(p, [{**v, 'rows': [2]}], now) is None, 'geänderter Katalog: keine Übernahme'
assert carry({**p, 'at': '2026-12-01T00:00:00Z'}, [v], now) is None and carry(None, [v], now) is None and carry({'ok': True, 'at': p['at']}, [v], now) is None
print('OK')
