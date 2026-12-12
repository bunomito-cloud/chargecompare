# Gesamtabnahme ChargeCompare 2.0 – Prüfprotokoll

Erzeugt automatisch aus den Messdaten am 12.12.2026, 13:14:59 (Europe/Berlin).
Umgebung: Chromium (Playwright) mit iPhone-13-Profil (390×844, Touch, DPR 3), Sprache de-DE, Zeitzone Europe/Berlin, **echte Live-Daten** (Nominatim, OSRM, OSM-Karte, Mobilithek-AFIR via Ladekrone, NDW, Open Charge Map). Keine Beispieldaten.
Unit-Tests der Logik: **10 bestanden, 0 fehlgeschlagen** (`node --test tests/core.test.mjs`).

## 1. Ortssuchen (15 km, DC ≥ 50 kW, 40 kWh)

| Fall | Ort (geocodiert) | Stationen | mit aktuellem Preis | Status | Empfehlungen | Quellen OK | Dauer |
|---|---|---|---|---|---|---|---|
| ort-Nürnberg | Nürnberg · DE | 148 | 144 | HINWEIS 31, BESTÄTIGT 113, UNBEKANNT 2, VERALTET 2 | 5 | 3/3 | 2s |
| ort-Fürth | Fürth · DE | 143 | 135 | HINWEIS 25, BESTÄTIGT 110, UNBEKANNT 5, VERALTET 3 | 5 | 3/3 | 2s |
| ort-Bamberg | Bamberg · DE | 52 | 51 | BESTÄTIGT 45, HINWEIS 6, UNBEKANNT 1 | 4 | 3/3 | 2s |
| ort-Schweinfurt | Schweinfurt · DE | 59 | 58 | UNBEKANNT 1, HINWEIS 9, BESTÄTIGT 49 | 4 | 3/3 | 2s |
| ort-München | München · DE | 270 | 259 | HINWEIS 39, BESTÄTIGT 220, VERALTET 5, UNBEKANNT 6 | 5 | 3/3 | 2s |
| ort-Karlsruhe | Karlsruhe · DE | 139 | 136 | HINWEIS 28, BESTÄTIGT 108, VERALTET 2, UNBEKANNT 1 | 3 | 3/3 | 2s |
| ort-Husum | Husum · 25813 · DE | 21 | 15 | BESTÄTIGT 14, HINWEIS 1, VERALTET 3, UNBEKANNT 3 | 4 | 3/3 | 1s |
| ort-37073 | Göttingen · 37073 · DE | 46 | 42 | UNBEKANNT 2, VERALTET 2, HINWEIS 8, BESTÄTIGT 34 | 4 | 3/3 | 1s |
| ort-Wien | Wien · AT | 12 | 0 | UNBEKANNT 9, VERALTET 3 | 0 | 3/3 | 1s |
| ort-Innsbruck | Innsbruck · AT | 13 | 0 | VERALTET 2, UNBEKANNT 11 | 0 | 3/3 | 1s |
| ort-Bozen | Bozen · 39100 · IT | 21 | 0 | VERALTET 18, UNBEKANNT 3 | 0 | 3/3 | 1s |
| ort-Amsterdam | Amsterdam · NL | 104 | 80 | UNBEKANNT 6, BESTÄTIGT 27, HINWEIS 53, VERALTET 18 | 3 | 3/3 | 1s |
| ort-Zagreb | Stadt Zagreb · HR | 19 | 1 | UNBEKANNT 17, VERALTET 1, HINWEIS 1 | 1 | 3/3 | 1s |
| ort-Madrid | Madrid · ES | 399 | 36 | HINWEIS 40, VERALTET 336, UNBEKANNT 23 | 4 | 3/3 | 2s |
| ac-Fürth | Fürth · DE | 195 | 188 | BESTÄTIGT 185, HINWEIS 3, UNBEKANNT 4, VERALTET 3 | 3 | 3/3 | 2s |
| nacht-Fürth-0200 | Fürth · DE | 143 | 135 | HINWEIS 25, BESTÄTIGT 110, UNBEKANNT 5, VERALTET 3 | 3 | 3/3 | 1s |

### Empfehlungen je Ort (Auszug: Platz 1–3)

**ort-Nürnberg** – Nürnberg · DE

- Günstigste Option: ALDI SE & Co. KG Adelsdorf, Äußere Sulzbacher Straße 164, 90491 Nürnberg – **0,44 €/kWh** HINWEIS · Ad-hoc-Preis (ohne Vertrag) · ≈ 18,42 € für 40 kWh · Mehrweg 11,60 km · 50 kW · Quelle: Mobilithek AFIR (via Ladekrone), Tarifmeldung 2026-03-03 — _Niedrigste Gesamtkosten für 40 kWh nutzbare Energie inkl. Mehrweg und Gebühren._
- Bequemste Option: ALDI SE & Co. KG Adelsdorf, Grolandstraße 43, 90408 Nürnberg – **0,47 €/kWh** HINWEIS · Ad-hoc-Preis (ohne Vertrag) · ≈ 19,13 € für 40 kWh · Mehrweg 4,40 km · 150 kW · Quelle: Mobilithek AFIR (via Ladekrone), Tarifmeldung 2026-03-03 — _Kürzeste Standzeit inkl. Umweg (≈ 29 min), höchstens 15 % teurer als die günstigste._
- Später günstiger: Tesla, Inc., Seeackerstraße 33, 90765 Fürth – **0,65 €/kWh** HINWEIS · Tesla-Fahrertarif unbekannt – Obergrenze · ≈ 28,12 € für 40 kWh · Mehrweg 20,40 km · 250 kW · Quelle: Mobilithek AFIR (via Ladekrone), Tarifmeldung 2026-11-06 — _Ab 00:07 0,34 €/kWh statt 0,65 €/kWh._

**ort-Fürth** – Fürth · DE

- Günstigste Option: ALDI SE & Co. KG Adelsdorf, Kurt-Schumacher-Straße 2, 90522 Oberasbach – **0,44 €/kWh** HINWEIS · Ad-hoc-Preis (ohne Vertrag) · ≈ 18,86 € für 40 kWh · Mehrweg 17,90 km · 50 kW · Quelle: Mobilithek AFIR (via Ladekrone), Tarifmeldung 2026-03-03 — _Niedrigste Gesamtkosten für 40 kWh nutzbare Energie inkl. Mehrweg und Gebühren._
- Bequemste Option: ChargePoint, 90 Flugplatzstraße, 90768 Fürth – **0,48 €/kWh** HINWEIS · Ad-hoc-Preis (ohne Vertrag) · ≈ 20,45 € für 40 kWh · Mehrweg 5,30 km · 150 kW · Quelle: Mobilithek AFIR (via Ladekrone), Tarifmeldung 2026-01-26 — _Kürzeste Standzeit inkl. Umweg (≈ 30 min), höchstens 15 % teurer als die günstigste._
- Später günstiger: Tesla, Inc., Seeackerstraße 33, 90765 Fürth – **0,65 €/kWh** HINWEIS · Tesla-Fahrertarif unbekannt – Obergrenze · ≈ 27,16 € für 40 kWh · Mehrweg 11,20 km · 250 kW · Quelle: Mobilithek AFIR (via Ladekrone), Tarifmeldung 2026-11-06 — _Ab 00:07 0,34 €/kWh statt 0,65 €/kWh._

