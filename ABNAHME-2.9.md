# Abnahme 2.9 – internationale Tarifversorgung, persönliche Vertragstarife, Qualität

Stand 13.12.2026. Vorher gesichert: `sicherung-2.8-stabil`. Entwicklung auf `arbeit-2.9`, Übernahme nach Test.

## Quellenprüfung (Abrufbarkeit, Qualität, Nutzungsrechte) – Prüfläufe auf GitHub-Runnern

| Land | Quelle | Befund | Umsetzung |
|---|---|---|---|
| CH | ich-tanke-strom.ch (BFE), OCPI 2.3 | öffentlich, ohne Anmeldung, CORS; 3 464 Standorte, 3 254 Tarife (CHF, MwSt 8,1 %, tax_included), Status je Ladepunkt; offene Nutzung mit Quellenangabe | **angebunden** (stündlich): 2 668 Stationen, 2 271 mit Tarif |
| FR | Base nationale consolidée IRVE (Licence Ouverte) | 182 186 Ladepunkte; Tarif nur als Freitext, 79 % leer | **angebunden** (täglich, Cache): 54 005 Stationen, 2 065 mit eindeutig lesbarem Energiepreis (HINWEIS); paiement_cb/paiement_acte übernommen |
| AT | E-Control Ladestellenverzeichnis | kostenlose API **nur nach Registrierung und Annahme der Nutzungsbedingungen** (HTTP 401) | nicht angebunden – Entscheidung/Registrierung durch den Eigentümer |
| IT | Piattaforma Unica Nazionale | nur Web-App, keine offene Schnittstelle | nicht angebunden |
| CZ | registr.dopravniinfo.cz | nicht erreichbar | ČEZ-Tarife über Katalog |
| BE | transportdata.be (Eco-Movement DATEX II) | „unauthorized“ | nicht angebunden |
| SI / HR | nap.si / pametnamobilnost.hr | nur Webportale | nicht angebunden |
| EU | EZB-Referenzkurse | frei, täglich | **angebunden** (CHF, CZK u. a.) |

Vorhandene OCPI-Verarbeitung (NL) verallgemeinert: Fremdwährung bleibt erhalten, `tax_included=NO` → Brutto, kostenfreie Anfangszeit gilt als Freiminuten für spätere Zeitpreise, `publish=false` wird respektiert (NL: 1 520 Standorte nicht mehr angezeigt), Zahlungsfähigkeiten (OCPI capabilities) → Kartenterminal-Nachweis. Schweiz: keine AFIR-Annahme (kein EU-Recht).

## Tarifkatalog 2.9

