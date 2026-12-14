#!/usr/bin/env python3
"""2.12: Eigener Bezug der AFIR-Daten aus der Mobilithek (vorbereitet).

Aktiv nur, wenn die Organisation die Datenangebote abonniert und ein Maschinenkonto mit Zertifikat angelegt hat.
Zugangsdaten ausschließlich aus Umgebungsvariablen (GitHub-Secrets), nie im Repository oder im Protokoll:
  MOBILITHEK_CERT        Zertifikat (PEM)
  MOBILITHEK_KEY         privater Schlüssel (PEM, unverschlüsselt)
  MOBILITHEK_SUBSCRIPTIONS  JSON {"<publicationId>": "<subscriptionId>", ...}
Die zu beziehenden Angebote stehen in pipeline/mobilithek_offers.json (Titel, Typ, Lizenz).
Abruf: GET https://m2m.mobilithek.info/mobilithek/api/v1.0/subscription?subscriptionID=<ID> (mTLS, gzip), Format DATEX II v3 JSON.
Ausgabe: app/data/mobi/{tiles,dc}/<kachel>.json im Kachelschema der AFIR-Quelle + meta.json (Betreiberliste, Lizenzen).
Belegung (dynamische Angebote): je Station Zähler [frei, belegt, gestört, unbekannt] aus den gemeldeten Ladepunktzuständen.
"""
from __future__ import annotations
import argparse, json, math, os, sys, tempfile
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from mobilithek.datex import parse_bytes, load_document  # noqa: E402
from mobilithek.fetch import build_ssl_context, fetch_subscription, FetchError  # noqa: E402

BASE = "https://m2m.mobilithek.info/mobilithek/api/v1.0/subscription"
TILE = 0.25
FREE = {"AVAILABLE", "FREE"}
BUSY = {"CHARGING", "OCCUPIED", "BLOCKED", "RESERVED", "IN_USE", "CHARGING_IN_PROGRESS"}
DOWN = {"OUT_OF_ORDER", "INOPERATIVE", "FAULTED", "OUT_OF_SERVICE", "FAULTY", "CLOSED", "OFFLINE"}


def status_by_evse(doc) -> dict[str, str]:
    """Sucht in einem dynamischen DATEX-II-Dokument Ladepunktzustände (defensiv, Schema-Varianten der Anbieter)."""
    out: dict[str, str] = {}
    def walk(o):
        if isinstance(o, dict):
            ref = None
            for k in ("refillPointReference", "reference", "energyInfrastructureSiteReference"):
                v = o.get(k)
                if isinstance(v, dict): ref = v.get("idG") or v.get("id")
                elif isinstance(v, str): ref = v
                if ref: break
            st = o.get("status") or o.get("refillPointStatus") or o.get("operatingStatus")
            if isinstance(st, dict): st = st.get("value") or next((x for x in st.values() if isinstance(x, str)), None)
            if ref and isinstance(st, str): out[str(ref)] = st.upper()
            for v in o.values(): walk(v)
        elif isinstance(o, list):
            for v in o: walk(v)
    walk(doc)
    return out


def main() -> int:
    ap = argparse.ArgumentParser(); ap.add_argument("--out", required=True, type=Path); ap.add_argument("--src", type=Path, help="Testbetrieb: Verzeichnis mit <publicationId>.json")
    a = ap.parse_args()
    offers = json.load(open(Path(__file__).with_name("mobilithek_offers.json"), encoding="utf-8"))["offers"]
    subs = json.loads(os.environ.get("MOBILITHEK_SUBSCRIPTIONS") or "{}")
    ctx = None; tmp = None
    if not a.src:
        cert, key = os.environ.get("MOBILITHEK_CERT"), os.environ.get("MOBILITHEK_KEY")
        if not (cert and key and subs):
            print("Mobilithek: nicht eingerichtet (Abonnements/Maschinenkonto fehlen) – übersprungen", file=sys.stderr); return 3
        tmp = tempfile.mkdtemp(); cf, kf = Path(tmp, "c.pem"), Path(tmp, "k.pem")
        cf.write_text(cert); kf.write_text(key); os.chmod(cf, 0o600); os.chmod(kf, 0o600)
        ctx = build_ssl_context(str(cf), str(kf))
    stations: dict[str, dict] = {}; evse_map: dict[str, str] = {}; used = []; errors = []
    try:
        for o in [x for x in offers if x["type"] == "stat"]:
            try:
                raw = (a.src / f"{o['id']}.json").read_bytes() if a.src else fetch_subscription(o["key"], subs[o["id"]], ctx, Path(tmp, "cache"), base_url=BASE).body
            except (KeyError, FileNotFoundError): continue
            except FetchError as e: errors.append(f"{o['title']}: {e}"); continue
            for rec, evses in parse_bytes(raw, "mobi"):
                rec["cc"] = "DE"; stations[rec["id"]] = rec
                for e in evses: evse_map[e] = rec["id"]
            used.append({"title": o["title"], "license": o["license"], "publisher": o["publisher"]})
        now = datetime.now(timezone.utc).isoformat(timespec="seconds"); n_st = 0
        for o in [x for x in offers if x["type"] == "dyn"]:
            try:
                raw = (a.src / f"{o['id']}.json").read_bytes() if a.src else fetch_subscription(o["key"], subs[o["id"]], ctx, Path(tmp, "cache"), base_url=BASE, max_seconds=60).body
            except (KeyError, FileNotFoundError): continue
            except FetchError as e: errors.append(f"{o['title']}: {e}"); continue
            for evse, s in status_by_evse(load_document(raw)).items():
                sid = evse_map.get(evse)
                if not sid: continue
                st = stations[sid].setdefault("st", {"u": [0, 0, 0, 0], "t": now})
                st["u"][0 if s in FREE else 1 if s in BUSY else 2 if s in DOWN else 3] += 1; n_st += 1
    finally:
        if tmp:
            for f in Path(tmp).glob("*.pem"): f.unlink()
    tiles: dict[str, list] = {}
    for s in stations.values(): tiles.setdefault(f"{math.floor(s['la'] / TILE)}_{math.floor(s['lo'] / TILE)}", []).append(s)
    gen = datetime.now(timezone.utc).isoformat(timespec="seconds")
    for d in ("tiles", "dc"):
        (a.out / d).mkdir(parents=True, exist_ok=True)
        for old in (a.out / d).glob("*.json"): old.unlink()
    for k, sts in tiles.items():
        body = {"v": 1, "tile": k, "generated": gen, "status_at": gen}
        (a.out / "tiles" / f"{k}.json").write_text(json.dumps({**body, "stations": sts}, ensure_ascii=False, separators=(",", ":")))
        (a.out / "dc" / f"{k}.json").write_text(json.dumps({**body, "stations": [x for x in sts if any(g["c"] == "dc" for g in x["g"])]}, ensure_ascii=False, separators=(",", ":")))
    ops = sorted({s.get("o") or "" for s in stations.values()} - {""})
    (a.out / "meta.json").write_text(json.dumps({"v": 1, "generated": gen, "tiles": sorted(tiles), "stations": len(stations), "status_points": n_st, "operators": ops, "offers": used, "errors": errors}, ensure_ascii=False))
    print(f"Mobilithek: {len(used)} Angebote, {len(stations)} Stationen, {n_st} Ladepunktzustände, {len(errors)} Fehler", file=sys.stderr)
    return 0 if stations else 1


if __name__ == "__main__":
    raise SystemExit(main())
