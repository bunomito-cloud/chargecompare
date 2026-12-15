# Übergabe 2.14 (Arbeitsstand, Branch arbeit-2.14)

Erledigt:
- Energiemodell (ENERGIE.md):
  - Ladekurve, AC/DC-Verluste, Ziel-/Mindest-SoC.
  - DP-Ladeplanung mit Stopp- und Risikobewertung, Umweggrenze.
  - Höhenprofil (AWS Terrain Tiles).
  - Hin-/Rückfahrt mit Zielort- und Heimnachladung; Energiebilanz in der App.
- Rechentests: tests/energy214.test.mjs.
- Routenabnahme-Skript tests/route214.mjs, Ergebnis tests/artifacts/route214.json.
- Kontrollfälle tests/kontroll214.mjs: reev 105 = 0,4501 € brutto (netto 0,378 €) → MwSt-Kennzeichnung für AFIR-Preise in DE.
- Graue Stationen ausblendbar; Preisabdeckung in %.
- CLAUDE.md mit Effizienzregeln.

Erledigt in 2.14.0 (Abnahme ABNAHME-2.14.md). Offen für Folgeversionen:
- Messung tests/coverage211.mjs (LABEL 2.14-kern-all) auswerten.
- ABNAHME-2.14.md schreiben.
- Version 2.14.0 setzen (app.js VERSION, sw.js Cache), main fast-forward, sicherung-2.14-stabil.
- Internationale Preisquellen (Priorität 3) in 2.14 nicht neu recherchiert; frühere Hindernisse siehe ABNAHME-2.9 bis 2.12.
