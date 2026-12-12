# Prüfprotokoll ChargeCompare 2.1

Erzeugt 12.12.2026, 14:35:42 aus `tests/artifacts/acceptance21.json`.
Live-Daten, Chromium mit iPhone-13-Emulation, frisches Profil mit simuliertem Bestandsprofil (Version 2.0).

**Ergebnis: alle Prüfungen bestanden.**

| Test | Stationen | mit aktuellem Preis | Empfehlungen | Prüfungen |
|---|---|---|---|---|
| migration | – | – | – | 2/2 |
| fuerth-02uhr | 143 | 135 | 3 | 5/5 |
| fuerth-06uhr | 143 | 135 | 3 | 5/5 |
| fuerth-12uhr | 143 | 135 | 4 | 5/5 |
| fuerth-21uhr | 143 | 135 | 3 | 5/5 |
| ort-Erlangen | 108 | 101 | 4 | 4/4 |
| ort-Bamberg | 52 | 51 | 3 | 4/4 |
| ort-Schweinfurt | 59 | 58 | 3 | 4/4 |
| ort-München | 270 | 259 | 4 | 4/4 |
| ort-Weiden | 20 | 19 | 3 | 4/4 |
| ort-Innsbruck | 13 | 2 | 2 | 4/4 |
| ort-Bozen | 21 | 1 | 1 | 4/4 |
| ac-90431 | 408 | 375 | 3 | 5/5 |
| strecke-Nbg-Muc | 375 | 355 | 3 | 5/5 |
| strecke-Nbg-Venedig | 641 | 465 | 5 | 7/7 |
| zahlung-nur-tesla | 641 | 36 | 4 | 1/1 |
| ausfall-afir | 20 | 2 | 2 | 2/2 |
| datenerhalt | – | – | – | 2/2 |

## Einzelprüfungen

### migration
- OK Sicherheitsreserve nach Update 20 % (erwartet 20)
- OK vorhandener OCM-Schlüssel erhalten

### fuerth-02uhr
`143 Stationen · 135 mit aktuellem Preis · 3 Empfehlungen · berechnet 14:24`

- OK Supercharger Fürth Seeackerstraße gefunden
- OK Fahrertarif 0.24 €/kWh (BESTÄTIGT, Kilowatt Index)
- OK Rangpreis ist der Fahrertarif, nicht der Fremdfahrzeugpreis
- OK Fremdfahrzeugpreis 0.34 getrennt
- OK Günstigste Empfehlung = Minimum der Gesamtkosten (10.03 €)

Empfehlungen:
- **Günstigste Option**: Tesla, Inc., Seeackerstraße 33, 90765 Fürth · 0,24 €/kWh (Tesla-Fahrertarif, BESTÄTIGT, Quelle Kilowatt Index) · 10,03 € für 40 kWh · Mehrweg 11,2 km
- **Fremdanbieter ohne App/Registrierung**: ALDI SE & Co. KG Adelsdorf, Kurt-Schumacher-Straße 2, 90522 Oberasbach · 0,44 €/kWh (Ad-hoc-Preis (ohne Vertrag), HINWEIS, Quelle Mobilithek AFIR (via Ladekrone)) · 18,86 € für 40 kWh · Mehrweg 17,9 km
- **Ersatzlader**: ALDI SE & Co. KG Adelsdorf, Karolinenstraße 90, 90763 Fürth · 0,47 €/kWh (Ad-hoc-Preis (ohne Vertrag), HINWEIS, Quelle Mobilithek AFIR (via Ladekrone)) · 19,67 € für 40 kWh · Mehrweg 11,6 km

Quellen: OK Mobilithek AFIR (via Ladekrone): 1350 Stationen, Stand 12.12.2026, 09:58:50 · OK NDW Open Data (NL): 0 DC-Stationen, Stand 12.12.2026, 14:16:34 · OK Open Charge Map: 23 Stationen (Live-Abfrage 14:24:27) · OK Kilowatt Index (Tesla-Preise): 5 Supercharger mit Fahrertarif (5 zugeordnet), Stand 12.12.2026, 14:16:38

Supercharger: Tesla, Inc. (Seeackerstraße 33, 90765 Fürth): Fahrertarif 0,24 BESTÄTIGT, Fremdfahrzeuge 0,34; Tesla, Inc. (Wetterkreuz 7, 91058 Erlangen): Fahrertarif 0,39 BESTÄTIGT, Fremdfahrzeuge 0,54

### fuerth-06uhr
`143 Stationen · 135 mit aktuellem Preis · 3 Empfehlungen · berechnet 14:24`

- OK Supercharger Fürth Seeackerstraße gefunden
- OK Fahrertarif 0.29 €/kWh (BESTÄTIGT, Kilowatt Index)
- OK Rangpreis ist der Fahrertarif, nicht der Fremdfahrzeugpreis
- OK Fremdfahrzeugpreis 0.4 getrennt
- OK Günstigste Empfehlung = Minimum der Gesamtkosten (12.12 €)

Empfehlungen:
- **Günstigste Option**: Tesla, Inc., Seeackerstraße 33, 90765 Fürth · 0,29 €/kWh (Tesla-Fahrertarif, BESTÄTIGT, Quelle Kilowatt Index) · 12,12 € für 40 kWh · Mehrweg 11,2 km
- **Fremdanbieter ohne App/Registrierung**: ALDI SE & Co. KG Adelsdorf, Kurt-Schumacher-Straße 2, 90522 Oberasbach · 0,44 €/kWh (Ad-hoc-Preis (ohne Vertrag), HINWEIS, Quelle Mobilithek AFIR (via Ladekrone)) · 18,86 € für 40 kWh · Mehrweg 17,9 km
- **Ersatzlader**: ALDI SE & Co. KG Adelsdorf, Karolinenstraße 90, 90763 Fürth · 0,47 €/kWh (Ad-hoc-Preis (ohne Vertrag), HINWEIS, Quelle Mobilithek AFIR (via Ladekrone)) · 19,67 € für 40 kWh · Mehrweg 11,6 km

Quellen: OK Mobilithek AFIR (via Ladekrone): 1350 Stationen, Stand 12.12.2026, 09:58:50 · OK NDW Open Data (NL): 0 DC-Stationen, Stand 12.12.2026, 14:16:34 · OK Open Charge Map: 23 Stationen (Live-Abfrage 14:24:33) · OK Kilowatt Index (Tesla-Preise): 5 Supercharger mit Fahrertarif (5 zugeordnet), Stand 12.12.2026, 14:16:38

