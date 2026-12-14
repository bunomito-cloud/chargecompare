# Abnahme 2.10 (veröffentlicht als 2.10.2, 14.12.2026)

Live: https://bunomito-cloud.github.io/chargecompare/ · Cache `cc2-shell-v2.10.2` · Sicherung des Vorstands: `sicherung-2.9.2-stabil`, neuer Stand: `sicherung-2.10-stabil`.

## Preisqualität (durchgängig)
Je Angebot/Station genau eine Einstufung: **bestätigt** (BESTÄTIGT, keine Obergrenze, Zahlungsweg im Profil belegt) · **unverbindlich ≈** (HINWEIS oder Zahlungsweg unklar) · **Obergrenze ≤** · **veraltet** · **unbekannt**. Umgesetzt in Kartenmarker, Cluster („ab ≈ …“), Liste, Empfehlungskarten (Label „– Preis unverbindlich“/„– Preisobergrenze“, Hinweis über den Empfehlungen, wenn kein Preis bestätigt ist), Statuszeile, Ladeprotokoll; Gesamtkosten rechnen mit der Obergrenze.

## Behobene Fehler
| Fehler | Ursache | Korrektur |
|---|---|---|
| Udine: Wechsel auf 0,49 „08:00“ und „09:00“ | Anzeige teils in Gerätezeit (Browser UTC), teils fest Europe/Berlin | alle Zeiten in Ortszeit der Station (IANA-Zeitzone je Land, Sommer-/Winterzeit), Zusatz „Ortszeit“ bei abweichender Gerätezeit; Tarifzeitfenster, Öffnungszeiten, Recherchefenster ebenfalls in Ortszeit |
| Udine: 0,30 HINWEIS als „Günstigste Option“ | HINWEIS wurde wie bestätigt dargestellt | Kennzeichnung ≈, Empfehlung „– Preis unverbindlich“ mit Grund (Prüfstand Kilowatt Index 09.12.2026, Abruf pausiert) |
| Zürich: Belegung als „NDW-Momentaufnahme“, „nur NL“ | fester Text | Quelle je Station (NDW bzw. BFE ich-tanke-strom), Text nennt NL und CH |
| Zürich: „Zahlung belegt“ + „Zahlungsweg unbekannt“, Terminal „bestätigt“ | Zahlungstext ohne Zahlungsmatrix; CREDIT_CARD_PAYABLE als Terminal gewertet | Zahlungstext aus derselben Matrix; Kartenzahlung ≠ technische Ausstattung (Terminal nur bei Kartenzahlung + Kartenleser); RFID-Leser nur Hinweis; OCPI-Tarifart (AD_HOC_PAYMENT/PROFILE_*) ausgewertet |
| Bericht 2.9: „JOYA/swisscharge meldet keine Tarife“ | pauschal | korrigiert: im Zürcher Kachelausschnitt 122 von 159 JOYA-Stationen mit Tarif (DC: 33 von 42) |
| Leistung/Preis aus verschiedenen Ladepunkten | Kosten mit Höchstleistung der Station, Preis ggf. vom AC-Punkt | jedes Angebot trägt seine Ladepunktgruppe; Kosten mit deren Leistung/Stromart |
| Unbekannte Leistung → Preisklasse geraten | kW null als 0 | Obergrenze nur bei lückenlos veröffentlichten Klassen, sonst kein Preis |
| Enel: niedrigere Preise „nicht zuordenbar“ | Auswertung | Tag/Nacht laut S. 2 (AC/DC Nacht 20:00–06:59, HPC 21:00–06:59, Ortszeit Italien), 100 kW = Obergrenze, Strafgebühr S. 6 als Hinweis |
| Neogy „nur Preisspannen“ | Recherche 2.9 | offizielle Direct-Payment-Preise integriert |
| EnBW Festpreis 0,56 | Tarifänderung | automatische Prüfung meldete Abweichung → aus dem Vergleich genommen; jetzt veröffentlichte Obergrenze 0,89 (variabel 56/59–89 ct) |
| Tarifwechsel während des Ladens | Preis bei Ankunft | bei unveröffentlichter Abrechnungsregel höherer Preis als Obergrenze |

