# Abnahme 2.11 (veröffentlicht als 2.11.2, 14.12.2026)

Live: https://bunomito-cloud.github.io/chargecompare/ · Cache `cc2-shell-v2.11.2` · Sicherung vorher: `sicherung-2.10-stabil` (= 2.10.2), neu: `sicherung-2.11-stabil`.

## Wiener Betreiberanalyse (iPhone-Beobachtung 14.12.2026, 13:45)
- **Ursache der „0,52 BESTÄTIGT“:** Open Charge Map führt Wien Energie als Betreiber 142 „TANKE Wien Energie“. Das MAINGAU-Muster `^TankE` (für die deutsche TankE GmbH) wurde ohne Beachtung der Groß-/Kleinschreibung ausgewertet, und die MAINGAU-Regeln hatten keine Länderbindung → MAINGAU-Niedrigpreis 0,52 €/kWh (automatisch bestätigt) an Wiener Stationen. Messung 2.10.2, Profil 3 (mit MAINGAU), AC Wien: **62 falsch bestätigte Preise** → 2.11: **0**.
- **Graue Wien-Energie-Stationen:** Für Wien Energie war keine Preisquelle hinterlegt; Stationen mit OSM-Betreiberangabe „Wien Energie“/„Wien Energie GmbH“ (446) und OCM 142 (61) blieben ohne Preis. 2.11: Direct Payment 0,56 €/kWh an allen Stationen mit belegtem Betreiber (≈, weil Direct Payment nur an Säulen mit QR-Code möglich ist und dies je Ladepunkt nicht veröffentlicht wird). Eine Station mit „Wien Energie“ nur im Stationsnamen (Betreiber in OCM unbekannt) erhält bewusst keinen Preis.
- **Weitere Länder-Lecks gleicher Art (Audit aller Muster gegen 1.034 OCM-Betreiber):** MAINGAU `^JET` traf „Jet Charge (UK)“, MAINGAU/LadeVerbundPlus/N-ERGIE/Aral/EWE Go/EnBW ohne Länderbindung (u. a. Lidl, E.ON, Allego, Fastned im Ausland). Wirkung bis 2.10.2: deutsche MAINGAU-Preise u. a. in Brüssel (9 Stationen), Basel, Zürich, Innsbruck, Udine.

## Allgemeingültige Korrekturen
- **Zentrale Betreiberliste** (`catalog.json → operators`): Land, OCM-Betreiber-ID, Namensmuster, Ausschlüsse, optional exakte Schreibweise (TankE vs. TANKE, JET vs. Jet Charge, EVN AT vs. Bulgarien/Mazedonien, Alperia ≠ Neogy). Tarifregeln können Betreiber-IDs statt Muster verwenden.
- **Pflicht zur Länderbindung**: jede preisbildende Tarifregel hat ein Land (Test); deutsche Tarife sind an DE gebunden.
- **Regelweise Tarifprüfung**: jede Prüfangabe ist ausdrücklich den Regeln zugeordnet, die sie belegt; nur diese werden bestätigt, eine Abweichung setzt nur diese auf VERALTET. Reine Textprüfungen ohne Zeilenbezug bestätigen nichts.
- **Unbekannte Leistung/Stromart**: gleicher Preis in allen Klassen → Preis bleibt erhalten; unterschiedliche Preise → nur Obergrenze bei lückenlosen Klassen; unsichere Filtertreffer nie als sichere Empfehlung.
- **„Warum kein Preis?“** im Stationsfenster (veraltet, Zahlung nicht im Profil, Betreiber/Land/Stromart/Leistung unbekannt, Tarif nicht zuordenbar, keine veröffentlichte Preisliste, Register ohne Tarif).
- **Belegung**: fließt nur in Empfehlungen ein, wenn der Ladebeginn ≤ 30 min nach jetzt liegt; sonst nur Anzeige („für späteren Ladebeginn ohne Aussagekraft“). Alternativen bei Vollbelegung nur mit belegtem Preis, Zahlungsweg, passender Leistung; sonst ausdrücklich „unverbindliche Möglichkeit“.
- **Open Data Hub Südtirol/Trentino** (CC0, ohne Registrierung, 3 Anfragen je Lauf): 1.028 öffentliche Stationen, ~720 mit aktueller Verfügbarkeit. Einträge ohne Ladepunktdaten werden mit OSM-/OCM-Stationen gleichen Standorts zusammengeführt (Belegung bleibt), statt sie zu verdrängen. Alperia und Neogy bleiben getrennt.

