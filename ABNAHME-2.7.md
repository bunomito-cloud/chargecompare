# Abnahme 2.7 – Qualität, Funktion, Sicherheit

Stand 13.12.2026. Gesichert vor Beginn: Branch `sicherung-2.6-stabil` (2.6 live). Entwicklung auf `arbeit-2.7`, Übernahme nach `main` erst nach Test.

## §2 Vollständigkeit der Stationsabdeckung

**Ursache Shell Recharge Sigmundstraße 104 (Nürnberg):** fehlt bereits in den Quelldaten – weder im AFIR-Register (Kachel 197_44: Allego Sigmundstr. 174, reev 105/147, FIRMENLADEN 175/177, aber kein Shell) noch in Open Charge Map (Abfrage 500 m: nur Leyher Str. 148). In OpenStreetMap sind vier Ladesäulen-Objekte mit `brand=Shell Recharge` (ohne Leistungsangaben) erfasst – daher nur auf der Hintergrundkarte sichtbar.

| Prüfpunkt | Befund | Lösung (allgemein, keine Ortskorrektur) |
|---|---|---|
| Fehlt in Quelldaten / Verarbeitung / Filter / Dubletten / Karte? | Quelldaten (AFIR, OCM) | OSM-Ergänzung, s. u. |
| OCM in DE/NL zu pauschal ausgeschlossen? | **ja** – bisher wurden alle OCM-Stationen in DE/NL verworfen, sobald AFIR bzw. NDW geladen war | OCM-Stationen bleiben, wenn sie keine Doppelung sind (≤ 40 m jeder Betreiber, ≤ 150 m gleicher/unbekannter Betreiber); gekennzeichnet „nur in Open Charge Map, nicht im AFIR-Register“ |
| Eindeutig identifizierte OSM-Ladestationen als Ergänzung? | möglich | OSM-Ladestationen mit Betreiber oder Marke, öffentlich, ohne Primärstation ≤ 60 m bzw. gleicher Betreiber ≤ 200 m → eigene auswählbare Station; Säulen desselben Betreibers ≤ 60 m = ein Standort; gekennzeichnet „nur in OpenStreetMap erfasst“, Preis/Zahlung/Status unbekannt |
| Räumliche Dublettenerkennung entfernt eigenständige Stationen? | nein – Zusammenführung nur bei gleichem Betreiber ≤ 30 m bzw. gleicher Adresse (seit 2.5) | unverändert |
| Stationen ohne Preis sichtbar? | ja (grau) | Übersicht nennt die Anzahl |
| Unbekannte Leistung bei DC-Filter | bisher stillschweigend ausgefiltert | ergänzte Stationen mit unbekannter Stromart/Leistung bleiben sichtbar mit „Filter weder bestätigt noch widerlegt“; bekannte Daten werden unverändert gefiltert |
| Dynamischer Kartenausschnitt | gleiche Ladefunktion → Ergänzungen auch beim Verschieben | – |
| Pipeline | OSM-Leistung je Steckertyp (`socket:*:output`) wird ab dem nächsten Datenlauf mitgeführt (`kw`, `akw`) | – |

Übersicht unterscheidet: durch Filter ausgeblendet (mit Anzahl, davon nur AC) · ohne aktuellen Preis · nur ergänzend erfasst · Stromart/Leistung unbekannt · durch Schnellfilter ausgeblendet; gestörte Stationen wie bisher getrennt. Filtertext „AC + DC“ nennt jetzt die Mindestleistung (vorher irreführend).

## §3/§4 Standortqualität, Tarife und Zahlung

Anforderungen aus 2.6 unverändert erhalten (Regression 26 bestanden). Neu: Abrechnungsregel je Tarif, Nebenkosten-Status („nicht gemeldet“ ≠ 0), Kartenterminal-Zeile.

