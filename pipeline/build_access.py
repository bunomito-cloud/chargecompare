#!/usr/bin/env python3
"""Zugangsbeleg für Ladestationen in Deutschland aus dem Ladesäulenregister der Bundesnetzagentur (CC BY 4.0, Namensnennung: Bundesnetzagentur.de).

Betreiber müssen dort ihre ÖFFENTLICH ZUGÄNGLICHEN Ladepunkte anzeigen. Ein Preis im AFIR-Feed ist kein Zugangsnachweis (Praxisbefund 25.12.2026:
Firmen-/Wohnanlagenlader mit gemeldetem Preis, aber ohne Registereintrag). Ergebnis: kleine 0,5°-Kacheln [Breite, Länge, Merkmale, Betreiber-Kürzel, Adress-Kürzel, ggf. Zugangszeiten];
Betreibernamen und Adressen werden nur als Prüfkürzel ausgegeben (Einzelunternehmer stehen im Register mit Namen).
Aufruf: build_access.py --csv register.csv --afir <Ordner mit AFIR-Kacheln> --out app/data/access
"""
import argparse, collections, csv, glob, json, math, re, sys
from pathlib import Path

DEG = 0.5
STOP = set("gmbh co kg ag se mbh ev eg ohg kgaa holding deutschland germany energy energie service services solution solutions mobility the und der die das charging bv gemeinde stadt stadtwerke strom netz für gesellschaft aktiengesellschaft company beteiligungen verwaltung verwaltungs mit haftung beschränkter international vertrieb unternehmen inc ltd".split())
LEGAL = set("gmbh co kg ag se mbh ev eg ohg kgaa bv und der die das the für mit".split())
GENERIC = {"mobil", "network", "connect", "metering", "recharge", "park", "drive"}
UTIL = re.compile(r"stadtwerk|gemeindewerk|energie|versorg|strom|netz|kraftwerk|elektrizit|infra\b|stadtdienst", re.I)
PRIV = re.compile(r"mitarbeiter|belegschaft|personalpark|betriebsgelände|betriebshof|betriebspark|werks(?:gelände|parkpl|tor|zufahrt)|werkstatthof|firmen-?gel|firmen-?park|innengelände|(?:zufahrts?|zugangs?|park)-?berechtig|dienstwagen|dienstfahrz|firmenwagen|fuhrpark|ladeflotte|fleet ?spot|nicht öffentlich|nur für bewohner|(?<!neben )privat ?parkpl|privat(?:es)? grundstück|employees|pförtner|\binterne?r?\b|haupttor|(?<!stadt)\bwerk \d|(?:^|[/,·|-] ?|gebäude \S{1,6} |abfahrt |einfahrt |zufahrt )tor \d|(?:montage|produktions|lager|fahrzeug|auslieferungs|flash)halle|(?-i:(?:^| [-–] |, )Werk [A-ZÄÖÜ][a-zäöü])", re.I)
SAYS_OPEN = re.compile(r"öffentlich(?:er?|es)? (?:zugänglich|auf|parkplatz)|öffentl\. ?(?:zug|park)|kostenpflichtiger parkplatz|jederzeit zugänglich|frei zugänglich", re.I)  # ausdrückliche Gegenangabe in der Standortbezeichnung
FACTORY = re.compile(r"(?:,| -) (?:Werk|Standort) [A-ZÄÖÜ][a-zäöü]")  # Betreiber ist nach seinem Namen selbst ein Werk („… AG, Werk Musterstadt“)
CUST, FREE, DC, HOURS, PRIVTXT, OPEN, ROAD, ALWAYS, SELF = 1, 2, 4, 8, 16, 32, 64, 128, 256  # Merkmale; HOURS: Zugangszeit eingeschränkt, ALWAYS: vom Betreiber als rund um die Uhr gemeldet
SHOP, GUEST, FIRM, TRUCKS, MIX = 512, 1024, 2048, 4096, 8192
REV = 4  # Kachelformat: seit 2 mit Zugangszeiten je Ladeeinrichtung (6. Feld, OSM-Schreibweise), seit 3 mit Merkmal SELF, seit 4 mit Standortart (SHOP, GUEST, FIRM, TRUCKS) und MIX
# 3.8.0 Standortart, nur aus amtlichen Bezeichnungen. „Nur für Kunden/Besucher“ heißt am Supermarkt etwas anderes als am Werk: Beim Handel, in Gastronomie, Hotel, Freizeit
# oder im öffentlichen Parkhaus kann jeder Kunde sein (SHOP, GUEST), bei einem Betrieb nur, wer dort zu tun hat. Ohne eines dieser Merkmale bleibt die Bedingung unerfüllt.
SHOPS = re.compile(r"supermarkt|verbrauchermarkt|verbrauchermärkte|discounter|nahversorg|einkaufs(?:zentrum|center|markt|park|passage)|\bekz\b|shopping|fachmarkt|baumarkt|bauzentrum|garten-?center|gartenmarkt|getränkemarkt|möbelhaus|einrichtungshaus|kaufhaus|kaufhalle|warenhaus|drogeriemarkt|lebensmittelm|\be-?center\b|hofladen|outlet|(?:^|[^a-zäöüß])(?:aldi|lidl|kaufland|kland|k-?land|rewe|edeka|penny|netto|norma|tegut|famila|marktkauf|combi|globus|toom|obi|hornbach|bauhaus|hagebau\w*|ikea|rossmann|metro|feneberg|v-?markt|wasgau|nahkauf|bio company|media ?markt|saturn|dehner)(?![a-zäöüß])", re.I)
GUESTS = re.compile(r"hotel|\bmotel|gasthof|gasthaus|gaststätte|gästehaus|restaurant|\bcaf[eé]\b|pizzeria|brauhaus|weingut|ferienwohnung|ferienhof|mcdonald|burger king|freizeit|erlebnis|schwimmbad|hallenbad|freibad|schwimmhalle|strandbad|therme|sauna|museum|\bzoo\b|tierpark|spieleland|\bgolf|stadion|\bkino|theater|camping|wohnmobil|seilbahn|bergbahn|skilift|rasthof|autohof|raststätte|tankstelle|besucherzentrum|schloss\b|\bburg\b|rathaus|bürgerhaus|\bflughafen|\bmesse\b|festhalle|stadthalle|kongress", re.I)
PARKOP = re.compile(r"parkraum|parkhaus|parkgarage|parkhochhaus|contipark|servipark|\bpark one\b|\bapcoa\b|\bgoldbeck parking|\bparking\b", re.I)  # Betreiber bewirtschaftet öffentlichen Parkraum
GARAGE = re.compile(r"parkhaus|parkgarage|tiefgarage|parkdeck", re.I)  # nur zusammen mit einem Versorger oder Ladenetz; Werke haben eigene Parkhäuser
VISITORS = re.compile(r"besucher(?!parkhaus|parkgarage|bergwerk|zentrum)|gäste ?(?:&|und|u\.) ?besucher|geschäftskunden", re.I)
CIVIC = re.compile(r"rathaus|gemeinde|\bstadt\b|landratsamt|bürgerhaus|klinik|krankenhaus|hospital|universität|hochschule|schule|friedhof|kirche|bad\b|manufaktur|halle\b|natur|eichen|quartier|\bsee\b|strand|hafen", re.I)
# Reine Lkw-Ladeplätze sind öffentlich, für Pkw aber nicht nutzbar. Milence sperrt Pkw ausdrücklich aus (auto-motor-und-sport.de, „Günstiger Ladestrom für E-Autos bei Milence verboten“).
TRUCKSITE = re.compile(r"truck (?:only|charging|parking)|park your truck|nur (?:für )?lkw|lkw[- ]?(?:lade|only|wache)|\(lkw\)", re.I)
TRUCKOP = re.compile(r"\bmilence\b", re.I)  # Tatsachenliste mit Quelle (oben): Betreiber, deren Ladeparks für Pkw gesperrt sind
TRUCKPARK = re.compile(r"lkw[- ]?parkpl|truck\s*(?:/|$)", re.I)  # nur bei Schnellladern: Wechselstromsäulen am Lkw-Parkplatz sind für Pkw gedacht
# SELF (nur zusammen mit OPEN): Der Betreiber gilt allein wegen seiner Angaben an ANDEREN Standorten als öffentlich, nicht nach seiner Art. Solche Betreiber führen oft Säulen auf Firmengelände.
# Für einen Standort ohne eigene Zugangsangabe ist das kein Beleg, sobald dort eine andere Firma als Betreiber gemeldet ist (access.js).
# ROAD: Schnelllader an einer Rastanlage oder einem Rastplatz (amtliche Standortbezeichnung). „Nur für Kunden/Besucher“ meint dort die Reisenden; LKW-Lader ausgenommen.
REST = re.compile(r"rastplatz|rastanlage|raststätte|autobahn-?rasthaus|\bfahrtr(?:\.|ichtung)", re.I)
TRUCK = re.compile(r"\blkw\b|truck", re.I)
# OPEN: der Betreiber ist nach seiner Art auf öffentliches Laden ausgerichtet (Versorger, Kommune, Lade- oder Parkraumbetreiber; Gattungsbegriffe, keine Firmennamen)
# oder erklärt seine Standorte im Register überwiegend selbst als „Keine Beschränkung“. Firmenwerke, Institute, Autohäuser stehen oft OHNE Angabe im Register
# (54.774 von 120.229 Einträgen am 08.12.2026); dort ist die bloße Eintragung kein positiver Beleg.
PUBOP = re.compile(r"stadtwerk|\büzw?\b|städt[a-zäöü]* betriebe|wirtschaftsbetriebe|stadtdienste|gemeindewerk|kreiswerk|regionalwerk|städt[a-zäöü]* werke|städteregion|technische werke|kommunal|überlandwerk|überlandzentrale|elektrizität|e-werk\b|ewerk\b|\bew [a-zäöü]|kraftwerk|versorgung(?!s?werk)|erneuerbare|\bstrom\b|strom(netz|versorg)|energie|\blade(n|netz|säul|park|infra|station|punkt|lösung|verbund|service|strom)|ladenetz|charg|e-?mobil|elektromobil|parkhaus|parkhochhaus|parkgarage|parkraum|parkstätt|verkehrsbetrieb|verkehrsgesell|verkehrsverbund|tankstell|autohof|rasthof|raststätte|gemeinde\b|^stadt\b|\bstadt [a-zäöü]|^markt [a-zäöü]|landkreis|landratsamt|zweckverband|flughafen", re.I)
NOPUB = re.compile(r"krankenversicherung|versicherung|autohaus|automobil|klinik|krankenhaus|pflege|hotel|landkreistag|institut|forschung", re.I)


