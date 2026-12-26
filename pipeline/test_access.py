"""Tests für die Registeraufbereitung (build_access.py). Alle Betriebe, Adressen und Koordinaten sind erfunden."""
import csv, io, sys, tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import build_access as B

COLS = ["Ladeeinrichtungs-ID", "Betreiber", "Anzeigename (Karte)", "Art der Ladeeinrichtung", "Straße", "Hausnummer", "Adresszusatz", "Postleitzahl", "Ort", "Breitengrad", "Längengrad",
        "Standortbezeichnung", "Informationen zum Parkraum", "Öffnungszeiten", "Öffnungszeiten: Wochentage", "Öffnungszeiten: Tageszeiten"]
KU, FREI = "Nur für Kunden/Besucher", "Keine Beschränkung"
rows = []


def add(op, label="", park="", dc=False, zusatz="", strasse="Musterweg", nr=None, zeiten="", anzeige=""):
    i = len(rows)
    rows.append({"Ladeeinrichtungs-ID": i, "Betreiber": op, "Anzeigename (Karte)": anzeige, "Art der Ladeeinrichtung": "Schnellladeeinrichtung" if dc else "Normalladeeinrichtung", "Straße": strasse, "Hausnummer": nr or i + 1,
                 "Adresszusatz": zusatz, "Postleitzahl": "12345", "Ort": "Musterstadt", "Breitengrad": f"{51 + i * .01:.6f}".replace(".", ","), "Längengrad": "10,500000", "Standortbezeichnung": label, "Informationen zum Parkraum": park, "Öffnungszeiten": zeiten})
    return round(51 + i * .01, 4)


werk = add("Muster Maschinenbau AG, Werk Neustadt", park=FREI)
intern = [add("Muster Bau GmbH", l, FREI) for l in ("Firmenparkplatz", "Betriebshof", "Haupttor", "Werk 2", "Innengelände (Nur mit Zufahrtberechtigung)", "Ladeflotte 3", "Privatparkplatz", "Auslieferungshalle")]
intern += [add("Beispiel Laden GmbH", "", FREI, anzeige="Muster SE - Mitarbeiter Parkhaus"), add("Stadtwerke Musterstadt", "", FREI, zusatz="MUSTER Aluminium - Werk Neustadt"), add("Beispiel Laden GmbH", "Werk Neustadt", FREI)]
offen = [add("Muster Bau GmbH", l, FREI) for l in ("Betriebshof, öffentlich zugänglich", "Parkplatz an der Sporthalle", "Stadtwerk 5", "links neben Privatparkplatz", "Kölner Tor")]
markt = [add("Beispielenergie GmbH", l, KU) for l in ("REWE Musterstadt", "Baumarkt Nord", "1234_Lidl_Musterstadt")]
gast = [add("Beispiel GmbH", l, KU) for l in ("Hotel Sonne", "Rathaus", "Freizeitbad")] + [add("Muster Parkraum GmbH", "P3", KU), add("Stadtwerke Musterstadt", "Tiefgarage Mitte", KU)]
betrieb = [add("Beispiel GmbH", l, KU) for l in ("", "Parkhaus Nordtor", "Verwaltung")]
besuch = [add("Stadtwerke Musterstadt", "Musterfirma - Gäste & Besucher", KU), add("Beispiel GmbH", "Besucherparkplatz", FREI)]
kein_besuch = [add("Beispiel GmbH", "Besucherparkplatz Freibad", FREI), add("Beispiel GmbH", "Besucherparkplatz", FREI, strasse="Rathausplatz")]
lkw = [add("Beispiel GmbH", "Hub Nord (Truck Only)", FREI, dc=True), add("Beispiel GmbH", "LKW Parkplatz Hafen", FREI, dc=True)]
pkw = [add("Beispiel GmbH", "Hub Nord für PKW und LKW Parkplatz", FREI, dc=True), add("Beispiel GmbH", "neben LKW Parkplatz", FREI)]
wider = [add("Werkzeug Beispiel AG", f"Bau {i}", KU, strasse=f"Straße {i}") for i in range(6)] + [add("Werkzeug Beispiel AG", "Bau 9", FREI)]
netz = [add("Autostrom Beispiel GmbH", f"Ort {i}", KU, dc=True, strasse=f"Straße {i}") for i in range(6)] + [add("Autostrom Beispiel GmbH", "Ort 9", FREI, dc=True)]
bab = add("Autostrom Beispiel GmbH", "Musterberg West - A999 - Fahrtrichtung Nord (001)", KU, dc=True)

