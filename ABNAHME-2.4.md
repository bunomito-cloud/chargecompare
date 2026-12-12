# ChargeCompare 2.4 – Infrastruktur & Ladekomfort: Machbarkeit, Umsetzung, Abnahme

Stand: 12.12.2026. Adresse unverändert: https://bunomito-cloud.github.io/chargecompare/
Die Mobilithek-Belegung bleibt zurückgestellt (`STATUS-2.4.md`).

## Datenquelle und Machbarkeit (Geofabrik, echter Lauf)

Gewählt: **OpenStreetMap-Länderauszüge von Geofabrik**, wöchentlich in der GitHub Action zu kompakten Kacheln aufbereitet.

Gründe:
- Keine Registrierung, keine Kosten.
- Kein Live-Abfrageserver zur Laufzeit.
- Nominatim und Overpass werden für Infrastruktur nicht genutzt.

Geprüfte Alternativen:

| Alternative | Ergebnis |
|---|---|
| Overpass | Sperrt Cloud-Adressen und ist eine öffentliche Live-Abfrage. |
| Nominatim | Laut Nutzungsbedingungen nicht für systematische Abfragen. |
| AFIR-Daten (Ladekrone) | Enthalten keine Ausstattungsfelder. |
| AFIR-Rohdaten über Mobilithek | Zurückgestellt. |
| Tesla-Ausstattungsangaben | Nicht offen lizenziert. |

Echter Probelauf am 12.12.2026 auf einem GitHub-Runner (ubuntu-latest), OSM-Stand 11.12.2026 21:21 UTC:

| Land | Download | Objekte | Dauer (inkl. Download) |
|---|---|---|---|
| Deutschland | 4.901 MB | 527.125 | 196 s |
| Österreich | 818 MB | 74.114 | 443 s |
| Italien | 2.261 MB | 289.760 | 1.209 s |
| Niederlande | 1.416 MB | 74.900 | 523 s |
| **Gesamt** | 9,4 GB | 965.899 | **39:37 min**, max. 2,3 GB RAM |

Datenmenge und Optimierung:
- Probelauf: 10.110 Kacheln (0,1°), 113 MB, gepackt 31 MB.
- Nach der Optimierung: rund 87 MB, größte Kachel (München) 496 KB.
  - Flächen auf 12 Punkte und etwa 11 m Genauigkeit vereinfacht.
  - Bus-Wartehäuschen ausgelassen.
- Die App lädt nur Kacheln rund um Empfehlungen, geöffnete Stationen und – bei aktivem Filter – die Kandidaten. Die Kacheln bleiben im Gerätespeicher, bis ein neuer Datenstand erscheint.

GitHub-Grenzen:
- Pages-Seite ≤ 1 GB: eingehalten (ca. 90 MB Daten).
- Job ≤ 6 h: Aufbau ca. 40 min. Das Workflow-Zeitlimit ist auf 150 min erhöht.
- Actions-Cache ≤ 10 GB: Der Stand liegt im Cache (Schlüssel je Kalenderwoche). Stündliche Läufe nutzen nur den Cache.
- Schlägt ein Neuaufbau fehl, bleibt der letzte Stand veröffentlicht.

Lizenz (ODbL):
- Die Kacheln sind eine abgeleitete Datenbank unter ODbL. Sie liegen getrennt im Ordner `data/poi/` mit `LICENSE.txt`.
- Die Namensnennung steht in der App unter „Quellen & Datenstand“ und in `THIRD-PARTY-NOTICES.md`.
- Die App-Lizenz gilt nicht für diese Daten.

Wartung:
- Ein Workflow-Schritt plus `pipeline/build_poi.py`, `osmium-tool` aus den Ubuntu-Paketen.
- Anpassung nur nötig, wenn Geofabrik Dateinamen ändert oder sich OSM-Tags verschieben.
- Weitere Länder sind nur eine Liste. Ganz Europa (ca. 30 GB pro Woche) wird bewusst nicht geladen.

## Inhalt

Kategorien:
- Toiletten:
  - öffentliche Toiletten
  - Toiletten in Tankstellen, Gastronomie, Einkaufszentren, Raststätten und Rastplätzen, wenn in OSM ausdrücklich `toilets=yes` erfasst ist
  - Zugang, Gebühr, Barrierefreiheit und Wickeltisch, soweit angegeben
