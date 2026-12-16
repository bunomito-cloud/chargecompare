# Abnahme 2.18.0 – europäische Preisabdeckung (16.12.2026)

Browserprüfungen im Emulator (Playwright/Chromium); keine echte Geräteprüfung. 2.17 (main) und 2.18 liefen am selben Tag gegen dieselben Live-Daten; 2.18 zusätzlich mit den neuen Pipeline-Daten (QualiCharge-FR-Kacheln, Qwello-Feed, Tarifstatus) aus dem GitHub-Runner (Zweig eu-probe).

> **Korrektur (2.19):** Im Messskript `tests/coverage-europe.mjs` hatte 2.18 durch einen Zeilenkommentar die Vorgaben 10 km / 50 kWh / fester Zeitpunkt ausgeschaltet. Gemessen wurde daher mit dem App-Standard (15 km Umkreis, 40 kWh, aktuelle Uhrzeit) – für 2.17 und 2.18 gleich, der Vergleich bleibt gültig, die Angabe „10 km“ war falsch. Seit 2.19 behoben (Messungen in ABNAHME-2.19.md mit 10 km).

## Tests
- `node --test tests/*.test.mjs`: 141 bestanden, 0 fehlgeschlagen (neu `q218`: EZE, Enovos/Chargy, Qwello-Adresszuordnung, Zugangsfreigaben, Zugangskonflikt im Planer, Zeitplan = schnellster)
- Pipeline: `test_fr.py` (QualiCharge-MwSt-Regeln, Ablauf, Vorrang je Ladepunkt), `test_qwello.py`, `test_mobilithek.py` – alle OK
- Tarifprüfung CI: `eze/app`, `enovos/app` (neu, EZE über gerendertes JavaScript) sowie IKB, A22 bestätigt
- Browser 2.18: `teslaT-e2e` ALLE OK (Tesla-T erhalten), `t2131` ALLE OK, `routes-europe` 8 Strecken ALLE OK (nach Korrektur unten)

## Quellenprüfung (Vorrecherche verwertet)
| Quelle | Ergebnis |
|---|---|
| EZE app.eze.network | 0,38 €/kWh + 1,20 €/h (Ladebeginn 04–20) bzw. 0,60 €/h (20–04), inkl. MwSt., App-Zahlung → optionales Profil `eze/app`. AGB/Abrechnungstakt nicht öffentlich |
| Qwello qwello.de/de/preise | Preissuche lädt je Land `tariff.qwello.eu/data/DE.json` (859 Säulen; Energiepreis, Infrastrukturgebühr/min, Tageszeiten, Nachtdeckel, MwSt) → täglicher Abruf, Zuordnung nur über Straße+Nr.+PLZ (852 Adressen); Feed ist nicht als Schnittstelle dokumentiert → abschaltbar (`QWELLO_FEED=paused`), Prüflink an jeder Qwello-Station |
| Mobilithek / Ladekrone | eRound-Statik enthält eze.network ohne Preise (Ladekrone: eRound 8.851 Stationen, davon 6.385 mit Preis; EZE 0); Qwello-Statik 1.820 Stationen ohne Preis. Preise nur im dyn-Angebot → Abonnement (Nutzerentscheidung). Angebotsliste enthält stat/dyn eRound und Qwello |
| EZE/Qwello-Zählung 2.17 (523/397) | Summe über 10-km-Kreise getrennter Städte (keine Überlappung). AFIR meldet je Säule: Qwello 644 Rohmeldungen an 331 Positionen (Stichprobe 7 Kacheln), EZE 468 an 447 – die App führt Meldungen am selben Standort zusammen (sites.js), die 2.17-Zahlen sind bereits Standorte |
| QualiCharge (data.gouv.fr, Licence Ouverte 2.0) | tarifs: 15.138 OCPI-Tarife für 38.156 Ladepunkte (Komponenten ENERGY/PARKING_TIME/TIME/FLAT/CONGESTION_TIME, Zeitfenster, Gültigkeit); statique 92.676 Ladepunkte; dynamique Belegung (nicht eingebunden). Pipeline: 37.361 Ladepunkte → 6.462 Stationen mit Registertarif |
| Belgien NAP (eco-movement) | DATEX II v3 statisch+dynamisch inkl. Ad-hoc-Preis, kostenlos; ohne Token HTTP 401 → Registrierung nötig, nicht eingebunden |
| Chargy LU | Enovos 56,80 c€/kWh TTC, 75 € Vorautorisierung → Profil `enovos/app` nur Chargy-AC; SuperChargy/Chargy OK nicht belegt |
| EIPA PL | JSON inkl. dynamic.json mit Preisen; Zugang nach Registrierung mit Stundenlimit – dokumentiert, nicht registriert |
| MPO CZ | XLSX (Stand 31.10.2026, 3.800 Stationen/6.619 Ladepunkte, Betreiber, Leistung, Stecker) ohne Preise |
| da emobil AT | nur Cookie-Information (auch Headless-Browser); Preisstand 05/2025 – nicht übernommen |

