#!/usr/bin/env python3
"""2.11: Südtirol/Trentino – Open Data Hub (NOI Techpark) Mobility-API -> Kacheln im gleichen Schema wie NL/CH.

Offene Daten (laut Dokumentation ausschließlich Open Data, CC0), anonymer Zugriff ohne Registrierung (Rate-Limit 10 Anfragen).
Je Lauf 3 Anfragen: aktive Ladestationen, Ladepunkte (Leistung/Stecker), letzte Verfügbarkeitsmeldung je Station.
Keine Preise. Betreiber aus dem gemeldeten Provider; Alperia und Neogy werden NICHT gleichgesetzt.
Belegung nur, wenn die letzte Meldung zum Bauzeitpunkt höchstens 90 Minuten alt ist.
Aufruf: python pipeline/build_odh.py --out app/data/odh [--src DIR mit stations.json, plugs.json, avail.json]
"""
from __future__ import annotations
import argparse, json, math, re, sys, time, urllib.request
from datetime import datetime, timezone
from pathlib import Path

API = "https://mobility.api.opendatahub.com/v2/flat/"
UA = "ChargeCompare-pipeline (+https://github.com/bunomito-cloud/chargecompare)"
BBOX = (10.3, 45.6, 12.6, 47.15)  # Trentino-Südtirol
TILE = 0.25
BB = f"scoordinate.bbi.({BBOX[0]},{BBOX[1]},{BBOX[2]},{BBOX[3]},4326)"
ORIGIN_OP = {"neogy-ampeco": "Neogy", "neogy": "Neogy", "route220": "Route220", "driwe": "DriWe", "driwe-ocpi": "DriWe", "alperia": "Alperia", "nevicam": None, "iit": None}
CONN = {"type2mennekes": "type2", "type2": "type2", "ccs": "ccs", "ccs2": "ccs", "combo2": "ccs", "chademo": "chademo", "type3a": "type3", "schuko": "schuko"}


def get(path: str) -> list:
    url = API + path
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                return json.loads(r.read()).get("data") or []
        except Exception:
            if attempt == 2: raise
            time.sleep(6 * (attempt + 1))


def ts(s):
    try: return datetime.fromisoformat(str(s).replace("+0000", "+00:00").replace(" ", "T"))
    except Exception: return None


def op_name(s):
    md = s.get("smetadata") or {}
    prov = (md.get("provider") or "").strip()
    if prov and not re.fullmatch(r"[A-Z0-9_]{2,10}", prov):  # Codes wie „AP_GEN“ sind keine Betreibernamen
        return re.sub(r"\s+(S\.?R\.?L\.?S?|S\.?P\.?A\.?|GMBH|GmbH|srl|spa)\.?$", "", prov, flags=re.I).strip()
    o = (s.get("sorigin") or "").lower()
    return ORIGIN_OP.get(o) or prov or ""