- Cafés und Bäckereien
- Restaurants, Imbisse und Raststätten
- Einkauf: Supermarkt, Lebensmittel, Kiosk, Drogerie, Kaufhaus, Einkaufszentrum, Tankstellen-Shop
- Grünflächen
- Wetterschutz: überdachter Ladeplatz, Parkhaus, Tiefgarage, Schutzhütte

Je Einrichtung werden angezeigt:
- Name, Art und Entfernung (Luftlinie und geschätzter Fußweg ≈ ×1,3)
- Öffnungszustand zur Ankunftszeit (Strecke: geschätzte Ankunft; Ort: Startzeit plus Fahrzeit)
- Fehlende Angaben stehen ausdrücklich als „ohne Namen“, „Öffnungszeiten unbekannt“, „Zugang unbekannt“ oder „Gebühr unbekannt“ da.
- Nicht auswertbare Öffnungszeiten erscheinen im Originaltext.
- Außerhalb von DE, AT, IT und NL heißt es „keine Daten für dieses Gebiet“, nicht „keine Einträge“.

Wo die Infrastruktur erscheint:
- Symbole in der Stationsliste.
- Infrastruktur-Zeile und vollständige Liste in den Empfehlungen.
- Popup beim Öffnen einer Station; dazu Einzelpunkte auf der Karte mit Umkreis und Tooltip.
- Umkreis 500 m, wählbar 100/250/500/1000 m; Filter „nur mit Toilette / Gastronomie / Einkauf“. Beides wird gespeichert.
- Komfortstopp: der günstigste Lader mit Toilette und geöffneter Verpflegung oder Einkauf, mit Mehrkosten gegenüber der günstigsten Option.

## Datenqualität und Vollständigkeit

Gegenprüfung an Stichproben am Supercharger Fürth (Seeackerstraße 33, Gastgeber EDEKA laut tesla.com):

| Einrichtung | OSM | Offizielle/öffentliche Angabe | Ergebnis |
|---|---|---|---|
| dm Drogerie | Mo–Sa 08:00–20:00 | dm.de Filialseite: Mo–Sa 08–20, So geschlossen | stimmt |
| E-Center | Mo–Sa 07:00–20:00 | Verzeichnis (EDEKA Seeackerstraße): Mo–Sa 07–20 | stimmt (Verzeichnis, keine Betreiberseite erreichbar) |
| Netto, Der Beck, TEDi | Mo–Sa 07/07/09–20 | keine offizielle Angabe auffindbar | nicht prüfbar |
| Toilette | keine eingetragen | tesla.com nennt keine Ausstattung | Lücke: Kundentoiletten im Einkaufszentrum nicht in OSM |

Betreiberseiten (dm.de, kaufda.de, marktguru.de) sind aus der Testumgebung nicht abrufbar. Der Abgleich beruht auf Suchergebnis-Auszügen.

Vollständigkeit an allen Tesla-Standorten (500 m, Daten des Probelaufs):

| Land | Standorte | irgendein Eintrag | Toilette (davon öffentlich) | Gastronomie | Einkauf | Öffnungszeiten bei Gastro/Einkauf |
|---|---|---|---|---|---|---|
| DE | 334 | 99 % | 60 % (51 %) | 96 % | 89 % | 67 % |
| AT | 55 | 98 % | 52 % (43 %) | 98 % | 89 % | 55 % |
| IT | 112 | 98 % | 56 % (48 %) | 91 % | 89 % | 29 % |
| NL | 56 | 91 % | 21 % (14 %) | 67 % | 67 % | 62 % |

Bewertung:
- Für Gastronomie und Einkauf ist die Abdeckung gut.
- Toiletten fehlen oft: Kundentoiletten in Märkten und Gastronomie sind in OSM selten erfasst.
- In Italien fehlen Öffnungszeiten häufig.
- Die App kennzeichnet beides als unbekannt und blendet beim Filter „Toilette“ Stationen ohne Eintrag aus. Der Hinweis „fehlender Eintrag heißt nicht ‚nicht vorhanden‘“ steht im Ergebnis.
- Eine frei nutzbare Ergänzungsquelle ohne Registrierung gibt es derzeit nicht. Die AFIR-Ausstattungsfelder sind mit der Mobilithek-Anbindung prüfbar.

## Tests

