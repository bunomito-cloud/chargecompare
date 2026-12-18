# OLYMP ChargeCompare – TECH 01 (19.12.2026)
Branch `technik-3.0`, Basis main UX 10: f9664ab87cded5f7e132c03d686efe7175615c4b.
Entwicklungsstand, KEINE Produktivfreigabe. Designzweig unangetastet.

## Ergebnis
- `app/js/summary.js`: Sprachausgabe übernimmt kanonische Hauptempfehlung (res.recs/cheap); preislich günstigere unverbindliche Alternative separat. Unsichere Filter/Zahlungswege, ausgeschlossene/unerreichbare/gestörte Stationen nicht als sichere Empfehlungen. Tabelle Hauptempfehlung zuerst, danach gekennzeichneter Einzelvergleich.
- Route: tatsächlicher Plan mit allen Stopps, individuellen kWh, SoC, Kosten, geschätzter Ladezeit; Abfahrt/Ankunft aus vorhandenem planMetrics-Zeitmodell, vorhandene Energiebilanz, kein Plan/kein Stopp/fehlender SoC klar getrennt. Keine neue Routing-/Tarif-/Ladekurvenberechnung.
- Maschinenlesbares internes Feld decision, Version 1 (Rolle, Preise, Quelle/Qualität, Koordinaten, Stopps, Reisezeiten); noch kein öffentlicher API-/MCP-Endpunkt.
- Navigation: gültige numerische Koordinaten nötig; kein Nullinsel-/NaN-Ziel. Fehlende Clipboard-API nicht als Kopiererfolg melden. Alte Prüfzahl/Run-Kennung bei Suche/Fehler entfernen; Diagnose-Toggle darf kein altes Ergebnis wieder anzeigen.
- Ladezeiten als Schätzung gekennzeichnet. Die generische Kurve / 65%-Annahme bleibt unverändert, bis SoC-Nutzung und Messdaten geklärt sind. Keine Änderung an Zugang, Tarifen, Rechenkern, Design oder CI-Workflow.

## Tests, tatsächlicher Nachweis
- Lokal über GitHub-Connector rekonstruierte relevante Quell-/Testdateien; Node 24.24: die 30 JS-Testdateien aus dem bestehenden Pages-Workflow einschließlich über q220 importierter neuer TECH-Tests **195/195 grün**. 11 neue Tests, gezielte Teilmenge 59/59. `python pipeline/make_tesla_page.py --check` grün; Syntaxprüfung app.js/summary.js grün.
- Kein Browser-/Fahrzeugtest, kein vollständiger Python-Datensatzbuild, keine Live-Regression. Bestehende CI wird bei branchseitigem Push nicht automatisch als Pages-Deployment ausgeführt.
- Geänderte Dateien: app/js/summary.js, app/js/app.js, tests/q220.test.mjs, tests/tech301.test.mjs. Kern core.js unverändert (Blob 4a7834d144a06cb7eeba8008e7388ac0ae6dab5a).

## Integration mit UX (offen)
- Kein Merge in main; Pages-Workflow publiziert bei Push nur main (vollständiges app-Verzeichnis). Ein Dispatch auf Technikbranch würde potenziell Produktivdateien ersetzen und wird nicht ausgeführt.
- Für echte Fahrzeug-Testadresse müssen Technikänderungen test-only in den bestehenden Prototyp-Build übernommen werden (nicht Produktiv-app überschreiben); mit UX-Verantwortlichem koordinieren. Beim Integrationsreview prototype/cockpit.js: shareData(f) kann bei ungültigen Koordinaten null zurückgeben, mapLinks(f) leere URLs; deren Aufrufer müssen in UX sauber deaktivieren. Die Sprach-/Itinerary-Daten bleiben ein separates reines Technikmodul.
- Aktueller bekannter UX-Praxistest: https://bunomito-cloud.github.io/chargecompare/praxistest-da2e5430a1a7/?ui=tesla (TECH 01 dort NICHT nachgewiesen/deployed).
- Fahrzeug-Diagnose separat: https://bunomito-cloud.github.io/chargecompare/tesla/?pruef=1; 50→30 kWh, Prüfzahl, Hauptstation, Zieladresse; nur geparkt. Kein Grok-MCP- oder Navigationsnachweis.
- Nächste Schritte: TECH-Test-only-Integration + Emulation; SoC/Ladezeitmodell validieren; echte Alternativroute erst mit vorhandenen Routingdaten und messbaren Kriterien; MCP nur nach Machbarkeitstest. Keine neuen Automationen/externen Kosten.
- Rückrollweg: kein Merge der Technikbranch; Änderungen gezielt revertieren, keine Branch-Löschung und keine Historienumschreibung.

- Review: https://github.com/bunomito-cloud/chargecompare/pull/2 (Draft, nicht mergen). Lokaler Browser-Smoke versucht, aber Chromium-Executable fehlt in der Umgebung; kein Browsernachweis erzielt.