**ort-Bamberg** – Bamberg · DE

- Günstigste Option: ALDI SE & Co. KG Adelsdorf, Münchner Ring 11, 96050 Bamberg – **0,47 €/kWh** HINWEIS · Ad-hoc-Preis (ohne Vertrag) · ≈ 19,30 € für 40 kWh · Mehrweg 6,70 km · 150 kW · Quelle: Mobilithek AFIR (via Ladekrone), Tarifmeldung 2026-03-03 — _Niedrigste Gesamtkosten für 40 kWh nutzbare Energie inkl. Mehrweg und Gebühren._
- Bequemste Option: Gemeinde Gundelsheim, Hauptstr. 7, 96163 Gundelsheim – **0,52 €/kWh** BESTÄTIGT · Ad-hoc-Preis (ohne Vertrag) · ≈ 22,55 € für 40 kWh · Mehrweg 19,10 km · 150 kW · Quelle: Mobilithek AFIR (via Ladekrone), Tarifmeldung 2026-11-18 — _Kürzeste Standzeit inkl. Umweg (≈ 42 min), höchstens 15 % teurer als die günstigste._
- Fremdanbieter ohne App/Registrierung: Lidl, Laubanger 14a, 96052 Bamberg – **0,55 €/kWh** BESTÄTIGT · Ad-hoc-Preis (ohne Vertrag) · ≈ 22,82 € für 40 kWh · Mehrweg 9,30 km · 60 kW · Quelle: Mobilithek AFIR (via Ladekrone), Tarifmeldung 2026-11-18 — _Ad-hoc-Tarif ohne Vertrag (Karte/QR), kein Tesla-Konto nötig._

**ort-Schweinfurt** – Schweinfurt · DE

- Günstigste Option: Comfortcharge GmbH, Sven-Wingquist-Straße 2, 97424 Schweinfurt – **0,47 €/kWh** BESTÄTIGT · Ad-hoc-Preis (ohne Vertrag) · ≈ 19,21 € für 40 kWh · Mehrweg 5,50 km · 150 kW · Quelle: Mobilithek AFIR (via Ladekrone), Tarifmeldung 2026-12-07 — _Niedrigste Gesamtkosten für 40 kWh nutzbare Energie inkl. Mehrweg und Gebühren._
- Bequemste Option: Stadtwerke Schweinfurt, Bodelschwinghstraße 1, 97421 Schweinfurt – **0,55 €/kWh** BESTÄTIGT · Ad-hoc-Preis (ohne Vertrag) · ≈ 22,57 € für 40 kWh · Mehrweg 4,60 km · 150 kW · Quelle: Mobilithek AFIR (via Ladekrone), Tarifmeldung 2026-12-12 — _Kürzeste Standzeit inkl. Umweg (≈ 29 min), höchstens 15 % teurer als die günstigste._
- Fremdanbieter ohne App/Registrierung: ALDI SE & Co. KG Helmstadt, Schweinfurter Straße 122, 97464 Niederwerrn – **0,47 €/kWh** HINWEIS · Ad-hoc-Preis (ohne Vertrag) · ≈ 19,50 € für 40 kWh · Mehrweg 9,30 km · 150 kW · Quelle: Mobilithek AFIR (via Ladekrone), Tarifmeldung 2026-03-03 — _Ad-hoc-Tarif ohne Vertrag (Karte/QR), kein Tesla-Konto nötig._

**ort-München** – München · DE

- Günstigste Option: Fraunhofer ESK, Hansastraße 27, 80686 München – **0,35 €/kWh** BESTÄTIGT · Ad-hoc-Preis (ohne Vertrag) · ≈ 14,89 € für 40 kWh · Mehrweg 9,20 km · 160 kW · Quelle: Mobilithek AFIR (via Ladekrone), Tarifmeldung 2026-12-12 — _Niedrigste Gesamtkosten für 40 kWh nutzbare Energie inkl. Mehrweg und Gebühren._
- Bequemste Option: BMW Group Corporate Charging, Lilienthalallee 26, 80939 München – **0,44 €/kWh** HINWEIS · Ad-hoc-Preis (ohne Vertrag) · ≈ 18,99 € für 40 kWh · Mehrweg 19,70 km · 150 kW · Quelle: Mobilithek AFIR (via Ladekrone), Tarifmeldung 2026-03-03 — _Kürzeste Standzeit inkl. Umweg (≈ 43 min), höchstens 15 % teurer als die günstigste._
- Später günstiger: Tesla, Inc., Flößergasse 6f, 81369 München – **0,60 €/kWh** HINWEIS · Tesla-Fahrertarif unbekannt – Obergrenze · ≈ 24,98 € für 40 kWh · Mehrweg 10,20 km · 250 kW · Quelle: Mobilithek AFIR (via Ladekrone), Tarifmeldung 2026-11-06 — _Ab 00:08 0,34 €/kWh statt 0,60 €/kWh._

**ort-Karlsruhe** – Karlsruhe · DE

- Günstigste Option: Fraunhofer-Pfinztal, Joseph-von-Fraunhofer-Straße 7, 76327 Pfinztal – **0,29 €/kWh** BESTÄTIGT · Ad-hoc-Preis (ohne Vertrag) · ≈ 12,83 € für 40 kWh · Mehrweg 24,20 km · 160 kW · Quelle: Mobilithek AFIR (via Ladekrone), Tarifmeldung 2026-12-12 — _Niedrigste Gesamtkosten für 40 kWh nutzbare Energie inkl. Mehrweg und Gebühren._
- Fremdanbieter ohne App/Registrierung: ALDI SE & Co. KG Rastatt, Hohenzollernstraße 69, 76135 Karlsruhe – **0,47 €/kWh** HINWEIS · Ad-hoc-Preis (ohne Vertrag) · ≈ 19,22 € für 40 kWh · Mehrweg 5,60 km · 150 kW · Quelle: Mobilithek AFIR (via Ladekrone), Tarifmeldung 2026-03-03 — _Ad-hoc-Tarif ohne Vertrag (Karte/QR), kein Tesla-Konto nötig._
- Ersatzlader: enercity AG, Eisenbahnstraße, 76229 Karlsruhe – **0,78 €/kWh** HINWEIS · Ad-hoc-Preis (ohne Vertrag) · ≈ 33,36 € für 40 kWh · Mehrweg 17,30 km · 200 kW · Quelle: Mobilithek AFIR (via Ladekrone), Tarifmeldung 2026-08-18 — _Anderer Betreiber, 2,3 km von der Hauptempfehlung – falls dort belegt/defekt._