## Preisquellen
- **Wien Energie** (offiziell, wienenergie.at): Direct Payment 0,56 €/kWh AC/DC (Smartphone + Kreditkarte, nur Säulen mit QR-Code); Standzeitzuschläge City/Spot ab 5 h, Parking ab 12 h, DC ab 3 h, 0,05 €/min, max. 25 €, nachts 22–8 Uhr an City/Spot frei; Kartengebühr 9,90 €; Tarife bis 30.09.2027. **Tanke kWh GO/SMART/PRO 0,43/0,40/0,36 €/kWh, 0/5,90/29,90 €/Monat**: im statischen Seitentext nicht enthalten (Tarifrechner lädt per Skript) → als Prüfreferenz übernommen, unverbindlich (≈), nicht automatisch bestätigt.
- **EnBW**: offizielle Tarifseite – variable 56/59–89 ct/kWh gelten nur an Ladepunkten **anderer Betreiber** (die 2.10-Zuordnung „Eigennetz ≤ 0,89“ war falsch). Pressemitteilung: −2 ct an EnBW-Ladestationen ab 15.12.2026, Fremdnetz-Untergrenze 54 ct. Eigennetz S: 0,56 bis 14.12., 0,54 ab 15.12. (Grundwert aus Sekundärquelle → unverbindlich); M 0,44 / L 0,37 ab 15.12. als Prüfreferenz (absolute Werte nur in der App). Fremdnetz nur als Preisspanne, nie im Vergleich.

## Vorher-Nachher (live 2.10.2 → live 2.11.x; Ortssuche 10 km, 50 kWh, 15.12.2026 14:00, OCM-Zugang in allen 120 Suchen verfügbar)

### AC (11 kW)

