# Prüfprotokoll ChargeCompare 2.3 – dynamische Ladepreiskarte und Betriebsstatus

Erzeugt 12.12.2026, 17:23:48. App: https://bunomito-cloud.github.io/chargecompare/ (Version 2.3).
Echte Live-Daten, Chromium mit iPhone-13-Emulation (Touch), OCM-Schlüssel gesetzt.

## Ergebnis

| Prüfung | Ergebnis |
|---|---|
| Unit-Tests (inkl. 5 technischer Statustestfälle) | 19 bestanden, 0 fehlgeschlagen |
| 2.3 Betriebsstatus gegen GitHub Pages (echte Daten + technische Testfälle) | alle 22 Prüfungen bestanden |
| 2.3 Betriebsstatus lokal | alle bestanden |
| 2.3 Kartenbewegungen gegen GitHub Pages | alle 107 Prüfungen bestanden |
| 2.3 Kartenbewegungen lokal | alle bestanden |
| Regression 2.0 (22 Fälle) gegen GitHub Pages | 22 Fälle, alle bestanden |
| Abnahme 2.1 gegen GitHub Pages | alle 72 Prüfungen bestanden |
| Abnahme 2.2 gegen GitHub Pages | alle bestanden |

## Geschwindigkeit und Datenverbrauch je Kartenbewegung (Live)

Zeit = von der Kartenbewegung bis zur fertig berechneten Liste (inkl. 450 ms Wartezeit nach Bewegungsende). Daten = Stations-, Preis- und Routendaten ohne Kartenbilder.

| Strecke | Schritt | Zeit | Stationen | mit Preis | Daten | Abrufe im Einzelnen |
|---|---|---|---|---|---|---|
| Nbg-Bamberg | Erlangen | 1,4 s | 21 | 20 | 7 kB | Kartenkacheln 4× 125 kB, OCM 1× 5 kB, OSRM 1× 2 kB |
| Nbg-Bamberg | Forchheim | 1,5 s | 28 | 28 | 19 kB | Kartenkacheln 4× 116 kB, AFIR-Kacheln 2× 16 kB, OCM 1× 1 kB, OSRM 1× 2 kB |
| Nbg-Bamberg | Bamberg | 1,1 s | 26 | 25 | 5 kB | Kartenkacheln 4× 121 kB, OCM 1× 3 kB, OSRM 1× 2 kB |
| Nbg-Bamberg | zurück Forchheim (Cache) | 0,5 s | – | – | 0 kB | Kartenkacheln 2× 1 kB |
| Nbg-Bamberg | Zoom 9 Nürnberg–Bamberg gesamt | 2,0 s | 289 | – | 122 kB | Kartenkacheln 9× 434 kB, AFIR-Kacheln 7× 29 kB, OCM 1× 89 kB, OSRM 1× 4 kB |
| Ffm-Wuerzburg | Hanau | 1,3 s | 32 | 27 | 15 kB | Kartenkacheln 6× 169 kB, OCM 1× 13 kB, OSRM 1× 2 kB |
| Ffm-Wuerzburg | Aschaffenburg | 1,2 s | 23 | 22 | 30 kB | Kartenkacheln 4× 125 kB, AFIR-Kacheln 2× 20 kB, OCM 1× 8 kB, OSRM 1× 2 kB |
| Ffm-Wuerzburg | Spessart A3 | 1,4 s | 12 | 12 | 15 kB | Kartenkacheln 6× 165 kB, AFIR-Kacheln 2× 10 kB, OCM 1× 4 kB, OSRM 1× 1 kB |
| Ffm-Wuerzburg | Würzburg | 1,6 s | 50 | 49 | 37 kB | Kartenkacheln 4× 120 kB, AFIR-Kacheln 1× 20 kB, OCM 1× 13 kB, OSRM 1× 4 kB |
| Innsbruck-Bozen | Brenner | 1,5 s | 3 | 1 | 12 kB | Kartenkacheln 6× 165 kB, OCM 1× 11 kB, OSRM 1× 1 kB |
| Innsbruck-Bozen | Sterzing | 1,4 s | 5 | 0 | 5 kB | Kartenkacheln 4× 110 kB, OCM 1× 5 kB |
| Innsbruck-Bozen | Brixen | 1,1 s | 6 | 0 | 14 kB | Kartenkacheln 6× 141 kB, OCM 1× 14 kB |
| Innsbruck-Bozen | Bozen | 1,2 s | 13 | 1 | 22 kB | Kartenkacheln 4× 115 kB, OCM 1× 21 kB, OSRM 1× 1 kB |