**ort-Husum** – Husum · 25813 · DE

- Günstigste Option: LichtBlick QuickCharge, Husumer Straße 17a, 25821 Breklum – **0,59 €/kWh** BESTÄTIGT · Ad-hoc-Preis (ohne Vertrag) · ≈ 26,38 € für 40 kWh · Mehrweg 29,40 km · 400 kW · Quelle: Mobilithek AFIR (via Ladekrone), Tarifmeldung 2026-12-08 — _Niedrigste Gesamtkosten für 40 kWh nutzbare Energie inkl. Mehrweg und Gebühren._
- Bequemste Option: ENBW, Bredstedter Straße 41, 25813 Husum – **0,79 €/kWh** BESTÄTIGT · Ad-hoc-Preis (ohne Vertrag) · ≈ 31,84 € für 40 kWh · Mehrweg 1,90 km · 300 kW · Quelle: Mobilithek AFIR (via Ladekrone), Tarifmeldung 2026-12-11 — _Kürzeste Standzeit inkl. Umweg (≈ 23 min), höchstens 15 % teurer als die günstigste._
- Fremdanbieter ohne App/Registrierung: Stadtwerke Husum GmbH, Robert-Koch-Str. 32, 25813 Husum – **0,69 €/kWh** BESTÄTIGT · Ad-hoc-Preis (ohne Vertrag) · ≈ 28,29 € für 40 kWh · Mehrweg 6,30 km · 150 kW · Quelle: Mobilithek AFIR (via Ladekrone), Tarifmeldung 2026-12-07 — _Ad-hoc-Tarif ohne Vertrag (Karte/QR), kein Tesla-Konto nötig._

**ort-37073** – Göttingen · 37073 · DE

- Günstigste Option: ChargePoint, Hans-Böckler-Straße 22, 37079 Göttingen – **0,48 €/kWh** BESTÄTIGT · Ad-hoc-Preis (ohne Vertrag) · ≈ 19,77 € für 40 kWh · Mehrweg 9,60 km · 150 kW · Quelle: Mobilithek AFIR (via Ladekrone), Tarifmeldung 2026-11-18 — _Niedrigste Gesamtkosten für 40 kWh nutzbare Energie inkl. Mehrweg und Gebühren._
- Bequemste Option: Stadtwerke Göttingen Aktiengesellschaft, Platz der Göttinger Sieben 5, 37073 Göttingen – **0,59 €/kWh** BESTÄTIGT · Ad-hoc-Preis (ohne Vertrag) · ≈ 23,88 € für 40 kWh · Mehrweg 2,90 km · 150 kW · Quelle: Mobilithek AFIR (via Ladekrone), Tarifmeldung 2026-12-11 — _Kürzeste Standzeit inkl. Umweg (≈ 27 min), höchstens 15 % teurer als die günstigste._
- Fremdanbieter ohne App/Registrierung: Kaufland, Kurze-Geismar-Straße 26-30, 37073 Göttingen – **0,55 €/kWh** BESTÄTIGT · Ad-hoc-Preis (ohne Vertrag) · ≈ 22,42 € für 40 kWh · Mehrweg 4,80 km · 50 kW · Quelle: Mobilithek AFIR (via Ladekrone), Tarifmeldung 2026-11-18 — _Ad-hoc-Tarif ohne Vertrag (Karte/QR), kein Tesla-Konto nötig._

**ort-Wien** – Wien · AT

- Keine Empfehlung: kein Lader mit aktuellem, belastbarem Preis (Stationen werden mit Status angezeigt; Rechercheworkflow siehe Abschnitt 4).

**ort-Innsbruck** – Innsbruck · AT

- Keine Empfehlung: kein Lader mit aktuellem, belastbarem Preis (Stationen werden mit Status angezeigt; Rechercheworkflow siehe Abschnitt 4).

**ort-Bozen** – Bozen · 39100 · IT

- Keine Empfehlung: kein Lader mit aktuellem, belastbarem Preis (Stationen werden mit Status angezeigt; Rechercheworkflow siehe Abschnitt 4).

**ort-Amsterdam** – Amsterdam · NL

- Günstigste Option: Vattenfall InCharge, Overdiemerweg 35, 1111 PP Diemen – **0,41 €/kWh** BESTÄTIGT · Ad-hoc-Preis (ohne Vertrag) · ≈ 18,15 € für 40 kWh · Mehrweg 26,60 km · 200 kW · Quelle: NDW Open Data (NL), Tarifmeldung 2026-12-11 — _Niedrigste Gesamtkosten für 40 kWh nutzbare Energie inkl. Mehrweg und Gebühren._
- Fremdanbieter ohne App/Registrierung: E-Flux by Road, purmerland 32, 1451mc Purmerland – **0,51 €/kWh** HINWEIS · Ad-hoc-Preis (ohne Vertrag) · ≈ 23,02 € für 40 kWh · Mehrweg 33,10 km · 117 kW · Quelle: NDW Open Data (NL), Tarifmeldung 2026-12-07 — _Ad-hoc-Tarif ohne Vertrag (Karte/QR), kein Tesla-Konto nötig._
- Ersatzlader: E-Flux by Road, E.J. Ruijgplein 1, 1398KK Muiden – **0,69 €/kWh** HINWEIS · Ad-hoc-Preis (ohne Vertrag) · ≈ 31,13 € für 40 kWh · Mehrweg 32,10 km · 180 kW · Quelle: NDW Open Data (NL), Tarifmeldung 2026-12-07 — _Anderer Betreiber, 2,2 km von der Hauptempfehlung – falls dort belegt/defekt._

**ort-Zagreb** – Stadt Zagreb · HR

- Günstigste Option: Ionity, Selska ul. 19, 10361 Otok Svibovski – **0,81 €/kWh** HINWEIS · Ad-hoc-Preis (ohne Vertrag) · ≈ 36,98 € für 40 kWh · Mehrweg 35,40 km · 350 kW · Quelle: somoselectricos.com: IONITY-Preise ab 1.7.2026 (zitiert IONITY), Tarifmeldung 2026-06-23 — _Niedrigste Gesamtkosten für 40 kWh nutzbare Energie inkl. Mehrweg und Gebühren._

