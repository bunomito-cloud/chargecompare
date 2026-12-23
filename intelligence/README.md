# Übergabe ChargeCompare ↔ OLYMP Intelligence

`stand.json` ist der versionierte, maschinenlesbare Projektstand (Schema 1) für jede KI (ChatGPT, Claude). Er enthält keine persönlichen Daten und keine Inhalte aus dem privaten Intelligence-Repository; dieses Repository ist öffentlich.

## Was heute funktioniert (geprüft am 23.12.2026, Intelligence `af35f32`)
- Regelabruf dort: `node src/cli.mjs frage "<Frage>"` bzw. `themen`. Aktuell zwei Suchbegriffe zum Thema Korrekturschleifen; alles andere liefert nur die Themenliste.
- Regelübergabe zwischen KIs dort: `uebergabe` / `empfang` (braucht vollständigen Git-Verlauf).

## Was nicht funktioniert / manuell bleibt
- **Keine Schnittstelle für Projektwissen.** `empfang` akzeptiert nur Übergaben zu eigenen Regeln, nicht diese Datei.
- Übergabe an ChatGPT: Anwender gibt `stand.json` bzw. den GitHub-Link weiter.
- Übernahme nach Intelligence: nur mit Freigabe, als Datenpaket über den dortigen Auftragszyklus.

## Fortsetzen nach Unterbrechung
1. `stand.json`, dann `TECH_HANDOVER.md` (letzter Abschnitt) und `CLAUDE.md` lesen – keine neue Bestandsaufnahme.
2. `git log origin/technik-3.0` gegen `state.testedCommit` prüfen.
3. Vor Abschluss: Unit-Tests; `main` nur für freigegebene Pin-Änderungen.

`stand.json` bei jedem freigegebenen Stand mitaktualisieren.
