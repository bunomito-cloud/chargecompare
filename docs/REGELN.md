# Regeln für einzelne Aufgaben

Verbindlich wie `CLAUDE.md`, aber nur bei der genannten Aufgabe nötig. Wortlaut unverändert übernommen (bisherige Fassung: `docs/verlauf/CLAUDE_bis_2026-12-24.md`).

## Globale Datenqualitäts-Firewall (ab 2.26, dauerhaft, alle Länder/Quellen/Suchmodi/Oberflächen)
Grundsatz: Lieber weniger verlässliche Ergebnisse als viele irreführende Ergebnisse. Datenqualität vor Datenmenge.
- Nur nachweislich öffentlich nutzbare Ladepunkte erscheinen in Ergebnissen, Karte, Liste, Detail und Empfehlungen. Zentrale Regel: `accessClass()` + `accessShown()` (app/js/tariff.js), einmal angewendet in `candidate()` (app/js/app.js) – nie an anderer Stelle neu entscheiden.
- Ausgeschlossen: privat, Firmen-, Mitarbeiter-, Flotten-, Genehmigungs-/Lieferverkehr-Lader, ungeklärter Zugang (keine Angabe), widersprüchliche Angaben. Eine AFIR-/Register-Meldung allein übersteuert keine widersprüchliche Zugangsinformation (Klasse `conflict` = ausgeschlossen).
- **Zugangsnachweis (ab 3.5, verbindlich):** Preis und Zugang strikt trennen; ein bestätigter Preis belegt keinen öffentlichen Zugang. Auch eine Eintragung bei Google Maps, OpenStreetMap, Open Charge Map oder im AFIR-Feed ist kein Nachweis. In Deutschland zählt das Ladesäulenregister der Bundesnetzagentur (`app/js/access.js`, Daten aus `pipeline/build_access.py`): Beleg ist ein passender Eintrag mit „Keine Beschränkung“ oder einem Betreiber, der nach seiner Art öffentlich lädt (Ladenetz, Versorger, Kommune, Parkraum), oder ein durchgehend registriertes Ladenetz. Ein Eintrag ohne Zugangsangabe bei anderen Betreibern (Werk, Institut, Autohaus) reicht nicht. „Nur Kunden/Besucher“ = bedingt; Ausnahme: Schnelllader an amtlich benannten Rastanlagen (gemeint sind Reisende). Ausgeblendete Standorte stehen nur in der aufklappbaren Liste mit Grund, ohne Preis und Rang. Kein Beleg, Widerspruch oder Registerausfall = ausblenden, in Karte, Liste, Vergleich, Alternativen und Route.
- Registrierte, nachweislich öffentliche Firmenlader werden nicht benachteiligt. Nicht belegt heißt nicht „privat“: nie behaupten, eine Station sei nur für Mitarbeiter, wenn das nicht belegt ist.
- **Fremder Betreiber am selben Standort (ab 3.7.6):** Dass ein Betreiber anderswo öffentlich ist, belegt für einen Standort ohne eigene Zugangsangabe nichts, sobald dort eine andere Firma als Betreiber gemeldet ist (Register-Merkmal `SELF`). Dann zählt nur „Keine Beschränkung“ für genau diesen Standort. Ladenetze, Versorger, Rastanlagen und eigene Einträge des Betreibers bleiben unberührt.
- **Umweg und Komfort in der Ortssuche (ab 3.7.6):** Jede Empfehlung wird mit `siteBurden()` bewertet (Kosten, Ladezeit, Umwegfahrt mit dem persönlichen Zeitwert, in jedem Profil). Keine feste Entfernungsgrenze. Zusatzempfehlungen wie der Komfortstopp unterliegen denselben Sperren wie die Hauptempfehlung und dürfen höchstens das Gewicht der aktivierten Wünsche mehr kosten (`comfortWorth()`).
- **Ladedauer (ab 3.7.8):** Ortssuche, Liste und Reiseplan rechnen mit derselben Ladekurve (`chargeMinutes()`, ohne bekannten Ankunftsstand über `siteMinutes()`). Nie wieder eine pauschale Durchschnittsleistung; Zeitpreise hängen an dieser Dauer.
- **Gelöschtes bleibt gelöscht (ab 3.7.8):** Der Abgleich mit dem Testzugang stellt in der Produktion Entferntes nie wieder her, auch nicht über „Werte aus dem Testzugang übernehmen“. Löschungen vermerkt `saveSettings()` in `cc2.entfernt`. Ohne Beleg wird einmal gefragt (`askTest()`), nie still ergänzt.
- **Preiszeitpunkt (ab 3.7.8):** Es gilt immer der Preis zur geschätzten Ankunft, in Ortssuche und Reiseplan.
- **Zu alter Fahrertarif in der Ortssuche (ab 3.7.8):** Der Supercharger bleibt außerhalb der Rangfolge, wird aber mit Preis und Datum genannt (`placeSuperchargerHint()`). Ein höchstens 24 Stunden alter, selbst abgelesener Preis nimmt an der Rangfolge teil (`freshOwn()`), heißt weiter „eigene Ablesung“ und nie „bestätigt“.
- **Vergleichsmenge ≠ ladbare Energie:** Die Menge wählt der Anwender frei; sie wird nie überschrieben und sperrt keine Station. Liegt sie über der nutzbaren Kapazität, zeigt die App beides.
- **„Nur Kunden/Besucher“ nach Standortart (ab 3.8.0):** `siteType()` entscheidet anhand von Betreiber-, Standort- und Registerangaben (nie anhand einer Betreiberliste). Handel, Hotel, Gastronomie, Parkhaus = Kundenparkplatz, erscheint nur mit der Einstellung „Kundenparkplätze“. Betrieb, Werk, Büro oder keine belegte Standortart = `company`: nie anzeigen, empfehlen oder einplanen, auch nicht mit dieser Einstellung.
- **Widersprüche beim selben Betreiber (ab 3.8.0):** Meldet ein Betreiber am selben Standort oder an mehreren Standorten Ladepunkte derselben Stromart mal als „Keine Beschränkung“, mal als „nur Kunden/Besucher“, gilt die strengere Angabe (`MIX`, `mixed`). Ausgenommen sind Ladenetze, Versorger, Parkraum und Rastanlagen.
- **Nur Lkw (ab 3.8.0):** ausblenden, wenn Betreiber oder Bezeichnung den Pkw ausschließen. Betreibernamen stehen nur in der Datenaufbereitung (`TRUCKOP`, mit Quelle), nie in der App-Regel.
- **Niederlande und Schweiz (ab 3.8.0):** `publish` ist kein Zugangsnachweis. Angaben im selben Eintrag gehen vor: Kundenbeschränkung, private Auffahrt, Privat- oder Personalbezeichnung (`limit()` in `pipeline/build_nl.py`, Feld `ac`; bis der Datenstand es enthält: `app/data/access/ndw.json`, nur Prüfkürzel, nie Namen).
- Kundenparkplätze (Supermarkt, Hotel …) nur mit Einstellung „Kundenparkplätze“, gekennzeichnet. Öffentliche kommunale Lader, Supermärkte, Parkhäuser und kleine Betreiber bleiben berücksichtigt: keine Betreiber-Whitelist/-Blacklist in der Zugangsregel.
- Verlässliche öffentliche Ad-hoc-Alternativen mit Kredit-/Debitkarte bleiben ausdrücklich Teil der Empfehlungen (Rolle „Fremdanbieter ohne App/Registrierung“).
- Preise: `priceSanity()` (app/js/core.js, Grenzen `PRICE_LIMITS`) prüft Einheit, Währung, Tarifbestandteile, Plausibilität; auffällige/ungeklärte Preise → Status UNBEKANNT (nie „bestätigt“, nie Entscheidungsgrundlage), Aktualität über `machineStatus` (VERALTET).
- Preisstatus und Zugang in Karte, Liste, Detail, Empfehlung konsistent: ausschließlich aus dem Ergebnis von `candidate()`/`offersFor()`.
- Regionale Praxisbefunde nur durch global wirksame Korrekturen beheben – keine lokalen Sonderregeln, keine adress-/ortsbezogenen Ausnahmen im Programmcode (Test tests/q226.test.mjs prüft das).
- Regressionstests: tests/q225.test.mjs, tests/q226.test.mjs (CI), tests/zugang350.test.mjs (CI), tests/zugang350-e2e.mjs, tests/ac225-e2e.mjs (Live).
- 2.27 Nachträge: Zugangsprüfung wertet auch Betreiber-/Standortnamen aus (z. B. „Firmenladen“, Mitarbeiter, Fuhrpark); Gesamtpreis inkl. Zeit-/Startgebühr wird mit `effSanity()` geprüft (Grenze `PRICE_LIMITS.effMax`, Rohdaten-Befund 3,40*: Minutengebühr ab Minute 30 auf die ganze Ladedauer gerechnet) – auffällig = UNBEKANNT, nie bestätigt/empfohlen; „Zur Suche“/„Zur Karte“ (`data-jump`) in Ergebnisansicht, Tesla-Modus und Dialogen. Testvoraussetzung Ortsverzeichnis: `ensurePlaces()` in tests/e2e-lib.mjs (lädt den veröffentlichten Stand, nicht eingecheckt). Tests: tests/q227.test.mjs (CI), tests/ac227-e2e.mjs.