def h(s: str) -> str:
    """kurzes Prüfkürzel (FNV-1a, 30 Bit, Basis 36) – identisch in app/js/access.js"""
    x = 0x811C9DC5
    for c in s.encode("utf-8"):
        x = ((x ^ c) * 0x01000193) & 0xFFFFFFFF
    x &= 0x3FFFFFFF
    out = ""
    while x:
        x, r = divmod(x, 36); out = "0123456789abcdefghijklmnopqrstuvwxyz"[r] + out
    return out or "0"


def tokens(s: str) -> list:
    a = [w for w in re.split(r"[^a-z0-9äöüß]+", (s or "").lower().replace("e.v.", "ev").replace("b.v.", "bv")) if len(w) > 2]
    b = [w for w in a if w not in STOP]
    return sorted(set(b or [w for w in a if w not in LEGAL]))


def addr_key(street: str, plz: str) -> str:
    s = re.sub(r"stra(ß|ss)e\b", "str", (street or "").lower()); s = re.sub(r"[^a-z0-9äöüß]", "", s)
    return f"{s}|{plz}" if re.search(r"\d", s) and plz else ""


def afir_addr(a: str) -> str:
    m = re.match(r"(.*?),\s*(\d{5})\b", a or "")
    return addr_key(m[1], m[2]) if m else ""


