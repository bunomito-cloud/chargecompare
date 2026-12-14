#!/usr/bin/env python3
"""Selbsttest der vorbereiteten Mobilithek-Anbindung (ohne Netz): statisches Beispiel + synthetische Belegungsmeldung."""
import json, subprocess, sys, tempfile
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from mobilithek.datex import parse_bytes
from build_mobilithek import status_by_evse
root = Path(__file__).resolve().parent.parent
recs = parse_bytes((root / "tests/fixtures/afir_static_sample.json").read_bytes(), "mobi")
assert len(recs) == 5 and recs[0][0]["o"] == "Tesla" and recs[0][0]["r"][0]["p"][0]["v"] == 0.59, recs[0]
dyn = {"payload": {"energyInfrastructureStatusPublication": {"energyInfrastructureSiteStatus": [{"reference": {"idG": "S1"}, "energyInfrastructureStationStatus": [
    {"refillPointStatus": [{"reference": {"idG": "DETESE0001"}, "status": {"value": "charging"}}, {"reference": {"idG": "DETESE0002"}, "status": {"value": "available"}}]}]}]}}}
st = status_by_evse(dyn); assert st == {"DETESE0001": "CHARGING", "DETESE0002": "AVAILABLE"}, st
with tempfile.TemporaryDirectory() as d:
    src = Path(d, "src"); src.mkdir()
    (src / "953828817873125376.json").write_bytes((root / "tests/fixtures/afir_static_sample.json").read_bytes())
    (src / "953843379766972416.json").write_text(json.dumps(dyn))
    r = subprocess.run([sys.executable, str(root / "pipeline/build_mobilithek.py"), "--src", str(src), "--out", str(Path(d, "out"))], capture_output=True, text=True)
    meta = json.load(open(Path(d, "out/meta.json")))
    assert r.returncode == 0 and meta["stations"] == 5 and meta["status_points"] == 2, (r.stderr, meta)
    r2 = subprocess.run([sys.executable, str(root / "pipeline/build_mobilithek.py"), "--out", str(Path(d, "o2"))], capture_output=True, text=True, env={"PATH": "/usr/bin:/bin"})
    assert r2.returncode == 3 and "nicht eingerichtet" in r2.stderr, r2.stderr
print("Mobilithek-Selbsttest: OK (Parser, Belegung, Ablauf ohne Zugangsdaten)")