## Regeln der Preisübernahme (keine Verdrängung, keine Schätzung)
- FR: Registertarif nur für Ladepunkte mit eigenem Tarif; Freitextpreis bleibt für die übrigen. MwSt: tax_included=YES brutto; NO + Satz → netto×(1+Satz); ohne Angabe nur bei glattem Bruttowert netto, sonst Obergrenze (≤). Abgelaufene Tarife entfallen, künftige mit Startdatum. Auslastungsgebühr (Tesla CONGESTION_TIME) nur als Hinweis.
- Qwello: nur Stationen ohne vorhandenen Preis; unterschiedliche Säulentarife an einer Adresse → höherer Wert; nicht abbildbare Einschränkungen → kein Preis.
- EZE/Enovos: nur mit gewähltem Profil, nur eigene Stationen, keine Übertragung auf Ad-hoc-Zahlung.
- Start-, Minuten- und Infrastrukturgebühren in den Gesamtkosten (inkl. Deckel); Blockiergebühren als Gebührenhinweis.

## Qualitätssicherung 2.17
- „Kundenparkplätze“ schaltet nur Kunden-/Gäste-/Zielparkplätze frei; privat, Mitarbeiter (employees/staff/residents), Genehmigung (permit) und Lieferverkehr bleiben gesperrt. „Zugang unbekannt“ bleibt eigene Klasse.
- Widersprüchlicher Zugang: im Modus „Ausgewogen“ Aufschlag 3 € je Stopp; nach jeder Planung Gegenprobe ohne solche Stationen – ist der Plan ohne sie nicht machbar, Warnhinweis „lückenlos nur mit Station(en) mit widersprüchlichem Zugang“.
- Zahlungswege: belegt (Tarifquelle/Profil) und gesetzlich vermutet (AFIR) bleiben getrennt ausgewiesen; Enovos-Vorautorisierung als „Kartenreservierung“, nicht als Ladekosten.
- **Gefundener und behobener Fehler (auch in 2.17 vorhanden):** Nürnberg–Hamburg „Zeitoptimiert“ 425 min, „Ausgewogen“ 424 min (2,5-%-SoC-Raster). Jetzt übernimmt „Zeitoptimiert“ den schnellsten berechneten Plan; Wiederholung OK (424 min).

## Preisabdeckung 2.17 → 2.18 (43 Orte × AC/DC/ALL, identische Bedingungen)
`tests/coverage-compare.mjs`: Kernprofil **24 besser · 105 gleich · 0 Regression**; ohne Ladekarten **23 besser · 106 gleich · 0 Regression**. Rohdaten: `tests/artifacts/coverage-europe-{2.17,2.18}-{ohne,kern}.json`, `…-2.18-neueprofile.json`.

Verbesserungen Kernprofil (bestätigt, ALL): Berlin 1.870 → 2.157, Hamburg 1.431 → 1.551, Frankfurt 404 → 457, Regensburg 79 → 103, Köln 878 → 912, Leipzig 134 → 147, Düsseldorf 918 → 930 (Qwello); Paris 1 → 96, Straßburg 42 → 66, Basel 101 → 120 (QualiCharge). Neue optionale Profile (EZE, Enovos) zusätzlich: DE 10.602 → 11.301, Luxemburg 0 → 9. Diese Gewinne zählen nicht zum Kernprofil.