## Wünsche, Favoriten, Zugangszeiten (ab 3.6)
- Reihenfolge, nicht verhandelbar: Zugangsnachweis und Akkureserve, dann belegte Schließzeiten, erst danach Favoriten und Wünsche.
- **Zugangszeiten gelten je Standort**, nie je Kette. Quellen: Ladesäulenregister (Zeit der Ladeeinrichtung), Stationsmeldung, eigene Notiz des Anwenders; bei mehreren gilt die strengere. Ladenöffnungszeiten belegen keine gesperrte Zufahrt: außerhalb der Ladenzeiten heißt es „nicht belegt“. Ausnahme ab 3.8.0: Ist der Ladepunkt eines Markts ausdrücklich „nur für Kunden“, gelten die belegten Ladenzeiten auch dann, wenn das Register 24 Stunden nennt; sind sie unbekannt, steht das am Ergebnis. Ist die Parkdauer in OpenStreetMap kürzer als die Ladedauer, gilt die Zufahrt als ungewiss.
- **Ungewisse Zufahrt (ab 3.6.1) ist nie Platz 1 und kein geplanter Reisestopp**, solange es eine Option ohne diese Unsicherheit gibt, auch nicht als Favorit. Sonst steht „Zufahrt ungewiss“ an der Überschrift. Betrifft Feiertage ohne eigene Angabe und Händlerparkplätze außerhalb der Ladenzeiten, nicht das bloße „Zeiten nicht angegeben“. Täglich gleiche Zeiten gelten auch am Feiertag.
- WC: „eingetragen“ und „vermutet“ immer unterscheiden. Zur Sauberkeit gibt es keine Daten, nichts behaupten.
- Google-Bewertungen gibt es nur über eine kostenpflichtige Schnittstelle: „ohne Bewertung“ anzeigen, nur Eigenangaben des Anwenders auswerten („unter 4“ scheidet aus).
- Wünsche gewichten, sie filtern nicht; ausblenden nur mit `comfortStrict`. Mehrpreis gegenüber der günstigsten Option immer nennen.
- „Sparsam“ bleibt die günstigste Option, solange kein Favorit, Wunsch oder ungewisse Zufahrt dagegensteht.
- Tests: tests/komfort360.test.mjs (CI), tests/komfort360-e2e.mjs.

