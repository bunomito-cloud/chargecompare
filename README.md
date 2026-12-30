# ChargeCompare 2.9 – Ladeassistent fürs iPhone

Schlanke Web-App (PWA, ohne Konto, ohne Server-Backend) für ein Tesla Model 3 SR (LFP).
Sie liefert **3–5 begründete Ladeempfehlungen** statt einer Stationsliste: günstigste, bequemste, strategisch vor dem Ziel,
Fremdanbieter ohne App/Registrierung, Ersatzlader. Bei Strecken erstellt sie einen **Ladeplan über die gesamte Route**
oder sagt „kein Ladestopp nötig“.

## Datenquellen (alle praktisch geprüft, siehe `feasibility/MACHBARKEIT.md`)

| Gebiet | Standorte | Preise | Aktualität |
|---|---|---|---|
| Deutschland | Mobilithek/AFIR (über das Open-Source-Projekt Ladekrone) | Ad-hoc-Preise der Betreiber inkl. Zeitfenster und Minutengebühren | stündlich |
| Niederlande | NDW Open Data (OCPI) | Tarife der Betreiber, Betriebsstatus und Belegung je Ladepunkt | Tarife und Status stündlich (GitHub Action) |
| Tesla Supercharger (Europa) | Kilowatt Index (Nennung + Link) – **automatischer Abruf seit 13.12.2026 ausgesetzt**: die Nutzungsbedingungen (Stand 05.12.2026) untersagen das Kopieren mit automatisierten Werkzeugen im großen Umfang; siehe `ABNAHME-2.7.md` | **Tesla-Fahrertarif** je Stunde (Ortszeit), letzter veröffentlichter Stand (altert sichtbar: HINWEIS > 3 Tage, VERALTET > 10 Tage) | ausgesetzt bis zur Erlaubnis des Betreibers |
| Schweiz (ab 2.9) | ich-tanke-strom.ch (Bundesamt für Energie, OCPI 2.3, öffentlich ohne Anmeldung) | Ad-hoc-Tarife der Betreiber in CHF (Brutto), Status je Ladepunkt | stündlich |
| Frankreich (ab 2.9) | nationale IRVE-Basis (transport.data.gouv.fr, Licence Ouverte) | Preis nur, wo das Freitextfeld einen eindeutigen Energiepreis nennt (HINWEIS) | täglich |
| Öffentliche Ad-hoc-Angebote (ab 2.9) | Tarifkatalog: IONITY-Länderobergrenzen („bis zu“), ČEZ (CZ, CZK) | veröffentlichte Preise mit Quelle und Prüfdatum | täglich geprüft, sonst Ablauf nach 45/90 Tagen |
| Wechselkurse (ab 2.9) | EZB-Referenzkurse (täglich) | Umrechnung CHF/CZK → EUR, Original immer mit angezeigt | täglich |
| AT/IT und übriges Europa | OpenStreetMap-Ladestationen (AT/IT, ohne Schlüssel); Open Charge Map freiwillig zusätzlich (kostenloser Schlüssel) | Katalog, Recherche-Import, Vor-Ort-Erfassung, OCM-Freitext | live bzw. mit Prüfdatum |
| Ergänzend erfasste Stationen (ab 2.7) | OpenStreetMap-Ladestationen ohne Gegenstück in AFIR/NDW/OCM; OCM-Stationen in DE/NL, die nicht im Register stehen | – (Preis unbekannt) | wöchentlich bzw. live |
| Persönliche Vertragstarife (ab 2.8) | Tarifkatalog `app/data/contracts/catalog.json` (veröffentlichte Tarife EWE Go, EnBW S, IONITY Passport, Aral pulse Klassik; übrige Anbieter als „Preis nur je Ladepunkt in der App“); Zuordnung nur zum eigenen Netz laut Betreiber im Register | Vertragspreis inkl. MwSt. | täglich gegen die offizielle Tarifseite geprüft (`pipeline/check_tariffs.py`) |
| Karte/Geocoding/Route | OpenStreetMap, Nominatim (Rückfall Photon), OSRM | – | live |
| Infrastruktur am Ladeort (Toiletten, Cafés/Bäckereien, Restaurants/Imbisse, Einkauf, Grünflächen, Wetterschutz) | OpenStreetMap über Geofabrik-Länderauszüge DE/AT/IT/NL (ODbL), aufbereitet von `pipeline/build_poi.py` | – | wöchentlich (eigener Workflow `poi.yml`, Länder parallel; die App-Veröffentlichung übernimmt den letzten vollständigen Stand aus dem Actions-Cache) |
| Standortname, Ladeposition, Ladepunktabgleich (ab 2.5) | OpenStreetMap-Ladestationen, benannte Flächen und Betriebe mit Adresse (gleiche Geofabrik-Aufbereitung, `pipeline/osm_sites.py`); Zusammenführung und Abgleich in `app/js/sites.js` | – | wöchentlich |