Supercharger: Tesla, Inc. (Seeackerstraße 33, 90765 Fürth): Fahrertarif 0,29 BESTÄTIGT, Fremdfahrzeuge 0,40; Tesla, Inc. (Wetterkreuz 7, 91058 Erlangen): Fahrertarif 0,39 BESTÄTIGT, Fremdfahrzeuge 0,54

### fuerth-12uhr
`143 Stationen · 135 mit aktuellem Preis · 4 Empfehlungen · berechnet 14:24`

- OK Supercharger Fürth Seeackerstraße gefunden
- OK Fahrertarif 0.46 €/kWh (BESTÄTIGT, Kilowatt Index)
- OK Rangpreis ist der Fahrertarif, nicht der Fremdfahrzeugpreis
- OK Fremdfahrzeugpreis 0.65 getrennt
- OK Günstigste Empfehlung = Minimum der Gesamtkosten (17.43 €)

Empfehlungen:
- **Günstigste Option**: Tesla, Inc., Wetterkreuz 7, 91058 Erlangen · 0,39 €/kWh (Tesla-Fahrertarif, BESTÄTIGT, Quelle Kilowatt Index) · 17,43 € für 40 kWh · Mehrweg 29,3 km
- **Bequemste Option**: Tesla, Inc., Seeackerstraße 33, 90765 Fürth · 0,46 €/kWh (Tesla-Fahrertarif, BESTÄTIGT, Quelle Kilowatt Index) · 19,22 € für 40 kWh · Mehrweg 11,2 km
- **Fremdanbieter ohne App/Registrierung**: ALDI SE & Co. KG Adelsdorf, Kurt-Schumacher-Straße 2, 90522 Oberasbach · 0,44 €/kWh (Ad-hoc-Preis (ohne Vertrag), HINWEIS, Quelle Mobilithek AFIR (via Ladekrone)) · 18,86 € für 40 kWh · Mehrweg 17,9 km
- **Ersatzlader**: ALDI SE & Co. KG Adelsdorf, Cumianastraße 5, 91058 Erlangen · 0,44 €/kWh (Ad-hoc-Preis (ohne Vertrag), HINWEIS, Quelle Mobilithek AFIR (via Ladekrone)) · 20,05 € für 40 kWh · Mehrweg 34,8 km

Quellen: OK Mobilithek AFIR (via Ladekrone): 1350 Stationen, Stand 12.12.2026, 09:58:50 · OK NDW Open Data (NL): 0 DC-Stationen, Stand 12.12.2026, 14:16:34 · OK Open Charge Map: 23 Stationen (Live-Abfrage 14:24:38) · OK Kilowatt Index (Tesla-Preise): 5 Supercharger mit Fahrertarif (5 zugeordnet), Stand 12.12.2026, 14:16:38

Supercharger: Tesla, Inc. (Seeackerstraße 33, 90765 Fürth): Fahrertarif 0,46 BESTÄTIGT, Fremdfahrzeuge 0,65; Tesla, Inc. (Wetterkreuz 7, 91058 Erlangen): Fahrertarif 0,39 BESTÄTIGT, Fremdfahrzeuge 0,54

### fuerth-21uhr
`143 Stationen · 135 mit aktuellem Preis · 3 Empfehlungen · berechnet 14:24`

- OK Supercharger Fürth Seeackerstraße gefunden
- OK Fahrertarif 0.41 €/kWh (BESTÄTIGT, Kilowatt Index)
- OK Rangpreis ist der Fahrertarif, nicht der Fremdfahrzeugpreis
- OK Fremdfahrzeugpreis 0.58 getrennt
- OK Günstigste Empfehlung = Minimum der Gesamtkosten (17.13 €)

Empfehlungen:
- **Günstigste Option**: Tesla, Inc., Seeackerstraße 33, 90765 Fürth · 0,41 €/kWh (Tesla-Fahrertarif, BESTÄTIGT, Quelle Kilowatt Index) · 17,13 € für 40 kWh · Mehrweg 11,2 km
- **Fremdanbieter ohne App/Registrierung**: ALDI SE & Co. KG Adelsdorf, Kurt-Schumacher-Straße 2, 90522 Oberasbach · 0,44 €/kWh (Ad-hoc-Preis (ohne Vertrag), HINWEIS, Quelle Mobilithek AFIR (via Ladekrone)) · 18,86 € für 40 kWh · Mehrweg 17,9 km
- **Ersatzlader**: ALDI SE & Co. KG Adelsdorf, Karolinenstraße 90, 90763 Fürth · 0,47 €/kWh (Ad-hoc-Preis (ohne Vertrag), HINWEIS, Quelle Mobilithek AFIR (via Ladekrone)) · 19,67 € für 40 kWh · Mehrweg 11,6 km

Quellen: OK Mobilithek AFIR (via Ladekrone): 1350 Stationen, Stand 12.12.2026, 09:58:50 · OK NDW Open Data (NL): 0 DC-Stationen, Stand 12.12.2026, 14:16:34 · OK Open Charge Map: 23 Stationen (Live-Abfrage 14:24:42) · OK Kilowatt Index (Tesla-Preise): 5 Supercharger mit Fahrertarif (5 zugeordnet), Stand 12.12.2026, 14:16:38

Supercharger: Tesla, Inc. (Seeackerstraße 33, 90765 Fürth): Fahrertarif 0,41 BESTÄTIGT, Fremdfahrzeuge 0,58; Tesla, Inc. (Wetterkreuz 7, 91058 Erlangen): Fahrertarif 0,39 BESTÄTIGT, Fremdfahrzeuge 0,54

### ort-Erlangen
`108 Stationen · 101 mit aktuellem Preis · 4 Empfehlungen · berechnet 14:24`

- OK keine „bequemste“ Option nötig (günstigste ist zugleich schnell genug oder nichts im Komfortrahmen)
- OK Empfehlungen nur mit aktuellen Preisen
- OK Tesla-Empfehlungen nur mit Fahrertarif
- OK Preise auf der Karte: {"cheap":2,"mid":0,"dear":0,"rec":4,"old":0,"unkDots":2,"clusters":11}

