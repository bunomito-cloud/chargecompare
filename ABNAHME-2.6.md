# Abnahme 2.6 – Datenqualität, Tariftransparenz, Zahlungssicherheit

Stand 13.12.2026. Gesichert vor Beginn: Branch `sicherung-2.5-stabil` (2.5 live), Arbeitsstand zusätzlich `arbeit-2.6`.

## Paket A – Datenqualität und Infrastruktur

| Anforderung | Umsetzung |
|---|---|
| Am Ladestandort vs. Umgebung | „Direkt am Ladestandort“ = ≤ 75 m vom Navigationsziel oder gleiche Adresse (Straße + Nr. + PLZ, aus OSM `addr:*`); sonst „In der Umgebung (≤ Umkreis)“. |
| Nächste und nächste geöffnete Alternative | je Art: „nächstgelegen“ und – falls verschieden – „nächstgelegen geöffnet“ (zur Ankunftszeit); fehlt eine geöffnete, steht das ausdrücklich da. |
| Name, Adresse, Entfernung, Zugang | Name, Adresse (falls in OSM), Luftlinie **und** Fußweg getrennt; Zugang (Kunden, privat …), Toiletten auch in Tankstellen/Gastronomie/Rastanlagen/Märkten (`toilets=yes`). |
| Luftlinie vs. Fußweg | Fußweg per FOSSGIS-Fußgängerrouting („Route, OSM“) beim Aufklappen; bei Ausfall „geschätzt (Luftlinie × 1,3)“ mit Hinweis. |
| Offizielle Websites | OSM `website`/`contact:website`/`url` (nur https/http-Links). |
| Filialen nie vermischen | jede OSM-Einrichtung bleibt eigener Eintrag (eigene ID, Position, Öffnungszeiten), auch bei gleichem Namen. |
| Öffnungszeiten | Ortszeit Europe/Berlin; Wochentage, Zeiten über Mitternacht, `PH` (Feiertage DE/AT/IT/NL berechnet), `SH` (Schulferien) → Hinweis „in Schulferien abweichend“; nächste bekannte Öffnung (bis 14 Tage); regionale Feiertage DE → „Öffnung ungewiss“; nicht auswertbar → Rohtext; ohne Angabe → „unbekannt“ (nie „geschlossen“). |
| Route | Öffnungszustand zur geschätzten Ankunft am Stopp (inkl. vorheriger Ladepausen). |
| Gekennzeichnet | „laut veröffentlichten Öffnungszeiten (OpenStreetMap), nicht live bestätigt“; Prüfdatum `check_date`, älter als 2 Jahre → „evtl. veraltet“. |
| Quellen (A3) | geprüft: OSM-Zahlungs-/Authentifizierungstags (aufgenommen), FOSSGIS-Routing (aufgenommen); nicht aufgenommen: Betreiber-Stationsseiten (kein maschinenlesbarer, lizenzklarer Zugang), Electroverse/Roamingportale (geschützt), Google Maps (unzulässig), Mobilithek-Direktzugang (bis Freigabe zurückgestellt). |

## Paket B – Tariftransparenz und Zahlungssicherheit

| Anforderung | Umsetzung |
|---|---|
| Tarifarten | Ad-hoc ohne Registrierung · Direkttarif mit Betreiberkonto · App/Mitgliedschaft · Roaming (Fremdanbieter) · Tesla-Fahrer / Nicht-Tesla · Aktion · Durchschnittswert. Durchschnittswerte werden **nie** als Ladepunktpreis gerechnet. Mehrere Tarife einer Station → Spanne mit Differenz. |
| Zeitfenster | „Keine Zeitfenster ausgewiesen. Kein garantierter Festpreis …“ oder: aktueller Preis bis …, danach …, Abschnitte der nächsten 24 h; MwSt-Ausweis je Quelle; Quelle und Stand je Tarif. |
| Route | Preis zur Ankunft; Tarifwechsel während des Ladens wird angezeigt, Abrechnungsregel als „nicht veröffentlicht“ gekennzeichnet. |
| Zahlungsmatrix | girocard/Kreditkarte am Terminal, kontaktlos, QR + Browser, Kreditkarte online, Apple Pay, Google Pay, PayPal, App ohne/mit Konto, Ladekarte, Tesla-Konto – je ✓/✕/? mit Quelle. AFIR-Ad-hoc: Hinweis auf AFIR Art. 5, Form (Terminal oder QR/Browser) **nicht gemeldet**, keine Zeile wird ohne Beleg „✓“. OSM-Zahlungsangaben nur bei eindeutiger Betreiberzuordnung, als Community-Angabe mit Prüfdatum. |
| Voraussetzungen | Konto/App/Karte, Mitgliedschaft, Gebühren (Start, Zeit, Blockier-, Parken laut OSM), Kartenreservierung (Betrag nur mit Quelle, sonst „nicht gemeldet“), Link zur Betreiber-/Zahlungsseite, falls bekannt. |
| Empfehlungslogik | Stufen *Zahlung belegt* · *Ad-hoc gesetzlich* (Visa/Mastercard im Profil) · *Nutzbarkeit ungeklärt* · *nicht im Profil*. „Günstigste Option“, Komfort, Strategie, Ersatz nur aus belegt/gesetzlich; günstigere ungeklärte Option als eigene Karte „Günstigster Preis – Nutzbarkeit ungeklärt“ mit Preisdifferenz. Ladeplan bevorzugt belegte Zahlungswege. Kosten/Ladezeit/Umweg/Komfort unverändert. |
| Erfassung/Import | neue Zahlungsarten und Tarifarten; Felder `requires`, `preauth`, `payUrl`, `window`, `validUntil`; „Karte (Form unklar)“ als Vorgabe. Profil: Google Pay, PayPal (Standard aus, bestehende Einstellungen bleiben). |

