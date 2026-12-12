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
| Kilowatt Index (Tesla-Fahrertarife) | **Nutzungsrecht ungeklärt** – Anfrage beim Betreiber offen. Bei negativer Antwort den Workflow-Schritt entfernen und `app/data/tesla/` löschen. |
| Wechselkurse (frankfurter.dev, EZB-Referenzkurse) | frei nutzbar |

## Infrastruktur rund um Ladestationen (ab 2.4)

| Quelle | Lizenz / Bedingungen |
|---|---|
| OpenStreetMap über Geofabrik-Länderauszüge (download.geofabrik.de: Deutschland, Österreich, Italien, Niederlande) | © OpenStreetMap-Mitwirkende, **ODbL 1.0**. Die aufbereiteten Kacheln (`data/poi/`, nur in der Veröffentlichung, nicht im Repository) sind eine abgeleitete Datenbank und stehen ihrerseits unter ODbL, siehe `data/poi/LICENSE.txt`. Namensnennung in der App unter „Quellen & Datenstand“. Abruf wöchentlich, ein Download je Land, ohne Registrierung. Erzeugt von `pipeline/build_poi.py`; die App-Lizenz (`LICENSE`) gilt nicht für diese Daten. |

## Standort- und Ladepunktabgleich (ab 2.5)

| Quelle | Lizenz / Bedingungen |
|---|---|
| OpenStreetMap über Geofabrik-Länderauszüge (wie oben) – Ladestationen (`amenity=charging_station`), benannte Flächen (Parkplätze, Märkte, Hotels, Tankstellen …) und benannte Betriebe mit Adresse | © OpenStreetMap-Mitwirkende, **ODbL 1.0**. Abgeleitete Datenbank `data/poi/cs/` (nur in der Veröffentlichung), gleicher Lizenzhinweis `data/poi/LICENSE.txt`, gleiche wöchentliche Aufbereitung (`pipeline/osm_sites.py`). Namensnennung in der App unter „Quellen & Datenstand“ („OpenStreetMap-Standortabgleich“). |

