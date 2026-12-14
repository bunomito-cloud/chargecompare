# Fremdlizenzen und Datenquellen

## Bibliotheken (im Ordner `app/vendor/` mitgeliefert)

| Bestandteil | Version | Lizenz |
|---|---|---|
| Leaflet | 1.9.4 | BSD-2-Clause, © Volodymyr Agafonkin, CloudMade |
| Leaflet.markercluster | siehe `app/vendor/markercluster-LICENSE.txt` | MIT, © Dave Leaver |

## Karten- und Routingdienste

| Dienst | Bedingungen |
|---|---|
| OpenStreetMap-Kacheln (tile.openstreetmap.org) | Kartendaten © OpenStreetMap-Mitwirkende, ODbL; Namensnennung in der Karte; Tile Usage Policy (kein Massenabruf) |
| Nominatim (Geocoding) | OSM Foundation Usage Policy: max. 1 Anfrage/s, identifizierbarer Referer |
| OSRM-Demoserver (router.project-osrm.org) | Demo-Dienst ohne Zusage, faire Nutzung |

## Ladedaten

| Quelle | Lizenz / Status |
|---|---|
| Mobilithek/AFIR über Ladekrone (uekala.github.io/ladekrone) | Lizenzen der Datengeber, offene Lizenzen (CC0 bzw. CC-BY-4.0), Namensnennung in der App |
| NDW Open Data (opendata.ndw.nu) | NDW Open Data, frei nutzbar mit Quellenangabe |
| Open Charge Map | OCM-eigene Daten CC BY-SA 4.0; andere Datenanbieter je eigene Lizenz; Live-Abfrage mit dem Schlüssel des Nutzers |
| Kilowatt Index (Tesla-Fahrertarife) | Nutzungsbedingungen (kilowattindex.com/terms, Stand 05.12.2026): Zitieren einzelner Zahlen mit Nennung „Kilowatt Index“ und Link erlaubt; **automatisiertes Kopieren im großen Umfang untersagt**; andere Nutzung nur nach Kontaktaufnahme. robots.txt erlaubt /site/-Seiten, ist aber keine Nutzungserlaubnis. **Folge: automatischer Abruf seit 13.12.2026 ausgesetzt** (`KWI_FETCH: paused` in pages.yml); der zuletzt veröffentlichte Stand bleibt sichtbar und altert gekennzeichnet. Reaktivierung nur mit schriftlicher Erlaubnis des Betreibers. |
| Wechselkurse (frankfurter.dev, EZB-Referenzkurse) | frei nutzbar |

## Infrastruktur rund um Ladestationen (ab 2.4)

| Quelle | Lizenz / Bedingungen |
|---|---|
| OpenStreetMap über Geofabrik-Länderauszüge (download.geofabrik.de: Deutschland, Österreich, Italien, Niederlande) | © OpenStreetMap-Mitwirkende, **ODbL 1.0**. Die aufbereiteten Kacheln (`data/poi/`, nur in der Veröffentlichung, nicht im Repository) sind eine abgeleitete Datenbank und stehen ihrerseits unter ODbL, siehe `data/poi/LICENSE.txt`. Namensnennung in der App unter „Quellen & Datenstand“. Abruf wöchentlich, ein Download je Land, ohne Registrierung. Erzeugt von `pipeline/build_poi.py`; die App-Lizenz (`LICENSE`) gilt nicht für diese Daten. |

## Standort- und Ladepunktabgleich (ab 2.5)

| Quelle | Lizenz / Bedingungen |
|---|---|
| OpenStreetMap über Geofabrik-Länderauszüge (wie oben) – Ladestationen (`amenity=charging_station`), benannte Flächen (Parkplätze, Märkte, Hotels, Tankstellen …) und benannte Betriebe mit Adresse | © OpenStreetMap-Mitwirkende, **ODbL 1.0**. Abgeleitete Datenbank `data/poi/cs/` (nur in der Veröffentlichung), gleicher Lizenzhinweis `data/poi/LICENSE.txt`, gleiche wöchentliche Aufbereitung (`pipeline/osm_sites.py`). Namensnennung in der App unter „Quellen & Datenstand“ („OpenStreetMap-Standortabgleich“). |


## Fußwege, Öffnungszeiten, Tarif- und Zahlungsangaben (ab 2.6)

| Quelle | Lizenz / Bedingungen |
|---|---|
| FOSSGIS-Routingdienst `routing.openstreetmap.de` (Profil Fußgänger, OSRM) | Kostenloser Dienst des FOSSGIS e. V. auf Basis von OpenStreetMap (© OpenStreetMap-Mitwirkende, ODbL). Nutzung nur auf Abruf: eine Tabellenabfrage je Station, wenn der Nutzer „Infrastruktur im Umkreis“ aufklappt; Ergebnis im Gerät zwischengespeichert, kein Massenabruf. CORS freigegeben (geprüft 13.12.2026, `access-control-allow-origin: *`). Bei Ausfall: gekennzeichnete Schätzung (Luftlinie × 1,3). |
| OpenStreetMap-Tags `opening_hours`, `check_date`, `addr:*`, `website`, `payment:*`, `authentication:*`, `fee`, `charge`, `parking:fee`, `maxstay` (Geofabrik-Auszüge, wie oben) | © OpenStreetMap-Mitwirkende, **ODbL 1.0**; Community-Angaben, in der App als solche mit Prüfdatum gekennzeichnet. Zahlungsangaben nur für die eindeutig zugeordnete OSM-Ladestation desselben Betreibers. |
| Feiertage DE/AT/IT/NL | gesetzliche Regelungen, im Code berechnet (keine Fremddaten). Regionale deutsche Feiertage werden als „Öffnung ungewiss“ gekennzeichnet, weil das Bundesland nicht sicher bestimmt wird. |
| Rechtsgrundlage Ad-hoc-Zahlung | Verordnung (EU) 2023/1804 (AFIR), Art. 5 – nur als Hinweis, keine Rechtsberatung. |