## Prüfungen gegen GitHub Pages – Kartenbewegungen

**gesten**
- OK Auswahl aus der Liste zentriert die Karte, löst aber kein Nachladen aus (Läufe 1 → 1)
- OK echte Ziehgeste: Karte verschoben (49.544 → 49.520), Ausschnitt nach 2.1 s nachgeladen (4 Stationen)
- OK Tipp auf Marker (Popup) löst kein Nachladen aus

**Nbg-Bamberg**
- OK Startsuche Nürnberg: 148 Stationen, 144 mit Preis

**Nbg-Bamberg · Erlangen**
- OK Ausschnitt nachgeladen in 1.4 s: 21 Stationen, 20 mit Preis; Startpunkt bleibt Nürnberg · DE
- OK Karte nicht zurückgesetzt (Mitte 49.5999, 11.0001, Zoom 12)
- OK alle Ergebnisse liegen im sichtbaren Ausschnitt
- OK Liste synchron (21 Einträge, „Alle 21 Stationen (nach Gesamtkosten)“), Empfehlungen aus dem Ausschnitt
- OK je Station ein Marker, Markerpreis = Rangpreis (21 Marker, 0 Abweichungen)
- OK unbekannte Preise ehrlich: 1 ohne Preis, nie 0
- OK Tesla: Rangpreis nur Fahrertarif (0/0 mit Fahrertarif)
- OK Filter DC eingehalten

**Nbg-Bamberg · Forchheim**
- OK Ausschnitt nachgeladen in 1.5 s: 28 Stationen, 28 mit Preis; Startpunkt bleibt Nürnberg · DE
- OK Karte nicht zurückgesetzt (Mitte 49.7199, 11.0601, Zoom 12)
- OK alle Ergebnisse liegen im sichtbaren Ausschnitt
- OK Liste synchron (28 Einträge, „Alle 28 Stationen (nach Gesamtkosten)“), Empfehlungen aus dem Ausschnitt
- OK je Station ein Marker, Markerpreis = Rangpreis (28 Marker, 0 Abweichungen)
- OK unbekannte Preise ehrlich: 0 ohne Preis, nie 0
- OK Tesla: Rangpreis nur Fahrertarif (1/1 mit Fahrertarif)
- OK Filter DC eingehalten

**Nbg-Bamberg · Bamberg**
- OK Ausschnitt nachgeladen in 1.1 s: 26 Stationen, 25 mit Preis; Startpunkt bleibt Nürnberg · DE
- OK Karte nicht zurückgesetzt (Mitte 49.8901, 10.8899, Zoom 12)
- OK alle Ergebnisse liegen im sichtbaren Ausschnitt
- OK Liste synchron (26 Einträge, „Alle 26 Stationen (nach Gesamtkosten)“), Empfehlungen aus dem Ausschnitt
- OK je Station ein Marker, Markerpreis = Rangpreis (26 Marker, 0 Abweichungen)
- OK unbekannte Preise ehrlich: 1 ohne Preis, nie 0
- OK Tesla: Rangpreis nur Fahrertarif (0/0 mit Fahrertarif)
- OK Filter DC eingehalten
- OK Entfernungen ab Startpunkt (Abweichung 0.000 km; 26/26 Stationen liegen näher an der Kartenmitte, werden aber ab Start gerechnet; kleinster Mehrweg 113 km)

**Nbg-Bamberg · Cache**
- OK Rückkehr nach Forchheim ohne neue Stations-/OCM-Abrufe in 0.5 s (Netz: {"Kartenkacheln":{"n":2,"kb":1}})

**Nbg-Bamberg · schnelle Folge**
- OK 3 Bewegungen in 0,3 s → 1 Berechnung, passend zum letzten Ausschnitt (Zoom 13)