**ort-Madrid** – Madrid · ES

- Günstigste Option: Plenergy (ES), Avenida de los Rosales, 28041 – **0,36 €/kWh** HINWEIS · Preisangabe Community (OCM) · ≈ 15,38 € für 40 kWh · Mehrweg 17,00 km · 60 kW · Quelle: Open Charge Map, Tarifmeldung 2026-12-03 — _Niedrigste Gesamtkosten für 40 kWh nutzbare Energie inkl. Mehrweg und Gebühren._
- Bequemste Option: Telpark (ES),  Calle Serrano, 41, 28001 Madrid, España, 28001 Madrid – **0,39 €/kWh** HINWEIS · Preisangabe Community (OCM) · ≈ 15,93 € für 40 kWh · Mehrweg 5,30 km · 120 kW · Quelle: Open Charge Map, Tarifmeldung 2026-09-17 — _Kürzeste Standzeit inkl. Umweg (≈ 36 min), höchstens 15 % teurer als die günstigste._
- Fremdanbieter ohne App/Registrierung: Plenergy (ES), Carretera de Villaverde a Vallecas, 28018 – **0,36 €/kWh** HINWEIS · Preisangabe Community (OCM) · ≈ 15,59 € für 40 kWh · Mehrweg 20,60 km · 60 kW · Quelle: Open Charge Map, Tarifmeldung 2026-12-03 — _Ad-hoc-Tarif ohne Vertrag (Karte/QR), kein Tesla-Konto nötig._

**ac-Fürth** – Fürth · DE

- Günstigste Option: Fürth (IIS), Flugplatzstr. 75, 90768 Fürth – **0,29 €/kWh** BESTÄTIGT · Ad-hoc-Preis (ohne Vertrag) · ≈ 11,98 € für 40 kWh · Mehrweg 5,60 km · 22 kW · Quelle: Mobilithek AFIR (via Ladekrone), Tarifmeldung 2026-12-12 — _Niedrigste Gesamtkosten für 40 kWh nutzbare Energie inkl. Mehrweg und Gebühren._
- Fremdanbieter ohne App/Registrierung: TankE GmbH, Friedrichstraße 13-15, 90762 Fürth – **0,44 €/kWh** BESTÄTIGT · Ad-hoc-Preis (ohne Vertrag) · ≈ 18,22 € für 40 kWh · Mehrweg 8,80 km · 11 kW · Quelle: Mobilithek AFIR (via Ladekrone), Tarifmeldung 2026-12-12 — _Ad-hoc-Tarif ohne Vertrag (Karte/QR), kein Tesla-Konto nötig._
- Ersatzlader: ChargePoint, 90 Flugplatzstraße, 90768 Fürth – **0,45 €/kWh** BESTÄTIGT · Ad-hoc-Preis (ohne Vertrag) · ≈ 18,48 € für 40 kWh · Mehrweg 5,40 km · 22 kW · Quelle: Mobilithek AFIR (via Ladekrone), Tarifmeldung 2026-12-11 — _Anderer Betreiber, 0,2 km von der Hauptempfehlung – falls dort belegt/defekt._

**nacht-Fürth-0200** – Fürth · DE

- Günstigste Option: Tesla, Inc., Seeackerstraße 33, 90765 Fürth – **0,34 €/kWh** HINWEIS · Tesla-Fahrertarif unbekannt – Obergrenze · ≈ 14,21 € für 40 kWh · Mehrweg 11,20 km · 250 kW · Quelle: Mobilithek AFIR (via Ladekrone), Tarifmeldung 2026-11-06 — _Niedrigste Gesamtkosten für 40 kWh nutzbare Energie inkl. Mehrweg und Gebühren._
- Fremdanbieter ohne App/Registrierung: ALDI SE & Co. KG Adelsdorf, Kurt-Schumacher-Straße 2, 90522 Oberasbach – **0,44 €/kWh** HINWEIS · Ad-hoc-Preis (ohne Vertrag) · ≈ 18,86 € für 40 kWh · Mehrweg 17,90 km · 50 kW · Quelle: Mobilithek AFIR (via Ladekrone), Tarifmeldung 2026-03-03 — _Ad-hoc-Tarif ohne Vertrag (Karte/QR), kein Tesla-Konto nötig._
- Ersatzlader: Ladebusiness, Hans-Vogel-Straße 113, 90765 Fürth – **0,63 €/kWh** BESTÄTIGT · Ad-hoc-Preis (ohne Vertrag) · ≈ 26,71 € für 40 kWh · Mehrweg 9,40 km · 300 kW · Quelle: Mobilithek AFIR (via Ladekrone), Tarifmeldung 2026-12-08 — _Anderer Betreiber, 1,6 km von der Hauptempfehlung – falls dort belegt/defekt._

## 2. Streckensuchen (gesamte Route, Korridor 5 km)

| Fall | Route | km | Stationen im Korridor | km-Abdeckung | mit Preis | Preislücken > 80 km | Szenario |
|---|---|---|---|---|---|---|---|
| strecke-Nürnberg-München-90 | Nürnberg · DE → München · DE | 170 | 375 | 0–170 | 355 (km 0–170) | [] | kein Stopp nötig, Ankunft 43 % |
| strecke-Nürnberg-München-40 | Nürnberg · DE → München · DE | 170 | 375 | 0–170 | 355 (km 0–170) | [] | Stopp nötig (ohne Laden -7 %) |
| strecke-Nürnberg-Innsbruck | Nürnberg · DE → Innsbruck · AT | 337 | 480 | 0–332 | 446 (km 0–272) | [] | Stopp nötig (ohne Laden -14 %) |
| strecke-Nürnberg-Venedig-Brenner | Nürnberg · DE → Gries am Brenner · 6156 · AT → Venedig · 30121-30176 · IT | 717 | 638 | 0–710 | 449 (km 0–574) | [[272,367],[367,503]] | Stopp nötig (ohne Laden -145 %) |
| strecke-Nürnberg-Venedig-ohneSOC | Nürnberg · DE → Gries am Brenner · 6156 · AT → Venedig · 30121-30176 · IT | 717 | 638 | 0–710 | 449 (km 0–574) | [[272,367],[367,503]] | ohne SOC: nur Szenario |

**strecke-Nürnberg-München-90** – Kein Ladestopp nötig170 km · ca. 1 h 51 min Fahrzeit. Szenario: Ankunft mit ≈ 43 % (Reserve 15 %, 16,0 kWh/100 km). Keine Garantie – Verbrauch hängt von Tempo, Wetter und Zuladung ab. Die Optionen unten sind nur für Laden am Ziel. · Maut nicht eingerechnet (keine Angabe)

