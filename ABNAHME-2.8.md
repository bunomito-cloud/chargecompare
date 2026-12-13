# Abnahme 2.8 – persönliche Ladekarten und Vertragstarife

Stand 13.12.2026. Vorher gesichert: `sicherung-2.7-stabil` (2.7.3).

## Machbarkeit der automatischen Tarifversorgung (je Anbieter)

| Anbieter | Befund | Umsetzung |
|---|---|---|
| Tesla | Fahrertarif je Supercharger (Kilowatt Index, Abruf seit 13.12. ausgesetzt – s. 2.7) | unverändert über Zahlungsprofil „Tesla-Konto“ |
| **EWE Go** | Tarifseite: eigene Stationen 0,52 €/kWh, Partnerstationen 0,62 €/kWh, AC = DC, keine Grundgebühr, Blockiergebühr nur Partner (ab 240 min 0,10 €/min, max. 24 €) | eigenes Netz (Betreiber „EWE Go GmbH“) zugeordnet; **täglich auf ewe-go.de/ladetarif automatisch bestätigt** (Lauf 13.12.: „Seite nennt 0,10, 0,52, 0,62“) → BESTÄTIGT |
| **EnBW mobility+** | Tarif S 0,56 €/kWh an EnBW-Stationen (Pressemitteilung; Aktion 0,51 bis 30.09.2026 beendet); Fremdnetz 0,56–0,89 je Ladepunkt; M/L widersprüchlich bzw. nicht gefunden | S zugeordnet (Betreiber „ENBW“/„EnBW“); Tarifseite lädt Preise per JavaScript → automatisch nicht prüfbar → HINWEIS mit Prüfdatum; M/L wählbar, aber „Preis nicht zuordenbar“ |
| **IONITY** | Passport Motion 0,49 €/kWh + 5,99 €/Monat, Power 0,39 €/kWh + 11,99 €/Monat (Presse); Preisanpassung 07/2026 | eigenes Netz zugeordnet; automatische Prüfung der Passport-Seite fand die Werte (außer 0,39) nicht → **vorsorglich aus dem Vergleich** (VERALTET „Tarifseite nennt hinterlegten Preis nicht mehr“), bis die Angabe bestätigt/aktualisiert ist |
| **Aral pulse** | Klassik ab 01.07.2026: AC 0,47 / DC ≤ 50 kW 0,52 / HPC 0,62 €/kWh (Presse) | eigenes Netz (Betreiber „Aral pulse“) je Leistungsstufe zugeordnet → HINWEIS; Extra-Tarif widersprüchlich → nicht zugeordnet |
| MAINGAU Autostrom | Preisstufe 0,52–0,82 €/kWh je Betreiber des Ladepunkts; Zuordnung nicht veröffentlicht | wählbar; an Stationen nur Hinweis mit Spanne, nie im Vergleich |
| Ladeverbund Plus | keine veröffentlichte Preisliste gefunden | wählbar; „Preis nicht belegt“ |
| Shell Recharge, Electroverse, Plugsurfing, Chargemap, ChargePoint | Roaming; Preis nur je Ladepunkt in der jeweiligen App (geschützt) | wählbar; „Preis je Ladepunkt nur in der App“, nie im Vergleich, keine automatisierte Übernahme |

Weitere Anbieter: Eintrag im Katalog `app/data/contracts/catalog.json` (Anbieter → Tarife → Regeln: Geltungsbereich eigenes Netz/Partner, Betreiber-Muster, AC/DC, Leistungsstufe, Preis, Grundgebühr, Blockiergebühr, Quelle, Prüfdatum, optional `verify`). Keine Codeänderung nötig.

## Regeln

- Zuordnung zu einer Station nur, wenn der im amtlichen Register (AFIR/NDW) gemeldete Betreiber zum eigenen Netz des Anbieters gehört und Stromart/Leistung passen. Eine Ladekarte heißt nicht, dass jede Station nutzbar ist; Partner-/Roamingpreise werden nie einer Station zugeordnet.
- Status: amtliche Tarifseite automatisch bestätigt (≤ 10 Tage) → BESTÄTIGT; Seite weicht ab → VERALTET (nicht im Vergleich); sonst HINWEIS mit Prüfdatum, nach 120 Tagen VERALTET.
- Vergleich je Station über alle bekannten nutzbaren Tarife (Ad-hoc, Tesla, persönliche Verträge); günstigster wird bewertet und auf Karte/Marker/Empfehlung/Gesamtkosten/Route angezeigt; alle weiteren aufklappbar. Grundgebühren werden genannt, nicht je Ladevorgang eingerechnet.
- Filter: alle Tarife · nur Stationen mit meinen Ladekarten · nur Ad-hoc-Angebote.
- Profil nur lokal (Einstellungen), im bestehenden Export/Import enthalten; keine Kunden-/Kartennummern.

## Referenzfall EWE Go, Nürnberger Straße 42a, 91522 Ansbach

AFIR (13.12.2026): Betreiber „EWE Go GmbH“, 2 × DC 150 kW, Ad-hoc 0,85 €/kWh. Tarifseite (automatisch geprüft): eigene Station 0,52 €/kWh.
- ohne Tarif: 0,85 €/kWh, 50 kWh = 42,50 €
- mit EWE-Go-Tarif: 0,52 €/kWh, 50 kWh = 26,00 € → Ersparnis 16,50 €; keine Blockiergebühr (nur Partnerstationen)
Allgemeine Logik, keine Sonderlösung (Unit-Test mit dem echten AFIR-Datensatz, `tests/fixtures/ewego-ansbach.json`).

## Tests

| Test | Ergebnis |
|---|---|
| Unit 60/60 (neu: contracts28 – Ansbach 0,85 → 0,52, 42,50 → 26,00 €, Ersparnis 16,50 €; Ad-hoc-Modus; Partner nie zugeordnet; Aral-Leistungsstufen; IONITY-Grundgebühr; Statusregeln) | bestanden |
| acceptance28 lokal (iPhone-Emulation): Ansbach ohne/mit Ladekarte, 12 Anbieter wählbar, Karte „Dein Tarif“ + Ersparnis, Marker 0,52, Filter Ad-hoc/meine Ladekarten, Export ohne Schlüssel, Datenerhalt | ALLE OK |
| acceptance26/27 lokal | bestanden |
| **Live-Regression einmalig** (Version 2.8, 13.12.2026): acceptance28, 27, 26, 25, 24, 23, 23s, 22, 21, Grundabnahme (alle Orte, 3 Strecken), resilience, storage | **12/12 bestanden**; resilience nach einer Wiederholung (Nominatim und Photon in der Testumgebung kurzzeitig gleichzeitig nicht erreichbar) |
| Tarifprüfung im Veröffentlichungslauf | EWE Go bestätigt; EnBW nicht prüfbar (Preise per JavaScript); IONITY Passport abweichend → vorsorglich nicht im Vergleich |

Kein Test auf einem echten Gerät durch mich. Keine Geofabrik-Neuaufbereitung ausgelöst (keine Pipeline-Änderung an `build_poi.py`).