### Summen je Land (ALL, Kernprofil): bestätigt / ≈ / ≤ / veraltet / ohne Preis

| Land | Profil | 2.17 | 2.18 |
|---|---|---|---|
| AT | ohne Karten | 623 / 7 / 0 / 17 / 434 (von 1081) | 623 / 7 / 0 / 17 / 434 (von 1081) |
| AT | Kern | 624 / 14 / 0 / 15 / 428 (von 1081) | 624 / 14 / 0 / 15 / 428 (von 1081) |
| AT | + neue Profile (EZE, Enovos) | – | 624 / 14 / 0 / 15 / 428 (von 1081) |
| BE | ohne Karten | 0 / 0 / 9 / 14 / 295 (von 318) | 0 / 0 / 9 / 14 / 293 (von 316) |
| BE | Kern | 0 / 4 / 9 / 14 / 291 (von 318) | 0 / 4 / 9 / 14 / 289 (von 316) |
| BE | + neue Profile (EZE, Enovos) | – | 0 / 4 / 9 / 14 / 289 (von 316) |
| CH | ohne Karten | 113 / 396 / 45 / 79 / 191 (von 824) | 132 / 396 / 52 / 79 / 165 (von 824) |
| CH | Kern | 113 / 401 / 45 / 79 / 186 (von 824) | 132 / 401 / 52 / 79 / 160 (von 824) |
| CH | + neue Profile (EZE, Enovos) | – | 132 / 401 / 52 / 79 / 160 (von 824) |
| CZ | ohne Karten | 0 / 32 / 0 / 1 / 104 (von 137) | 0 / 32 / 0 / 1 / 104 (von 137) |
| CZ | Kern | 0 / 36 / 0 / 1 / 100 (von 137) | 0 / 36 / 0 / 1 / 100 (von 137) |
| CZ | + neue Profile (EZE, Enovos) | – | 0 / 36 / 0 / 1 / 100 (von 137) |
| DE | ohne Karten | 9892 / 1221 / 0 / 649 / 5008 (von 16770) | 10439 / 1221 / 0 / 649 / 4461 (von 16770) |
| DE | Kern | 10055 / 1177 / 14 / 649 / 4875 (von 16770) | 10602 / 1177 / 14 / 649 / 4328 (von 16770) |
| DE | + neue Profile (EZE, Enovos) | – | 11301 / 1177 / 14 / 649 / 3629 (von 16770) |
| DK | ohne Karten | 0 / 0 / 0 / 0 / 264 (von 264) | 0 / 0 / 0 / 0 / 264 (von 264) |
| DK | Kern | 0 / 3 / 0 / 0 / 261 (von 264) | 0 / 3 / 0 / 0 / 261 (von 264) |
| DK | + neue Profile (EZE, Enovos) | – | 0 / 3 / 0 / 0 / 261 (von 264) |
| FR | ohne Karten | 42 / 7 / 20 / 36 / 3589 (von 3694) | 166 / 14 / 68 / 68 / 3426 (von 3742) |
| FR | Kern | 43 / 13 / 17 / 38 / 3631 (von 3742) | 162 / 19 / 69 / 66 / 3378 (von 3694) |
| FR | + neue Profile (EZE, Enovos) | – | 167 / 20 / 68 / 68 / 3419 (von 3742) |
| HR | ohne Karten | 6 / 0 / 2 / 1 / 21 (von 30) | 6 / 0 / 2 / 1 / 21 (von 30) |
| HR | Kern | 6 / 1 / 2 / 1 / 20 (von 30) | 6 / 1 / 2 / 1 / 20 (von 30) |
| HR | + neue Profile (EZE, Enovos) | – | 6 / 1 / 2 / 1 / 20 (von 30) |
| IT | ohne Karten | 11 / 0 / 63 / 83 / 237 (von 394) | 11 / 0 / 63 / 83 / 237 (von 394) |
| IT | Kern | 11 / 5 / 63 / 79 / 236 (von 394) | 11 / 5 / 63 / 79 / 236 (von 394) |
| IT | + neue Profile (EZE, Enovos) | – | 11 / 5 / 63 / 79 / 236 (von 394) |
| LU | ohne Karten | 0 / 0 / 0 / 2 / 80 (von 82) | 0 / 0 / 0 / 2 / 80 (von 82) |
| LU | Kern | 0 / 1 / 0 / 2 / 79 (von 82) | 0 / 1 / 0 / 2 / 79 (von 82) |
| LU | + neue Profile (EZE, Enovos) | – | 9 / 1 / 0 / 1 / 71 (von 82) |
| NL | ohne Karten | 463 / 5 / 6462 / 1246 / 5532 (von 13708) | 463 / 5 / 6462 / 1246 / 5532 (von 13708) |
| NL | Kern | 463 / 9 / 6462 / 1246 / 5528 (von 13708) | 463 / 9 / 6462 / 1246 / 5528 (von 13708) |
| NL | + neue Profile (EZE, Enovos) | – | 463 / 9 / 6462 / 1246 / 5528 (von 13708) |
| PL | ohne Karten | 0 / 0 / 0 / 0 / 34 (von 34) | 0 / 0 / 0 / 0 / 33 (von 33) |
| PL | Kern | 0 / 2 / 0 / 0 / 32 (von 34) | 0 / 2 / 0 / 0 / 32 (von 34) |
| PL | + neue Profile (EZE, Enovos) | – | 0 / 2 / 0 / 0 / 32 (von 34) |
| SI | ohne Karten | 11 / 1 / 12 / 1 / 12 (von 37) | 11 / 1 / 12 / 1 / 12 (von 37) |
| SI | Kern | 11 / 2 / 12 / 1 / 11 (von 37) | 11 / 2 / 12 / 1 / 11 (von 37) |
| SI | + neue Profile (EZE, Enovos) | – | 11 / 2 / 12 / 1 / 11 (von 37) |