Empfehlungen:
- **Günstigste Option**: Tesla, Inc., Wetterkreuz 7, 91058 Erlangen · 0,39 €/kWh (Tesla-Fahrertarif, BESTÄTIGT, Quelle Kilowatt Index) · 16,65 € für 40 kWh · Mehrweg 16,9 km
- **Später günstiger**: Tesla, Inc., Seeackerstraße 33, 90765 Fürth · 0,46 €/kWh (Tesla-Fahrertarif, BESTÄTIGT, Quelle Kilowatt Index) · 20,17 € für 40 kWh · Mehrweg 24,1 km
- **Fremdanbieter ohne App/Registrierung**: ALDI SE & Co. KG Adelsdorf, Cumianastraße 5, 91058 Erlangen · 0,44 €/kWh (Ad-hoc-Preis (ohne Vertrag), HINWEIS, Quelle Mobilithek AFIR (via Ladekrone)) · 18,13 € für 40 kWh · Mehrweg 7,5 km
- **Ersatzlader**: TotalEnergies, Reutleser Weg 15, 91058 Erlangen · 0,65 €/kWh (Ad-hoc-Preis (ohne Vertrag), BESTÄTIGT, Quelle Mobilithek AFIR (via Ladekrone)) · 28,01 € für 40 kWh · Mehrweg 17,5 km

Quellen: OK Mobilithek AFIR (via Ladekrone): 1350 Stationen, Stand 12.12.2026, 09:58:50 · OK NDW Open Data (NL): 0 DC-Stationen, Stand 12.12.2026, 14:16:34 · OK Open Charge Map: 15 Stationen (Live-Abfrage 14:24:47) · OK Kilowatt Index (Tesla-Preise): 5 Supercharger mit Fahrertarif (5 zugeordnet), Stand 12.12.2026, 14:16:38

Karte: {"cheap":2,"mid":0,"dear":0,"rec":4,"old":0,"unkDots":2,"clusters":11}

Supercharger: Tesla, Inc. (Seeackerstraße 33, 90765 Fürth): Fahrertarif 0,46 BESTÄTIGT, Fremdfahrzeuge 0,65; Tesla, Inc. (Wetterkreuz 7, 91058 Erlangen): Fahrertarif 0,39 BESTÄTIGT, Fremdfahrzeuge 0,54; Tesla, Inc. (Willy-Brandt-Allee 1, 91301 Forchheim): Fahrertarif 0,45 BESTÄTIGT, Fremdfahrzeuge 0,61

### ort-Bamberg
`52 Stationen · 51 mit aktuellem Preis · 3 Empfehlungen · berechnet 14:24`

- OK keine „bequemste“ Option nötig (günstigste ist zugleich schnell genug oder nichts im Komfortrahmen)
- OK Empfehlungen nur mit aktuellen Preisen
- OK Tesla-Empfehlungen nur mit Fahrertarif
- OK Preise auf der Karte: {"cheap":1,"mid":0,"dear":0,"rec":3,"old":0,"unkDots":0,"clusters":5}

Empfehlungen:
- **Günstigste Option**: ALDI SE & Co. KG Adelsdorf, Münchner Ring 11, 96050 Bamberg · 0,47 €/kWh (Ad-hoc-Preis (ohne Vertrag), HINWEIS, Quelle Mobilithek AFIR (via Ladekrone)) · 19,30 € für 40 kWh · Mehrweg 6,7 km
- **Fremdanbieter ohne App/Registrierung**: Gemeinde Gundelsheim, Hauptstr. 7, 96163 Gundelsheim · 0,52 €/kWh (Ad-hoc-Preis (ohne Vertrag), BESTÄTIGT, Quelle Mobilithek AFIR (via Ladekrone)) · 22,55 € für 40 kWh · Mehrweg 19,1 km
- **Ersatzlader**: Lidl, Laubanger 14a, 96052 Bamberg · 0,55 €/kWh (Ad-hoc-Preis (ohne Vertrag), BESTÄTIGT, Quelle Mobilithek AFIR (via Ladekrone)) · 22,82 € für 40 kWh · Mehrweg 9,3 km

Quellen: OK Mobilithek AFIR (via Ladekrone): 458 Stationen, Stand 12.12.2026, 09:58:50 · OK NDW Open Data (NL): 0 DC-Stationen, Stand 12.12.2026, 14:16:34 · OK Open Charge Map: 7 Stationen (Live-Abfrage 14:24:51) · OK Kilowatt Index (Tesla-Preise): 2 Supercharger mit Fahrertarif (2 zugeordnet), Stand 12.12.2026, 14:16:38

Karte: {"cheap":1,"mid":0,"dear":0,"rec":3,"old":0,"unkDots":0,"clusters":5}

### ort-Schweinfurt
`59 Stationen · 58 mit aktuellem Preis · 3 Empfehlungen · berechnet 14:24`

- OK keine „bequemste“ Option nötig (günstigste ist zugleich schnell genug oder nichts im Komfortrahmen)
- OK Empfehlungen nur mit aktuellen Preisen
- OK Tesla-Empfehlungen nur mit Fahrertarif
- OK Preise auf der Karte: {"cheap":3,"mid":0,"dear":1,"rec":3,"old":0,"unkDots":0,"clusters":4}

Empfehlungen:
- **Günstigste Option**: Tesla, Inc., Straßburgstraße 3, 97424 Kreisfreie Stadt Schweinfurt · 0,39 €/kWh (Tesla-Fahrertarif, BESTÄTIGT, Quelle Kilowatt Index) · 16,15 € für 40 kWh · Mehrweg 8,8 km
- **Fremdanbieter ohne App/Registrierung**: Comfortcharge GmbH, Sven-Wingquist-Straße 2, 97424 Schweinfurt · 0,47 €/kWh (Ad-hoc-Preis (ohne Vertrag), BESTÄTIGT, Quelle Mobilithek AFIR (via Ladekrone)) · 19,21 € für 40 kWh · Mehrweg 5,5 km
- **Ersatzlader**: ALDI SE & Co. KG Helmstadt, Schweinfurter Straße 122, 97464 Niederwerrn · 0,47 €/kWh (Ad-hoc-Preis (ohne Vertrag), HINWEIS, Quelle Mobilithek AFIR (via Ladekrone)) · 19,50 € für 40 kWh · Mehrweg 9,3 km