**Nbg-Bamberg · Filter AC**
- OK AC-Filter im Ausschnitt: 107 AC-Stationen, Karte bleibt (49.89, 10.89)

**Nbg-Bamberg · großer Ausschnitt**
- OK Zoom 9 (≈ 93 km Diagonale) in 2.0 s: 289 Stationen als 29 Kartensymbole (20 Sammelmarker)

**Nbg-Bamberg · Grenze**
- OK Zoom 7: „Kartenausschnitt zu groß zum Nachladen (≈ 373 km Diagonale) …“ – keine Datenabrufe, vorhandene Marker bleiben gruppiert

**Nbg-Bamberg · aus**
- OK Automatik aus: Verschieben lädt nichts nach, Einstellung gespeichert

**Ffm-Wuerzburg**
- OK Startsuche Frankfurt am Main: 238 Stationen, 224 mit Preis
- OK Entfernungen ab Startpunkt (Abweichung 0.000 km; 50/50 Stationen liegen näher an der Kartenmitte, werden aber ab Start gerechnet; kleinster Mehrweg 222 km)

**Ffm-Wuerzburg · Hanau**
- OK Ausschnitt nachgeladen in 1.3 s: 32 Stationen, 27 mit Preis; Startpunkt bleibt Frankfurt am Main · DE
- OK Karte nicht zurückgesetzt (Mitte 50.1299, 8.9199, Zoom 12)
- OK alle Ergebnisse liegen im sichtbaren Ausschnitt
- OK Liste synchron (32 Einträge, „Alle 32 Stationen (nach Gesamtkosten)“), Empfehlungen aus dem Ausschnitt
- OK je Station ein Marker, Markerpreis = Rangpreis (32 Marker, 0 Abweichungen)
- OK unbekannte Preise ehrlich: 5 ohne Preis, nie 0
- OK Tesla: Rangpreis nur Fahrertarif (2/2 mit Fahrertarif)
- OK Filter DC eingehalten

**Ffm-Wuerzburg · Aschaffenburg**
- OK Ausschnitt nachgeladen in 1.2 s: 23 Stationen, 22 mit Preis; Startpunkt bleibt Frankfurt am Main · DE
- OK Karte nicht zurückgesetzt (Mitte 49.9701, 9.1499, Zoom 12)
- OK alle Ergebnisse liegen im sichtbaren Ausschnitt
- OK Liste synchron (23 Einträge, „Alle 23 Stationen (nach Gesamtkosten)“), Empfehlungen aus dem Ausschnitt
- OK je Station ein Marker, Markerpreis = Rangpreis (23 Marker, 0 Abweichungen)
- OK unbekannte Preise ehrlich: 1 ohne Preis, nie 0
- OK Tesla: Rangpreis nur Fahrertarif (0/0 mit Fahrertarif)
- OK Filter DC eingehalten

**Ffm-Wuerzburg · Spessart A3**
- OK Ausschnitt nachgeladen in 1.4 s: 12 Stationen, 12 mit Preis; Startpunkt bleibt Frankfurt am Main · DE
- OK Karte nicht zurückgesetzt (Mitte 49.8502, 9.6, Zoom 11)
- OK alle Ergebnisse liegen im sichtbaren Ausschnitt
- OK Liste synchron (12 Einträge, „Alle 12 Stationen (nach Gesamtkosten)“), Empfehlungen aus dem Ausschnitt
- OK je Station ein Marker, Markerpreis = Rangpreis (12 Marker, 0 Abweichungen)
- OK unbekannte Preise ehrlich: 0 ohne Preis, nie 0
- OK Tesla: Rangpreis nur Fahrertarif (0/0 mit Fahrertarif)
- OK Filter DC eingehalten