Weiterhin offen: Umfang der Nutzungsrechte an den Daten des **Kilowatt Index** (Tesla-Preise) ist nicht schriftlich geklärt, siehe `ABNAHME-2.2.md`. Keine Übernahme von Google-Maps-Daten und keine Übernahme geschützter Roamingtarife (z. B. Electroverse); Roaming-/Durchschnittswerte nur über eigene Erfassung bzw. Recherche-Import mit Quelle.

## Ab 2.7

| Quelle | Lizenz / Bedingungen |
|---|---|
| Photon (photon.komoot.io), Geocoding-Rückfall | OSM-Daten (ODbL); nur wenn Nominatim nicht antwortet, einzelne Suchanfragen, keine Massenabfragen |
| OpenStreetMap-Ladestationen als Ergänzung | ODbL; gekennzeichnet als „nur in OpenStreetMap erfasst“ |
| Tesla-Abrechnungsregel und Gebührenhinweise | Tesla-Supportseiten (tesla.com/de_de/support/charging/supercharging, …/supercharger/fees) als Quelle verlinkt; keine Übernahme von Tesla-Daten; neutrales „T“ statt Markenlogo |
| Open Charge Map zentral (vorbereitet, inaktiv) | erst nach Freigabe; nur Einträge mit offener Lizenz des Datenanbieters (OCM: CC BY-SA 4.0) |
| Geräte-Geolocation | Browser-API; Position wird nicht gespeichert |

## Ab 2.9

| Quelle | Lizenz / Bedingungen |
|---|---|
| ich-tanke-strom.ch (Bundesamt für Energie BFE), OCPI-Schnittstelle | offene Nutzung mit Quellenangabe; kommerzielle Nutzung nur mit Erlaubnis (ChargeCompare ist nicht kommerziell); ca. 8 Anfragen je Lauf |
| Base nationale consolidée IRVE (transport.data.gouv.fr) | Licence Ouverte 2.0 (Etalab), Quellenangabe |
| Preislisten Petrol (petrol.si) und Enel (enel.it, PDF „Tariffe di ricarica“) – ab 2.9.2 | nur Tarifangaben (Fakten) mit Quellenangabe und Prüfdatum, je Lauf ein Abruf zur Bestätigung; keine Inhalte übernommen |
| Preislisten HEP ELEN (elen.hep.hr, PDF und CSV), Petrol HR (petrol.hr), OMV eMotion (omv.at), Free To X (freeto-x.it), Neogy (neogy.it), Fastned (fastnedcharging.com), N-ERGIE (n-ergie.de) – ab 2.10 | nur Tarifangaben (Fakten) mit Quellenangabe und Prüfdatum; je Lauf ein Abruf zur strukturierten Bestätigung |
| Open Data Hub Südtirol (NOI Techpark), Mobility-API – ab 2.11 | Open Data (CC0) laut Open-Data-Hub-Dokumentation; anonymer Zugriff, 3 Anfragen je Lauf |
| Wien Energie (wienenergie.at), EnBW Pressemitteilung (enbw.com) – ab 2.11 | nur Tarifangaben (Fakten) mit Quellenangabe und Prüfdatum |
| pipeline/mobilithek/datex.py, fetch.py, operators.py, regions.py (Projekt „ladekrone“, github.com/uekala/ladekrone) – ab 2.12 | MIT-Lizenz, siehe pipeline/mobilithek/LICENSE-ladekrone.txt |
| Wien Energie Preisblatt „Tarif - Tanke kWh“ (dokumente.wienenergie.at), EnBW Lade-Report 2026 (enbw.com) – ab 2.12 | nur Tarifangaben (Fakten) mit Quellenangabe und Prüfdatum |
| Ländergrenzen: Natural Earth 1:50 Mio. Admin-0 (naturalearthdata.com) – ab 2.10 | gemeinfrei (Public Domain) |
| Grenze Südtirol: OpenStreetMap-Relation 47046 über Nominatim – ab 2.10 | © OpenStreetMap-Mitwirkende, ODbL 1.0 |
| EZB-Referenzkurse (ecb.europa.eu) | frei nutzbar mit Quellenangabe; Kartenabrechnung kann abweichen |
| Tarifseiten LadeVerbundPlus, N-ERGIE, EWE Go, MAINGAU, EnBW, Aral, ČEZ, IONITY | je Tarif eine Seite täglich automatisch geprüft (Tarifbezeichnung + Preis gemeinsam); keine App-Schnittstellen, keine Anmeldung |
| E-Control Ladestellenverzeichnis (AT) | kostenlose API nur nach Registrierung und Annahme der Nutzungsbedingungen – nicht angebunden (Entscheidung des Eigentümers) |
| Belgien (transportdata.be, Eco-Movement DATEX II) | Zugriff geschützt („unauthorized“) – nicht angebunden |
