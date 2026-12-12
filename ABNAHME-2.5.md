# Abnahme 2.5 – Standort- und Ladepunktdaten

Stand: 12.12.2026. Gilt für alle Stationen, Betreiber und Länder. Die Regeln sind automatisch und ohne Pflege durch den Nutzer;
der Referenzfall GETEC / E-Center Schätz ist nur ein Testfall, es gibt keine Einzelkorrektur.

## 1. Regeln (app/js/sites.js, pipeline/osm_sites.py)

| Aufgabe | Regel | Was nie passiert |
|---|---|---|
| Meldungen zusammenführen | AFIR-Meldungen desselben Betreibers (Namensbestandteile ohne Rechtsform/Allerweltswörter) mit ≤ 30 m Abstand oder gleicher Adresse ≤ 120 m werden ein Standort. Gleiche Leistung + Stecker + Tarif → eine Gruppe; Leistungsstufen bleiben getrennte Gruppen. | Verschiedene Betreiber, verschiedene Tarife (je Stromart) oder Tesla/Nicht-Tesla werden nie zusammengeführt. |
| Ladepunkte zählen | Summe der gemeldeten Ladepunkte (AFIR-EVSE = je ein gleichzeitig ladbares Fahrzeug). Steckertypen zählen nie zusätzlich. OCM: höchstens „NumberOfPoints“ (Anschlüsse ≠ Ladepunkte). | Identische Meldungen an exakt gleicher Position werden nicht still abgezogen, sondern als „ggf. doppelt gemeldet“ gekennzeichnet. |
| Abgleich Ladepunkte | OSM-Kapazität desselben Betreibers wird mit **allen** Ladepunkten des Standorts verglichen: gleich → ✓, verschieden → „Angaben widersprechen sich“ (beide Zahlen sichtbar). Kapazität > 50 gilt als unplausibel (in OSM gelegentlich kW) und wird nicht verwendet. | Keine Zahl wird „korrigiert“, solange die Quellen sich widersprechen. |
| Dubletten zwischen Quellen | OCM-Eintrag entfällt, wenn eine Maschinendaten-Station ≤ 25 m liegt oder ≤ 80 m mit gleichem/unbekanntem Betreiber. | Andere Betreiber in 25–80 m bleiben eigene Einträge. |
| Standortname | (1) OSM-Ladestation **desselben Betreibers** liegt auf einer benannten Fläche (Kundenparkplatz, Markt-, Tankstellen-, Hotelgelände, Raststätte) oder trägt einen eigenen, nicht generischen Namen; (2) sonst: benannter Betrieb (Supermarkt, Einkaufszentrum, Bau-/Möbelmarkt, Autohaus, Tankstelle, Hotel, Raststätte, Markenrestaurant) mit **identischer Straße + Hausnummer** (+ PLZ, falls beidseitig vorhanden) wie die Ladepunktmeldung, ≤ 300 m, eindeutig. Anzeige „Standort – Betreiber“, Betreiber vollständig in den Details. | Kein Name aus bloßer Nähe; kein Name bei mehreren Betrieben unter einer Adresse; generische Namen („Kundenparkplatz“, „HPC Ladestation“ …) werden verworfen; Name = Betreiber wird nicht doppelt gezeigt. |
| Navigationsziel | OSM-Ladestation desselben Betreibers ≤ 80 m → Navigation (Apple Karten/Google Maps) zur OSM-Ladeposition, Kennzeichnung „bestätigt“ (≤ 25 m) bzw. „korrigiert“ (25–80 m). Sonst Meldeposition mit Kennzeichnung: „Adresse bestätigt, genaue Ladeposition nicht“, „Koordinate möglicherweise ungenau“ (> 150 m von der Adresse des Betriebs), „nicht gesichert“ (anonyme OSM-Station daneben) oder „nicht unabhängig bestätigt“. | Keine erfundene Position; die Adresse eines Betriebs wird nie als Ladeposition ausgegeben. |
| Transparenz | Jede Empfehlung hat „Datenabgleich der Quellen“ (Standort, Betreiber, Position, Ladepunkte, Zugang laut OSM) mit ✓ / ⚠ / ?. | – |
| Ausfall | OSM-Abgleich nicht erreichbar → Stationen, Preise und Empfehlungen unverändert, alle Positionen „OSM-Abgleich nicht verfügbar“, Quelle mit ✗. | – |