| Profil | Ort | Stationen | bestätigt | ≈ | ≤ | veraltet | unbekannt | bestätigt % | Hauptursache ohne Preis (nachher) |
|---|---|---|---|---|---|---|---|---|---|
| 1 ohne Karten | Nürnberg | 499 | 378 | 21 | 0 | 29 | 71 | 75.8 → 75.8 | Preisquelle veraltet 29; nur OCM, kein Preis veröffentlicht/zugeordnet 28 |
| 1 ohne Karten | Fürth | 377 | 284 | 14 | 0 | 23 | 56 | 75.3 → 75.3 | nur OCM, kein Preis veröffentlicht/zugeordnet 25; Preisquelle veraltet 23 |
| 1 ohne Karten | Wien | 594 | 0 | 0 → **507** | 0 | 2 | 592 → **85** | 0 → 0 | Stromart unbekannt 36; Tarif nicht zuordenbar (Hinweis) 16 |
| 1 ohne Karten | Innsbruck | 80 | 0 | 0 | 0 | 1 | 79 | 0 → 0 | Tarif nicht zuordenbar (Hinweis) 30; Stromart unbekannt 20 |
| 1 ohne Karten | Udine | 34 | 0 | 0 | 0 | 1 | 33 | 0 → 0 | nur OCM, kein Preis veröffentlicht/zugeordnet 15; Stromart unbekannt 8 |
| 1 ohne Karten | Mestre | 61 | 0 | 0 | 0 | 4 | 57 | 0 → 0 | nur OCM, kein Preis veröffentlicht/zugeordnet 42; Stromart unbekannt 5 |
| 1 ohne Karten | Ljubljana | 32 | 9 | 1 | 3 | 0 | 19 | 28.1 → 28.1 | nur OCM, kein Preis veröffentlicht/zugeordnet 16; Tarif nicht zuordenbar (Hinweis) 3 |
| 1 ohne Karten | Zagreb | 16 | 3 | 0 | 0 | 0 | 13 | 18.8 → 18.8 | nur OCM, kein Preis veröffentlicht/zugeordnet 11; Tarif nicht zuordenbar (Hinweis) 1 |
| 1 ohne Karten | Zürich | 229 | 2 | 114 | 17 | 42 | 54 | 0.9 → 0.9 | Preisquelle veraltet 42; ch: Register ohne Tarif 34 |
| 1 ohne Karten | Basel | 352 | 54 | 221 | 2 | 6 | 69 | 15.3 → 15.3 | fr: Register ohne Tarif 27; ch: Register ohne Tarif 21 |
| 1 ohne Karten | Brüssel | 133 | 0 | 0 | 0 | 3 | 130 | 0 → 0 | nur OCM, kein Preis veröffentlicht/zugeordnet 84; Tarif nicht zuordenbar (Hinweis) 34 |
| 1 ohne Karten | Bozen | 53 → 61 | 0 | 0 | 0 | 28 → **27** | 25 → **34** | 0 → 0 | Preisquelle veraltet 27; nur OCM, kein Preis veröffentlicht/zugeordnet 12 |
| 2 Tesla+EWE Go+N-ERGIE | Nürnberg | 499 | 389 | 21 | 3 | 29 | 57 | 78 → 78 | Tarif nicht zuordenbar (Hinweis) 30; Preisquelle veraltet 29 |
| 2 Tesla+EWE Go+N-ERGIE | Fürth | 377 | 293 | 14 | 2 | 23 | 45 | 77.7 → 77.7 | Tarif nicht zuordenbar (Hinweis) 25; Preisquelle veraltet 23 |
| 2 Tesla+EWE Go+N-ERGIE | Wien | 594 | 0 | 1 → **508** | 0 | 2 | 591 → **84** | 0 → 0 | Tarif nicht zuordenbar (Hinweis) 39; Stromart unbekannt 36 |
| 2 Tesla+EWE Go+N-ERGIE | Innsbruck | 80 | 0 | 0 | 0 | 1 | 79 | 0 → 0 | Tarif nicht zuordenbar (Hinweis) 47; Stromart unbekannt 20 |
| 2 Tesla+EWE Go+N-ERGIE | Udine | 34 | 0 | 0 | 0 | 1 | 33 | 0 → 0 | Tarif nicht zuordenbar (Hinweis) 20; Stromart unbekannt 8 |
| 2 Tesla+EWE Go+N-ERGIE | Mestre | 61 | 0 | 0 | 0 | 4 | 57 | 0 → 0 | Tarif nicht zuordenbar (Hinweis) 47; Stromart unbekannt 5 |
| 2 Tesla+EWE Go+N-ERGIE | Ljubljana | 32 | 9 | 1 | 3 | 0 | 19 | 28.1 → 28.1 | Tarif nicht zuordenbar (Hinweis) 19 |
| 2 Tesla+EWE Go+N-ERGIE | Zagreb | 16 | 3 | 0 | 0 | 0 | 13 | 18.8 → 18.8 | Tarif nicht zuordenbar (Hinweis) 12; Betreiber unbekannt 1 |
| 2 Tesla+EWE Go+N-ERGIE | Zürich | 229 | 2 | 114 | 17 | 42 | 54 | 0.9 → 0.9 | Tarif nicht zuordenbar (Hinweis) 51; Preisquelle veraltet 42 |
| 2 Tesla+EWE Go+N-ERGIE | Basel | 352 | 54 | 221 | 2 | 6 | 69 | 15.3 → 15.3 | Tarif nicht zuordenbar (Hinweis) 59; Preisquelle veraltet 6 |
| 2 Tesla+EWE Go+N-ERGIE | Brüssel | 133 | 0 | 1 | 0 | 3 | 129 | 0 → 0 | Tarif nicht zuordenbar (Hinweis) 120; Leistung unbekannt 7 |
| 2 Tesla+EWE Go+N-ERGIE | Bozen | 53 → 61 | 0 | 0 | 0 | 28 → **27** | 25 → **34** | 0 → 0 | Preisquelle veraltet 27; Tarif nicht zuordenbar (Hinweis) 19 |
| 3 +MAINGAU/Aral/Shell | Nürnberg | 499 | 391 | 21 | 3 | 29 | 55 | 78.4 → 78.4 | Preisquelle veraltet 29; Tarif nicht zuordenbar (Hinweis) 28 |
| 3 +MAINGAU/Aral/Shell | Fürth | 377 | 295 | 14 | 2 | 23 | 43 | 78.2 → 78.2 | Preisquelle veraltet 23; Tarif nicht zuordenbar (Hinweis) 23 |
| 3 +MAINGAU/Aral/Shell | Wien | 594 | 62 → **0** | 1 → **508** | 3 → **0** | 2 | 526 → **84** | 10.4 → 0 | Tarif nicht zuordenbar (Hinweis) 39; Stromart unbekannt 36 |
| 3 +MAINGAU/Aral/Shell | Innsbruck | 80 | 1 → **0** | 0 | 0 | 1 | 78 → **79** | 1.3 → 0 | Tarif nicht zuordenbar (Hinweis) 47; Stromart unbekannt 20 |
| 3 +MAINGAU/Aral/Shell | Udine | 34 | 1 → **0** | 0 | 0 | 1 | 32 → **33** | 2.9 → 0 | Tarif nicht zuordenbar (Hinweis) 20; Stromart unbekannt 8 |
| 3 +MAINGAU/Aral/Shell | Mestre | 61 | 0 | 0 | 0 | 4 | 57 | 0 → 0 | Tarif nicht zuordenbar (Hinweis) 47; Stromart unbekannt 5 |
| 3 +MAINGAU/Aral/Shell | Ljubljana | 32 | 9 | 1 | 3 | 0 | 19 | 28.1 → 28.1 | Tarif nicht zuordenbar (Hinweis) 19 |
| 3 +MAINGAU/Aral/Shell | Zagreb | 16 | 3 | 0 | 0 | 0 | 13 | 18.8 → 18.8 | Tarif nicht zuordenbar (Hinweis) 12; Betreiber unbekannt 1 |
| 3 +MAINGAU/Aral/Shell | Zürich | 229 | 5 → **2** | 111 → **114** | 17 | 42 | 54 | 2.2 → 0.9 | Tarif nicht zuordenbar (Hinweis) 51; Preisquelle veraltet 42 |
| 3 +MAINGAU/Aral/Shell | Basel | 352 | 58 → **55** | 220 → **221** | 2 | 6 | 66 → **68** | 16.5 → 15.6 | Tarif nicht zuordenbar (Hinweis) 58; Preisquelle veraltet 6 |
| 3 +MAINGAU/Aral/Shell | Brüssel | 133 | 9 → **0** | 1 | 0 | 3 | 120 → **129** | 6.8 → 0 | Tarif nicht zuordenbar (Hinweis) 120; Leistung unbekannt 7 |
| 3 +MAINGAU/Aral/Shell | Bozen | 53 → 61 | 0 | 0 | 0 | 28 → **27** | 25 → **34** | 0 → 0 | Preisquelle veraltet 27; Tarif nicht zuordenbar (Hinweis) 19 |
| 4 +Enel (IT) | Udine | 34 | 10 → **9** | 0 | 5 | 0 | 19 → **20** | 29.4 → 26.5 | Tarif nicht zuordenbar (Hinweis) 12; Leistung unbekannt 4 |
| 4 +Enel (IT) | Mestre | 61 | 32 | 0 | 4 | 3 | 22 | 52.5 → 52.5 | Tarif nicht zuordenbar (Hinweis) 16; Preisquelle veraltet 3 |
| 4 +Enel (IT) | Bozen | 53 → 61 | 1 | 0 | 0 | 28 → **27** | 24 → **33** | 1.9 → 1.6 | Preisquelle veraltet 27; Tarif nicht zuordenbar (Hinweis) 18 |
| 5 +Tanke kWh GO (Wien) | Wien | 594 | 62 → **0** | 1 → **509** | 3 → **0** | 2 | 526 → **83** | 10.4 → 0 | Tarif nicht zuordenbar (Hinweis) 39; Stromart unbekannt 36 |

