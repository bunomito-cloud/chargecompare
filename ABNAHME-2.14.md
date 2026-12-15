# Abnahme 2.14 – Energiebilanz, Routenplanung, Datenqualität (15.12.2026)

**Prüfungen:**
- Automatisierte Rechentests: 113 bestanden (darunter 11 neue in `tests/energy214.test.mjs`).
- iPhone-13-**Emulation** (Playwright/Chromium) mit Live-Daten.
- **Eine echte Geräteprüfung steht aus.** Details zum Modell: ENERGIE.md.

## 1. Routenabnahme Nürnberg–Venedig
**Szenario:**
- Hin 08.11.2026 05:30, Start 100 %, Ziel ≥ 50 %.
- Zurück 11.11.2026 08:00, Start 80 %, Ankunft ≥ 20 %.
- Mindest-Akku an jedem Stopp 20 %, DC ≥ 50 kW.

**Annahmen:**
- Kapazität 57,5 kWh (nicht bestätigt) und Grundverbrauch 16 kWh/100 km.
- Temperaturzuschlag +10 % (5 °C) bzw. +15 % (0 °C).
- Ladeverlust DC 6 % / AC 10 %, Vorkonditionierung 1,5 kWh je Stopp.
- Höhenprofil aus AWS Terrain Tiles; Masse 1900 kg, Rekuperation 60 %.

**Profile:**
- Kern: Tesla, EWE Go, N-ERGIE-Stromkundentarif.
- „ohne Karten“: Tesla-App und Bankkarten, ohne Ladekarten.

**Ablauf:** Rechenvarianten 0 °C ohne neue Netzabrufe (`CC.replan`). Skript `tests/route214.mjs`, Rohdaten `tests/artifacts/route214.json`.

**Höhe:**
- Route A: +2489 m / −2798 m, das ergibt netto +5,6 kWh hin und +8,4 kWh zurück.
- Route B: +3968 m / −4278 m, das ergibt netto +9,5 kWh hin und +12,3 kWh zurück.

**Kosten zusätzlich zu den Ladekosten unterwegs:**
- Zielnachladung von 52 % auf 80 %: 16,2 kWh in den Akku bzw. 18,1 kWh bezahlt, zum Preis am Aufenthaltsort.
- Heimnachladung auf 100 %: 45 kWh in den Akku bzw. 50 kWh bezahlt, zum Haushaltspreis.

**Vergleichbare Gesamtkosten** = unterwegs + 18,1 kWh × Zielortpreis + 50 kWh × Hauspreis. Beide Preise sind in den Einstellungen eintragbar; ohne sie zeigt die App keine Scheinsumme.

| Route | Profil | °C | Hin: Stopps · Kosten · Ladezeit | Rück: Stopps · Kosten · Ladezeit | unterwegs gesamt | potenziell günstiger (hin) | Zielnachladung |
|---|---|---|---|---|---|---|---|
| A | Kern | 5 | 3 · 61,21 € · 85 min | 3 · 46,44 € · 73 min | **107,65 €** (229,3 kWh) | 51,34 € | 16,3 kWh (18,1 kWh bezahlt) |
| A | Kern | 0 | 3 · 64,48 € · 99 min | 4 · 49,73 € · 86 min | **114,21 €** (243,5 kWh) | 53,87 € | 16,2 kWh (18,1 kWh bezahlt) |
| A | ohne Karten | 5 | 3 · 55,29 € · 85 min | 3 · 46,44 € · 73 min | **101,73 €** (229,8 kWh) | 51,34 € | 16,3 kWh (18,1 kWh bezahlt) |
| A | ohne Karten | 0 | 3 · 58,13 € · 96 min | 4 · 49,73 € · 86 min | **107,86 €** (244,2 kWh) | 53,87 € | 16,2 kWh (18,1 kWh bezahlt) |
| B | Kern | 5 | 3 · 60,62 € · 97 min | 3 · 58,56 € · 98 min | **119,18 €** (255,1 kWh) | 52,29 € | 16,2 kWh (18,1 kWh bezahlt) |
| B | Kern | 0 | 3 · 54,59 € · 105 min | 3 · 61,65 € · 109 min | **116,24 €** (268,9 kWh) | – | 16,2 kWh (18,1 kWh bezahlt) |
| B | ohne Karten | 5 | 3 · 52,29 € · 94 min | 3 · 50,05 € · 100 min | **102,33 €** (256,5 kWh) | – | 16,2 kWh (18,1 kWh bezahlt) |
| B | ohne Karten | 0 | 3 · 54,59 € · 105 min | 3 · 52,73 € · 114 min | **107,32 €** (269,6 kWh) | – | 16,2 kWh (18,1 kWh bezahlt) |