## Reiseplaner (ab 3.0, technik-3.0)
- Planung ausschließlich über `planRoute()` (app/js/planner.js) und `core.planStops`; Anzeige für alle Oberflächen aus `tripview.js`. Unbekannte Kosten sind `null`, nie 0. Gespeicherte Tesla-Preise und Rechenannahmen gelten nur in der Reiseplanung (Details docs/verlauf/TECH_HANDOVER.md, Abschnitt NEXT LEVEL).
- Projektstand für andere KIs: intelligence/stand.json (bei jedem freigegebenen Stand mitpflegen; keine persönlichen Daten, öffentliches Repository).

## Reiseantritt, Wetter, Belegung, Hotelstandorte (ab 3.7)
- Reiseantritt: ohne eigene Planung gilt immer die aktuelle Uhrzeit der Berechnung. Eine geplante Abfahrt gilt für Ankunft, Tarif, Zufahrt, Umgebung und Wetter und wird nie überschrieben. Ändert sie sich während der Berechnung, wird danach neu gerechnet; nie bleibt ein Ergebnis zur alten Zeit stehen.
- Wetter: Temperatur nur über `tempFactor`, Höhe nur über `elevEnergy`, Vorkonditionierung nur je Ladestopp; Wind und Fahrbahn kommen einmal dazu. Eigene Temperatur ersetzt die Vorhersage, eigener Wetterzuschlag ersetzt alles.
- Rückenwind nur halb gutschreiben. Ab dem 6. Tag kein Rückenwind und 2 °C kälter. Ohne Daten 3 % Reserve und sichtbare Kennzeichnung. Wetter darf die Route höchstens 3 s aufhalten.
- An den Wetterdienst gehen nur auf 0,1° gerundete Streckenpunkte, nie Start, Ziel oder Kennungen. Quelle nennen (CC BY 4.0). Nur nichtkommerziell kostenfrei.
- Belegung: Zahlen nur aus gemeldeten Echtzeitdaten und immer mit Uhrzeit. Liegt die Ankunft später, heißt es „jetzt … · Belegung bei Ankunft offen“ und sie zählt nicht in der Auswahl. Fehlende Daten heißen „unbekannt“, nie „frei“.
- Belegung und Störungen in Deutschland (ab 3.7.9, `app/js/live.js`): MobiData BW, offene Schnittstelle ohne Schlüssel, Datenlizenz Deutschland – Namensnennung 2.0 (Quelle nennen). Zuordnung nur über die amtliche Kennung derselben Betreibermeldung, nie über Nähe oder Namen. Höchstens 3 Abfragen gleichzeitig, je Antwort unter 500 Einträge, ohne Blättern, 4 min Zwischenspeicher, nach „zu viele Anfragen“ 2 min Pause. Abgefragt werden Stationspunkte und feste Gitterfelder, nie der eigene Standort, Start oder Ziel.
- Störungen (alle Quellen): Ausgeschlossen wird nur bei aktueller Meldung: Datenstand höchstens 90 min alt, Störung in den letzten 24 h gemeldet, alle passenden Ladepunkte betroffen, Ladebeginn innerhalb von 12 h. Ältere Störungsmeldungen sind ein Hinweis mit Datum („nicht aktuell bestätigt, möglicherweise wieder verfügbar“) und zählen in der Auswahl wie 5 € Risiko (`OUT_EUR`), nie als Ausschluss. Fehlt der Zustand, steht an der Empfehlung „Status unbekannt“.
- Der Zustand zählt nur für Abfahrten innerhalb der nächsten 12 Stunden. Meldung älter als 90 min: keine Belegung; Störung gilt bis 24 h. „Voll“ nur, wenn alle funktionsfähigen Ladepunkte gemeldet sind. Vollständig gestörte Stationen werden nie empfohlen oder eingeplant, bleiben aber mit Grund sichtbar. Ein gemeldeter Zustand ist nie ein Zugangsnachweis.
- Hotelstandort (Name, Fläche oder Betreiber nennt Hotel, Gasthof, Pension …): Empfehlung nur mit Zugangszeit aus amtlichem Register, Betreibermeldung oder eigener Notiz, die zur Ankunft passt. „Öffentlich“ laut Verzeichnis und OpenStreetMap-Zeiten genügen nicht. Ladezugang, Schranke, Hotelzugang und WC getrennt zeigen. Keine Liste einzelner Häuser oder Ketten.