**Ffm-Wuerzburg · Würzburg**
- OK Ausschnitt nachgeladen in 1.6 s: 50 Stationen, 49 mit Preis; Startpunkt bleibt Frankfurt am Main · DE
- OK Karte nicht zurückgesetzt (Mitte 49.79, 9.9299, Zoom 12)
- OK alle Ergebnisse liegen im sichtbaren Ausschnitt
- OK Liste synchron (50 Einträge, „Alle 50 Stationen (nach Gesamtkosten)“), Empfehlungen aus dem Ausschnitt
- OK je Station ein Marker, Markerpreis = Rangpreis (50 Marker, 0 Abweichungen)
- OK unbekannte Preise ehrlich: 1 ohne Preis, nie 0
- OK Tesla: Rangpreis nur Fahrertarif (1/1 mit Fahrertarif)
- OK Filter DC eingehalten

**Innsbruck-Bozen**
- OK Startsuche Innsbruck: 13 Stationen, 2 mit Preis

**Innsbruck-Bozen · Brenner**
- OK Ausschnitt nachgeladen in 1.5 s: 3 Stationen, 1 mit Preis; Startpunkt bleibt Innsbruck · AT
- OK Karte nicht zurückgesetzt (Mitte 47.0002, 11.4999, Zoom 11)
- OK alle Ergebnisse liegen im sichtbaren Ausschnitt
- OK Liste synchron (3 Einträge, „Alle 3 Stationen (nach Gesamtkosten)“), Empfehlungen aus dem Ausschnitt
- OK je Station ein Marker, Markerpreis = Rangpreis (3 Marker, 0 Abweichungen)
- OK unbekannte Preise ehrlich: 2 ohne Preis, nie 0
- OK Tesla: Rangpreis nur Fahrertarif (0/0 mit Fahrertarif)
- OK Filter DC eingehalten

**Innsbruck-Bozen · Sterzing**
- OK Ausschnitt nachgeladen in 1.4 s: 5 Stationen, 0 mit Preis; Startpunkt bleibt Innsbruck · AT
- OK Karte nicht zurückgesetzt (Mitte 46.9, 11.4299, Zoom 12)
- OK alle Ergebnisse liegen im sichtbaren Ausschnitt
- OK Liste synchron (5 Einträge, „Alle 5 Stationen (nach Gesamtkosten)“), Empfehlungen aus dem Ausschnitt
- OK je Station ein Marker, Markerpreis = Rangpreis (5 Marker, 0 Abweichungen)
- OK unbekannte Preise ehrlich: 5 ohne Preis, nie 0
- OK Tesla: Rangpreis nur Fahrertarif (0/0 mit Fahrertarif)
- OK Filter DC eingehalten

**Innsbruck-Bozen · Brixen**
- OK Ausschnitt nachgeladen in 1.1 s: 6 Stationen, 0 mit Preis; Startpunkt bleibt Innsbruck · AT
- OK Karte nicht zurückgesetzt (Mitte 46.72, 11.65, Zoom 12)
- OK alle Ergebnisse liegen im sichtbaren Ausschnitt
- OK Liste synchron (6 Einträge, „Alle 6 Stationen (nach Gesamtkosten)“), Empfehlungen aus dem Ausschnitt
- OK je Station ein Marker, Markerpreis = Rangpreis (6 Marker, 0 Abweichungen)
- OK unbekannte Preise ehrlich: 6 ohne Preis, nie 0
- OK Tesla: Rangpreis nur Fahrertarif (0/0 mit Fahrertarif)
- OK Filter DC eingehalten

**Innsbruck-Bozen · Bozen**
- OK Ausschnitt nachgeladen in 1.2 s: 13 Stationen, 1 mit Preis; Startpunkt bleibt Innsbruck · AT
- OK Karte nicht zurückgesetzt (Mitte 46.4999, 11.3499, Zoom 12)
- OK alle Ergebnisse liegen im sichtbaren Ausschnitt
- OK Liste synchron (13 Einträge, „Alle 13 Stationen (nach Gesamtkosten)“), Empfehlungen aus dem Ausschnitt
- OK je Station ein Marker, Markerpreis = Rangpreis (13 Marker, 0 Abweichungen)
- OK unbekannte Preise ehrlich: 12 ohne Preis, nie 0
- OK Tesla: Rangpreis nur Fahrertarif (1/1 mit Fahrertarif)
- OK Filter DC eingehalten
- OK Entfernungen ab Startpunkt (Abweichung 0.000 km; 13/13 Stationen liegen näher an der Kartenmitte, werden aber ab Start gerechnet; kleinster Mehrweg 221 km)

