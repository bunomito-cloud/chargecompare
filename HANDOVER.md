# HANDOVER – ChargeCompare

Nur der aktuelle Stand, höchstens 8 KB. Regeln: `CLAUDE.md`. Früheres steht wörtlich in `docs/verlauf/`; dort nur gezielt suchen.

## Stand (24.12.2026)
| Fassung | Wo | Stand |
|---|---|---|
| **Produktion 3.4.0** | `main`, https://bunomito-cloud.github.io/chargecompare/ und `tesla/` | vom Eigentümer am 24.12.2026 freigegeben; Reiseplaner-Oberfläche, Speicher `cc2.` wie bisher |
| **Testversion 3.4.5** | https://bunomito-cloud.github.io/chargecompare/techtest-470f809d0359/ (dazu `tesla/`, `cockpit/`, `cockpit/?ui=tesla`) | Standort ohne iOS-Freigabe, Commit siehe `TECH_COMMIT`, eigener Speicher `cc4t.` |
| **Entwicklung** | Branch `technik-3.0` | 3.4 in `main` zusammengeführt; 3.4.1 bis 3.4.5 noch nicht in der Produktion |

- **Rückweg der Produktion:** Zweig `sicherung-2.27-vor-3.4` hält den Stand von `main` vor der Umstellung. Merge auf `main` zurücknehmen (`git revert -m 1`), dabei den Namen des Service-Worker-Caches in `app/sw.js` erhöhen. 2.27 liest die Einstellungen von 3.4 weiter; zusätzlich liegt auf jedem Gerät der Stand vor dem Umstieg unter `cc2.vor34`.
- **Auslieferung:** `app/index.html` bleibt die Grundlage (Rechen- und Datenkern). `prototype/deploy_prod.py` erzeugt im letzten Schritt des Workflows daraus Startseite, `tesla/` und `cockpit/`. Bei jeder Version `VERSION` in `app/js/app.js` und den Cache in `app/sw.js` gemeinsam erhöhen.
- **Testversion erneuern:** `TECH_COMMIT` in `.github/workflows/pages.yml` ändern und `build.json` unter der Testadresse prüfen. Die alte Praxistest-Adresse zeigt dieselbe Fassung direkt (Skript deploy_link auf `main`). Rückweg der Testversion: `524e4d60abf5066650b215a578c17527e666896d` (3.4.4); davor `d8a6f91500b726dacc5cffb4d250a338d81a5aed` (3.4.3) mit dem Skript deploy_link aus `a148fa18`.

## Aufbau des Reiseplaners
`app/js/app.js`: `buildRoute` (Netz) → `prepare` (Filter und Plan) → `finish` (Anzeige). Reine Logik ohne Oberfläche: `app/js/planner.js`, `app/js/tolls.js`, `app/js/routes.js`; eine Ansicht für alle Oberflächen: `app/js/tripview.js`. Fahrzeugdaten nur über `app/js/vehicle.js`. Die Testversion entsteht mit `prototype/deploy_tech.py`.

## Was man wissen muss
- **Seit 3.4:** Bessere Straßenroute steht oben mit „Übernehmen“, Akkukurve und alle Stopps in einer Ansicht, Route wird bei festem Start und Ziel vorab geladen. Einzelheiten: `docs/verlauf/TECH_HANDOVER.md`, Abschnitt 3.4.
- **Standort (3.4.1):** WebKit merkt sich eine Ablehnung, bis die Seite neu geladen wird. `app/js/geo.js` fragt danach über `app/geo.html` neu, höchstens einmal je Antippen. Home-Bildschirm-App und Safari haben getrennte Freigaben. Einzelheiten: `docs/verlauf/TECH_HANDOVER.md`, Abschnitt 3.4.1; nächster Schritt nach erneuter Ablehnung: Abschnitt 3.4.2.
- **Standort (3.4.4):** Außerhalb von Safari verlängert jede Abfrage eine bestehende iOS-Sperre um 24 Stunden. Deshalb nach einer Ablehnung nie ungefragt abfragen; der Ersatzweg ist „Auf Karte wählen“. Abschnitt 3.4.4 im Technikverlauf.
- **Safari lehnt ohne Nachfrage ab (3.4.5):** Die iOS-Ortungsdienste entscheiden vor der Website-Einstellung. Dagegen hilft kein Code, nur der Schalter „Safari-Websites“ oder die Kartenwahl. Abschnitt 3.4.5.
- **Produktion 3.4.0 rechnet Mautbeträge in Fremdwährung falsch um** (Schweizer Vignette 37,00 statt 43,25 €); behoben ab 3.4.3.
- **Vor dem Setzen von `TECH_COMMIT`** prüfen, dass der Commit auf GitHub liegt.
- **Eigener Speicher der Testversion** (`cc4t.`): Werte werden beim ersten Start einmalig aus `cc3t.` oder `cc2.` übernommen, nur lesend. Eigene Werte der Testversion gewinnen immer.
- **Pflichtangaben** werden vor der Berechnung am Feld gemeldet. Ein Akkustand älter als 3 Stunden gilt nicht mehr als „jetzt“.
- **Mindestakku am Ladestopp 15 %.** Mit 10 % waren 32 von 36 nachgerechneten Fällen bei 12 % Mehrverbrauch riskant, mit 15 % keiner.
- **Zuerst der Hauptplan,** Vergleich und Karte danach. Die Berechnung lässt sich abbrechen.
- **Gespeicherte Tesla-Preise** gelten nur in der Reiseplanung und sind ab etwa 8.2.2027 älter als 60 Tage, dann fallen sie heraus.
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
| Standortabfrage der Testversion 3.4.5 auf dem echten iPhone, danach Freigabe für die Produktion | Eigentümer |
| Praxisprüfung der Version 3.4.0 auf iPhone und im Tesla (nur im Stand) | Eigentümer, Ablauf in `TESLA.md` |
| Tesla-Preise automatisch erneuern | Erlaubnis des Kilowatt-Index-Betreibers |
| Tesla-Schnittstelle (`TESLA-API.md`, nichts eingerichtet) | Entscheidung über Kosten und Zugang |
| Kundenparkplätze, deren Standortname allein eine Beschränkung andeutet | fachliche Entscheidung |
| Verkehrslage, Belegung ohne gemeldete Daten, Standverbrauch am Ziel | nicht vorgesehen, in der App gekennzeichnet |
