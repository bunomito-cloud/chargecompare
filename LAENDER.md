# Länderübersicht und Preisabdeckung (Stand 2.17.0, 15.12.2026; Quellenstand 2.18 ergänzt – Messwerte 2.18 in ABNAHME-2.18.md)

**Messung:** `tests/coverage-europe.mjs`, kombinierte Suche AC+DC, 10 km, Kernprofil.
- Spalte „mit Zusatzverträgen“: Kernprofil plus IKB-Karte, SMATRICS Charge Simple, Salzburg AG EASY, A22 rEVcharge und GNE registriert.
- DC-Werte und alle Rohdaten: `tests/artifacts/coverage-europe-2.17.json`.

| Ort | Land | Stationen | bestätigt | ≈ | ≤ | veraltet | ohne Preis | Abdeckung 2.16 → 2.17 | mit Zusatzverträgen | öffentlich | Live | Hauptursache |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Nürnberg | DE | 554 | 435 | 28 | 3 | 29 | 59 | 84.1 → 84.1 % | – | 526 | 0 | Quelle veraltet |
| Fürth | DE | 417 | 323 | 21 | 2 | 23 | 48 | 83 → 83 % | – | 395 | 0 | möglicher historischer Eintrag (alter Betreibername bzw. > 3 Jahre unbestätigt) |
| Erlangen | DE | 221 | 144 | 8 | 0 | 17 | 52 | 68.8 → 68.8 % | – | 198 | 0 | möglicher historischer Eintrag (alter Betreibername bzw. > 3 Jahre unbestätigt) |
| Forchheim | DE | 78 | 57 | 2 | 0 | 0 | 19 | 75.6 → 75.6 % | – | 69 | 0 | Leistung oder Stromart unbekannt |
| Bamberg | DE | 115 | 79 | 3 | 1 | 6 | 26 | 72.2 → 72.2 % | – | 104 | 0 | möglicher historischer Eintrag (alter Betreibername bzw. > 3 Jahre unbestätigt) |
| Frensdorf | DE | 77 | 42 | 2 | 0 | 6 | 27 | 57.1 → 57.1 % | – | 66 | 0 | möglicher historischer Eintrag (alter Betreibername bzw. > 3 Jahre unbestätigt) |
| Schweinfurt | DE | 143 | 107 | 6 | 0 | 1 | 29 | 79 → 79 % | – | 124 | 0 | Leistung oder Stromart unbekannt |
| Würzburg | DE | 241 | 177 | 9 | 1 | 8 | 46 | 77.6 → 77.6 % | – | 224 | 0 | möglicher historischer Eintrag (alter Betreibername bzw. > 3 Jahre unbestätigt) |
| Regensburg | DE | 260 | 64 | 9 | 0 | 10 | 177 | 28.1 → 28.1 % | – | 166 | 0 | möglicher historischer Eintrag (alter Betreibername bzw. > 3 Jahre unbestätigt) |
| München | DE | 1039 | 738 | 38 | 0 | 23 | 240 | 74.7 → 74.7 % | – | 956 | 0 | möglicher historischer Eintrag (alter Betreibername bzw. > 3 Jahre unbestätigt) |
| Stuttgart | DE | 972 | 557 | 69 | 0 | 28 | 318 | 64.4 → 64.4 % | – | 886 | 0 | Betreiber erkannt, kein Tarif/keine Preisquelle |
| Frankfurt am Main | DE | 543 | 257 | 26 | 1 | 34 | 225 | 52.3 → 52.3 % | – | 490 | 0 | Betreiber erkannt, kein Tarif/keine Preisquelle |
| Köln | DE | 783 | 612 | 33 | 0 | 21 | 117 | 82.4 → 82.4 % | – | 739 | 0 | möglicher historischer Eintrag (alter Betreibername bzw. > 3 Jahre unbestätigt) |
| Düsseldorf | DE | 957 | 756 | 38 | 0 | 26 | 137 | 83 → 83 % | – | 906 | 0 | möglicher historischer Eintrag (alter Betreibername bzw. > 3 Jahre unbestätigt) |
| Berlin | DE | 2006 | 1134 | 15 | 0 | 30 | 827 | 57.3 → 57.3 % | – | 1864 | 0 | Betreiber erkannt, kein Tarif/keine Preisquelle |
| Hamburg | DE | 1515 | 993 | 15 | 0 | 64 | 443 | 66.5 → 66.5 % | – | 1427 | 0 | Betreiber erkannt, kein Tarif/keine Preisquelle |
| Hannover | DE | 1092 | 192 | 544 | 0 | 19 | 337 | 67.4 → 67.4 % | – | 1064 | 0 | Leistung oder Stromart unbekannt |
| Leipzig | DE | 441 | 117 | 9 | 0 | 14 | 301 | 28.6 → 28.6 % | – | 320 | 0 | Leistung oder Stromart unbekannt |
| Dresden | DE | 311 | 211 | 8 | 0 | 7 | 85 | 70.4 → 70.4 % | – | 283 | 0 | möglicher historischer Eintrag (alter Betreibername bzw. > 3 Jahre unbestätigt) |
| Innsbruck | AT | 96 | 0 | 2 | 0 | 1 | 93 | 2.1 → 2.1 % | 55.2 % | 58 | 0 | möglicher historischer Eintrag (alter Betreibername bzw. > 3 Jahre unbestätigt) |
| Wien | AT | 646 | 520 | 3 | 0 | 3 | 120 | 81 → 81 % | 88.9 % | 149 | 0 | Tarif nur mit (nicht gewähltem) Vertrag |
| Zürich | CH | 265 | 8 | 120 | 29 | 46 | 62 | 59.2 → 59.2 % | – | 256 | 241 | Quelle veraltet |
| Prag | CZ | 102 | 0 | 24 | 0 | 1 | 77 | 23.5 → 23.5 % | – | 100 | 0 | möglicher historischer Eintrag (alter Betreibername bzw. > 3 Jahre unbestätigt) |
| Pilsen | CZ | 13 | 0 | 4 | 0 | 0 | 9 | 30.8 → 30.8 % | – | 12 | 0 | möglicher historischer Eintrag (alter Betreibername bzw. > 3 Jahre unbestätigt) |
| Breslau | PL | 28 | 0 | 1 | 0 | 0 | 27 | 3.6 → 3.6 % | – | 27 | 0 | möglicher historischer Eintrag (alter Betreibername bzw. > 3 Jahre unbestätigt) |
| Stettin | PL | 5 | 0 | 1 | 0 | 0 | 4 | 20 → 20 % | – | 5 | 0 | möglicher historischer Eintrag (alter Betreibername bzw. > 3 Jahre unbestätigt) |
| Kopenhagen | DK | 158 | 0 | 2 | 0 | 0 | 156 | 1.3 → 1.3 % | – | 60 | 0 | Betreiber erkannt, kein Tarif/keine Preisquelle |
| Utrecht | NL | 4331 | 238 | 2 | 2105 | 165 | 1821 | 54.1 → 54.1 % | – | 4181 | 4138 | Betreiber erkannt, kein Tarif/keine Preisquelle |
| Amsterdam | NL | 6936 | 246 | 5 | 3548 | 1141 | 1996 | 54.8 → 54.8 % | – | 6755 | 6682 | Betreiber erkannt, kein Tarif/keine Preisquelle |
| Brüssel | BE | 140 | 0 | 3 | 1 | 6 | 130 | 2.9 → 2.9 % | – | 127 | 1 | möglicher historischer Eintrag (alter Betreibername bzw. > 3 Jahre unbestätigt) |
| Antwerpen | BE | 116 | 0 | 0 | 6 | 7 | 103 | 5.2 → 5.2 % | – | 106 | 6 | möglicher historischer Eintrag (alter Betreibername bzw. > 3 Jahre unbestätigt) |
| Paris | FR | 1987 | 1 | 1 | 6 | 10 | 1969 | 0.4 → 0.4 % | – | 1987 | 0 | Betreiber erkannt, kein Tarif/keine Preisquelle |
| Bozen | IT | 130 | 6 | 1 | 33 | 37 | 53 | 30.8 → 30.8 % | 31.5 % | 117 | 26 | Quelle veraltet |
| Brixen | IT | 48 | 0 | 1 | 12 | 18 | 17 | 27.1 → 27.1 % | 27.1 % | 45 | 2 | Quelle veraltet |
| Udine | IT | 41 | 0 | 1 | 1 | 1 | 38 | 4.9 → 4.9 % | – | 32 | 0 | möglicher historischer Eintrag (alter Betreibername bzw. > 3 Jahre unbestätigt) |
| Mestre | IT | 71 | 0 | 1 | 0 | 4 | 66 | 1.4 → 1.4 % | – | 61 | 0 | möglicher historischer Eintrag (alter Betreibername bzw. > 3 Jahre unbestätigt) |
| Ljubljana | SI | 36 | 10 | 2 | 12 | 1 | 11 | 66.7 → 66.7 % | 66.7 % | 36 | 0 | möglicher historischer Eintrag (alter Betreibername bzw. > 3 Jahre unbestätigt) |
| Zagreb | HR | 22 | 4 | 0 | 0 | 1 | 17 | 18.2 → 18.2 % | – | 22 | 0 | möglicher historischer Eintrag (alter Betreibername bzw. > 3 Jahre unbestätigt) |
| Basel | CH | 396 | 67 | 242 | 6 | 9 | 72 | 79.5 → 79.5 % | – | 386 | 271 | Betreiber erkannt, kein Tarif/keine Preisquelle |
| Salzburg | AT | 132 | 16 | 2 | 0 | 6 | 108 | 13.6 → 13.6 % | 57.6 % | 76 | 0 | Tarif nur mit (nicht gewähltem) Vertrag |
| Straßburg | FR | 411 | 33 | 5 | 1 | 2 | 370 | 9.5 → 9.5 % | – | 404 | 0 | Betreiber erkannt, kein Tarif/keine Preisquelle |
| Padborg | DK (Grenze) | 115 | 60 | 4 | 0 | 19 | 32 | 55.7 → 55.7 % | – | 104 | 0 | Quelle veraltet |
| Luxembourg Ville | LU | 71 | 0 | 1 | 0 | 1 | 69 | 1.4 → 1.4 % | – | 59 | 0 | Betreiber erkannt, kein Tarif/keine Preisquelle |