Siehe den Abschnitt „Ergebnisse“ unten, der lokal und nach der Veröffentlichung live erzeugt wurde.

## Ergebnisse lokal (minifiziert nicht, echte Daten: OSM-Probelauf, AFIR, NDW, OCM, Kilowatt Index; iPhone-13-Emulation, 12.12.2026)

Regression: Unit-Tests 23/23 · acceptance (2.0) 22/22 · acceptance21, 22, 23, 23s, storage, resilience ohne Fehler.
Ein Fehler beim ersten Durchlauf von acceptance23 („Strecke: Verschieben ändert nichts“): Das Nachladen der Infrastruktur hat die Karte neu eingepasst und als neue Berechnung gezählt. Behoben, danach acceptance23 und acceptance24 erneut fehlerfrei.

acceptance24 (Infrastruktur):

- **I1 Fürth**
  - OK 154 Stationen, 5 Empfehlungen, Infrastruktur für alle Empfehlungen geladen
  - OK Karte zeigt Infrastruktur-Zeile: „Infrastruktur ≤ 500 m (OpenStreetMap) ☕🍽🛒“
  - OK alle Einträge ≤ 500 m (max 497 m)
  - OK Symbole in der Stationsliste: 140
  - OK Quelle & Datenstand: ✓ Mobilithek AFIR (via Ladekrone): 1350 Stationen, Stand 12.12.2026, 09:58:50 · Info✓ NDW Open Data (NL): 0 DC-Stationen, Stand 12.12.2026, 21:55:50 · Info✓ Open Charge Map: 22 Stationen (Live-Abfrage 22:03:55) · Info✓ Kilowatt Index (Tesla-Preise): 5 Supercharger mit Fahrertarif (5 zugeordnet), Stand 12.12.2026, 14:11:12 · InfoRecherche-/Eigene Preise: 7 Einträge (siehe „Preise recherchieren“)✓ Infrastruktur (OpenStreetMap via Geofabrik, ODbL): DE Stand 11.12.2026, AT Stand 11.12.2026, IT Stand 11.12.2026, NL Stand 11.12.2026 · aufbereitet 12.12.2026 · wöchentlich aktualisiert · außerhalb von DE/AT/IT/NL keine Daten
  - OK Günstigste Option: Tesla, Inc. – 11 Einträge [s,c,r] · Öffnungszeiten bekannt 9, unbekannt 2 · s TEDi 67 m geschlossen · öffnet Mo 09:00 | s dm 105 m geschlossen · öffnet Mo 08:00 | c Der Beck 131 m geschlossen · öffnet Mo 07:00 | s Netto Marken-Discount 134 m geschlossen · öffnet Mo 07:00
  - OK Später günstiger: Tesla, Inc. – 7 Einträge [s,r,c] · Öffnungszeiten bekannt 5, unbekannt 2 · s Lidl 58 m geschlossen · öffnet Mo 07:00 | r Cosiana 72 m geschlossen · öffnet So 12:00 | c Der Beck 90 m geschlossen · öffnet So 07:30 | r Ricchi e Poveri 159 m geschlossen · öffnet So 17:00
  - OK Fremdanbieter ohne App/Registrierung: ALDI SE & Co. KG Adelsdorf – 25 Einträge [s,r,d,c,g] · Öffnungszeiten bekannt 15, unbekannt 8 · s Aldi Süd 3 m geschlossen · öffnet Mo 08:00 | r Casa Mendoza 114 m Öffnungszeiten: Mo-Fr 17:30-23:00,Sa "nach Vereinbarung",Sa[1] "Paella" | r China Restaurant Phönix 130 m geöffnet bis 22:30 | s NORMA 149 m geschlossen · öffnet Mo 08:00
  - OK Popup:  ≤ 500 m: Öffnungszeiten zur Ankunft ≈ Sa., 22:08 | 🛒 TEDi Sonderpostenmarkt | 67 m Luftlinie · ca. 90 m Fußweg (geschätzt) · geschlossen · öffnet Mo 09:00 | 🛒 dm Drogerie | 105 m Luftlinie · ca. 140 m Fußweg (geschätzt) · geschlossen · öffnet Mo 08:00 | ☕ D