Quellen: OK Mobilithek AFIR (via Ladekrone): 501 Stationen, Stand 12.12.2026, 09:58:50 · OK NDW Open Data (NL): 0 DC-Stationen, Stand 12.12.2026, 14:16:34 · OK Open Charge Map: 10 Stationen (Live-Abfrage 14:24:56) · OK Kilowatt Index (Tesla-Preise): 4 Supercharger mit Fahrertarif (4 zugeordnet), Stand 12.12.2026, 14:16:38

Karte: {"cheap":3,"mid":0,"dear":1,"rec":3,"old":0,"unkDots":0,"clusters":4}

Supercharger: Tesla, Inc. (Straßburgstraße 3, 97424 Kreisfreie Stadt Schweinfurt): Fahrertarif 0,39 BESTÄTIGT, Fremdfahrzeuge 0,54

### ort-München
`270 Stationen · 259 mit aktuellem Preis · 4 Empfehlungen · berechnet 14:25`

- OK keine „bequemste“ Option nötig (günstigste ist zugleich schnell genug oder nichts im Komfortrahmen)
- OK Empfehlungen nur mit aktuellen Preisen
- OK Tesla-Empfehlungen nur mit Fahrertarif
- OK Preise auf der Karte: {"cheap":2,"mid":0,"dear":1,"rec":4,"old":0,"unkDots":0,"clusters":22}

Empfehlungen:
- **Günstigste Option**: Fraunhofer ESK, Hansastraße 27, 80686 München · 0,35 €/kWh (Ad-hoc-Preis (ohne Vertrag), BESTÄTIGT, Quelle Mobilithek AFIR (via Ladekrone)) · 14,89 € für 40 kWh · Mehrweg 9,2 km
- **Später günstiger**: Tesla, Inc., Flößergasse 6f, 81369 München · 0,43 €/kWh (Tesla-Fahrertarif, BESTÄTIGT, Quelle Kilowatt Index) · 17,90 € für 40 kWh · Mehrweg 10,2 km
- **Fremdanbieter ohne App/Registrierung**: BMW Group Corporate Charging, Petuelring 130, 80788 München · 0,44 €/kWh (Ad-hoc-Preis (ohne Vertrag), HINWEIS, Quelle Mobilithek AFIR (via Ladekrone)) · 18,53 € für 40 kWh · Mehrweg 13,2 km
- **Ersatzlader**: Tesla, Inc., Pasinger Bahnhofsplatz 5, 81241 Munich · 0,39 €/kWh (Tesla-Fahrertarif, BESTÄTIGT, Quelle Kilowatt Index) · 16,74 € für 40 kWh · Mehrweg 18,3 km

Quellen: OK Mobilithek AFIR (via Ladekrone): 2837 Stationen, Stand 12.12.2026, 09:58:50 · OK NDW Open Data (NL): 0 DC-Stationen, Stand 12.12.2026, 14:16:34 · OK Open Charge Map: 50 Stationen (Live-Abfrage 14:25:02) · OK Kilowatt Index (Tesla-Preise): 14 Supercharger mit Fahrertarif (14 zugeordnet), Stand 12.12.2026, 14:16:38

Karte: {"cheap":2,"mid":0,"dear":1,"rec":4,"old":0,"unkDots":0,"clusters":22}

Supercharger: Tesla, Inc. (Pasinger Bahnhofsplatz 5, 81241 Munich): Fahrertarif 0,39 BESTÄTIGT, Fremdfahrzeuge 0,52; Tesla, Inc. (Ludwig-Koch-Straße 3, 81249 München): Fahrertarif 0,44 BESTÄTIGT, Fremdfahrzeuge 0,60; Tesla, Inc. (Hanauer Str 68, 80993 München): Fahrertarif 0,45 BESTÄTIGT, Fremdfahrzeuge 0,61; Tesla, Inc. (Zusestraße 7, 85649 Brunnthal): Fahrertarif 0,47 BESTÄTIGT, Fremdfahrzeuge 0,66; Tesla, Inc. (Am Ausbesserungswerk 8, 80939 München): Fahrertarif 0,37 BESTÄTIGT, Fremdfahrzeuge 0,49; Tesla, Inc. (Willy-Brandt-Platz 5, 81829 München): Fahrertarif 0,47 BESTÄTIGT, Fremdfahrzeuge 0,63; Tesla, Inc. (Flößergasse 6f, 81369 München): Fahrertarif 0,43 BESTÄTIGT, Fremdfahrzeuge 0,60; Tesla, Inc. (Gyßlingstraße 15, 80805 München): Fahrertarif 0,46 BESTÄTIGT, Fremdfahrzeuge 0,69

### ort-Weiden
`20 Stationen · 19 mit aktuellem Preis · 3 Empfehlungen · berechnet 14:25`

- OK keine „bequemste“ Option nötig (günstigste ist zugleich schnell genug oder nichts im Komfortrahmen)
- OK Empfehlungen nur mit aktuellen Preisen
- OK Tesla-Empfehlungen nur mit Fahrertarif
- OK Preise auf der Karte: {"cheap":0,"mid":1,"dear":0,"rec":3,"old":0,"unkDots":1,"clusters":3}

Empfehlungen:
- **Günstigste Option**: Tesla, Inc., Am Gewerbepark 2, 92670 Windischeschenbach · 0,39 €/kWh (Tesla-Fahrertarif, BESTÄTIGT, Quelle Kilowatt Index) · 17,86 € für 40 kWh · Mehrweg 36,2 km
- **Fremdanbieter ohne App/Registrierung**: ALDI SE & Co. KG Regenstauf, Neustädter Straße 47, 92637 Weiden · 0,44 €/kWh (Ad-hoc-Preis (ohne Vertrag), HINWEIS, Quelle Mobilithek AFIR (via Ladekrone)) · 18,03 € für 40 kWh · Mehrweg 6,1 km
- **Ersatzlader**: Allego, Am Gewerbepark 2A, 92670 Windischeschenbach · 0,76 €/kWh (Ad-hoc-Preis (ohne Vertrag), BESTÄTIGT, Quelle Mobilithek AFIR (via Ladekrone)) · 34,86 € für 40 kWh · Mehrweg 36,1 km

Quellen: OK Mobilithek AFIR (via Ladekrone): 267 Stationen, Stand 12.12.2026, 09:58:50 · OK NDW Open Data (NL): 0 DC-Stationen, Stand 12.12.2026, 14:16:34 · OK Open Charge Map: 6 Stationen (Live-Abfrage 14:25:08) · OK Kilowatt Index (Tesla-Preise): 2 Supercharger mit Fahrertarif (2 zugeordnet), Stand 12.12.2026, 14:16:38

