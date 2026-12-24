# HANDOVER – ChargeCompare

Nur der aktuelle Stand, höchstens 8 KB. Regeln: `CLAUDE.md`. Früheres steht wörtlich in `docs/verlauf/`; dort nur gezielt suchen.

## Stand (24.12.2026)
| Fassung | Wo | Stand |
|---|---|---|
| **Produktion 2.27.0** | `main`, https://bunomito-cloud.github.io/chargecompare/ | unverändert, Sicherung `sicherung-2.27-stabil` |
| **Testversion Reiseplaner 3.4** | https://bunomito-cloud.github.io/chargecompare/techtest-470f809d0359/ (dazu `tesla/`, `cockpit/`, `cockpit/?ui=tesla`) | Commit `45932491`, nicht freigegeben, nicht verlinkt, aber öffentlich erreichbar |
| **Entwicklung** | Branch `technik-3.0` | kein Merge nach `main` |

- **Testversion erneuern:** nur `TECH_COMMIT` in `.github/workflows/pages.yml` auf `main` ändern, nach Freigabe. Danach `build.json` unter der Testadresse prüfen. Die alte Praxistest-Adresse führt dorthin.
- **Rückweg:** `TECH_COMMIT` zurück auf `c680a91fef0a0d151238f3df2bf8f3a9e3e40d74` (3.3; davor `afae1cef991fbb5d546ba76d8b44876f2ba5a10d`, 3.2) oder Variable `TECH_TEST=off`.

## Aufbau des Reiseplaners
`app/js/app.js`: `buildRoute` (Netz) → `prepare` (Filter und Plan) → `finish` (Anzeige). Reine Logik ohne Oberfläche: `app/js/planner.js`, `app/js/tolls.js`, `app/js/routes.js`; eine Ansicht für alle Oberflächen: `app/js/tripview.js`. Fahrzeugdaten nur über `app/js/vehicle.js`. Die Testversion entsteht mit `prototype/deploy_tech.py`.

## Was man wissen muss
- **Seit 3.4:** Bessere Straßenroute steht oben mit „Übernehmen“, Akkukurve und alle Stopps in einer Ansicht, Route wird bei festem Start und Ziel vorab geladen. Einzelheiten: `docs/verlauf/TECH_HANDOVER.md`, Abschnitt 3.4.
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
- **Bei Ausfall** liefert die Testversion die zuletzt geladenen Preise mit echtem Zeitstempel.
- GitHub schaltet geplante Läufe nach 60 Tagen ohne Aktivität ab; dann unter „Actions“ wieder einschalten.

## Offen
| Punkt | Wartet auf |
|---|---|
| Abnahme der Testversion 3.4 auf iPhone und im Tesla (nur im Stand) | Eigentümer, Ablauf in `TESLA.md` |
| Übernahme von 3.x in die Produktion | ausdrückliche Freigabe |
| Tesla-Preise automatisch erneuern | Erlaubnis des Kilowatt-Index-Betreibers |
| Tesla-Schnittstelle (`TESLA-API.md`, nichts eingerichtet) | Entscheidung über Kosten und Zugang |
| Kundenparkplätze, deren Standortname allein eine Beschränkung andeutet | fachliche Entscheidung |
| Verkehrslage, Belegung ohne gemeldete Daten, Standverbrauch am Ziel | nicht vorgesehen, in der App gekennzeichnet |
