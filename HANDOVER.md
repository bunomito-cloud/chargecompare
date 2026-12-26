# HANDOVER – ChargeCompare

Nur der aktuelle Stand, höchstens 8 KB. Regeln: `CLAUDE.md`. Früheres steht wörtlich in `docs/verlauf/`; dort nur gezielt suchen.

## Stand (26.12.2026)
| Fassung | Wo | Stand |
|---|---|---|
| **Produktion 3.7.9** | `main`, https://bunomito-cloud.github.io/chargecompare/ und `tesla/` | vom Eigentümer am 26.12.2026 freigegeben; Speicher `cc2.` wie bisher |
| **Testversion 3.8.0** (Freigabe offen) | https://bunomito-cloud.github.io/chargecompare/techtest-470f809d0359/ (dazu `tesla/`, `cockpit/`, `cockpit/?ui=tesla`) | Commit siehe `TECH_COMMIT`, eigener Speicher `cc4t.` |
| **Entwicklung** | Branch `technik-3.0` | bis 3.7.9 in `main`; 3.8.0 nur als Testversion |

- **Rückweg auf 3.7.8:** Zweig `sicherung-3.7.8-vor-3.7.9` hält den Stand von `main` vor der Freigabe. Merge zurücknehmen (`git revert -m 1`) und Cachenamen in `app/sw.js` sowie `VERSION` erhöhen; Einstellungen bleiben lesbar. Ältere: `docs/verlauf/TECH_HANDOVER.md`.
- **Auslieferung:** `app/index.html` bleibt die Grundlage (Rechen- und Datenkern). `prototype/deploy_prod.py` erzeugt im letzten Schritt des Workflows daraus Startseite, `tesla/` und `cockpit/`. Bei jeder Version `VERSION` in `app/js/app.js` und den Cache in `app/sw.js` gemeinsam erhöhen.
- **Testversion erneuern:** `TECH_COMMIT` in `.github/workflows/pages.yml` ändern und `build.json` unter der Testadresse prüfen. Die alte Praxistest-Adresse zeigt dieselbe Fassung direkt (Skript deploy_link auf `main`). Rückweg der Testversion: `f803f9b55af4a826620656805a8ee401a1c41d52` (3.6.2).

## Aufbau des Reiseplaners
`app/js/app.js`: `buildRoute` (Netz) → `prepare` (Filter und Plan) → `finish` (Anzeige). Reine Logik ohne Oberfläche: `app/js/planner.js`, `app/js/tolls.js`, `app/js/routes.js`; eine Ansicht für alle Oberflächen: `app/js/tripview.js`. Fahrzeugdaten nur über `app/js/vehicle.js`. Die Testversion entsteht mit `prototype/deploy_tech.py`.