### DC ab 50 kW

| Profil | Ort | Stationen | bestätigt | ≈ | ≤ | veraltet | unbekannt | bestätigt % | Hauptursache ohne Preis (nachher) |
|---|---|---|---|---|---|---|---|---|---|
| 1 ohne Karten | Nürnberg | 110 | 64 | 20 | 0 | 1 | 25 | 58.2 → 58.2 | Stromart unbekannt 18; Zahlungsweg nicht im Profil 2 |
| 1 ohne Karten | Fürth | 77 | 45 | 14 | 0 | 1 | 17 | 58.4 → 58.4 | Stromart unbekannt 10; Zahlungsweg nicht im Profil 2 |
| 1 ohne Karten | Wien | 59 | 1 | 0 → **14** | 0 | 1 | 57 → **43** | 1.7 → 1.7 | nur OSM, kein Preis veröffentlicht/zugeordnet 31; Leistung unbekannt 5 |
| 1 ohne Karten | Innsbruck | 46 | 0 | 0 | 0 | 2 | 44 | 0 → 0 | Stromart unbekannt 20; nur OSM, kein Preis veröffentlicht/zugeordnet 12 |
| 1 ohne Karten | Udine | 19 | 0 | 0 | 1 | 1 | 17 | 0 → 0 | nur OCM, kein Preis veröffentlicht/zugeordnet 15; Preisquelle veraltet 1 |
| 1 ohne Karten | Mestre | 19 → 22 | 0 | 0 | 0 | 1 | 18 → **21** | 0 → 0 | nur OCM, kein Preis veröffentlicht/zugeordnet 16; Stromart unbekannt 3 |
| 1 ohne Karten | Ljubljana | 6 | 3 | 0 | 0 | 0 | 3 | 50 → 50 | nur OCM, kein Preis veröffentlicht/zugeordnet 2; Zahlungsweg nicht im Profil 1 |
| 1 ohne Karten | Zagreb | 12 | 4 | 0 | 0 | 1 | 7 | 33.3 → 33.3 | nur OCM, kein Preis veröffentlicht/zugeordnet 4; Tarif nicht zuordenbar (Hinweis) 3 |
| 1 ohne Karten | Zürich | 69 | 6 | 9 | 11 | 3 | 40 | 8.7 → 8.7 | ch: Register ohne Tarif 35; Preisquelle veraltet 3 |
| 1 ohne Karten | Basel | 89 | 18 | 36 | 4 | 3 | 28 | 20.2 → 20.2 | fr: Register ohne Tarif 9; Land unbekannt 7 |
| 1 ohne Karten | Brüssel | 17 | 0 | 0 | 1 | 3 | 13 | 0 → 0 | nur OCM, kein Preis veröffentlicht/zugeordnet 6; Zahlungsweg nicht im Profil 3 |
| 1 ohne Karten | Bozen | 27 → 32 | 6 | 0 | 0 | 17 | 4 → **9** | 22.2 → 18.8 | Preisquelle veraltet 17; Stromart unbekannt 5 |
| 2 Tesla+EWE Go+N-ERGIE | Nürnberg | 110 | 69 | 17 | 3 | 1 | 20 | 62.7 → 62.7 | Stromart unbekannt 15; Tarif nicht zuordenbar (Hinweis) 3 |
| 2 Tesla+EWE Go+N-ERGIE | Fürth | 77 | 48 | 13 | 2 | 1 | 13 | 62.3 → 62.3 | Stromart unbekannt 8; Tarif nicht zuordenbar (Hinweis) 4 |
| 2 Tesla+EWE Go+N-ERGIE | Wien | 59 | 1 | 3 → **17** | 0 | 1 | 54 → **40** | 1.7 → 1.7 | Tarif nicht zuordenbar (Hinweis) 35; Leistung unbekannt 5 |
| 2 Tesla+EWE Go+N-ERGIE | Innsbruck | 46 | 0 | 2 | 0 | 0 | 44 | 0 → 0 | Tarif nicht zuordenbar (Hinweis) 20; Stromart unbekannt 20 |
| 2 Tesla+EWE Go+N-ERGIE | Udine | 19 | 0 | 1 | 1 | 1 | 16 | 0 → 0 | Tarif nicht zuordenbar (Hinweis) 15; Preisquelle veraltet 1 |
| 2 Tesla+EWE Go+N-ERGIE | Mestre | 19 → 22 | 0 | 1 | 0 | 0 | 18 → **21** | 0 → 0 | Tarif nicht zuordenbar (Hinweis) 17; Stromart unbekannt 3 |
| 2 Tesla+EWE Go+N-ERGIE | Ljubljana | 6 | 3 | 1 | 0 | 0 | 2 | 50 → 50 | Tarif nicht zuordenbar (Hinweis) 2 |
| 2 Tesla+EWE Go+N-ERGIE | Zagreb | 12 | 4 | 0 | 0 | 1 | 7 | 33.3 → 33.3 | Tarif nicht zuordenbar (Hinweis) 7; Preisquelle veraltet 1 |
| 2 Tesla+EWE Go+N-ERGIE | Zürich | 69 | 6 | 10 | 11 | 3 | 39 | 8.7 → 8.7 | Tarif nicht zuordenbar (Hinweis) 38; Preisquelle veraltet 3 |
| 2 Tesla+EWE Go+N-ERGIE | Basel | 89 | 18 | 39 | 4 | 3 | 25 | 20.2 → 20.2 | Tarif nicht zuordenbar (Hinweis) 13; Land unbekannt 7 |
| 2 Tesla+EWE Go+N-ERGIE | Brüssel | 17 | 0 | 3 | 1 | 3 | 10 | 0 → 0 | Tarif nicht zuordenbar (Hinweis) 10; Preisquelle veraltet 3 |
| 2 Tesla+EWE Go+N-ERGIE | Bozen | 27 → 32 | 6 | 1 | 0 | 16 | 4 → **9** | 22.2 → 18.8 | Preisquelle veraltet 16; Stromart unbekannt 5 |
| 3 +MAINGAU/Aral/Shell | Nürnberg | 110 | 69 | 17 | 3 | 1 | 20 | 62.7 → 62.7 | Stromart unbekannt 15; Tarif nicht zuordenbar (Hinweis) 3 |
| 3 +MAINGAU/Aral/Shell | Fürth | 77 | 48 | 13 | 2 | 1 | 13 | 62.3 → 62.3 | Stromart unbekannt 8; Tarif nicht zuordenbar (Hinweis) 4 |
| 3 +MAINGAU/Aral/Shell | Wien | 59 | 8 → **1** | 3 → **17** | 0 | 1 | 47 → **40** | 13.6 → 1.7 | Tarif nicht zuordenbar (Hinweis) 35; Leistung unbekannt 5 |
| 3 +MAINGAU/Aral/Shell | Innsbruck | 46 | 0 | 2 | 0 | 0 | 44 | 0 → 0 | Tarif nicht zuordenbar (Hinweis) 20; Stromart unbekannt 20 |
| 3 +MAINGAU/Aral/Shell | Udine | 19 | 0 | 1 | 1 | 1 | 16 | 0 → 0 | Tarif nicht zuordenbar (Hinweis) 15; Preisquelle veraltet 1 |
| 3 +MAINGAU/Aral/Shell | Mestre | 19 → 22 | 0 | 1 | 0 | 0 | 18 → **21** | 0 → 0 | Tarif nicht zuordenbar (Hinweis) 17; Stromart unbekannt 3 |
| 3 +MAINGAU/Aral/Shell | Ljubljana | 6 | 3 | 1 | 0 | 0 | 2 | 50 → 50 | Tarif nicht zuordenbar (Hinweis) 2 |
| 3 +MAINGAU/Aral/Shell | Zagreb | 12 | 4 | 0 | 0 | 1 | 7 | 33.3 → 33.3 | Tarif nicht zuordenbar (Hinweis) 7; Preisquelle veraltet 1 |
| 3 +MAINGAU/Aral/Shell | Zürich | 69 | 9 → **6** | 7 → **10** | 11 | 3 | 39 | 13 → 8.7 | Tarif nicht zuordenbar (Hinweis) 38; Preisquelle veraltet 3 |
| 3 +MAINGAU/Aral/Shell | Basel | 89 | 21 → **19** | 38 → **39** | 4 | 3 | 23 → **24** | 23.6 → 21.3 | Tarif nicht zuordenbar (Hinweis) 12; Land unbekannt 7 |
| 3 +MAINGAU/Aral/Shell | Brüssel | 17 | 5 → **0** | 3 | 1 | 3 | 5 → **10** | 29.4 → 0 | Tarif nicht zuordenbar (Hinweis) 10; Preisquelle veraltet 3 |
| 3 +MAINGAU/Aral/Shell | Bozen | 27 → 32 | 6 | 1 | 0 | 16 | 4 → **9** | 22.2 → 18.8 | Preisquelle veraltet 16; Stromart unbekannt 5 |
| 4 +Enel (IT) | Udine | 19 | 7 | 1 | 3 | 0 | 8 | 36.8 → 36.8 | Tarif nicht zuordenbar (Hinweis) 8 |
| 4 +Enel (IT) | Mestre | 19 → 22 | 13 | 1 → **2** | 1 → **3** | 0 | 4 | 68.4 → 59.1 | Tarif nicht zuordenbar (Hinweis) 4 |
| 4 +Enel (IT) | Bozen | 27 → 32 | 7 | 1 | 0 | 16 | 3 → **8** | 25.9 → 21.9 | Preisquelle veraltet 16; Stromart unbekannt 5 |
| 5 +Tanke kWh GO (Wien) | Wien | 59 | 8 → **1** | 3 → **17** | 0 | 1 | 47 → **40** | 13.6 → 1.7 | Tarif nicht zuordenbar (Hinweis) 35; Leistung unbekannt 5 |

