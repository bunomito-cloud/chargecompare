# HANDOVER – OLYMP ChargeCompare (Stand 2026-12-18)

Maßgeblich für Wiederaufnahme. Regeln: CLAUDE.md. (UEBERGABE.md ist ein veralteter Stand 2.14.)

## Zustand
- **Produktiv: 2.27.0** (main, unverändert seit Commit 2deb52a; Sicherung Branch `sicherung-2.27-stabil`, weitere `sicherung-2.17 … 2.26`). Live-Dateien (index, tesla, sw, app/core/data/tariff.js, styles, manifest) nach dem Praxistest-Deploy hashgleich zu vorher.
- **Designprototyp 3.0 „Cockpit“**: Branch `design-3.0` = main (Commit 84b34fd). Dateien: `prototype/` (tokens.css, cockpit.css, cockpit.js, build.py, deploy_test.py, DESIGN.md, screens/). Reine Darstellungsebene über dem unveränderten 2.27-Kern. Noch **keine** Design- oder Produktivfreigabe.
- **Dauerhafter Testzugang (24.12.2026):** Die Praxistest-Adressen unten führen automatisch zur aktuellen isolierten Testversion (`techtest-470f809d0359/cockpit/`, Tesla `?ui=tesla`; auch `…/tesla/`). Erzeugt durch `prototype/deploy_link.py` nach dem TECH-Schritt; neue Testversion = nur `TECH_COMMIT` ändern, Favoriten bleiben gültig. Fehlt die Testversion, bleibt UX 12 stehen. Rückbau: Workflow-Schritt entfernen.
- **Praxistest-Adresse (nur persönliche Erprobung, nicht verlinkt, nicht geheim – Pfad steht im öffentlichen Repository):**
  - Smartphone: https://bunomito-cloud.github.io/chargecompare/praxistest-da2e5430a1a7/
  - Tesla: https://bunomito-cloud.github.io/chargecompare/praxistest-da2e5430a1a7/?ui=tesla
  - Erzeugt in der Pages-Pipeline durch `prototype/deploy_test.py` (Schritt „Praxistest 3.0“, nach Minifizieren, `continue-on-error`). Eigener Service Worker (Scope nur dieses Verzeichnis, Cache `cc3t-shell-1`), eigener Infrastruktur-Cache `cc3t-poi`, eigener Speicher `cc3t.*` (Einstellungen/Profil müssen im Test getrennt eingegeben werden; Sicherung exportieren/importieren geht). Daten kommen vom Produktiv-Datenstand. `noindex`, keine Weiterleitung, keine Verlinkung, keine Schlüssel.
  - Bekannte Restwechselwirkung: Beim allerersten Laden der Testseite kann der Produktiv-Service-Worker (Scope /chargecompare/) die Anfrage vermitteln und sie in seinen Cache legen; danach übernimmt der Test-Service-Worker (spezifischerer Scope). Produktivverhalten bleibt unverändert.
- Repository-Variable TEST30_PATH konnte nicht gesetzt werden (Proxy sperrt Actions-API); deshalb steht der Pfad im Workflow.

## UX-Optimierung 01 (2026-12-18, Prototyp-Stand nach Praxistest iPhone)
Bestätigt und unverändert beibehalten: feste untere Navigationsleiste, horizontal verschiebbare Alternativkarten, Karte als Hauptansicht, AC | DC | Alle.
- **Stationsliste:** Überlagerung behoben. Ursache: die mittlere Rasterspalte hatte `min-width:auto`; der `nowrap`-Name drückte sie über die Spaltenbreite und überdeckte die rechte Kostenspalte. Jetzt: Textspalte `min-width:0` mit 2-Zeilen-Name und einzeiliger Ellipsis-Meta, Preisspalte `min-content/nowrap`. Geprüft 320/360/390/430 px, Tesla-Breitbild, Extremnamen (tests/ux01-e2e.mjs).
- **Neue Alternativkarte „Nächstgelegene nutzbare Option“** (cockpit.js `nearestOption()`): Pool = `comparable()` des 2.27-Kerns + Zahlungsprofil passt + Filter bestätigt (wie „sichere“ Empfehlungen); Auswahl = kleinste Entfernung (Ortssuche: Straße/Luftlinie; Strecke: kleinster Mehrweg), Gleichstand → niedrigere Gesamtkosten. Anzeige: Gesamtkosten, Entfernung, Ladezeit, Mehrkosten gegenüber der günstigsten (bestätigten) Empfehlung, Preisqualität. Ist die Station schon Empfehlung/Alternative, entfällt die Karte; der Rolle wird „· zugleich nächstgelegen“ angehängt (keine Doppelanzeige). Keine Änderung an Berechnung/Empfehlungskriterien.
- **Praxisfall „Markt-Kundenparkplatz, N-ERGIE“ (Befund, KEINE Änderung):**
  - Station vorhanden: AFIR-Eintrag N-ERGIE Aktiengesellschaft, Kilianstraße 90, 90425 Nürnberg (AC 22 + 50 kW), 36 m vom OSM-Standort „Kundenparkplatz Tevi“; Ad-hoc 0,52 €/kWh.
  - Tarif korrekt zugeordnet: Katalog „N-ERGIE-Stromkundentarif“ (Regel ^N-ERGIE, ≤ 50 kW) = **0,42 €/kWh**, sobald der Vertrag im Profil gewählt ist (Einstellungen → Ladekarten/Verträge).
  - **Warum unsichtbar:** `accessClass()` wertet den OSM-Standortnamen „Kundenparkplatz …“ als Kundenhinweis; AFIR sagt „öffentlich“ → Klasse `conflict` → Datenqualitäts-Firewall schließt aus (auch mit Kundenparkplatz-Freigabe). Identisch in 2.27.0 und Prototyp (gleicher Kern; Suche mit gleichen Parametern/gleichem Profil: gleiche Kandidaten und Empfehlungen).
  - **Zusätzlich im Prototyp:** eigener Speicher `cc3t.*` – der Vertrag „N-ERGIE-Stromkundentarif“ aus der Produktivversion ist dort nicht vorhanden und muss im Test separat gewählt werden (oder Sicherung exportieren/importieren).
  - **Entscheidung beim Nutzer:** Soll ein reiner Standortname („Kundenparkplatz“, ohne access-Tag an der Ladesäule) gegenüber „AFIR öffentlich“ als `restricted/customers` (sichtbar mit Freigabe „Kundenparkplätze“, nicht empfohlen ohne Freigabe) statt `conflict` zählen? Bis zur Entscheidung unverändert (Charakterisierungstest tests/ux01.test.mjs, Fixture tests/fixtures/praxisfall-kundenparkplatz.json).