Karte: {"cheap":0,"mid":1,"dear":0,"rec":3,"old":0,"unkDots":1,"clusters":3}

Supercharger: Tesla, Inc. (Am Gewerbepark 2, 92670 Windischeschenbach): Fahrertarif 0,39 BESTÄTIGT, Fremdfahrzeuge 0,53

### ort-Innsbruck
`13 Stationen · 2 mit aktuellem Preis · 2 Empfehlungen · berechnet 14:25`

- OK keine „bequemste“ Option nötig (günstigste ist zugleich schnell genug oder nichts im Komfortrahmen)
- OK Empfehlungen nur mit aktuellen Preisen
- OK Tesla-Empfehlungen nur mit Fahrertarif
- OK Preise auf der Karte: {"cheap":0,"mid":0,"dear":0,"rec":2,"old":0,"unkDots":1,"clusters":3}

Empfehlungen:
- **Günstigste Option**: Tesla (including non-tesla), 16 Bernhard-Höfel-Straße, 6020 Innsbruck · 0,44 €/kWh (Tesla-Fahrertarif, BESTÄTIGT, Quelle Kilowatt Index) · 18,17 € für 40 kWh · Mehrweg 8,1 km
- **Später günstiger**: Tesla (including non-tesla), Schlöglstraße, 6060 Stadt Hall in Tirol · 0,44 €/kWh (Tesla-Fahrertarif, BESTÄTIGT, Quelle Kilowatt Index) · 18,84 € für 40 kWh · Mehrweg 17,6 km

Quellen: OK Mobilithek AFIR (via Ladekrone): 171 Stationen, Stand 12.12.2026, 09:58:50 · OK NDW Open Data (NL): 0 DC-Stationen, Stand 12.12.2026, 14:16:34 · OK Open Charge Map: 16 Stationen (Live-Abfrage 14:25:10) · OK Kilowatt Index (Tesla-Preise): 3 Supercharger mit Fahrertarif (2 zugeordnet), Stand 12.12.2026, 14:16:38

Karte: {"cheap":0,"mid":0,"dear":0,"rec":2,"old":0,"unkDots":1,"clusters":3}

Supercharger: Innsbruck Supercharger (16 Bernhard-Höfel-Straße, 6020 Innsbruck): Fahrertarif 0,44 BESTÄTIGT, Fremdfahrzeuge 0,59; SuC Hall in Tirol (Schlöglstraße, 6060 Stadt Hall in Tirol): Fahrertarif 0,44 BESTÄTIGT, Fremdfahrzeuge 0,61

### ort-Bozen
`21 Stationen · 1 mit aktuellem Preis · 1 Empfehlungen · berechnet 14:25`

- OK keine „bequemste“ Option nötig (günstigste ist zugleich schnell genug oder nichts im Komfortrahmen)
- OK Empfehlungen nur mit aktuellen Preisen
- OK Tesla-Empfehlungen nur mit Fahrertarif
- OK Preise auf der Karte: {"cheap":0,"mid":0,"dear":0,"rec":1,"old":0,"unkDots":5,"clusters":1}

Empfehlungen:
- **Günstigste Option**: Tesla (including non-tesla), Via Galileo Galilei - Galileo-Galilei-Straße, 39100 BolBolzano  · 0,47 €/kWh (Tesla-Fahrertarif, BESTÄTIGT, Quelle Kilowatt Index) · 19,30 € für 40 kWh · Mehrweg 6,6 km

Quellen: OK Mobilithek AFIR (via Ladekrone): 0 Stationen, Stand 12.12.2026, 09:58:50 · OK NDW Open Data (NL): 0 DC-Stationen, Stand 12.12.2026, 14:16:34 · OK Open Charge Map: 21 Stationen (Live-Abfrage 14:25:14) · OK Kilowatt Index (Tesla-Preise): 1 Supercharger mit Fahrertarif (1 zugeordnet), Stand 12.12.2026, 14:16:38

Karte: {"cheap":0,"mid":0,"dear":0,"rec":1,"old":0,"unkDots":5,"clusters":1}

Supercharger: Supercharger Tesla Bolzano (Via Galileo Galilei - Galileo-Galilei-Straße, 39100 BolBolzano ): Fahrertarif 0,47 BESTÄTIGT, Fremdfahrzeuge 0,66

### ac-90431
`408 Stationen · 375 mit aktuellem Preis · 3 Empfehlungen · berechnet 14:25`

- OK Suchübersicht: „· 5 km · AC (Fahrzeug max. 11 kW)“
- OK Urteil nennt AC
- OK alle 408 Ergebnisse AC
- OK Kosten mit AC-Ladeleistung (max. 11 kW) gerechnet
- OK nach Wechsel automatisch neu berechnet: „· 5 km · DC ≥ 50 kW“, 58 DC-Stationen

Empfehlungen:
- **Günstigste Option**: GETEC mobility solutions GmbH, Kurt-Triest-Straße 5, 90441 Nürnberg · 0,32 €/kWh (Ad-hoc-Preis (ohne Vertrag), BESTÄTIGT, Quelle Mobilithek AFIR (via Ladekrone)) · 13,12 € für 40 kWh · Mehrweg 6,2 km
- **Fremdanbieter ohne App/Registrierung**: Techem Energy Services GmbH, Eilgutstraße 2, 90443 Nürnberg · 0,42 €/kWh (Ad-hoc-Preis (ohne Vertrag), BESTÄTIGT, Quelle Mobilithek AFIR (via Ladekrone)) · 17,35 € für 40 kWh · Mehrweg 10,4 km
- **Ersatzlader**: Hectronic, Lorenzer Straße 2, 90402 Nürnberg · 0,42 €/kWh (Ad-hoc-Preis (ohne Vertrag), BESTÄTIGT, Quelle Mobilithek AFIR (via Ladekrone)) · 17,46 € für 40 kWh · Mehrweg 12,1 km

Quellen: OK Mobilithek AFIR (via Ladekrone): 959 Stationen, Stand 12.12.2026, 09:58:50 · OK NDW Open Data (NL): 0 DC-Stationen, Stand 12.12.2026, 14:16:34 · OK Open Charge Map: 90 Stationen (Live-Abfrage 14:25:20) · OK Kilowatt Index (Tesla-Preise): 3 Supercharger mit Fahrertarif (3 zugeordnet), Stand 12.12.2026, 14:16:38