## Bestandsaufnahme der Nachbarländer
| Land | Stationsquellen in der App | Preise | Belegung | Hindernis / nächster Schritt |
|---|---|---|---|---|
| AT | OCM, OSM | Katalog: Wien Energie, Salzburg AG, SMATRICS, IKB (Verträge), ad hoc kaum | – | E-Control-Register mit Preisen braucht Ihre Registrierung; da emobil (2.18 erneut geprüft): auch im Headless-Browser nur Cookie-Information, Preisstand laut Vorrecherche 05/2025 – nicht übernommen |
| CH | BFE ich-tanke-strom (OCPI), OCM | Register, teils mit Preisen (CHF → EUR über EZB-Kurs) | ja (BFE) | JOYA und EKZ ohne Preis im Feed (NEXT.md) |
| CZ | OCM, OSM | nur OCM-Freitext | – | MPO-Register (2.18 geprüft): monatliche XLSX, 3.800 Stationen/6.619 Ladepunkte mit Adresse, GPS, Betreiber, Leistung, Steckern, Öffnungszeiten – **keine Preise**; als Infrastrukturquelle einbindbar |
| PL | OCM, OSM | nur OCM-Freitext | – | EIPA (2.18 geprüft): JSON-Dateien inkl. dynamic.json mit Preisen und Status; Zugang nur nach Registrierung, Stundenlimit – Ihre Entscheidung |
| DK | OCM, OSM | kaum | – | dänischer NAP prüfen (dk-nap) |
| NL | NDW (OCPI), OCM, OSM | NDW-Tarife (bestätigt oder Obergrenze) | ja (NDW) | Obergrenzen wegen gestaffelter Tarife |
| BE | OCM, OSM | kaum | wenige | NAP (2.18 geprüft): DATEX II v3 statisch + dynamisch mit Ad-hoc-Preisen (nap-be.eco-movement.com), kostenlos, aber Token nötig (HTTP 401 ohne) – Registrierung = Ihre Entscheidung |
| LU | IRVE (FR-Register, jetzt korrekt LU), OCM | 2.18: optionales Profil Enovos-App an Chargy (AC) 0,568 €/kWh, 75 € Vorautorisierung als Kartenreservierung | – | SuperChargy (DC) und Ze-Watt ohne belegten Preis |
| FR | IRVE (national), OCM | 2.18: QualiCharge-Tarifregister (OCPI je Ladepunkt, 37.361 Ladepunkte, 6.462 Stationen) vor Freitext | – | Paris: große Netze (TotalEnergies, IZIVIA, Belib') nicht im Register; MwSt-Ausweis teils unklar → Obergrenze |
| IT | OCM, ODH (Südtirol), OSM | Neogy, Enel X (App), A22 (App), Free To X | ODH | PUN (Plattform mit Preisen) – Zugang klären (it-pun) |
| SI / HR | OCM, OSM | GNE (Preisliste, Zonen-Obergrenze), Petrol | – | GNE-Zonen nicht je Station zuordenbar |

**Wechselkurse:** CZK, PLN, DKK und CHF kommen täglich aus den EZB-Referenzkursen (`data/fx.json`, Datum sichtbar). Der Originalpreis wird zusätzlich angezeigt.