Aktualisierung: wöchentlich mit der Infrastruktur-Aufbereitung (gleicher Geofabrik-Download, gleicher Actions-Cache, Schlüssel `poi-v2-<Woche>`; scheitert der Neuaufbau, bleibt der letzte Stand). Ladedaten (AFIR) bleiben stündlich; der Abgleich läuft im Browser gegen den jeweils aktuellen Stand.

## 2. Kennzahlen Deutschland (Probe 12.12.2026, `pipeline/eval_sites.py`, AFIR vs. OSM)

| Kennzahl | Wert |
|---|---|
| AFIR-Einträge → Standorte | 88 969 → 53 308 (15 312 Standorte aus mehreren Meldungen) |
| OSM-Ladestationen DE | 48 197 (Betreiber 37 388, Kapazität 37 999, eigener Name 5 937, auf benannter Fläche 7 675) |
| Standorte mit OSM-Ladestation desselben Betreibers | 13 411 (25 %); Abstand ≤ 10 m: 10 493, 10–30 m: 3 560, 30–80 m: 1 838 |
| nur anonyme OSM-Station ≤ 25 m (keine Zuordnung) | 2 480 |
| Standortname über Fläche / über identische Adresse | 2 558 / 10 092 → **12 506 Standorte (23 %) mit belegtem Namen** |
| Adresse mehrdeutig (mehrere Betriebe) / nicht lesbar | 681 / 5 474 |
| Kapazität OSM vs. AFIR (13 282 Vergleiche) | gleich 9 661 (73 %), OSM kleiner 3 116, OSM größer 505 |
| Datenmenge cs-Kacheln DE | 10,1 MB in 827 Kacheln (Ø 12 kB, max. 176 kB; komprimiert übertragen, im Gerät zwischengespeichert) |

## 3. Referenzfall GETEC, Kurt-Triest-Straße 5, 90441 Nürnberg

- AFIR: zwei Meldungen (eround:0610…, eround:6ef1…) mit **identischer** Koordinate 49.43173, 11.04428, je 2 × AC 22 kW, 0,32 €/kWh.
  Bisher: zwei übereinanderliegende Einträge mit je „2 Ladepunkten“. Jetzt: **ein** Eintrag „E-Center Schätz – GETEC mobility solutions“,
  **4 Ladepunkte (ggf. doppelt gemeldet)** – ob es zwei Säulen mit je 2 Punkten oder eine doppelt gemeldete Säule sind, lässt sich aus den
  offenen Quellen nicht entscheiden (OSM kennt dort keine Ladestation). Die Kennzeichnung bleibt, bis eine Quelle es belegt.
- Standortname: OSM-Knoten „E-Center Schätz“ (shop=supermarket, brand EDEKA) mit addr:street „Kurt-Triest-Straße“, Hausnummer 5,
  PLZ 90441 – identische Adresse wie die Meldung, daher belegt (nicht aus Nähe).
- Navigation: Meldeposition 49.431730, 11.044280. Prüfung gegen die OSM-Rohdaten: Die Koordinate liegt **im Umriss des Marktgebäudes**
  (Weg 660724645, building=supermarket), nicht auf dem Kundenparkplatz (Weg 660724642, operator Edeka, access=customers) – sie ist
  vermutlich aus der Adresse ermittelt. Navigation führt damit zum Markt; die Ladepunkte selbst sind vor Ort auf dem Kundenparkplatz zu suchen.
  Eine genauere Position ist aus offenen Quellen nicht belegbar (keine OSM-Ladestation erfasst), daher keine Verschiebung.
  Kennzeichnung „Adresse bestätigt, genaue Ladeposition nicht unabhängig bestätigt“. Apple: `maps.apple.com/?daddr=49.431730,11.044280`,
  Google: `…/maps/dir/?api=1&destination=49.431730,11.044280`.
- smopi® (Kurt-Triest-Straße 1, 2 × DC 100 kW): anderer Betreiber, bleibt eigener Eintrag, erhält **keinen** Namen (keine Adresse in OSM).

## 4. Tests

Automatisierte Tests (Node) und End-to-End-Tests in **iPhone-13-Emulation** (Playwright/Chromium, echte Netzwerke). **Kein Test auf einem echten iPhone** – der steht weiterhin aus (siehe Bericht).

