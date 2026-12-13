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
| Live nach Veröffentlichung | siehe Abschlussbericht |

Getrennt ausgewiesen: automatisierte Tests und iPhone-Emulation (Playwright, WebKit-Profil iPhone) – **kein** Test auf echtem Gerät durch mich.

## Offene Grenzen

- Zahlungsform je Ladepunkt ist in AFIR nicht gemeldet; OSM-Angaben decken nur ~10 % der Ladestationen ab.
- Kartenreservierungen, Roamingpreise und Abrechnung bei Tarifwechsel während des Ladens werden von keiner freien Quelle geliefert.
- Öffnungszeiten nur laut OSM, nicht live; regionale Feiertage in DE ohne sicheres Bundesland → „ungewiss“.
- Fußwegrouting ist ein kostenloser Dienst ohne Verfügbarkeitszusage (Rückfall Schätzung).
- Kilowatt Index: Nutzungsrechte weiterhin nicht schriftlich geklärt. Mobilithek-Direktzugang und zentraler OCM-Zugang nicht aktiviert (ohne Freigabe).
