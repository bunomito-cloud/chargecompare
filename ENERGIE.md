# Energiemodell und Routenplanung (ab 2.14)

Alle Werte sind in der App änderbar: „Filter & Fahrzeug“ und Einstellungen → Fahrzeug. Annahmen sind als solche gekennzeichnet.
Code: `app/js/core.js` (`planStops`, `roundTrip`, `chargeMinutes`, `elevEnergy`) und `app/js/elevation.js`. Rechentests: `tests/energy214.test.mjs`.

## Bausteine

| Baustein | Umsetzung | Herkunft / Status |
|---|---|---|
| Nutzbare Akkukapazität | Standard 57,5 kWh, änderbar | **Nicht bestätigt.** Hersteller veröffentlichen die nutzbare Kapazität meist nicht. Für das Referenzfahrzeug (Model 3 SR+ LFP, Baujahr 2021, 55 kWh brutto) nennt ev-database.org 52,5 kWh als Schätzung, eine Messung 52,8 kWh (InsideEVs, 10.09.2021); geprüft am 26.12.2026. 57,5 kWh gehört zum Nachfolger mit 60 kWh ab Ende 2021. Deshalb Fahrzeugvorgabe „Model 3 SR+ LFP 2021“ wählen. Eine Fahrzeugzuordnung erfolgt nicht. Eigenen Wert ermitteln, z. B. Verbrauchsanzeige in kWh je % × 100. |
| Verbrauch | eigener Wert bei mildem Wetter (Standard 16 kWh/100 km = Annahme) | Nutzer |
| Temperatur | einmaliger Zuschlag +1 % je °C unter 15 °C, höchstens +30 % (5 °C → +10 %, 0 °C → +15 %); seit 3.7.4 über 25 °C +1 % je °C, höchstens +10 % | Modellannahme; nicht anwenden, wenn der Verbrauch bereits ein Winterwert ist (Feld leer lassen → keine Doppelzählung) |
| Ladeverluste | DC 6 %, AC 10 % (getrennt, änderbar) | Annahme, keine Herstellerangabe; bezahlt wird die an der Säule gemessene Menge |
| Vorkonditionierung | 1,5 kWh je DC-Stopp unter 10 °C | Annahme |
| Ladekurve | Anteil der Fahrzeugspitzenleistung je SoC: bis 15 % voll, 50 % → 65 %, 80 % → 30 %, 100 % → 10 %; begrenzt durch die Stationsleistung; AC konstant min(Station, Fahrzeug-AC) | generische Annahme (LFP-typischer Verlauf), keine gemessene Kurve. Seit 3.7.7 auch in der Ortssuche (vorher pauschal 65 % der Leistung); Beginn dort: Akkustand, sonst Mindestakku am Ladestopp. |
| Höhenprofil | AWS Open Data „Terrain Tiles“ (Terrarium, Zoom 9, kostenlos, ohne Schlüssel), über 5 km geglättet; bergauf m·g·Δh/0,9, bergab −m·g·Δh·Rekuperation | Masse 1900 kg und Rekuperation 60 % sind Annahmen (änderbar). Kleine Kuppen stecken im Grundverbrauch und werden deshalb geglättet. Ohne Höhendaten wird ohne Korrektur geplant, mit Hinweis. |
| SoC-Grenzen | Start-SoC, Ankunft am Ziel mind. (Standard = Reserve), Mindest-Akku an Ladestopps, max. Lade-SoC unterwegs (Standard 90 %, bis 100 %, wenn insgesamt günstiger oder ein Stopp entfällt) | Nutzer |
| Umwege | Straßenumweg je Station (OSRM). Stationen mit mehr als 20 km Umweg nur, wenn es keine Alternative gibt. Mehrweg über Akku/Reichweite: keine Empfehlung. | |
| Autobahnseite / Fahrtrichtung | nicht belegt; Umweg über die Straßenroute bildet Rastanlagen der Gegenrichtung nur indirekt ab | Grenze |

