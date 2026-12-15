# Abnahme 2.16 (15.12.2026)

**Prüfungen:**
- Rechentests: 125 bestanden, neu `catalog216` und `cmp216`.
- iPhone-13-**Emulation** mit Live-Daten; neuer Tarifkatalog über den lokalen Testserver.
- Tesla-T-E2E (Fürth) bestanden.
- **Eine echte Geräteprüfung steht aus.**

## P1 Preisabdeckung – Quellen (Abruf über den GitHub-Runner, Zweig `eu-probe`)
- **Gremo na elektriko / Elektro Ljubljana (SI)** – offizielle Preisliste gültig ab 01.12.2026, integriert:
  - **Drei Tarifzonen.** Die Zonen sind nur über Standortlisten (Ort, Name, Steckdosennummer) zugeordnet und lassen sich nicht sicher je Station verknüpfen. Deshalb gilt der **höchste Zonenpreis als Obergrenze**.
  - **Ohne Registrierung:** AC ≤ 0,45 €, DC < 40 kW ≤ 0,65 €, DC ≥ 40 kW ≤ 0,70 €/kWh.
  - **Registriert:** AC ≤ 0,45 €, DC < 40 kW ≤ 0,50 €, DC ≥ 40 kW ≤ 0,65 €/kWh.
  - **Gebühr je Ladevorgang** AC 0,50 € / DC 1,00 €. Die Startgebühr je Regel ist neu im Katalog.
  - **Minutenzuschläge:** AC ab 180 min (6–19 Uhr), DC ab 90 bzw. 60 min.
  - Der Zahlungsweg ohne Registrierung ist in der Preisliste nicht genannt und deshalb als unbelegt markiert.
- **SMATRICS (AT):**
  - **Direktzahlung belegt:** Terminal an der Säule und QR-Code als Gast. Der Preis wird aber nur am Ladepunkt angegeben, nicht veröffentlicht, und ist deshalb nicht im Vergleich.
  - **Neu als wählbare Vertragstarife:**
    - Charge Simple: 0 €/Monat, 0,55 / 0,65 €/kWh.
    - Charge & Roam: 4,90 €/Monat, Roaming 0,79 / 0,89 €/kWh.
    - Charge & Roam+: 8,90 €/Monat, 0,50 / 0,55 €/kWh, Roaming 0,69 / 0,79 €/kWh.
    - Dazu Blockiergebühren je Leistungsklasse und eine Freischaltgebühr von 19,90 €.
- **da emobil:** Die Seite liefert ohne JavaScript nur eine Cookie-Abfrage. Ich habe sie nicht umgangen; nicht integriert.
- **Alperia:** Die Alperia-Seiten liefern 404, eine neuere Quelle gibt es nicht.
  - Das Prüfdatum steht jetzt auf dem tatsächlichen Preisstand **28.02.2025**, damit gilt der Preis als **veraltet**.
  - In 2.15 war das Prüfdatum fälschlich auf den Importtag gesetzt; das ist korrigiert.
- **CI-Prüfung:** Alle neuen Tarife werden automatisch gegen die Originalquelle geprüft (Zeilen- und Wertefolgen, Gegenprobe bestanden).

## P2 Routenvergleich
**Rahmenbedingungen:**
- Hin 08.11. 05:30, Start 100 %, Ziel 50 %; zurück 11.11. 08:00, Start 80 %, Ankunft 20 %; Mindestladestand 20 %.
- Kapazität 57,5 kWh (Annahme), Verbrauch 16 kWh/100 km plus Temperatur, Höhenprofil.
- Alle drei Optimierungsziele aus **demselben Lauf**: gleiche Stationen, Preise und Annahmen.

**Kennzahlen** (Hin + Rück): Kosten unterwegs, Fahrzeit (inkl. Umwege), Ladezeit, Gesamtzeit (inkl. 10 min je Stopp), Stopps, Zusatz-km, Ersparnis je zusätzlicher Stunde gegenüber dem schnellsten Plan, Anteil bestätigter Preise (nach kWh), ungeprüfte Zufahrten (WS = vermutlich Gegenrichtung).

