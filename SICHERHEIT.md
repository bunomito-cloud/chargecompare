# ChargeCompare – Sicherheit, Betrieb und Wiederherstellung

Stand: 12.12.2026. Ergebnis der Prüfung des öffentlichen Repositorys bunomito-cloud/chargecompare.

## 1. Prüfergebnis

| Bereich | Ergebnis |
|---|---|
| Zugangsdaten im Code und in der gesamten Git-Historie (alle Branches, 40 Commits) | keine gefunden: Suche nach GitHub-/AWS-/Google-/Slack-Tokens, privaten Schlüsseln und API-Schlüssel-Zuweisungen. Der OCM-Schlüssel des Nutzers war nie im Repository. Tests verwenden nur den Platzhalter `proxy-injected`. |
| Persönliche Daten | keine E-Mail-Adresse des Nutzers; alle Commits laufen unter „Claude &lt;noreply@anthropic.com&gt;“. In früheren Commits mit NL-Testdaten stehen Betreiber-Kontaktadressen aus den öffentlichen NDW-Daten; sie stammen aus offenen Daten, nicht vom Nutzer. |
| Abhängigkeiten | Datenpipeline nur mit Python-Standardbibliothek. Im Browser Leaflet 1.9.4 (aktuell) und Leaflet.markercluster (MIT), beide lokal mitgeliefert, kein externes CDN. |
| GitHub Actions | Rechte minimal (`contents: read`, `pages: write`, `id-token: write`). Keine Secrets in Verwendung. Keine Auswertung von Text aus Issues oder Pull Requests, daher keine Einschleusung über Workflow-Eingaben. **Neu:** Fremde Actions sind auf feste Commit-Kennungen gepinnt (Schutz gegen veränderte Tags). |
| Branch-Schutz | `main` ist nicht geschützt. Empfehlung: in den Repository-Einstellungen Force-Push und Löschen von `main` verbieten (Settings → Branches). Das kann nur der Inhaber einstellen. |
| Web-App | **Neu:** Eine Content-Security-Policy erlaubt Skripte nur von der eigenen Adresse und Verbindungen nur zu den benötigten Diensten. Links aus Fremddaten werden nur als `http(s)` übernommen, nie als `javascript:`. Alle Fremdtexte werden vor der Anzeige maskiert. |
| Speicherung im Browser | nur `localStorage` (keine IndexedDB, keine Cookies). Der Schlüssel wird nicht exportiert. Ursachen und Korrektur für den verlorenen Schlüssel stehen in `OCM-SCHLUESSEL.md`. |

## 2. Minifizierung und Kopierbarkeit

- **Neu:** Beim Veröffentlichen minifiziert die Action die Programmdateien mit esbuild (≈ 30 % kleiner, schwer lesbar) und setzt einen Urheberrechtshinweis in jede Datei. Der lesbare Quelltext bleibt im Repository.
- **Verbleibende Kopierbarkeit:** Code, der im Browser läuft, lässt sich immer herunterladen, formatieren und nachbauen. Minifizierung erschwert das nur. Schutz bieten rechtlich `LICENSE` (alle Rechte vorbehalten) und praktisch die Trennung von Quelltext und Bereitstellung (Abschnitt 3). Solange das Repository öffentlich ist, ist auch der lesbare Quelltext sichtbar; GitHub erlaubt dann Ansehen und Forken auf GitHub.
- Fremdlizenzen und Datenquellen stehen in `THIRD-PARTY-NOTICES.md`.
- **Offen:** Das Nutzungsrecht für die Tesla-Preise vom Kilowatt Index ist ungeklärt.

## 3. Konzept: privates Entwicklungsrepository, öffentliche Bereitstellung

Ziel: Quelltext, Tests, Datenpipelines und künftige Secrets (Mobilithek, zentraler OCM-Schlüssel) privat halten. Die App-Adresse `https://bunomito-cloud.github.io/chargecompare/` bleibt unverändert.

