# Abnahme 2.12 (veröffentlicht als 2.12.2, 14.12.2026)

Live: https://bunomito-cloud.github.io/chargecompare/ · Cache `cc2-shell-v2.12.2` · Sicherung vorher `sicherung-2.11-stabil` (= 2.11.2), neu `sicherung-2.12-stabil`.

## Primärquellen
- **Wien Energie** – Preis- und Informationsblatt „Tarif - Tanke kWh“ ab 01.10.2026 (dauerhaft ohne Token abrufbar: https://dokumente.wienenergie.at/wp-content/uploads/Preisblatt_Tank_kWh_GO_SMART_PRO-1.10.2026.pdf): GO/SMART/PRO 0,430/0,400/0,360 €/kWh AC und DC, Grundgebühr –/5,90/29,90 €/Monat; Partnernetz (Roaming) 0,700 €/kWh; Standzeitzuschlag 0,050 €/min (AC City/Spot ab 5 h, Parking ab 12 h; DC ab 3 h; max. 25 €; nachts 22–8 Uhr an City/Spot frei); Ladekartengebühr 9,90 € einmalig (nicht je Ladevorgang, nicht bei Direct Payment); Ersatzkarte 20 €; befristet bis 30.09.2027, Kündigung 4 Wochen zum Monatsende. Automatische PDF-Prüfung zeilen- und spaltengenau; Gegenprobe (SMART mit 0,430) wird abgelehnt.
- **Direct Payment**: Offizielle FAQ (aktualisiert 07.12.2026): „an allen öffentlich zugänglichen Ladesäulen … bezahlt wird mit Direct Payment“, erkennbar am QR-Code; 50 € Reservierung = Höchstbetrag je Ladung. Der Ladestellenfinder bietet den Filter „per Direct Payment zahlen“, aber keine offen dokumentierte, zulässig nutzbare Datenschnittstelle → Zahlungsweg über die FAQ-Aussage belegt (nicht stationsweise).
- **EnBW** – Lade-Report 2026 (03.12.2026), S. 18, „Angegebene Preise gelten an EnBW-Ladestationen“: S 56 ct/kWh (0 € Grundgebühr), M 46 ct/kWh (5,99 €/Monat), L 39 ct/kWh (11,99 €/Monat). Pressemitteilung: −2 ct/kWh an EnBW-Ladestationen ab 15.12.2026, Fremdnetz-Untergrenze 54 ct. → bis 14.12. **direkt veröffentlicht** (bestätigt), ab 15.12. **rechnerisch abgeleitet** 0,54/0,44/0,37 (gekennzeichnet, unverbindlich). Fremdnetz nur als Spanne. Fehler beim ersten Lauf (PDF gzip-komprimiert ausgeliefert → falsche Abweichung) in 2.12.1 behoben.

## Empfehlungslogik
- Hauptempfehlung: **günstigste bestätigte** nutzbare Option. Günstigere unverbindliche Preise/Obergrenzen erscheinen gesondert als **„Potenziell günstiger“** (mit Ersparnis und Grund). Ohne bestätigte Option: günstigste unverbindliche, gekennzeichnet.
- „Schnellste sinnvolle Option“, Belegungsalternative (nur bei Ladebeginn ≤ 30 min, sonst nur Anzeige), Ersatzlader: gleiche Anforderungen (Zahlungsweg belegt, Leistung sicher, Umweg ≤ 20 km bzw. Stopp + 10 km).
- **Eine** Qualitätsmarke je Preis (BESTÄTIGT/UNVERBINDLICH/OBERGRENZE/VERALTET/UNBEKANNT) in Karte, Liste, Detail, Empfehlungen, Ladestopps; Zahlungsweg getrennt.
- Routenplanung: bestätigte Preise bevorzugt **innerhalb** des sinnvollen Reichweitenfensters. Praxisprüfung deckte in 2.12.0 einen Fehler auf (Zusatzstopp 5 kWh direkt nach Stopp 1, Route A: 5 Stopps/46,41 €) → 2.12.2: 3 Stopps/31,10 €.

## Roaming-Stufen
Nationales Eigennetz (z. B. EWE Go, EnBW, N-ERGIE, Wien Energie), internationales Eigennetz (IONITY, Fastned, OMV je Land) und belegte Partnernetze (OMV Plus/Pro, LadeVerbundPlus) werden bepreist. Fremdstationen ohne stationsbezogenen Beleg (EWE Go 0,62, MAINGAU, EnBW Fremdnetz, Wien Energie Partnernetz 0,70, Shell Recharge) erscheinen als „Roaming grundsätzlich möglich“ – Hinweis, nie im Vergleich. Die Länderbindung unterdrückt keine belegten internationalen Angebote (Test).

## Mobilithek
Siehe MOBILITHEK.md (Katalog, Lizenzen, Zugang, Schritt-für-Schritt). Technisch vorbereitet: `pipeline/build_mobilithek.py` (mTLS-Pull, DATEX II v3, Belegung), Parser aus ladekrone (MIT), Selbsttest in der CI, Workflow-Schritt nur mit Secrets aktiv, App-Quelle ersetzt für dieselben Betreiber den Ladekrone-Stand.

## Langstrecken-Praxisprüfung (live 2.12.2, iPhone-Emulation; Profil Tesla + EWE Go + N-ERGIE; 80 % Start, DC ≥ 50 kW, Abfahrt 16.12.2026 08:00)
**A hin** Nürnberg → München → Innsbruck → Brennerpass → Bozen → Venedig: 702 km, 776 DC-Stationen entlang (bestätigt 282, unverbindlich 63, Obergrenze 21, veraltet 58, unbekannt 352; bestätigt je Land: DE 272/481, IT 10/237, AT 0/56, ? 0/2)
  - Ladestopp 1 von 3: Fraunhofer-München (ZV) (DE), km 152, Umweg 14.7 km, 0.26 €/kWh
  - Ladestopp 2 von 3 – Preis unverbindlich: Tesla (AT), km 315, Umweg 6.5 km, 0.44 €/kWh
  - Ladestopp 3 von 3 – Preis unverbindlich: Tesla (including non-tesla) (IT), km 519, Umweg 5.7 km, 0.43 €/kWh
  - Alternative zu Stopp 1 (±60 km) – Preis unverbindlich: Tesla, Inc. (DE), km 123, Umweg 8.3 km, 0.30 €/kWh
  - Ersatzlader für Stopp 1: Charge Construct GmbH (DE), km 155, Umweg 1.3 km (geschätzt), 0.94 €/kWh
  - Ladeplan: km 152 (31 kWh), km 315 (28 kWh), km 519 (24 kWh) · Ladekosten gesamt ≈ 31,10 €
**A zurück** Venedig → Bozen → Brennerpass → Innsbruck → München → Nürnberg: 703 km, 775 DC-Stationen entlang (bestätigt 283, unverbindlich 62, Obergrenze 21, veraltet 58, unbekannt 351; bestätigt je Land: DE 273/483, IT 10/234, AT 0/56, ? 0/2)
  - Ladestopp 1 von 3: Neogy (IT), km 244, Umweg 9 km, 0.55 €/kWh
  - Ladestopp 2 von 3: EWE Go GmbH (DE), km 443, Umweg 0.4 km, 0.52 €/kWh
  - Ladestopp 3 von 3: N-ERGIE Aktiengesellschaft (DE), km 629, Umweg 0.8 km (geschätzt), 0.52 €/kWh
  - Alternative zu Stopp 1 (±60 km) – Preis unverbindlich: Tesla (including non-tesla) (IT), km 216, Umweg 10 km, 0.47 €/kWh
  - Ersatzlader für Stopp 1 – Preisobergrenze: Ionity (IT), km 212, Umweg 18.6 km, 0.91 €/kWh
  - Komfortstopp (Toilette & Verpflegung): Tesla (IT), km 184, Umweg 25.3 km, 0.43 €/kWh
  - Ladeplan: km 244 (46 kWh), km 443 (33 kWh), km 629 (5 kWh) · Ladekosten gesamt ≈ 44,61 €
**B hin** Nürnberg → Salzburg → Villach → Udine → Venedig: 755 km, 599 DC-Stationen entlang (bestätigt 247, unverbindlich 65, Obergrenze 10, veraltet 13, unbekannt 264; bestätigt je Land: DE 247/470, IT 0/65, AT 0/54, ? 0/10)
  - Ladestopp 1 von 4: Fraunhofer-München (ZV) (DE), km 152, Umweg 14.7 km, 0.26 €/kWh
  - Ladestopp 2 von 4: EWE Go GmbH (DE), km 310, Umweg 10.3 km, 0.52 €/kWh
  - Ladestopp 3 von 4 – Preis unverbindlich: Tesla (including non-tesla) (AT), km 462, Umweg 6.4 km, 0.39 €/kWh
  - Alternative zu Stopp 1 (±60 km) – Preis unverbindlich: Tesla, Inc. (DE), km 123, Umweg 8.3 km, 0.30 €/kWh
  - Ersatzlader für Stopp 1: Charge Construct GmbH (DE), km 155, Umweg 1.3 km (geschätzt), 0.94 €/kWh
  - Ladeplan: km 152 (31 kWh), km 310 (27 kWh), km 462 (26 kWh), km 711 (9 kWh) · Ladekosten gesamt ≈ 36,66 €
**B zurück** Venedig → Udine → Villach → Salzburg → Nürnberg: 753 km, 599 DC-Stationen entlang (bestätigt 247, unverbindlich 66, Obergrenze 10, veraltet 12, unbekannt 264; bestätigt je Land: DE 247/471, IT 0/65, AT 0/53, ? 0/10)
  - Ladestopp 1 von 4 – Preis unverbindlich: Tesla (IT), km 137, Umweg 8.6 km, 0.49 €/kWh
  - Ladestopp 2 von 4 – Preis unverbindlich: Tesla (including non-tesla) (AT), km 291, Umweg 25.2 km, 0.39 €/kWh
  - Ladestopp 3 von 4: EWE Go GmbH (DE), km 442, Umweg 13.7 km, 0.52 €/kWh
  - Ladeplan: km 137 (28 kWh), km 291 (27 kWh), km 442 (27 kWh), km 600 (15 kWh) · Ladekosten gesamt ≈ 42,94 €

Beobachtungen: In Österreich und Italien entlang der Routen nur wenige bestätigte Preise (Tesla-Preise altern wegen pausiertem Kilowatt-Index-Abruf, AT ohne amtliche Preisdaten); Ladestopps dort sind als „Preis unverbindlich“ gekennzeichnet. Umwege werden für die ersten Kandidaten über OSRM-Straßendistanzen berechnet (sonst Luftlinie × 1,3, gekennzeichnet); Fahrtrichtung/Rastplatzseite wird nur indirekt über die Straßendistanz erfasst. Belegung fließt bei Abfahrt in der Zukunft nicht in Empfehlungen ein.

## Vorher-Nachher (live 2.11.2 → live 2.12.2; Ortssuche 10 km, 50 kWh, 15.12.2026 14:00; OCM in allen 57 Suchen verfügbar)

### AC (11 kW)

| Profil | Ort | Stationen | bestätigt | ≈ | ≤ | veraltet | unbekannt | bestätigt % | Hauptursache ohne Preis (nachher) |
|---|---|---|---|---|---|---|---|---|---|
| 1 ohne Karten | Nürnberg | 499 | 378 | 21 | 0 | 29 | 71 | 75.8 → 75.8 | Preisquelle veraltet 29; nur OCM, kein Preis veröffentlicht/zugeordnet 28 |
| 1 ohne Karten | Fürth | 377 | 284 | 14 | 0 | 23 | 56 | 75.3 → 75.3 | nur OCM, kein Preis veröffentlicht/zugeordnet 25; Preisquelle veraltet 23 |
| 1 ohne Karten | Wien | 594 | 0 → **508** | 507 → **0** | 0 | 2 | 85 → **84** | 0 → 85.5 | Stromart unbekannt 36; Tarif nicht zuordenbar (Hinweis) 16 |
| 1 ohne Karten | Innsbruck | 80 | 0 | 0 | 0 | 1 | 79 | 0 → 0 | Tarif nicht zuordenbar (Hinweis) 30; Stromart unbekannt 20 |
| 1 ohne Karten | Bozen | 61 | 0 | 0 | 0 | 27 | 34 | 0 → 0 | Preisquelle veraltet 27; nur OCM, kein Preis veröffentlicht/zugeordnet 12 |
| 1 ohne Karten | Udine | 34 | 0 | 0 | 0 | 1 | 33 | 0 → 0 | nur OCM, kein Preis veröffentlicht/zugeordnet 15; Stromart unbekannt 8 |
| 1 ohne Karten | Mestre | 61 | 0 | 0 | 0 | 4 | 57 | 0 → 0 | nur OCM, kein Preis veröffentlicht/zugeordnet 42; Stromart unbekannt 5 |
| 1 ohne Karten | Zagreb | 16 | 3 | 0 | 0 | 0 | 13 | 18.8 → 18.8 | nur OCM, kein Preis veröffentlicht/zugeordnet 11; Tarif nicht zuordenbar (Hinweis) 1 |
| 1 ohne Karten | Zürich | 229 | 2 | 114 | 17 | 42 | 54 | 0.9 → 0.9 | Preisquelle veraltet 42; ch: Register ohne Tarif 34 |
| 2 Tesla+EWE Go+N-ERGIE | Nürnberg | 499 | 389 | 21 | 3 | 29 | 57 | 78 → 78 | Tarif nicht zuordenbar (Hinweis) 30; Preisquelle veraltet 29 |
| 2 Tesla+EWE Go+N-ERGIE | Fürth | 377 | 293 | 14 | 2 | 23 | 45 | 77.7 → 77.7 | Tarif nicht zuordenbar (Hinweis) 25; Preisquelle veraltet 23 |
| 2 Tesla+EWE Go+N-ERGIE | Wien | 594 | 0 → **508** | 508 → **1** | 0 | 2 | 84 → **83** | 0 → 85.5 | Tarif nicht zuordenbar (Hinweis) 39; Stromart unbekannt 36 |
| 2 Tesla+EWE Go+N-ERGIE | Innsbruck | 80 | 0 | 0 | 0 | 1 | 79 | 0 → 0 | Tarif nicht zuordenbar (Hinweis) 47; Stromart unbekannt 20 |
| 2 Tesla+EWE Go+N-ERGIE | Bozen | 61 | 0 | 0 | 0 | 27 | 34 | 0 → 0 | Preisquelle veraltet 27; Tarif nicht zuordenbar (Hinweis) 19 |
| 2 Tesla+EWE Go+N-ERGIE | Udine | 34 | 0 | 0 | 0 | 1 | 33 | 0 → 0 | Tarif nicht zuordenbar (Hinweis) 20; Stromart unbekannt 8 |
| 2 Tesla+EWE Go+N-ERGIE | Mestre | 61 | 0 | 0 | 0 | 4 | 57 | 0 → 0 | Tarif nicht zuordenbar (Hinweis) 47; Stromart unbekannt 5 |
| 2 Tesla+EWE Go+N-ERGIE | Zagreb | 16 | 3 | 0 | 0 | 0 | 13 | 18.8 → 18.8 | Tarif nicht zuordenbar (Hinweis) 12; Betreiber unbekannt 1 |
| 2 Tesla+EWE Go+N-ERGIE | Zürich | 229 | 2 | 114 | 17 | 42 | 54 | 0.9 → 0.9 | Tarif nicht zuordenbar (Hinweis) 51; Preisquelle veraltet 42 |
| 5 +Tanke kWh GO (Wien) | Wien | 594 | 0 → **508** | 509 → **1** | 0 | 2 | 83 | 0 → 85.5 | Tarif nicht zuordenbar (Hinweis) 39; Stromart unbekannt 36 |

### DC ab 50 kW

| Profil | Ort | Stationen | bestätigt | ≈ | ≤ | veraltet | unbekannt | bestätigt % | Hauptursache ohne Preis (nachher) |
|---|---|---|---|---|---|---|---|---|---|
| 1 ohne Karten | Nürnberg | 110 | 64 | 20 | 0 | 1 | 25 | 58.2 → 58.2 | Stromart unbekannt 18; Zahlungsweg nicht im Profil 2 |
| 1 ohne Karten | Fürth | 77 | 45 | 14 | 0 | 1 | 17 | 58.4 → 58.4 | Stromart unbekannt 10; Zahlungsweg nicht im Profil 2 |
| 1 ohne Karten | Wien | 59 | 1 → **15** | 14 → **0** | 0 | 1 | 43 | 1.7 → 25.4 | nur OSM, kein Preis veröffentlicht/zugeordnet 31; Leistung unbekannt 5 |
| 1 ohne Karten | Innsbruck | 46 | 0 | 0 | 0 | 2 | 44 | 0 → 0 | Stromart unbekannt 20; nur OSM, kein Preis veröffentlicht/zugeordnet 12 |
| 1 ohne Karten | Bozen | 32 | 6 | 0 | 0 | 17 | 9 | 18.8 → 18.8 | Preisquelle veraltet 17; Stromart unbekannt 5 |
| 1 ohne Karten | Udine | 19 | 0 | 0 | 1 | 1 | 17 | 0 → 0 | nur OCM, kein Preis veröffentlicht/zugeordnet 15; Preisquelle veraltet 1 |
| 1 ohne Karten | Mestre | 22 | 0 | 0 | 0 | 1 | 21 | 0 → 0 | nur OCM, kein Preis veröffentlicht/zugeordnet 16; Stromart unbekannt 3 |
| 1 ohne Karten | Zagreb | 12 | 4 | 0 | 0 | 1 | 7 | 33.3 → 33.3 | nur OCM, kein Preis veröffentlicht/zugeordnet 4; Tarif nicht zuordenbar (Hinweis) 3 |
| 1 ohne Karten | Zürich | 69 | 6 | 9 | 11 | 3 | 40 | 8.7 → 8.7 | ch: Register ohne Tarif 35; Preisquelle veraltet 3 |
| 2 Tesla+EWE Go+N-ERGIE | Nürnberg | 110 | 69 | 17 | 3 | 1 | 20 | 62.7 → 62.7 | Stromart unbekannt 15; Tarif nicht zuordenbar (Hinweis) 3 |
| 2 Tesla+EWE Go+N-ERGIE | Fürth | 77 | 48 | 13 | 2 | 1 | 13 | 62.3 → 62.3 | Stromart unbekannt 8; Tarif nicht zuordenbar (Hinweis) 4 |
| 2 Tesla+EWE Go+N-ERGIE | Wien | 59 | 1 → **15** | 17 → **3** | 0 | 1 | 40 | 1.7 → 25.4 | Tarif nicht zuordenbar (Hinweis) 35; Leistung unbekannt 5 |
| 2 Tesla+EWE Go+N-ERGIE | Innsbruck | 46 | 0 | 2 | 0 | 0 | 44 | 0 → 0 | Tarif nicht zuordenbar (Hinweis) 20; Stromart unbekannt 20 |
| 2 Tesla+EWE Go+N-ERGIE | Bozen | 32 | 6 | 1 | 0 | 16 | 9 | 18.8 → 18.8 | Preisquelle veraltet 16; Stromart unbekannt 5 |
| 2 Tesla+EWE Go+N-ERGIE | Udine | 19 | 0 | 1 | 1 | 1 | 16 | 0 → 0 | Tarif nicht zuordenbar (Hinweis) 15; Preisquelle veraltet 1 |
| 2 Tesla+EWE Go+N-ERGIE | Mestre | 22 | 0 | 1 | 0 | 0 | 21 | 0 → 0 | Tarif nicht zuordenbar (Hinweis) 17; Stromart unbekannt 3 |
| 2 Tesla+EWE Go+N-ERGIE | Zagreb | 12 | 4 | 0 | 0 | 1 | 7 | 33.3 → 33.3 | Tarif nicht zuordenbar (Hinweis) 7; Preisquelle veraltet 1 |
| 2 Tesla+EWE Go+N-ERGIE | Zürich | 69 | 6 | 10 | 11 | 3 | 39 | 8.7 → 8.7 | Tarif nicht zuordenbar (Hinweis) 38; Preisquelle veraltet 3 |
| 5 +Tanke kWh GO (Wien) | Wien | 59 | 1 → **15** | 17 → **3** | 0 | 1 | 40 | 1.7 → 25.4 | Tarif nicht zuordenbar (Hinweis) 35; Leistung unbekannt 5 |

### AC und DC gemeinsam

| Profil | Ort | Stationen | bestätigt | ≈ | ≤ | veraltet | unbekannt | bestätigt % | Hauptursache ohne Preis (nachher) |
|---|---|---|---|---|---|---|---|---|---|
| 1 ohne Karten | Nürnberg | 554 | 418 | 32 | 0 | 29 | 75 | 75.5 → 75.5 | Preisquelle veraltet 29; nur OCM, kein Preis veröffentlicht/zugeordnet 28 |
| 1 ohne Karten | Fürth | 417 | 310 | 23 | 0 | 23 | 61 | 74.3 → 74.3 | nur OCM, kein Preis veröffentlicht/zugeordnet 25; Preisquelle veraltet 23 |
| 1 ohne Karten | Wien | 646 | 1 → **520** | 518 → **0** | 0 | 3 | 124 → **123** | 0.2 → 80.5 | nur OSM, kein Preis veröffentlicht/zugeordnet 46; Stromart unbekannt 36 |
| 1 ohne Karten | Innsbruck | 96 | 0 | 0 | 0 | 3 | 93 | 0 → 0 | Tarif nicht zuordenbar (Hinweis) 30; nur OSM, kein Preis veröffentlicht/zugeordnet 22 |
| 1 ohne Karten | Bozen | 130 | 6 | 0 | 33 | 38 | 53 | 4.6 → 4.6 | Preisquelle veraltet 38; Stromart unbekannt 21 |
| 1 ohne Karten | Udine | 41 | 0 | 0 | 1 | 1 | 39 | 0 → 0 | nur OCM, kein Preis veröffentlicht/zugeordnet 19; Stromart unbekannt 8 |
| 1 ohne Karten | Mestre | 71 | 0 | 0 | 0 | 5 | 66 | 0 → 0 | nur OCM, kein Preis veröffentlicht/zugeordnet 49; Preisquelle veraltet 5 |
| 1 ohne Karten | Zagreb | 22 | 4 | 0 | 0 | 1 | 17 | 18.2 → 18.2 | nur OCM, kein Preis veröffentlicht/zugeordnet 12; Tarif nicht zuordenbar (Hinweis) 4 |
| 1 ohne Karten | Zürich | 262 | 7 | 119 | 28 | 46 | 62 | 2.7 → 2.7 | Preisquelle veraltet 46; ch: Register ohne Tarif 40 |
| 2 Tesla+EWE Go+N-ERGIE | Nürnberg | 554 | 434 | 29 | 3 | 29 | 59 | 78.3 → 78.3 | Tarif nicht zuordenbar (Hinweis) 32; Preisquelle veraltet 29 |
| 2 Tesla+EWE Go+N-ERGIE | Fürth | 417 | 322 | 22 | 2 | 23 | 48 | 77.2 → 77.2 | Tarif nicht zuordenbar (Hinweis) 28; Preisquelle veraltet 23 |
| 2 Tesla+EWE Go+N-ERGIE | Wien | 646 | 1 → **520** | 521 → **3** | 0 | 3 | 121 → **120** | 0.2 → 80.5 | Tarif nicht zuordenbar (Hinweis) 72; Stromart unbekannt 36 |
| 2 Tesla+EWE Go+N-ERGIE | Innsbruck | 96 | 0 | 2 | 0 | 1 | 93 | 0 → 0 | Tarif nicht zuordenbar (Hinweis) 59; Stromart unbekannt 20 |
| 2 Tesla+EWE Go+N-ERGIE | Bozen | 130 | 6 | 1 | 33 | 37 | 53 | 4.6 → 4.6 | Preisquelle veraltet 37; Stromart unbekannt 21 |
| 2 Tesla+EWE Go+N-ERGIE | Udine | 41 | 0 | 1 | 1 | 1 | 38 | 0 → 0 | Tarif nicht zuordenbar (Hinweis) 24; Stromart unbekannt 8 |
| 2 Tesla+EWE Go+N-ERGIE | Mestre | 71 | 0 | 1 | 0 | 4 | 66 | 0 → 0 | Tarif nicht zuordenbar (Hinweis) 55; Stromart unbekannt 5 |
| 2 Tesla+EWE Go+N-ERGIE | Zagreb | 22 | 4 | 0 | 0 | 1 | 17 | 18.2 → 18.2 | Tarif nicht zuordenbar (Hinweis) 16; Betreiber unbekannt 1 |
| 2 Tesla+EWE Go+N-ERGIE | Zürich | 262 | 7 | 120 | 28 | 46 | 61 | 2.7 → 2.7 | Tarif nicht zuordenbar (Hinweis) 58; Preisquelle veraltet 46 |
| 5 +Tanke kWh GO (Wien) | Wien | 646 | 1 → **520** | 522 → **3** | 0 | 3 | 120 | 0.2 → 80.5 | Tarif nicht zuordenbar (Hinweis) 72; Stromart unbekannt 36 |

OCM-Zugang nachher: {'ok': 57} · vorher: {'ok': 57}

## Tests
Unit 94/94 (neu q212: bestätigt-zuerst, potenziell günstiger, ohne bestätigte Option, Routenplanung bestätigt-zuerst + kein Zusatzstopp, Roaming-Stufen, EnBW direkt vs. abgeleitet, Wien-Energie-Partnernetz) + Mobilithek-Selbsttest; Browser (iPhone-Emulation) live: acceptance211, acceptance210 ALLE OK, Langstreckenprüfung ohne JS-Fehler. Kein Test auf einem echten iPhone durch mich.
