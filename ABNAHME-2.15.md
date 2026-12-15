# Abnahme 2.15 – internationale Preise, Datenqualität, Optimierungsziele, Fahrtrichtung (16.12.2026)

**Prüfungen:**
- Rechentests: 120 bestanden (neu: `opt215`, `catalog215`).
- iPhone-13-**Emulation** mit Live-Daten; neuer Tarifkatalog über einen lokalen Testserver.
- **Eine echte Geräteprüfung steht aus.**

## P1 Internationale Preisabdeckung

### Ursachenanalyse
`tests/gaps215.mjs`, Kernprofil, 10 km, AC+DC. Ergebnis: `tests/artifacts/gaps215.json`.

| Land | ohne Preis | Herkunft | größte Verursacher |
|---|---|---|---|
| AT | 233 | 160 nur OSM, 73 OCM | Salzburg AG 45, da emobil 15, SMATRICS 16, e-laden Tirol 10, IKB 11 |
| IT | 202 | 142 OCM, 31 OSM, 29 ODH | Enel X 40, Alperia 30, Leitner Energy 20, Tesla 15 |
| SI / HR | 21 / 18 | OCM | Gremo na elektriko 7, Tesla 7 / MOL 3 |
| CH | 108 | 87 BFE, 21 OCM | JOYA 39, EKZ 27 |

### Recherche
Zwei Wege:
- Websuche.
- Abruf auf dem GitHub-Runner (Zweig `eu-probe`, Lauf „Quellen 2.15“).

**Ergebnisse:**
- **Salzburg AG – neu im Katalog:** offizielles Produktblatt „Ladetarife“, Stand Juli 2026.
  - Stromladen EASY: 0,50 / 0,58 €/kWh (AC/DC).
  - Stromladen PRO: 0,45 / 0,52 €/kWh, 4,99 €/Monat.
  - Dazu Standgebühren.
  - Gilt nur an Salzburg-AG-Stationen und nur mit Vertrag; ein Ad-hoc-Preis ist nicht veröffentlicht.
  - Automatische Prüfung in der CI (Zeilenprüfung, Gegenprobe erfolgreich).
- **Alperia (Südtirol) – neu als Hinweis:** AC 0,45 / DC 0,55 €/kWh laut electrive (28.02.2025, Sekundärquelle).
  - Nur **unverbindlich**, Zahlungsweg nicht belegt, nur in Südtirol.
  - Eine offizielle Alperia-Preisliste wurde nicht gefunden.
- **Neogy Direct Payment:** offizielle Seite bestätigt den Katalogstand.
- **Nicht gefunden oder nicht belegbar** (deshalb nicht übernommen):
  - **SMATRICS:** Preisseiten 404, nur Pressemitteilungen.
  - **IKB / e-laden Tirol:** keine Direct-Payment-Preisliste veröffentlicht.
  - **da emobil, Leitner Energy:** keine Preisliste gefunden.
  - **Enel X:** Kartenzahlung an der Säule nur in Sekundärquellen (0,69–0,89 €/kWh). Der offizielle App-Tarif „Pay per Use“ ist bereits im Katalog.
  - **Gremo na elektriko (SI):** nur Presse.
  - **JOYA, EKZ (CH):** nicht recherchiert, siehe Grenzen.
- **E-Control (AT, amtliches Register mit Preisen):** weiterhin nur nach Ihrer Registrierung nutzbar (HTTP 401).

## P2 Datenqualität
- **Fehler behoben:** Ein einmaliger Ladefehler des Tarifkatalogs blieb für die ganze Sitzung bestehen. Alle Betreiber- und Vertragspreise fehlten dann still (Bozen: 129 statt 90 Stationen ohne Preis).
  - Jetzt wird beim nächsten Suchen neu geladen.
  - Fehlt der Katalog, erscheint ein Hinweis in den Quellen.
- **Dubletten:** Keine graue Station liegt weniger als 60 m neben einer bepreisten in Bozen, Innsbruck und Mestre. In Udine und Salzburg gibt es je einen Fall bei unterschiedlichen Betreibern; das sind keine Dubletten.
- **Fehlende Leistungsangaben:** 86 der 233 österreichischen Stationen, fast ausschließlich OSM-only.
  - Die Vertragsregeln von Wien Energie und Salzburg AG decken „Stromart unbekannt“ mit Obergrenze ab.
