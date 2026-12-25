# HANDOVER – ChargeCompare

Nur der aktuelle Stand, höchstens 8 KB. Regeln: `CLAUDE.md`. Früheres steht wörtlich in `docs/verlauf/`; dort nur gezielt suchen.

## Stand (25.12.2026)
| Fassung | Wo | Stand |
|---|---|---|
| **Produktion 3.4.6** | `main`, https://bunomito-cloud.github.io/chargecompare/ und `tesla/` | vom Eigentümer am 25.12.2026 freigegeben; Reiseplaner-Oberfläche, Speicher `cc2.` wie bisher |
| **Testversion 3.6.1** | https://bunomito-cloud.github.io/chargecompare/techtest-470f809d0359/ (dazu `tesla/`, `cockpit/`, `cockpit/?ui=tesla`) | Favoriten, Wünsche (WC, Essen, Einkaufen), Zugangszeiten, Tarifzeitfenster; enthält Zugangsnachweis und Versionswächter (3.5); nicht für Produktion freigegeben, Commit siehe `TECH_COMMIT`, eigener Speicher `cc4t.` |
| **Entwicklung** | Branch `technik-3.0` | 3.4.7 bis 3.6.1 noch nicht in `main`; 3.4.6 (Produktion) empfiehlt weiter Firmenlader ohne Zugangsnachweis und hat Übernahmefehler und falsche Umwegmessung |

- **Rückweg auf 3.4.0:** Merge von 3.4.6 auf `main` zurücknehmen (`git revert -m 1`, Stand davor `dce27021`), Cachenamen in `app/sw.js` erhöhen.
- **Rückweg auf 2.27:** Zweig `sicherung-2.27-vor-3.4` hält den Stand von `main` vor der Umstellung. Merge auf `main` zurücknehmen (`git revert -m 1`), dabei den Namen des Service-Worker-Caches in `app/sw.js` erhöhen. 2.27 liest die Einstellungen von 3.4 weiter; zusätzlich liegt auf jedem Gerät der Stand vor dem Umstieg unter `cc2.vor34`.
- **Auslieferung:** `app/index.html` bleibt die Grundlage (Rechen- und Datenkern). `prototype/deploy_prod.py` erzeugt im letzten Schritt des Workflows daraus Startseite, `tesla/` und `cockpit/`. Bei jeder Version `VERSION` in `app/js/app.js` und den Cache in `app/sw.js` gemeinsam erhöhen.
- **Testversion erneuern:** `TECH_COMMIT` in `.github/workflows/pages.yml` ändern und `build.json` unter der Testadresse prüfen. Die alte Praxistest-Adresse zeigt dieselbe Fassung direkt (Skript deploy_link auf `main`). Rückweg der Testversion: `5c8469b05e1b44ae60e52c44e77f86cec36b16bc` (3.5.2).

## Aufbau des Reiseplaners
`app/js/app.js`: `buildRoute` (Netz) → `prepare` (Filter und Plan) → `finish` (Anzeige). Reine Logik ohne Oberfläche: `app/js/planner.js`, `app/js/tolls.js`, `app/js/routes.js`; eine Ansicht für alle Oberflächen: `app/js/tripview.js`. Fahrzeugdaten nur über `app/js/vehicle.js`. Die Testversion entsteht mit `prototype/deploy_tech.py`.