### AC und DC gemeinsam

| Profil | Ort | Stationen | bestätigt | ≈ | ≤ | veraltet | unbekannt | bestätigt % | Hauptursache ohne Preis (nachher) |
|---|---|---|---|---|---|---|---|---|---|
| 1 ohne Karten | Nürnberg | 554 | 418 | 32 | 0 | 29 | 75 | 75.5 → 75.5 | Preisquelle veraltet 29; nur OCM, kein Preis veröffentlicht/zugeordnet 28 |
| 1 ohne Karten | Fürth | 417 | 310 | 23 | 0 | 23 | 61 | 74.3 → 74.3 | nur OCM, kein Preis veröffentlicht/zugeordnet 25; Preisquelle veraltet 23 |
| 1 ohne Karten | Wien | 646 | 1 | 0 → **518** | 0 | 3 | 642 → **124** | 0.2 → 0.2 | nur OSM, kein Preis veröffentlicht/zugeordnet 46; Stromart unbekannt 36 |
| 1 ohne Karten | Innsbruck | 96 | 0 | 0 | 0 | 3 | 93 | 0 → 0 | Tarif nicht zuordenbar (Hinweis) 30; nur OSM, kein Preis veröffentlicht/zugeordnet 22 |
| 1 ohne Karten | Udine | 41 | 0 | 0 | 1 | 1 | 39 | 0 → 0 | nur OCM, kein Preis veröffentlicht/zugeordnet 19; Stromart unbekannt 8 |
| 1 ohne Karten | Mestre | 71 | 0 | 0 | 0 | 5 | 66 | 0 → 0 | nur OCM, kein Preis veröffentlicht/zugeordnet 49; Preisquelle veraltet 5 |
| 1 ohne Karten | Ljubljana | 36 | 10 | 1 | 3 | 1 | 21 | 27.8 → 27.8 | nur OCM, kein Preis veröffentlicht/zugeordnet 17; Tarif nicht zuordenbar (Hinweis) 3 |
| 1 ohne Karten | Zagreb | 22 | 4 | 0 | 0 | 1 | 17 | 18.2 → 18.2 | nur OCM, kein Preis veröffentlicht/zugeordnet 12; Tarif nicht zuordenbar (Hinweis) 4 |
| 1 ohne Karten | Zürich | 262 | 7 | 119 | 28 | 46 | 62 | 2.7 → 2.7 | Preisquelle veraltet 46; ch: Register ohne Tarif 40 |
| 1 ohne Karten | Basel | 397 | 68 | 239 | 6 | 9 | 75 | 17.1 → 17.1 | fr: Register ohne Tarif 28; ch: Register ohne Tarif 22 |
| 1 ohne Karten | Brüssel | 140 | 0 | 0 | 1 | 6 | 133 | 0 → 0 | nur OCM, kein Preis veröffentlicht/zugeordnet 85; Tarif nicht zuordenbar (Hinweis) 34 |
| 1 ohne Karten | Bozen | 72 → 130 | 6 | 0 | 0 → **33** | 39 → **38** | 27 → **53** | 8.3 → 4.6 | Preisquelle veraltet 38; Stromart unbekannt 21 |
| 2 Tesla+EWE Go+N-ERGIE | Nürnberg | 554 | 434 | 29 | 3 | 29 | 59 | 78.3 → 78.3 | Tarif nicht zuordenbar (Hinweis) 32; Preisquelle veraltet 29 |
| 2 Tesla+EWE Go+N-ERGIE | Fürth | 417 | 322 | 22 | 2 | 23 | 48 | 77.2 → 77.2 | Tarif nicht zuordenbar (Hinweis) 28; Preisquelle veraltet 23 |
| 2 Tesla+EWE Go+N-ERGIE | Wien | 646 | 1 | 3 → **521** | 0 | 3 | 639 → **121** | 0.2 → 0.2 | Tarif nicht zuordenbar (Hinweis) 72; Stromart unbekannt 36 |
| 2 Tesla+EWE Go+N-ERGIE | Innsbruck | 96 | 0 | 2 | 0 | 1 | 93 | 0 → 0 | Tarif nicht zuordenbar (Hinweis) 59; Stromart unbekannt 20 |
| 2 Tesla+EWE Go+N-ERGIE | Udine | 41 | 0 | 1 | 1 | 1 | 38 | 0 → 0 | Tarif nicht zuordenbar (Hinweis) 24; Stromart unbekannt 8 |
| 2 Tesla+EWE Go+N-ERGIE | Mestre | 71 | 0 | 1 | 0 | 4 | 66 | 0 → 0 | Tarif nicht zuordenbar (Hinweis) 55; Stromart unbekannt 5 |
| 2 Tesla+EWE Go+N-ERGIE | Ljubljana | 36 | 10 | 2 | 3 | 1 | 20 | 27.8 → 27.8 | Tarif nicht zuordenbar (Hinweis) 20; Preisquelle veraltet 1 |
| 2 Tesla+EWE Go+N-ERGIE | Zagreb | 22 | 4 | 0 | 0 | 1 | 17 | 18.2 → 18.2 | Tarif nicht zuordenbar (Hinweis) 16; Betreiber unbekannt 1 |
| 2 Tesla+EWE Go+N-ERGIE | Zürich | 262 | 7 | 120 | 28 | 46 | 61 | 2.7 → 2.7 | Tarif nicht zuordenbar (Hinweis) 58; Preisquelle veraltet 46 |
| 2 Tesla+EWE Go+N-ERGIE | Basel | 397 | 68 | 242 | 6 | 9 | 72 | 17.1 → 17.1 | Tarif nicht zuordenbar (Hinweis) 61; Preisquelle veraltet 9 |
| 2 Tesla+EWE Go+N-ERGIE | Brüssel | 140 | 0 | 3 | 1 | 6 | 130 | 0 → 0 | Tarif nicht zuordenbar (Hinweis) 121; Leistung unbekannt 7 |
| 2 Tesla+EWE Go+N-ERGIE | Bozen | 72 → 130 | 6 | 1 | 0 → **33** | 38 → **37** | 27 → **53** | 8.3 → 4.6 | Preisquelle veraltet 37; Stromart unbekannt 21 |
| 3 +MAINGAU/Aral/Shell | Nürnberg | 554 | 436 | 29 | 3 | 29 | 57 | 78.7 → 78.7 | Tarif nicht zuordenbar (Hinweis) 30; Preisquelle veraltet 29 |
| 3 +MAINGAU/Aral/Shell | Fürth | 417 | 324 | 22 | 2 | 23 | 46 | 77.7 → 77.7 | Tarif nicht zuordenbar (Hinweis) 26; Preisquelle veraltet 23 |
| 3 +MAINGAU/Aral/Shell | Wien | 646 | 68 → **1** | 3 → **521** | 3 → **0** | 3 | 569 → **121** | 10.5 → 0.2 | Tarif nicht zuordenbar (Hinweis) 72; Stromart unbekannt 36 |
| 3 +MAINGAU/Aral/Shell | Innsbruck | 96 | 1 → **0** | 2 | 0 | 1 | 92 → **93** | 1 → 0 | Tarif nicht zuordenbar (Hinweis) 59; Stromart unbekannt 20 |
| 3 +MAINGAU/Aral/Shell | Udine | 41 | 1 → **0** | 1 | 1 | 1 | 37 → **38** | 2.4 → 0 | Tarif nicht zuordenbar (Hinweis) 24; Stromart unbekannt 8 |
| 3 +MAINGAU/Aral/Shell | Mestre | 71 | 0 | 1 | 0 | 4 | 66 | 0 → 0 | Tarif nicht zuordenbar (Hinweis) 55; Stromart unbekannt 5 |
| 3 +MAINGAU/Aral/Shell | Ljubljana | 36 | 10 | 2 | 3 | 1 | 20 | 27.8 → 27.8 | Tarif nicht zuordenbar (Hinweis) 20; Preisquelle veraltet 1 |
| 3 +MAINGAU/Aral/Shell | Zagreb | 22 | 4 | 0 | 0 | 1 | 17 | 18.2 → 18.2 | Tarif nicht zuordenbar (Hinweis) 16; Betreiber unbekannt 1 |
| 3 +MAINGAU/Aral/Shell | Zürich | 262 | 10 → **7** | 117 → **120** | 28 | 46 | 61 | 3.8 → 2.7 | Tarif nicht zuordenbar (Hinweis) 58; Preisquelle veraltet 46 |
| 3 +MAINGAU/Aral/Shell | Basel | 397 | 72 → **69** | 241 → **242** | 6 | 9 | 69 → **71** | 18.1 → 17.4 | Tarif nicht zuordenbar (Hinweis) 60; Preisquelle veraltet 9 |
| 3 +MAINGAU/Aral/Shell | Brüssel | 140 | 9 → **0** | 3 | 1 | 6 | 121 → **130** | 6.4 → 0 | Tarif nicht zuordenbar (Hinweis) 121; Leistung unbekannt 7 |
| 3 +MAINGAU/Aral/Shell | Bozen | 72 → 130 | 6 | 1 | 0 → **33** | 38 → **37** | 27 → **53** | 8.3 → 4.6 | Preisquelle veraltet 37; Stromart unbekannt 21 |
| 4 +Enel (IT) | Udine | 41 | 13 → **12** | 1 | 7 | 0 | 20 → **21** | 31.7 → 29.3 | Tarif nicht zuordenbar (Hinweis) 13; Leistung unbekannt 4 |
| 4 +Enel (IT) | Mestre | 71 | 36 | 1 → **2** | 5 → **4** | 3 | 26 | 50.7 → 50.7 | Tarif nicht zuordenbar (Hinweis) 20; Preisquelle veraltet 3 |
| 4 +Enel (IT) | Bozen | 72 → 130 | 7 | 1 | 0 → **40** | 38 → **37** | 26 → **45** | 9.7 → 5.4 | Preisquelle veraltet 37; Tarif nicht zuordenbar (Hinweis) 20 |
| 5 +Tanke kWh GO (Wien) | Wien | 646 | 68 → **1** | 3 → **522** | 3 → **0** | 3 | 569 → **120** | 10.5 → 0.2 | Tarif nicht zuordenbar (Hinweis) 72; Stromart unbekannt 36 |

OCM-Zugang nachher: {'ok': 120} · vorher: {'ok': 120}

## Tests
- Unit 89/89 (CI, Gerätezeit UTC und Europe/Berlin); neu q211: TankE DE vs. TANKE Wien Energie, Wien Energie vs. TANKE Wien Energie (inkl. OCM-ID), gleiche Namen in anderen Ländern, deutsche Tarife an AT-Ladepunkten, MAINGAU an/aus, Direct Payment vs. Vertrag, bekannte/unbekannte Leistung, Standzeitzuschläge mit Obergrenze, EnBW Eigen-/Fremdnetz, Tarifwechsel 15.12.2026, regelweise Prüfung, Zukunftsplanung bei Vollbelegung, Ersatzlader mit ungeklärter Zahlung, Doppelungen OCM/ODH, Belegung bei unbekannter Stromart.
- Browser (iPhone-Emulation) live: acceptance211, acceptance210, acceptance29, acceptance28 ALLE OK. Wien feste Suche 594 Stationen vs. dynamische Kartensuche (verschobener Ausschnitt) 325 Stationen – unterschiedliche Fläche, gleiche Logik.
- Kein Praxistest auf einem echten iPhone durch mich.