- **Betreiber, Eigentümer und Abrechnung:**
  - Salzburg-AG-Partnerstationen gehören dem Parkplatzbetreiber, Salzburg AG betreibt und rechnet ab. Der Preis gilt dort ausdrücklich nicht.
  - Alperia und Neogy bleiben getrennt; die Zugehörigkeit ist nicht amtlich belegt.

## P3 Empfehlungslogik
- **Ursache für „mit Karten teurer“:** Im Ausgleichsmodus zieht der Risikoaufschlag bestätigte Vertragspreise den günstigeren, aber unverbindlichen Tesla-Preisen vor.
- **Ad-hoc-Angebote** bleiben erhalten: Je Station gewinnt das günstigste nutzbare Angebot.
- **Neue Optimierungsziele:** Ausgewogen, Preisoptimiert, Zeitoptimiert, Nur bestätigte Preise.

**Ergebnis Routenabnahme** (`tests/artifacts/route215.json`, Summe hin und zurück unterwegs):

| | A Brenner 5 °C / 0 °C | B Udine 5 °C / 0 °C |
|---|---|---|
| Preisoptimiert, Kern = ohne Karten | 85,07 € / 90,11 € | 95,37 € / 100,44 € |
| Ausgewogen, Kern | 114,51 € / 108,67 € | 109,12 € / 114,56 € |
| Ausgewogen, ohne Karten | 116,53 € / 106,78 € | 110,52 € / 105,58 € |
| Zeitoptimiert, 5 °C (Kern = ohne Karten) | 95,38 € | 106,26 € |
| Nur bestätigte Preise | kein lückenloser Plan | kein lückenloser Plan |

- **Preisoptimiert:** In allen Varianten sind Kern und ohne Karten identisch, also ohne Verschlechterung durch Karten. Dafür gibt es 4 statt 3 Stopps und mehr Ladezeit, z. B. A hin 124 statt 79 min.
- **Nur bestätigte Preise:** In AT und IT fehlen bestätigte Preise.

## P4 Fahrtrichtung
- Der Umweg wird gemessen über Routenpunkt 3 km vor der Station → Station → Routenpunkt 3 km danach, getrennt für Hin- und Rückfahrt.
- Fehler behoben: Bei zeitabhängiger Umplanung gingen die Merkmale verloren.
- **Ergebnis:** 130 von 143 Planstopps sind in Fahrtrichtung geprüft. 3 Fälle sind als „vermutlich Gegenrichtung/kein direkter Zugang“ markiert: Tesla Vahrn/Brixen, 16,8 km Umweg trotz Lage an der A22.
- Ungeprüfte Stopps sind gekennzeichnet und erhalten in der Auswahl 1,5 € Aufschlag.

## Messung (Kernprofil, AC+DC, 10 km, gleiche Methode wie 2.14)
Spalten: Stationen / bestätigt / unverbindlich / Obergrenze / veraltet / unbekannt.

| Ort | 2.14 | 2.15 |
|---|---|---|
| Bozen | 130 / 6 / 1 / 33 / 37 / 53 | 130 / 6 / **31** / 33 / **7** / 53 |
| Innsbruck, Udine, Mestre, Ljubljana, Zagreb | unverändert | unverändert |
| Zürich | 264 / 7 / 120 / 29 / 46 / 62 | 265 / 8 / 120 / 29 / 46 / 62 (neue Quelldaten) |

Bestätigte Preise in Innsbruck (0/96), Udine (0/41) und Mestre (0/71) sind unverändert.

## Nicht erledigt (Ursache)
- **Bestätigte Preise für AT/IT-Referenzorte:**
  - Die Betreiber veröffentlichen keine prüfbaren Ad-hoc-Preislisten (siehe P1).
  - Die amtliche E-Control-Schnittstelle braucht Ihre Registrierung.
  - Die Mobilithek erfasst nur DE.
- **CH, BE, FR:** nicht recherchiert; das Kontingent wurde auf die Venedig-Routen konzentriert. Frühere Quellenstände 2.9–2.12 gelten.
- **Parkgebühren, Schranken, Zeitbeschränkungen:**
  - Die Quellen (OCM/OSM) liefern diese Angaben nicht strukturiert.
  - Keine Auswertung, keine Darstellung als gesichert.
- **Historische Betreiberwechsel und Betreiber-IDs:** nur über die bestehende Betreiberliste; keine neue Quelle mit Wechselhistorie verfügbar.
