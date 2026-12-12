# Prüfprotokoll ChargeCompare 2.3 – dynamische Ladepreiskarte

Erzeugt 12.12.2026, 16:17:35. App: https://bunomito-cloud.github.io/chargecompare/ (Version 2.3).
Echte Live-Daten, Chromium mit iPhone-13-Emulation (Touch), OCM-Schlüssel gesetzt.

## Ergebnis

| Prüfung | Ergebnis |
|---|---|
| Unit-Tests | 14 bestanden, 0 fehlgeschlagen |
| 2.3 Kartenbewegungen gegen GitHub Pages | alle 107 Prüfungen bestanden |
| 2.3 Kartenbewegungen lokal | alle bestanden |
| Regression 2.0 (22 Fälle) gegen GitHub Pages | 22 Fälle, alle bestanden |
| Abnahme 2.1 gegen GitHub Pages | alle 72 Prüfungen bestanden |
| Abnahme 2.2 gegen GitHub Pages | alle bestanden |

## Geschwindigkeit und Datenverbrauch je Kartenbewegung (Live)

Zeit = von der Kartenbewegung bis zur fertig berechneten Liste (inkl. 450 ms Wartezeit nach Bewegungsende). Daten = Stations-, Preis- und Routendaten ohne Kartenbilder.

| Strecke | Schritt | Zeit | Stationen | mit Preis | Daten | Abrufe im Einzelnen |
|---|---|---|---|---|---|---|
| Nbg-Bamberg | Erlangen | 1,3 s | 21 | 20 | 7 kB | Kartenkacheln 4× 125 kB, OCM 1× 5 kB, OSRM 1× 2 kB |
| Nbg-Bamberg | Forchheim | 1,5 s | 28 | 28 | 19 kB | Kartenkacheln 4× 116 kB, AFIR-Kacheln 2× 16 kB, OCM 1× 1 kB, OSRM 1× 2 kB |
| Nbg-Bamberg | Bamberg | 1,2 s | 26 | 25 | 5 kB | Kartenkacheln 4× 121 kB, OCM 1× 3 kB, OSRM 1× 2 kB |
| Nbg-Bamberg | zurück Forchheim (Cache) | 0,5 s | – | – | 0 kB | Kartenkacheln 2× 1 kB |
| Nbg-Bamberg | Zoom 9 Nürnberg–Bamberg gesamt | 2,2 s | 289 | – | 122 kB | Kartenkacheln 9× 434 kB, AFIR-Kacheln 7× 29 kB, OCM 1× 89 kB, OSRM 1× 4 kB |
| Ffm-Wuerzburg | Hanau | 1,3 s | 32 | 27 | 15 kB | Kartenkacheln 6× 169 kB, OCM 1× 13 kB, OSRM 1× 2 kB |
| Ffm-Wuerzburg | Aschaffenburg | 1,5 s | 23 | 22 | 30 kB | Kartenkacheln 4× 125 kB, AFIR-Kacheln 2× 20 kB, OCM 1× 8 kB, OSRM 1× 2 kB |
| Ffm-Wuerzburg | Spessart A3 | 1,4 s | 12 | 12 | 15 kB | Kartenkacheln 6× 165 kB, AFIR-Kacheln 2× 10 kB, OCM 1× 4 kB, OSRM 1× 1 kB |
| Ffm-Wuerzburg | Würzburg | 1,3 s | 50 | 49 | 37 kB | Kartenkacheln 4× 120 kB, AFIR-Kacheln 1× 20 kB, OCM 1× 13 kB, OSRM 1× 4 kB |
| Innsbruck-Bozen | Brenner | 1,3 s | 3 | 1 | 12 kB | Kartenkacheln 6× 165 kB, OCM 1× 11 kB, OSRM 1× 1 kB |
| Innsbruck-Bozen | Sterzing | 0,9 s | 5 | 0 | 5 kB | Kartenkacheln 4× 110 kB, OCM 1× 5 kB |
| Innsbruck-Bozen | Brixen | 1,1 s | 6 | 0 | 14 kB | Kartenkacheln 6× 141 kB, OCM 1× 14 kB |
| Innsbruck-Bozen | Bozen | 1,2 s | 13 | 1 | 22 kB | Kartenkacheln 4× 115 kB, OCM 1× 21 kB, OSRM 1× 1 kB |

## Prüfungen gegen GitHub Pages

**gesten**
- OK Auswahl aus der Liste zentriert die Karte, löst aber kein Nachladen aus (Läufe 1 → 1)
- OK echte Ziehgeste: Karte verschoben (49.544 → 49.520), Ausschnitt nach 2.0 s nachgeladen (4 Stationen)
- OK Tipp auf Marker (Popup) löst kein Nachladen aus

**Nbg-Bamberg**
- OK Startsuche Nürnberg: 148 Stationen, 144 mit Preis