| Anbieter | Tarif | Zuordnung | Prüfung |
|---|---|---|---|
| LadeVerbundPlus | Standard (App, kostenlos) AC/≤ 50 kW 0,55 · DC > 50 kW 0,68; Partner-Tarif (Stromkund*innen teilnehmender Werke) 0,44/0,52; Roaming 0,65/0,75 nur Hinweis | Verbundstationen über offizielle Partnerübersicht (Aug. 2026) + Betreibername im Register (≈ 30 eindeutige Partner; unklare wie „Herzo Energie“ nicht übernommen) | **automatisch bestätigt** (Bezeichnung + Preis + „ab dem 1. September 2026“) |
| N-ERGIE | Stromkundentarif: eigene Ladepunkte 0,42 · andere Verbundpunkte 0,44 · Schnellladen 0,52 · Roaming 0,65/0,75 nur Hinweis; Blockiergebühr 0,10 €/min ab 240 min (Normal, nachts an AC ausgenommen) bzw. 60 min (Schnell) | Betreiber „N-ERGIE“ bzw. Verbundliste | automatisch bestätigt (42/52 ct); weitere Preisreihen der Produktseite ohne eindeutige Zuordnung nicht übernommen |
| MAINGAU | Normalpreis/Vorteilspreis nach Preisstufe; namentlich genannte Betreiber zugeordnet (Niedrig: Lidl, Kaufland, LadeVerbund+, Vattenfall …; Hoch: EnBW, E.ON, Allego, EWE Go …); übrige („und weitere“) nicht | automatisch bestätigt |
| EWE Go | 0,52 eigene / 0,62 Partner (nur Hinweis) | automatisch bestätigt |
| Aral pulse | Klassik HPC 0,62 (bestätigt), AC 0,47 / DC ≤ 50 kW 0,52 (Presse, HINWEIS) | Bestätigung gilt nur für den HPC-Preis |
| EnBW | S 0,56 (Presse) | Tarifseite lädt Preise per JavaScript – nicht automatisch prüfbar → HINWEIS, verfällt nach 45 Tagen |
| IONITY | Passport nur „ab 0,39 €/kWh“ (standortabhängig) → **nicht zugeordnet** (Mindestpreis); Ad-hoc-Obergrenzen je Land (AT 0,75, IT 0,91, CH 0,86 CHF, CZ 22,68 CZK, FR 0,62, BE 0,78, SI 0,78, HR 0,81) als „bis zu“ für alle Nutzer | HINWEIS |
| ČEZ (CZ) | Ad-hoc 11,90/16,90/22,90 Kč (öffentlich); Basic kostenlos 9,90/12,90/15,90 bis 31.12.2026, ab 2027 11/14/17; Standard 100 Kč/Monat 9,90/12,40/12,40 (offiziell bestätigt); Premium | HINWEIS, Kč → EUR per EZB |
| Tesla | automatisch über Tesla-Zahlungsprofil (Anzeige statt „kein Vertrag“) | Kilowatt-Index-Abruf bleibt ausgesetzt; Alter sichtbar |
| Roaming (Shell, Electroverse, Plugsurfing, Chargemap, ChargePoint) | nur Hinweis | geschützt |

Tarifmodelle unterscheidbar: kostenlose Registrierung · Abo mit Grundgebühr · Sondertarif für Energiekund*innen · Ad-hoc ohne Registrierung.
Gültigkeit nach Datenqualität: automatisch bestätigt ≤ 10 Tage (BESTÄTIGT) · offizielle Seite manuell gelesen ≤ 90 Tage · Sekundärquelle ≤ 45 Tage (HINWEIS) · danach VERALTET; abweichende Seite → sofort aus dem Vergleich. Aktionen/Gültigkeitsdaten je Regel (`from`/`to`).
Automatische Prüfung (täglich, je Tarif eine Seite): Tarifbezeichnung und Preis müssen gemeinsam (≤ 220 Zeichen) stehen, optional Gültigkeitshinweis; Seiten ohne Preise (JavaScript) → kein Urteil; Teilbestätigung nur für die geprüften Regeln.

## Preisabdeckung je Referenzort (DC ≥ 50 kW, Umkreis 10 km, ohne Ladekarten; live 2.8 → live 2.9)