### Route A (München – Innsbruck – Brennerpass – Bozen), Kernprofil, 5 °C – 702 km, Fahrzeit ohne Pausen 8 h 19 min

**Hin 08.11.2026 05:30, Start 100 %, Ziel ≥ 50 %** – 3 Stopps, 61,21 €, Ladezeit 85 min, Ankunft 52 % – teils bis 100 % geladen – günstiger als zusätzlicher teurer Ladestopp

| km | Lader | Akku an → ab | kWh Akku / bezahlt | €/kWh · Qualität | Kosten | Ladezeit |
|---|---|---|---|---|---|---|
| 219 (+4,7 km) | EWE Go GmbH (DE, 150 kW) | 27 → 95 % | 38,9 / 43,0 | 0,520 · bestätigt | 22,37 € | 36 min |
| 441 (+8,5 km) | Neogy (IT, 95 kW) | 20 → 90 % | 40,1 / 44,3 | 0,550 · bestätigt | 24,36 € | 35 min |
| 661 (+5,5 km) | Tesla (including non-tesla) (IT, 250 kW) T | 20 → 65 % | 25,7 / 29,0 | 0,500 · unverbindlich | 14,48 € | 14 min |

Energie: Fahrt 132,6 kWh (inkl. Höhe 5,6 kWh, Umwege 18,8 km, 17,6 kWh/100 km) = Start 57,5 − Ankunft 29,7 + geladen 104,8 kWh; bezahlt 116,3 kWh (Verlust 7,0, Vorkonditionierung 4,5).

**Zurück 11.11.2026 08:00, Start 80 %, Ankunft ≥ 20 %** – 3 Stopps, 46,44 €, Ladezeit 73 min, Ankunft 22 % – teils bis 100 % geladen – günstiger als zusätzlicher teurer Ladestopp

| km | Lader | Akku an → ab | kWh Akku / bezahlt | €/kWh · Qualität | Kosten | Ladezeit |
|---|---|---|---|---|---|---|
| 184 (+5,7 km) | Tesla (including non-tesla) (IT, 250 kW) T | 20 → 95 % | 42,8 / 47,2 | 0,430 · unverbindlich | 20,29 € | 37 min |
| 387 (+6,5 km) | Tesla (AT, 400 kW) T | 22 → 70 % | 27,4 / 30,7 | 0,440 · unverbindlich | 13,51 € | 16 min |
| 530 (+6,1 km) | Fraunhofer ESK (DE, 160 kW) | 21 → 76 % | 31,5 / 35,1 | 0,353 · bestätigt | 12,64 € | 19 min |

Energie: Fahrt 135,2 kWh (inkl. Höhe 8,4 kWh, Umwege 18,2 km, 17,6 kWh/100 km) = Start 46,0 − Ankunft 12,5 + geladen 101,7 kWh; bezahlt 113,0 kWh (Verlust 6,8, Vorkonditionierung 4,5).

Alternativen: Alternative zu Stopp 1 (±60 km) – Preis unverbindlich: Tesla, Inc. km 176 (+8,1 km) 0,24 €/kWh; Ersatzlader für Stopp 1: Electra km 219 (+4,1 km) 0,69 €/kWh

### Route A (München – Innsbruck – Brennerpass – Bozen), Kernprofil, 0 °C – 702 km, Fahrzeit ohne Pausen 8 h 19 min

**Hin 08.11.2026 05:30, Start 100 %, Ziel ≥ 50 %** – 3 Stopps, 64,48 €, Ladezeit 99 min, Ankunft 52 % – teils bis 100 % geladen – spart einen Ladestopp

| km | Lader | Akku an → ab | kWh Akku / bezahlt | €/kWh · Qualität | Kosten | Ladezeit |
|---|---|---|---|---|---|---|
| 219 (+4,7 km) | EWE Go GmbH (DE, 150 kW) | 24 → 100 % | 43,6 / 48,0 | 0,520 · bestätigt | 24,94 € | 45 min |
| 441 (+8,5 km) | Neogy (IT, 95 kW) | 22 → 95 % | 42,0 / 46,2 | 0,550 · bestätigt | 25,43 € | 40 min |
| 661 (+5,5 km) | Tesla (including non-tesla) (IT, 250 kW) T | 22 → 66 % | 25,0 / 28,2 | 0,500 · unverbindlich | 14,11 € | 14 min |