WD = dict(zip("Montag Dienstag Mittwoch Donnerstag Freitag Samstag Sonntag".split(), "Mo Tu We Th Fr Sa Su".split()))


def hours(r) -> str:
    """Zugangszeiten der einzelnen Ladeeinrichtung in OSM-Schreibweise ("Mo-Sa 07:00-20:00"); leer, wenn nicht eindeutig angegeben. Gilt nur für diesen Standort."""
    if r["Öffnungszeiten"] != "Eingeschränkt":
        return ""
    d = [x.strip() for x in (r["Öffnungszeiten: Wochentage"] or "").split(";") if x.strip()]
    t = [x.strip() for x in (r["Öffnungszeiten: Tageszeiten"] or "").split(";") if x.strip()]
    if not d or len(d) != len(t) or any(x not in WD for x in d) or any(not re.fullmatch(r"[0-2]\d:[0-5]\d-[0-2]\d:[0-5]\d", x) for x in t):
        return ""
    by = collections.OrderedDict((k, []) for k in WD.values())
    for a, b in zip(d, t):
        b = b.replace("-23:59", "-24:00")
        if b.split("-")[0] == b.split("-")[1]:
            return ""  # „00:00-00:00“ u. ä.: nicht eindeutig
        if b not in by[WD[a]]:
            by[WD[a]].append(b)
    keys, out, i = list(by), [], 0
    while i < 7:
        v = ",".join(sorted(by[keys[i]])); j = i
        while j < 6 and ",".join(sorted(by[keys[j + 1]])) == v:
            j += 1
        if v:
            out.append(f"{keys[i]}{'-' + keys[j] if j > i else ''} {v}")
        i = j + 1
    return "" if out == ["Mo-Su 00:00-24:00"] else "; ".join(out)