## Ladeplanung
Die Planung ist eine Optimierung über die gesamte Strecke (dynamische Programmierung über Stationen × Akkustand im 2,5-%-Raster). Die Ergebnisse werden anschließend exakt nachgerechnet.

**Ziel:** Minimiert werden
- Ladekosten,
- Zeitwert: 0,25 €/min für Ladezeit, Stopp-Aufwand von 10 min und Umweg,
- Stoppaufwand: 5 € je Stopp zusätzlich zu 10 min An-/Abfahrt (seit 3.1, vorher 15 €),
- Risikoaufschlag für unverbindliche Preise: 0,20 €/kWh (bestätigte Preise zuerst, wie seit 2.12).

Zeitwert, Stopp- und Risikoaufschlag dienen **nur der Auswahl**. Ausgewiesen werden ausschließlich echte Kosten. Zusätzlich zeigt die App, sofern günstiger, den „potenziell günstigeren“ Plan ohne Risikoaufschlag (unverbindliche Preise).

**Zeitabhängige Tarife:** Ein zweiter Durchlauf rechnet mit Preisen zur verzögerten Ankunftszeit, also inklusive vorheriger Ladepausen.

**Energiebilanz je Fahrt:**
- Fahrenergie (Strecke + Umwege + Höhe) = Start − Ankunft + in den Akku geladen.
- Unterwegs bezahlt = geladen + Verluste + Vorkonditionierung.

## Optimierungsziele (ab 2.15)
Auswahl in „Filter & Fahrzeug“; ausgewiesen werden immer die echten Kosten:
- **Ausgewogen** (Standard): Zeitwert 0,25 €/min (persönlich änderbar), 5 € je Stopp, Risikoaufschlag für unverbindliche Preise.
- **Preisoptimiert:** Zeitwert 0,02 €/min, 2 € je Stopp, kein Risikoaufschlag. Zusätzliche nutzbare Angebote können das Ergebnis nicht verschlechtern (Test `tests/opt215.test.mjs`).
- **Zeitoptimiert:** Zeitwert 3 €/min, 30 € je Stopp (seit 2.16).
- **Nur bestätigte Preise:** ohne lückenlose Kette gibt es einen klaren Hinweis.

Für alle Ziele gelten Unsicherheitsaufschläge (nur Auswahl): Zahlungsweg nicht belegt 0,15 €/kWh; Umweg nicht in Fahrtrichtung geprüft 1,5 €.

## Fahrtrichtung (ab 2.15)
Umweg = OSRM-Strecke vom Routenpunkt 3 km vor der Station → Station → Routenpunkt 3 km danach, abzüglich 6 km.
- Die Routenpunkte liegen auf der befahrenen Richtungsfahrbahn. Rastanlagen der Gegenrichtung erhalten so ihren tatsächlichen Umweg.
- Je 20-km-Abschnitt werden die 5 günstigsten Stationen geprüft; Hin- und Rückfahrt werden getrennt gemessen.
- „Richtung ungeprüft“ und „vermutlich Gegenrichtung/kein direkter Zugang“ (nah an der Route, aber mehr als 8 km Umweg) sind sichtbar gekennzeichnet.

## Hin- und Rückfahrt
Die Rückfahrt wird auf derselben Strecke geplant: gleiche Stationen, gespiegelte Kilometer, Preise zur Rückfahrtzeit, Höhenprofil in Gegenrichtung. Neue Netzabrufe sind dafür nicht nötig.

Getrennt ausgewiesen werden:
- unterwegs bezahlt (hin + zurück),
- Nachladung am Aufenthaltsort (von der Ankunft auf den Rückfahrt-SoC, plus Fahrten vor Ort, mit AC-Verlust),
- Wiederaufladen zu Hause auf den Ausgangs-SoC.

**Vergleichbare Gesamtkosten** werden nur berechnet, wenn Zielort- und Hauspreis eingetragen sind. Sonst erscheint die bekannte Teilsumme mit Hinweis.

Die Ergebnisse der Routenabnahme stehen in ABNAHME-2.14.md.
