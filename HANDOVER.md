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

## Abnahmestand Prototyp
- `tests/proto30-e2e.mjs` (Referenz live 2.27.0 gegen Prototyp, 5 Szenarien inkl. Ladeplan, Tesla-Breitbild, 320/430 px, reduzierte Bewegung): lokal **ALLE OK**, auf der Testadresse live **ALLE OK** (2026-12-18; ein früher Fehlschlag kam nur vom Testskript – OCM-Platzhalter unter falschem Speicherschlüssel – behoben).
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