Referenz EDEKA/GETEC erneut geprüft: AFIR 0,32 €/kWh ohne Zeitfenster (bestätigt). m8mit-Browserzahlung, 50-€-Reservierung und Electroverse 0,48 €/kWh bleiben aus freien Quellen nicht verifizierbar und werden nicht fest hinterlegt; „Kartenterminal nicht belegt (AFIR-Pflicht ist kein Nachweis eines Terminals)“. Lidl/Kaufland/EnBW: Preise kommen, wo gemeldet, aus AFIR; Betreiber-Zahlungsseiten sind aus der Arbeitsumgebung nicht automatisiert auswertbar – keine Übernahme ohne Beleg. Electroverse: Roaming-/Durchschnittspreise geschützt, nur per eigener Erfassung (nie gerankt).

## §5 Gesamtkosten und Ranking (Prüfung am Code)

- Rangfolge „günstigste Option“ = Gesamtkosten: Energie (inkl. Mehrweg-Energie, Vorkonditionierung, optional Verlust) × Preis + Start-/Grundgebühr + Zeitpreis innerhalb der geschätzten Ladedauer (mit Karenz und Deckel). Nicht nur €/kWh.
- Ladedauer: vorhandene Schätzung – DC 65 % von min(Station, Fahrzeug), AC min(Station, Fahrzeug); nie die Nennleistung; als „Schätzung“ mit Grundlage angezeigt. Keine Ladekurve (zurückgestellt).
- Ladezeit und Umweg fließen in „Bequemste Option“ ein (Zeit = Ladezeit + Umwegfahrzeit, Aufpreis ≤ Komfortgrenze); Umweg zusätzlich als Energie in alle Kosten. Infrastruktur fließt in den eigenen „Komfortstopp“ und die Filter ein, nicht in die Kostenrangfolge – die günstigste Option wird nie ausgeblendet.
- Bedingte Gebühren (Blockier-/Überlastungsgebühr) werden angezeigt, nie eingerechnet; unbekannte Nebenkosten als „nicht gemeldet (nicht 0)“.

## §6 Tesla

**Kilowatt Index – Rechtefrage:** Nutzungsbedingungen (kilowattindex.com/terms, Stand 05.12.2026, „Fair use“): *„Do not overload the site, try to break it, or use automated tools to copy it in bulk. You may quote our figures … if you credit ‚Kilowatt Index‘ and link to the page.“* „For any other use, get in touch.“ Unsere Pipeline las automatisiert alle ≈ 9 300 Stationsseiten (danach täglich inkrementell) – das ist automatisiertes Kopieren im großen Umfang. robots.txt (erlaubt /site/) ist keine Nutzungserlaubnis.
→ **Befund: nachweislich nicht von den Bedingungen gedeckt. Automatische Abrufe am 13.12.2026 gestoppt** (`KWI_FETCH: paused`, verifiziert: Lauf 49115131943 „aktualisieren … skipped“). Funktion nicht deaktiviert: der zuletzt veröffentlichte Stand (12.12.2026) bleibt sichtbar und wird mit dem Alter automatisch als HINWEIS (> 3 Tage) bzw. VERALTET (> 10 Tage) gekennzeichnet; die Quellenanzeige nennt die Aussetzung. Keine Rückkehr zur Pflicht-Pflege; freiwillige Eingabe bleibt.
Zulässige Alternativen geprüft: Tesla veröffentlicht keine offene Preis-API; supercharge.info enthält keine Preise; OCM-Freitext selten; zentraler OCM-Zugang (vorbereitet) liefert keine Tesla-Fahrertarife. **Einzige tragfähige Lösung: schriftliche Erlaubnis des Betreibers** (Kontakt laut Website) – Entscheidung beim Eigentümer.

**Abrechnungsregel:** Tesla-Direkttarif = Tarif zum Anschlusszeitpunkt (Tesla-Support „Supercharging“, vom Auftraggeber benannt; Seite aus der Arbeitsumgebung nicht abrufbar). Nur für `tesla`/`tesla-adhoc`, nie für Roaming oder andere Betreiber; dort „Regel nicht veröffentlicht“ + Kostenspanne.

**Überlastungs-/Blockiergebühren:** laut Tesla-Gebührenseite (Suchauszug): fällt nur an ausgelasteten Standorten an, ab 80 % Akkustand bzw. nach Ladeende, mit 5 Minuten Karenz, danach je Minute; Höhe standortabhängig. Umsetzung: Warnung bei geplantem Ladeende ≥ 80 % (Schwelle standortabhängig), sonst Hinweis „nach Ladeende“; Höhe nur, wenn standortbezogen bekannt (Kilowatt-Index-Wert), keine erfundene Obergrenze, keine Doppelberechnung, nie in den Gesamtkosten.