```
== A Kern 5 °C
   Preisoptimiert   85.07 € | Fahrt 17:04 Laden 3:26 ges 21:49 | 8 St | +30.2 km | 11.75 €/h | best 15 % | ungepr 0
   Ausgewogen      114.12 € | Fahrt 17:17 Laden 3:02 ges 21:19 | 6 St | +46.1 km | langsamer+teurer €/h | best 55 % | ungepr 2 WS1
   Zeitoptimiert    98.86 € | Fahrt 17:00 Laden 2:29 ges 20:39 | 7 St | +25.9 km | – €/h | best 14 % | ungepr 1
== A Kern 0 °C
   Preisoptimiert   90.11 € | Fahrt 17:03 Laden 3:33 ges 21:56 | 8 St | +29.6 km | 14.00 €/h | best 15 % | ungepr 0
   Ausgewogen      108.67 € | Fahrt 17:22 Laden 2:52 ges 21:25 | 7 St | +52.6 km | langsamer+teurer €/h | best 47 % | ungepr 1 WS1
   Zeitoptimiert   103.57 € | Fahrt 17:00 Laden 2:48 ges 20:58 | 7 St | +25.9 km | – €/h | best 14 % | ungepr 1
== A ohne Karten 5 °C
   Preisoptimiert   85.03 € | Fahrt 17:03 Laden 3:26 ges 21:49 | 8 St | +29.5 km | 17.93 €/h | best 15 % | ungepr 1
   Ausgewogen      116.15 € | Fahrt 17:13 Laden 2:59 ges 21:12 | 6 St | +41.4 km | langsamer+teurer €/h | best 55 % | ungepr 3 WS1
   Zeitoptimiert   107.22 € | Fahrt 16:56 Laden 2:28 ges 20:34 | 7 St | +20.9 km | – €/h | best 32 % | ungepr 2
== A ohne Karten 0 °C
   Preisoptimiert   90.07 € | Fahrt 17:03 Laden 3:33 ges 21:55 | 8 St | +28.9 km | 22.01 €/h | best 15 % | ungepr 1
   Ausgewogen      110.39 € | Fahrt 17:15 Laden 2:50 ges 21:15 | 7 St | +43.3 km | 6.46 €/h | best 46 % | ungepr 2 WS1
   Zeitoptimiert   112.63 € | Fahrt 16:56 Laden 2:48 ges 20:54 | 7 St | +20.9 km | – €/h | best 32 % | ungepr 2
== B Kern 5 °C
   Preisoptimiert   94.15 € | Fahrt 17:26 Laden 3:03 ges 21:49 | 8 St | +41.8 km | 25.62 €/h | best 12 % | ungepr 4
   Ausgewogen      117.38 € | Fahrt 17:19 Laden 3:07 ges 21:26 | 6 St | +33.0 km | 1.22 €/h | best 33 % | ungepr 4
   Zeitoptimiert   118.05 € | Fahrt 17:10 Laden 2:23 ges 20:53 | 8 St | +22.6 km | – €/h | best 12 % | ungepr 5
== B Kern 0 °C
   Preisoptimiert   99.83 € | Fahrt 17:20 Laden 3:22 ges 22:02 | 8 St | +33.8 km | 24.35 €/h | best 12 % | ungepr 4
   Ausgewogen      114.17 € | Fahrt 17:20 Laden 3:25 ges 21:45 | 6 St | +34.5 km | 13.32 €/h | best 16 % | ungepr 4
   Zeitoptimiert   123.15 € | Fahrt 17:11 Laden 2:33 ges 21:05 | 8 St | +24.1 km | – €/h | best 12 % | ungepr 5
== B ohne Karten 5 °C
   Preisoptimiert   95.95 € | Fahrt 17:28 Laden 3:12 ges 22:00 | 8 St | +44.4 km | 23.98 €/h | best 12 % | ungepr 0
   Ausgewogen      110.52 € | Fahrt 17:31 Laden 3:10 ges 21:41 | 6 St | +47.9 km | 13.92 €/h | best 18 % | ungepr 1
   Zeitoptimiert   119.93 € | Fahrt 17:15 Laden 2:25 ges 21:00 | 8 St | +28.8 km | – €/h | best 12 % | ungepr 1
== B ohne Karten 0 °C
   Preisoptimiert  101.04 € | Fahrt 17:28 Laden 3:24 ges 22:12 | 8 St | +44.4 km | 23.71 €/h | best 12 % | ungepr 0
   Ausgewogen      105.58 € | Fahrt 17:30 Laden 3:02 ges 21:42 | 7 St | +46.1 km | 39.71 €/h | best 12 % | ungepr 0
   Zeitoptimiert   124.25 € | Fahrt 17:17 Laden 2:37 ges 21:14 | 8 St | +30.4 km | – €/h | best 12 % | ungepr 1
```