## Neu erschlossene offizielle Preisquellen (alle automatisch strukturiert bestätigt am 14.12.2026)
HEP ELEN (HR, PDF + CSV; Autobahn über Rastplatzliste/Name/Adresse, Lage unklar = Obergrenze, fehlende Klassen = kein Preis; QR-Direktzahlung) · Petrol HR (getrennt von SI geprüft) · OMV eMotion (AT; Ad-hoc 0,69 DC/HPC, kein AC-Preis; App-Tarife Premium/Plus/Pro, Partnernetz nur Plus/Pro) · Free To X (IT; DC/HPC-Grenze unveröffentlicht → ≤ 0,79) · Neogy Direct Payment (IT; Südtirol 0,45/0,55 über Provinzgrenze aus Koordinaten) · Fastned (9 Länder, Kartenzahlung; App −10 % außer DE) · Enel Tag/Nacht · N-ERGIE neue Preistabelle.
Geprüft, nicht integriert: Open Data Hub Südtirol (offene API mit Stationen, Ladepunkten, Leistung und Belegung u. a. für Alperia, Neogy, route220, DRIWE – geeignet als künftige Infrastruktur-/Belegungsquelle, enthält keine Preise).

## Tarifprüfung (Pipeline)
Zeile + exakte Preisfolge (z. B. AC/DC/HPC, Tag/Nacht), Preis vor Bezeichnung (Fastned), CSV mit Einheitsspalte, PDF (pdftotext), Gültigkeitshinweise, Zusatztexte (Zahlungsarten, Gebühren). Gegenproben: vertauschte Enel-Nachtpreise, falscher DE-Fastned-Preis und geänderter ELEN-CSV-Wert werden abgelehnt. Ergebnis 14.12.2026: 20 von 20 Tarifen mit Prüfangabe bestätigt.

## Vorher-Nachher (live 2.9.2 → live 2.10.2; Ortssuche, 10 km, DC ≥ 50 kW, 50 kWh, 15.12.2026 14:00)
Profile: A ohne Karten/Verträge · B Tesla + EWE Go + N-ERGIE · C wie B + Enel On Your Way (nur IT). Jede Station einmal gezählt.

