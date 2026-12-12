## Änderungen in 2.2

| Bereich | Änderung |
|---|---|
| Rückkehr zur Karte | Schwebender Button „↑ Zur Karte“ unten rechts. Er erscheint, sobald die Karte nach oben aus dem Bild gescrollt ist. Rücksprung ohne Neuberechnung; Ausschnitt, Zoom und ausgewählte Station bleiben. Lage berücksichtigt die Safe Area des iPhones (Home-Indikator). Zusätzlicher Abstand am Seitenende, damit der Button kein Bedienelement verdeckt. |
| Kartenlegende | Kompakte Zeile, immer sichtbar (günstig · mittel · teuer · unbekannt · Empfehlung). Aufgeklappt erklärt sie alle verwendeten Markerarten mit den echten Markern: Empfehlung, Preisstufen mit den aktuellen Grenzwerten, HINWEIS (gestrichelt), UNBEKANNT (grauer Punkt), VERALTET („alt“, nur mit Schalter), Sammelmarker mit und ohne Preis, Route und Suchradius. |
| Versionsanzeige und Updates | „v2.2“ neben dem Titel. Der Service Worker wird nie aus dem HTTP-Cache geladen (`updateViaCache: 'none'`). Bei jeder Rückkehr in die App wird auf Updates geprüft. App-Dateien werden immer beim Server nachgefragt (`no-cache`). Alte App-Caches werden gelöscht. Ein Update lädt nie mitten in eine Eingabe oder Berechnung hinein neu: nur wenn die App im Hintergrund ist, sonst erscheint „Update bereit – tippen“. Einstellungen, API-Schlüssel und Recherchen liegen in localStorage und bleiben unberührt. |
| Zeitabhängige Streckentarife | Die Ankunftszeit an Stopp 2, 3 … enthält Ladedauer und Umwegzeit aller vorherigen Stopps. Die Kandidaten werden zu dieser Zeit neu bewertet. Ein Stopp, der durch die Verzögerung in einen teureren Zeitraum fällt, wird dadurch gemieden (Unit-Test). Die Karte zeigt „Ankunft ≈ hh:mm inkl. ≈ N min vorheriger Ladepausen (Preis zu dieser Zeit)“. |
| Startverhalten (bei der Abnahme gefunden) | Die letzten Eingaben werden jetzt vor dem ersten Netzabruf wiederhergestellt. Vorher konnte ein früher Tipp auf „Ort / PLZ“ bei langsamem Netz durch den gespeicherten Modus „Strecke“ überschrieben werden. |

## Nutzungsrechte Kilowatt Index (Prüfung 12.12.2026)

Wörtlich auf https://kilowattindex.com/about/ (Abschnitt „Images, charts and reuse“):

> „You may reuse them, and quote our figures, if you credit "Kilowatt Index" and link to the page they come from. Weekly reports have a ready-made citation. **For any other use, get in touch** (see below).“

Kontakt laut Seite: „contact the site owner via the address listed on the domain registration“. robots.txt erlaubt die Stationsseiten (`Allow: /`, gesperrt nur `/k/` und `/data/`, die nicht genutzt werden). Eigene Nutzungsbedingungen, eine Lizenz für den Datensatz oder eine API gibt es nicht.

**Belegt:** Zahlen zu zitieren, mit Nennung „Kilowatt Index“ und Link zur Stationsseite, ist erlaubt. Die App nennt die Quelle und verlinkt bei jedem Preis die Stationsseite.

**Nicht belegt – Klärungsbedarf:** Die App übernimmt täglich automatisch alle rund 1.800 europäischen Stationen mit 24-Stunden-Preisprofilen und stellt sie als Datei öffentlich bereit (GitHub Pages). Das geht über das Zitieren einzelner Zahlen hinaus. Es fällt damit eher unter „any other use“, für das die Seite eine Kontaktaufnahme verlangt. Hinzu kommt: Im EU-Recht kann die systematische Übernahme eines wesentlichen Teils einer Datenbank das Datenbankherstellerrecht berühren, auch wenn einzelne Preise als Fakten frei sind. Eine ausdrückliche Freigabe liegt **nicht** vor.

**Empfehlung:** Die Nutzung beim Betreiber anfragen (Kontakt über die Domain-Registrierung). Nur der Nutzer kann die Anfrage stellen. Fällt die Antwort negativ aus, wird der Schritt „Tesla-Fahrertarife aktualisieren“ in `.github/workflows/pages.yml` entfernt und `app/data/tesla/` gelöscht. Die App zeigt Tesla-Fahrertarife dann wieder als UNBEKANNT (oder eigene Erfassung) und funktioniert sonst unverändert. Kostenpflichtige Alternativen wurden nicht geprüft und nicht genutzt.

## Praxistest auf dem iPhone (Nutzer, Safari, 12.12.2026)

Vom Nutzer auf seinem iPhone in Safari mit der veröffentlichten Version 2.2 praktisch getestet und als **bestanden** bestätigt:

| Funktion | Ergebnis |
|---|---|
| Standort- und PLZ-Suche | bestanden |
| Internationale Standortsuche mit OCM-Schlüssel | bestanden |
| AC-/DC-Auswahl | bestanden |
| Kartendarstellung und Preiskennzeichnung | bestanden |
| Kartenlegende | bestanden |
| Versionsanzeige | bestanden |
| Rücksprung zur Karte („↑ Zur Karte“) | bestanden |

Laut Nutzer sind Bedienung und Suchgeschwindigkeit gut.

**Nicht Teil des Praxistests**, nur in Chromium mit iPhone-13-Emulation geprüft (lokal und live): Streckenplanung mit Ladeplan und Ladepausen, Tesla-Fahrertarife je Uhrzeit, Zahlungsprofil, Update-Hinweis „Update bereit – tippen“, Datenerhalt nach Update/Neustart, Export/Sicherung, Rechercheworkflow, Home-Bildschirm-App.

## Verbleibende Einschränkungen

1. **Kilowatt Index**: Ob die Nutzungserlaubnis die automatische Übernahme des ganzen Datensatzes deckt, ist offen (siehe oben).
2. **Gerätetest**: Nur die im Abschnitt „Praxistest auf dem iPhone“ genannten Funktionen hat der Nutzer bestätigt. Alles andere ist nur in der iPhone-Emulation geprüft.
3. **Ankunftszeit**: Die Ladedauer ist eine Schätzung (mittlere Ladeleistung). Echte Ladekurven, Pausen außerhalb der Ladestopps und Verkehr sind nicht berücksichtigt.
4. Die übrigen Einschränkungen aus `ABNAHME-2.1.md` bleiben bestehen: Nicht-Tesla-Preise in AT/IT, Zahlungsart je Säule, Öffnungszeiten, Maut nur manuell.
