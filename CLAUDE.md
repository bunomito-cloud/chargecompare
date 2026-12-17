# ChargeCompare – Arbeitsregeln für Claude

## Ressourceneffizienz (ab 2.14, verbindlich)
- Maximaler praktischer Fortschritt je Nutzungskontingent.
- Nur relevante Dateien und Codeabschnitte einlesen (grep/sed statt ganzer Dateien).
- Vorhandene Ergebnisse, Daten (tests/artifacts, ABNAHME-*.md) und Tests wiederverwenden.
- Recherche nur bei konkreten Wissenslücken.
- Automatisierte Rechentests (node --test) vor wiederholten Browserläufen; Routendaten zwischenspeichern.
- Keine unnötigen Agenten, Rohdatenausgaben, Screenshots oder Zwischenberichte.
- Keine spekulativen Erweiterungen außerhalb des Auftrags.
- Keine GOAL-, Stop-Hook- oder Abschlussschleifen.
- Qualitätsanforderungen und notwendige Prüfungen bleiben verbindlich.
- Bei knappem Kontingent stabilen Zwischenstand sichern (Branch arbeit-*) und kompakte Übergabe in UEBERGABE.md schreiben.

## Dauerhafte Projektregeln (aus früheren Aufträgen)
- Keine erfundenen Daten; Annahmen kennzeichnen; unbekannte/veraltete Angaben nie als gesichert darstellen.
- Keine Branches löschen, keine Git-Historie umschreiben, keine Änderung der Repository-Sichtbarkeit ohne Freigabe.
- Keine kostenpflichtigen Dienste, Registrierungen oder Vertragsabschlüsse; Cloudflare und zentralen OCM-Zugang nicht aktivieren.
- Kilowatt-Index-Abruf bleibt bis zur Freigabe des Rechteinhabers gesperrt (KWI_FETCH: paused).
- API-Schlüssel und Zugangsdaten nie in Repository, Protokolle oder Exporte; Tests nutzen den OCM-Platzhalter 'proxy-injected'.
- Öffentliche App (GitHub Pages) und Adresse erhalten; Abschaltung nur nach ausdrücklicher Freigabe (PUBLIC_APP).
- Emulation und echte Geräteprüfung immer getrennt ausweisen.
- Regressionstests: tests/*.test.mjs (CI), Tesla-T: tests/tesla213.test.mjs + tests/teslaT-e2e.mjs.

## Arbeitsteilung (ab 2.17)
- ChatGPT: externe Quellen- und Tarifrecherche, fachliche Gegenprüfung, strategische Bewertung, Auftragsdefinition.
- Claude: Architektur, technische Umsetzung, Datenintegration, Fehleranalyse, Qualitätssicherung, Tests, Veröffentlichung.
- Bereitgestellte Quellen gezielt verifizieren (Abruf über GitHub-Runner, Zweig eu-probe); erledigte Recherchen/Analysen wiederverwenden.
- Eigene Recherche nur bei konkreten Lücken oder begründeten Zweifeln; keine umfangreichen ergebnislosen Suchen – stattdessen Rechercheauftrag in NEXT.md.
- Vorhandene Skripte/Messdaten nutzen, maschinenlesbare Auswertungen bevorzugen, unabhängige Prüfungen parallelisieren.
- Regressionsprüfung Preisabdeckung: tests/coverage-europe.mjs + tests/artifacts/coverage-reference.json (siehe COVERAGE.md).

## Hauptschwerpunkt (ab 2.20, dauerhaft)
- Priorität 1: Nutzung im Tesla-Fahrzeugbrowser (Tesla-Modus `…/chargecompare/tesla/`, Referenz Model 3 SR LFP, HW3, EZ 05/2021) mit möglicher Sprachbedienung durch Grok. ChargeCompare bleibt die anbieterübergreifende Berechnungs- und Entscheidungsgrundlage; Grok ist nur Bedienoberfläche.
- Tesla-Modus = dieselbe App (gleiche Rechenlogik), erzeugt aus app/index.html durch `pipeline/make_tesla_page.py` (CI prüft Gleichstand). Nie eine parallele, vereinfachte Preislogik bauen.
- Entscheidungsrelevante Ergebnisse immer auch als normaler HTML-Text (app/js/summary.js, Abschnitt #summary); keine nur grafischen Aussagen; während Berechnung und nach Fehlern keine alten Ergebnisse.
- Keine externen KI-APIs, keine Tesla-Zugangsdaten/Fahrzeugzugriffe, keine Grok-App voraussetzen; Touch-Bedienung bleibt vollständig.
- Emulation, technische Kompatibilität und im Fahrzeug nachgewiesene Funktionen stets getrennt ausweisen (TESLA.md).
- Geografie: Deutschland, dann Nachbarländer; Venedig bleibt Abnahmestrecke; internationale Tarifrecherche nachrangig.

## OLYMP FinanceCompare – fester Zugangslink (ab FinanceCompare 0.1.1, dauerhaft)
- Fester privater Zugangslink: https://claude.ai/artifact/WHYqxBY9LkZYPfCm3wUkMD (Artefakt-Slug ed288bc7-aed2-4cdd-820d-6ed2edb1bcf8, Titel ohne Versionsnummer: „OLYMP FinanceCompare – private Vorschau“).
- Jede freigegebene Version wird in genau dieses private Artefakt übertragen; URL bleibt dauerhaft gleich.
- Keine zusätzlichen Versionslinks bzw. neuen Artefakte für Versionen anlegen.
- Versionsnummer eindeutig innerhalb der Anwendung anzeigen (Kopfzeile, `<title>`).
- Frühere Entwicklungsstände über Git und geprüfte Sicherungen erhalten (zusätzlich Versionsverlauf des Artefakts).
- Ausschließlich privater Besitzerzugriff; keine öffentliche Veröffentlichung, keine Freigabe an Dritte.
- Das zweite Artefakt „OLYMP FinanceCompare 0.1.1 – private Vorschau“ (https://claude.ai/artifact/CVehFqqqDLoEc8naRQg7z4) bleibt bis auf Weiteres unverändert.
- Hinweis: Ein FinanceCompare-Repository liegt in dieser Umgebung nicht vor; die Regel ist deshalb hier dokumentiert.

## Globale Datenqualitäts-Firewall (ab 2.26, dauerhaft, alle Länder/Quellen/Suchmodi/Oberflächen)
Grundsatz: Lieber weniger verlässliche Ergebnisse als viele irreführende Ergebnisse. Datenqualität vor Datenmenge.
- Nur nachweislich öffentlich nutzbare Ladepunkte erscheinen in Ergebnissen, Karte, Liste, Detail und Empfehlungen. Zentrale Regel: `accessClass()` + `accessShown()` (app/js/tariff.js), einmal angewendet in `candidate()` (app/js/app.js) – nie an anderer Stelle neu entscheiden.
- Ausgeschlossen: privat, Firmen-, Mitarbeiter-, Flotten-, Genehmigungs-/Lieferverkehr-Lader, ungeklärter Zugang (keine Angabe), widersprüchliche Angaben. Eine AFIR-/Register-Meldung allein übersteuert keine widersprüchliche Zugangsinformation (Klasse `conflict` = ausgeschlossen).
- Kundenparkplätze (Supermarkt, Hotel …) nur mit Einstellung „Kundenparkplätze“, gekennzeichnet. Öffentliche kommunale Lader, Supermärkte, Parkhäuser und kleine Betreiber bleiben berücksichtigt: keine Betreiber-Whitelist/-Blacklist in der Zugangsregel.
- Verlässliche öffentliche Ad-hoc-Alternativen mit Kredit-/Debitkarte bleiben ausdrücklich Teil der Empfehlungen (Rolle „Fremdanbieter ohne App/Registrierung“).
- Preise: `priceSanity()` (app/js/core.js, Grenzen `PRICE_LIMITS`) prüft Einheit, Währung, Tarifbestandteile, Plausibilität; auffällige/ungeklärte Preise → Status UNBEKANNT (nie „bestätigt“, nie Entscheidungsgrundlage), Aktualität über `machineStatus` (VERALTET).
- Preisstatus und Zugang in Karte, Liste, Detail, Empfehlung konsistent: ausschließlich aus dem Ergebnis von `candidate()`/`offersFor()`.
- Regionale Praxisbefunde nur durch global wirksame Korrekturen beheben – keine lokalen Sonderregeln, keine adress-/ortsbezogenen Ausnahmen im Programmcode (Test tests/q226.test.mjs prüft das).
- Regressionstests: tests/q225.test.mjs, tests/q226.test.mjs (CI), tests/ac225-e2e.mjs (Live).
- 2.27 Nachträge: Zugangsprüfung wertet auch Betreiber-/Standortnamen aus (z. B. „Firmenladen“, Mitarbeiter, Fuhrpark); Gesamtpreis inkl. Zeit-/Startgebühr wird mit `effSanity()` geprüft (Grenze `PRICE_LIMITS.effMax`, Rohdaten-Befund 3,40*: Minutengebühr ab Minute 30 auf die ganze Ladedauer gerechnet) – auffällig = UNBEKANNT, nie bestätigt/empfohlen; „Zur Suche“/„Zur Karte“ (`data-jump`) in Ergebnisansicht, Tesla-Modus und Dialogen. Testvoraussetzung Ortsverzeichnis: `ensurePlaces()` in tests/e2e-lib.mjs (lädt den veröffentlichten Stand, nicht eingecheckt). Tests: tests/q227.test.mjs (CI), tests/ac227-e2e.mjs.
