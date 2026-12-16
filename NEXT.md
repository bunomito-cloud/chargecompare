# NEXT – offene Arbeiten (maschinenlesbar, Stand 2.18)

```yaml
erledigt_2_18:
  - de-eze: "EZE-App-Profil (0,38 €/kWh + 1,20 €/h bzw. 0,60 €/h nach Ladebeginn), CI-Prüfung über gerenderte Seite"
  - de-qwello: "Direktpreise je Station aus dem Tariffeed der offiziellen Qwello-Preissuche (täglich), Zuordnung über Adresse; Prüflink an jeder Qwello-Station"
  - fr-qualicharge: "OCPI-Tarife je Ladepunkt aus qualicharge-irve-ocpi-tarifs (Licence Ouverte 2.0), Vorrang vor Freitext"
  - lu-chargy: "Enovos-App an Chargy (AC) 0,568 €/kWh, Vorautorisierung 75 € als Kartenreservierung"

research_for_chatgpt:   # externe Recherche; Ergebnis: offizielle URL + Preis + Geltungsbereich + Stand
  - id: de-eze-agb
    why: "EZE: Abrechnungstakt der Zeitgebühr und ob sie für Lade- oder Standzeit gilt, ist auf app.eze.network nicht veröffentlicht; AGB nur in der App"
    need: "AGB/Preisblatt (PDF/URL) mit Zeitgebühr-Definition, Rundung, Zahlungsmitteln, Gültigkeitsdatum; Ad-hoc-Kartenzahlung an der Säule (Preis gleich App?)"
  - id: de-qwello-nutzung
    why: "Qwello-Tariffeed (tariff.qwello.eu/data/DE.json) ist öffentlich, aber nicht als Datenschnittstelle dokumentiert"
    need: "Nutzungsbedingungen bzw. Bestätigung, dass Weiterverwendung der Direktpreise zulässig ist; Gültigkeit für QR-/Kartenzahlung an der Säule"
  - id: lu-superchargy
    why: "Chargy-Seite nennt Enovos-Ad-hoc-Preis für die Chargy-Infrastruktur; SuperChargy (DC) nicht ausdrücklich"
    need: "offizieller Ad-hoc-Preis SuperChargy (Enovos/andere Anbieter) mit Stand"
  - id: lu-operatoren
    why: "Luxembourg Ville: 43 Ze-Watt-Stationen (IRVE-Meldung), Essent, Enovos ohne Preis"
    need: "Ze-Watt-Ad-hoc-Preise (LU), Zuordnung Enovos-OCM-Einträge zu Chargy"
  - id: fr-paris
    why: "Paris: TotalEnergies (495), IZIVIA (290), Bouygues/Belib' (281) ohne Registertarif und ohne lesbaren Freitext"
    need: "offizielle Ad-hoc-Preise Belib' (Paris), IZIVIA, TotalEnergies France mit Stand"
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