- **I2 Umkreis**
  - OK 100 m: Empfehlung 1 1 Einträge, max 96 m
  - OK 250 m: Empfehlung 1 5 Einträge, max 247 m
  - OK 1000 m: Empfehlung 1 19 Einträge, max 995 m
  - OK 500 m: Empfehlung 1 11 Einträge, max 497 m
  - OK keine erneute Stationsabfrage beim Umstellen (0 Anfragen)
- **I3 Filter**
  - OK nur mit Toilette: 88 von 154 Stationen, alle Empfehlungen erfüllen es (4)
  - OK Hinweis: Filter „nur mit Toilette“ (≤ 500 m): 66 von 154 Stationen ausgeblendet. Daten aus OpenStreetMap – fehlender Eintrag heißt nicht „nicht vorhanden“.
  - OK nur mit Gastronomie: 149 von 154 Stationen, alle Empfehlungen erfüllen es (5)
  - OK Hinweis: Filter „nur mit Gastronomie“ (≤ 500 m): 5 von 154 Stationen ausgeblendet. Daten aus OpenStreetMap – fehlender Eintrag heißt nicht „nicht vorhanden“.
  - OK nur mit Einkauf: 134 von 154 Stationen, alle Empfehlungen erfüllen es (5)
  - OK Hinweis: Filter „nur mit Einkauf“ (≤ 500 m): 20 von 154 Stationen ausgeblendet. Daten aus OpenStreetMap – fehlender Eintrag heißt nicht „nicht vorhanden“.
  - OK Filter aus: wieder alle 154 Stationen
  - OK Umkreis gespeichert (500 m)
- **I4 Komfort**
  - OK Komfortstopp Tesla, Inc.: „Im Umkreis von 500 m: Toilette 167 m · Autohof Tennenlohe 119 m (geöffnet). keine Mehrkosten – zugleich die günstigste Option.“
  - OK Mehrkosten 0.00 € (günstigste 17.29 €)
- **I5 Karte**
  - OK eigene Kartenbewegungen: 0 Infrastrukturabrufe
- **I6 Gerätespeicher**
  - OK nach Neustart: 0 Kachel-Downloads, 8 aus dem Gerätespeicher
- **I7 Orte**
  - OK Nürnberg Hauptbahnhof: 5 Empfehlungen · Empfehlung 1 (Tesla, Inc., Wetterkreuz 7, 91058 Erlangen, 49.54436,11.02839): 15 Einträge [c,s,t,d,r] · c Rösner 82 m geschlossen · öffnet Mo 08:00 | s Norma 100 m geschlossen · öffnet Mo 07:00
  - OK Bamberg: 3 Empfehlungen · Empfehlung 1 (ALDI SE & Co. KG Adelsdorf, Münchner Ring 11, 96050 Bamberg, 49.88422,10.91506): 10 Einträge [s,c,r,d] · s Orlen Express 44 m durchgehend geöffnet | s Aldi Süd 56 m geschlossen · öffnet Mo 08:00
  - OK Schweinfurt: 3 Empfehlungen · Empfehlung 1 (Tesla, Inc., Straßburgstraße 3, 97424 Kreisfreie Stadt Schweinfurt, 50.02037,10.21516): 5 Einträge [r,t,s] · r Burger King 105 m geöffnet bis 06:00 | t (ohne Namen) 112 m Öffnungszeiten unbekannt
  - OK Innsbruck: 2 Empfehlungen · Empfehlung 1 (Tesla (including non-tesla), Schlöglstraße, 6060 Stadt Hall in Tirol, 47.27314,11.47612): 14 Einträge [d,s,c,r] · d Supercharger Hall in Tirol, Austria 64 m  | s T & G 88 m geschlossen · öffnet Mo 07:30
  - OK Bozen: 1 Empfehlungen · Empfehlung 1 (Tesla (including non-tesla), Via Galileo Galilei - Galileo-Galilei-Straße, 39100 BolBolzano , 46.48626,11.33653): 26 Einträge [c,s,r,t,g] · c Loacker 35 m Öffnungszeiten unbekannt | s Twenty Shopping Center 35 m Öffnungszeiten unbekannt
  - OK Venezia Mestre: 2 Empfehlungen · Empfehlung 1 (Tesla (including non-tesla), 1 Via Bonfadini, 31021 Mogliano Veneto, 45.58472,12.28714): 0 Einträge [] · 
  - OK 1012 AB Amsterdam: 5 Empfehlungen · Empfehlung 1 (Vattenfall InCharge, Overdiemerweg 35, 1111 PP Diemen, 52.33865,5.02084): 8 Einträge [r,s,t] · r Sushi Daily 422 m Öffnungszeiten unbekannt | s Albert Heijn XL 422 m geschlossen · öffnet Mo 08:00
  - OK Madrid (nicht aufbereitet): 4 Empfehlungen, Infrastruktur als „keine Daten für dieses Gebiet“ gekennzeichnet