**Innsbruck-Bozen · Tesla**
- OK Supercharger im Ausschnitt Bozen mit Fahrertarif: [{"n":"Supercharger Tesla Bolzano","e":0.47,"k":"tesla","s":"BESTÄTIGT"}]

**strecke-unverändert**
- OK Strecke Nürnberg–München (375 Stationen): Verschieben ändert nichts

**neue-suche**
- OK neue Ortssuche: Startpunkt Bamberg · DE, wieder Umkreissuche

**konsole**
- OK keine Skriptfehler 

## Prüfungen gegen GitHub Pages – Betriebsstatus

TECHNISCHER TESTFALL = im Browser manipulierte NDW-Kachelantwort (nur im Test, nie in der App); alle übrigen Prüfungen mit echten Daten.

**S1 echt NL**
- OK Amsterdam: 100 Stationen, 94 mit Live-Belegung, Verteilung {"down":6,"free":46,"part":31,"full":13,"unk":4}
- OK keine defekte Station empfohlen (free, part, free, free)
- OK Empfehlungskarte zeigt Betriebsstatus und Belegung
- OK Statusstand (NDW-Veröffentlichung) 2026-12-12T16:16:00+00:00
- OK 6 gestörte Stationen standardmäßig ausgeblendet (Karte+Liste)
- OK jeder Marker trägt ein Statussymbol (94 Marker, 10 einzeln sichtbar, Rest in Clustern)
- OK Marker-Status = Listen-/Ergebnisstatus (0 Abweichungen)
- OK Popup: ChargePoint | 400 Vijfhuizerweg, 2141 CV Vijfhuizen | Preis: 0,60 €/kWh · Ad-hoc-Preis (ohne Vertrag) · BESTÄTIGT | Leistung: 300 kW DC · 4 Ladepunkte | Zahlung: Ad-hoc ohne Vertrag: Kartenterminal oder QR-Code/Web (Kredit-/Debitkarte, Apple Pay) – genaue Art 
- OK Schalter „gestörte zeigen“: sichtbar, aber weiterhin nicht empfohlen
- OK Kartenausschnitt Amsterdam-Süd: 6 Stationen, 5 live, {"part":2,"free":3,"down":1}

**S2 echt DE**
- OK Nürnberg: 147 Stationen, Verteilung {"unk":147} – keine erfundene Belegung
- OK Hinweis „keine aktuellen Belegungsdaten“ im Ergebnis

**T1 defekt**
- OK TECHNISCHER TESTFALL: bisherige Top-Empfehlung als gestört gemeldet → nicht mehr empfohlen (neu: ndw:93f8cf13-aab9-4ec3-ba08-a865778561ec)
- OK gestörte Station ohne Schalter nicht auf der Karte

**T2 voll**
- OK TECHNISCHER TESTFALL: voll belegte günstigste Station bleibt nach Kosten vorn, mit Alternative: „Momentaufnahme vollständig belegt – Alternative: Shell Recharge (2,8 km entfernt, frei, ≈ 23,84 €).“

**T3 teilweise defekt**
- OK TECHNISCHER TESTFALL: teilweise gestört – 2 von 3 Ladepunkten außer Betrieb, 1 funktionsfähig (NDW, Stand 12.12., 17:16)

**T4 veraltet**
- OK TECHNISCHER TESTFALL: Status 3 h alt → keine Belegung als live ({"down":6,"unk":94})

**T5 Quellenausfall**
- OK TECHNISCHER TESTFALL: NDW nicht erreichbar → 16 Stationen (andere Quellen), keine als defekt markiert; Quellen: FEHLER NDW Open Data (NL); OK Mobilithek AFIR (via Ladekrone); OK Open Charge Map; OK Kilowatt Index (Tesla-Preise)
- OK Hinweis im Ergebnis

**S4 Route**
- OK Amsterdam→Maastricht: 3 Empfehlungen, Status free, part, free
- OK Hinweis bei späteren Stopps: Kein Ausblick: bis zur Ankunft (≈ 17:48) kann sich die Belegung deutlich ändern; keine Reservierung.

