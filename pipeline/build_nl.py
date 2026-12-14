"""NDW (Niederlande) OCPI-Standorte + Tarife -> kompakte Kacheln im Ladekrone-kompatiblen Schema.

Aufruf:  python pipeline/build_nl.py --out app/data/nl [--src DIR]
Ohne --src werden die Dateien direkt von https://opendata.ndw.nu geladen.

Schema je Station (wie DE-Kacheln, plus Felder für Qualität):
  id, s="ndw", la, lo, o (Betreiber), a (Adresse), g=[{n,c,kw,k,r:[idx]}],
  r=[{p:[{t,v,(f),(cap),(w)}], u, vat, vq, alt}], oh (24/7 oder Text), cc (Land)
vq: "incl"   – Preis laut Begleittext der Quelle inkl. MwSt
    "excl"   – Begleittext nennt Preis*(1+MwSt) -> v ist bereits umgerechnet
    "unklar" – keine Bestätigung; v = gemeldeter Wert, vhi = v*(1+MwSt) (Obergrenze)
"""
from __future__ import annotations

import argparse
import gzip
import json
import math
import re
import sys
import urllib.request
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

BASE = "https://opendata.ndw.nu/"
FILES = ("charging_point_locations_ocpi.json.gz", "charging_point_tariffs_ocpi.json.gz")
TILE = 0.25
DAYS = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"]
CONN = {"IEC_62196_T2_COMBO": "ccs", "IEC_62196_T2": "type2", "CHADEMO": "chademo"}
PAY_CAPS = {"CREDIT_CARD_PAYABLE", "DEBIT_CARD_PAYABLE", "CONTACTLESS_CARD_SUPPORT", "CHIP_CARD_SUPPORT", "RFID_READER"}


SNAPSHOT: dict[str, str] = {}  # Datei -> Stand laut Server (Last-Modified, ISO UTC)


def load(src: Path | None, name: str):
    if src:
        SNAPSHOT[name] = datetime.fromtimestamp((src / name).stat().st_mtime, timezone.utc).isoformat(timespec="seconds")
        return json.load(gzip.open(src / name))
    req = urllib.request.Request(BASE + name, headers={"User-Agent": "ChargeCompare-pipeline/2.0"})
    with urllib.request.urlopen(req, timeout=600) as r:
        lm = r.headers.get("Last-Modified")
        if lm:
            SNAPSHOT[name] = parsedate_to_datetime(lm).astimezone(timezone.utc).isoformat(timespec="seconds")
        return json.loads(gzip.decompress(r.read()))


# OCPI-EVSE-Status -> a = frei, c = belegt (lädt/blockiert/reserviert), o = außer Betrieb, u = unbekannt
ST_MAP = {"AVAILABLE": "a", "CHARGING": "c", "BLOCKED": "c", "RESERVED": "c", "OUTOFORDER": "o", "INOPERATIVE": "o", "UNKNOWN": "u", "PLANNED": "u"}


def numbers(text: str) -> list[float]:
    return [float(x.replace(",", ".")) for x in re.findall(r"\d+[.,]\d+", text or "")]


def alt_text(t: dict) -> str:
    alts = t.get("tariff_alt_text") or []
    if isinstance(alts, list):
        for a in alts:
            if isinstance(a, dict) and a.get("text"):
                return str(a["text"])[:160]
    return ""


def window(restr: dict | None) -> dict | None:
    if not restr:
        return None
    per: dict = {}
    if restr.get("start_time") and restr.get("end_time"):
        s, e = restr["start_time"], restr["end_time"]
        if not (s == "00:00" and e in ("23:59", "24:00", "00:00")):
            per["t"] = [[s, "24:00" if e in ("23:59", "00:00") else e]]
    if restr.get("day_of_week"):
        d = [DAYS.index(x) for x in restr["day_of_week"] if x in DAYS]
        if d and len(d) < 7:
            per["d"] = d
    w: dict = {}
    if per:
        w["in"] = [per]
    if restr.get("start_date"):
        w["s"] = restr["start_date"] + "T00:00:00"
    if restr.get("end_date"):
        w["e"] = restr["end_date"] + "T23:59:59"
    return w or None