## Was man wissen muss
- **Wünsche und Favoriten (3.6):** Bewertung nur in `app/js/wish.js`, Anzeige in `app/js/wishui.js`. Gewichte wirken nur auf die Auswahl, nie auf Preise. Zugangszeiten (`gateOf`) stehen getrennt von den Öffnungszeiten der Umgebung; belegt geschlossen heißt: keine Empfehlung, kein Reisestopp. Regeln: `docs/REGELN.md`.
- **Zugangsnachweis (3.5):** `access.js` hängt `st.reg` aus dem Ladesäulenregister an, `accessClass()` entscheidet. Stand der Daten steht in `app/data/access/meta.json`; erneuern (monatlich sinnvoll) mit `pipeline/build_access.py`. Neue Stationen erscheinen erst nach Erneuerung, außer bei durchgehend registrierten Ladenetzen. Regeln: `docs/REGELN.md`.
- **Preiszustände (3.5):** `priceState()` in `core.js`: aktuell bestätigt, zuletzt bekannt, veraltet, widersprüchlich, unbekannt. Gespeicherte Tesla-Preise fallen nicht mehr nach 60 Tagen heraus, sie werden vorsichtiger gerechnet und gekennzeichnet (bis 365 Tage).
- **Ladeprofil vor Ort (3.5):** `placeProfile()` und `recommend()`: beste Wahl nach Profil innerhalb der Komfortgrenze, günstigste Option bleibt als Alternative.
- **Ladeprofile (3.4.7):** `effMode()` in `planner.js`; ohne eigene Wahl ab 300 km „Reisekomfort“. Gewichte in `comfortCost()` (`core.js`) wirken nur auf die Auswahl; Unbekanntes ist neutral. Auswahl seit 3.4.8 im Streckenformular und über dem Ergebnis (`#ccxProfile` in `prototype/cockpit.js`), Quelle bleibt `#optMode`.
- **Umwege (3.4.8):** immer ab `exactRoute()` mit Fahrtrichtung messen, nie ab dem vereinfachten Verlauf (Gegenfahrbahn). Fehlen Supercharger wegen einer Einstellung, nennt `superchargerHint()` Grund und Abhilfe. Technikverlauf, Abschnitt 3.4.8.
- **Übernahme (3.4.7):** `adoptSettings` übernimmt einmal je Gerät feldweise (`adopted.voll`); nichts wird gelöscht. Safari, Home-Bildschirm-Symbol und Tesla haben getrennte Speicher, dort hilft nur Export/Import.
- **Seit 3.4:** Bessere Straßenroute steht oben mit „Übernehmen“, Akkukurve und alle Stopps in einer Ansicht, Route wird bei festem Start und Ziel vorab geladen. Einzelheiten: `docs/verlauf/TECH_HANDOVER.md`, Abschnitt 3.4.
- **Standort (3.4.1):** WebKit merkt sich eine Ablehnung, bis die Seite neu geladen wird. `app/js/geo.js` fragt danach über `app/geo.html` neu, höchstens einmal je Antippen. Home-Bildschirm-App und Safari haben getrennte Freigaben. Einzelheiten: `docs/verlauf/TECH_HANDOVER.md`, Abschnitt 3.4.1; nächster Schritt nach erneuter Ablehnung: Abschnitt 3.4.2.
- **Standort (3.4.4):** Außerhalb von Safari verlängert jede Abfrage eine bestehende iOS-Sperre um 24 Stunden. Deshalb nach einer Ablehnung nie ungefragt abfragen; der Ersatzweg ist „Auf Karte wählen“. Abschnitt 3.4.4 im Technikverlauf.
- **Safari lehnt ohne Nachfrage ab (3.4.5):** Die iOS-Ortungsdienste entscheiden vor der Website-Einstellung. Dagegen hilft kein Code, nur der Schalter „Safari-Websites“ oder die Kartenwahl. Abschnitt 3.4.5.
- **Vor dem Setzen von `TECH_COMMIT`** prüfen, dass der Commit auf GitHub liegt.
- **Eigener Speicher der Testversion** (`cc4t.`): Werte werden beim ersten Start einmalig aus `cc3t.` oder `cc2.` übernommen, nur lesend. Eigene Werte der Testversion gewinnen immer.
- **Pflichtangaben** werden vor der Berechnung am Feld gemeldet. Ein Akkustand älter als 3 Stunden gilt nicht mehr als „jetzt“.
- **Mindestakku am Ladestopp 15 %.** Mit 10 % waren 32 von 36 nachgerechneten Fällen bei 12 % Mehrverbrauch riskant, mit 15 % keiner.
- **Zuerst der Hauptplan,** Vergleich und Karte danach. Die Berechnung lässt sich abbrechen.
- Routingdienste sind öffentliche Dienste ohne Zusage; der Ausweichdienst hat ein reserviertes Zeitbudget und höchstens eine Anfrage je Sekunde.
- Lokal bauen: `python3 prototype/build.py`; Server `cd app && python3 -m http.server 8765`.

## Preisdaten (seit 3.3)
- **Automatik auf `main` in `pages.yml`:** Niederlande, Schweiz, Südtirol und Kurse etwa stündlich; Frankreich, Qwello und Vertragstarife ab 5,5 Stunden Alter (Fälligkeitsprüfung `due.py`, nur auf `main`). Deutschland und Open Charge Map lädt die App bei Bedarf (`freshen()`).
- **Tesla-Fahrertarif ausgesetzt** (`KWI_FETCH: paused`, Stand 09.–11.12.2026): Der Kilowatt Index untersagt massenhaftes automatisches Kopieren. Die amtlichen Register melden nur den Preis für Fremdfahrzeuge; er dient als Änderungsmelder und nie als Fahrertarif.
- **Bei Ausfall** liefert die App die zuletzt geladenen Preise mit echtem Zeitstempel.
- GitHub schaltet geplante Läufe nach 60 Tagen ohne Aktivität ab; dann unter „Actions“ wieder einschalten.

## Offen
| Punkt | Wartet auf |
|---|---|
| Standortabfrage der Version 3.4.6 auf dem echten iPhone (Diagnosezeile) | Eigentümer |
| Produktionsfreigabe 3.6.1 (behebt die Empfehlung von Firmenladern) | Eigentümer |
| Praxisprüfung der Version 3.6.1 auf iPhone und im Tesla (nur im Stand) | Eigentümer, Ablauf in `TESLA.md` |
| Tesla-Preise automatisch erneuern | Erlaubnis des Kilowatt-Index-Betreibers |
| Tesla-Schnittstelle (`TESLA-API.md`, nichts eingerichtet) | Entscheidung über Kosten und Zugang |
| Kundenparkplätze, deren Standortname allein eine Beschränkung andeutet | fachliche Entscheidung |
| Verkehrslage, Belegung ohne gemeldete Daten, Standverbrauch am Ziel | nicht vorgesehen, in der App gekennzeichnet |