### Deutschland regional (Kernprofil 2.17 → 2.18): bestätigt · unverbindlich (≈) · Obergrenze (≤) · veraltet · ohne Preis

| Ort | Modus | Stationen | bestätigt | ≈ | ≤ | veraltet | ohne Preis |
|---|---|---|---|---|---|---|---|
| Nürnberg | ALL | 716 | 540 | 37 | 5 | 36 | 98 |
| Nürnberg | AC | 639 | 483 | 25 | 5 | 35 | 91 |
| Nürnberg | DC | 153 | 86 | 21 | 5 | 2 | 39 |
| Fürth | ALL | 748 | 559 | 33 | 3 | 43 | 110 |
| Fürth | AC | 673 | 500 | 24 | 3 | 42 | 104 |
| Fürth | DC | 153 | 86 | 17 | 3 | 3 | 44 |
| Erlangen | ALL | 442 | 317 | 20 | 2 | 23 | 80 |
| Erlangen | AC | 389 | 278 | 12 | 2 | 23 | 74 |
| Erlangen | DC | 104 | 53 | 12 | 2 | 2 | 35 |
| Forchheim | ALL | 195 | 138 | 3 | 0 | 8 | 46 |
| Forchheim | AC | 172 | 118 | 2 | 0 | 8 | 44 |
| Forchheim | DC | 51 | 26 | 2 | 0 | 0 | 23 |
| Bamberg | ALL | 174 | 106 | 4 | 1 | 11 | 52 |
| Bamberg | AC | 153 | 88 | 3 | 1 | 11 | 50 |
| Bamberg | DC | 45 | 26 | 3 | 1 | 0 | 15 |
| Frensdorf | ALL | 180 | 105 | 5 | 1 | 14 | 55 |
| Frensdorf | AC | 157 | 85 | 4 | 1 | 14 | 53 |
| Frensdorf | DC | 50 | 29 | 3 | 1 | 0 | 17 |
| Schweinfurt | ALL | 171 | 130 | 6 | 0 | 2 | 33 |
| Schweinfurt | AC | 146 | 110 | 2 | 0 | 2 | 32 |
| Schweinfurt | DC | 48 | 28 | 5 | 0 | 0 | 15 |

Die fränkischen Referenzorte sind unverändert (keine EZE-/Qwello-Stationen, keine neuen belegten Tarife) – keine Scheinverbesserung.

### Übersicht (AC+DC kombiniert): bestätigte Preise / Stationen