**Ab 2.6** zeigt jede Empfehlung zusätzlich Tarifart (Ad-hoc ohne Registrierung, Direkttarif, App/Mitgliedschaft, Roaming,
Tesla-Fahrer/Nicht-Tesla, Aktion, Durchschnittswert), Zeitfenster („Keine Zeitfenster ausgewiesen“, wenn die Quelle keine nennt),
Zahlungswege je Tarif (nur belegte; Ad-hoc wird nie mit einem Kartenterminal gleichgesetzt), Voraussetzungen und Gebühren sowie
eine Nutzbarkeitsstufe (Zahlung belegt · Ad-hoc gesetzlich · Nutzbarkeit ungeklärt · nicht im Profil). „Günstigste Option“ ist nur,
was zum Zahlungsprofil passt und dessen Zahlungsweg belegt ist; eine günstigere ungeklärte Option erscheint gekennzeichnet daneben.
Infrastruktur wird nach „direkt am Ladestandort“ und „in der Umgebung“ getrennt, mit nächstgelegener und nächstgelegener geöffneter
Einrichtung, Feiertagen/Ortszeit und Fußweg (Route oder gekennzeichnete Schätzung). Details: `ABNAHME-2.6.md`.

Qualitätsstufen: **BESTÄTIGT** (amtliche Betreibermeldung bzw. selbst abgelesen, ≤ 30 Tage), **HINWEIS** (Sekundärquelle,
„bis zu“-Angabe, unklare MwSt oder dynamischer Supercharger-Preis; wird konservativ gerechnet), **VERALTET** und **UNBEKANNT**
(werden angezeigt, aber nie als aktuelles Angebot gewertet).

## Aufbau

```
app/                 statische PWA (index.html, styles.css, js/, vendor/leaflet, data/)
  js/core.js         Logik: Zeitfenster, Status, Kosten, Energiemodell, Empfehlungen, Ladeplan
  js/data.js         Geocoding, Routing, Stationsquellen, Angebote/Zahlungswege je Station
  js/poi.js          Infrastruktur: Kacheln laden/zwischenspeichern, Öffnungszeiten, Entfernungen, Komfortbewertung
  js/oh.js           Öffnungszeiten: Ortszeit Europe/Berlin, Feiertage DE/AT/IT/NL, nächste Öffnung (ab 2.6)
  js/tariff.js       Tarifart, Zeitfenster, Zahlungsmatrix, Voraussetzungen, Nutzbarkeitsstufe (ab 2.6)
  js/sites.js        Standorte: Meldungen zusammenführen, Dubletten, OSM-/Adressabgleich, Standortname, Navigationsziel
  js/store.js        Speicherung (localStorage), Recherche-Prompt und validierter Import
  data/research/     mitgelieferte Recherche (altert automatisch)
pipeline/build_nl.py NDW -> Kacheln (läuft in der GitHub Action)
pipeline/build_poi.py Geofabrik-OSM -> Infrastruktur-Kacheln (Workflow poi.yml: je Land ein Job, danach --merge; getrennt von pages.yml)
pipeline/osm_sites.py OSM-Ladestationen + Standortkontext (Teil von build_poi.py); eval_sites.py: Abgleich mit AFIR (Kennzahlen)
tests/               Unit-Tests, echte E2E-Abnahme (Playwright, iPhone-Profil), Protokollgenerator
.github/workflows/   Veröffentlichung auf GitHub Pages + tägliche NL-Daten
```

## Lokal starten und testen