def convert_tariff(t: dict, default_vat: float = 21.0) -> dict | None:
    """OCPI-Tarif -> kompakter Tarif. Fremdwährung bleibt erhalten (cur); Umrechnung erst in der App (EZB-Kurs).
    OCPI 2.3 tax_included=NO: Preise zzgl. MwSt -> hier auf Brutto umgerechnet.
    Kostenfreie Anfangszeit (TIME 0 € mit max_duration) gilt als Freiminuten für spätere Zeitpreise."""
    cur = t.get("currency") or "EUR"
    comps, vats = [], set()
    free_until = 0
    for el in t.get("elements") or []:
        restr = el.get("restrictions") or {}
        pcs = el.get("price_components") or []
        if pcs and all(pc.get("type") in ("TIME", "PARKING_TIME") and not pc.get("price") for pc in pcs) and restr.get("max_duration"):
            free_until = max(free_until, int(restr["max_duration"]))
            continue
        w = window(restr)
        min_dur = restr.get("min_duration") or (free_until if any(pc.get("type") in ("TIME", "PARKING_TIME") for pc in pcs) else None)
        for pc in el.get("price_components") or []:
            typ, price = pc.get("type"), pc.get("price")
            if price is None:
                continue
            if pc.get("vat") is not None:
                vats.add(float(pc["vat"]))
            c: dict
            if typ == "ENERGY":
                c = {"t": "kwh", "v": round(float(price), 4)}
            elif typ == "TIME":
                if not price:
                    continue
                c = {"t": "min", "v": round(float(price) / 60, 4)}  # OCPI: pro Stunde
                if min_dur:
                    c["f"] = int(min_dur) // 60
            elif typ == "FLAT":
                if not price:
                    continue
                c = {"t": "flat", "v": round(float(price), 4)}
            elif typ == "PARKING_TIME":
                if not price:
                    continue
                c = {"t": "idle", "v": round(float(price) / 60, 4)}
                if min_dur:
                    c["f"] = int(min_dur) // 60
            else:
                continue
            if w:
                c["w"] = w
            comps.append(c)
    if not any(c["t"] == "kwh" for c in comps):
        return None
    vat = max(vats) if vats else default_vat
    txt = alt_text(t)
    nums = numbers(txt)
    kwh = [c["v"] for c in comps if c["t"] == "kwh"]
    vq = "unklar"
    tax = (t.get("tax_included") or "").upper()
    if tax == "NO":  # OCPI 2.3: Netto + MwSt-Satz gemeldet -> Brutto
        for c in comps:
            c["v"] = round(c["v"] * (1 + vat / 100), 4)
        vq = "incl"
    elif tax == "YES":
        vq = "incl"
    elif nums and all(any(abs(n - v) < 0.006 for n in nums) for v in kwh):
        vq = "incl"
    elif nums and all(any(abs(n - v * (1 + vat / 100)) < 0.006 for n in nums) for v in kwh):
        vq = "excl"
        for c in comps:
            c["v"] = round(c["v"] * (1 + vat / 100), 4)
    rate = {"p": comps, "u": t.get("last_updated"), "vat": vat, "vq": vq}
    if cur != "EUR":
        rate["cur"] = cur
    if vq == "unklar":
        rate["vhi"] = round(1 + vat / 100, 4)  # Faktor für Obergrenze
    if txt:
        rate["alt"] = txt
    if t.get("type"):
        rate["tt"] = t["type"]  # 2.10: OCPI-Tarifart (AD_HOC_PAYMENT, REGULAR, PROFILE_*)
    return rate


def opening(loc: dict) -> str | None:
    ot = loc.get("opening_times") or {}
    if ot.get("twentyfourseven"):
        return "24/7"
    reg = ot.get("regular_hours") or []
    if reg:
        return "; ".join(f"{DAYS[h['weekday'] - 1][:2]} {h['period_begin']}-{h['period_end']}" for h in reg[:7])
    return None


