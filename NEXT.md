# NEXT – offene Arbeiten (maschinenlesbar, Stand 2.21)

```yaml
prioritaet:   # ab 2.20 dauerhaft (siehe CLAUDE.md)
  1: "Tesla-Browsermodus (…/chargecompare/tesla/) und Grok-Kompatibilität – Fahrzeugtest durch Nutzer ausstehend (TESLA.md)"
  2: "Datenqualität Deutschland/Franken"
  3: "Nachbarländer; internationale Tarifrecherche nachrangig"

tesla_grok_nachweise:   # nur nach echtem Fahrzeugtest auf true setzen
  A_seite_ueber_grok_oeffnen: unbelegt
  B_dynamische_ergebnisse_vorlesen: unbelegt
  C_filter_suche_per_sprache: unbelegt
  D_navigationsziel_uebernehmen: unbelegt
  tesla_browser_darstellung: unbelegt   # nur Emulation 1600×900 / 1280×720 geprüft

tesla_todo:
  - "Ergebnis des Fahrzeugtests (Prüfzahl, Stationsname, Preisstatus, Gesamtkosten, 30 kWh, DC-Filter) in TESLA.md eintragen"
  - "Navigationsziel: bislang nur Adresse/Koordinaten als Text; Übergabe an die Fahrzeugnavigation aus dem Browser unbelegt"
  - "Tesla-Browser-Engine (Chromium-Version) unbekannt – Fallbacks: dunkle Farben ohne light-dark(), Standard-Bedienelemente"

erledigt_2_18:
  - de-eze: "EZE-App-Profil (0,38 €/kWh + 1,20 €/h bzw. 0,60 €/h nach Ladebeginn), CI-Prüfung über gerenderte Seite"
  - de-qwello: "Direktpreise je Station aus dem Tariffeed der offiziellen Qwello-Preissuche (täglich), Zuordnung über Adresse; Prüflink an jeder Qwello-Station"
  - fr-qualicharge: "OCPI-Tarife je Ladepunkt aus qualicharge-irve-ocpi-tarifs (Licence Ouverte 2.0), Vorrang vor Freitext"
  - lu-chargy: "Enovos-App an Chargy (AC) 0,568 €/kWh, Vorautorisierung 75 € als Kartenreservierung"

franken_preisluecken_2_19:   # 7 Orte (Nürnberg, Fürth, Erlangen, Forchheim, Bamberg, Frensdorf, Schweinfurt), 1.139 Stationen entdoppelt, 265 ohne bestätigten Preis
  - {betreiber: "reev GmbH", stationen: 38, lage: "AFIR-Preis seit > 2 Jahren unverändert (27 veraltet) bzw. 1–2 Jahre (10 ≈)", need: "aktuelle reev-Ad-hoc-Preise je Standortbetreiber (Preisblatt/Ladeseite) mit Stand"}
  - {betreiber: "Shell Recharge Solutions (DE)", stationen: 20, lage: "nur OCM, kein AFIR-Gegenstück ≤ 80 m", need: "Ad-hoc-Preis Shell Recharge an Partnerstandorten (z. B. Rathaus Burgebrach, Kirchplatz Forchheim) bzw. tatsächlicher Betreiber"}
  - {betreiber: "(Business Owner at Location)", stationen: 17, lage: "OCM ohne Betreiber (Aldi Süd, Kaufland, Denns, Hornbach u. a.)", need: "Betreiber je Standort klären (oft bereits als AFIR-Station > 80 m entfernt gemeldet)"}
  - {betreiber: "ChargePoint", stationen: 8, lage: "AFIR-Tarif von 2018/2024 (veraltet)", need: "aktuelle ChargePoint-Ad-hoc-Preise DE"}
  - {betreiber: "ALDI SE & Co. KG (Adelsdorf/Helmstadt)", stationen: 7, lage: "AFIR-Preis 1–2 Jahre unverändert (≈)", need: "aktuelle ALDI-SÜD-Ladepreise (Preisseite) mit Stand"}
  - {betreiber: "Tesla (Tesla-only charging, OCM)", stationen: 7, lage: "Destination Charger an Hotels", need: "Zugang/Kosten (meist Hotelgäste, oft kostenlos) – keine Preisrecherche nötig, ggf. Zugang"}
  - {betreiber: "Eviny / eCarUp / mblty / Q-Park / E.ON Drive", stationen: 14, lage: "AFIR ohne Preis", need: "offizielle Ad-hoc-Preise mit Stand"}
  - {betreiber: "Stadtwerke Baiersdorf, Stadt Forchheim, Stadt Bamberg, Stadtwerke Schweinfurt, Gemeinde Schwebheim", stationen: 12, lage: "nur OSM/AFIR ohne Preis", need: "kommunale Ladepreise (Satzung/Preisblatt)"}
  - {betreiber: "ChargeIT mobility, Charge & Fuel, ChargeNow (OCM-Kartenanbieter)", stationen: 15, lage: "OCM nennt Kartenanbieter, kein Betreiber; > 80 m von Registerstationen", need: "tatsächlicher Betreiber je Standort"}
  - {hinweis: "N-ERGIE und LadeVerbundPlus: keine Preislücken in den 7 Orten"}

zurueckgestellt_2_21:   # Quellen nicht zugänglich oder nicht belastbar – ohne weitere eigene Rechercheversuche
  - {betreiber: "Stadtwerke Leipzig (L-Strom.drive)", graue_stationen: 182, grund: "Preisblatt ab 01.01.2026 (AC 0,54 / DC 0,64 €/kWh) gilt für die Ladekarte; Ad-hoc-Preis nicht belegt; PDF vom Runner nicht abrufbar, l.de/elektromobilitaet ohne Ad-hoc-Angabe", need: "offizieller Ad-hoc-Preis (QR/Karte) mit Stand"}
  - {betreiber: "Hamburger Energiewerke Mobil", graue_stationen: 41, grund: "AFIR ohne Preis; nur Presseangaben (AC 0,59 €/kWh, Jan. 2026), keine offizielle Preisliste", need: "offizielle Ad-hoc-Preisliste"}
  - {betreiber: "REWAG Regensburg", graue_stationen: 60, grund: "nur Kartenpreise aus Presse (0,3999/0,45 €/kWh), kein Ad-hoc-Preis", need: "offizielle Ad-hoc-Preisliste"}
  - {betreiber: "RheinEnergie/TankE", graue_stationen: 40, grund: "Ad-hoc nur in App/QR-Seite angezeigt, keine Preisliste", need: "offizielle Ad-hoc-Preisliste"}
  - {betreiber: "TotalEnergies DE", graue_stationen: 75, grund: "standortabhängige Preise, nur Aktions- und Einzelstandortangaben", need: "–  (stationsabhängig, zurückgestellt)"}
  - {betreiber: "reev, ChargePoint, Shell Recharge", grund: "stationsabhängige Tarife der Standortbetreiber", need: "– (zurückgestellt)"}
  - {betreiber: "eze.network", graue_stationen: 528, grund: "Preis nur im optionalen EZE-App-Profil (seit 2.18); Ad-hoc an der Säule unbelegt", need: "Nutzerentscheidung: EZE-Profil in die eigenen Tarife aufnehmen"}

research_for_chatgpt:   # externe Recherche; Ergebnis: offizielle URL + Preis + Geltungsbereich + Stand
  - id: de-eze-agb
    why: "EZE: Abrechnungstakt der Zeitgebühr und ob sie für Lade- oder Standzeit gilt, ist auf app.eze.network nicht veröffentlicht; AGB nur in der App"
    need: "AGB/Preisblatt (PDF/URL) mit Zeitgebühr-Definition, Rundung, Zahlungsmitteln, Gültigkeitsdatum; Ad-hoc-Kartenzahlung an der Säule (Preis gleich App?)"
  - id: de-qwello-nutzung
    why: "Qwello-Tariffeed (tariff.qwello.eu/data/DE.json) ist öffentlich, aber nicht als Datenschnittstelle dokumentiert; qwello.de/de/terms und /de/charging-terms liefern ohne Cookie-Zustimmung keinen Text"
    need: "Nutzungsbedingungen bzw. Bestätigung, dass Weiterverwendung der Direktpreise zulässig ist; Gültigkeit für QR-/Kartenzahlung an der Säule; Abrechnungstakt der Infrastrukturgebühr"
  - id: lu-superchargy
    why: "Chargy-Seite nennt Enovos-Ad-hoc-Preis für die Chargy-Infrastruktur; SuperChargy (DC) nicht ausdrücklich"
    need: "offizieller Ad-hoc-Preis SuperChargy (Enovos/andere Anbieter) mit Stand"
  - id: lu-operatoren
    why: "Luxembourg Ville: 43 Ze-Watt-Stationen (IRVE-Meldung), Essent, Enovos ohne Preis"
    need: "Ze-Watt-Ad-hoc-Preise (LU), Zuordnung Enovos-OCM-Einträge zu Chargy"
  - id: fr-paris
    why: "Paris: Belib' seit 2.19 integriert; ohne Preis bleiben u. a. Indigo, Saemes, La borne bleue, Q-Park (IZIVIA), Métropolis"
    need: "offizielle Besucher-/Ad-hoc-Preise dieser Netze mit Stand; Belib': Zahlungswege für Besucher (App/Karte/QR)"
  - id: de-weitere
    why: "preislos in DE: Innogy/RWE-Altbestand (OCM, historisch), TotalEnergies, reev, ChargePoint, Hamburger Energiewerke, E.ON Drive, enercity"
    need: "offizielle Ad-hoc-Preisblätter (PDF/HTML) mit Gültigkeitsdatum"
  - id: it-pun
    why: "IT: Udine/Mestre < 5 %; PUN veröffentlicht Ladepunkte mit Preisen"
    need: "maschinenlesbarer Abruf (API/Download) und Nutzungsbedingungen"
  - id: dk-nap
    why: "DK: Kopenhagen ~1 %"
    need: "dänischer NAP (Vejdirektoratet) für AFIR-Stations-/Preisdaten, Zugang/Lizenz"
  - id: ch-joya-ekz
    why: "CH: JOYA, EKZ ohne Preis im BFE-Feed"
    need: "offizielle Preisangaben bzw. Grund für fehlende Preise im BFE-Feed"
  - id: at-daemobil
    why: "da emobil Tarifseite liefert auch im Headless-Browser nur die Cookie-Information; laut Vorrecherche Stand 05/2025 (wäre ohnehin veraltet)"
    need: "aktuelles PDF-Preisblatt (2026) mit Gültigkeitsdatum"

user_decisions:
  - e-control-registrierung (AT, amtliche Preise)
  - mobilithek-abonnement (DE, AFIR-Preise und Belegung; dyn-eRound enthält dynamische Preise u. a. für eze.network)
  - be-nap-token (BE: nap-be.eco-movement.com DATEX II statisch+dynamisch mit Ad-hoc-Preisen; kostenlos, Token zur Ratenbegrenzung -> Registrierung nötig)
  - pl-eipa-registrierung (PL: EIPA JSON inkl. dynamic.json mit Preisen; Zugang nach Registrierung, Stundenlimit)
  - qwello-feed (weiterführen oder per Repository-Variable QWELLO_FEED=paused abschalten; Nutzungsbedingungen siehe de-qwello-nutzung)
  - kilowatt-index-freigabe (Tesla-Preise automatisch bestätigen)

technical_todo:
  - gne-zonen: "Zonenzuordnung über Standortnamen/Steckdosennummern; benötigt Abgleich mit OCM-Referenzen – derzeit Obergrenze über alle Zonen"
  - fr-dynamique: "qualicharge-irve-dynamique (Belegung je Ladepunkt, teils veraltete Zeitstempel) – Einbindung wie NDW-Belegung möglich"
  - cz-register: "MPO-Register (monatliche XLSX, 3.800 Stationen: Adresse, GPS, Betreiber, Leistung, Stecker, Öffnungszeiten, keine Preise) – als Infrastrukturquelle einbindbar"
  - fr-zeitdeckel: "OCPI max_duration bei Zeitpreisen (z. B. Electra 20 €/h bis 310 min) wird nicht als Deckel abgebildet – Zeitkosten bei sehr langen Sitzungen konservativ zu hoch"
```