| Ort | 2.8: Stationen / mit Preis | 2.9: Stationen / mit Preis | Abdeckung 2.8 → 2.9 | Preisquellen 2.9 | verbleibende Lücke |
|---|---|---|---|---|---|
| Wien | 220 / 3 | 59 / 3 | 1.4 % → **5.1 %** | Kilowatt Index 3 | AT: keine offene Preisquelle (E-Control nur nach Registrierung); OSM-Fehltreffer bei DC-Suche entfernt |
| Innsbruck | 51 / 2 | 46 / 2 | 3.9 % → **4.3 %** | Kilowatt Index 2 | AT: wie Wien |
| Bozen | 32 / 1 | 27 / 1 | 3.1 % → **3.7 %** | Kilowatt Index 1 | IT: PUN ohne offene Schnittstelle; Neogy/Alperia-Recherche veraltet |
| Udine | 27 / 2 | 19 / 2 | 7.4 % → **10.5 %** | Kilowatt Index 1, somoselectricos.com: IONITY-Preise ab 1.7.2026 1 | IT: wie Bozen |
| Mestre | 31 / 1 | 19 / 1 | 3.2 % → **5.3 %** | Kilowatt Index 1 | IT: wie Bozen |
| Amsterdam | 393 / 46 | 390 / 43 | 11.7 % → **11 %** | NDW Open Data 39, Kilowatt Index 1, Open Charge Map 3 | NL: Betreiber ohne gemeldeten Tarif bzw. veraltete Meldung; OSM-Ergänzungen ohne Preis |
| Zürich | 16 / 0 | 69 / 22 | 0 % → **31.9 %** | ich-tanke-strom.ch 21, Kilowatt Index 1 | CH: JOYA/swisscharge ohne gemeldeten Tarif; AVIA VOLT/EKZ-Tarife > 1 Jahr unverändert (VERALTET) |
| Basel | 41 / 18 | 89 / 28 | 43.9 % → **31.5 %** | Kilowatt Index 3, Mobilithek AFIR 15, ich-tanke-strom.ch 10 | CH wie Zürich; FR-Grenzgebiet ohne IRVE-Preis |
| Prag | 35 / 0 | 35 / 13 | 0 % → **37.1 %** | ČEZ futurego 13 | CZ: nur ČEZ im Katalog (Register nicht erreichbar); übrige Betreiber ohne Preis |
| Straßburg | 38 / 12 | 89 / 13 | 31.6 % → **14.6 %** | Mobilithek AFIR 10, IRVE 1, Kilowatt Index 2 | FR: IRVE-Tarifangabe überwiegend leer oder nur Webseitenverweis |
| Brüssel | 15 / 3 | 17 / 4 | 20 % → **23.5 %** | Kilowatt Index 3, IONITY 1 | BE: NAP-Datensatz zugriffsgeschützt |
| Ljubljana | 6 / 1 | 6 / 1 | 16.7 % → **16.7 %** | Kilowatt Index 1 | SI: NAP nur Portal; Petrol-Preisliste ohne eindeutige Zuordnung |
| Zagreb | 12 / 0 | 12 / 0 | 0 % → **0 %** | – | HR: NAP nur Portal; keine belastbare Preisquelle |
| Nürnberg | 110 / 86 | 110 / 86 | 78.2 % → **78.2 %** | Kilowatt Index 2, Mobilithek AFIR 84 | DE: AFIR nahezu vollständig |
| Ansbach | 19 / 16 | 19 / 16 | 84.2 % → **84.2 %** | Mobilithek AFIR 15, Kilowatt Index 1 | DE: AFIR nahezu vollständig |

Hinweis: In Basel und Straßburg sinkt der Anteil, weil die neuen amtlichen Verzeichnisse (BFE, IRVE) zusätzliche Stationen ohne Preis liefern; die absolute Zahl der Stationen mit Preis steigt. In Wien/Amsterdam entfallen bei DC-Suche bisherige OSM-Fehltreffer (AC-Säulen mit unbekannter Stromart) – korrigiert (Ergänzung mit unbekannter Stromart nur noch, wo ein amtliches Register das Gebiet abdeckt).

## Bedienung und Sicherheit

„Mit deinem Tarif“ kontrastreich (hell/dunkel); Tarifbezeichnung vollständig unter der Auswahl; OCM-Schlüssel maskiert (Anzeigen/Kopieren nur auf Antippen), nie im Export; persönliche historische Vergleichswerte aus dem öffentlichen Code entfernt, nur noch lokal (Einstellungen); GPS-Zentrierung, Standort-Schaltfläche, graue Blitzsymbole, Tesla-T und Farben unverändert.

## Tests

| Test | Ergebnis |
|---|---|
| Unit 66/66 (neu tariffs29: N-ERGIE 0,42/0,44/0,52, 50-kW-DC nach AC-Modell, LVP 0,55/0,68 und 0,44/0,52, Blockiergebühren, MAINGAU-Stufen, ČEZ in CZK mit EZB-Kurs inkl. Wechsel 2027, ohne Kurs kein Europreis, IONITY-Obergrenze, echter BFE-Tarif CHF→EUR mit Freiminuten, OCPI-Zahlungsfähigkeit) | bestanden (auch in CI) |
| acceptance29 lokal (echte AFIR-Stationen: N-ERGIE Mainstr. 20 → 0,42; infra fürth Sacker Hauptstr. 42 → 0,44; N-ERGIE DC Norikerstr. → 0,52; LVP-Standard DC 0,68 erkannt, günstigeres Ad-hoc 0,62 bewertet; Tesla-Anzeige; Schlüssel maskiert; Datenerhalt) | ALLE OK |
| acceptance26/27/28 lokal (gezielt) | bestanden |
| **Live-Regression einmalig** (13.12.2026, Version 2.9): 28, 27, 26, 25, 24, 23, 23s, 22, 21, Grundabnahme, resilience, storage | **12/12 bestanden** |
| acceptance29 live | erster Lauf: Einstellungen direkt nach dem Start ohne Anbieterliste (Katalog noch nicht geladen) → behoben in **2.9.1**; danach ALLE OK |