### strecke-Nbg-Muc
`375 Stationen · 355 mit aktuellem Preis · 3 Empfehlungen · berechnet 14:25`

- OK Ladeplan mit 1 Stopp(s)
- OK Stopp km 56: Ankunft 19 % ≥ 10 % (erreichbar), Preis zur Ankunft 06:36
- OK Alternative zu Stopp 1 (±60 km): erreichbar mit 28 %
- OK Ersatzlader für Stopp 1: erreichbar mit 19 %
- OK Reserve-Einstellung 20 %

Empfehlungen:
- **Strategischer Ladestopp**: Tesla, Inc., Kraftsbucher Str 10, 91171 Greding · 0,39 €/kWh (Tesla-Fahrertarif, BESTÄTIGT, Quelle Kilowatt Index) · 7,75 € für 20 kWh · Mehrweg 1,3 km · km 56
- **Alternative zu Stopp 1 (±60 km)**: Tesla, Inc., Wendelsteiner Str. 3, 90537 Feucht · 0,27 €/kWh (Tesla-Fahrertarif, BESTÄTIGT, Quelle Kilowatt Index) · 11,40 € für 40 kWh · Mehrweg 13,9 km · km 18
- **Ersatzlader für Stopp 1**: EWE Go GmbH, An der Autobahn 4, 91171 Greding · 0,85 €/kWh (Ad-hoc-Preis (ohne Vertrag), HINWEIS, Quelle Mobilithek AFIR (via Ladekrone)) · 34,08 € für 40 kWh · Mehrweg 0,6 km · km 56

Quellen: OK Mobilithek AFIR (via Ladekrone): 4602 Stationen, Stand 12.12.2026, 09:58:50 · OK NDW Open Data (NL): 0 DC-Stationen, Stand 12.12.2026, 14:16:34 · OK Open Charge Map: 55 Stationen (Live-Abfrage 14:25:33) · OK Kilowatt Index (Tesla-Preise): 23 Supercharger mit Fahrertarif (23 zugeordnet), Stand 12.12.2026, 14:16:38

### strecke-Nbg-Venedig
`641 Stationen · 465 mit aktuellem Preis · 5 Empfehlungen · berechnet 14:25`

- OK Ladeplan km 152 Ad-hoc-Preis (ohne Vertrag) 0.26 | km 328 Tesla-Fahrertarif 0.39 | km 533 Tesla-Fahrertarif 0.43
- OK Stopp km 152 erreichbar (36 %)
- OK Stopp km 328 erreichbar (37 %)
- OK Stopp km 533 erreichbar (30 %)
- OK Alternative zu Stopp 1 (±60 km): erreichbar mit 45 %
- OK Ersatzlader für Stopp 1: erreichbar mit 37 %
- OK Supercharger entlang der Route mit Fahrertarif: 36/36

Empfehlungen:
- **Ladestopp 1 von 3**: Fraunhofer-München (ZV), Lichtenbergstraße 11, 85748 Garching bei München · 0,26 €/kWh (Ad-hoc-Preis (ohne Vertrag), BESTÄTIGT, Quelle Mobilithek AFIR (via Ladekrone)) · 8,52 € für 31 kWh · Mehrweg 14,7 km · km 152
- **Ladestopp 2 von 3**: Tesla (including non-tesla), Schlöglstraße, 6060 Stadt Hall in Tirol · 0,39 €/kWh (Tesla-Fahrertarif, BESTÄTIGT, Quelle Kilowatt Index) · 11,97 € für 31 kWh · Mehrweg 17 km · km 328
- **Ladestopp 3 von 3**: Tesla (including non-tesla), Hotel nerocubo, Rovereto · 0,43 €/kWh (Tesla-Fahrertarif, BESTÄTIGT, Quelle Kilowatt Index) · 10,82 € für 25 kWh · Mehrweg 5,7 km · km 533
- **Alternative zu Stopp 1 (±60 km)**: Tesla, Inc., Siebenecken 1, 85276 Pfaffenhofen an der Ilm · 0,30 €/kWh (Tesla-Fahrertarif, BESTÄTIGT, Quelle Kilowatt Index) · 12,40 € für 40 kWh · Mehrweg 8,3 km · km 123
- **Ersatzlader für Stopp 1**: Charge Construct GmbH, Blütenstraße 20, 85748 Garching bei München · 0,94 €/kWh (Ad-hoc-Preis (ohne Vertrag), BESTÄTIGT, Quelle Mobilithek AFIR (via Ladekrone)) · 37,80 € für 40 kWh · Mehrweg 1,3 km · km 155

Quellen: OK Mobilithek AFIR (via Ladekrone): 4835 Stationen, Stand 12.12.2026, 09:58:50 · OK NDW Open Data (NL): 0 DC-Stationen, Stand 12.12.2026, 14:16:34 · OK Open Charge Map: 255 Stationen (Live-Abfrage 14:25:50) · OK Kilowatt Index (Tesla-Preise): 47 Supercharger mit Fahrertarif (41 zugeordnet), Stand 12.12.2026, 14:16:38

Supercharger entlang der Route: {"total":36,"withDriver":36,"byCc":[["DE",20],["IT",12],["AT",4]]}

### zahlung-nur-tesla
`641 Stationen · 36 mit aktuellem Preis · 4 Empfehlungen · berechnet 14:26`

- OK nur Tesla-Fahrertarife empfohlen (4)

Empfehlungen:
- **Ladestopp 1 von 3**: Tesla, Inc., Dieselstraße 3A, 85386 Eching · 0,46 €/kWh (Tesla-Fahrertarif, BESTÄTIGT, Quelle Kilowatt Index) · 13,66 € für 30 kWh · Mehrweg 4,2 km · km 148
- **Ladestopp 2 von 3**: Tesla (including non-tesla), 16 Bernhard-Höfel-Straße, 6020 Innsbruck · 0,44 €/kWh (Tesla-Fahrertarif, BESTÄTIGT, Quelle Kilowatt Index) · 13,48 € für 31 kWh · Mehrweg 11,1 km · km 332
- **Ladestopp 3 von 3**: Tesla, 175 Via Del Garda, Rovereto · 0,43 €/kWh (Tesla-Fahrertarif, BESTÄTIGT, Quelle Kilowatt Index) · 11,03 € für 26 kWh · Mehrweg 14,9 km · km 531
- **Alternative zu Stopp 1 (±60 km)**: Tesla, Inc., Siebenecken 1, 85276 Pfaffenhofen an der Ilm · 0,30 €/kWh (Tesla-Fahrertarif, BESTÄTIGT, Quelle Kilowatt Index) · 12,40 € für 40 kWh · Mehrweg 8,3 km · km 123