- **I8 Route**
  - OK Nürnberg→München, nur mit Toilette: 207 von 375 Stationen, 3 Empfehlungen, alle mit Toilette · Strategischer Ladestopp / Alternative zu Stopp 1 (±60 km) / Ersatzlader für Stopp 1
- **Konsole**
  - OK keine JS-Fehler (0)

## Ergebnisse live (https://bunomito-cloud.github.io/chargecompare/, Version 2.4, 12.12.2026)

Veröffentlichung:
- Lauf 21:06–21:34 UTC. Erster Infrastrukturaufbau 27 min, OSM-Stand 11.12.2026.
- Ergebnis: 10.109 Kacheln, 88 MB.
  - 64.215 Toiletten (davon rund 11.500 in Betrieben, Rast- und Sonderorten)
  - 154.928 Café/Bäckerei, 303.529 Restaurant/Imbiss/Raststätte, 177.764 Einkauf
  - 132.884 Grünflächen, 67.784 Wetterschutz
- Service Worker `cc2-shell-v2.4`, App meldet 2.4.

Tests gegen die Live-Seite:
- acceptance (2.0) 22/22.
- acceptance21, acceptance22, acceptance23, acceptance23s ohne Fehler.
- acceptance24 (Infrastruktur) und storage ohne Fehler.
  - Fürth (Supercharger Seeackerstraße): 11 Einträge im Umkreis 500 m. TEDi 67 m, dm 105 m, Der Beck 131 m, Netto 134 m u. a. mit Öffnungszeiten. Keine Toilette eingetragen.
  - Nürnberg, Bamberg, Schweinfurt, Innsbruck, Bozen, Venedig/Mestre und Amsterdam mit echten Einträgen.
  - Mogliano Veneto (Tesla, erste Empfehlung im Raum Venedig): 0 Einträge, angezeigt als „keine Einträge – kann unvollständig sein“.
  - Madrid: „keine Daten für dieses Gebiet“.
  - Der OCM-Schlüssel bleibt erhalten: nach Neustart, nach Service-Worker-Update und bei einem zweiten Fenster.
- resilience: Der erste Live-Lauf fand einen Fehler. Spät nachgeladene Infrastruktur der vorherigen Suche überschrieb die Meldung „Ortssuche nicht erreichbar“. Behoben in 2f6c39e und neu veröffentlicht. Danach resilience live ohne Fehler, acceptance24 und storage live erneut ohne Fehler.
- storage: Einmal brach der Test durch eine Zeitüberschreitung bei der ersten Suche ab (Netz). Die Wiederholung war ohne Fehler.

## Verbleibende Einschränkungen

- Toiletten fehlen in OSM oft, vor allem Kundentoiletten (DE 60 %, NL 21 % der Tesla-Standorte mit Eintrag). Öffnungszeiten fehlen in Italien häufig (29 %). Beides wird als unbekannt angezeigt, nicht als „nicht vorhanden“.
- Fußwege sind geschätzt (Luftlinie × 1,3). Ein kostenloser Fußwege-Routingdienst ohne Live-Abhängigkeit fehlt.
- Öffnungszeiten werden in den üblichen OSM-Formen ausgewertet. Sonder- und Feiertagsregeln erscheinen im Originaltext bzw. mit dem Hinweis „an Feiertagen abweichend“.
- Datenstand höchstens etwa 1 Woche alt plus der Geofabrik-Tagesstand.
- Nur Deutschland, Österreich, Italien und die Niederlande sind aufbereitet.
- In dichten Städten sind Kacheln bis etwa 500 KB groß (einmalig, danach im Gerätespeicher).
- Gegenprüfung mit Betreiberangaben nur an Stichproben und über Suchergebnisse, weil Betreiberseiten aus der Testumgebung nicht abrufbar sind.
- Getestet in Chromium mit iPhone-13-Emulation, nicht auf einem echten iPhone.