| Ort | Land | ohne Karten 2.17 | ohne Karten 2.18 | Kernprofil 2.17 | Kernprofil 2.18 | 2.18 + neue Zahlungsprofile |
|---|---|---|---|---|---|---|
| Nürnberg | DE | 520/716 | 520/716 | 540/716 | 540/716 | 540/716 |
| Fürth | DE | 539/748 | 539/748 | 559/748 | 559/748 | 559/748 |
| Erlangen | DE | 306/442 | 306/442 | 317/442 | 317/442 | 317/442 |
| Forchheim | DE | 134/195 | 134/195 | 138/195 | 138/195 | 138/195 |
| Bamberg | DE | 102/174 | 102/174 | 106/174 | 106/174 | 106/174 |
| Frensdorf | DE | 100/180 | 100/180 | 105/180 | 105/180 | 105/180 |
| Schweinfurt | DE | 128/171 | 128/171 | 130/171 | 130/171 | 130/171 |
| Würzburg | DE | 203/272 | 203/272 | 204/272 | 204/272 | 204/272 |
| Regensburg | DE | 73/304 | 97/304 | 79/304 | 103/304 | 103/304 |
| München | DE | 882/1357 | 882/1357 | 889/1357 | 889/1357 | 932/1357 |
| Stuttgart | DE | 786/1382 | 790/1382 | 791/1382 | 795/1382 | 973/1382 |
| Frankfurt am Main | DE | 389/895 | 442/895 | 404/895 | 457/895 | 510/895 |
| Köln | DE | 864/1242 | 898/1242 | 878/1242 | 912/1242 | 945/1242 |
| Düsseldorf | DE | 912/1253 | 924/1253 | 918/1253 | 930/1253 | 930/1253 |
| Berlin | DE | 1862/3034 | 2149/3034 | 1870/3034 | 2157/3034 | 2341/3034 |
| Hamburg | DE | 1417/2180 | 1537/2180 | 1431/2180 | 1551/2180 | 1756/2180 |
| Hannover | DE | 228/1206 | 228/1206 | 242/1206 | 242/1206 | 242/1206 |
| Leipzig | DE | 130/486 | 143/486 | 134/486 | 147/486 | 150/486 |
| Dresden | DE | 248/384 | 248/384 | 249/384 | 249/384 | 249/384 |
| Salzburg | AT | 39/189 | 39/189 | 40/189 | 40/189 | 40/189 |
| Innsbruck | AT | 0/111 | 0/111 | 0/111 | 0/111 | 0/111 |
| Wien | AT | 584/781 | 584/781 | 584/781 | 584/781 | 584/781 |
| Zürich | CH | 12/352 | 12/352 | 12/352 | 12/352 | 12/352 |
| Basel | CH | 101/472 | 120/472 | 101/472 | 120/472 | 120/472 |
| Prag | CZ | 0/123 | 0/123 | 0/123 | 0/123 | 0/123 |
| Pilsen | CZ | 0/14 | 0/14 | 0/14 | 0/14 | 0/14 |
| Breslau | PL | 0/28 | 0/28 | 0/28 | 0/28 | 0/28 |
| Stettin | PL | 0/6 | 0/5 | 0/6 | 0/6 | 0/6 |
| Kopenhagen | DK | 0/264 | 0/264 | 0/264 | 0/264 | 0/264 |
| Padborg | DE | 69/149 | 69/149 | 71/149 | 71/149 | 71/149 |
| Utrecht | NL | 217/5376 | 217/5376 | 217/5376 | 217/5376 | 217/5376 |
| Amsterdam | NL | 246/8332 | 246/8332 | 246/8332 | 246/8332 | 246/8332 |
| Brüssel | BE | 0/169 | 0/167 | 0/169 | 0/167 | 0/167 |
| Antwerpen | BE | 0/149 | 0/149 | 0/149 | 0/149 | 0/149 |
| Luxembourg Ville | LU | 0/82 | 0/82 | 0/82 | 0/82 | 9/82 |
| Straßburg | FR | 41/475 | 65/475 | 42/475 | 66/475 | 66/475 |
| Paris | FR | 1/3219 | 101/3267 | 1/3267 | 96/3219 | 101/3267 |
| Bozen | IT | 8/174 | 8/174 | 8/174 | 8/174 | 8/174 |
| Brixen | IT | 1/71 | 1/71 | 1/71 | 1/71 | 1/71 |
| Udine | IT | 0/49 | 0/49 | 0/49 | 0/49 | 0/49 |
| Mestre | IT | 2/100 | 2/100 | 2/100 | 2/100 | 2/100 |
| Ljubljana | SI | 11/37 | 11/37 | 11/37 | 11/37 | 11/37 |
| Zagreb | HR | 6/30 | 6/30 | 6/30 | 6/30 | 6/30 |


