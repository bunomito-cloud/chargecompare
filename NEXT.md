# NEXT – offene Arbeiten (maschinenlesbar, Stand 2.17)

```yaml
research_for_chatgpt:   # externe Recherche (Arbeitsteilung laut CLAUDE.md); Ergebnis: offizielle URL + Preis + Geltungsbereich
  - id: de-eze-qwello
    why: "DE: größte preislose AFIR-Betreiber (eze.network 523, Qwello 397 Stationen in 19 Orten)"
    need: "offizielle Ad-hoc-Preisliste (€/kWh, Start-/Blockiergebühr, gültig ab) oder Bestätigung, dass Preise nur im AFIR-Feed (Mobilithek) gemeldet werden"
  - id: de-afir-preise-mobilithek
    why: "Mobilithek-AFIR-Feed enthält gemeldete Ad-hoc-Preise aller AFIR-pflichtigen Betreiber; Anbindung vorbereitet (MOBILITHEK.md)"
    need: "Nutzerentscheidung: Zertifikat/Abonnement anlegen (keine Kosten laut Mobilithek)"
  - id: de-weitere
    why: "preislos in DE: reev 109, TotalEnergies 75, ChargePoint 58, Hamburger Energiewerke 41, E.ON Drive 24, enercity 30"
    need: "offizielle Ad-hoc-Preisblätter (PDF/HTML) mit Gültigkeitsdatum"
  - id: pl-eipa
    why: "PL: 3–20 % Abdeckung; nationales Register EIPA (UDT) führt Preise"
    need: "öffentliche API-Dokumentation, Lizenz, Zugang ohne Registrierung?"
  - id: cz-register
    why: "CZ: 0 bestätigte Preise (Prag, Pilsen)"
    need: "nationales AFIR-Register/NAP mit Preisen (MPO / Ministerstvo dopravy), Lizenz"
  - id: dk-nap
    why: "DK: Kopenhagen 1,3 %"
    need: "dänischer NAP (Vejdirektoratet) für AFIR-Stations-/Preisdaten, Zugang/Lizenz"
  - id: be-nap
    why: "BE: Brüssel 2,9 %, Antwerpen 5,2 %"
    need: "belgischer NAP (transportdata.be) bzw. regionale Open Data mit Preisen"
  - id: lu-chargy
    why: "LU: 1,4 %"
    need: "offizieller Chargy-Tarif 2026 (Creos/Luxemburg) und Betreiberzuordnung"
  - id: it-pun
    why: "IT: Udine/Mestre < 5 %; PUN (piattaformaunicanazionale.it) veröffentlicht Ladepunkte mit Preisen"
    need: "maschinenlesbarer Abruf (API/Download) und Nutzungsbedingungen"
  - id: at-daemobil
    why: "da emobil Tarifseite nur mit Cookie-Einwilligung (JavaScript) abrufbar"
    need: "PDF-Preisblatt oder anderweitig zugängliche Tarifquelle"
  - id: ch-joya-ekz
    why: "CH: JOYA 39, EKZ 27 ohne Preis"
    need: "offizielle Preisangaben bzw. Grund für fehlende Preise im BFE-Feed"

user_decisions:
  - e-control-registrierung (AT, amtliche Preise)
  - mobilithek-abonnement (DE, AFIR-Preise und Belegung)
  - kilowatt-index-freigabe (Tesla-Preise automatisch bestätigen)

technical_todo:
  - gne-zonen: "Zonenzuordnung über Standortnamen/Steckdosennummern; benötigt Abgleich mit OCM-Referenzen (Steckdosennummern in OCM nicht gemeldet) – derzeit Obergrenze über alle Zonen"
  - osm-pipeline: "neue Merkmale (barrier, access:conditional, parking:fee:conditional, ref, operator:wikidata) erscheinen nach dem nächsten wöchentlichen POI-Lauf"
```
