## Korrekturen in 2.1

| Bereich | Problem im Praxistest | Korrektur |
|---|---|---|
| Tesla-Fahrertarif | Fürth zeigte 0,65 €/kWh, den Preis für Fremdfahrzeuge, als Ersatz für den Fahrertarif | Tesla-Fahrertarife kommen jetzt automatisch, je Supercharger und Stunde (Ortszeit), von **Kilowatt Index**. Die GitHub Action aktualisiert sie täglich und lädt dabei nur geänderte Stationen neu. Der Fremdfahrzeugpreis wird nur noch zum Vergleich angezeigt. Fehlt ein Fahrertarif, steht dort **UNBEKANNT** und der Supercharger fließt nicht ins Ranking ein. Es gibt keine Obergrenze und keinen Rabattfaktor mehr. |
| Fremdwährung Supercharger | – | Für Supercharger außerhalb des Euroraums rechnet die App mit den EZB-Referenzkursen des jeweiligen Datenstands (z. B. CHF). Eigene Kurse in den Einstellungen haben Vorrang. |
| Bequemste Option | München: BMW wurde als „bequemste Option, höchstens 15 % teurer“ empfohlen, war aber 24,5 % teurer und langsamer | Als bequemste Option gilt jetzt nur noch eine Station, die mindestens 5 Minuten (Laden + Umweg) schneller ist als die günstigste und deren Aufpreis höchstens der **Komfortgrenze** entspricht (Standard 15 %, einstellbar). Der Text nennt den tatsächlichen Aufpreis in € und %. Die frühere Toleranz von „+2 €“ ist entfallen. Unit-Test bildet den München-Fall nach. |
| Zeitabhängige Tarife | Auf Strecken wurden die Preise zur Abfahrtszeit bewertet | Jeder Lader wird zur voraussichtlichen Ankunftszeit bewertet (Fahrzeit anteilig). Die Karte zeigt „Ankunft ≈ hh:mm (Preis zu dieser Zeit)“. |
| Erreichbarkeit | Alternative und Ersatzlader wurden nicht auf Erreichbarkeit geprüft | Alternative und Ersatzlader zu Stopp 1 werden nur angeboten, wenn sie mit mindestens 10 % Akku erreichbar sind. Planstopps waren schon vorher so ausgelegt (Ankunft mindestens 10 %). |
| Ersatzlader | Es wurde der nächstgelegene Lader gewählt, auch wenn er teuer war | Ersatzlader ist jetzt der günstigste Lader eines anderen Betreibers im Umkreis von 5 km, sonst der nächstgelegene. |
| Sicherheitsreserve | 15 % | Standard ist jetzt 20 %. Bestehende Profile mit der alten Standardreserve von 15 % werden einmalig umgestellt, individuelle Werte bleiben erhalten. |
| Filter-Synchronisierung | AC war gewählt, die Übersicht zeigte aber „DC ≥ 0 kW“ | Übersicht, Urteil und Liste nutzen jetzt eine gemeinsame Filterbeschreibung. Ein Filterwechsel wird sofort gespeichert und das Ergebnis neu berechnet. Bei AC ist die Mindestleistung gesperrt (Fahrzeug max. 11 kW). |
| Karte | Preise nur für Empfehlungen und die 12 günstigsten Stationen, Marker überlagerten sich | Alle Stationen mit aktuellem Preis tragen ein Preisschild, eingefärbt in drei Stufen (günstig, mittel, teuer). Unbekannte Preise erscheinen grau. Veraltete Preise lassen sich optional einblenden (grau, kursiv, „alt“) und zählen nie im Ranking. Empfehlungen sind schwarz und nummeriert und werden nie zusammengefasst. Marker-Clustering (Leaflet.markercluster, MIT) zeigt je Cluster Anzahl und günstigsten Preis. |
| API-Schlüssel | Die Sicherung enthielt den OCM-Schlüssel | Der Export enthält den Schlüssel standardmäßig nicht mehr. Beim Einspielen bleibt ein vorhandener Schlüssel erhalten. |
| Ausfallsicherung | Fiel AFIR aus, zeigte die App in Deutschland 0 Stationen | Fallen AFIR (DE) oder NDW (NL) aus, übernimmt Open Charge Map dort die Standorte. Der Ausfall erscheint als Quellenfehler. Schlägt die tägliche Aktion für die Tesla-Daten fehl, bleibt der zuletzt veröffentlichte Stand erhalten. |

## Datenquellen-Prüfung 2.1

- **Kilowatt Index** (kilowattindex.com): Erlaubt die Weiterverwendung der Zahlen, wenn „Kilowatt Index“ genannt und auf die Seite verlinkt wird (Seite *About the data*). Die App verlinkt jeden Preis auf die Stationsseite.
  - Abgerufen werden nur Seiten, die laut robots.txt erlaubt sind: Sitemap und `/site/…`. Gesperrt sind `/data/` und `/k/`, die werden nicht genutzt.
  - Der Abruf ist gedrosselt und lädt nur geänderte Stationen neu (lastmod der Sitemap).
  - Gegenprobe Fürth Seeackerstraße: Der Fremdfahrzeugpreis von Kilowatt Index (0,34/0,40/0,65/0,58 €) stimmt mit der AFIR-Meldung von Tesla überein.