Energie: Fahrt 138,3 kWh (inkl. Höhe 5,6 kWh, Umwege 18,8 km, 18,4 kWh/100 km) = Start 57,5 − Ankunft 29,8 + geladen 110,6 kWh; bezahlt 122,4 kWh (Verlust 7,3, Vorkonditionierung 4,5).

**Zurück 11.11.2026 08:00, Start 80 %, Ankunft ≥ 20 %** – 4 Stopps, 49,73 €, Ladezeit 86 min, Ankunft 22 % – teils bis 100 % geladen – günstiger als zusätzlicher teurer Ladestopp

| km | Lader | Akku an → ab | kWh Akku / bezahlt | €/kWh · Qualität | Kosten | Ladezeit |
|---|---|---|---|---|---|---|
| 41 (+5,5 km) | Tesla (including non-tesla) (IT, 250 kW) T | 66 → 98 % | 18,3 / 21,0 | 0,300 · unverbindlich | 6,31 € | 27 min |
| 262 (+8,5 km) | Neogy (IT, 95 kW) | 21 → 82 % | 35,1 / 38,9 | 0,550 · bestätigt | 21,41 € | 27 min |
| 410 (+0,3 km) | Tesla (AT, 500 kW) T | 20 → 57 % | 21,5 / 24,5 | 0,360 · unverbindlich | 8,80 € | 11 min |
| 530 (+6,1 km) | Fraunhofer ESK (DE, 160 kW) | 21 → 78 % | 33,0 / 36,7 | 0,353 · bestätigt | 13,21 € | 21 min |

Energie: Fahrt 141,4 kWh (inkl. Höhe 8,4 kWh, Umwege 20,4 km, 18,4 kWh/100 km) = Start 46,0 − Ankunft 12,5 + geladen 107,9 kWh; bezahlt 121,1 kWh (Verlust 7,3, Vorkonditionierung 6,0).

Alternativen: Alternative zu Stopp 1 (±60 km) – Preis unverbindlich: Tesla, Inc. km 176 (+8,1 km) 0,24 €/kWh; Ersatzlader für Stopp 1: Electra km 219 (+4,1 km) 0,69 €/kWh

### Route B (Salzburg – Villach – Udine), Kernprofil, 5 °C – 755 km, Fahrzeit ohne Pausen 8 h 26 min

**Hin 08.11.2026 05:30, Start 100 %, Ziel ≥ 50 %** – 3 Stopps, 60,62 €, Ladezeit 97 min, Ankunft 52 % – teils bis 100 % geladen – spart einen Ladestopp

| km | Lader | Akku an → ab | kWh Akku / bezahlt | €/kWh · Qualität | Kosten | Ladezeit |
|---|---|---|---|---|---|---|
| 218 (+0,5 km) | EWE Go GmbH (DE, 300 kW) | 28 → 95 % | 38,5 / 42,6 | 0,520 · bestätigt | 22,14 € | 36 min |
| 421 (+5,1 km) | Tesla (AT, 250 kW) T | 21 → 82 % | 35,6 / 39,5 | 0,390 · unverbindlich | 15,39 € | 24 min |
| 617 (+6,9 km) | Tesla (IT, 250 kW) T | 20 → 95 % | 42,8 / 47,1 | 0,490 · unverbindlich | 23,08 € | 37 min |

Energie: Fahrt 144,7 kWh (inkl. Höhe 9,5 kWh, Umwege 12,4 km, 17,6 kWh/100 km) = Start 57,5 − Ankunft 29,8 + geladen 116,9 kWh; bezahlt 129,2 kWh (Verlust 7,7, Vorkonditionierung 4,5).

**Zurück 11.11.2026 08:00, Start 80 %, Ankunft ≥ 20 %** – 3 Stopps, 58,56 €, Ladezeit 98 min, Ankunft 22 % – teils bis 100 % geladen – spart einen Ladestopp