**Konsole**
- OK keine JS-Fehler (0)

## Umsetzung 2.3 (dynamische Kartensuche)

- **Auslöser:** Nur echte Gesten auf der Karte (Ziehen, Pinch- oder Scroll-Zoom, Zoomtasten, Doppeltipp). Geladen wird 450 ms nach Ende der Bewegung. Eigene Kartenbewegungen der App lösen nichts aus: das Einpassen nach der Suche, die Auswahl aus der Liste und das Mitführen beim Öffnen eines Popups.
- **Abschaltbar:** Schalter „Karte folgt“ unter der Karte, standardmäßig an. Die Einstellung wird gespeichert.
- **Datenquellen:** dieselben wie bisher. AFIR- und NDW-Kacheln (0,25°) und Tesla-Preise kommen aus dem vorhandenen Zwischenspeicher. Open Charge Map wird per Rechteck abgefragt, mit 30 % Rand als Vorrat. Die Ergebnisse bleiben 10 Minuten gespeichert, und ein Ausschnitt innerhalb eines schon geladenen Rechtecks löst keine Abfrage aus. Straßenentfernungen ab dem Startpunkt kommen per OSRM, eine Anfrage für die 40 günstigsten neuen Stationen. Die Ergebnisse werden gespeichert.
- **Keine parallelen oder überholten Abrufe:** Es läuft immer nur ein Abruf. Bewegt sich die Karte währenddessen, wird anschließend nur der neueste Ausschnitt geladen. Ein Ergebnis, das von einer neuen Suche überholt wurde, wird verworfen.
- **Grenze:** Ausschnitte über 160 km Diagonale werden nicht nachgeladen („bitte hineinzoomen“). Die vorhandenen Marker bleiben gruppiert.
- **Startpunkt:** Entfernung, Mehrweg, Kosten und Empfehlungen gelten immer ab dem gesuchten Ort. Die Kartenmitte wird nie als Fahrzeugstandort verwendet. Der Suchkreis um den Startpunkt bleibt sichtbar.
- **Unverändert:** Streckenplanung (dort wird nichts nachgeladen), Preisfarben, Tesla-Fahrertarife, Filter, Zahlungsprofil, Kennzeichnung unbekannter Preise.

## Umsetzung 2.3 (Betriebsstatus und Belegung)

**Geprüfte Quellen**

| Quelle | Betriebsstatus | Belegung | Nutzung in der App |
|---|---|---|---|
| NDW Open Data (NL), OCPI-Ladepunktdatei | ja, je Ladepunkt (AVAILABLE, CHARGING, OUTOFORDER, INOPERATIVE …) | ja, Momentaufnahme | ja – stündlich per GitHub Action zusammengefasst (frei/belegt/gestört/ohne Meldung je DC/AC), Stand = Veröffentlichungszeit der NDW-Datei |
| Mobilithek/AFIR (DE) via Ladekrone | nein (nur statische Daten und Preise) | nein | Status nur über Mobilithek-Abonnement der dynamischen Datenangebote je Betreiber (Registrierung/Vertrag) – nicht frei zugänglich, daher nicht genutzt |
| Open Charge Map | Community-Status mit Datum (z. B. „Not Operational“) | nein | ja, nur als Community-Meldung: „außer Betrieb“ nur bei Meldung ≤ 180 Tage (vorübergehend ≤ 30 Tage), nie als Live-Belegung |
| Tesla / Kilowatt Index | nein | nein | – (Tesla-Belegung nur in der Tesla-App, keine freie Schnittstelle) |
| Offizielle Betreiberquellen (EnBW, Ionity, Aral …) | nur in eigenen Apps | nur in eigenen Apps | keine offene, zulässige Schnittstelle |

**Regeln in der App**