- Günstigste Option: Fraunhofer-München (ZV) (DE), Lichtenbergstraße 11, 85748 Garching bei München – km 152 – **0,26 €/kWh** BESTÄTIGT · Ad-hoc-Preis (ohne Vertrag) · ≈ 11,44 € für 40 kWh · Umweg 14,70 km · Zahlung: Ad-hoc ohne Vertrag: Kartenterminal oder QR-Code/Web (Kredit-/Debitkarte, Apple Pay) – genaue Art je Säule nicht gemeldet
- Bequemste Option: Fraunhofer ESK (DE), Hansastraße 27, 80686 München – km 169 – **0,35 €/kWh** BESTÄTIGT · Ad-hoc-Preis (ohne Vertrag) · ≈ 14,84 € für 40 kWh · Umweg 8,30 km · Zahlung: Ad-hoc ohne Vertrag: Kartenterminal oder QR-Code/Web (Kredit-/Debitkarte, Apple Pay) – genaue Art je Säule nicht gemeldet
- Strategischer Stopp vor dem Ziel: Tesla, Inc. (DE), Siebenecken 1, 85276 Pfaffenhofen an der Ilm – km 123 – **0,40 €/kWh** HINWEIS · Tesla-Fahrertarif unbekannt – Obergrenze · ≈ 16,53 € für 40 kWh · Umweg 8,30 km · Zahlung: Tesla-Konto (automatisch am Supercharger)
- Fremdanbieter ohne App/Registrierung: BMW Group Corporate Charging (DE), Lilienthalallee 26, 80939 München – km 161 – **0,44 €/kWh** HINWEIS · Ad-hoc-Preis (ohne Vertrag) · ≈ 17,97 € für 40 kWh · Umweg 5,30 km · Zahlung: Ad-hoc ohne Vertrag: Kartenterminal oder QR-Code/Web (Kredit-/Debitkarte, Apple Pay) – genaue Art je Säule nicht gemeldet
- Ersatzlader: Charge Construct GmbH (DE), Blütenstraße 20, 85748 Garching bei München – km 155 – **0,94 €/kWh** BESTÄTIGT · Ad-hoc-Preis (ohne Vertrag) · ≈ 37,80 € für 40 kWh · Umweg 1,30 km · Zahlung: Ad-hoc ohne Vertrag: Kartenterminal oder QR-Code/Web (Kredit-/Debitkarte, Apple Pay) – genaue Art je Säule nicht gemeldet

**strecke-Nürnberg-München-40** – 1 Ladestopp empfohlen170 km · ca. 1 h 51 min Fahrzeit. Szenario: ohne Laden reicht der Akku nicht bis zum Ziel; mindestens 13 kWh nachladen für 15 % Reserve. Ladeplan: km 56 (14 kWh) · Ladekosten gesamt ≈ 7,48 € · Maut nicht eingerechnet (keine Angabe) · Ankunft ≈ 17 %. Keine Reichweitengarantie.

- Strategischer Ladestopp: Tesla, Inc. (DE), Kraftsbucher Str 10, 91171 Greding – km 56 – **0,53 €/kWh** HINWEIS · Tesla-Fahrertarif unbekannt – Obergrenze · ≈ 7,48 € für 14 kWh · Umweg 1,30 km · Zahlung: Tesla-Konto (automatisch am Supercharger)
- Alternative zu Stopp 1 (±60 km): ALDI SE & Co. KG Adelsdorf (DE), Äußere Sulzbacher Straße 164, 90491 Nürnberg – km 0 – **0,44 €/kWh** HINWEIS · Ad-hoc-Preis (ohne Vertrag) · ≈ 18,42 € für 40 kWh · Umweg 11,60 km · Zahlung: Ad-hoc ohne Vertrag: Kartenterminal oder QR-Code/Web (Kredit-/Debitkarte, Apple Pay) – genaue Art je Säule nicht gemeldet
- Ersatzlader für Stopp 1: EWE Go GmbH (DE), An der Autobahn 4, 91171 Greding – km 56 – **0,85 €/kWh** HINWEIS · Ad-hoc-Preis (ohne Vertrag) · ≈ 34,08 € für 40 kWh · Umweg 0,60 km · Zahlung: Ad-hoc ohne Vertrag: Kartenterminal oder QR-Code/Web (Kredit-/Debitkarte, Apple Pay) – genaue Art je Säule nicht gemeldet

**strecke-Nürnberg-Innsbruck** – 1 Ladestopp empfohlen337 km · ca. 3 h 33 min Fahrzeit. Szenario: ohne Laden reicht der Akku nicht bis zum Ziel; mindestens 17 kWh nachladen für 15 % Reserve. Ladeplan: km 152 (20 kWh) · Ladekosten gesamt ≈ 5,50 € · Maut nicht eingerechnet (keine Angabe) · Ankunft ≈ 17 %. Keine Reichweitengarantie.

- Strategischer Ladestopp: Fraunhofer-München (ZV) (DE), Lichtenbergstraße 11, 85748 Garching bei München – km 152 – **0,26 €/kWh** BESTÄTIGT · Ad-hoc-Preis (ohne Vertrag) · ≈ 5,50 € für 20 kWh · Umweg 14,70 km · Zahlung: Ad-hoc ohne Vertrag: Kartenterminal oder QR-Code/Web (Kredit-/Debitkarte, Apple Pay) – genaue Art je Säule nicht gemeldet
- Alternative zu Stopp 1 (±60 km): Tesla, Inc. (DE), Siebenecken 1, 85276 Pfaffenhofen an der Ilm – km 123 – **0,40 €/kWh** HINWEIS · Tesla-Fahrertarif unbekannt – Obergrenze · ≈ 16,53 € für 40 kWh · Umweg 8,30 km · Zahlung: Tesla-Konto (automatisch am Supercharger)
- Ersatzlader für Stopp 1: Charge Construct GmbH (DE), Blütenstraße 20, 85748 Garching bei München – km 155 – **0,94 €/kWh** BESTÄTIGT · Ad-hoc-Preis (ohne Vertrag) · ≈ 37,80 € für 40 kWh · Umweg 1,30 km · Zahlung: Ad-hoc ohne Vertrag: Kartenterminal oder QR-Code/Web (Kredit-/Debitkarte, Apple Pay) – genaue Art je Säule nicht gemeldet

**strecke-Nürnberg-Venedig-Brenner** – 3 Ladestopps empfohlen717 km · ca. 7 h 39 min Fahrzeit. Szenario: ohne Laden reicht der Akku nicht bis zum Ziel; mindestens 92 kWh nachladen für 15 % Reserve. Ladeplan: km 152 (35 kWh), km 367 (40 kWh), km 503 (26 kWh) · Ladekosten gesamt ≈ 73,30 € · Maut nicht eingerechnet (keine Angabe) · Ankunft ≈ 17 %. Keine Reichweitengarantie.

