# Prüfprotokoll ChargeCompare 2.2

Erzeugt 12.12.2026, 15:10:45. App: https://bunomito-cloud.github.io/chargecompare/ (Version 2.2).
Echte Live-Daten, Chromium mit iPhone-13-Emulation (390×664 sichtbarer Bereich, Touch).

## Ergebnis

| Prüfung | Ergebnis |
|---|---|
| Unit-Tests (`node --test tests/core.test.mjs`) | 14 bestanden, 0 fehlgeschlagen |
| 2.2-Funktionsprüfung lokal | alle bestanden |
| 2.2-Funktionsprüfung gegen GitHub Pages | alle bestanden |
| Regression 2.0 (22 Fälle) gegen GitHub Pages | 22 Fälle, alle bestanden |
| Abnahme 2.1 gegen GitHub Pages | alle bestanden (72 Prüfungen) |

## 2.2-Funktionsprüfung gegen GitHub Pages

**version-cache**

- OK Cache nach Update: ["cc2-shell-v2.2"] (alter Cache entfernt)
- OK Service Worker wird nie aus dem HTTP-Cache geladen (updateViaCache=none)
- OK Versionsanzeige „v2.2“
- OK Einstellungen/Schlüssel/Recherche erhalten: {"res":25,"comf":12,"key":true,"research":1}
- OK Update während der Nutzung: kein Neuladen, Hinweis „v2.2 · Update bereit – tippen“

**zur-karte-legende**

- OK Button verborgen, solange die Karte sichtbar ist
- OK Button unten rechts sichtbar (271,610 107×40 bei 390×664)
- OK am Seitenende kein Bedienelement verdeckt []
- OK Karte nach Tippen oben im Bild (top 72 px)
- OK keine Neuberechnung (Läufe 1 → 1)
- OK Ausschnitt/Zoom unverändert (49.54431,11.02839 z13)
- OK Auswahl erhalten (true)
- OK Button wieder verborgen
- OK kompakte Legendenzeile (günstig/mittel/teuer/unbekannt/Tipp) ohne Aufklappen sichtbar
- OK Legende erklärt alle Markerarten auf der Karte: ["pm","pmrec","pmc","cheap","hint","mid"]
- OK Legende unterscheidet unbekannt / veraltet / Hinweis und nennt die Preisgrenzen

**ladepausen**

- OK Stopps [{"km":123,"verz":0,"laden":20,"an":"09:18","preis":0.3},{"km":270,"verz":27,"laden":14,"an":"11:20","preis":0.36},{"km":451,"verz":53,"laden":17,"an":"13:41","preis":0.47},{"km":675,"verz":78,"laden":4,"an":"16:31","preis":0.5}]
- OK Karte zeigt „inkl. … min vorheriger Ladepausen (Preis zu dieser Zeit)“
- Stopps: [{"km":123,"delay":0,"eta":1797236327884,"charge":20,"price":0.3,"kind":"tesla"},{"km":270,"delay":27,"eta":1797243607939,"charge":14,"price":0.36,"kind":"tesla"},{"km":451,"delay":53,"eta":1797252077821,"charge":17,"price":0.47,"kind":"tesla"},{"km":675,"delay":78,"eta":1797262261920,"charge":4,"price":0.5,"kind":"tesla"}]

**konsole**

- OK keine Skriptfehler ()

## 2.2-Funktionsprüfung lokal

**version-cache**

- OK Service Worker nur über HTTPS – Prüfung im Live-Lauf
- OK Versionsanzeige „v2.2“
- OK Einstellungen/Schlüssel/Recherche erhalten: {"res":25,"comf":12,"key":true,"research":1}

**zur-karte-legende**

