# Abnahme 2.19.0 – regionale Datenqualität, Preisqualität, Belib' (16.12.2026)

Browserprüfungen im Emulator (Playwright/Chromium), keine echte Geräteprüfung. Vorher (2.18, `main`) und nachher (2.19) am selben Tag gegen dieselben Live-Daten; 2.19 zusätzlich mit FR-Kacheln (Marke/Belib') und Tarifstatus aus dem GitHub-Runner (Zweig eu-probe). Messung mit korrigiertem Skript: 10 km Umkreis, 50 kWh, 15.12.2026 14:00, Kernprofil.

## Tests
- `node --test tests/*.test.mjs`: 147 bestanden, 0 fehlgeschlagen (neu `q219`)
- Pipeline: `test_fr.py` (12 Prüfungen, neu: 22 kW mit Typ 2 + CCS = AC), `test_qwello.py`, `test_mobilithek.py` OK
- Tarifprüfung CI (Runner): `belib/visiteur`, `eze/app`, `enovos/app` alle Prüfangaben bestätigt
- Browser 2.19: `teslaT-e2e` ALLE OK (Tesla-T erhalten), `t2131` ALLE OK, gezielte Belib-Prüfung Paris (Preis, Zeittarif, Kartenmarker mit *), keine JS-Fehler

## 1. Regionale Datenqualität (Franken)
Alle Stationen der 7 Orte (Umkreis 10 km, entdoppelt 1.139) einzeln ausgewertet (`franken-grey`-Auszug): Betreiber, Quelle, Tarifzuordnung, Zahlungsweg, Zugang, Leistung, nächste Registerstation.

Gefundene allgemeingültige Fehler und Korrekturen:
1. **AFIR-Tarifalter falsch gedeutet.** OCPI `last_updated` ist der Zeitpunkt der letzten Tarifänderung, nicht die Gültigkeit. Ein im aktuellen Feed weiter gemeldeter Tarif galt nach 90 Tagen als „unverbindlich“, nach 365 Tagen als „veraltet“. Neu: ≤ 1 Jahr bestätigt, 1–2 Jahre unverbindlich („vor Ort prüfen“), > 2 Jahre veraltet (z. B. ChargePoint-Tarif von 2018). Diese Regel erklärt den Großteil der Zuwächse (z. B. Hannover/enercity) – keine neue Preisquelle.
2. **Kartenanbieter als Betreiber.** OCM/OSM nennen oft Roaming-/Kartennetze (Shell Recharge, ChargeIT, Charge & Fuel, ladenetz.de, TheNewMotion, intercharge …) statt des Betreibers; solche Einträge ≤ 80 m (OCM) bzw. ≤ 100 m (OSM) von einer Registerstation gelten jetzt als Dublette.
3. **Katalog-Eigennetz als „eigene Ablesung“ gekennzeichnet** (seit 2.17): Feld `own` bedeutet bei Tarifkatalog-Angeboten „Eigennetz des Betreibers“; Badge, Vorrang und Klasse verwendeten es fälschlich als persönliche Ablesung. Neu: eigenes Feld `userEntry`.
4. **Messskript 2.18** ignorierte 10 km/50 kWh/Zeitpunkt (Zeilenkommentar) und las bei einer Suche den Zustand der vorherigen (Hannover = Hamburg). Beides behoben (Ortsprüfung, Nachmessung); Korrekturhinweis in ABNAHME-2.18.md.

N-ERGIE und LadeVerbundPlus haben in den 7 Orten keine Preislücke. Verbleibende Lücken nach Betreiber und Anzahl: `NEXT.md` → `franken_preisluecken_2_19` (reev 38, Shell Recharge 20, Betreiber unbekannt 17, ChargePoint 8, ALDI 7 u. a.).

### Franken vorher → nachher (Kernprofil)
| Ort | Modus | Stationen | bestätigt | ≈ | ≤ | veraltet | ohne Preis |
|---|---|---|---|---|---|---|---|
| Nürnberg | ALL | 557 → 556 | 435 → 460 | 28 → 15 | 3 | 30 → 18 | 61 → 60 |
| Nürnberg | AC | 502 → 501 | 389 → 410 | 21 → 13 | 3 | 30 → 17 | 59 → 58 |
| Nürnberg | DC | 111 → 110 | 70 → 84 | 16 → 2 | 3 | 1 | 21 → 20 |
| Fürth | ALL | 419 | 323 → 341 | 21 → 11 | 2 | 23 → 15 | 50 |
| Fürth | AC | 379 | 293 → 307 | 14 → 9 | 2 | 23 → 14 | 47 |
| Fürth | DC | 77 | 49 → 59 | 12 → 2 | 2 | 1 | 13 |
| Erlangen | ALL | 221 | 144 → 151 | 8 → 3 | 0 | 17 → 15 | 52 |
| Erlangen | AC | 198 | 130 → 134 | 4 → 2 | 0 | 16 → 14 | 48 |
| Erlangen | DC | 54 | 20 → 25 | 6 → 1 | 0 | 2 | 26 |
| Forchheim | ALL | 79 | 57 | 2 | 0 | 0 | 20 |
| Forchheim | AC | 64 | 45 | 1 | 0 | 0 | 18 |
| Forchheim | DC | 28 | 14 | 1 | 0 | 0 | 13 |
| Bamberg | ALL | 115 | 79 → 82 | 3 | 1 | 6 → 3 | 26 |
| Bamberg | AC | 99 | 66 → 68 | 2 → 3 | 1 | 6 → 3 | 24 |
| Bamberg | DC | 32 | 18 → 21 | 3 → 0 | 1 | 0 | 10 |
| Frensdorf | ALL | 77 | 42 → 44 | 2 | 0 | 6 → 4 | 27 |
| Frensdorf | AC | 71 | 37 → 39 | 2 | 0 | 6 → 4 | 26 |
| Frensdorf | DC | 14 | 5 → 6 | 1 → 0 | 0 | 0 | 8 |
| Schweinfurt | ALL | 143 → 142 | 108 → 113 | 6 → 2 | 0 | 1 → 0 | 28 → 27 |
| Schweinfurt | AC | 124 → 123 | 93 → 95 | 2 → 1 | 0 | 1 → 0 | 28 → 27 |
| Schweinfurt | DC | 40 → 39 | 22 → 26 | 5 → 1 | 0 | 0 | 13 → 12 |

Franken gesamt (entdoppelt, 1.139 Stationen): bestätigt 831 → 874, unverbindlich 50 → 27, veraltet 56 → 36, ohne Preis 200 → 198.

### Weitere Orte (ALL, Kernprofil)

| Ort (ALL) | bestätigt 2.18 → 2.19 |
|---|---|
| Würzburg | 181 → 188 (≈ 9 → 8, veraltet 8 → 2, ohne Preis 42 → 42) |
| Regensburg | 88 → 95 (≈ 9 → 8, veraltet 10 → 4, ohne Preis 153 → 153) |
| München | 738 → 769 (≈ 37 → 19, veraltet 23 → 10, ohne Preis 240 → 240) |
| Stuttgart | 557 → 624 (≈ 69 → 13, veraltet 28 → 17, ohne Preis 318 → 318) |
| Frankfurt am Main | 308 → 331 (≈ 26 → 19, veraltet 34 → 18, ohne Preis 175 → 175) |
| Köln | 612 → 642 (≈ 32 → 7, veraltet 21 → 16, ohne Preis 118 → 118) |
| Düsseldorf | 770 → 804 (≈ 37 → 8, veraltet 25 → 20, ohne Preis 127 → 127) |
| Berlin | 1343 → 1356 (≈ 16 → 7, veraltet 30 → 26, ohne Preis 618 → 618) |
| Hamburg | 1067 → 1075 (≈ 15 → 16, veraltet 64 → 55, ohne Preis 370 → 370) |
| Hannover | 194 → 734 (≈ 545 → 11, veraltet 19 → 13, ohne Preis 339 → 339) |
| Leipzig | 131 → 138 (≈ 9 → 12, veraltet 14 → 4, ohne Preis 288 → 288) |
| Dresden | 211 → 217 (≈ 8 → 4, veraltet 7 → 5, ohne Preis 87 → 86) |
| Paris | 46 → 52 (≈ 7 → 481, veraltet 28 → 9, ohne Preis 1858 → 1393) |
| Straßburg | 54 → 57 (≈ 5 → 5, veraltet 6 → 2, ohne Preis 329 → 329) |
| Luxembourg Ville | 0 → 0 (≈ 1 → 1, veraltet 1 → 1, ohne Preis 69 → 69) |

`tests/coverage-compare.mjs`: **49 besser · 17 gleich · 0 Regression** (22 Orte × AC/DC/ALL).

## 2. Preisqualität
- Sechs Klassen durchgängig (Karte, Liste, Planung, Statistik): bestätigt · **✎ eigene Ablesung** (neu, nie „bestätigt“, eigener Kartenrand, eigene Statistikzeile) · ≈ unverbindlich · ≤ Obergrenze · veraltet · unbekannt.
- Eigene Ablesungen erhöhen die Zahl bestätigter Preise nicht mehr (`priceClass` → `own`; Planer-Anteil „bestätigt“ und „nur bestätigte Preise“ ohne sie; Risikoaufschlag 0,05 €/kWh).
- „Quellen & Datenstand“: widersprüchliche Erklärung (BESTÄTIGT = „bzw. selbst abgelesen, ≤ 30 Tage“) ersetzt durch die tatsächlichen Regeln je Klasse.
- Kartenpreis bei Zeit-/Startgebühren: effektiver Preis je kWh für die geschätzte Ladedauer, mit * gekennzeichnet (Legende ergänzt).

## 3. Qwello und EZE
- **Qwello:** Infrastrukturgebühr läuft laut Qwello, solange das Fahrzeug verbunden ist → Gesamtkosten gelten bei Abstecken direkt nach Ladeende (im Hinweis genannt). Nachtdeckel aus dem Tarif je Station: Berlin 301 Säulen ohne Deckel (Feed ohne Nachtelement, entspricht „In Berlin gilt die Nachtdeckelung nicht“), übrige Städte mit 3,60 €-Deckel 21–7 Uhr; Hinweis „ohne Nachtdeckelung (z. B. Berlin)“. Datenherkunft: `tariff.qwello.eu/data/<Land>.json`, von qwello.de/de/preise geladen (CloudFront/S3, täglich aktualisiert); Nutzungsbedingungen: `qwello.de/de/terms` und `/de/charging-terms` liefern ohne Cookie-Zustimmung keinen Text, eine Datennutzungsregel ist nicht veröffentlicht. Aktivierungsstatus unverändert (`QWELLO_FEED`, Standard an).
- **EZE:** Preise (0,38 €/kWh, 1,20 €/h bzw. 0,60 €/h nach Ladebeginn) weiter automatisch bestätigt; Abrechnung der Zeitgebühr (Takt, Lade- oder Anschlussdauer) nicht veröffentlicht, die App-Texte nennen nur „pro Stunde“ → Klasse „unverbindlich“, keine bestätigten Gesamtkosten.

## 4. Paris – Belib'
Preisliste ab 07.12.2026 (PDF, automatisch geprüft): Besucher FLEX 7 kW 0,35 €/kWh + 0,58 €/15 min, BOOST 22 kW 2,30 €/15 min, BOOST+ 50 kW 0,42 €/min, nach 14 h 10 €/h (Hinweis). Zuordnung über die IRVE-Marke `nom_enseigne = Belib'` (Betreiber TotalEnergies; andere Marken desselben Betreibers erhalten keinen Belib-Tarif). Zeittarife rechnen mit der Fahrzeugleistung: Model 3 an BOOST 30 kWh in 184 min = 28,23 € (≈ 0,84 €/kWh). Register meldet BOOST-Punkte teils mit CCS-Kennung → Pipeline wertet 22-kW-Punkte mit Typ-2-Steckdose als AC. Zahlungsweg für Besucher in der Preisliste nicht genannt → Preise „unverbindlich“ bis zum Zahlungsnachweis. Paris: Preisabdeckung 4,1 → 28,8 %.

## 5. Statistik ohne Doppelzählungen
`tests/coverage-totals.mjs` (neu): Landessummen je Station nur einmal (Modus ALL, Stations-IDs).
- Überlappende Suchkreise (Nürnberg/Fürth/Erlangen u. a.): Zeilensumme DE 11.780 Stationen, entdoppelt 11.361 (419 doppelt).
- Ladearten: AC-, DC- und ALL-Zeilen sind Teilmengen derselben Stationen und werden nie addiert.
- Zahlungsprofile: je Messdatei genau ein Profil; Profile werden nicht summiert.

### Deutschland/Frankreich entdoppelt (19 bzw. 2 Orte, ALL)
Vorher (2.18):
| Land | Zeilensumme (Stationen / bestätigt) | entdoppelt (Stationen / bestätigt / eigene / ≈ / ≤ / veraltet / ohne Preis) | Anteil bestätigt |
|---|---|---|---|
| DE | 11783 / 7388 | 11364 / 7073 / 0 / 863 / 6 / 340 / 3082 | 62.2 % |
| FR | 2378 / 100 | 2327 / 60 / 0 / 9 / 45 / 33 / 2180 | 2.6 % |
| LU | 71 / 0 | 71 / 0 / 0 / 1 / 0 / 1 / 69 | 0.0 % |

Nachher (2.19):
| Land | Zeilensumme (Stationen / bestätigt) | entdoppelt (Stationen / bestätigt / eigene / ≈ / ≤ / veraltet / ohne Preis) | Anteil bestätigt |
|---|---|---|---|
| DE | 11780 / 8221 | 11361 / 7890 / 0 / 160 / 6 / 226 / 3079 | 69.4 % |
| FR | 2380 / 109 | 2329 / 66 / 0 / 485 / 52 / 11 / 1715 | 2.8 % |
| LU | 71 / 0 | 71 / 0 / 0 / 1 / 0 / 1 / 69 | 0.0 % |

## Offen
Rechercheaufträge und Preislücken je Betreiber: `NEXT.md`.