## UX-Stufe 02 – Vision 2030 (2026-12-18, Prototyp „Test 3.0 · UX 02“)
Grundlage: UX 01 + Nutzerfeedback. **Der Grok-Bericht lag nicht vor** (nur erwähnt); geprüft wurden stattdessen die im Auftrag genannten Befunde selbst (Kartenüberladung, „ab“-Preise an Gruppen, Preisüberlappungen, Kapsel/Chips, verdeckte Aktionen, Tesla-Navigation). Rechenkern/Preislogik unverändert; nur `prototype/` + Tests.
- **Karte** (cockpit.js `tuneMap/clusterIcon/declutter`): zoomabhängige Dichte (far <12: Einzelmarker als Punkte, mid 12–13, near ≥14; Empfehlungen/Auswahl immer voll), größere Cluster-Radien bei kleinem Zoom, **Cluster ohne Mindestpreis** – nur Anzahl + Preisstufen-Streifen (günstig/mittel/teuer/ohne) + T bei Supercharger, Tooltip mit Aufschlüsselung; Kollisionsvermeidung (Priorität Auswahl > Empfehlung > bestätigt günstig/mittel/teuer > übrige; Verlierer werden zu Punkten, bleiben antippbar); Hinweis „N Stationen kompakt dargestellt“. Alle Stationen weiter als Marker und in der Liste.
- **Entscheidung auf einen Blick:** Betrag + Preisqualität-Chip nebeneinander, lesbarer Stationsname (Rechtsformen entfernt, Originalangabe im Detail), Entfernung/Mehrweg/Laden/kW, Hauptaktion; Rastpunkt „Kurzinfo“ wird aus der Heldenhöhe berechnet (Aktion immer über der Navigation). Alternativen (inkl. nächstgelegene) unverändert horizontal; **Ersparnis nur bei bestätigtem Preis mint, sonst bernstein mit Qualitätsangabe**.
- **Kapsel:** Suchart-Umschalter in der Kopfzeile, Chips einzeilig (ab 320 px), Test-Kennzeichnung „Test 3.0 · UX 02“ (Titel, Badge, Mehr).
- **Liste:** Sortierung Kosten/Entfernung/„Bestätigt zuerst“ mit Beschreibung, Qualitätsfilter (bestätigt / unverbindlich/Obergrenze / veraltet/unbekannt mit Zählern).
- **Tesla:** „Karte“-Eintrag entfällt (Karte immer sichtbar), Karte ≥ 50 % Breite, Touchflächen ≥ 64 px, kein Blur/Schatten (HW3). **Übergaben ehrlich benannt:** „In Google Maps/Apple Karten öffnen“, „Ziel teilen“ bzw. „Ziel kopieren“ (je nach Web Share) – keine Tesla-Schnittstelle behauptet.
- **Fahrtband** (Strecke mit Ladeplan): Start-SOC → Stopps (Ankunft → Abfahrt) → Ziel-SOC aus `res.plan` – ohne Architekturänderung umgesetzt, Werte per Test gegen den Kern geprüft.
- **Messung (Nürnberg 15 km, Alle, 4× CPU-Drosselung, Emulation) – Beschriftungen sichtbar / überlappende Paare / DOM-Knoten Markerebene, vorher (UX 01) → nachher:**

| Stufe | vorher | nachher |
|---|---|---|
| atSearch | 56 / 40 / 249 | 20 / 0 (+2 Empf.) / 155 |
| afterZoom | 60 / 42 / 553 | 19 / 0 (+2 Empf.) / 365 |
| zoom13 | 64 / 28 / 1035 | 32 / 0 (+0 Empf.) / 1058 |

  Langläufer gesamt (Suche, vom Kern dominiert) ≈ gleich (8,3 s → 8,4 s), Zoomzyklus 5,5 → 4,9 s, Heap 43 → 42 MB. „ab …“-Angaben an Clustern: 40 von 50 → 0.