- Ladestopp 1 von 3: Fraunhofer-München (ZV) (DE), Lichtenbergstraße 11, 85748 Garching bei München – km 152 – **0,26 €/kWh** BESTÄTIGT · Ad-hoc-Preis (ohne Vertrag) · ≈ 9,79 € für 35 kWh · Umweg 14,70 km · Zahlung: Ad-hoc ohne Vertrag: Kartenterminal oder QR-Code/Web (Kredit-/Debitkarte, Apple Pay) – genaue Art je Säule nicht gemeldet
- Ladestopp 2 von 3: Ionity (IT), Via San Valentino, 39041 Brennero – km 367 – **0,91 €/kWh** HINWEIS · Ad-hoc-Preis (ohne Vertrag) · ≈ 38,05 € für 40 kWh · Umweg 1,20 km · Zahlung: IONITY Direct ohne Registrierung – Art je Standort nicht belegt
- Ladestopp 3 von 3: Ionity (IT), Via Ezio Maccani 155, 38100 Trento – km 503 – **0,91 €/kWh** HINWEIS · Ad-hoc-Preis (ohne Vertrag) · ≈ 25,46 € für 26 kWh · Umweg 29,40 km · Zahlung: IONITY Direct ohne Registrierung – Art je Standort nicht belegt
- Alternative zu Stopp 1 (±60 km): Tesla, Inc. (DE), Siebenecken 1, 85276 Pfaffenhofen an der Ilm – km 123 – **0,40 €/kWh** HINWEIS · Tesla-Fahrertarif unbekannt – Obergrenze · ≈ 17,20 € für 40 kWh · Umweg 8,30 km · Zahlung: Tesla-Konto (automatisch am Supercharger)
- Ersatzlader für Stopp 1: Charge Construct GmbH (DE), Blütenstraße 20, 85748 Garching bei München – km 155 – **0,94 €/kWh** BESTÄTIGT · Ad-hoc-Preis (ohne Vertrag) · ≈ 39,23 € für 40 kWh · Umweg 1,30 km · Zahlung: Ad-hoc ohne Vertrag: Kartenterminal oder QR-Code/Web (Kredit-/Debitkarte, Apple Pay) – genaue Art je Säule nicht gemeldet

**strecke-Nürnberg-Venedig-ohneSOC** – 717 km · ca. 7 h 39 min FahrzeitOhne Akkustand keine Reichweitenaussage – Empfehlungen als Szenario für 40 kWh. Akkustand unter „Filter & Fahrzeug“ eintragen.

- Günstigste Option: Fraunhofer-München (ZV) (DE), Lichtenbergstraße 11, 85748 Garching bei München – km 152 – **0,26 €/kWh** BESTÄTIGT · Ad-hoc-Preis (ohne Vertrag) · ≈ 11,44 € für 40 kWh · Umweg 14,70 km · Zahlung: Ad-hoc ohne Vertrag: Kartenterminal oder QR-Code/Web (Kredit-/Debitkarte, Apple Pay) – genaue Art je Säule nicht gemeldet
- Strategischer Stopp vor dem Ziel: Ionity (IT), Via Ezio Maccani 155, 38100 Trento – km 503 – **0,91 €/kWh** HINWEIS · Ad-hoc-Preis (ohne Vertrag) · ≈ 40,68 € für 40 kWh · Umweg 29,40 km · Zahlung: IONITY Direct ohne Registrierung – Art je Standort nicht belegt
- Fremdanbieter ohne App/Registrierung: ALDI SE & Co. KG Ebersberg (DE), Carl-Zeiss-Straße 49, 85521 Hohenbrunn – km 184 – **0,44 €/kWh** HINWEIS · Ad-hoc-Preis (ohne Vertrag) · ≈ 17,89 € für 40 kWh · Umweg 4,10 km · Zahlung: Ad-hoc ohne Vertrag: Kartenterminal oder QR-Code/Web (Kredit-/Debitkarte, Apple Pay) – genaue Art je Säule nicht gemeldet
- Ersatzlader: Charge Construct GmbH (DE), Blütenstraße 20, 85748 Garching bei München – km 155 – **0,94 €/kWh** BESTÄTIGT · Ad-hoc-Preis (ohne Vertrag) · ≈ 37,80 € für 40 kWh · Umweg 1,30 km · Zahlung: Ad-hoc ohne Vertrag: Kartenterminal oder QR-Code/Web (Kredit-/Debitkarte, Apple Pay) – genaue Art je Säule nicht gemeldet

## 3. Zahlungsprofil

Profil nur „Tesla-Konto“ (alle Karten/Apple Pay/Apps aus), Nürnberg: Empfehlungen = Tesla, Inc. (Tesla-Fahrertarif unbekannt – Obergrenze); Tesla, Inc. (Tesla-Fahrertarif unbekannt – Obergrenze); Tesla, Inc. (Tesla-Fahrertarif unbekannt – Obergrenze).
→ Ad-hoc-Angebote (Karte/QR) werden bei fehlendem Zahlungsmittel nicht empfohlen. Tesla-Fahrertarif und Ad-hoc-/Fremdfahrzeugpreis werden getrennt geführt (Unit-Test 9).

## 4. Rechercheworkflow (tatsächlich durchgeführt)

1. App-Suche Bozen/Innsbruck/Wien → „Prompt erzeugen“ (Dateien `tests/artifacts/prompt-*.txt`). Vorher: Bozen 0/21, Innsbruck 0/13, Wien 0/12 Stationen mit aktuellem Preis.
2. Recherche real per Websuche durch die KI; Antwort (`tests/research-answer.json`) mit Quellen-URLs, Geltungsbereich, Zahlungsweg; ein Eintrag absichtlich ohne Quelle.
3. In die App eingefügt → Ergebnis: „5 neu, 0 aktualisiert · abgelehnt: Tesla: source.url fehlt – ohne Quelle keine Übernahme“ (Eintrag ohne Quelle korrekt abgelehnt).
4. Wirkung ohne Codeänderung: Innsbruck „13 Stationen · 4 mit aktuellem Preis · 2 Empfehlungen · berechnet 13:09“, Wien „12 Stationen · 6 mit aktuellem Preis · 2 Empfehlungen · berechnet 13:09“, Bozen „21 Stationen · 1 mit aktuellem Preis · 1 Empfehlungen · berechnet 13:09“.
5. Wiederverwendung an bisher nicht gesuchtem Ort **Salzburg**: „28 Stationen · 26 mit aktuellem Preis · 4 Empfehlungen · berechnet 13:09“.
6. Tesla-Fahrerpreis per Dialog erfasst (**Testwert** 0,31 €/kWh, Tesla-Konto): bestes Angebot danach {"label":"Tesla-Fahrertarif","energy":0.31,"status":"BESTÄTIGT","fetched":"2026-12-12T13:09:27+01:00","pay":"Tesla-Konto"}; Ad-hoc-Preis für Fremdfahrzeuge bleibt getrennt ([0.65]).
7. Betreibertarif vor Ort erfasst (**Testwert**, Alperia/Bozen, „für alle Stationen des Betreibers im Land“) → Meran: {"alperia":5,"withUserPrice":5,"status":"5 Stationen · 5 mit aktuellem Preis · 3 Empfehlungen · berechnet 13:09"}.