Hinweis: Stationszahlen schwanken zwischen Läufen geringfügig (Live-Abfrage Open Charge Map, z. B. FR 3.694/3.742, BE 318/316); verglichen werden je Ort Anteile und Kategorien.

## Strecken (Kernprofil, DC ≥ 50 kW, 90 % → Ziel, 5 °C, 20.12.2026 08:00)
Gleicher Tag, 2.17 gegen 2.18 (`routes-europe-2.17-heute.json`, `routes-europe-2.18.json`):

| Nürnberg → | km | Preis | Ausgewogen | Zeit | 2.17 → 2.18 |
|---|---|---|---|---|---|
| Hamburg | 606 | 30,45 € | 39,98 € | 39,98 € (424 min) | Zeitplan 34,51 € / 425 min war langsamer als Ausgewogen – korrigiert |
| Berlin (neu) | 437 | 16,28 € | 24,13 € | 24,13 € | gleich |
| Köln (neu) | 405 | 14,45 € | 18,89 € | 17,40 € | Ausgewogen 19,41 → 18,89 € |
| Wien (neu) | 502 | 19,73 € | 21,99 € | 21,99 € | gleich |
| Prag | 300 | 6,28 € | 8,35 € | 12,38 € | gleich |
| Zürich | 435 | 17,08 € | 22,72 € | 17,08 € | gleich (gegenüber 15.12.: 15,28 € – Datenänderung, in 2.17 identisch) |
| Amsterdam | 657 | 30,66 € | 36,02 € | 40,67 € | gleich |
| Straßburg | 332 | 5,95 € | 10,75 € | 8,94 € | gleich |

Alle Strecken machbar, Energiebilanzfehler 0,000 kWh, kein Halt an eingeschränkten Stationen.

## Referenzreise Nürnberg–Venedig, 0 °C (unverändert aus Abnahme 2.17, `tests/artifacts/route217.json`, nicht neu berechnet)
| Route 0 °C | Preisoptimiert | Ausgewogen | Zeitoptimiert | nur bestätigt |
|---|---|---|---|---|
| A Brenner, Kern | 90,11 € · Fahrt 17:03 · Laden 3:33 · gesamt 21:56 · 8 Stopps · +29,6 km | 108,67 € · 21:25 · 7 Stopps · 47 % bestätigt | 103,57 € · 20:58 · 7 Stopps | kein lückenloser Plan |
| A Brenner, Kern + A22 | 86,60 € · gesamt 22:08 · 8 Stopps · +21,1 km | 108,67 € · 21:25 | 100,11 € · 21:01 | kein lückenloser Plan |
| B Tauern, Kern (= mit A22) | 100,44 € · Fahrt 17:26 · Laden 3:23 · gesamt 22:09 · 8 Stopps · +41,8 km | 114,56 € · 21:49 · 6 Stopps · 16 % bestätigt | 124,25 € · 21:14 · 8 Stopps | kein lückenloser Plan |

Ziel-Nachladung 16,2 kWh (bezahlt 18,1), zu Hause 45,0 kWh (bezahlt 50,0). Die 2.18-Planerkorrekturen betreffen nur „Ausgewogen“ an Stationen mit widersprüchlichem Zugang und die Übernahme eines schnelleren Plans durch „Zeitoptimiert“; eine Neuberechnung wurde nicht durchgeführt.

## Offen
Siehe `NEXT.md` (Rechercheaufträge, Nutzerentscheidungen BE-Token, EIPA, Mobilithek, Qwello-Feed, E-Control, Kilowatt Index).