## Referenzfall E-Center Schätz / GETEC (Kurt-Triest-Straße 5, Nürnberg)

Erneut geprüft (Websuche 13.12.2026; Betreiberseiten aus der Arbeitsumgebung nicht abrufbar):

| Angabe | Ergebnis |
|---|---|
| Direktpreis 0,32 €/kWh | **bestätigt** durch die AFIR-Meldung (Mobilithek via Ladekrone): 0,32 €/kWh, keine Zeitfenster. |
| Electroverse-Durchschnitt 0,48 €/kWh | nicht unabhängig belegbar (geschützte Roamingdaten) – nicht übernommen; als Durchschnitt nur per eigener Erfassung möglich, wird nie gerankt. |
| m8mit Browser-Zahlung Visa/MC, ohne Konto, 50 € Reservierung | über die Websuche nicht verifizierbar → nicht fest hinterlegt. App zeigt: Ad-hoc gesetzlich, Form nicht gemeldet, Reservierung „nicht gemeldet“. Mit eigener Erfassung („Kreditkarte online“, Reservierung) wird daraus „Zahlung belegt“ (getestet). |
| Kein physisches Terminal bestätigt | App behauptet kein Terminal (Zeile „?“). |
| 4 Ladepunkte | 4 Ladepunkte, als mögliche Doppelmeldung gekennzeichnet (seit 2.5). |
| Kalchreuther Bäcker im EDEKA / Bäcker Feihl | getrennte Einträge: Kalchreuther Bäcker 28 m „direkt am Ladestandort“, OSM ohne Öffnungszeiten → „unbekannt“; zweite Kalchreuther-Filiale 429 m „Mo-Sa 07-20; PH,Su off“ → Sonntag geschlossen, öffnet Mo 07:00; Feihl 453 m „Su 07:00-17:00“ → Sonntag „geöffnet bis 17:00“. Die Sonntagsschließung der EDEKA-Filiale ist in OSM nicht erfasst und wird deshalb nicht behauptet. |

Keine Sonderlösung im Code: alle Prüfungen laufen über die allgemeine Logik.

## Datenqualität (Probe Deutschland, 13.12.2026)

- OSM-Ladestationen: 48 211, davon mit `payment:*` 4 895 (10 %), mit `authentication:*` 10 364 (21 %).
- AFIR 88 915 Einträge → 53 273 Standorte; OSM-Treffer 30 %; benannt 24 %; Kapazität gleich in 73 % der Vergleiche.
- Infrastruktur Raum Nürnberg (Kachel 494_110): 2 051 Einrichtungen, Adresse 60 %, Website 36 %, Prüfdatum 35 %.
- Fußwegrouting FOSSGIS: HTTP 200, CORS `*`, Referenz EDEKA → Feihl 695 m Fußweg (453 m Luftlinie).

## Tests

