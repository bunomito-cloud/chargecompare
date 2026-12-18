# HANDOVER – OLYMP ChargeCompare (Stand 2026-12-18)

Maßgeblich für Wiederaufnahme. Regeln: CLAUDE.md. (UEBERGABE.md ist ein veralteter Stand 2.14.)

## Zustand
- **Produktiv: 2.27.0** (main, unverändert seit Commit 6cd205c; Sicherung Branch `sicherung-2.27-stabil`, weitere `sicherung-2.17 … 2.26`). Live-Dateien (index, tesla, sw, app/core/data/tariff.js, styles, manifest) nach dem Praxistest-Deploy hashgleich zu vorher.
- **Designprototyp 3.0 „Cockpit“**: Branch `design-3.0` = main (Commit e2911ea). Dateien: `prototype/` (tokens.css, cockpit.css, cockpit.js, build.py, deploy_test.py, DESIGN.md, screens/). Reine Darstellungsebene über dem unveränderten 2.27-Kern. Noch **keine** Design- oder Produktivfreigabe.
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