**Warum Kern- und ohne-Karten-Profil bei „Preisoptimiert“ gleich teuer sind:**
- Beide nutzen dieselben Stopps: Tesla-Supercharger zum Tesla-Fahrertarif (0,24–0,47 €/kWh, unverbindlich, weil der Kilowatt-Index-Abruf gesperrt ist) und Fraunhofer ad hoc (bestätigt).
- Der Tesla-Fahrerstatus ist in beiden Profilen korrekt gesetzt; die Tesla-App ist keine Ladekarte.
- EWE Go (0,52 €) und N-ERGIE (0,42 € nur im N-ERGIE-Netz bei Nürnberg) sind auf diesen Strecken nie günstiger.
- Die Restabweichungen von 0,04 € zwischen getrennten Läufen kommen von leicht unterschiedlichen geprüften Umwegen.

## P3 Datenqualität – Ursachen fehlender Preise
Kernprofil; Bozen, Innsbruck, Ljubljana, Mestre, Salzburg, Udine, Villach, Zagreb.
```
Orte: Bozen, Innsbruck, Ljubljana, Mestre, Salzburg, Udine, Villach, Zagreb
Stationen ohne bewerteten Preis: 418 von 513
   183  nur in OpenStreetMap erfasst – keine Preis- und Betreiberdaten
   158  Open Charge Map ohne Preisangabe, Betreiber ohne veröffentlichte prüfbare Ad-hoc-Preisliste
    48  Preis vorhanden, aber veraltet (Alter > zulässig, z. B. Alperia 02/2025, Tesla ohne KWI-Abruf)
    29  Register/Open Data Hub ohne Preisangabe
  davon Leistung unbekannt: 133 (nur OSM: 102 )
  davon mit Roaming-Hinweis der eigenen Ladekarten (Zugehörigkeit unbelegt): 418
```
- **Zugang:** Der OCM-Nutzungstyp wird als „Zugang (Community-Angabe)“ angezeigt; private Stationen sind ausgeschlossen.
- **Parkgebühren, Schranken und Zeitbeschränkungen** liefern OCM und OSM nicht strukturiert; keine Darstellung als gesichert.
- **Tarifzuordnungen:**
  - Salzburg AG und SMATRICS greifen nur mit gewähltem Vertrag.
  - Die eigenen Ladekarten (EWE Go, N-ERGIE) tragen an AT/IT/SI-Stationen nur einen Roaming-Hinweis, denn die Stationszugehörigkeit ist nicht veröffentlicht.

## Vorher-Nachher (Kernprofil, AC+DC, 10 km, identische Methode)
Spalten: Stationen / bestätigt / unverbindlich / Obergrenze / veraltet / unbekannt.

| Ort | 2.15 | 2.16 |
|---|---|---|
| Ljubljana | 36 / 10 / 2 / 3 / 1 / 20 | 36 / 10 / 2 / **12** / 1 / **11** |
| Bozen | 130 / 6 / 31 / 33 / 7 / 53 | 130 / 6 / **1** / 33 / **37** / 53 (Alperia korrekt veraltet) |
| Innsbruck, Udine, Mestre, Zagreb, Zürich | – | unverändert |
