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