## §7 Ladeprotokoll

Prognose als unveränderliche Momentaufnahme (Standort, Betreiber, Zeit, Tarifart, Zahlungsweg, Preis + Datenstand, kWh, Dauer, Gebühren, Gesamtkosten, Quelle, Status). Ist: kWh + Betrag (Pflicht), Dauer, SoC, Gebühren, Bemerkung (optional); reine Beobachtungen ohne Ladevorgang. Auswertung: Prognose ursprünglich / normalisiert auf Ist-kWh (Energie skaliert, Startgebühr fix, Zeitpreis mit Ist-Dauer, ohne Dauer „eingeschränkt“), Abweichung €/%, Effektivpreis; je Betreiber+Tarifart und gesamt mit Anzahl, „keine statistisch belastbare Aussage“ unter 5 Vorgängen. Nur lokal; Export gekennzeichnet und abwählbar; Einzel- und Gesamtlöschung; API-Schlüssel nie im Export.

## §8–§10 Standort, Tesla-Kennzeichnung, Kartenterminal

- GPS: „📍 Aktueller Standort“ (Ort) und „Start = aktueller Standort“ (Strecke); blauer Punkt mit Genauigkeitskreis; optional beim Start / Mitführen bei geöffneter App (Karte springt nicht); Verweigerung → klare Meldung, manuelle Suche unverändert. Position nicht gespeichert; extern nur auf ≈ 10 m gerundet (OCM, OSRM) – kein Geocoding der eigenen Position.
- Tesla-„T“ (neutral, kein Logo) nur für eindeutig identifizierte Supercharger (Kilowatt-Index-Standort oder Tesla-Betreiber mit DC ≥ 50 kW); Destination Charger (AC) ohne T. Preisfarben und schwarzer Empfehlungsmarker unverändert; Legende erläutert Schwarz, Grün/Braun/Rot (relativ), Grau, T. Schnellfilter „Nur Tesla Supercharger“.
- Filter „Physisches Kartenterminal bestätigt“: nur positiv belegte Terminals (girocard, Kreditkarte, kontaktlos) aus eigener Erfassung, Recherche mit Quelle oder OSM bei gesicherter Zuordnung; „nur Browser“ und „unbekannt“ getrennt; AFIR-Pflicht zählt nicht als Nachweis.

## §11 Daten-Workflow

- Veröffentlichung (`pages.yml`, ≈ 1 min) getrennt von der Datenaufbereitung (`poi.yml`) – seit 2.6.
- 2.7: Italien in fünf Geofabrik-Teilregionen (parallele Jobs); Zusammenführung erst nach Prüfung `pipeline/check_poi.py`: alle Regionen vorhanden, Mindestmengen, jede gelistete Kachel vorhanden – sonst kein neuer Stand. Vor jeder Veröffentlichung Prüfung Datenformat ↔ App (`POI_SCHEMA_MAX`); inkompatibel → keine Veröffentlichung.
- Gleichzeitige Veröffentlichungen: Warteschlange `pages` (kein Abbruch); Datenlauf schreibt nur einen neuen Cache-Eintrag.
- Datenalter in „Quellen & Datenstand“ (Tage seit Aufbereitung, OSM-Stand je Region, Kilowatt-Index-Aussetzung).
- Zentraler OCM-Zugang: vorbereitet (`pipeline/build_ocm.py`, `ocm.yml`, App-Einbindung), **inaktiv** bis Repository-Variable `OCM_CENTRAL=on` und Secret `OCM_API_KEY` gesetzt sind; lokal mit Luxemburg geprüft (72 Stationen, 19 ohne offene Lizenz verworfen, Schlüssel nicht in Ausgabedateien).

## §12 Sicherheit und Datenschutz

