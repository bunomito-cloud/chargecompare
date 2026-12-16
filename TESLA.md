# Tesla-Modus und Grok – Stand 2.20.0

**Favoritenadresse:** https://bunomito-cloud.github.io/chargecompare/tesla/  (Testmodus mit Prüfzahl: `…/tesla/?pruef=1`)
Alternativ dieselbe Ansicht: `…/chargecompare/?ui=tesla`. Die normale Smartphone-/Desktopansicht bleibt unter `…/chargecompare/`.

## Was nachgewiesen ist (Stand 16.12.2026)
| Bereich | Status |
|---|---|
| Darstellung Querformat 1600×900 und 1280×720, dunkel, Schaltflächen ≥ 52 px, Karte optional | **Emulation** (Chromium, `tests/tesla220-e2e.mjs`) |
| Gleiche Ergebnisse Tesla- und Hauptansicht | **Emulation** + Unit-Test |
| Textzusammenfassung, Prüfzahl, 30 kWh/DC per Schaltfläche, Fehler ohne alte Ergebnisse, GPS erteilt/verweigert | **Emulation** |
| Tesla-Browser (Fahrzeug) | **unbelegt** – nicht getestet |
| A Seite über Grok öffnen · B Ergebnisse vorlesen · C Filter/Suche per Sprache · D Navigationsziel übernehmen | **unbelegt** – nur technisch vorbereitet (semantisches HTML, sichtbare beschriftete Schaltflächen, Text-Zusammenfassung) |

## Aufbau für Sprachassistenten
- Abschnitt „Ladeentscheidung“ (`#summary`, normales HTML, `aria-live`): Kopfzeile (Ort, Anzahl, Energie, Stromart, Umkreis), optional **Prüfzahl**, sechs Fragen mit Antwortsatz, Tabelle der fünf günstigsten Stationen, Details je Station als Begriffsliste.
- Schaltflächen mit eindeutigem Text: „Mein Standort“, „Nur Schnellladen (DC)“, „AC und DC“, „30 kWh“, „50 kWh“, „Karte anzeigen“, „Empfehlung berechnen“, „Details 1“ … „Details 5“.
- Während einer Berechnung: „Berechnung läuft – vorherige Ergebnisse sind nicht mehr gültig.“ Nach Fehlern: „Keine aktuellen Ergebnisse: …“ (Prüfzahl entfällt).
- Alle Zahlen stammen aus der bestehenden Berechnung (Kosten inkl. Ladeverlusten, Mehrweg, Vorkonditionierung, Zeit-/Startgebühren); keine KI-Berechnung.

## Praxistest im geparkten Fahrzeug
1. Im Tesla-Browser `https://bunomito-cloud.github.io/chargecompare/tesla/?pruef=1` öffnen und als Favorit speichern.
2. Ort „Fürth“ eingeben; unter „Filter & Fahrzeug“ Umkreis 10 km, Stromart „Alle“; „50 kWh“ tippen. Prüfzahl notieren.
3. Grok fragen (Vorschläge unten). Antworten mit der Anzeige vergleichen: Prüfzahl, erster Stationsname, Preisstatus, Gesamtkosten.
4. „30 kWh“ tippen (Adresse bleibt gleich) → neue Prüfzahl. Grok erneut fragen; nennt Grok die **neue** Prüfzahl und die 30-kWh-Kosten, liest Grok den aktuellen Seiteninhalt.
5. Grok bitten, „Nur Schnellladen (DC)“ zu drücken; prüfen, ob die Kopfzeile „DC“ zeigt und eine neue Prüfzahl erscheint.
6. Ergebnis je Punkt A–D hier und in `NEXT.md` (`tesla_grok_nachweise`) eintragen: belegt / nicht möglich / teilweise.

### Sprachbefehle für den Test
- „Öffne bunomito-cloud.github.io/chargecompare/tesla.“ (A)
- „Welche Prüfzahl steht auf der Seite?“ (B, Aktualität)
- „Lies die Ladeentscheidung vor.“ / „Wo lade ich laut der Seite am günstigsten, und was kostet es?“ (B)
- „Ist der Preis bestätigt oder unverbindlich?“ (B)
- „Lohnt sich der Supercharger laut der Seite?“ (B)
- „Drücke auf Nur Schnellladen.“ / „Drücke auf 30 kWh.“ / „Drücke Details 1.“ (C)
- „Navigiere zur Adresse der günstigsten Station.“ (D – Adresse und Koordinaten stehen als Text in den Details)

## Ziel an das Fahrzeug übergeben (ab 2.23)
- Schaltfläche **„Ziel teilen (Tesla-App)“** in jeder Stationskarte und in den Stationsdetails: öffnet das native Teilen-Menü (Web Share) mit Name, Adresse, Koordinaten des Navigationspunkts und Google-Maps-Link.
- **iPhone**: im Teilen-Menü die Tesla-App wählen → „An Fahrzeug senden“ (Funktion der Tesla-App). **Nicht nachgewiesen** – nur Emulation (Daten korrekt übergeben); ob die Tesla-App Adresse/Koordinaten übernimmt, bitte mit einem Testziel prüfen.
- **Ohne Web Share** (vermutlich Fahrzeugbrowser, ältere Browser): Adresse + Koordinaten + Kartenlink werden in die Zwischenablage kopiert; daneben „Google Maps“ und „Apple Karten“.
- Keine Tesla-Zugangsdaten, keine Fahrzeug-API, keine Kosten.

## Bekannte Einschränkungen
- Engine-Version des Tesla-Browsers unbekannt; Farben im Tesla-Modus ohne `light-dark()` (Rückfall), nur Standard-Bedienelemente.
- Navigationsübergabe aus dem Browser an die Fahrzeugnavigation ist nicht belegt; die App zeigt Adresse und Koordinaten als Text.
- Live-Belegung nur, wo Quellen sie liefern (CH, NL, Südtirol, eigener Mobilithek-Bezug); sonst „unbekannt“.