| Variante | Ablauf | Kosten | Bewertung |
|---|---|---|---|
| **A (empfohlen)** | Neues **privates** Repository (z. B. `chargecompare-dev`) mit dem kompletten Inhalt. Dessen Action baut, minifiziert und schiebt nur die fertige App mit einem Deploy-Schlüssel in das **öffentliche** Repository `chargecompare`, das weiter GitHub Pages ausliefert. Das öffentliche Repository enthält danach nur noch die veröffentlichte App. | 0 € – aber private Repositories haben im Free-Plan **2 000 Action-Minuten pro Monat**. Ein stündlicher Statuslauf braucht heute rund 1–2 abgerechnete Minuten; 24 × 30 Läufe liegen damit nahe an der Grenze. Lösung: Statuslauf alle 2 Stunden oder nur tagsüber (z. B. 6–22 Uhr). | Quelltext privat, Adresse gleich, keine Kosten |
| B | Pages direkt aus einem privaten Repository | GitHub Pro (ca. 4 US-$/Monat) | nur mit Freigabe (kostenpflichtig) |

Hinweis: Die bisherige Git-Historie im öffentlichen Repository bleibt sichtbar, solange sie nicht umgeschrieben oder das Repository neu angelegt wird. Beides geschieht nur mit ausdrücklicher Freigabe.

Schritte nach Freigabe (Variante A):
1. Der Inhaber legt das private Repository an.
2. Alle Branches werden dorthin übertragen.
3. Deploy-Schlüssel anlegen: der öffentliche Teil als „Deploy key“ mit Schreibrecht im öffentlichen Repository, der private Teil als Secret im privaten Repository.
4. Workflow umstellen und mit einem Testlauf prüfen.
5. Erst danach im öffentlichen Repository Quelltext und Workflow entfernen. Dafür ist eine gesonderte Freigabe nötig.

## 4. Sicherung und Wiederherstellung

- **Sicherung:** Der Branch `backup/2.3-20261212` auf GitHub enthält den vollständigen, geprüften Stand vor dieser Stabilisierung (2.3 inkl. Speicherkorrektur). Ein Tag ließ sich über die Entwicklungsumgebung nicht anlegen; der Branch erfüllt denselben Zweck.
- **Rückfall auf die Sicherung** (ohne Umschreiben der Historie):
  ```
  git fetch origin
  git checkout main
  git revert --no-edit 4fa5779..HEAD   # 4fa5779 = Stand der Sicherung   # Änderungen rückgängig, Historie bleibt
  git push origin main                                             # Action veröffentlicht automatisch
  ```
  Alternativ auf GitHub: den Branch `backup/2.3-20261212` öffnen → „Contribute“ → Pull Request nach `main` mit den Dateien des Sicherungsstands.
- **Daten:** Die NL-, Tesla- und Statusdaten werden bei jedem Lauf neu erzeugt; es gibt nichts, was gesichert werden müsste. Die persönlichen Einstellungen liegen nur auf dem Gerät. Sicherung dort über *Einstellungen → Sicherung* (ohne Schlüssel).
- **Fehlgeschlagene Veröffentlichung:** GitHub Pages behält den letzten erfolgreichen Stand. Ein fehlgeschlagener Lauf ändert die App nicht.

## 5. Datenrechte (Kurzfassung)

Siehe `THIRD-PARTY-NOTICES.md`.
- **Geklärt:** Leaflet, markercluster, OSM, NDW, Daten über Ladekrone/Mobilithek (offene Lizenzen), OCM (CC BY-SA 4.0 bzw. Lizenz des jeweiligen Datenanbieters), EZB-Kurse.
- **Ungeklärt:** Kilowatt Index (Tesla-Fahrertarife).

## 6. Sicherheits- und Datenschutzprüfung 2.7 (13.12.2026)

Geprüft: alle 10 öffentlichen Branches und 94 Stände der Git-Historie, Dokumentation, Prüfprotokolle und Testartefakte, veröffentlichte Dateien (`app/`), Workflows.