**Nbg-Bamberg · Erlangen**
- OK Ausschnitt nachgeladen in 1.3 s: 21 Stationen, 20 mit Preis; Startpunkt bleibt Nürnberg · DE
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
- OK Ausschnitt nachgeladen in 1.2 s: 26 Stationen, 25 mit Preis; Startpunkt bleibt Nürnberg · DE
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
- OK Zoom 9 (≈ 93 km Diagonale) in 2.2 s: 289 Stationen als 29 Kartensymbole (20 Sammelmarker)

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
- OK Ausschnitt nachgeladen in 1.5 s: 23 Stationen, 22 mit Preis; Startpunkt bleibt Frankfurt am Main · DE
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
- OK Ausschnitt nachgeladen in 1.3 s: 50 Stationen, 49 mit Preis; Startpunkt bleibt Frankfurt am Main · DE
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
- OK Ausschnitt nachgeladen in 1.3 s: 3 Stationen, 1 mit Preis; Startpunkt bleibt Innsbruck · AT
- OK Karte nicht zurückgesetzt (Mitte 47.0002, 11.4999, Zoom 11)
- OK alle Ergebnisse liegen im sichtbaren Ausschnitt
- OK Liste synchron (3 Einträge, „Alle 3 Stationen (nach Gesamtkosten)“), Empfehlungen aus dem Ausschnitt
- OK je Station ein Marker, Markerpreis = Rangpreis (3 Marker, 0 Abweichungen)
- OK unbekannte Preise ehrlich: 2 ohne Preis, nie 0
- OK Tesla: Rangpreis nur Fahrertarif (0/0 mit Fahrertarif)
- OK Filter DC eingehalten

**Innsbruck-Bozen · Sterzing**
- OK Ausschnitt nachgeladen in 0.9 s: 5 Stationen, 0 mit Preis; Startpunkt bleibt Innsbruck · AT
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

## Umsetzung 2.3 (dynamische Kartensuche)

- **Auslöser:** Nur echte Gesten auf der Karte (Ziehen, Pinch- oder Scroll-Zoom, Zoomtasten, Doppeltipp). Geladen wird 450 ms nach Ende der Bewegung. Eigene Kartenbewegungen der App lösen nichts aus: das Einpassen nach der Suche, die Auswahl aus der Liste und das Mitführen beim Öffnen eines Popups.
- **Abschaltbar:** Schalter „Karte folgt“ unter der Karte, standardmäßig an. Die Einstellung wird gespeichert.
- **Datenquellen:** dieselben wie bisher. AFIR- und NDW-Kacheln (0,25°) und Tesla-Preise kommen aus dem vorhandenen Zwischenspeicher. Open Charge Map wird per Rechteck abgefragt, mit 30 % Rand als Vorrat. Die Ergebnisse bleiben 10 Minuten gespeichert, und ein Ausschnitt innerhalb eines schon geladenen Rechtecks löst keine Abfrage aus. Straßenentfernungen ab dem Startpunkt kommen per OSRM, eine Anfrage für die 40 günstigsten neuen Stationen. Die Ergebnisse werden gespeichert.
- **Keine parallelen oder überholten Abrufe:** Es läuft immer nur ein Abruf. Bewegt sich die Karte währenddessen, wird anschließend nur der neueste Ausschnitt geladen. Ein Ergebnis, das von einer neuen Suche überholt wurde, wird verworfen.
- **Grenze:** Ausschnitte über 160 km Diagonale werden nicht nachgeladen („bitte hineinzoomen“). Die vorhandenen Marker bleiben gruppiert.
- **Startpunkt:** Entfernung, Mehrweg, Kosten und Empfehlungen gelten immer ab dem gesuchten Ort. Die Kartenmitte wird nie als Fahrzeugstandort verwendet. Der Suchkreis um den Startpunkt bleibt sichtbar.
- **Unverändert:** Streckenplanung (dort wird nichts nachgeladen), Preisfarben, Tesla-Fahrertarife, Filter, Zahlungsprofil, Kennzeichnung unbekannter Preise.

## Verbleibende Einschränkungen

1. **Nachladen nur nach einer Ortssuche:** Die Karte folgt erst, wenn ein Startpunkt gesucht wurde, und nicht bei Strecken (so gefordert).
2. **Große Ausschnitte:** Über ca. 160 km Diagonale wird nicht nachgeladen, um Datenmenge und API-Last zu begrenzen. Auf dem iPhone entspricht das ungefähr Zoomstufe 8.
3. **Preise in Österreich und Italien:** Beim Verschieben über den Brenner haben meist nur Supercharger einen Fahrertarif. Die übrigen Stationen zeigen ehrlich „kein aktueller Preis“. Das ist eine Grenze der Datenquellen, nicht der Kartensuche.
4. **Straßenentfernungen:** Echte Straßenentfernungen gibt es je Ausschnitt nur für die 40 günstigsten Stationen. Für die übrigen schätzt die App den Mehrweg aus der Luftlinie (× 1,3) und kennzeichnet sie als Schätzung.
5. **Netzabhängigkeit:** Der OSRM-Demoserver und Open Charge Map sind kostenlose Dienste ohne Zusage. Fallen sie aus, gelten Luftlinie bzw. die übrigen Quellen.
6. **Gerätetest:** 2.3 ist in Chromium mit iPhone-13-Emulation geprüft, lokal und live, auch mit einer echten Ziehgeste. Ein Praxistest auf dem iPhone steht aus.
7. Die Einschränkungen aus `ABNAHME-2.2.md` bleiben bestehen.