## Hauptschwerpunkt (ab 2.20, dauerhaft)
- Priorität 1: Nutzung im Tesla-Fahrzeugbrowser (Tesla-Modus `…/chargecompare/tesla/`, Referenz Model 3 SR LFP, HW3, Baujahr 2021) mit möglicher Sprachbedienung durch Grok. ChargeCompare bleibt die anbieterübergreifende Berechnungs- und Entscheidungsgrundlage; Grok ist nur Bedienoberfläche.
- Tesla-Modus = dieselbe App (gleiche Rechenlogik), erzeugt aus app/index.html durch `pipeline/make_tesla_page.py` (CI prüft Gleichstand). Nie eine parallele, vereinfachte Preislogik bauen.
- Entscheidungsrelevante Ergebnisse immer auch als normaler HTML-Text (app/js/summary.js, Abschnitt #summary); keine nur grafischen Aussagen; während Berechnung und nach Fehlern keine alten Ergebnisse.
- Keine externen KI-APIs, keine Tesla-Zugangsdaten/Fahrzeugzugriffe, keine Grok-App voraussetzen; Touch-Bedienung bleibt vollständig.
- Emulation, technische Kompatibilität und im Fahrzeug nachgewiesene Funktionen stets getrennt ausweisen (TESLA.md).
- Geografie: Deutschland, dann Nachbarländer; Venedig bleibt Abnahmestrecke; internationale Tarifrecherche nachrangig.

## Arbeitsteilung (ab 2.17)
- ChatGPT: externe Quellen- und Tarifrecherche, fachliche Gegenprüfung, strategische Bewertung, Auftragsdefinition.
- Claude: Architektur, technische Umsetzung, Datenintegration, Fehleranalyse, Qualitätssicherung, Tests, Veröffentlichung.
- Bereitgestellte Quellen gezielt verifizieren (Abruf über GitHub-Runner, Zweig eu-probe); erledigte Recherchen/Analysen wiederverwenden.
- Eigene Recherche nur bei konkreten Lücken oder begründeten Zweifeln; keine umfangreichen ergebnislosen Suchen – stattdessen Rechercheauftrag in NEXT.md.
- Vorhandene Skripte/Messdaten nutzen, maschinenlesbare Auswertungen bevorzugen, unabhängige Prüfungen parallelisieren.
- Regressionsprüfung Preisabdeckung: tests/coverage-europe.mjs + tests/artifacts/coverage-reference.json (siehe COVERAGE.md).

## Tests
- Regressionstests: tests/*.test.mjs (CI), Tesla-T: tests/tesla213.test.mjs + tests/teslaT-e2e.mjs.
- Vor jeder Auslieferung zusätzlich den Übergang prüfen: alte Fassung offen, Server wechselt, Rückkehr und nächste Suche (tests/update351-e2e.mjs). Ein Browser mit leerem Speicher zeigt nicht, was auf einem benutzten Gerät ankommt.