buf = io.StringIO(); w = csv.DictWriter(buf, COLS, delimiter=";", restval=""); w.writeheader(); w.writerows(rows)
with tempfile.TemporaryDirectory() as d:
    p = Path(d) / "r.csv"; p.write_text("Aktualisierung vom 01.02.2026\n" + buf.getvalue(), encoding="utf-8")
    sites, n, stand = B.load(p)
F = {s[0]: s[2] for s in sites}
assert n == len(rows) and stand == "2026-02-01", (n, stand)


def has(xs, flag, want=True):
    for x in xs if isinstance(xs, list) else [xs]:
        r = next(r for r in rows if round(float(r["Breitengrad"].replace(",", ".")), 4) == x)
        assert bool(F[x] & flag) == want, (r["Betreiber"], r["Standortbezeichnung"], r["Straße"], F[x], flag, want)


has(werk, B.PRIVTXT); has(intern, B.PRIVTXT); has(offen, B.PRIVTXT, False)
has(markt, B.SHOP); has(gast, B.GUEST); has(betrieb, B.SHOP | B.GUEST, False)
has(besuch, B.FIRM); has(kein_besuch, B.FIRM, False)
has(lkw, B.TRUCKS); has(pkw, B.TRUCKS, False)
has(wider[-1], B.MIX); has(wider[-1], B.FREE, False)      # Betrieb meldet fast alles „nur für Kunden“: ein einzelnes „Keine Beschränkung“ belegt nichts
has(netz[-1], B.MIX, False); has(netz[-1], B.FREE)        # Ladebetreiber: Standorte unterscheiden sich tatsächlich
has(bab, B.ROAD)                                           # „Fahrtrichtung“ gibt es nur an der Autobahn: Rastanlage, auch wenn „nur Kunden“ gemeldet ist

# Niederlande/Schweiz (OCPI): eigene Angaben im Eintrag gehen vor „publish“
import build_nl as N


def loc(name, restr=(), n=2, **x):
    return {"id": name, "name": name, "evses": [{"uid": str(i), "status": "AVAILABLE", "parking_restrictions": list(restr)} for i in range(n)], **x}


K = ["CUSTOMERS"]
for want, l in [("p", loc("Net Thuis", n=1)), ("p", loc("Fam. Voorbeeld", n=1)), ("p", loc("Voorbeeld BV Personeel", n=12)), ("p", loc("Laadpaal (privé)")), ("p", loc("Dorp - A", parking_type="ON_DRIVEWAY")),
                ("f", loc("Voorbeeld Fabriek BV", K)), ("s", loc("Lidl VOORBEELD", K)), ("s", loc("LP 12", K, facilities=["SUPERMARKET"])), ("g", loc("Hotel Voorbeeld", K)),
                (None, loc("Marktplein 1")), (None, loc("Marktplein 2", ["EV_ONLY"])), (None, loc("Voorbeeld Personeelsdiensten")), (None, loc("Wonen Thuis & Interieur", n=8))]:
    assert N.limit(l) == want, (l["name"], N.limit(l), want)
gemischt = loc("Voorbeeld BV", K); gemischt["evses"][0]["parking_restrictions"] = None
assert N.limit(gemischt) is None, "nur teilweise beschränkt: öffentlicher Teil bleibt"
with tempfile.TemporaryDirectory() as d:
    p = Path(d) / "l.json"; N.write_limits([loc("a", K), loc("b"), loc("c", K, publish=False)], "ndw", p, "2026-02-01T00:00:00")
    import json
    assert json.loads(p.read_text()) == {"stand": "2026-02-01", "f": [N.fnv("ndw:a")]}
print("Registeraufbereitung: ok")