- Tests: tests/ux02-e2e.mjs, tests/perf-map02.mjs; ux01/proto30 weiter grün. Kontraste hell/dunkel geprüft (Hell-Akzent auf #0B7A70 abgedunkelt).
- **Offen/nächste Schritte:** echte Geräte (iPhone, Tesla HW3) nicht geprüft; Grok-Bericht nachreichen; Einstellungsdialog/Stationskarte/Legende noch umgefärbt statt nativ; Praxisfall Kundenparkplatz-Entscheidung (siehe oben); optionales Fahrtband mit Zeitachse; Tesla-spezifische Sprachbedienung nicht Teil des Prototyps.

## UX-Stufe 03 – „Nachtinstrument“ (2026-12-18, Prototyp „Test 3.0 · UX 03“)
**Hinweis:** Das beigefügte Vision-2030-Bild und die Grok-Beiträge lagen in der Sitzung nicht vor; umgesetzt nach dem Textauftrag (Farben/Linienarten/Regeln exakt wie spezifiziert). Visuellen Abgleich mit dem Bild nachholen.
- **Lichtnaht** (cockpit.css `.seam[data-q]`, Stufe aus der Preisklasse des Kerns via `qcls`): bestätigt durchgehend Mint #3EE0C5 · unverbindlich gestrichelt Amber #E2B15A · Obergrenze gepunktet Amber · eigene Ablesung doppelte Mint-Linie (6 px = 2+2+2) · veraltet/unbekannt grau (durchgezogen/gepunktet) · Grundbreite 2 px. An Hauptinstrument (mit statischem Lichtschweif), Tickets (ohne), Detailkopf, Listenzeilen, Legende unter „Mehr“. Klartext-Chips bleiben. Hell: Naht ≥ 3:1, Chiptexte ≥ 4,5:1 (Tokens `--seam-*`, `--q-*` in tokens.css).
- **Fadenkarte** (`drawThread`): Lichtfaden Standort → Station. Ortssuche = echte Straßengeometrie (OSRM-Route, bei Auswahl, zwischengespeichert; dasselbe Dienst wie die App-Straßenentfernungen), Strecke = Punkte des vom Kern berechneten Streckenverlaufs (`res.coords`). Ohne Geometrie: keine Linie, Hinweis. Linienart folgt der Preisqualität; im Tesla-Modus ohne Glow-Ebene.
- **Karte:** weit herausgezoomt behalten günstige/empfohlene Marker ihre Preisbeschriftung (übrige Punkte); weiterhin alle Stationen als Marker/Liste.
- **Tickets:** Alternativkarten als kompakte Entscheidungstickets (Perforation, Lichtnaht); Auswahl synchronisiert Detail, Karte (Zentrierung, Marker-Hervorhebung `ccx-sel`) und Faden ohne Neuberechnung.
- **Cockpits:** Smartphone unverändert aufgebaut (Hero-Instrument, Kurzinfo-Rastpunkt); Tesla: Betrag 76 px, Aktionen ≥ 64 px einzeilig, Karte ≥ 50 %, kein Blur/Schatten/Glow. Navigationsbeschriftung: „In Google Maps/Apple Karten“, „Ziel teilen/kopieren“ (keine Tesla-Übergabe behauptet). Fahrtband mit Mint-Verbindungen.
- **Performance (Emulation, 4× CPU, Nürnberg 15 km Alle):** DOM Markerebene Zoom 11/12 = 155/365 (UX 01: 249/553); Überlappungen 0; Zoomzyklus 5,3 s (UX 01: 5,5; UX 02: 4,9 – Messstreuung ±0,5 s); Langläufer 8,6 s (8,4; Kern dominiert); Heap 50 MB (UX 02: 42; zusätzlich Faden-Layer/Gradienten, ein Streckenabruf je Auswahl).
- Tests: tests/ux03-e2e.mjs (Lichtnaht alle Stufen dunkel/hell, Faden real/ohne Geometrie/Strecke, Synchronisierung, Zoom-Beschriftung, Tesla), ux02/ux01/proto30 weiter grün (ux02 für 320×640 nachgeschärft).
- **Offen:** echte Geräte (iPhone, Tesla HW3) und visueller Abgleich mit dem Vision-Bild; Entscheidung Kundenparkplatz-Fall; Einstellungsdialog/Stationskarte nativ gestalten; Gesamtfreigabe.

## UX-Stufe 04 – „Vision 2030“ (2026-12-18, Prototyp „Test 3.0 · UX 04“)
**Hinweis:** Auch in dieser Stufe lag das Vision-2030-Referenzbild nicht vor (weder als Anhang noch im Dateisystem gefunden). Umgesetzt nach den textlich definierten Leitlinien (Midnight/Ice/Mint/Amber, Glas, Lichtnaht, Fadenkarte). **Visueller Abgleich mit dem Bild und Anpassung steht aus – Bild bitte erneut übergeben.**
- **OSM-Kacheln 403 (Befund):** Die Testseite sendete wegen `<meta name="referrer" content="no-referrer">` (von mir in `deploy_test.py` gesetzt) **keinen Referer**; die OSM-Kachelrichtlinie verlangt einen gültigen Referer, die Produktivversion sendet ihn. Meta entfernt (Standardpolitik wie Produktiv), Kartenanbieter unverändert. Ein 403 war in der Emulation nicht reproduzierbar (200 in beiden Varianten, Egress-IP der Umgebung); die Ursache ist daher eine begründete, nicht ausgelöste Hypothese – bitte am Gerät prüfen. Test: Referer-Header auf Kachelanfragen vorhanden, keine 403.
- **Räumlichkeit:** Karte läuft an den Rändern in Midnight aus (Vignette), Glanzkanten an Kapsel/Sheet/Navigation, aktiver Navigationspunkt mit Lichtstrich, Typografie (enge Laufweite, tabellarische Ziffern, Mint-€), Hero mit Lichtfeld in Naht-Farbe.
- **Fadenkarte:** Faden zeichnet sich einmal ein (nur durchgezogene Stufen), Zielmarke pulsiert einmal; beides aus bei reduzierter Bewegung und im Tesla-Modus.
- **Durchgängige Sprache:** Einstellungen und Preiserfassung als Kartenblätter (gruppierte Felder, Zwei-Spalten-Zeilen, feste Aktionsleiste Abbrechen/Speichern, Eintrittsanimation), Stationsdetails „Alle Angaben“ als Karten/Tabellen im Cockpit-Material; hell/dunkel kontrastgeprüft.
- **Tesla:** Alternativen als Tickets im Dock am unteren Kartenrand (Entscheidung ohne Scrollen, ≤ 40 % Höhe, kein Blur), Panel bleibt dem Instrument vorbehalten; Dock bleibt im Detail sichtbar; nav-Indikator links.
- Tests: tests/ux04-e2e.mjs (neu), ux01–ux03/proto30 grün (ux02/ux03 Kontrastmessung auf echte Flächenfarbe umgestellt, da Sheet jetzt Verlauf hat). Unit 187/187.
- Messung (Nürnberg 15 km Alle, 4× CPU, Emulation): Überlappungen 0, DOM Zoom 11/12 155/365, Zoomzyklus 5,6 s, Heap 43 MB (UX 03: 5,3 s / 50 MB; Streuung ±0,5 s / ±5 MB).
- **Offen:** Referenzbild-Abgleich; echte Geräte (iPhone, Tesla HW3) inkl. 403-Beobachtung; Entscheidung Kundenparkplatz-Fall; Gesamtfreigabe.

## UX-Stufe 05 – Vision-2030-Feinschliff (2026-12-18, Prototyp „Test 3.0 · UX 05“)
- **Bildempfang bestätigt:** `prototype/reference/vision-2030.jpg` (Branch `design-3.0`, Commit f257074) liegt vor und wurde mit UX 04 verglichen. Das Bild ist Präsentations-Mockup (Gerätegehäuse, Titel); übernommen wurde nur der Inhalt der beiden Oberflächen.
- **Vergleich Referenz → Umsetzung (UX 05):**

| Merkmal im Referenzbild | UX 04 | UX 05 |
|---|---|---|
| Sehr dunkle, ruhige Navy-Karte, dünne Straßen, gedämpfte Beschriftung | hell/labelreich | Kachelfilter dunkler (Helligkeit .58, blauer Farbstich); hell: eigener heller Filter |
| Leuchtender Mint-Faden mit Start-Navigationspfeil, Ziel-Pin mit Blitz | dünner Faden, Punkt, nummerierte Marke | Faden 3,6 px + weiches Leuchten, Start als Ring mit Pfeil, gewählte Station mit Blitz-Symbol und Mint-Leuchten (Empfehlungen behalten Amber-Ring) |
| Suche: Lupe, ✕, AC\|DC\|Alle mit Mint-Füllung, Trenner, „40 kWh ⌄“ | Ice-Füllung, kein Löschen | Lupe, Löschen-Schaltfläche, Mint-Segmente, Trenner, kWh mit Pfeil; Ort/Strecke in Kopfzeile (auch Tesla) |
| Karte: Betrag links, „Bestätigt“-Chip (Häkchen) rechts oben, €/kWh darunter, leichte Zahlen | Chip unter Betrag, Zahlen schwer | Grid: Betrag + Chip rechts oben, €/kWh + „kWh nutzbar“ darunter, Gewicht 600 |
| Metadaten als feine Zeile, Mint-Verlaufsbutton mit Navigationssymbol | Boxen, flacher Button | Spalten mit Haarlinien, Verlaufsbutton mit Symbol (hell: Deep-Mint) |
| Tickets mit Pfeil, kompakt | breit | schmaler (66 %), Chevron; Lichtnaht (Qualität) bleibt statt Rollenfarbe |
| Glas/Tiefe: blaue Navy-Verläufe, feine Lichtkante | flaches Midnight | Verläufe in Sheet/Kapsel/Navigation, Innenkante, Karte mit Vignette |
| Navigation: aktiver Punkt mit Linie unter Beschriftung | Linie oben | Linie unter Beschriftung |
| Tesla: Panel + Karte, keine breite Leiste | 92-px-Leiste | 78-px-Leiste (Symbole + kleine Beschriftung; Stationen/Mehr bleiben erreichbar) |

- **Bewusst abweichend (fachlich/Spezifikation):** Rollenfarben Blau/Amber der Tickets nicht übernommen (Amber/Mint bedeuten bei uns Preisqualität; Lichtnaht-Spezifikation UX 03); Mint-Ton bleibt #3EE0C5 (Referenz wirkt grüner); Tesla-Dock mit Tickets statt vertikaler Liste; Mehrweg/Ladezeit bleiben sichtbar (im Bild nicht vorhanden).
- **Korrekturen im Zuge:** Hell-Modus-Selektoren (`[data-cockpit][data-theme=light]`), Kurzinfo-Höhe (Preiszeile mit „kWh nutzbar“ zusammengelegt, Kompaktregeln ≤ 800/700 px), Chip-Kontrast hell (`--seam-mint`), Tesla-Touchziele ≥ 52 px; Tests ux02/ux03 messen Flächenfarben jetzt mit Alpha-/Verlaufsauflösung (Messfehler, kein Produktfehler).
- **Tests:** Unit 187/187; ux01–ux04 und proto30 lokal und auf der Testadresse grün (Emulation). Keine Prüfung auf echten Geräten.
- **Screenshots (Testadresse, UX 05):** `prototype/screens/ux05-smartphone.jpg`, `ux05-smartphone-hell.jpg`, `ux05-tesla.jpg`, `ux05-einstellungen.jpg`.

![Smartphone dunkel](prototype/screens/ux05-smartphone.jpg)
![Smartphone hell](prototype/screens/ux05-smartphone-hell.jpg)
![Einstellungen](prototype/screens/ux05-einstellungen.jpg)
![Tesla](prototype/screens/ux05-tesla.jpg)

- **Offen:** echte Geräte (iPhone, Tesla HW3, 403-Beobachtung), Entscheidung Kundenparkplatz-Fall, Detailabgleich Hell-Modus gegen eigenes Referenzbild (Bild zeigt nur dunkel), Gesamtfreigabe.

### UX-Automatisierung – Optionen (nur dokumentiert, nicht implementiert; alle kostenfrei, ohne neue Dienste)
1. **Visuelle Regression:** Playwright-Screenshots je Zustand (Start, Ergebnis, Detail, Liste, Einstellungen, Strecke+Fahrtband) × Breite (320/390/430/Tesla 1280) × Schema (dunkel/hell) mit festen Testdaten; Pixel-/SSIM-Vergleich gegen eingecheckte Basisbilder, Toleranz an Karte/Kacheln maskiert (Live-Daten ändern sich → Zahlen und Karte maskieren oder per Fixture einfrieren).
2. **Referenzbild-Vergleich:** sobald das Vision-Bild vorliegt, definierte Bildausschnitte (Hero, Kapsel, Navigation, Dock) per perzeptuellem Hash/SSIM bewerten und die Differenzliste automatisch erzeugen – als Orientierung, nicht als Abnahmekriterium.
3. **Token-/Kontrast-Audit:** Skript liest `prototype/tokens.css`, berechnet alle relevanten Text-/Fläche-Paare und Naht-Kontraste für hell/dunkel (heute verstreut in ux02–ux04) und bricht bei Unterschreitung ab.
4. **Barrierefreiheit:** axe-core (lokal installiert, MIT) über die Hauptansichten; Fokusreihenfolge, Zielgrößen ≥ 44/52 px, `aria-pressed/current` automatisch prüfen.
5. **Performance-Budget:** `perf-map02` als Gate (Überlappungen = 0, DOM Markerebene, Langläufer, Heap) mit Schwellen und Trend in `tests/artifacts/`.
6. **Deploy-Smoke:** nach jedem Pages-Lauf `ux01`–`ux04` + `proto30` gegen die Testadresse als eigener Workflow (workflow_dispatch/Schedule), Ergebnis als Artefakt; Hash-Vergleich der Produktivdateien als Pflichtschritt.
7. **Kachel-Monitor:** zählt OSM-Kachelantworten (Status, Referer-Header) je Lauf; Alarm bei jedem 403 (Beobachtung vom 18.12. noch am Gerät offen).
8. **Screenshot-Generator:** ein Skript erzeugt `prototype/screens/*.jpg` und die Bildtabelle in HANDOVER.md aus dem aktuellen Stand (keine Handarbeit, immer aktuell).
9. **Datenfixtures:** eingefrorene AFIR-/OSM-Ausschnitte (wie `tests/fixtures/`) für deterministische UI-Tests statt Live-Daten; Live-Läufe nur als Gleichwertigkeitsprüfung.
10. **Reale Geräte:** nicht automatisierbar ohne Kosten/Konten – manuelle Checkliste (iPhone Safari/Home-Bildschirm, Tesla-Browser HW3: Lesbarkeit, Touchflächen, Scroll/Ziehen des Sheets, Kacheln, Ladezeit) mit Ergebnisprotokoll in HANDOVER.md.

## Abnahmestand Prototyp
- `tests/proto30-e2e.mjs` (Referenz live 2.27.0 gegen Prototyp, 5 Szenarien inkl. Ladeplan, Tesla-Breitbild, 320/430 px, reduzierte Bewegung): lokal **ALLE OK**, auf der Testadresse live **ALLE OK** (2026-12-18; ein früher Fehlschlag kam nur vom Testskript – OCM-Platzhalter unter falschem Speicherschlüssel – behoben).
- UX 01: tests/ux01-e2e.mjs und tests/ux01.test.mjs (siehe oben); tests/proto30-e2e.mjs angepasst (zählt die neue Karte getrennt).
- Alle Prüfungen Emulation; keine Prüfung auf echtem iPhone/Tesla.

## Offen / nächste Schritte
1. **Feedback des Nutzers** aus der Praxiserprobung abwarten. Bis dahin **keine gestalterischen Änderungen** (Vorgabe).
2. Nach Designfreigabe: Einstellungsdialog, Stationskarte („Alle Angaben“), Legende nativ neu gestalten; dann produktive Integration (Gestaltungsebene nach `app/`, Tesla-Seite/`make_tesla_page.py` anpassen, SW-Cache erhöhen, volle Regression: `node --test tests/*.test.mjs`, ac225/ac227/proto-e2e), Version 3.0.0, Sicherungsbranch.
3. Ggf. Praxistest-Schritt aus pages.yml entfernen, sobald die Erprobung beendet ist (Verzeichnis verschwindet beim nächsten Deploy).
4. Kein Git-Tag `v2.27.0` (Push scheiterte an der Verbindung); Sicherung läuft über `sicherung-2.27-stabil`.

## Technische Hinweise
- Prototyp lokal: im Repo `python3 -m http.server 8766` → `/prototype/` bzw. `/prototype/?ui=tesla`; `python3 prototype/build.py` erzeugt prototype/index.html aus app/index.html (`--check`).
- E2E-Voraussetzungen: `ensurePlaces()` in tests/e2e-lib.mjs lädt das Ortsverzeichnis; lokaler App-Server `cd app && python3 -m http.server 8765`.
- Pages-Workflow ignoriert Änderungen in `tests/**` und `*.md` (kein Deploy); Workflow-Dateiänderungen lösen Deploy aus. YAML: kein „: “ in unquotierten Schrittnamen.
- Bei Pushes im Netz ggf. wiederholen (Proxy-Abbrüche); keine Force-Pushes auf Sicherungsbranches.

## UX 06 „Verständlichkeit“ (Praxistest iPhone)
Nur `prototype/` (cockpit.js/.css, build.py, Tests); Rechen-/Empfehlungslogik und Produktion 2.27.0 unverändert, keine Produktivfreigabe.

### Änderungen
1. **Kartensymbole:** „?“ (Betriebsstatus unbekannt) nicht mehr dauerhaft an Marken; erklärt in „Mehr → Kartensymbole“ (Preismarke, Empfehlung, Gruppe, Tesla-T, Belegung) und im Detail unter „Belegung (keine Echtzeitdaten)“. Empfehlungsnummer als eigenes Abzeichen vor dem Preis; Gruppen zeigen nur die Anzahl.
2. **Unverbindliche Preise (Tesla/Kilowatt Index):** Zeile „Quelle · Datenstand · letzte Preisänderung · gültig bis / Gültigkeitsende nicht angegeben“ plus Hinweis „Aktualisierung ausgesetzt – Preis kann abweichen“; keine Aufwertung (amber).
3. **Liste:** Rollenetikett (Günstigste, Schnellste, Ohne App …) statt eingekreister Rangnummer.
4. **Namen:** Betreiber + Straße; Verwaltungsort der Gesellschaft (z. B. „ALDI SE & Co. KG Adelsdorf“) wird durch den Ort der Adresse ersetzt → „ALDI Oberasbach · Kurt-Schumacher-Straße 2“. Originalbetreiber bleibt im Detail („Betreiber laut Quelle“).
5. **„Gewerbegebiet Rothenburger Straße“:** Bereichsname nie Stationsname; im Detail als „Standort/Bereich (OpenStreetMap)“ mit Adresse (z. B. Kaufland Rothenburger Str. 70, Oberasbach; ENBW Rothenburger Str. 26, Zirndorf).
6. **Zugang/Belegung/Zahlung** als getrennt beschriftete Angaben neben dem Preisqualitäts-Chip; „Zugang – Grundlage“ im Detail.
7. **Vorteilszeilen** an Alternativen („N min kürzere Ladezeit für X € mehr“, „x km näher …“); Differenzen aus den angezeigten, gerundeten Beträgen (vorher z. B. −0,30 statt sichtbar −0,29).
8. Ticketleiste, feste Navigation, Lichtnaht, Glas unverändert.

### Fachliche Datenbefunde (nicht geändert)
- **Comfortcharge GmbH, Hansastr. 1, 90441 Nürnberg:** nur AFIR-Register (zwei Register-IDs, gleiche Koordinaten, zu einer Station zusammengeführt; 4×DC 200 kW), **kein OSM-Objekt** → öffentlicher Zugang ohne unabhängige Gegenprobe. Die App sagt das jetzt im Detail offen.
- Gewerbegebiet-Bereichsnamen werden von OSM mehreren Stationen gemeinsam zugewiesen (mehrdeutig).
- Verwaltungssitz im Betreibernamen (ALDI) weicht vom Standort ab.

### Offene Entscheidungen
- TEVI/„Kundenparkplatz“ (Firewall-Regel `conflict`) weiterhin ohne Entscheidung.
- Soll die Namensregel (Ort aus Adresse statt Verwaltungsort) auch in 2.x übernommen werden?
- Gerätecheck OSM-Kacheln (403) und UX 06 auf echtem iPhone/Tesla steht aus (bisher nur Emulation).

### Tests
Unit 187/187; ux01–ux04, proto30 und neu `tests/ux06-e2e.mjs` grün (Emulation). Testadresse unverändert (siehe oben).

## UX 07 „Datensicherheit“ (Einstellungen, Suchradius, TEVI)
Nur `prototype/` (profile30.js neu, cockpit.js/.css, deploy_test.py, build.py) + Tests. Kern, Produktion 2.27.0, Premium-Gestaltung unverändert; keine Produktivfreigabe.

### Priorität 1 – Einstellungsverlust: Befund und Ursachen (reproduziert gegen die Testadresse)
- **Nicht** reproduzierbar: Verlust durch Neuladen, Service-Worker-/Cache-Update oder erneutes Öffnen – `cc3t.*` bleibt erhalten (ux07-e2e: Update-Simulation und Neustart des Browsers mit demselben Profil).
- **Ursache 1 (wahrscheinlichste Praxisursache):** Der Prototyp nutzt bewusst einen eigenen Speicher (`cc3t.*`, getrennt von `cc2.*` der Produktion). Beim ersten Öffnen ist er leer → Fahrzeug, Karten, Verträge, eigene Preise, Filter und Schlüssel „fehlen“. Zusätzlich speichern Safari-Tab und Home-Bildschirm-App auf dem iPhone getrennt (und iOS kann Website-Daten ohne Nutzung löschen).
- **Ursache 2 (echter Fehler, behoben):** Der unveränderte Kern (`loadSettings`) kennt nur bekannte Felder; beim ersten Speichern gingen unbekannte Felder (z. B. neue 3.0-Felder, Marken) verloren. Reproduziert: Testfeld `futureField` weg nach einer Suche.
- **Behebung:** Schutzhülle um `localStorage.setItem` (nur Testadresse): `cc3t.settings` behält unbekannte Felder; `cc2.*` wird nie geschrieben/gelöscht; Rückfall-Sicherung (max. 5, ohne Dubletten) beim Öffnen und vor jeder Übernahme; „Mehr → Meine Daten im Prototyp“ mit Speicherstatus, Wiederherstellen.
- **Einmalige, bestätigte Übernahme** („Einstellungen aus der Produktion übernehmen“): liest `cc2.*` nur, Vorschau (Fahrzeug, Zahlungsprofile/Ladekarten, Energieverträge, eigene Preise, Filter, Ladeprotokoll), OCM-Schlüssel optional, „ersetzen“ nur auf Wunsch (bei unberührtem Standardprofil automatisch), sonst „nur Ergänzen“; Listen werden zusammengeführt, nichts gelöscht. Findet sich nichts (anderer Speicherbereich, z. B. Home-Bildschirm-App) → Hinweis auf Export/„Sicherung einspielen“.
- **Migration 3.0 vorbereitet:** Marke `p30 {schema, from}` in den Einstellungen; ältere Stufen (v1/v2) migriert der unveränderte Kern beim Laden (Test: Reserve 15 → 20 %, Verluste 0 → Standard, eigene Werte bleiben). Geschützte Benutzerbereiche (`cc2.u.<id>.*`) werden nicht gelesen.
- Tests: tests/profile30.test.mjs (8 Unit), tests/ux07-e2e.mjs (Übernahme, Produktion byte-identisch, Schutzhülle, Update-Simulation, Neustart, Wiederherstellen, Dialog 360 px).
- **Grenze (nicht prüfbar in Emulation):** Verhalten von iOS-Speicherbereinigung und Home-Bildschirm-App – Gerätecheck offen.

### Priorität 2 – Suchradius
Berechnung unverändert (Filter = Luftlinie `haversine ≤ Radius`; Straßenentfernung per OSRM nur für Nächste/Günstigste). Anzeige: Feld „Suchradius (km, Luftlinie)“ mit Erklärung; Entfernungen in Liste/Karten nennen immer „km Straße“ oder „km Luftlinie“ (je nach `roadKm`).

### Priorität 3 – TEVI getrennt geprüft (kein Eingriff in die Zugangsregel)
- **(A) Tarifprofil:** Vertrag „N-ERGIE-Stromkundentarif“ (0,42 €/kWh, Regel ^N-ERGIE ≤ 50 kW) wird korrekt zugeordnet, sobald er im Profil steht; ohne Vertrag nur Ad-hoc 0,52. Im Prototyp fehlte er wegen des getrennten Speichers → durch die Übernahme behoben (Test: Profil aus Produktion → 0,42).
- **(B) Zugang:** AFIR „öffentlich“ gegen OSM-Standortname „Kundenparkplatz Tevi“ = `conflict` → ausgeschlossen (auch mit Freigabe „Kundenparkplätze“). Unverändert; Test belegt: harte OSM-Einschränkung bleibt Konflikt, nur der Standortname ohne Kundenhinweis wäre `public`.
- **Offene Entscheidung (fachlich):** Soll ein reiner Standortname „Kundenparkplatz“ (ohne access-Tag an der Ladesäule) gegen „AFIR öffentlich“ als `restricted/customers` (sichtbar nur mit Freigabe, nicht empfohlen) zählen? Das wäre eine globale Regeländerung in `accessClass()` (keine Ortsregel) und nur mit Ihrer Freigabe.

### Offen
Gerätecheck iPhone (Speicher Safari vs. Home-Bildschirm, Übernahme, OSM-Kacheln 403) und Tesla HW3; TEVI-Regelentscheidung. Screenshots: prototype/screens/ux07-*.jpg.

## UX 08 „Speicher-Übernahme“ (nach Geräte-Praxistest: Einstellungen weiterhin leer)
Nur `prototype/` (profile30.js, cockpit.js/.css) + Tests. Kern, Produktion 2.27.0 und Gestaltung unverändert; **keine Produktivfreigabe bis zur Geräteabnahme**.

### Vergleich bisheriger Mechanismus ↔ Prototyp (Ursachenanalyse)
- Produktion: Einstellungen in `localStorage` (`cc2.settings/research/journal`) des Ursprungs `bunomito-cloud.github.io`; Update = neue Dateien/Service-Worker-Cache (`cc2-shell-vX`), **gleicher Speicherbereich, gleiche Schlüssel** → bleibt erhalten (sw.js löscht nur `cc2-shell*`-Caches). Code-Pfad (`loadSettings`/`saveSettings`) ist im Prototyp identisch (gleicher Kern).
- Prototyp: **gleicher Ursprung, aber Präfix `cc3t.`** (bewusst, Produktionsschutz) und **eigener Service Worker/Scope** (`…/praxistest-…/`).
- Code-seitig **nicht reproduzierbar**: Neuladen, erneutes Öffnen, Service-Worker-/Cache-Wechsel, Migration v1/v2→v3 und Speichern verlieren nichts (ux07/ux08-e2e, Unit-Tests). Einzige echte Codelücke war UX 07 (unbekannte Felder), behoben.
- **Belegte Ursache der „leeren“ Einstellungen: getrennte Speicherbereiche.** iOS speichert Safari-Tab und Home-Bildschirm-App (und jede neu hinzugefügte Home-Bildschirm-App) getrennt. Die Produktivversion liegt vermutlich in der Home-Bildschirm-App, der Prototyp wurde im Safari-Tab (oder als neue Home-Bildschirm-App) geöffnet → `cc2.*` dort nicht sichtbar, `cc3t.*` leer. Der UX-07-Dialog sagte dann nur „nichts gefunden“. Ein Browser kann Speicherbereiche anderer Container **technisch nicht** lesen (kein Workaround ohne Nutzeraktion, kein Server-Sync erlaubt/gewollt).
- Zusätzliche Browsergrenze: Safari-Tab-Daten (localStorage/IndexedDB/Cache/Service Worker) kann iOS nach **7 Tagen ohne Nutzung** löschen (ITP); Home-Bildschirm-Apps sind ausgenommen. `navigator.storage.persist()` wird angefragt, Ergebnis in „Mehr → Meine Daten“ sichtbar (iOS gewährt es nicht verlässlich).

### Behebung
1. **Sichtbare Erststart-Karte** („Deine Einstellungen aus 2.27.0 fehlen noch“) im Entscheidungsbereich, solange das Profil unberührt ist und nie übernommen wurde; kein stilles Weiterarbeiten mit Standardprofil. „Später“ blendet aus; die Übernahme bleibt unter „Mehr“.
2. **Übernahme-Dialog, zwei Wege:** (a) gleicher Speicherbereich: Vorschau → Bestätigen (nur Lesen von `cc2.*`); (b) **anderer Speicherbereich (Normalfall iPhone):** Anleitung „Produktivversion → Einstellungen → Sicherung → Daten exportieren“ → Prototyp: „Aus Zwischenablage einfügen“ / Datei wählen / Textfeld. Format = bestehende 2.27-Sicherung („ChargeCompare 2.0“), geprüft mit verständlichen Fehlern. Optionales Feld für den OCM-Schlüssel (Sicherungen enthalten ihn nie).
3. Dialog erklärt, in welchem Speicherbereich der Prototyp gerade läuft; „Mehr → Meine Daten“: Speicherbereich, erster Start hier, Öffnungen, dauerhafter Speicher (macht einen neuen/geleerten Speicherbereich auf dem Gerät sofort erkennbar), „Meine Einstellungen sichern“.
4. Weiter aktiv: Schutzhülle (unbekannte Felder bleiben, `cc2.*` nie geschrieben), Rückfall-Sicherungen, keine stille Rücksetzung, kein Überschreiben (ersetzen nur auf Wunsch/bei unberührtem Standardprofil).
5. **Update-Garantie:** Präfix `cc3t.` ist festgeschrieben (Test `Präfix-Vertrag`); die Testadresse (Slug) darf wechseln, der Speicher hängt am Ursprung, nicht am Pfad. **Migration 3.0:** Ersetzt 3.0 später die Produktionsadresse, nutzt es dort `cc2.*` im selben Container → keine Übernahme nötig; die Marke `p30` ist vorbereitet.
6. Bedienhinweis Home-Bildschirm: Wer den Prototyp als Home-Bildschirm-App nutzt, sollte dieselbe App dauerhaft verwenden (neue Verknüpfung = neuer leerer Speicher) und dort einmal übernehmen.

### Abnahme (Emulation; getrennte Browser-Kontexte bilden getrennte iOS-Speicherbereiche nach)
tests/ux08-e2e.mjs mit **echter Produktivversion**: Export über deren „Daten exportieren“ (Test-Kontext befüllt: Fahrzeug, 6 Karten, **N-ERGIE-Stromkundentarif `nergie: strom`**, eigener Preis, Ladeprotokoll, Filter) → Prototyp in leerem Speicherbereich → Einfügen → Vorschau → Übernahme: alle Werte deckungsgleich; Suche „Oberasbach“ 6 km: **Empfehlungen, Kosten, Rangfolge und N-ERGIE 0,42 €/kWh identisch zu 2.27.0**; ebenso nach Neuladen, Browser-Neustart und simuliertem Versionsupdate (Service Worker + Caches verworfen); Produktivspeicher byte-identisch. Unit: 198/198 (Sicherungsformat, Round-Trip, Diagnose, Präfix-Vertrag, N-ERGIE-Vertrag im echten Format `contracts.nergie`).
**Nicht geprüft (nur Gerät):** reales iOS-Verhalten (Container-Trennung, 7-Tage-Löschung, persist()), Zwischenablage-Berechtigung („Einfügen“-Bestätigung) – Gerätecheck steht aus.

### Offen
Geräteabnahme iPhone (Ablauf: Produktivversion → „Daten exportieren“ → Prototyp → Karte „Einstellungen übernehmen“ → einfügen → Schlüssel optional → Übernehmen); TEVI-Regelentscheidung; Namensregel-Entscheidung (UX 06).

## UX 09 „Materialität“ (Vision 2030, Referenzbild `prototype/reference/vision-2030.jpg`)
Nutzerbestätigung vorab: iPhone-Profilübernahme (UX 08) und zweimaliges erneutes Öffnen erfolgreich. Nur Gestaltung: `prototype/tokens.css` (neue Material-Tokens), `prototype/cockpit.css` (Block „UX 09“), Beschriftung. **Keine** Änderung an Rechenlogik, Speicherstruktur, Tarifdaten oder Funktionen; keine Produktivfreigabe.
- **Material-Tokens** (Hell/Dunkel getrennt): `--glass-1/-2` (Verlaufsglas), `--edge-hi/-lo` + `--rim` (Lichtkante oben + Haarlinie), `--depth-1/-2` (Tiefe), `--glow-mint`. Alle Flächen nutzen nur diese Tokens.
- **Harmonie:** Suchkapsel (Radius 28, Glas, Lichtkante, mintfarbener Aktionsknopf mit Schein), Hauptinstrument (Radius 28, Glas + mintfarbener Lichtschein oben links), Entscheidungstickets (Radius 24, gleiche Glasfläche, Lichtkante, Seam unverändert), Navigation (Lichtkante, aktiver Reiter mit leuchtendem Symbol), Sheet (Verlauf, Lichtkante, Radius 30). Typografie: tabellarische Ziffern/engeres Tracking an Beträgen, ruhigere Eyebrows.
- **Karte ruhiger:** dunkle Kacheln Kontrast/Sättigung/Helligkeit gesenkt (`brightness .5 / contrast .98 / saturate .36`), Kartenhintergrund = Token (beseitigt helle Kachelnähte), gedämpfte Attribution (bleibt sichtbar), Cluster als Glas. Alle Marken, Preise, Cluster, Notizen unverändert (nur Optik).
- **Tesla/HW3:** Schiene 88 px, Panel `min(540px,40vw)`, Hauptinstrument Radius 32 / Betrag 84 px / Name 26 px, größere Dock-Tickets (Betrag 30 px), aktiver Schienen-Reiter als Pille; **kein** `backdrop-filter`, keine Schlagschatten, keine Animationen – Material nur über Verläufe und 1-px-Kanten.
- **Erhalten:** horizontale Alternativkarten, feste Navigation, Bedienkomfort (Zielgrößen), Lichtnaht, Erststart-/Übernahme-Dialog.
- **Abnahme (Emulation):** Unit 198/198; ux01–ux04, ux06–ux08, proto30 grün lokal und gegen die Testadresse (Produktions-Hashes unverändert). Perf (iPhone 13, 4× CPU, Nürnberg 15 km Alle): überlappende Paare 0, Marker-DOM Zoom 11/12 = 164/374, Zoom-Zyklus 4,7 s (UX 08: 5,3–5,6 s) – keine Verschlechterung.
- **Screenshots (Vorher | Nachher):** `prototype/screens/ux09-vorher-nachher-smartphone-dunkel.jpg`, `…-smartphone-hell.jpg`, `…-tesla.jpg`.
- **Offen:** Geräteabnahme der Optik auf iPhone und Tesla HW3 (Lesbarkeit im Fahrzeug bei Sonne, Rendering der Verläufe auf HW3).

## UX 10 „Fluid Sheet“ (Vision 2030; Rückmeldung: Einstellungen überstehen UX 09, Optik zu wenig, Sheet nicht komfortabel verschiebbar)
Nur Darstellung/Bedienung (`prototype/cockpit.js`, `cockpit.css`, `tokens.css`) + Tests. Rechenkern, Tarifdaten, Zugangskontrolle, Speicherstruktur und Produktion unverändert (Hashes geprüft); keine Produktivfreigabe.
- **Fluid Sheet (Smartphone):** drei klare Ansichten – **Karte** (`min`: nur Kopfzeile mit Betrag), **Empfehlung** (`peek`: Instrument + Hauptaktion, bei hohen Displays auch die Alternativtickets), **Details** (`full`). Die frühere Zwischenstufe „half“ entfällt. Ziehen mit der **ganzen Sheet-Fläche** (Touch-Ereignisse, nicht passiv) plus 40 px hoher, volle Breite Griff (Antippen = nächste Ansicht). **Achsenerkennung** (7 px): horizontal → Alternativkarten scrollen nativ; vertikal → Sheet; im Detail scrollt zuerst der Inhalt, erst am oberen Rand zieht Herunterwischen das Sheet. Fingerfolge ohne Übergang (`--off` je Bild, rAF), Gummiband an den Enden, Einrasten per Geschwindigkeit (Projektion 240 ms, Flick > 0,55 px/ms → nächste Ansicht), Übergang 280 ms weich. Body scrollt nur in `full` (kein Konflikt in `min`/`peek`). Sheet wird unten am Navigationsrand beschnitten (`clip-path`), nicht verdeckt.
- **Adaptive Suchkapsel:** nach der Suche kompakt (Kopfzeile Logo/Ort-Strecke eingeklappt, ≈ 50 px mehr Karte); Suchort, AC/DC/Alle, Energie und Filter bleiben sichtbar (Ziele ≥ 44 px). Fokus im Suchfeld erweitert, nach dem Bearbeiten wieder kompakt (350 ms). Strecke behält ihre eigene Verdichtung. Ort/Strecke-Umschalter und Versions-Badge sind in der Kompaktform über das Suchfeld erreichbar (Versionsangabe auch unter „Mehr“).
- **Materialität:** Navigation und Sheet **schweben** (Randabstand 10/8 px, Radius 28/30, Glas + Lichtkante + Tiefe, nur Tokens: `--sheet-glass`, `--nav-glass`, `--float`, `--rim`, `--glow-mint`); Lichtschein nur oben links im Sheet; Hauptinstrument ohne zweite Kartenfläche (Seam-Linie statt Karte-in-Karte); Tickets bleiben horizontal, Glas-Verlauf + Lichtkante.
- **Entscheidungsinstrument:** Reihenfolge Instrument → Alternativtickets → „Warum diese Station?“; Hauptaktion 52 px; „N von M vergleichbar“ nur in der Detailansicht; Informationen unverändert vorhanden.
- **Tesla-Cockpit (eigenständig, HW3):** Instrument statt Karte-in-Karte (Betrag 96 px, Name 30 px, Kennzahlen 28 px, Hauptaktion 76 px, Navigation 84 px), kompakte Kapsel → gesamte Entscheidung (inkl. Aktion) ohne Scrollen (Aktion endet bei 610 von 800 px); große Tickets (≥ 300 px) am Kartenrand, Dock ≤ 40 %; helleres Grau für Tageslicht; **kein** `backdrop-filter`, keine Schlagschatten, kein Sheet-Übergang.
- **Abnahme (Emulation):** Gesten als echte Touch-Ereignisse (CDP) in `tests/ux10-e2e.mjs` (25 Prüfungen): Fingerfolge ±4 px, Einrasten, drei Ansichten, Scroll-vs.-Zieh-Konflikt, horizontale Karten, Navigation fest, Kapsel kompakt/erweitert, Tesla-Größen/HW3. Layoutregression: ux01–ux04, ux06–ux08, proto30 grün lokal und auf der Testadresse; Unit 198/198; Profilerhalt (ux07/ux08, N-ERGIE 0,42 €/kWh) unverändert grün. Anpassungen an Tests: Versionsmuster `UX (0[2-9]|10)`, Touch-Ziele in der Kompaktkapsel 44 px.
- **Performance:** Ziehen unter 4× CPU-Drosselung: 329 Bilder, p50 16,7 ms, p95 33,3 ms, max 33,4 ms; Karten-Perf (Nürnberg 15 km Alle): überlappende Paare 0, Marker-DOM 164/374, Zoom-Zyklus 4,7 s (unverändert).
- **Screenshots (UX 09 | UX 10):** `prototype/screens/ux10-vorher-nachher-smartphone-dunkel.jpg` (links UX 09, Mitte UX 10 Empfehlung, rechts UX 10 Details), `…-smartphone-hell.jpg`, `…-tesla.jpg`.
- **Nur auf dem Gerät prüfbar / offen:** Haptik und Geschwindigkeit der Gesten auf dem echten iPhone (Safari-Tab vs. Home-Bildschirm-App, iOS-Rubberband), Blur-Leistung (Sheet/Navigation) auf älteren iPhones, Rendering und Lesbarkeit auf Tesla HW3 bei Tageslicht. Falls Blur auf einem Gerät ruckelt: `--sheet-glass`-Blur in `.ccx[data-form=phone] .ccx-sheet` entfernen (opaker Verlauf bleibt).

## Optionaler Cockpit-Wechsel (18.12.2026)
Nutzerfreigabe: vorhandene Standard- und Tesla-Links sollen den Test des neuen Cockpits ohne neuen Favoriten ermöglichen. Commit `f17bf41` ändert ausschließlich `prototype/deploy_test.py`: nach erfolgreichem Erstellen der Testadresse werden die beiden ausgelieferten 2.27-HTML-Einstiegsseiten um den freiwilligen Link „Neues Cockpit 3.0 testen (Testversion)“ ergänzt, Tesla mit `?ui=tesla`. Keine automatische Umleitung oder Speicherung eines Modus; der Link im Test unter Mehr → Version führt zurück auf die jeweilige stabile Seite. Testadresse ist damit öffentlich verlinkt, weiterhin getrennte Speicher/Service Worker und noindex. Diese ausdrückliche Freigabe ersetzt die frühere Vorgabe „nicht verlinkt“. Python-Syntax und isolierter Link-/Fehlertest bestanden; echte Geräteprüfung offen. Der Pages-Lauf wurde angestoßen; vor Live-Bestätigung Deploy-Ergebnis prüfen. Kein 3.0-Produktivrelease. Die frühere, parallele UX-09.1-PR #1 geschlossen (ohne Merge), da UX 10 bereits veröffentlicht; Arbeitsbranch bleibt erhalten.

### UX 10 – Ergänzung aus Groks Designreview (konsolidiert in derselben Stufe, keine eigene Runde)
Bewertung bezog sich auf UX 05; Bereits Vorhandenes (Lichtnaht, Faden, Marker-Grammatik, Tickets) nicht neu entwickelt, sondern verbunden.
- **Entscheidungs-Halo (statisch):** `data-hq` am Wurzelelement (Qualitätsklasse der gewählten Station) steuert `--halo` (Mint gesichert · Bernstein nicht gesichert · Grau veraltet/unbekannt). Einheit aus gewählter Marke (Ring + weicher Außenring, ohne Blur), Lichtnaht des Instruments (zusätzlicher Saum), Routenfaden (Farbe/Strichstil je Klasse, jetzt auch grau für veraltet/unbekannt) und **Fadenende** (neuer statischer Ring, Rahmenstil wie Lichtnaht). Der frühere einmalige Puls an der gewählten Marke (`ccx-pulse`) ist **entfernt** – keine Animation an Marken.
- **Markersystem:** Sprache ohne Doppelbelegung: Füllfarbe = Preisstufe; Rand = Preisqualität (durchgezogen/doppelt/gestrichelt/gepunktet); **Empfehlungsrolle = dunkle Marke mit heller Umrandung und heller Nummer** (`--rec-ring` hell/dunkel statt Bernstein); Bernstein bleibt ausschließlich „nicht gesichert“. Cluster unverändert ohne Preis (Test: 0 Preisbeschriftungen).
- **Preisqualität als Instrument:** vier Stufen = Statusklasse der Preisangabe (bestätigt/eigener Wert 4, unverbindlich/Obergrenze 2, veraltet 1, unbekannt 0) + Klartext + Tooltip „kein Prozentwert“ – **keine erfundenen Vertrauenswerte**; erklärt in „Mehr → Kartensymbole“. Kontrast Hellmodus ≥ 4,5:1 geprüft (ux03).
- **Auswahl immer sichtbar:** gewählte Station wird nach Suche/Einrasten über dem Sheet und unter der Kapsel gehalten (`revealSelected`, minimale Kartenverschiebung); Kartenausschnitt wird nach dem Verdichten der Kapsel neu angepasst.
- **Tesla-Instrumentenblock:** Kosten | Zeit | Preisqualität (Stufen + Klartext) in einem Block; Alternativen klar nachgeordnet (Ticket-Betrag 26 px vs. 92 px, kleinere Chips, Dock ≤ 40 %); keine Filter/Animation/Schatten.
- **Tests:** `tests/ux10-e2e.mjs` um Halo, Markersystem, Qualitätsinstrument, Sichtbarkeit der Auswahl und Tesla-Instrumentenblock erweitert (jetzt 33 Prüfungen). Alle e2e-Suiten grün lokal und auf der Testadresse; Unit 198/198; Ziehen 4× CPU: p50 16,7 / p95 33,4 ms; Karten-Perf unverändert.
- **Hinweis Integration:** Auf `main` lag zwischenzeitlich der nutzerseitige Commit `f17bf41` (optionaler Link „Neues Cockpit 3.0 testen“ auf den ausgelieferten Einstiegsseiten, per `deploy_test.py`). Per Merge integriert (kein Überschreiben). Folge: Hashes von `index.html` und `tesla/` der Produktion weichen von der früheren Baseline ab – **ausschließlich** um diese eingefügte Linkzeile (geprüft: nach Entfernen der Zeile identisch zu 0464e60b… / 78aa4f46…); alle übrigen sieben Produktionsdateien unverändert. Der Link war vorher als „keine Verlinkung aus der Produktivversion“ ausgeschlossen; Entscheidung liegt beim Nutzer.
- **Screenshots (UX 10 vorher | nachher):** `prototype/screens/ux10b-vorher-nachher-halo-smartphone.jpg`, `…-tesla-instrument.jpg`, `…-smartphone-hell.jpg`.

## UX 12 – Journey Cockpit (ChatGPT, 19.12.2026)
- Basis main 1a554a69d698612fb49e2bb54a5bb990fe60d0f8 (UX 10b); separater Arbeitszweig `arbeit-ux12-journey`. Rechenkern, Tarife, Zugangsregeln, Produktions-Quellseiten und Speicherstruktur unverändert. Veröffentlichung ausschließlich auf der vorhandenen Praxistest-Adresse, keine 3.0-Produktivfreigabe.
- Smartphone: Graphit-/Glasmaterial, ruhigere Flächen, Preisqualitätsnaht; Reise-Peek auf maximal ca. 48 % der Viewporthöhe begrenzt, Details per Taste oder bestehender Wischgeste zugänglich. Tesla: eigenes Wide-Instrument ohne zusätzliche Filter/Glow/Animation; Ladeplan mit Gesamtbetrag, Zeit, SOC-Band, nächstem Stopp und allen weiteren Stopps. Tatsächliche Streckengeometrie und nummerierte Planstopps; kein erfundener Alternativweg. Stationsalternativen ausdrücklich Einzelvergleich, nicht neuer Ladeplan.
- Fehlender SOC, Fahrt ohne geplanten Ladestopp, unvollständiger/unerreichbarer Plan getrennt. Preisqualität aus dem Kern. Keine behauptete Tesla-API; bestehende Karten-/Teilen-Aktionen.
- Tests: lokale Node-Regressionssuite aus den vorhandenen 30 Unit-Testdateien plus UX12 (12 neue Tests inklusive isoliertem Rendering, insgesamt 196/196); Syntax und Python-Compile grün. Bestehende Routen-e2e-Assertions auf Reiseinstrument aktualisiert, hier mangels Chromium-Binary nicht ausgeführt. Echter iPhone-/HW3-Test, Kartenlayout und Gesten weiterhin offen. Bestehender Actions-Workflow prüft vor der Veröffentlichung; keine zusätzliche Automation.
- Offen Technik: echte alternative Routen und Grok-Zielübergabe nur mit nachgewiesenen Schnittstellen. TEVI-/Zugangsregel bleibt unverändert. Keine neuen Kosten, kein Cowork. Nutzerprofile bleiben lokal, kein privater Export eingecheckt.
