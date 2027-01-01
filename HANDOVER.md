# HANDOVER – ChargeCompare

Nur der aktuelle Stand, höchstens 8 KB. Regeln: `CLAUDE.md`. Früheres: `docs/verlauf/`, nur gezielt suchen.

## Stand (31.12.2026)
| Fassung | Wo | Stand |
|---|---|---|
| **Produktion 3.8.2** | `main`, https://bunomito-cloud.github.io/chargecompare/ und `tesla/` | vom Eigentümer am 30.12.2026 freigegeben; Speicher `cc2.` wie bisher |
| **Testversion 3.9.7** | https://bunomito-cloud.github.io/chargecompare/techtest-470f809d0359/ (dazu `tesla/`, `cockpit/`, `cockpit/?ui=tesla`) | Commit siehe `TECH_COMMIT`, eigener Speicher `cc4t.` |
| **Entwicklung** | Branch `technik-3.0` | 3.9.7, Freigabe für `main` offen |

- **Rückweg auf 3.8.1:** Zweig `sicherung-3.8.1-vor-3.8.2` hält den Stand von `main` vor der Freigabe. `git revert -m 1`, dann Cachenamen in `app/sw.js` und `VERSION` erhöhen; Einstellungen bleiben lesbar.
- **Auslieferung:** `app/index.html` bleibt die Grundlage (Rechen- und Datenkern). `prototype/deploy_prod.py` erzeugt im letzten Schritt des Workflows daraus Startseite, `tesla/` und `cockpit/`. Bei jeder Version `VERSION` in `app/js/app.js` und den Cache in `app/sw.js` gemeinsam erhöhen.
- **Testversion erneuern:** `TECH_COMMIT` in `.github/workflows/pages.yml` ändern und `build.json` unter der Testadresse prüfen. Die Praxistest-Adresse zeigt dieselbe Fassung (deploy_link auf `main`). Rückweg der Testversion: `6a8b539e4ce837a1c9050962cce6c0d5c42ea458` (3.9.2).
- **Datenlücken (3.9.0):** Jede Quelle hat in `data.js` ein Zeitbudget; Ausfälle stehen in `gaps`, `heal()` holt sie nach, `notices()` nennt jeden Ausblendgrund mit Zahl. Filterwechsel laufen über `research()`, auch während einer Suche. Pflichtszenarien: `tests/gate390-*`, `tests/gate391-*`; Versionswechsel: `tests/wechsel390-e2e.mjs`.
- **Länder ohne Register (3.9.1):** `app/js/osmnets.js` (öffentliche Ladenetze, nur Prüfkürzel) monatlich mit `pipeline/build_osmnets.mjs` erneuern. Tempo: `tests/tempo391-e2e.mjs` (allein), `ausfall392-e2e.mjs`.
- **Datenwacht:** `datenwacht.yml` wiederholt fehlgeschlagene OSM-Pakete und prüft täglich das Alter (`pipeline/datenalter.py`); `pipeline/bewahren.py` ersetzt gute Daten nie durch leere. **Qwello:** seit 30.12.2026 nichts Lesbares; neuer Leser wirkt erst auf `main`, bis dahin `lastQwello()` (alter Stand, gekennzeichnet). E-Control vorgemerkt.
- **Kartenmarken (3.9.3):** `declutter()` in `cockpit.js`, Test `tests/karte393-e2e.mjs`.

## Aufbau des Reiseplaners
`app/js/app.js`: `buildRoute` (Netz) → `prepare` (Filter und Plan) → `finish` (Anzeige). Reine Logik ohne Oberfläche: `app/js/planner.js`, `app/js/tolls.js`, `app/js/routes.js`; eine Ansicht für alle Oberflächen: `app/js/tripview.js`. Fahrzeugdaten nur über `app/js/vehicle.js`. Testversion: `prototype/deploy_tech.py`.