| Prüfung | Lokal | Live (bunomito-cloud.github.io/chargecompare, 13.12.2026) |
|---|---|---|
| Unit-Tests core / poi / sites | 19 / 4 / 9 bestanden | – |
| acceptance25 (Standortdaten: GETEC, Navigation, Querschnitt DE/AT/IT/NL, Ausfall OSM-Abgleich) | bestanden | bestanden |
| acceptance24 (Infrastruktur, Komfort, Filter, Gerätespeicher) | bestanden | bestanden |
| acceptance 2.0 (Orte, PLZ, international, Strecken, Zahlung, Tesla-Fahrertarif) | 22/22 | 22/22 |
| acceptance21 / 22 / 23 / 23s (Einstellungen, Karte, AC/DC, dynamische Kartensuche, Strecken) | bestanden | bestanden |
| resilience (Ausfälle Ortssuche/Routing/Quellen, späte Antworten) | bestanden | bestanden |
| storage (OCM-Schlüssel und Einstellungen nach Neustart/Versionswechsel, Speicher voll) | bestanden | bestanden |

Live-Querschnitt (Umkreis 3–5 km, DC): Nürnberg Hbf 45 Stationen (14 mit Standortnamen, Positionen: 15 bestätigt, 3 korrigiert, 9 Adresse, 3 nicht gesichert, 15 unbestätigt, 12 Zusammenführungen) · Fürth 8 (3) · München Hbf 33 (9) · Bamberg 18 (6) ·
Innsbruck 6 (1: „Holiday Inn Innsbruck – Tesla“; 2 bestätigt) · Bozen 13 (1: „Twenty Shopping Center – Tesla“; 8 bestätigt, 2 korrigiert) · Mestre 9 (1: „Motorclass Venezia – VIRTA“; 3 bestätigt) · Amsterdam 11 (0; 1 korrigiert).
Doppelte Einträge gleicher Betreiber/Position/Ausstattung: 0 an allen Orten. Navigationslinks (Apple/Google) zeigen in allen geprüften Empfehlungen exakt auf das ausgewiesene Ziel (6 Nachkommastellen).

Veröffentlichte Daten: 87 887 OSM-Ladestationen und 147 511 Betriebe mit Adresse (DE/AT/IT/NL), 1 742 Kacheln, 17 MB gesamt; größte Kachel 176 kB roh / 46 kB übertragen (gzip), danach aus dem Gerätespeicher.

## 5. Nicht zuverlässig lösbare Abweichungen (dokumentiert, nicht still korrigiert)

1. **Doppelmeldungen in AFIR**: Identische Meldungen an identischer Position (z. B. GETEC Kurt-Triest-Straße) können zwei Säulen oder eine doppelte Meldung sein. Kennzeichnung „ggf. doppelt gemeldet“; Klärung nur über den Betreiber oder die Mobilithek-Stammdaten (zurückgestellt).
2. **Ladepunktzahl AFIR ≠ OSM-Kapazität** bei 27 % der vergleichbaren Standorte (meist OSM kleiner: OSM zählt Stellplätze/Säulen, AFIR Ladepunkte; teils veraltete OSM-Einträge). Beide Zahlen werden gezeigt.
3. **Ladeposition**: Betreiberkoordinaten sind teils Adresskoordinaten (Referenzfall: im Marktgebäude). Nur ~25 % der deutschen Standorte haben eine OSM-Ladestation desselben Betreibers; ohne sie bleibt die Betreiberkoordinate, gekennzeichnet. Zufahrten/Einfahrten von Parkplätzen sind in OSM selten eindeutig erfasst und werden daher nicht als Ziel berechnet.
4. **Standortnamen** nur für 23 % (DE): Viele Meldungen tragen Adressen ohne Hausnummer („Kirchenplatz“) oder Betriebe ohne Adresse in OSM.
5. **AT/IT** (OCM): Betreibernamen und Adressen der Community sind oft unvollständig; Zuordnungsquote entsprechend geringer (Live-Werte unten).
6. **Generische OSM-Namen**: Erkennung über eine Wortliste; seltene generische Namen können als Standortname erscheinen (Quelle in den Details sichtbar).
