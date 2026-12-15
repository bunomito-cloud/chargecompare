# Abnahme 2.13.1 – gezielte Zwischenkorrektur (15.12.2026)

**Testumgebung:** automatisierte iPhone-13-Emulation (Playwright/Chromium) gegen die lokale App 2.13.1 mit Live-Daten von GitHub Pages. Eine echte Prüfung auf dem iPhone steht noch aus.
**Testskript:** `tests/t2131.mjs`. Unit-Tests: 95/95 bestanden. Eine vollständige Regression wurde auftragsgemäß nicht durchgeführt.

## Ergebnis (13 Prüfpunkte + Fensterlage)
```
OK   1 Ausschnitt Nürnberg bei Startpunkt Wien: Entfernung erkannt – 414 km, 23 Stationen
OK   1 Keine technisch unmöglichen Empfehlungen (Mehrweg > Akku) – Empfehlungen 0, als zu weit markiert 23/23
OK   1 Hinweis + Angebot „Startpunkt auf Kartenmitte setzen“ – ⚠ Der Kartenausschnitt liegt ≈ 414 km von Wien · AT entfernt. Ladeempfehlungen mit so weiter Anfahrt sind nicht sinnvoll
OK   1 reev Sigmundstraße: kein Kosten-/Ladezeitwert, Kennzeichnung – Station im Ausschnitt nicht geladen
OK   1 Startpunktwechsel: neue Suche ab Kartenmitte – Kartenpunkt 49.437, 11.034
OK   1 Empfehlungen plausibel (Energie ≤ Akku, Ladezeit ≤ Energie/min(Station, 11 kW) AC bzw. < 90 min DC, Entfernung < 40 km) – Fraunhofer Nürnberg ac 22 kW 11.2 km 43.6 kWh 238 min 12.74 € | Tesla, Inc. dc 250 kW 17.7 km 45.7 kWh 25 min 12.33 € | GETEC mobility solutions GmbH ac 22 kW 2.2 km 40.7 kWh 222 min 13.02 € | Fürth (IIS) ac 22 kW 12.9 km 44.1 kWh 241 min 12.91 € | Ecotap ac 7.4 kW 10.9 km 43.5 kWh 353 min 15.01 € | reev GmbH ac 22 kW 5.4 km 41.7 kWh 228 min 14.61 €
OK   2 Meldung von 2017 suggeriert keinen Betrieb – unbekannt – letzte Meldung „in Betrieb“ ist über 9 Jahre alt (Community-Meldung Open Charge Map vom 5.3.2017); keine Aussage zur aktuellen Betriebsbereitschaft
OK   3 EWE Go/N-ERGIE ohne belegte Zugehörigkeit nicht als Zahlungsweg – EWE Go-Ladekarte/App: Nutzung an dieser Station nicht belegt (Roaming grundsätzlich möglich, nicht bestätigt) | N-ERGIE-Ladekarte/App: Nutzung an dieser Station nicht belegt (Roaming grundsätzlich möglich, nicht bestätigt)
OK   3 Stationsfenster: Zahlung ohne „deine Ladekarte“ – Zahlung: kein belegter Zahlungsweg – EWE Go, N-ERGIE: Nutzung an dieser Station nicht belegt
OK   2 Stationsfenster: Betrieb „unbekannt“ mit Alter – Betrieb: unbekannt – letzte Meldung „in Betrieb“ ist über 9 Jahre alt (Community-Meldung Open Charge Map vom 5.3.2017); 
OK   4 Zoom/GPS während geöffnetem Stationsfenster ausgeblendet
OK   4 Stationsfenster vollständig in der Karte (inkl. Schließen)
OK   4 Kontrast graue Texte (light) ≥ 4,5:1 – .status 8.55, .small 8.55, .addr 8.55, .leaflet-popup-content small 8.55, label 8.55, .ver 8.55
OK   4 Kontrast graue Texte (dark) ≥ 4,5:1 – .status 10.01, .small 10.01, .addr 10.01, .leaflet-popup-content small 10.01, label 10.01, .ver 10.01
```

## Änderungen
1. **Plausibilitätsgrenze.** Eine Ladeempfehlung entfällt, wenn eine der beiden Bedingungen gilt:
   - Mehrweg-Energie plus gewünschte Ladung übersteigt die nutzbare Akkukapazität.
   - Die einfache Anfahrt braucht mehr als 80 % der Kapazität.

   Betroffene Stationen stehen in der Liste als „zu weit vom Startpunkt – keine Ladeempfehlung“ und ohne Kosten oder Ladezeit.

   **Startpunktwechsel.** Liegt der Kartenausschnitt mehr als max(50 km, 3 × Umkreis) vom Startpunkt entfernt, erscheint ein Hinweis mit dem Knopf „Startpunkt auf Kartenmitte setzen“. Er startet eine neue Suche ab Koordinaten, ohne Geocoding.

   Beispiel nach dem Wechsel: reev Sigmundstraße 5,4 km, 41,7 kWh, 228 min (AC 11 kW), 14,61 €. Vorher waren es 505 km, 211,7 kWh, 19 h 15 min und 95,30 €.
2. **Altersregel für Betriebsmeldungen.** Positive Meldungen („in Betrieb“, „teilweise in Betrieb“) aus Open Charge Map gelten höchstens 90 Tage. Ältere oder undatierte Meldungen zeigen „unbekannt – letzte Meldung … ist N Jahre alt; keine Aussage zur aktuellen Betriebsbereitschaft“. Live-Quellen (NDW, BFE, ODH, Mobilithek) hatten bereits Altersgrenzen von 90 Minuten bzw. 24 Stunden.
3. **Zahlungswege.** Tarifhinweise ohne belegte Netzzugehörigkeit (alle Anbieter) nennen keinen Zahlungsweg mehr. Sie zeigen „‹Anbieter›-Ladekarte/App: Nutzung an dieser Station nicht belegt“. Das Stationsfenster zeigt ohne bewerteten Preis „kein belegter Zahlungsweg“.
4. **iPhone-Darstellung.**
   - Zoom und GPS sind ausgeblendet, solange ein Stationsfenster offen ist.
   - Das Fenster ist auf die Kartenbreite begrenzt, mit Abstand beim automatischen Verschieben. Der Schließen-Knopf ist größer.
   - Das Fenster folgt dem Hell- bzw. Dunkelmodus.
   - Graue Texte haben jetzt einen Kontrast von 8,6:1 (hell) bzw. 10:1 (dunkel), vorher etwa 2,4:1 im Fenster bei Dunkelmodus.
   - Die Kartensymbole für „veraltet“ und „unbekannt“ sind dunkler.

Zugangsschutz (worker/) und Cloudflare-Vorbereitung sind unverändert.