Quellen: OK Mobilithek AFIR (via Ladekrone): 4835 Stationen, Stand 12.12.2026, 09:58:50 · OK NDW Open Data (NL): 0 DC-Stationen, Stand 12.12.2026, 14:16:34 · OK Open Charge Map: 255 Stationen (Live-Abfrage 14:26:00) · OK Kilowatt Index (Tesla-Preise): 47 Supercharger mit Fahrertarif (41 zugeordnet), Stand 12.12.2026, 14:16:38

### ausfall-afir
`20 Stationen · 2 mit aktuellem Preis · 2 Empfehlungen · berechnet 14:26`

- OK Ausfall wird als Quellenfehler angezeigt
- OK App arbeitet mit verbleibenden Quellen weiter (20 Stationen, 2 mit Preis)

Empfehlungen:
- **Günstigste Option**: Tesla (including non-tesla), Select Hotel Erlangen · 0,39 €/kWh (Tesla-Fahrertarif, BESTÄTIGT, Quelle Kilowatt Index) · 17,44 € für 40 kWh · Mehrweg 29,4 km
- **Bequemste Option**: Tesla (including non-tesla), Edeka Center · 0,46 €/kWh (Tesla-Fahrertarif, BESTÄTIGT, Quelle Kilowatt Index) · 19,22 € für 40 kWh · Mehrweg 11,2 km

Quellen: FEHLER Mobilithek AFIR (via Ladekrone): Failed to fetch · OK NDW Open Data (NL): 0 DC-Stationen, Stand 12.12.2026, 14:16:34 · OK Open Charge Map: 23 Stationen (Live-Abfrage 14:26:04) · OK Kilowatt Index (Tesla-Preise): 5 Supercharger mit Fahrertarif (2 zugeordnet), Stand 12.12.2026, 14:16:38

### datenerhalt
- OK Sicherung enthält keinen API-Schlüssel
- OK nach Neustart: Komfortgrenze 12 %, Reserve 25 %, Schlüssel vorhanden

Konsole (gefiltert): keine Fehler

## Korrekturen in 2.1

| Bereich | Problem im Praxistest | Korrektur |
|---|---|---|
| Tesla-Fahrertarif | Fürth zeigte 0,65 €/kWh, den Preis für Fremdfahrzeuge, als Ersatz für den Fahrertarif | Tesla-Fahrertarife kommen jetzt automatisch, je Supercharger und Stunde (Ortszeit), von **Kilowatt Index**. Die GitHub Action aktualisiert sie täglich und lädt dabei nur geänderte Stationen neu. Der Fremdfahrzeugpreis wird nur noch zum Vergleich angezeigt. Fehlt ein Fahrertarif, steht dort **UNBEKANNT** und der Supercharger fließt nicht ins Ranking ein. Es gibt keine Obergrenze und keinen Rabattfaktor mehr. |
| Fremdwährung Supercharger | – | Für Supercharger außerhalb des Euroraums rechnet die App mit den EZB-Referenzkursen des jeweiligen Datenstands (z. B. CHF). Eigene Kurse in den Einstellungen haben Vorrang. |
| Bequemste Option | München: BMW wurde als „bequemste Option, höchstens 15 % teurer“ empfohlen, war aber 24,5 % teurer und langsamer | Als bequemste Option gilt jetzt nur noch eine Station, die mindestens 5 Minuten (Laden + Umweg) schneller ist als die günstigste und deren Aufpreis höchstens der **Komfortgrenze** entspricht (Standard 15 %, einstellbar). Der Text nennt den tatsächlichen Aufpreis in € und %. Die frühere Toleranz von „+2 €“ ist entfallen. Unit-Test bildet den München-Fall nach. |
| Zeitabhängige Tarife | Auf Strecken wurden die Preise zur Abfahrtszeit bewertet | Jeder Lader wird zur voraussichtlichen Ankunftszeit bewertet (Fahrzeit anteilig). Die Karte zeigt „Ankunft ≈ hh:mm (Preis zu dieser Zeit)“. |
| Erreichbarkeit | Alternative und Ersatzlader wurden nicht auf Erreichbarkeit geprüft | Alternative und Ersatzlader zu Stopp 1 werden nur angeboten, wenn sie mit mindestens 10 % Akku erreichbar sind. Planstopps waren schon vorher so ausgelegt (Ankunft mindestens 10 %). |
| Ersatzlader | Es wurde der nächstgelegene Lader gewählt, auch wenn er teuer war | Ersatzlader ist jetzt der günstigste Lader eines anderen Betreibers im Umkreis von 5 km, sonst der nächstgelegene. |
| Sicherheitsreserve | 15 % | Standard ist jetzt 20 %. Bestehende Profile mit der alten Standardreserve von 15 % werden einmalig umgestellt, individuelle Werte bleiben erhalten. |
| Filter-Synchronisierung | AC war gewählt, die Übersicht zeigte aber „DC ≥ 0 kW“ | Übersicht, Urteil und Liste nutzen jetzt eine gemeinsame Filterbeschreibung. Ein Filterwechsel wird sofort gespeichert und das Ergebnis neu berechnet. Bei AC ist die Mindestleistung gesperrt (Fahrzeug max. 11 kW). |
| Karte | Preise nur für Empfehlungen und die 12 günstigsten Stationen, Marker überlagerten sich | Alle Stationen mit aktuellem Preis tragen ein Preisschild, eingefärbt in drei Stufen (günstig, mittel, teuer). Unbekannte Preise erscheinen grau. Veraltete Preise lassen sich optional einblenden (grau, kursiv, „alt“) und zählen nie im Ranking. Empfehlungen sind schwarz und nummeriert und werden nie zusammengefasst. Marker-Clustering (Leaflet.markercluster, MIT) zeigt je Cluster Anzahl und günstigsten Preis. |
| API-Schlüssel | Die Sicherung enthielt den OCM-Schlüssel | Der Export enthält den Schlüssel standardmäßig nicht mehr. Beim Einspielen bleibt ein vorhandener Schlüssel erhalten. |
| Ausfallsicherung | Fiel AFIR aus, zeigte die App in Deutschland 0 Stationen | Fallen AFIR (DE) oder NDW (NL) aus, übernimmt Open Charge Map dort die Standorte. Der Ausfall erscheint als Quellenfehler. Schlägt die tägliche Aktion für die Tesla-Daten fehl, bleibt der zuletzt veröffentlichte Stand erhalten. |