| Profil | Ort | Stationen vorher → nachher | bestätigt | unverbindlich ≈ | Obergrenze ≤ | veraltet | unbekannt | bestätigt % |
|---|---|---|---|---|---|---|---|---|
| A | Nürnberg | 110 → 110 | 64 | 20 | 0 | 1 | 25 | 58.2 → 58.2 |
| A | Fürth | 77 → 77 | 45 | 14 | 0 | 1 | 17 | 58.4 → 58.4 |
| A | Ansbach | 19 → 19 | 14 | 1 | 0 | 1 | 3 | 73.7 → 73.7 |
| A | Wien | 59 → 59 | 0 → **1** | 0 | 0 | 1 | 58 → **57** | 0 → 1.7 |
| A | Innsbruck | 46 → 46 | 0 | 0 | 0 | 2 | 44 | 0 → 0 |
| A | Bozen | 27 → 27 | 0 → **6** | 0 | 0 | 16 → **17** | 11 → **4** | 0 → 22.2 |
| A | Udine | 19 → 19 | 0 | 0 | 1 | 1 | 17 | 0 → 0 |
| A | Mestre | 19 → 19 | 0 | 0 | 0 | 1 | 18 | 0 → 0 |
| A | Ljubljana | 6 → 6 | 3 | 0 | 0 | 0 | 3 | 50 → 50 |
| A | Zagreb | 12 → 12 | 0 → **4** | 0 | 0 | 1 | 11 → **7** | 0 → 33.3 |
| A | Zürich | 69 → 69 | 5 → **6** | 4 → **9** | 11 | 3 | 46 → **40** | 7.2 → 8.7 |
| A | Basel | 89 → 89 | 18 | 3 → **36** | 4 | 3 | 61 → **28** | 20.2 → 20.2 |
| A | Brüssel | 17 → 17 | 0 | 0 | 1 | 3 | 13 | 0 → 0 |
| B | Nürnberg | 110 → 110 | 73 → **70** | 16 | 0 → **3** | 1 | 20 | 66.4 → 63.6 |
| B | Fürth | 77 → 77 | 51 → **49** | 12 | 0 → **2** | 1 | 13 | 66.2 → 63.6 |
| B | Ansbach | 19 → 19 | 15 | 1 | 0 | 1 | 2 | 78.9 → 78.9 |
| B | Wien | 59 → 59 | 0 → **1** | 3 | 0 | 1 | 55 → **54** | 0 → 1.7 |
| B | Innsbruck | 46 → 46 | 0 | 2 | 0 | 0 | 44 | 0 → 0 |
| B | Bozen | 27 → 27 | 0 → **6** | 1 | 0 | 15 → **16** | 11 → **4** | 0 → 22.2 |
| B | Udine | 19 → 19 | 0 | 1 | 1 | 1 | 16 | 0 → 0 |
| B | Mestre | 19 → 19 | 0 | 1 | 0 | 0 | 18 | 0 → 0 |
| B | Ljubljana | 6 → 6 | 4 | 0 | 0 | 0 | 2 | 66.7 → 66.7 |
| B | Zagreb | 12 → 12 | 0 → **4** | 0 | 0 | 1 | 11 → **7** | 0 → 33.3 |
| B | Zürich | 69 → 69 | 5 → **6** | 5 → **10** | 11 | 3 | 45 → **39** | 7.2 → 8.7 |
| B | Basel | 89 → 89 | 19 | 5 → **38** | 4 | 3 | 58 → **25** | 21.3 → 21.3 |
| B | Brüssel | 17 → 17 | 1 | 2 | 1 | 3 | 10 | 5.9 → 5.9 |
| C | Bozen | 27 → 27 | 1 → **7** | 1 | 0 | 15 → **16** | 10 → **3** | 3.7 → 25.9 |
| C | Udine | 19 → 19 | 8 → **7** | 1 | 1 → **3** | 0 | 9 → **8** | 42.1 → 36.8 |
| C | Mestre | 19 → 19 | 3 → **13** | 1 | 10 → **1** | 0 | 5 → **4** | 15.8 → 68.4 |

Erläuterung der Rückgänge: B Nürnberg/Fürth (−3/−2 bestätigt, +3/+2 Obergrenze): OSM-Einträge ohne Leistungsangabe erhielten in 2.9.2 geraten den Normalladepreis 0,42 – jetzt ehrlich „≤ 0,52“. C Udine (−1): Atlante mit genau 100 kW wurde in 2.9.2 als HPC bestätigt – jetzt Obergrenze. Basel/Zürich: Stationen mit RFID-Leser wurden in 2.9.2 fälschlich als „nicht bezahlbar“ verworfen – jetzt als unverbindlich (Zahlungsweg unklar) sichtbar.
Zagreb: feste Radiussuche (12 Stationen) und dynamische Kartenansicht (iPhone-Screenshot 14 Stationen/3 Preise) zählen unterschiedliche Gebiete (Kreis vs. sichtbares Rechteck); Logik identisch.

## Tests
- Unit 81/81 (CI und lokal, Gerätezeit UTC und Europe/Berlin), neu q210: Kontrollrechnungen **ELEN 19,80 €** und **Petrol HR 30,70 €**, Grenzen 22/50/99/100 kW, unbekannte Leistung, Tag/Nacht Winter/Sommer, Zeitzonen, Neogy-Region und Direktzahlung trotz Enel-App (−22,50 €/50 kWh), Länderzuordnung (fehlend, widersprüchlich, Brennergrenze), Autobahn/Nicht-Autobahn, je Tarif positiv/negativ, Preisqualität, veralteter Tesla-Preis, Ladepunktbindung.
- Browser (iPhone-Emulation, Gerätezeit UTC) acceptance210 lokal und **live: ALLE OK**; Regression live acceptance27/28/29: ALLE OK.
- Kein Praxistest auf einem echten iPhone durch mich.