def dist(a, b, c, d):
    return math.hypot((a - c) * 111195, (b - d) * 111195 * math.cos(math.radians(a)))


def load(path):
    lines = open(path, encoding="utf-8-sig").read().splitlines()
    i = next(i for i, l in enumerate(lines) if l.startswith("Ladeeinrichtungs-ID"))
    stand = next((re.search(r"(\d\d)\.(\d\d)\.(\d{4})", l) for l in lines[:i] if "Aktualisierung vom" in l), None)
    num = lambda x: float(x.replace(",", ".")) if x else None
    sites = {}
    n = 0
    decl = collections.defaultdict(lambda: [set(), 0, 0, set()])  # Selbstauskunft je Betreiber: Adressen ohne Beschränkung, Einträge frei, Einträge nur Kunden, Adressen nur Kunden
    for r in csv.DictReader(lines[i:], delimiter=";"):
        park = (r["Informationen zum Parkraum"] or "").lower(); d = decl[r["Betreiber"]]
        if "keine besch" in park: d[0].add((r["Postleitzahl"], r["Straße"])); d[1] += 1
        elif "kunden" in park: d[2] += 1; d[3].add((r["Postleitzahl"], r["Straße"]))
    total = collections.Counter(); adr = collections.defaultdict(set); orte = collections.defaultdict(set)
    for r in csv.DictReader(lines[i:], delimiter=";"):
        b = r["Betreiber"]; total[b] += 1; adr[b].add((r["Postleitzahl"], r["Straße"], r["Hausnummer"])); orte[b].add(r["Ort"])
    # Flächennetz: viele Adressen in vielen Gemeinden mit je ein bis zwei Säulen. Werke, Institute und Handelsketten haben viele Säulen an wenigen Adressen.
    spread = lambda b: len(adr[b]) >= 20 and len(orte[b]) >= 8 and total[b] <= 2 * len(adr[b]) and not NOPUB.search(b)
    own_open = lambda b: len(decl[b][0]) >= 5 and decl[b][1] >= 9 * decl[b][2] and (decl[b][1] >= .2 * total[b] or spread(b))
    # 3.8.0: Betrieb, dessen Einträge „Keine Beschränkung“ kein belastbarer Beleg sind: Er meldet seine Standorte weit überwiegend „nur für Kunden/Besucher“ (mindestens 3 Adressen, 3-mal so viele Einträge)
    # oder widerspricht sich an mindestens 3 Adressen selbst. Ausgenommen sind Lade-, Energie- und Parkraumbetreiber: Dort unterscheiden sich die Standorte tatsächlich.
    unreliable = lambda b: len(decl[b][3]) >= 3 and (decl[b][2] >= 3 * decl[b][1] or (decl[b][2] >= decl[b][1] and len(decl[b][0] & decl[b][3]) >= 3)) and not (PUBOP.search(b) and not NOPUB.search(b)) and not re.search(r"strom|energ|\blade|charg|mobili|park", b, re.I)
    for r in csv.DictReader(lines[i:], delimiter=";"):
        la, lo = num(r["Breitengrad"]), num(r["Längengrad"])
        if not la or not lo or not (47 <= la <= 55.2 and 5.5 <= lo <= 15.3):
            continue
        n += 1
        park = (r["Informationen zum Parkraum"] or "").lower()
        f = (CUST if "kunden" in park else FREE if "keine besch" in park else 0) | (DC if "schnell" in r["Art der Ladeeinrichtung"].lower() else 0) | (HOURS if r["Öffnungszeiten"] == "Eingeschränkt" else ALWAYS if r["Öffnungszeiten"] == "247" else 0) | (OPEN if PUBOP.search(r["Betreiber"]) and not NOPUB.search(r["Betreiber"]) else OPEN | SELF if own_open(r["Betreiber"]) else 0) | (PRIVTXT if PRIV.search(f"{(label := f'''{r['Standortbezeichnung']} / {r['Adresszusatz']}''')} / {r['Anzeigename (Karte)']}") and not SAYS_OPEN.search(label) or FACTORY.search(r["Betreiber"]) else 0)
        name = f"{label} / {r['Anzeigename (Karte)']} / {r['Betreiber']}"
        f |= (SHOP if SHOPS.search(name) else 0) | (GUEST if GUESTS.search(name) or PARKOP.search(r["Betreiber"]) or (GARAGE.search(label) and PUBOP.search(r["Betreiber"]) and not NOPUB.search(r["Betreiber"])) else 0)
        if VISITORS.search(label) and not f & (SHOP | GUEST) and not SAYS_OPEN.search(label) and (f & CUST or (not CIVIC.search(f"{label} {r['Straße']}") and not (f & DC and f & OPEN and not f & SELF))):
            f |= FIRM
        if (TRUCKSITE.search(name) or TRUCKOP.search(r["Betreiber"]) or f & DC and TRUCKPARK.search(name)) and not re.search(r"\bpkw\b", name, re.I):
            f |= TRUCKS
        if f & FREE and not f & (SHOP | GUEST) and unreliable(r["Betreiber"]):
            f = f & ~FREE | MIX
        where = f"{r['Standortbezeichnung']} {r['Adresszusatz']} {r['Anzeigename (Karte)']} {r['Straße']}"
        if f & DC and REST.search(where) and not TRUCK.search(where + r["Betreiber"]):
            f |= ROAD
        toks = tuple(tokens(f"{r['Betreiber']} {r['Anzeigename (Karte)']}"))
        ad = addr_key(f"{r['Straße']} {r['Hausnummer']}", r["Postleitzahl"])
        sites.setdefault((round(la, 4), round(lo, 4), f, toks, ad, hours(r)), tuple(tokens(r['Betreiber'])))
    return sites, n, f"{stand[3]}-{stand[2]}-{stand[1]}" if stand else None