| km | Lader | Akku an → ab | kWh Akku / bezahlt | €/kWh · Qualität | Kosten | Ladezeit |
|---|---|---|---|---|---|---|
| 138 (+6,9 km) | Tesla (IT, 250 kW) T | 35 → 98 % | 35,8 / 39,7 | 0,490 · unverbindlich | 19,45 € | 38 min |
| 335 (+5,1 km) | Tesla (AT, 250 kW) T | 20 → 90 % | 40,0 / 44,2 | 0,390 · unverbindlich | 17,23 € | 31 min |
| 537 (+0,5 km) | EWE Go GmbH (DE, 300 kW) | 22 → 88 % | 38,1 / 42,1 | 0,520 · bestätigt | 21,88 € | 29 min |

Energie: Fahrt 147,4 kWh (inkl. Höhe 12,3 kWh, Umwege 12,4 km, 17,6 kWh/100 km) = Start 46,0 − Ankunft 12,5 + geladen 113,9 kWh; bezahlt 126,0 kWh (Verlust 7,6, Vorkonditionierung 4,5).

Alternativen: Alternative zu Stopp 1 (±60 km) – Preis unverbindlich: Tesla, Inc. km 185 (+7,0 km) 0,25 €/kWh; Ersatzlader für Stopp 1 – Preis unverbindlich: Tesla, Inc. km 218 (+1,8 km) 0,36 €/kWh

### Route B (Salzburg – Villach – Udine), Kernprofil, 0 °C – 755 km, Fahrzeit ohne Pausen 8 h 26 min

**Hin 08.11.2026 05:30, Start 100 %, Ziel ≥ 50 %** – 3 Stopps, 54,59 €, Ladezeit 105 min, Ankunft 52 % – teils bis 100 % geladen – spart einen Ladestopp

| km | Lader | Akku an → ab | kWh Akku / bezahlt | €/kWh · Qualität | Kosten | Ladezeit |
|---|---|---|---|---|---|---|
| 235 (+4,2 km) | Tesla, Inc. (DE, 250 kW) T | 20 → 95 % | 43,0 / 47,3 | 0,320 · unverbindlich | 15,15 € | 37 min |
| 421 (+5,1 km) | Tesla (AT, 250 kW) T | 21 → 88 % | 38,1 / 42,1 | 0,390 · unverbindlich | 16,42 € | 28 min |
| 617 (+6,9 km) | Tesla (IT, 250 kW) T | 22 → 97 % | 42,7 / 47,0 | 0,490 · unverbindlich | 23,02 € | 39 min |

Energie: Fahrt 151,5 kWh (inkl. Höhe 9,5 kWh, Umwege 16,1 km, 18,4 kWh/100 km) = Start 57,5 − Ankunft 29,8 + geladen 123,7 kWh; bezahlt 136,4 kWh (Verlust 8,2, Vorkonditionierung 4,5).

**Zurück 11.11.2026 08:00, Start 80 %, Ankunft ≥ 20 %** – 3 Stopps, 61,65 €, Ladezeit 109 min, Ankunft 22 % – teils bis 100 % geladen – spart einen Ladestopp

| km | Lader | Akku an → ab | kWh Akku / bezahlt | €/kWh · Qualität | Kosten | Ladezeit |
|---|---|---|---|---|---|---|
| 138 (+6,9 km) | Tesla (IT, 250 kW) T | 33 → 100 % | 38,4 / 42,4 | 0,490 · unverbindlich | 20,79 € | 43 min |
| 335 (+5,1 km) | Tesla (AT, 250 kW) T | 20 → 92 % | 41,7 / 45,9 | 0,390 · unverbindlich | 17,90 € | 34 min |
| 537 (+0,5 km) | EWE Go GmbH (DE, 300 kW) | 22 → 91 % | 40,0 / 44,2 | 0,520 · bestätigt | 22,96 € | 32 min |

Energie: Fahrt 153,5 kWh (inkl. Höhe 12,3 kWh, Umwege 12,4 km, 18,4 kWh/100 km) = Start 46,0 − Ankunft 12,5 + geladen 120,0 kWh; bezahlt 132,5 kWh (Verlust 7,9, Vorkonditionierung 4,5).

Alternativen: Alternative zu Stopp 1 (±60 km) – Preis unverbindlich: Tesla, Inc. km 185 (+7,0 km) 0,25 €/kWh; Ersatzlader für Stopp 1: AVP E-Mobility km 235 (+2,5 km) 1,13 €/kWh