Getrennt: automatisierte Tests · iPhone-Emulation · kein Test auf echtem Gerät durch mich.

## Nachtrag 2.9.2 (13.12.2026, eigenständig im Overnight-Auftrag)

**Umgesetzt**
- *LadeVerbundPlus ↔ N-ERGIE verständlicher* (iPhone-Rückmeldung): Auswahlhilfe unter beiden Anbietern (ohne Stromvertrag → LadeVerbundPlus-Tarif 55/68 ct; Kund*in eines anderen teilnehmenden Stadtwerks → Partner-Tarif 44/52 ct; N-ERGIE-Kund*in → „N-ERGIE“, enthält die Partner-Preise bereits); klarere Tarifnamen; Hinweis bei Doppelauswahl („unschädlich, ‚N-ERGIE‘ genügt“). Berechnung unverändert (0,42 €/kWh live bestätigt).
- *Slowenien – Petrol* (offizielle Preisliste petrol.si, gültig ab 01.11.2025): Ad-hoc für alle ohne Ladekarte 0,41 / 0,51 / 0,73 €/kWh (bis 22 / 22–50 / über 50 kW) inkl. Zeitpreis ab 180/60/40 min (0,04/0,08/0,15 €/min, AC nur 7–20 Uhr); registriert 0,37 / 0,47 / 0,66 €/kWh. Nur SI (kroatische Petrol-Preise nicht belegt).
- *Italien – Enel On Your Way* (offizielle PDF-Preisliste, Stand 01.12.2026): wählbar als kostenlose App-Registrierung; Enel/Ewiva als Obergrenze 0,73 / 0,79 / 0,82 €/kWh (die Liste nennt zusätzlich 0,57/0,63/0,61 ohne eindeutige Zuordnung), 28 weitere Betreiber zum Tabellenpreis; nicht genannte Betreiber nur als Hinweis.
- Zeitpreise aus Tarifregeln fließen in die Gesamtkosten ein; Tarifprüfung liest jetzt auch PDF-Preislisten (pdftotext) und Preise mit Dezimalpunkt.
- Geprüft und *nicht* übernommen (keine verbindlichen Festpreise): HEP ELEN (keine aktuelle Preisliste), Neogy/Alperia (nur Preisspannen bzw. Kundentarif aus Sekundärquellen), AT (E-Control nur nach Registrierung).

**Automatische Tarifprüfung im Veröffentlichungslauf:** petrol/adhoc, petrol/reg, enelx/ppu, ewego, aral, ladeverbund ×2, nergie, maingau ×2 bestätigt; EnBW nicht prüfbar (Preise per JavaScript).

**Preisabdeckung live 2.9.2** (DC ≥ 50 kW, 10 km): ohne Ladekarten unverändert bis auf **Ljubljana 1/6 → 4/6 (16,7 % → 66,7 %)**. Mit gewähltem Enel-App-Tarif: **Mestre 1/19 → 14/19 (73,7 %)**, **Udine 2/19 → 10/19 (52,6 %)**, Bozen 1/27 → 2/27 (Alperia nicht in der Enel-Tabelle; Neogy-Einträge ohne Länderangabe in OCM).

**Tests 2.9.2:** Unit 69/69 (neu: Petrol-Stufen inkl. Zeitpreis, Enel-Zuordnung/Obergrenze/Land, Auswahlhilfe); acceptance29 lokal und **live ALLE OK** (inkl. Auswahlhilfe, Doppelauswahl-Hinweis, Abbrechen ohne Übernahme, Petrol Ljubljana, Enel Mestre); acceptance28 lokal und live ALLE OK; CI-Lauf erfolgreich.