## Was man wissen muss
- **Reiseantritt, Wetter, Belegung, Hotels (3.7):** Abfahrt „Jetzt/Planen“ steht im Formular (`#dep`); „Jetzt“ wird bei jeder Berechnung neu gesetzt, eine geplante Zeit nie überschrieben. `app/js/weather.js` legt das Wetter als Zusatzenergie auf die Höhenkurve (`res.elev`), damit Plan, Belastungsprobe und Akkukurve dasselbe rechnen; Dienst: Open-Meteo, direkt aus dem Browser, höchstens 3 s Wartezeit. Hotelstandorte ohne belegte Zugangszeit empfiehlt `gateOf` nicht. Regeln: `docs/REGELN.md`.
- **Belegung und Störungen (3.7.9):** `app/js/live.js` und `queueLive()` in `app.js`, Quelle MobiData BW, Zuordnung nur über die amtliche Kennung. Nur aktuelle Störungen schließen aus, ältere sind ein Hinweis.
- **Zugang nach Standortart (3.8.0):** `siteType()` in `tariff.js`; „nur Kunden/Besucher“ bei Betrieben erscheint nie. Merkmale aus `pipeline/build_access.py`, Niederlande aus `app/data/access/ndw.json`. Die untere Fläche bewegen nur `glide()` und `place()` in `cockpit.js`.
- **Darstellung (3.6.2):** Farbe nur für Aktion, eigene Wahl und Warnung; Normalzustände als Text. Regeln gesammelt am Ende von `prototype/cockpit.css`. Vor optischen Änderungen `tests/inventar362-e2e.mjs` laufen lassen.
- **Wünsche und Favoriten (3.6):** Bewertung nur in `app/js/wish.js`, Anzeige in `app/js/wishui.js`. Gewichte wirken nie auf Preise. Zugangszeiten (`gateOf`) stehen getrennt von den Öffnungszeiten der Umgebung; belegt geschlossen heißt: keine Empfehlung, kein Reisestopp. Regeln: `docs/REGELN.md`.
- **Zugangsnachweis (3.5):** `access.js` hängt `st.reg` aus dem Ladesäulenregister an, `accessClass()` entscheidet. Stand der Daten steht in `app/data/access/meta.json`; monatlich erneuern mit `pipeline/build_access.py`. Neue Stationen erscheinen erst nach Erneuerung, außer bei durchgehend registrierten Ladenetzen.
- **Preiszustände (3.5):** `priceState()` in `core.js`: aktuell bestätigt, zuletzt bekannt, veraltet, widersprüchlich, unbekannt. Gespeicherte Tesla-Preise fallen nicht mehr nach 60 Tagen heraus, sie werden vorsichtiger gerechnet und gekennzeichnet (bis 365 Tage).
- **Ladeprofil vor Ort (3.5):** `placeProfile()` und `recommend()`: beste Wahl nach Profil innerhalb der Komfortgrenze, günstigste Option bleibt als Alternative.
- **Ladeprofile (3.4.7):** `effMode()` in `planner.js`; ohne eigene Wahl ab 300 km „Reisekomfort“. Gewichte in `comfortCost()` (`core.js`) wirken nur auf die Auswahl; Unbekanntes ist neutral. Auswahl seit 3.4.8 im Streckenformular und über dem Ergebnis (`#ccxProfile` in `prototype/cockpit.js`), Quelle bleibt `#optMode`.
- **Umwege (3.4.8):** immer ab `exactRoute()` mit Fahrtrichtung messen, nie ab dem vereinfachten Verlauf (Gegenfahrbahn). Fehlen Supercharger wegen einer Einstellung, nennt `superchargerHint()` Grund und Abhilfe.
- **Übernahme (3.4.7):** `adoptSettings` übernimmt einmal je Gerät feldweise (`adopted.voll`); nichts wird gelöscht. Safari, Home-Bildschirm-Symbol und Tesla haben getrennte Speicher, dort hilft nur Export/Import.
- **Standort (3.4.1):** WebKit merkt sich eine Ablehnung, bis die Seite neu geladen wird. `app/js/geo.js` fragt danach über `app/geo.html` neu, höchstens einmal je Antippen.
- **Standort (3.4.4):** Außerhalb von Safari verlängert jede Abfrage eine bestehende iOS-Sperre um 24 Stunden. Deshalb nach einer Ablehnung nie ungefragt abfragen (Ausnahme ab 3.7.1: in Safari einmal je Rückkehr, wenn die Website erlaubt ist, `retryOnReturn`); der Ersatzweg ist „Auf Karte wählen“.
- **Standort, iPhone lehnt sofort ab (3.7.3):** Ursprung offen: 3.4.0 rief genauso ab wie 2.7 und wurde trotzdem abgelehnt. Plausibel ist eine iOS-Sperre für diese Domain, unbewiesen. Eigene Verschärfung ab 3.4.1 (Rahmen, Abfrage nach dem Laden) ist entfernt: antippen → sofort `getCurrentPosition` im Hauptdokument; nach einer Ablehnung `standort.html`. Nie wieder Rahmen, automatisches Nachfragen oder pauschale Einstellungshinweise.
- **Vor dem Setzen von `TECH_COMMIT`** prüfen, dass der Commit auf GitHub liegt.
- **Eigener Speicher der Testversion** (`cc4t.`): Werte werden beim ersten Start einmalig aus `cc3t.` oder `cc2.` übernommen, nur lesend. Eigene Werte der Testversion gewinnen immer.
- **Pflichtangaben** vor der Berechnung am Feld melden. Akkustand gilt 3 Stunden als „jetzt“.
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
| Tesla-Preise automatisch erneuern | Erlaubnis des Kilowatt-Index-Betreibers |
| Tesla-Schnittstelle (`TESLA-API.md`, nichts eingerichtet) | Entscheidung über Kosten und Zugang |
| Kundenparkplätze, deren Standortname allein eine Beschränkung andeutet | fachliche Entscheidung |
| Belegung in Deutschland (Mobilithek) und Österreich (E-Control): kostenlos, aber Registrierung nötig | Entscheidung des Eigentümers |
| Antwort des echten Wetterdienstes auf dem Gerät | Praxistest 3.7 |
| Verkehrslage, Belegung ohne gemeldete Daten, Standverbrauch am Ziel | nicht vorgesehen, in der App gekennzeichnet |