## 5. Datenerhalt nach Neustart

Browser vollständig geschlossen und mit demselben Profil neu gestartet: Einstellungen identisch = **true**, Recherche-/Preiseinträge vorher 7 / nachher 7, Akkustand-Feld 55 %, Verbrauch 17.5, letzte Suche wiederhergestellt („Meran“). Tesla-Fahrerpreis nach Neustart: {"label":"Tesla-Fahrertarif","energy":0.31,"status":"BESTÄTIGT"}.

## 6. Datenaktualisierung

- AFIR-Feed (Ladekrone/Mobilithek): Stand bei Machbarkeitsprüfung 2026-12-11T16:45Z → bei Abnahme OK Mobilithek AFIR (via Ladekrone): 1564 Stationen, Stand 12.12.2026, 09:58:50. App lädt Metadaten max. 15 min aus dem Speicher, neuer Datenstand verwirft Kachel-Cache.
- NL (NDW): Pipeline erneut ausgeführt, neuer Stand OK NDW Open Data (NL): 391 DC-Stationen, Stand 12.12.2026, 13:05:15. In Produktion täglich per GitHub Action (`.github/workflows/pages.yml`).
- OCM: Live-Abfrage bei jeder Suche (Zeitstempel in „Quellen & Datenstand“).

## 7. Screenshots (iPhone 13)

`tests/artifacts/<fall>-map.png`, `-verdict.png`, `-rec1.png`, `research-*.png`, `tesla-price-dialog.png`, `operator-price-dialog.png`.

## 8. Konsolenfehler

Keine Seiten- oder Konsolenfehler in allen Fällen.


## 9. Bewertung gegen die Anforderungen

| Anforderung | Ergebnis | Beleg |
|---|---|---|
| Machbarkeit vor App-Bau (Bamberg, Bozen, neuer Ort) | erfüllt | `feasibility/MACHBARKEIT.md` |
| Neue Orte ohne Code-/Datenpflege | erfüllt | Husum, PLZ 37073 (Göttingen), Salzburg, Meran, Madrid, Zagreb ohne Vorbereitung |
| DE: Standorte + aktuelle Preise | erfüllt | Abschnitt 1: 70–98 % der Stationen mit aktuellem Preis |
| NL | erfüllt (teils HINWEIS) | Amsterdam; MwSt-Angabe der Quelle teils unklar → mit Obergrenze gerechnet |
| AT / IT / HR / ES | **teilweise** | Standorte vollständig; Preise nur über Recherche/Erfassung/OCM-Freitext, meist HINWEIS oder VERALTET |
| Strecke über gesamte Route | erfüllt | Abdeckung km 0 bis Ziel; Mehrstopp-Plan Nürnberg–Venedig |
| Kein Ladestopp, wenn sinnvoll | erfüllt | Nürnberg–München mit 90 % |
| 3–5 Empfehlungen mit Begründung | erfüllt in DE/NL/Routen | AT/IT ohne belastbare Preise: bewusst keine Scheinempfehlung |
| Tesla-Fahrertarif getrennt | erfüllt | Ad-hoc-Preis für Fremdfahrzeuge getrennt; Fahrertarif ohne Erfassung = Obergrenze (HINWEIS) |
| Preis ↔ Zahlungsweg | erfüllt mit Einschränkung | AFIR meldet die Zahlungsart je Säule nicht → Zahlungsstatus HINWEIS |
| BESTÄTIGT/HINWEIS/VERALTET/UNBEKANNT | erfüllt | Unit-Tests 4/6, Abschnitte 1–4 |
| Unbekannt nie 0, veraltet nie im Ranking | erfüllt | Unit-Tests 3/6 |
| Gesamtkosten (Mehrweg, Gebühren, Vorkonditionierung, Verluste, Fremdwährung) | erfüllt | Unit-Tests 2/8, Kostenaufbau auf jeder Karte |
| Maut | **teilweise**: optionale Eingabe je Strecke in Originalwährung (mehrere Beträge, Umrechnung über Einstellungen → Wechselkurse), getrennt als Reisekosten ausgewiesen, nicht im Stationsranking (gleich für alle Optionen → keine Doppelzählung); fehlender Kurs wird angezeigt statt als 0 gerechnet. Live-Test Nürnberg–Venedig: `artifacts/toll-e2e.json` (Testbeträge, keine echten Tarife). Keine automatische Mautberechnung | siehe offene Punkte |
| Persistenz nach Neustart | erfüllt | Abschnitt 5 |
| Rechercheworkflow real getestet | erfüllt | Abschnitt 4 |
| Mobile Darstellung | erfüllt (Chromium iPhone-Emulation) | Screenshots; Safari/WebKit nicht verfügbar |
| Nutzbar auf dem iPhone | **App fertig; Hosting technisch blockiert (Repo kann nicht angelegt werden)** | offener Punkt 1 |

## 10. Offene Punkte und bekannte Grenzen (ehrlich)