## Datenquellen-Prüfung 2.1

- **Kilowatt Index** (kilowattindex.com): Erlaubt die Weiterverwendung der Zahlen, wenn „Kilowatt Index“ genannt und auf die Seite verlinkt wird (Seite *About the data*). Die App verlinkt jeden Preis auf die Stationsseite.
  - Abgerufen werden nur Seiten, die laut robots.txt erlaubt sind: Sitemap und `/site/…`. Gesperrt sind `/data/` und `/k/`, die werden nicht genutzt.
  - Der Abruf ist gedrosselt und lädt nur geänderte Stationen neu (lastmod der Sitemap).
  - Gegenprobe Fürth Seeackerstraße: Der Fremdfahrzeugpreis von Kilowatt Index (0,34/0,40/0,65/0,58 €) stimmt mit der AFIR-Meldung von Tesla überein.
- **sparstrecke.de**: Liefert Fahrertarife für deutsche Supercharger, nennt aber keine Erlaubnis zur Weiterverwendung, und `/api/` ist in robots.txt gesperrt. Deshalb **nicht verwendet**.
- **Italien (Piattaforma Unica Nazionale)**: Es gibt weiterhin keine offene Schnittstelle oder Download-Datei. Nicht automatisierbar.
- **Österreich (E-Control Ladestellenverzeichnis)**: Die API ist kostenlos, setzt aber eine Registrierung unter admin.ladestellen.at mit Annahme der Nutzungsbedingungen voraus. Das kann nur der Nutzer erledigen, ohne Registrierung bleibt die Schnittstelle gesperrt (HTTP 401). Mit Schlüssel und Dokumentation lässt sie sich anbinden.

## Verbleibende Einschränkungen

1. **Nicht-Tesla-Preise in Österreich und Italien**: Bozen und Innsbruck haben weiterhin kaum automatische Preise für Fremdanbieter. Ursache: keine offene Quelle (IT) bzw. Registrierung nötig (AT). Supercharger in AT/IT haben Fahrertarife, soweit Kilowatt Index sie führt.
2. **Abdeckung von Kilowatt Index**: Nicht jeder Supercharger ist erfasst. Fehlende erscheinen als UNBEKANNT. Bei dynamischen Preisen (abhängig von der Auslastung) ist die Angabe ein typischer Wert und als HINWEIS gekennzeichnet.
3. **Zeitabhängige Preise auf Strecken**: Die Ankunftszeit wird aus der anteiligen Fahrzeit geschätzt. Ladepausen früherer Stopps sind darin nicht enthalten.
4. **Zahlungswege**: AFIR meldet die Zahlungsart je Säule nicht. Ad-hoc-Zahlung (Karte/QR) bleibt ein HINWEIS. Am Supercharger zahlt der Tesla automatisch über das Tesla-Konto.
5. **Abhängigkeit von Drittdiensten**: Ladekrone (AFIR-Aufbereitung), Kilowatt Index, OSRM-Demo-Server, Nominatim, Open Charge Map. Bei Ausfall zeigt die App einen Quellenfehler und arbeitet mit den übrigen Quellen weiter.
6. **Gerätetest**: Den Safari-Test auf dem iPhone hat der Nutzer für 2.0 bestätigt. 2.1 ist in Chromium mit iPhone-Emulation geprüft.
7. **Live-Abnahme**: Der erste Lauf gegen GitHub Pages brach beim Ausfalltest mit einem Zeitlimit ab, wohl wegen einer langsamen Drittquelle. Der Einzeltest und der vollständige zweite Lauf bestanden ohne Fehler (Ergebnisse oben).
8. **Datenaktualisierung**: Täglich um 04:17 UTC über GitHub Actions. Tesla-Tarife werden nur bei geänderten Stationsseiten neu geladen. Schlägt der Abruf fehl, bleibt der vorherige veröffentlichte Stand.

## Unlösbare Hindernisse je Anforderung (Feststellung)

| Anforderung | Hindernis | Geprüfte Quellen/Wege | Verhalten der App |
|---|---|---|---|
| Zahlungsart je Säule bestätigt | Keine zulässige Quelle liefert sie je Säule. AFIR-DE enthält nur Ad-hoc-Preis und Betreiber, OCM-Angaben sind Freitext. | Mobilithek AFIR, NDW (NL), OCM, Kilowatt Index, Betreiberseiten (Rechercheworkflow) | Supercharger: Tesla-Konto BESTÄTIGT. AFIR-Ad-hoc: Karte/QR als HINWEIS. Recherche-Einträge übernehmen den belegten Zahlungsweg. |
| Öffnungszeiten | AFIR-DE und OCM melden sie meist nicht, NDW teilweise | wie oben | gemeldet → angezeigt und geprüft, sonst „nicht gemeldet“ (nie als 24/7 angenommen) |
| Maut automatisch | Es gibt keine offene, kostenlose Maut-Schnittstelle für DE/AT/IT | ASFINAG, Autostrade, Vignettenportale (nur Webseiten ohne API) | Eingabe je Strecke in Originalwährung, getrennt von den Ladekosten. Ohne Wechselkurs wird nichts umgerechnet. Live getestet: 31,30 € + 42,40 € = 73,70 €. |
| Wechselkurse | In der Sandbox nicht erreichbar, in GitHub Actions verfügbar | frankfurter.dev (EZB) | Live-Daten vom 12.12.2026 enthalten 29 Kurse. Ohne Kurs: UNBEKANNT. |
| Test auf echtem iPhone | Kein physisches Gerät in der Cloud-Umgebung | Chromium mit iPhone-13-Emulation, 22 + 8 Fälle live | Safari-Test für 2.0 vom Nutzer bestätigt. 2.1 ist dieselbe Seite und braucht keine neue Installation. |
| Nicht-Tesla-Preise AT/IT | E-Control erfordert eine Registrierung durch den Nutzer, PUN hat keine API | E-Control (HTTP 401), PUN | UNBEKANNT bzw. Rechercheworkflow, keine unbelegten Preise |