- **sparstrecke.de**: Liefert Fahrertarife für deutsche Supercharger, nennt aber keine Erlaubnis zur Weiterverwendung, und `/api/` ist in robots.txt gesperrt. Deshalb **nicht verwendet**.
- **Italien (Piattaforma Unica Nazionale)**: Es gibt weiterhin keine offene Schnittstelle oder Download-Datei. Nicht automatisierbar.
- **Österreich (E-Control Ladestellenverzeichnis)**: Die API ist kostenlos, setzt aber eine Registrierung unter admin.ladestellen.at mit Annahme der Nutzungsbedingungen voraus. Das kann nur der Nutzer erledigen, ohne Registrierung bleibt die Schnittstelle gesperrt (HTTP 401). Mit Schlüssel und Dokumentation lässt sie sich anbinden.

## Verbleibende Einschränkungen

1. **Nicht-Tesla-Preise in Österreich und Italien**: Bozen und Innsbruck haben weiterhin kaum automatische Preise für Fremdanbieter. Ursache: keine offene Quelle (IT) bzw. Registrierung nötig (AT). Supercharger in AT/IT haben Fahrertarife, soweit Kilowatt Index sie führt.
2. **Abdeckung von Kilowatt Index**: Nicht jeder Supercharger ist erfasst. Fehlende erscheinen als UNBEKANNT. Bei dynamischen Preisen (abhängig von der Auslastung) ist die Angabe ein typischer Wert und als HINWEIS gekennzeichnet.
3. **Zeitabhängige Preise auf Strecken**: Die Ankunftszeit wird aus der anteiligen Fahrzeit geschätzt. Ladepausen früherer Stopps sind darin nicht enthalten.
4. **Zahlungswege**: AFIR meldet die Zahlungsart je Säule nicht. Ad-hoc-Zahlung (Karte/QR) bleibt ein HINWEIS. Am Supercharger zahlt der Tesla automatisch über das Tesla-Konto.
5. **Abhängigkeit von Drittdiensten**: Ladekrone (AFIR-Aufbereitung), Kilowatt Index, OSRM-Demo-Server, Nominatim, Open Charge Map. Bei Ausfall zeigt die App einen Quellenfehler und arbeitet mit den übrigen Quellen weiter.
6. **Gerätetest**: Den Safari-Test auf dem iPhone hat der Nutzer für 2.0 bestätigt. 2.1 ist in Chromium mit iPhone-Emulation geprüft.
7. **Live-Abnahme**: Der erste Lauf gegen GitHub Pages brach beim Ausfalltest mit einem Zeitlimit ab, wohl wegen einer langsamen Drittquelle. Der Einzeltest und der vollständige zweite Lauf bestanden ohne Fehler (Ergebnisse oben).
8. **Datenaktualisierung**: Täglich um 04:17 UTC über GitHub Actions. Tesla-Tarife werden nur bei geänderten Stationsseiten neu geladen. Schlägt der Abruf fehl, bleibt der vorherige veröffentlichte Stand.

## Unlösbare Hindernisse je Anforderung (Feststellung)

| Anforderung | Hindernis | Geprüfte Quellen/Wege | Verhalten der App |
|---|---|---|---|
| Zahlungsart je Säule bestätigt | Keine zulässige Quelle liefert sie je Säule. AFIR-DE enthält nur Ad-hoc-Preis und Betreiber, OCM-Angaben sind Freitext. | Mobilithek AFIR, NDW (NL), OCM, Kilowatt Index, Betreiberseiten (Rechercheworkflow) | Supercharger: Tesla-Konto BESTÄTIGT. AFIR-Ad-hoc: Karte/QR als HINWEIS. Recherche-Einträge übernehmen den belegten Zahlungsweg. |
| Öffnungszeiten | AFIR-DE und OCM melden sie meist nicht, NDW teilweise | wie oben | gemeldet → angezeigt und geprüft, sonst „nicht gemeldet“ (nie als 24/7 angenommen) |
| Maut automatisch | Es gibt keine offene, kostenlose Maut-Schnittstelle für DE/AT/IT | ASFINAG, Autostrade, Vignettenportale (nur Webseiten ohne API) | Eingabe je Strecke in Originalwährung, getrennt von den Ladekosten. Ohne Wechselkurs wird nichts umgerechnet. Live getestet: 31,30 € + 42,40 € = 73,70 €. |
| Wechselkurse | In der Sandbox nicht erreichbar, in GitHub Actions verfügbar | frankfurter.dev (EZB) | Live-Daten vom 12.12.2026 enthalten 29 Kurse. Ohne Kurs: UNBEKANNT. |
| Test auf echtem iPhone | Kein physisches Gerät in der Cloud-Umgebung | Chromium mit iPhone-13-Emulation, 22 + 8 Fälle live | Safari-Test für 2.0 vom Nutzer bestätigt. 2.1 ist dieselbe Seite und braucht keine neue Installation. |
| Nicht-Tesla-Preise AT/IT | E-Control erfordert eine Registrierung durch den Nutzer, PUN hat keine API | E-Control (HTTP 401), PUN | UNBEKANNT bzw. Rechercheworkflow, keine unbelegten Preise |