## Was man wissen muss (Fachregeln: `docs/REGELN.md`)
- **Reiseantritt, Wetter, Belegung, Hotels (3.7):** Abfahrt „Jetzt/Planen“ steht im Formular (`#dep`); „Jetzt“ wird bei jeder Berechnung neu gesetzt, eine geplante Zeit nie überschrieben. `app/js/weather.js` legt das Wetter als Zusatzenergie auf die Höhenkurve (`res.elev`), damit Plan, Belastungsprobe und Akkukurve dasselbe rechnen; Dienst: Open-Meteo, direkt aus dem Browser, höchstens 3 s Wartezeit. Hotelstandorte ohne belegte Zugangszeit empfiehlt `gateOf` nicht.
- **Belegung und Störungen (3.7.9):** `app/js/live.js` und `queueLive()` in `app.js`, Quelle MobiData BW, Zuordnung nur über die amtliche Kennung. Nur aktuelle Störungen schließen aus, ältere sind ein Hinweis.
- **Zugang nach Standortart (3.8.0):** `siteType()` in `tariff.js`; „nur Kunden/Besucher“ bei Betrieben erscheint nie. Merkmale aus `pipeline/build_access.py`, Niederlande aus `app/data/access/ndw.json`. Die untere Fläche bewegen nur `glide()` und `place()` in `cockpit.js`.
- **Darstellung (3.6.2):** Farbe nur für Aktion, eigene Wahl und Warnung; Normalzustände als Text. Regeln am Ende von `prototype/cockpit.css`. Vor optischen Änderungen `tests/inventar362-e2e.mjs` laufen lassen.
- **Wünsche und Favoriten (3.6):** Bewertung nur in `app/js/wish.js`, Anzeige in `app/js/wishui.js`. Gewichte wirken nie auf Preise. Zugangszeiten (`gateOf`) stehen getrennt von den Öffnungszeiten der Umgebung; belegt geschlossen heißt: keine Empfehlung, kein Reisestopp.
- **Zugangsnachweis (3.5):** `access.js` hängt `st.reg` aus dem Ladesäulenregister an, `accessClass()` entscheidet. Stand der Daten steht in `app/data/access/meta.json`; monatlich erneuern mit `pipeline/build_access.py`. Neue Stationen erscheinen erst danach, außer bei durchgehend registrierten Ladenetzen.
- **Preiszustände (3.5):** `priceState()` in `core.js`. Gespeicherte Tesla-Preise bleiben bis 365 Tage, vorsichtiger gerechnet und gekennzeichnet.
- **Ladeprofil vor Ort (3.5):** `placeProfile()` und `recommend()`: beste Wahl nach Profil innerhalb der Komfortgrenze, günstigste Option bleibt als Alternative.
- **Ladeprofile (3.4.7):** `effMode()` in `planner.js`; ohne eigene Wahl ab 300 km „Reisekomfort“. Gewichte in `comfortCost()` (`core.js`) wirken nur auf die Auswahl; Unbekanntes ist neutral. Auswahl seit 3.4.8 im Streckenformular und über dem Ergebnis (`#ccxProfile` in `prototype/cockpit.js`), Quelle bleibt `#optMode`.
- **Umwege (3.4.8):** immer ab `exactRoute()` mit Fahrtrichtung messen, nie ab dem vereinfachten Verlauf (Gegenfahrbahn). Fehlen Supercharger wegen einer Einstellung, nennt `superchargerHint()` Grund und Abhilfe.
- **Übernahme (3.4.7):** `adoptSettings` übernimmt einmal je Gerät feldweise (`adopted.voll`); nichts wird gelöscht. Safari, Home-Bildschirm-Symbol und Tesla haben getrennte Speicher, dort hilft nur Export/Import.
- **Standort (3.4.1/3.4.4):** Nach einer Ablehnung neu über `app/geo.html`, nie ungefragt abfragen (verlängert außerhalb Safari die iOS-Sperre; Ausnahme `retryOnReturn`), Ersatzweg „Auf Karte wählen“.
- **Standort, iPhone lehnt sofort ab (3.7.3):** Ursache unbewiesen, plausibel eine iOS-Sperre für diese Domain. Antippen → sofort `getCurrentPosition` im Hauptdokument; nach einer Ablehnung `standort.html`. Nie wieder Rahmen, automatisches Nachfragen oder pauschale Einstellungshinweise.
- **`TECH_COMMIT`** erst setzen, wenn der Commit auf GitHub liegt.
- **Eigener Speicher der Testversion** (`cc4t.`): beim ersten Start einmalig aus `cc3t.` oder `cc2.` übernommen, nur lesend. Eigene Werte gewinnen immer.
- **Pflichtangaben** am Feld melden. Akkustand gilt 3 Stunden als „jetzt“.
- **Mindestakku am Ladestopp 15 %** (mit 10 % waren 32 von 36 Fällen bei 12 % Mehrverbrauch riskant).
- **Zuerst der Hauptplan,** Vergleich und Karte danach. Abbruch jederzeit möglich.
- Routingdienste: ohne Zusage; Ausweichdienst mit Zeitbudget, höchstens eine Anfrage je Sekunde.
- Lokal: `python3 prototype/build.py`, dann `python3 -m http.server` in `app`.

## Preisdaten (seit 3.3)
- **Automatik auf `main` in `pages.yml`:** Niederlande, Schweiz, Südtirol und Kurse etwa stündlich; Frankreich, Qwello und Vertragstarife ab 5,5 Stunden Alter (Fälligkeitsprüfung `due.py`, nur auf `main`). Deutschland und Open Charge Map lädt die App bei Bedarf (`freshen()`).
- **Tesla-Fahrertarif ausgesetzt** (`KWI_FETCH: paused`, Stand 09.–11.12.2026): Der Kilowatt Index untersagt massenhaftes automatisches Kopieren. Die amtlichen Register melden nur den Preis für Fremdfahrzeuge; er dient als Änderungsmelder und nie als Fahrertarif.
- **Bei Ausfall** gelten die zuletzt geladenen Preise mit echtem Zeitstempel.
- GitHub stoppt geplante Läufe nach 60 Tagen ohne Aktivität; unter „Actions“ wieder einschalten.

## Offen
| Punkt | Wartet auf |
|---|---|
| Tesla-Preise automatisch erneuern | Erlaubnis des Kilowatt-Index-Betreibers |
| Tesla-Schnittstelle (`TESLA-API.md`, nichts eingerichtet) | Entscheidung über Kosten und Zugang |
| Kundenparkplätze, deren Standortname allein eine Beschränkung andeutet | fachliche Entscheidung |
| Belegung in Deutschland (Mobilithek) und Österreich (E-Control): kostenlos, aber Registrierung nötig | Entscheidung des Eigentümers |
| Verkehrslage, Belegung ohne gemeldete Daten, Standverbrauch am Ziel | nicht vorgesehen, in der App gekennzeichnet |