def main() -> int:
    ap = argparse.ArgumentParser(); ap.add_argument("--csv", required=True); ap.add_argument("--afir"); ap.add_argument("--out", required=True, type=Path)
    a = ap.parse_args()
    sites, n, stand = load(a.csv)
    if n < 90000 or not stand:
        print(f"Register unplausibel ({n} Einträge, Stand {stand}) – nichts geschrieben", file=sys.stderr); return 1
    old = json.loads((a.out / "meta.json").read_text()) if (a.out / "meta.json").exists() else {}
    ops = old.get("ops", {})
    if a.afir:
        grid = collections.defaultdict(list)
        for s in sites:
            grid[(round(s[0] * 200), round(s[1] * 200))].append(s)
        st = {}
        for p in glob.glob(a.afir + "/*.json"):
            for s in json.load(open(p))["stations"]:
                st[s["id"]] = s
        C = collections.defaultdict(lambda: {"n": 0, "op": 0, "x": 0, "cust": 0, "dc": 0, "cells": set(), "names": set(), "name": ""})
        for s in st.values():
            t = set(tokens(s["o"])); c = C["+".join(sorted(t))]; big = [C["*" + w] for w in t]; dc = any(g.get("c") == "dc" and (g.get("kw") or 0) >= 50 for g in s["g"]); c["name"] = s["o"]
            ky, kx = round(s["la"] * 200), round(s["lo"] * 200)
            nb = [(dist(s["la"], s["lo"], r[0], r[1]), r) for i in (-1, 0, 1) for j in (-1, 0, 1) for r in grid.get((ky + i, kx + j), ())]
            own = min((x for x in nb if x[0] <= 300 and t & set(x[1][3])), key=lambda x: x[0], default=None)
            for c in [c, *big]:
                c["names"].add(s["o"]); c["n"] += 1; c["dc"] += dc
                if own:
                    c["op"] += 1; c["cust"] += bool(own[1][2] & CUST); c["cells"].add((round(s["la"] * 5), round(s["lo"] * 5)))
                elif any(d <= 40 for d, _ in nb):
                    c["x"] += 1
        ops = {}
        for k, c in C.items():
            if c["n"] < 20 or k in ("", "*"):
                continue
            own, x, cust = c["op"] / c["n"], c["x"] / c["n"], c["cust"] / max(1, c["op"])
            hpc = c["dc"] / c["n"] >= .8
            if k[0] == "*":  # Marke mit vielen Regionalgesellschaften (gleiches Kennwort)
                kind = "net" if len(c["names"]) >= 5 and k[1:] not in GENERIC and c["n"] >= 150 and own >= .9 and len(c["cells"]) >= 60 and cust < .2 else ""
            else:
                # net: öffentliches Ladenetz bzw. Versorger, dessen Standorte praktisch durchgehend im Register stehen; dc: dasselbe nur für Schnelllader
                # plat: Abrechnungsplattform, das Register nennt den Eigentümer; none: Standorte stehen grundsätzlich nicht im Register
                kind = ("net" if own >= .8 and (len(c["cells"]) >= 8 or UTIL.search(c["name"])) and (cust < .2 or hpc) else "plat" if x >= .25 else "dc" if own + x >= .6 and len(c["cells"]) >= 25 and cust < .4 else "none" if own + x < .1 else "")
            if kind:
                ops[("*" if k[0] == "*" else "") + "+".join(sorted(h(t) for t in k.lstrip("*").split("+")))] = kind
            print(f"{kind or '-':5} {k[:50]:50} n={c['n']} eigen={c['op'] / c['n']:.0%} fremd≤40m={c['x'] / c['n']:.0%} Orte={len(c['cells'])} Kunden={c['cust']}", file=sys.stderr)
    tiles = collections.defaultdict(list)
    rowkind = lambda t: ops.get('+'.join(sorted(h(x) for x in t))) or ('net' if any('*' + h(x) in ops for x in t) else '')
    out = {(la, lo, (f | OPEN) & ~SELF if rowkind(sites[(la, lo, f, toks, ad, oh)]) in ('net', 'dc') else f, toks, ad, oh) for (la, lo, f, toks, ad, oh) in sites}
    for (la, lo, f, toks, ad, oh) in sorted(out):
        tiles[f"{math.floor(la / DEG)}_{math.floor(lo / DEG)}"].append([la, lo, f, " ".join(h(t) for t in toks), h(ad) if ad else ""] + ([oh] if oh else []))
    (a.out / "t").mkdir(parents=True, exist_ok=True)
    for p in (a.out / "t").glob("*.json"):
        p.unlink()
    for k, v in tiles.items():
        (a.out / "t" / f"{k}.json").write_text(json.dumps(v, separators=(",", ":")))
    (a.out / "meta.json").write_text(json.dumps({"stand": stand, "rev": REV, "n": n, "deg": DEG, "tiles": sorted(tiles), "ops": ops, "source": "Ladesäulenregister der Bundesnetzagentur (Bundesnetzagentur.de)", "license": "CC BY 4.0"}, separators=(",", ":")))
    # Rückfallliste im Programmcode: fällt der Registerabruf aus, bleiben durchgehend registrierte Ladenetze sichtbar
    nets = {k: v for k, v in sorted(ops.items()) if v in ("net", "dc")}
    # 3.8.0: Auch dann bleiben Standorte dieser Netze ausgeblendet, für die das Register eine Einschränkung nennt (Prüfkürzel der Adressen, an denen keine Säule desselben Netzes frei gemeldet ist)
    # oder der gemeldeten Station, wenn deren Adresse anders geschrieben ist
    hard = lambda f: f & (PRIVTXT | FIRM | TRUCKS) or (f & CUST and not f & (DC | SHOP | GUEST | ROAD))
    lim, free = set(), set()
    for (la, lo, f, toks, ad, oh) in out:
        if ad and rowkind(toks) in ("net", "dc"):
            (lim if hard(f) else free if f & FREE else set()).add(h(ad))
    lim -= free
    for s in st.values() if a.afir else ():
        t = set(tokens(s["o"])); ad = afir_addr(s.get("a"))
        if rowkind(t) not in ("net", "dc") or (ad and h(ad) in lim):
            continue
        dc = any(g.get("c") == "dc" for g in s["g"]); ky, kx = round(s["la"] * 200), round(s["lo"] * 200)
        near = [(dist(s["la"], s["lo"], r[0], r[1]) + (0 if bool(r[2] & DC) == dc else 1000), r) for i in (-1, 0, 1) for j in (-1, 0, 1) for r in grid.get((ky + i, kx + j), ()) if t & set(r[3])]
        d, r = min(near, key=lambda x: x[0], default=(9e9, None))
        if d <= 300 and hard(r[2]):
            lim.add(h(s["id"]))
    (a.out.parent.parent / "js" / "accessnets.js").write_text("// erzeugt von pipeline/build_access.py: durchgehend registrierte Ladenetze (Prüfkürzel) als Rückfall ohne Registerabruf\nexport const NETS = " + json.dumps({"stand": stand, "ops": nets, "lim": sorted(lim)}, separators=(",", ":")) + ";\n")
    print(f"{n} Ladeeinrichtungen, {len(sites)} Einträge, {len(tiles)} Kacheln, Stand {stand}, Betreiber {collections.Counter(ops.values())}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