def main() -> int:
    ap = argparse.ArgumentParser(); ap.add_argument("--out", required=True, type=Path); ap.add_argument("--src", type=Path)
    a = ap.parse_args()
    if a.src:
        st, plugs, av = (json.load(open(a.src / f)) for f in ("stations.json", "plugs.json", "avail.json"))
    else:
        st = get(f"EChargingStation?limit=-1&shownull=false&where=sactive.eq.true,{BB}")
        plugs = get(f"EChargingPlug?limit=-1&shownull=false&where=sactive.eq.true,{BB}")
        av = get(f"EChargingStation/number-available/latest?limit=-1&shownull=false&where=sactive.eq.true,{BB}")
    now = datetime.now(timezone.utc)
    by_parent: dict[str, list] = {}
    for p in plugs:
        by_parent.setdefault(p.get("pcode") or "", []).append(p)
    avail = {}
    for x in av:
        t = ts(x.get("mvalidtime") or x.get("_timestamp"))
        if t and (now - t).total_seconds() <= 90 * 60:
            avail[x.get("scode")] = (int(x.get("mvalue") or 0), t.isoformat(timespec="seconds"))
    tiles: dict[str, list] = {}
    n_av = 0
    for s in st:
        c = s.get("scoordinate") or {}
        la, lo = c.get("y"), c.get("x")
        if la is None or lo is None or not (BBOX[1] <= la <= BBOX[3] and BBOX[0] <= lo <= BBOX[2]): continue
        md = s.get("smetadata") or {}
        if md.get("accessType") and md["accessType"] not in ("PUBLIC",): continue
        groups: dict[tuple, dict] = {}
        for p in by_parent.get(s.get("scode"), []):
            for o in (p.get("smetadata") or {}).get("outlets") or []:
                code = CONN.get(str(o.get("outletTypeCode") or "").lower().replace("_", "").replace(" ", ""), "other")
                kw = o.get("maxPower")
                kw = round(float(kw), 1) if kw not in (None, "", 0) else None
                cur = "dc" if code in ("ccs", "chademo") else ("ac" if code in ("type2", "type3", "schuko") else "unk")
                g = groups.setdefault((cur, kw, code), {"n": 0, "c": cur, "kw": kw, "k": [code], "r": []}); g["n"] += 1
        if not groups:
            cap = int(md.get("capacity") or 0) or 1
            groups[("unk", None, "other")] = {"n": cap, "c": "unk", "kw": None, "k": ["other"], "r": []}
        addr = ", ".join(x for x in [str(md.get("address") or "").strip(), str(md.get("city") or "").strip().title()] if x and x != "--")
        rec = {"id": f"odh:{s.get('scode')}", "s": "odh", "la": round(la, 5), "lo": round(lo, 5), "o": op_name(s), "a": addr, "g": list(groups.values()), "r": [], "cc": "IT"}
        state = (md.get("state") or "").upper()
        cap = int(md.get("capacity") or sum(g["n"] for g in groups.values()) or 0)
        if s.get("scode") in avail and cap:
            free, t = avail[s["scode"]]; free = max(0, min(free, cap))
            cur = "dc" if any(g["c"] == "dc" for g in groups.values()) else "ac" if any(g["c"] == "ac" for g in groups.values()) else "u"
            down = cap if state in ("FAULT", "TEMPORARYUNAVAILABLE", "UNAVAILABLE") else 0
            rec["st"] = {cur: [0 if down else free, 0 if down else cap - free, down, 0], "t": t}; n_av += 1
        elif state in ("FAULT", "TEMPORARYUNAVAILABLE"):
            cur = "dc" if any(g["c"] == "dc" for g in groups.values()) else "ac" if any(g["c"] == "ac" for g in groups.values()) else "u"
            rec["st"] = {cur: [0, 0, cap or 1, 0], "t": None}
        key = f"{math.floor(la / TILE)}_{math.floor(lo / TILE)}"
        tiles.setdefault(key, []).append(rec)
    gen = now.isoformat(timespec="seconds")
    for d in ("tiles", "dc"):
        (a.out / d).mkdir(parents=True, exist_ok=True)
        for old in (a.out / d).glob("*.json"): old.unlink()
    for key, sts in tiles.items():
        body = {"v": 1, "tile": key, "generated": gen, "status_at": gen}
        (a.out / "tiles" / f"{key}.json").write_text(json.dumps({**body, "stations": sts}, ensure_ascii=False, separators=(",", ":")))
        (a.out / "dc" / f"{key}.json").write_text(json.dumps({**body, "stations": [x for x in sts if any(g["c"] in ("dc", "unk") for g in x["g"])]}, ensure_ascii=False, separators=(",", ":")))
    n = sum(len(v) for v in tiles.values())
    (a.out / "meta.json").write_text(json.dumps({"v": 1, "generated": gen, "tiles": sorted(tiles), "stations": n, "with_status": n_av,
        "source": "Open Data Hub (NOI Techpark), Mobility-API EChargingStation/EChargingPlug", "license": "Open Data (CC0) laut Open-Data-Hub-Dokumentation"}, ensure_ascii=False))
    print(f"ODH: {len(st)} aktive Stationen gemeldet, {n} öffentlich im Gebiet, {n_av} mit aktueller Verfügbarkeit, {len(tiles)} Kacheln", file=sys.stderr)
    return 0 if n else 1


if __name__ == "__main__":
    raise SystemExit(main())