**Einordnung:**
- Der Plan bevorzugt bestätigte Preise; der Stopp- und Risikoaufschlag wirkt nur bei der Auswahl.
- Deshalb kann das Kernprofil teurer sein als „ohne Karten“: Es nutzt bestätigte Vertragspreise (z. B. EWE Go 0,52 €/kWh) statt unverbindlicher Tesla-Preise (0,32–0,49 €/kWh). Diese sind seit der Sperre des Kilowatt-Index-Abrufs nicht mehr bestätigt.
- Den günstigeren Plan mit unverbindlichen Preisen weist die App getrennt aus („potenziell günstiger“).
- Aus demselben Grund steigen die Kosten nicht in jedem Fall mit sinkender Temperatur.

**Gegenüber 2.12/2.13 (bisher 76 bzw. 80 € für Hin und Rück)** enthalten die neuen Werte:
- Winterverbrauch, Ladeverluste, Vorkonditionierung und Höhenprofil,
- Start 100 % statt 80 %, Ziel 50 % statt 20 %,
- 20 % Mindest-Akku an jedem Stopp.

Die Werte sind deshalb höher und nicht direkt vergleichbar.

## 2. Datenqualität – Kontrollfälle (`tests/kontroll214.mjs`)
- **reev, Sigmundstraße 105:** 0,4501 €/kWh brutto aus Mobilithek/AFIR, Stand 03.09.2026, „Hinweis“ wegen Alter.
  - 0,38 € ist der gerundete **Nettopreis** (0,4501 / 1,19 = 0,378). Die Pipeline rechnet netto gemeldete Preise mit 19 % MwSt. um.
  - **Neu:** AFIR-Preise in DE sind als „inkl. 19 % MwSt. (netto ≈ …)“ gekennzeichnet.
  - Zugang und Gebühren sind in der Quelle nicht gemeldet und werden nicht als gesichert dargestellt.
- **reev, Sigmundstraße 147:** 0,40 €/kWh, korrekt als **veraltet** gekennzeichnet (nicht im Vergleich).
- **Rathaus Frensdorf, Kaulberg 1:** Nur Open Charge Map, Betreiber Shell Recharge Solutions; NewMotion ist der frühere Name.
  - Betrieb: „unbekannt – letzte Meldung von 2017 über 9 Jahre alt“ (Altersregel 2.13.1).
  - EWE Go und N-ERGIE erscheinen nicht als gesicherter Zahlungsweg.
  - Eine Meldung von 2022 liegt in den abrufbaren Daten nicht vor.
- **Shell Sigmundstraße 104:** nur in OSM, korrekt grau.
- **N-ERGIE Rothenburger Straße 453:** Vertragstarif 0,42 €/kWh bestätigt, ad hoc 0,52 €/kWh.
- Beide Zuordnungen bleiben erhalten.

## 3. Messung (Kernprofil, AC+DC, 10 km, `tests/artifacts/coverage211-2.14-kern-all.json`)
Ergebnis: bestätigt / unverbindlich / Obergrenze / veraltet / unbekannt.
- **Identisch mit 2.12.2:** Nürnberg, Fürth, Wien, Innsbruck, Bozen, Udine, Mestre, Zagreb.
- **Zürich:** ±2 Stationen durch neue Quelldaten.
- **Neu gemessen:**
  - Bamberg: 115 Stationen, 79 bestätigt.
  - Frensdorf: 77 Stationen, 42 bestätigt.
  - Schweinfurt: 143 Stationen, 106 bestätigt.
  - Ljubljana: 36 Stationen, 10 bestätigt.
- Keine Regression. Die Preisabdeckung in AT/IT ist unverändert gering: Innsbruck 0/96, Udine 0/41, Mestre 0/71 bestätigt.

## 4. Oberfläche (`tests/ui214.mjs`, `tests/teslaT-e2e.mjs`)
- Graue Stationen sind optional ausblendbar und standardmäßig sichtbar. Die Abdeckung zählt weiterhin alle Stationen.
- Kompakte Preisabdeckung in %.
- Energiebilanz je Fahrt, Rückfahrt und Annahmen in der Routenübersicht.
- Tesla-T-Regression bestanden (Fürth, Bozen; auch ohne nutzbaren Preis).

## Grenzen
- Kapazität, Verbrauch, Verluste, Ladekurve, Masse und Rekuperation sind Annahmen.
- Autobahnseite und Fahrtrichtung an Rastanlagen sind nicht belegt.
- Internationale Preisquellen (Priorität 3) wurden in 2.14 nicht neu recherchiert; die dokumentierten Hindernisse aus 2.9–2.12 gelten weiter.