- OK Button verborgen, solange die Karte sichtbar ist
- OK Button unten rechts sichtbar (271,610 107×40 bei 390×664)
- OK am Seitenende kein Bedienelement verdeckt []
- OK Karte nach Tippen oben im Bild (top 72 px)
- OK keine Neuberechnung (Läufe 1 → 1)
- OK Ausschnitt/Zoom unverändert (49.54431,11.02839 z13)
- OK Auswahl erhalten (true)
- OK Button wieder verborgen
- OK kompakte Legendenzeile (günstig/mittel/teuer/unbekannt/Tipp) ohne Aufklappen sichtbar
- OK Legende erklärt alle Markerarten auf der Karte: ["pm","pmrec","pmc","cheap","hint","mid"]
- OK Legende unterscheidet unbekannt / veraltet / Hinweis und nennt die Preisgrenzen

**ladepausen**

- OK Stopps [{"km":123,"verz":0,"laden":20,"an":"09:18","preis":0.3},{"km":270,"verz":27,"laden":14,"an":"11:20","preis":0.36},{"km":451,"verz":53,"laden":17,"an":"13:41","preis":0.47},{"km":675,"verz":78,"laden":4,"an":"16:31","preis":0.5}]
- OK Karte zeigt „inkl. … min vorheriger Ladepausen (Preis zu dieser Zeit)“
- Stopps: [{"km":123,"delay":0,"eta":1797236327884,"charge":20,"price":0.3,"kind":"tesla"},{"km":270,"delay":27,"eta":1797243607939,"charge":14,"price":0.36,"kind":"tesla"},{"km":451,"delay":53,"eta":1797252077821,"charge":17,"price":0.47,"kind":"tesla"},{"km":675,"delay":78,"eta":1797262261920,"charge":4,"price":0.5,"kind":"tesla"}]

**konsole**

- OK keine Skriptfehler ()

## Regression (22 Fälle, Live)

| Fall | Ort/Strecke | Stationen | mit aktuellem Preis | Empfehlungen |
|---|---|---|---|---|
| ort-Nürnberg | Nürnberg · DE | 148 | 144 | 5 |
| ort-Fürth | Fürth · DE | 143 | 135 | 4 |
| ort-Bamberg | Bamberg · DE | 52 | 51 | 3 |
| ort-Schweinfurt | Schweinfurt · DE | 59 | 58 | 3 |
| ort-München | München · DE | 270 | 259 | 4 |
| ort-Karlsruhe | Karlsruhe · DE | 139 | 136 | 4 |
| ort-Husum | Husum · 25813 · DE | 21 | 15 | 4 |
| ort-37073 | Göttingen · 37073 · DE | 46 | 42 | 3 |
| ort-Wien | Wien · AT | 14 | 4 | 4 |
| ort-Innsbruck | Innsbruck · AT | 13 | 2 | 2 |
| ort-Bozen | Bozen · 39100 · IT | 21 | 1 | 1 |
| ort-Amsterdam | Amsterdam · NL | 104 | 80 | 4 |
| ort-Zagreb | Stadt Zagreb · HR | 20 | 2 | 2 |
| ort-Madrid | Madrid · ES | 399 | 40 | 5 |
| ac-Fürth | Fürth · DE | 195 | 188 | 3 |
| nacht-Fürth-0200 | Fürth · DE | 143 | 135 | 3 |
| strecke-Nürnberg-München-90 | Nürnberg · DE → München · DE | 375 | 355 | 5 |
| strecke-Nürnberg-München-40 | Nürnberg · DE → München · DE | 375 | 355 | 3 |
| strecke-Nürnberg-Innsbruck | Nürnberg · DE → Innsbruck · AT | 480 | 450 | 3 |
| strecke-Nürnberg-Venedig-Brenner | Nürnberg · DE → Gries am Brenner · 6156 · AT → Venedig · 30121-30176 · IT | 641 | 465 | 5 |
| strecke-Nürnberg-Venedig-ohneSOC | Nürnberg · DE → Gries am Brenner · 6156 · AT → Venedig · 30121-30176 · IT | 641 | 465 | 5 |
| zahlung-nur-Tesla-Konto | Nürnberg · DE | 148 | 4 | 2 |

Ausführlich: `ABNAHME.md`. Die 2.1-Prüfungen stehen in `ABNAHME-2.1.md`. Screenshots: `tests/artifacts/22-*.png`.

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