```bash
python3 pipeline/build_nl.py --out app/data/nl     # NL-Daten (ca. 20 s)
python3 tests/serve.py app                          # http://127.0.0.1:8765/
node --test tests/core.test.mjs tests/poi.test.mjs tests/sites.test.mjs  # Unit-Tests
node tests/acceptance.mjs                           # echte E2E-Abnahme (Netz nötig)
node tests/research-a.mjs Bozen && node tests/research-b.mjs
node tests/make-protocol.mjs                        # erzeugt ABNAHME.md
```

## Veröffentlichen (GitHub Pages, kostenlos)

Repository auf GitHub anlegen, Code pushen, unter *Settings → Pages* die Quelle „GitHub Actions“ wählen.
Die Action `.github/workflows/pages.yml` testet, baut die NL-Daten und veröffentlicht `app/` – danach täglich neu.

Lizenzen: App-Code frei nutzbar. Daten: Mobilithek-Angebote CC0/CC-BY (Namensnennung in der App), NDW Open Data,
Open Charge Map CC BY 4.0, Zugangsnachweis Deutschland: Ladesäulenregister, Bundesnetzagentur.de, CC BY 4.0 (aufbereitet), Karte © OpenStreetMap-Mitwirkende (ODbL). Leaflet BSD-2.

## Mögliche Weiterentwicklung (offen)

Grundsatz: Preise sollen automatisch kommen. Manuelle Preisrecherche und Preiseingabe durch den Nutzer sollen nicht der Standardweg sein.

1. **Automatische Fremdanbieterpreise in Österreich und Norditalien verbessern.** Bozen und Innsbruck haben heute fast nur Tesla-Fahrertarife.
2. **E-Control-Schnittstelle (Österreich)** als weitere Datenquelle anbinden. Sie ist kostenlos, braucht aber eine Registrierung des Nutzers unter admin.ladestellen.at. Der Schlüssel darf nicht veröffentlicht werden, deshalb gehört er als Secret in die GitHub Action.
3. **Veröffentlichte Betreibertarife** automatisch übernehmen, wenn ihr Geltungsbereich belegt ist (z. B. Preislisten mit Gültigkeit „alle Ladepunkte in AT/IT“).
4. **Nutzungsrechte der Tesla-Preisquelle (Kilowatt Index)** abschließend klären, siehe `ABNAHME-2.2.md`. Bei negativer Antwort den Workflow-Schritt entfernen und `app/data/tesla/` löschen.
5. **OCM-Schlüssel bei Versionsupdates** beobachten. Er liegt in localStorage und hat das Update 2.1 → 2.2 im Test überstanden. iOS kann den Speicher von Web-Apps aber nach längerer Nichtnutzung löschen. Bei Verlust den Schlüssel neu eintragen.

6. **Live-Belegung für Deutschland:** seit 3.7.9 über MobiData BW ohne Registrierung. Für die dort fehlenden Betreiber blieben Mobilithek-Abonnements (je Betreiber, kostenlos, aber mit Registrierung und Vertragsannahme durch den Nutzer). Erst nach Freigabe; Zugangsdaten nur als GitHub-Secret.

## Sicherheit, Lizenz und Betrieb

- `SICHERHEIT.md`: Prüfergebnis, Konzept privates Entwicklungsrepository/öffentliche Bereitstellung, Sicherung und Wiederherstellung.
- `OCM-SCHLUESSEL.md`: Speicherung des Schlüssels und Machbarkeit eines zentralen OCM-Zugangs.
- `STATUS-2.4.md`: Mobilithek-Belegung (Freigabe ausstehend, weiterhin zurückgestellt), vorbereitete Architektur.
- `ABNAHME-2.4.md`: Infrastruktur & Ladekomfort (Version 2.4), Machbarkeit, Tests, Einschränkungen.
- `ABNAHME-2.5.md`: Standort- und Ladepunktdaten (Version 2.5): Regeln, Referenzfälle, Kennzahlen, ungelöste Abweichungen.
- `LICENSE` (alle Rechte vorbehalten) und `THIRD-PARTY-NOTICES.md` (Fremdlizenzen, Datenrechte).
- Tests: `node --test tests/core.test.mjs`, E2E-Läufe `tests/acceptance*.mjs`, `tests/storage.mjs` (Speicherung), `tests/resilience.mjs` (Netz- und Quellenausfälle); gegen die Live-Seite mit `CC_URL=https://bunomito-cloud.github.io/chargecompare/`.