| Prüfpunkt | Ergebnis |
|---|---|
| Zugangsdaten (API-Schlüssel, Tokens, Passwörter, private Schlüssel, Zertifikate) in Historie, Branches, Artefakten | **keine gefunden**; Tests verwenden nur den Platzhalter `proxy-injected` |
| E-Mail-Adressen/Kontodaten des Nutzers in Inhalten oder Commits | **keine**; Commits ausschließlich als `Claude <noreply@anthropic.com>` bzw. `github-actions[bot]` |
| Commit-Nachrichten | enthalten einen Verweis auf die Claude-Sitzung (claude.ai-Link, nur mit Anmeldung des Kontoinhabers abrufbar) – kein Inhalt der Gespräche im Repository; Historie wird nicht umgeschrieben |
| Persönliche Fahrzeugvorgaben als Standard | Fahrzeugname mit Erstzulassungsmonat aus den Programmstandards entfernt (jetzt „Standardprofil (änderbar)“); technische Standardwerte (57,5 kWh, 170/11 kW) bleiben als allgemeine Vorgabe. Gespeicherte persönliche Einstellungen bleiben bei Updates unverändert. Die historischen Vergleichspreise (Fürth 0,29, Ladeverbund AC 0,42 €/kWh) sind öffentliche Stationspreise, keine privaten Daten. |
| Gesprächsinhalte/Anweisungen in Dokumenten | Abnahmeprotokolle beschreiben Anforderungen und Ergebnisse sachlich; keine Zugangsdaten, keine Kontaktdaten |
| Lokale Nutzerdaten (Einstellungen, OCM-Schlüssel, Recherchen, letzte Suche, Ladeprotokoll) | nur `localStorage` des Geräts; keine Übertragung an GitHub oder Dritte. Export ohne API-Schlüssel; Ladeprotokoll im Export als „PERSÖNLICHE VERLAUFSDATEN“ gekennzeichnet und abwählbar; Einzel- und Gesamtlöschung möglich |
| Standort (GPS) | nur auf Anforderung bzw. bei aktivierter Startoption; nicht gespeichert (auch nicht in der letzten Suche); für Stationssuche/Straßenentfernungen gehen auf ≈ 10 m gerundete Koordinaten an Open Charge Map und OSRM – wie bei jeder Ortssuche; keine Hintergrundortung |
| Schreibrechte über den App-Link | keine: GitHub Pages liefert nur statische Dateien; die App hat keinen Schreibzugang zu GitHub. Private Daten anderer Nutzer sind nicht abrufbar (je Gerät/Browser getrennt). Hinweis: Alle Pages-Seiten des Kontos teilen sich den Ursprung `bunomito-cloud.github.io` und damit den Gerätespeicher – dort nur eigene, vertrauenswürdige Seiten veröffentlichen. |
| GitHub-Berechtigungen | Repository öffentlich; Schreibrechte nur beim Eigentümer. `main` ist **nicht** branchgeschützt (siehe Empfehlung). Keine Workflows auf `pull_request` – Forks/fremde PRs lösen nichts aus. |
| GitHub Actions | minimale Rechte je Workflow (`pages.yml`: contents read, pages/id-token write; `poi.yml`: contents read, actions write); alle Fremd-Actions per Commit-SHA fixiert; keine Secrets in Verwendung |
| Abhängigkeiten | Browser: Leaflet + MarkerCluster lokal eingebunden (Lizenzen im Ordner `vendor/`); Pipeline: nur Python-Standardbibliothek + `osmium-tool`; Build: `esbuild` in fester Version |
| Content-Security-Policy | `script-src 'self'`, kein Inline-Skript, `object-src 'none'`, Verbindungen nur zu den benannten Datenquellen |

**Empfehlung (Handlung des Eigentümers, optional):** In den Repository-Einstellungen für `main` und `sicherung-*` eine Regel „Löschen und Force-Push verhindern“ anlegen (Settings › Rules › Rulesets). Das verhindert versehentliches Überschreiben der Historie, ohne die normale Veröffentlichung zu blockieren. Nicht automatisch gesetzt (Einstellungsänderung am Repository).

**Kopierbarkeit:** Der ausgelieferte Browsercode ist minifiziert, aber wie jede Web-App vollständig einsehbar und kopierbar; das öffentliche Repository enthält zusätzlich den lesbaren Quelltext. Ein Kopierschutz besteht nicht und wird nicht behauptet.