1. **Bereitstellung – erledigt am 12.12.2026 (siehe „Veröffentlichung“ unten); früherer Stand:**: Die Veröffentlichung über GitHub Pages ist freigegeben. Diese Sitzung darf aber kein GitHub-Repository anlegen: Öffentliche Repos sind gesperrt, und ein privates lehnt die GitHub-Integration mit „403 Resource not accessible by integration“ ab. Lösung in 3 Schritten: (a) Lege auf github.com ein leeres Repository `chargecompare` an (öffentlich, sonst gibt es kein Gratis-Pages). (b) Pushe den Code: ZIP entpacken, dann `git init && git add -A && git commit -m init && git branch -M main && git remote add origin https://github.com/<konto>/chargecompare.git && git push -u origin main`, oder hänge das Repo einer neuen Claude-Sitzung an, die das übernimmt. (c) Unter *Settings → Pages → Source* „GitHub Actions“ wählen. Die Action veröffentlicht dann `https://<konto>.github.io/chargecompare/`. Bis dahin läuft die App lokal (`python3 tests/serve.py app`). Geprüfte Alternative: Hosting als Claude-Artefakt scheidet aus, weil die Artefaktseite Abrufe zu fremden Hosts (Kartenkacheln, Geocoding, Routing, Preisdaten) und Service Worker per Sicherheitsrichtlinie blockiert. Eine App ohne Live-Daten wäre eine Schein-Live-Funktion. Erneuter Zugriffsversuch am 12.12.2026: Das Repository `chargecompare` existiert noch nicht.
2. **Tesla-Fahrertarif** wird von Tesla nicht offen veröffentlicht. Bis du ihn aus der Tesla-App erfasst, rechnet die App mit dem Ad-hoc-Preis für Fremdfahrzeuge als Obergrenze (HINWEIS). Dass der Fahrertarif nie höher ist, ist eine plausible, aber nicht belegte Annahme.
3. **Österreich/Italien/Kroatien/Spanien**: Es gibt keine frei nutzbare Preis-API (E-Control nur mit kostenloser Registrierung; die italienische PUN hat keine offene API). Preise kommen deshalb aus Recherche (KI-Prompt + Import), Vor-Ort-Erfassung (auch als Betreibertarif) oder OCM-Freitext. Neogy/Alperia (Südtirol): letzter belegter Stand Jan. 2026 → VERALTET.
4. **Zahlungsart je Säule** ist in AFIR nicht enthalten. Kartenterminal-Pflicht gilt laut AFIR für neue DC ≥ 50 kW seit 13.04.2024, Nachrüstung bestehender DC ≥ 50 kW im TEN-T-Netz bis 01.01.2027. Deshalb lautet der Zahlungsstatus HINWEIS.
5. **Öffnungszeiten** liefern AFIR-DE und OCM meist nicht („nicht gemeldet“); NDW teils.
6. **Maut** wird nicht automatisch berechnet (es gibt keine offene Maut-API). Du kannst Beträge je Strecke eingeben, sie erscheinen getrennt in den Reisekosten. Sie fallen für alle Optionen auf derselben Route gleich an. Ein Umweg mit Ab-/Auffahrt auf italienischen Autobahnen kann zusätzliche Maut kosten → bei Autobahn-Ladern in IT Umweg prüfen.
7. **Umweg-Berechnung**: echte Straßendistanzen (OSRM), Annahme hin = zurück; bei Rastanlagen der Gegenrichtung kann der Wert hoch ausfallen (z. B. ~80 km bei Affi).
8. **Fremddienste**: Der DE-Preisfeed hängt vom Open-Source-Projekt Ladekrone ab (MIT; Daten CC0/CC-BY). Ausfallsicherung: eigener Mobilithek-Zugang (Zertifikat) mit demselben Collector. OSRM-Demo, Nominatim und OSM-Kacheln sind für private, geringe Nutzung gedacht.
9. **Safari/WebKit** konnte hier nicht getestet werden → kurze Geräteprüfung nach Installation (siehe IPHONE.md).
10. Die Ladezeit ist eine Schätzung (≈ 65 % der Spitzenleistung im Mittel). Verbrauch und Temperaturaufschlag sind Szenario-Annahmen und keine Reichweitengarantie.

### Nachrecherche 12.12.2026 (Bozen, Zagreb, Madrid)
Gezielte Websuche nach aktuellen Ad-hoc-Preisen der Hauptbetreiber:
- **Neogy/Alperia (Bozen):** Der jüngste Beleg ist der Adiconsum-Bericht für Juni 2026 mit 0,45 €/kWh. Die AC/DC-Zuordnung ist dort nicht eindeutig. Übernommen als VERALTET. Bozen zeigt jetzt bei 18 von 21 Stationen diesen Orientierungspreis, rankt ihn aber nicht.
- **ELEN/HEP (Zagreb):** Die offizielle Preisliste vom 01.04.2025 nennt 0,78 €/kWh für über 50 kW. Eine spätere Erhöhung auf 0,86 €/kWh ist gemeldet, das Datum ist aber unklar. Übernommen als VERALTET.
- **Iberdrola (Madrid):** Gefunden wurden nur undatierte Drittangaben. Nicht übernommen.

Ergebnis: Für diese Betreiber gibt es keine aktuelle (≤ 30 Tage) belegte Preisquelle. Eine bessere Abdeckung ist nur durch Erfassung vor Ort oder eine offizielle Betreiberquelle möglich. Die App zeigt die alten Preise ausdrücklich als VERALTET und nicht als aktuell.

### Sicherheitsprüfung vor Veröffentlichung (12.12.2026)
Geprüft wurden alle 15 Commits der Git-Historie mit allen Dateiständen, einschließlich Testdaten, Protokollen, Prompts und Commit-Nachrichten. Gesucht wurde nach API-Schlüsseln, Tokens, Passwörtern, privaten Schlüsseln, `.env`- und Credential-Dateien, E-Mail-Adressen, Sitzungslinks und lokalen Zugangspfaden.

Ergebnis: Es sind keine Schlüssel oder Zugangsdaten enthalten. Der Open-Charge-Map-Schlüssel steht nur als Platzhalter `proxy-injected` in den Testskripten, der echte Schlüssel wird ausschließlich im Browser des Nutzers gespeichert. Der Commit-Autor ist `Claude <noreply@anthropic.com>`. Es gibt keine persönlichen Daten des Nutzers. Gefundene E-Mail-Adressen sind öffentliche Betreiber-Kontakte aus Open-Charge-Map-Rohdaten (`feasibility/`).

### Veröffentlichung (12.12.2026)
Die App ist live unter **https://bunomito-cloud.github.io/chargecompare/**. Sie wird über GitHub Actions bereitgestellt, Lauf 48972059543 mit Build und Deploy erfolgreich. Die NL-Daten werden täglich um 04:17 UTC neu gebaut.

Gegen diese Live-URL liefen erneut die vollständige Abnahme (alle Orte, Strecken und das Zahlungsprofil, alle bestanden, Zahlen wie oben), der Rechercheworkflow mit Neustart (identische Ergebnisse) sowie die Prüfung des Service Workers (aktiv, keine Konsolenfehler).

**Wichtig fürs iPhone:** Außerhalb von Deutschland und den Niederlanden braucht die App einen eigenen, kostenlosen Open-Charge-Map-Schlüssel (Einstellungen → Datenzugang, siehe IPHONE.md). Die Tests liefen mit einem Schlüssel, den die Testumgebung einsetzt. Er ist nicht im Code enthalten.

### Geräteprüfung (12.12.2026)
Der Nutzer hat bestätigt, dass der Link https://bunomito-cloud.github.io/chargecompare/ in Safari auf seinem iPhone funktioniert. Damit ist der offene Punkt „Safari auf echtem iPhone“ erledigt.