Siehe `SICHERHEIT.md` Abschnitt 6: keine Zugangsdaten/E-Mail-Adressen in 94 Ständen aller 10 Branches; Fahrzeug-Erstzulassung aus Programmstandards entfernt; GPS/Ladeprotokoll nur lokal; keine PR-Workflows, Actions per SHA fixiert, minimale Rechte; `main` nicht branchgeschützt (Empfehlung an den Eigentümer); Kopierbarkeit des Browsercodes dokumentiert.

## Tests

| Test | Ergebnis |
|---|---|
| Unit (CI): core 19, tariff 8, cost27 7, journal27 5, sites 10, poi 6 | 55/55 bestanden |
| Rechentests | 40 kWh × 0,29/0,32/0,48 = 11,60/12,80/19,20 €; synthetisch 0,50 €/kWh + 1 € Start + 0,10 €/min bei 97,5 kW Ø = 23,46 €; Tesla-Wechsel 22:00 ohne Wirkung; Betreiber-Wechsel → Spanne 12,00–16,00 €; Überlastungswarnung nur ab 80 %; Soll-Ist 30 kWh/20 min → normalisiert 18,00 €, Abweichung +0,50 €; ohne Dauer „eingeschränkt“; Vergleich 0,39 €/50 kW/12 km vs. 0,45 €/300 kW/1 km |
| acceptance27 lokal (iPhone-Emulation, echte Daten): Shell/Allego Sigmundstraße, GETEC, Kartenterminal-Filter, Supercharger Fürth (T, Abrechnung, 80-%-Warnung), Filter nur Supercharger, schwarze Marker, Destination Charger, GPS erlaubt/verweigert, Ladeprotokoll inkl. Export/Löschen, Datenerhalt + OCM-Schlüssel, Darmstadt/Heidelberg/Cottbus/Innsbruck/Bozen/Amsterdam | ALLE OK |
| Regression lokal: 26, 25, 24 (mit vollständigem Infrastrukturbestand), 23, 22, 21, Grundabnahme (alle Orte + 3 Strecken), resilience, storage | ALLE OK; 23s: 4 bekannte Prüfungen zur NL-Live-Belegung scheitern lokal nur an > 90 min alten NDW-Daten (live bestanden) |
| Testanpassungen (begründet) | 21/23: ergänzte Stationen mit unbekannter Stromart gelten als gekennzeichnete Ausnahme vom Filter; 22: Elemente in geschlossenen Aufklappbereichen gelten nicht als verdeckt; 26: Versionsprüfung „ab 2.6“; Geocoding-Netzstörungen der Testumgebung werden einmal wiederholt |
| **Live** (https://bunomito-cloud.github.io/chargecompare/, Version 2.7, 13.12.2026 14:08–14:40 UTC) | **11/11 Testreihen bestanden**: acceptance27, 24, 23, 23s (inkl. NL-Live-Belegung), 22, 21, Grundabnahme (alle Orte, 3 Strecken, Zahlungsprofil) im ersten Durchlauf; 26, 25, storage und resilience nach gezielter Wiederholung (Ursachen: Nominatim wies Testanfragen ohne CORS-Freigabe ab bzw. vorübergehende Netzstörung der Testumgebung; resilience an den neuen Photon-Rückfall angepasst – Ausfall nur von Nominatim führt jetzt zum Rückfall, Ausfall beider Dienste zur verständlichen Meldung) |
| Datenaufbereitung (poi.yml) | erster Lauf mit Italien-Teilregionen: Niederlande-Download auf dem Runner „Network is unreachable“ (4 Versuche) → kein neuer Stand übernommen (Prüfung wirkt); behoben durch IPv4-Rückfall per curl und `fail-fast: false`; zweiter Lauf läuft eigenständig, Veröffentlichung erfolgt automatisch nach bestandener Vollständigkeitsprüfung |

Synthetische Testtarife sind im Testcode als solche gekennzeichnet und werden nie veröffentlicht. Getrennt: automatisierte Tests · iPhone-Emulation (Playwright, Chromium mit iPhone-13-Profil) · **kein Test auf einem echten Gerät** durch mich.

## 2.7.1 – Korrektur nach iPhone-Praxistest (13.12.2026)

Befund Praxistest: alle 2.7-Funktionen bestätigt; Shell Recharge Sigmundstraße 104 fehlte auf dem Gerät.

Gezielte Prüfung:
- **Datenbestand:** nicht ursächlich – die vier OSM-Objekte (`brand=Shell Recharge`) sind im alten (12.12.) und im neuen Bestand (Format 3, 13.12. 14:54 UTC) enthalten.
- **Cache:** nicht ursächlich – Kacheln werden je Datenstand (`?g=`) neu geladen.
- **Filter:** nicht ursächlich – Station bleibt bei DC/AC/alle als „Filter nicht bestätigt“ sichtbar.
- **Produktive Datenintegration: Fehler nachgewiesen.** Konnte beim Laden auch nur *eine* OSM-Kachel des Suchgebiets nicht geladen werden (z. B. kurzer Mobilfunkaussetzer), wurden der OSM-Abgleich **und alle ergänzten Stationen im gesamten Suchgebiet** abgeschaltet („alles oder nichts“). Live reproduziert: Störung einer 20 km entfernten Kachel → Shell verschwindet.

Korrektur (allgemein, alle Stationen): fehlgeschlagene Kacheln werden einmal erneut geladen; Ergänzung je erfolgreich geladener Kachel; OSM-Abgleich nur für Stationen ausgesetzt, deren Nachbarkacheln fehlen; Quellenanzeige nennt die Zahl nicht ladbarer Teilgebiete. Version 2.7.1 (Service-Worker-Cache erneuert).

Tests: Unit 55/55; acceptance27 (neu: Prüfung mit gestörter Kachel) und acceptance25 lokal und live bestanden.

## 2.7.2 – Karte auf Standort zentrieren (13.12.2026)

Antippen des blauen Standortpunkts oder der Kartenschaltfläche ◎ zentriert die Karte einmalig auf den aktuellen Standort (ohne Standort: wird bestimmt; ohne vorheriges Ergebnis: Suche am Standort). Zoom und Filter bleiben; Stationen im neuen Ausschnitt werden über das bestehende Kartenausschnitt-Nachladen ergänzt (Schalter „Karte automatisch nachladen“ gilt weiterhin). Keine dauerhafte Zentrierung. Der Standortpunkt liegt in einer Ebene über den Stationsmarkern, damit er antippbar bleibt.
Test (acceptance27 S5, iPhone-Emulation): Zentrierung aus 9,5 km Abstand (Rest 0 m), Zoom unverändert, Ausschnitt nachgeladen, DC-Filter erhalten; nach manuellem Verschieben kein Zurückspringen; Antippen des Punkts zentriert (Rest 13 m).

## 2.7.3 – Marker ohne Preis, Anklickbarkeit (13.12.2026)

- Stationen ohne bekannten Preis: graues Ladesymbol ⚡ in derselben Markerform wie Preismarker (Tippfläche ≥ 26×22 px) statt kleinem grauen Punkt; gilt einheitlich für alle Betreiber/Länder; ergänzt erfasste Stationen zusätzlich gestrichelt. Betriebsstatus bleibt eigenes Zeichen am Marker (✓ ● ✕ ?). Preisfarben, Tesla-„T“, Zoom und Filter unverändert; Legende angepasst.
- **Fehler behoben:** Marker nahe dem Kartenrand öffneten beim Antippen kein Detailfenster bzw. schlossen es sofort. Ursache: Beim automatischen Verschieben der Karte für das Fenster entfernte die Gruppierung (MarkerCluster, `removeOutsideVisibleBounds`) den Marker kurz aus der Karte – dabei schließt Leaflet das zugehörige Fenster; zusätzlich wurde das Verschieben als Nutzergeste gewertet und konnte ein Nachladen auslösen. Korrektur: Marker bleiben beim Verschieben erhalten; automatisches Verschieben für ein Fenster löst kein Nachladen aus. Betrifft alle gruppierten Stationsmarker (alle außer Empfehlungen).
- Standortzentrierung (blauer Punkt, Schaltfläche ◎) aus 2.7.2 unverändert.
Test (gezielt): acceptance27 lokal und live (u. a. Shell-Marker antippbar, 8/8 geprüfte Marker öffnen Details, graues Ladesymbol, Tippfläche), acceptance21/22/23 lokal (Markerklassen, Legende, Karte); Unit 55/55.
