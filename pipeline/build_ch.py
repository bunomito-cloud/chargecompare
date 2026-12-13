#!/usr/bin/env python3
"""Schweiz: ich-tanke-strom.ch (Bundesamt für Energie, OCPI 2.3) -> Kacheln im gleichen Schema wie NL/DE.

Öffentlich, ohne Anmeldung (https://github.com/SFOE/ichtankestrom_Documentation). Nutzungsbedingungen: offene Nutzung
mit Quellenangabe; kommerzielle Nutzung nur mit Erlaubnis (ChargeCompare ist nicht kommerziell).
Abruf: Standorte und Tarife seitenweise (limit 1000), sparsam (ca. 8 Anfragen je Lauf).
Preise in CHF (Brutto nach OCPI tax_included/vat); Umrechnung in EUR erst in der App mit dem EZB-Referenzkurs.

Aufruf: python pipeline/build_ch.py --out app/data/ch [--src DIR mit locations.json, tariffs.json]
"""
from __future__ import annotations
import argparse, json, sys, time, urllib.request
from pathlib import Path
from build_nl import build

API = "https://api.emobility-prod.prometheon.bfe.admin.ch/ocpi/"
UA = "ChargeCompare-pipeline (+https://github.com/bunomito-cloud/chargecompare)"


def pages(module: str) -> list:
    out, offset, total = [], 0, None
    while True:
        req = urllib.request.Request(f"{API}{module}?limit=1000&offset={offset}", headers={"User-Agent": UA, "Accept": "application/json"})
        for attempt in range(3):
            try:
                with urllib.request.urlopen(req, timeout=120) as r:
                    total = int(r.headers.get("X-Total-Count") or 0)
                    data = json.loads(r.read()).get("data") or []
                break
            except Exception:
                if attempt == 2:
                    raise
                time.sleep(5 * (attempt + 1))
        out += data
        offset += len(data)
        if not data or offset >= total:
            return out
        time.sleep(1)  # Rate-Limit schonen


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True, type=Path)
    ap.add_argument("--src", type=Path)
    a = ap.parse_args()
    if a.src:
        locs = json.load(open(a.src / "locations.json")); tariffs = json.load(open(a.src / "tariffs.json"))
    else:
        locs, tariffs = pages("locations"), pages("tariffs")
    print(f"CH: {len(locs)} Standorte, {len(tariffs)} Tarife geladen", file=sys.stderr)
    return build(locs, tariffs, a.out, prefix="ch", cc="CH", bbox=((45.7, 47.9), (5.8, 10.6)), default_vat=8.1, label="CH",
                 source="ich-tanke-strom.ch (Bundesamt für Energie BFE), OCPI 2.3", license="Offene Nutzung mit Quellenangabe (BFE / ich-tanke-strom.ch)", status_at=None)


if __name__ == "__main__":
    raise SystemExit(main())