def build(locs, tariffs, out: Path, *, prefix: str, cc: str, bbox, source: str, license: str, status_at: str | None, default_vat: float = 21.0, label: str = "NL") -> int:
    tmap: dict[tuple, dict] = {}
    for t in tariffs:
        conv = convert_tariff(t, default_vat)
        if conv:
            tmap[(t.get("country_code"), t.get("party_id"), t["id"])] = conv
    tiles: dict[str, list] = {}
    n_st = n_pr = 0
    (la0, la1), (lo0, lo1) = bbox
    for loc in locs:
        if loc.get("publish") is False:
            continue
        coords = loc.get("coordinates") or {}
        try:
            la, lo = float(coords["latitude"]), float(coords["longitude"])
        except (KeyError, TypeError, ValueError):
            continue
        if not (la0 < la < la1 and lo0 < lo < lo1):
            continue
        rates: list[dict] = []
        rkey: dict[tuple, int] = {}
        groups: dict[tuple, dict] = {}
        status: dict[str, list[int]] = {}
        st_t = ""
        caps: set[str] = set()
        for e in loc.get("evses") or []:
            if e.get("status") == "REMOVED":
                continue
            caps |= {c for c in (e.get("capabilities") or []) if c in PAY_CAPS}
            ecur = "dc" if any(c.get("power_type") == "DC" for c in e.get("connectors") or []) else "ac"
            cnt = status.setdefault(ecur, [0, 0, 0, 0])
            cnt["acou".index(ST_MAP.get(e.get("status") or "UNKNOWN", "u"))] += 1
            st_t = max(st_t, e.get("last_updated") or "")
            for c in e.get("connectors") or []:
                cur = "dc" if c.get("power_type") == "DC" else "ac"
                kw = round((c.get("max_electric_power") or 0) / 1000, 1) or None
                if kw is None and c.get("max_voltage") and c.get("max_amperage"):
                    ph = 3 if c.get("power_type") == "AC_3_PHASE" else 1
                    kw = round(c["max_voltage"] * c["max_amperage"] * ph / 1000, 1)
                idx = []
                for tid in c.get("tariff_ids") or []:
                    k = (loc.get("country_code"), loc.get("party_id"), tid)
                    if k in tmap:
                        if k not in rkey:
                            rkey[k] = len(rates)
                            rates.append(tmap[k])
                        idx.append(rkey[k])
                gk = (cur, kw, CONN.get(c.get("standard"), "other"), tuple(idx))
                g = groups.setdefault(gk, {"n": 0, "c": cur, "kw": kw, "k": [gk[2]], "r": list(idx)})
                g["n"] += 1
        if not groups:
            continue
        op = (loc.get("operator") or {}).get("name") or (loc.get("owner") or {}).get("name") or loc.get("party_id")
        addr = re.sub(r"\s+", " ", ", ".join(x.strip() for x in [loc.get("address") or "", " ".join(filter(None, [(loc.get("postal_code") or "").strip(), (loc.get("city") or "").strip()]))] if x.strip()))
        st = {
            "id": f"{prefix}:{loc['id']}", "s": prefix, "la": round(la, 5), "lo": round(lo, 5), "o": op,
            "a": addr, "g": list(groups.values()), "r": rates, "u": loc.get("last_updated"), "cc": cc,
        }
        if caps:
            st["pc"] = sorted(caps)  # vom Betreiber gemeldete Zahlungsfähigkeiten des Ladepunkts (OCPI capabilities)
        if status:
            st["st"] = {**status, "t": st_t or None}  # Zähler je Stromart [frei, belegt, außer Betrieb, unbekannt]
        oh = opening(loc)
        if oh:
            st["oh"] = oh
        n_st += 1
        n_pr += bool(rates)
        key = f"{math.floor(la / TILE)}_{math.floor(lo / TILE)}"
        tiles.setdefault(key, []).append(st)
    gen = datetime.now(timezone.utc).isoformat(timespec="seconds")
    status_at = status_at or gen
    for d in ("tiles", "dc"):
        (out / d).mkdir(parents=True, exist_ok=True)
        for old in (out / d).glob("*.json"):
            old.unlink()
    for key, sts in tiles.items():
        (out / "tiles" / f"{key}.json").write_text(
            json.dumps({"v": 1, "tile": key, "generated": gen, "status_at": status_at, "stations": sts}, ensure_ascii=False, separators=(",", ":")))
        dc = [s for s in sts if any(g["c"] == "dc" for g in s["g"])]
        (out / "dc" / f"{key}.json").write_text(
            json.dumps({"v": 1, "tile": key, "generated": gen, "status_at": status_at, "stations": dc}, ensure_ascii=False, separators=(",", ":")))
    meta = {"v": 1, "generated": gen, "tile_deg": TILE, "tiles": sorted(tiles), "stations": n_st, "with_price": n_pr,
            "source": source, "license": license, "status_at": status_at}
    (out / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1))
    print(f"{label}: {n_st} Stationen, {n_pr} mit Tarif, {len(tiles)} Kacheln", file=sys.stderr)
    return 0


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True, type=Path)
    ap.add_argument("--src", type=Path)
    a = ap.parse_args()
    locs, tariffs = (load(a.src, f) for f in FILES)
    return build(locs, tariffs, a.out, prefix="ndw", cc="NL", bbox=((50.5, 53.8), (3.0, 7.4)),
                 source="NDW Open Data (opendata.ndw.nu), OCPI 2.2", license="NDW Open Data – frei nutzbar", status_at=SNAPSHOT.get(FILES[0]))


if __name__ == "__main__":
    raise SystemExit(main())