- Fünf Zustände: frei · teilweise belegt · vollständig belegt · außer Betrieb · unbekannt. Gezählt werden nur kompatible Ladepunkte (DC bei DC-Filter, AC bei AC-Filter), z. B. „2 von 4 funktionsfähigen Ladepunkten frei“, „1 von 4 außer Betrieb“ (teilweise gestörter Park bleibt empfehlbar).
- Preis, Betriebsstatus und Belegung werden getrennt angezeigt, jeweils mit Quelle und eigenem Datenstand.
- Belegung gilt nur, wenn die Momentaufnahme ≤ 90 min alt ist, Störungsmeldungen nur ≤ 24 h; sonst „unbekannt“. Ist die Statusquelle nicht erreichbar, steht „unbekannt“ – nie „defekt“.
- Empfehlungen und Ladeplan schließen nur nachweislich gestörte Stationen aus (alle kompatiblen Ladepunkte außer Betrieb bzw. aktuelle Community-Meldung). Die wirtschaftliche Rangfolge und die Tesla-Fahrertarife bleiben unverändert.
- Ist eine Empfehlung laut Momentaufnahme vollständig belegt, nennt die Begründung eine Alternative im Umkreis von 5 km.
- Bei Zielen > 10 km bzw. Ankunft in > 20 min: Hinweis „Kein Ausblick: bis zur Ankunft kann sich die Belegung deutlich ändern; keine Reservierung“.
- Karte: Preisfarben unverändert, Statussymbol in der Ecke (✓ frei, halbvoll = teilweise, ● voll, ✕ außer Betrieb, ? unbekannt). Gestörte Stationen nur mit Schalter „gestörte Stationen zeigen“ (Legende). Popup: Preis, Leistung, Zahlung, Betrieb, Belegung, Preis- und Statusquelle mit Datenstand.
- Aktualisierung: Preise wie bisher; NL-Status stündlich (GitHub Action, Minute 47); im Browser kein Hintergrund-Polling – neue Daten bei der nächsten Suche oder Kartenbewegung (Metadaten höchstens 15 min zwischengespeichert).

## Verbleibende Einschränkungen

1. **Nachladen nur nach einer Ortssuche:** Die Karte folgt erst, wenn ein Startpunkt gesucht wurde, und nicht bei Strecken (so gefordert).
2. **Große Ausschnitte:** Über ca. 160 km Diagonale wird nicht nachgeladen, um Datenmenge und API-Last zu begrenzen. Auf dem iPhone entspricht das ungefähr Zoomstufe 8.
3. **Preise in Österreich und Italien:** Beim Verschieben über den Brenner haben meist nur Supercharger einen Fahrertarif. Die übrigen Stationen zeigen ehrlich „kein aktueller Preis“. Das ist eine Grenze der Datenquellen, nicht der Kartensuche.
4. **Straßenentfernungen:** Echte Straßenentfernungen gibt es je Ausschnitt nur für die 40 günstigsten Stationen. Für die übrigen schätzt die App den Mehrweg aus der Luftlinie (× 1,3) und kennzeichnet sie als Schätzung.
5. **Netzabhängigkeit:** Der OSRM-Demoserver und Open Charge Map sind kostenlose Dienste ohne Zusage. Fallen sie aus, gelten Luftlinie bzw. die übrigen Quellen.
6. **Gerätetest:** 2.3 ist in Chromium mit iPhone-13-Emulation geprüft, lokal und live, auch mit einer echten Ziehgeste. Ein Praxistest auf dem iPhone steht aus.
7. **Belegung nur für die Niederlande:** Für Deutschland, Österreich, Italien und Tesla-Supercharger gibt es keine frei zugängliche Live-Belegung. Dort steht „Status unbekannt“ (bei OCM ggf. eine datierte Community-Meldung). Deutsche Statusdaten lägen über Mobilithek-Abonnements vor; das erfordert Registrierung und Vertragsannahme je Datenangebot und wurde nicht ohne Freigabe eingerichtet.
8. **Aktualität NL:** Status höchstens etwa 1–2 h alt (stündlicher Lauf + Veröffentlichungstakt NDW + Pages-Cache); ältere als 90 min werden als unbekannt angezeigt, nicht als live. GitHub kann geplante Läufe bei Last verzögern.
9. Die Einschränkungen aus `ABNAHME-2.2.md` bleiben bestehen.