| Test | Ergebnis |
|---|---|
| Unit: tariff 8/8, core 19/19, poi 6/6, sites 9/9 | bestanden |
| acceptance26 (lokal, echte Daten, iPhone-Emulation): GETEC-Tarif/Zahlung/Popup, Filialen, Abschnitte, Fußweg inkl. erzwungenem Ausfall, Empfehlungen in Nürnberg/München/Innsbruck/Amsterdam, Route Nürnberg–München, Datenerhalt nach Neustart, keine JS-Fehler | ALLE OK |
| Regression lokal: acceptance, 21, 22, 23, 24, 25, resilience, storage | ALLE OK |
| acceptance23s lokal | 4 Prüfungen zur NL-Live-Belegung scheitern, weil die lokalen NDW-Daten > 90 min alt sind → Live-Prüfung |
| acceptance26 lokal mit älterem Datenbestand (2.5, ohne Schema 3) | ALLE OK – fehlende Felder gekennzeichnet |
| **Live-Regression** (https://bunomito-cloud.github.io/chargecompare/, 13.12.2026 11:40–11:48 UTC, einmalig): acceptance26, 25, 24, 23, 23s, 22, 21, acceptance, resilience, storage | **10/10 bestanden, 0 Fehler** (23s inkl. NL-Live-Belegung jetzt bestanden) |

Getrennt ausgewiesen: automatisierte Tests und iPhone-Emulation (Playwright, WebKit-Profil iPhone) – **kein** Test auf echtem Gerät durch mich.

## Veröffentlichung und Datenaufbereitung (getrennt, 13.12.2026)

- Ursache der langen Läufe: Download der Geofabrik-Auszüge (im gemeinsamen Lauf DE 4,9 GB in 58 min, AT 13,5 min, IT nach 66 min unvollständig); die Verarbeitung selbst ist kurz.
- `pages.yml` (Veröffentlichung) lädt nichts mehr von Geofabrik, übernimmt nur den letzten vollständigen Stand aus dem Actions-Cache (`poi-v3-*`, Rückfall `poi-v2-*`/`poi-v1-*`); Dauer ≈ 1 min. Zeitlimit 150 min (unverändert).
- `poi.yml` (Datenaufbereitung, eigenständig): je Land ein paralleler Job, danach `build_poi.py --merge` (lokal geprüft: byte-gleich zu einem Gesamtlauf), Cache `poi-v3-<Woche>-<Lauf>`, anschließend Veröffentlichung des aktuellen main-Stands anstoßen. Wöchentlich sonntags; schlägt ein Land fehl, wird nichts gespeichert – der bisherige Stand bleibt.
- 2.6 live seit 13.12.2026 11:39 UTC mit Infrastruktur-Datenbestand **poi-v2 vom 12.12.2026** (OSM-Stand 12.12.). Die App kennzeichnet: Adressen, Websites, Prüfdaten und OSM-Zahlungsangaben „im aktuellen Datenbestand noch nicht enthalten“.

**Ausstehender Datenbestand (Stand Abschluss 13.12.2026 ~13:15 UTC):** Erster getrennter Lauf 49104880251 – Deutschland (7 min), Österreich (11 min), Niederlande (19 min) fertig; Italien lädt noch (Geofabrik-Download langsam), Zeitlimit des Länderjobs 150 min (≈ 14:08 UTC). Gelingt er, erscheint der neue Bestand automatisch (Kennzeichnung entfällt, da `schema: 3`). Scheitert er, bleibt poi-v2 aktiv und der nächste Sonntagslauf versucht es erneut.

**Keine Beeinträchtigung von 2.7:** Der Datenlauf schreibt ausschließlich einen neuen Cache-Eintrag `poi-v3-…` und stößt danach eine Veröffentlichung des dann aktuellen main-Stands an (gleiche Warteschlange `pages`, laufende Veröffentlichungen werden nicht abgebrochen). Er ändert weder Code noch Repository. Regeln für 2.7: Entwicklung auf eigenem Branch, main erst nach Test; ändert 2.7 das Datenformat, neuer Cache-Präfix (`poi-v4-`); eine Änderung an `pipeline/build_poi.py`, `pipeline/osm_sites.py` oder `poi.yml` auf main bricht einen laufenden Datenlauf automatisch ab (`cancel-in-progress`).

## Offene Grenzen

- Zahlungsform je Ladepunkt ist in AFIR nicht gemeldet; OSM-Angaben decken nur ~10 % der Ladestationen ab.
- Kartenreservierungen, Roamingpreise und Abrechnung bei Tarifwechsel während des Ladens werden von keiner freien Quelle geliefert.
- Öffnungszeiten nur laut OSM, nicht live; regionale Feiertage in DE ohne sicheres Bundesland → „ungewiss“.
- Fußwegrouting ist ein kostenloser Dienst ohne Verfügbarkeitszusage (Rückfall Schätzung).
- Infrastruktur-Datenbestand mit den 2.6-Feldern ausstehend (siehe oben); bis dahin gekennzeichnet.
- Geofabrik-Downloadgeschwindigkeit schwankt stark (DE heute 7 bzw. 58 min) – ohne Zusage.
- Fußwegrouting in den automatisierten Tests aus der Arbeitsumgebung blockiert → dort Rückfall „geschätzt“ geprüft; der Dienst selbst antwortet aus GitHub Actions mit HTTP 200 und CORS.
- Kilowatt Index: Nutzungsrechte weiterhin nicht schriftlich geklärt. Mobilithek-Direktzugang und zentraler OCM-Zugang nicht aktiviert (ohne Freigabe).
