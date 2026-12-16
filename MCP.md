# Machbarkeit: rein lesender Grok-MCP-Connector (Stand 2.23.0, nur Prüfung – nicht implementiert)

## Ergebnis
Machbar ohne Neuentwicklung der Rechenlogik. Datenabruf, Tarif-/Preislogik, Kosten, Planung und Textzusammenfassung sind bereits browserunabhängige ES-Module; nur die Ablaufsteuerung einer Suche liegt in der Oberfläche (app.js) und müsste für einen Server einmal herausgelöst werden.

## Wiederverwendbar (in Node geprüft)
| Modul | Inhalt | Node |
|---|---|---|
| core.js | Kosten (costOf), Planung (planStops, OPT_MODES), Preisklassen, Tarifzeitfenster | ja (CI-Tests) |
| contracts.js, tariff.js | Tarifkatalog, Zahlungswege, Zugang, Gebühren | ja |
| data.js | Stationen laden (loadStations), Angebote je Station (offersFor), Geocodierung | ja – Fürth 10 km: 920 Stationen in 0,5 s |
| summary.js | Leitfragen, Stationsfakten, Antwortsätze (decisionSummary, stationFacts, factsSentence) | ja (CI-Tests) |
| places.js | Orts-/PLZ-Suche (buildIndex, suggest) | ja |

## Nötige Anpassungen vor einem Connector
1. **Datenursprung**: config.js liest den Datenursprung nur aus dem HTML (`meta cc-data`). In Node scheitern daher die eigenen Quellen (NL, CH, FR, OSM, Tesla-Preise, Qwello) an relativen Pfaden; AFIR (absolute Adresse) funktioniert. Lösung: Basisadresse per Parameter (z. B. `https://bunomito-cloud.github.io/chargecompare/`).
2. **Ablauf einer Suche** (candidate(), runPlace/runRoute, Empfehlung, Straßenentfernungen) steckt in app.js und nutzt Oberflächenzustand (Formular, Einstellungen, DOM). Für einen Server: diese Funktionen in ein UI-freies Modul verschieben (Architekturänderung – nicht Teil dieses Auftrags).
3. **Einstellungen/Profile** (Ladekarten, Zahlungsmittel, Fahrzeug) kommen heute aus localStorage → beim Connector als feste, lesende Parameter übergeben.
4. **Open Charge Map** braucht einen Schlüssel (zentraler OCM-Zugang bleibt laut Projektregel deaktiviert) → Connector zunächst ohne OCM oder mit eigenem, nicht veröffentlichtem Schlüssel.

## Vorschlag für Werkzeuge (nur lesend)
- `ladeentscheidung(ort|lat/lon, umkreis_km, kwh, stromart)` → Antworten der sechs Leitfragen + fünf günstigste Stationen (summary.js)
- `station_details(id)` → Fakten wie „Details“ (Kosten, Mehrweg, Ladezeit, Preisqualität, Datenstand, Adresse/Koordinaten)
- `orte(text)` → Orts-/PLZ-Vorschläge (places.js)

## Offene Fragen (Entscheidung nötig)
- Betrieb: Ein MCP-Server braucht einen laufenden Prozess (lokal oder Hosting). GitHub Pages liefert nur statische Dateien – kostenlose Hostingvariante und ob Grok externe MCP-Connectoren im Fahrzeug überhaupt nutzen kann, sind ungeklärt.
- Ohne Server möglich: Grok liest die Seite `…/tesla/` (Textzusammenfassung, Prüfzahl) – Nachweis im Fahrzeug steht aus (TESLA.md).
