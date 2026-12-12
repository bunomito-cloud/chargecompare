
## 9. Bewertung gegen die Anforderungen

| Anforderung | Ergebnis | Beleg |
|---|---|---|
| Machbarkeit vor App-Bau (Bamberg, Bozen, neuer Ort) | erfüllt | `feasibility/MACHBARKEIT.md` |
| Neue Orte ohne Code-/Datenpflege | erfüllt | Husum, PLZ 37073 (Göttingen), Salzburg, Meran, Madrid, Zagreb ohne Vorbereitung |
| DE: Standorte + aktuelle Preise | erfüllt | Abschnitt 1: 70–98 % der Stationen mit aktuellem Preis |
| NL | erfüllt (teils HINWEIS) | Amsterdam; MwSt-Angabe der Quelle teils unklar → mit Obergrenze gerechnet |
| AT / IT / HR / ES | **teilweise** | Standorte vollständig; Preise nur über Recherche/Erfassung/OCM-Freitext, meist HINWEIS oder VERALTET |
| Strecke über gesamte Route | erfüllt | Abdeckung km 0 bis Ziel; Mehrstopp-Plan Nürnberg–Venedig |
| Kein Ladestopp, wenn sinnvoll | erfüllt | Nürnberg–München mit 90 % |
| 3–5 Empfehlungen mit Begründung | erfüllt in DE/NL/Routen | AT/IT ohne belastbare Preise: bewusst keine Scheinempfehlung |
| Tesla-Fahrertarif getrennt | erfüllt | Ad-hoc-Preis für Fremdfahrzeuge getrennt; Fahrertarif ohne Erfassung = Obergrenze (HINWEIS) |
| Preis ↔ Zahlungsweg | erfüllt mit Einschränkung | AFIR meldet die Zahlungsart je Säule nicht → Zahlungsstatus HINWEIS |
| BESTÄTIGT/HINWEIS/VERALTET/UNBEKANNT | erfüllt | Unit-Tests 4/6, Abschnitte 1–4 |
| Unbekannt nie 0, veraltet nie im Ranking | erfüllt | Unit-Tests 3/6 |
| Gesamtkosten (Mehrweg, Gebühren, Vorkonditionierung, Verluste, Fremdwährung) | erfüllt | Unit-Tests 2/8, Kostenaufbau auf jeder Karte |
| Maut | **teilweise**: optionale Eingabe je Strecke in Originalwährung (mehrere Beträge, Umrechnung über Einstellungen → Wechselkurse), getrennt als Reisekosten ausgewiesen, nicht im Stationsranking (gleich für alle Optionen → keine Doppelzählung); fehlender Kurs wird angezeigt statt als 0 gerechnet. Live-Test Nürnberg–Venedig: `artifacts/toll-e2e.json` (Testbeträge, keine echten Tarife). Keine automatische Mautberechnung | siehe offene Punkte |
| Persistenz nach Neustart | erfüllt | Abschnitt 5 |
| Rechercheworkflow real getestet | erfüllt | Abschnitt 4 |
| Mobile Darstellung | erfüllt (Chromium iPhone-Emulation) | Screenshots; Safari/WebKit nicht verfügbar |
| Nutzbar auf dem iPhone | erfüllt: veröffentlicht unter https://bunomito-cloud.github.io/chargecompare/, Safari-Test vom Nutzer bestätigt | Abschnitt „Veröffentlichung“ |

## 10. Offene Punkte und bekannte Grenzen (ehrlich)

1. **Bereitstellung – erledigt am 12.12.2026 (siehe „Veröffentlichung“ unten); früherer Stand:**: Die Veröffentlichung über GitHub Pages ist freigegeben. Diese Sitzung darf aber kein GitHub-Repository anlegen: Öffentliche Repos sind gesperrt, und ein privates lehnt die GitHub-Integration mit „403 Resource not accessible by integration“ ab. Lösung in 3 Schritten: (a) Lege auf github.com ein leeres Repository `chargecompare` an (öffentlich, sonst gibt es kein Gratis-Pages). (b) Pushe den Code: ZIP entpacken, dann `git init && git add -A && git commit -m init && git branch -M main && git remote add origin https://github.com/<konto>/chargecompare.git && git push -u origin main`, oder hänge das Repo einer neuen Claude-Sitzung an, die das übernimmt. (c) Unter *Settings → Pages → Source* „GitHub Actions“ wählen. Die Action veröffentlicht dann `https://<konto>.github.io/chargecompare/`. Bis dahin läuft die App lokal (`python3 tests/serve.py app`). Geprüfte Alternative: Hosting als Claude-Artefakt scheidet aus, weil die Artefaktseite Abrufe zu fremden Hosts (Kartenkacheln, Geocoding, Routing, Preisdaten) und Service Worker per Sicherheitsrichtlinie blockiert. Eine App ohne Live-Daten wäre eine Schein-Live-Funktion. Erneuter Zugriffsversuch am 12.12.2026: Das Repository `chargecompare` existiert noch nicht.
2. **Tesla-Fahrertarif** wird von Tesla nicht offen veröffentlicht. Bis du ihn aus der Tesla-App erfasst, rechnet die App mit dem Ad-hoc-Preis für Fremdfahrzeuge als Obergrenze (HINWEIS). Dass der Fahrertarif nie höher ist, ist eine plausible, aber nicht belegte Annahme.
3. **Österreich/Italien/Kroatien/Spanien**: Es gibt keine frei nutzbare Preis-API (E-Control nur mit kostenloser Registrierung; die italienische PUN hat keine offene API). Preise kommen deshalb aus Recherche (KI-Prompt + Import), Vor-Ort-Erfassung (auch als Betreibertarif) oder OCM-Freitext. Neogy/Alperia (Südtirol): letzter belegter Stand Jan. 2026 → VERALTET.
4. **Zahlungsart je Säule** ist in AFIR nicht enthalten. Kartenterminal-Pflicht gilt laut AFIR für neue DC ≥ 50 kW seit 13.04.2024, Nachrüstung bestehender DC ≥ 50 kW im TEN-T-Netz bis 01.01.2027. Deshalb lautet der Zahlungsstatus HINWEIS.
5. **Öffnungszeiten** liefern AFIR-DE und OCM meist nicht („nicht gemeldet“); NDW teils.
6. **Maut** wird nicht automatisch berechnet (es gibt keine offene Maut-API). Du kannst Beträge je Strecke eingeben, sie erscheinen getrennt in den Reisekosten. Sie fallen für alle Optionen auf derselben Route gleich an. Ein Umweg mit Ab-/Auffahrt auf italienischen Autobahnen kann zusätzliche Maut kosten → bei Autobahn-Ladern in IT Umweg prüfen.
7. **Umweg-Berechnung**: echte Straßendistanzen (OSRM), Annahme hin = zurück; bei Rastanlagen der Gegenrichtung kann der Wert hoch ausfallen (z. B. ~80 km bei Affi).
8. **Fremddienste**: Der DE-Preisfeed hängt vom Open-Source-Projekt Ladekrone ab (MIT; Daten CC0/CC-BY). Ausfallsicherung: eigener Mobilithek-Zugang (Zertifikat) mit demselben Collector. OSRM-Demo, Nominatim und OSM-Kacheln sind für private, geringe Nutzung gedacht.
9. **Safari/WebKit** konnte hier nicht getestet werden → kurze Geräteprüfung nach Installation (siehe IPHONE.md).
10. Die Ladezeit ist eine Schätzung (≈ 65 % der Spitzenleistung im Mittel). Verbrauch und Temperaturaufschlag sind Szenario-Annahmen und keine Reichweitengarantie.

### Nachrecherche 12.12.2026 (Bozen, Zagreb, Madrid)
Gezielte Websuche nach aktuellen Ad-hoc-Preisen der Hauptbetreiber:
- **Neogy/Alperia (Bozen):** Der jüngste Beleg ist der Adiconsum-Bericht für Juni 2026 mit 0,45 €/kWh. Die AC/DC-Zuordnung ist dort nicht eindeutig. Übernommen als VERALTET. Bozen zeigt jetzt bei 18 von 21 Stationen diesen Orientierungspreis, rankt ihn aber nicht.
- **ELEN/HEP (Zagreb):** Die offizielle Preisliste vom 01.04.2025 nennt 0,78 €/kWh für über 50 kW. Eine spätere Erhöhung auf 0,86 €/kWh ist gemeldet, das Datum ist aber unklar. Übernommen als VERALTET.
- **Iberdrola (Madrid):** Gefunden wurden nur undatierte Drittangaben. Nicht übernommen.

Ergebnis: Für diese Betreiber gibt es keine aktuelle (≤ 30 Tage) belegte Preisquelle. Eine bessere Abdeckung ist nur durch Erfassung vor Ort oder eine offizielle Betreiberquelle möglich. Die App zeigt die alten Preise ausdrücklich als VERALTET und nicht als aktuell.

### Sicherheitsprüfung vor Veröffentlichung (12.12.2026)
Geprüft wurden alle 15 Commits der Git-Historie mit allen Dateiständen, einschließlich Testdaten, Protokollen, Prompts und Commit-Nachrichten. Gesucht wurde nach API-Schlüsseln, Tokens, Passwörtern, privaten Schlüsseln, `.env`- und Credential-Dateien, E-Mail-Adressen, Sitzungslinks und lokalen Zugangspfaden.

Ergebnis: Es sind keine Schlüssel oder Zugangsdaten enthalten. Der Open-Charge-Map-Schlüssel steht nur als Platzhalter `proxy-injected` in den Testskripten, der echte Schlüssel wird ausschließlich im Browser des Nutzers gespeichert. Der Commit-Autor ist `Claude <noreply@anthropic.com>`. Es gibt keine persönlichen Daten des Nutzers. Gefundene E-Mail-Adressen sind öffentliche Betreiber-Kontakte aus Open-Charge-Map-Rohdaten (`feasibility/`).

### Veröffentlichung (12.12.2026)
Die App ist live unter **https://bunomito-cloud.github.io/chargecompare/**. Sie wird über GitHub Actions bereitgestellt, Lauf 48972059543 mit Build und Deploy erfolgreich. Die NL-Daten werden täglich um 04:17 UTC neu gebaut.

Gegen diese Live-URL liefen erneut die vollständige Abnahme (alle Orte, Strecken und das Zahlungsprofil, alle bestanden, Zahlen wie oben), der Rechercheworkflow mit Neustart (identische Ergebnisse) sowie die Prüfung des Service Workers (aktiv, keine Konsolenfehler).

**Wichtig fürs iPhone:** Außerhalb von Deutschland und den Niederlanden braucht die App einen eigenen, kostenlosen Open-Charge-Map-Schlüssel (Einstellungen → Datenzugang, siehe IPHONE.md). Die Tests liefen mit einem Schlüssel, den die Testumgebung einsetzt. Er ist nicht im Code enthalten.

### Geräteprüfung (12.12.2026)
Der Nutzer hat bestätigt, dass der Link https://bunomito-cloud.github.io/chargecompare/ in Safari auf seinem iPhone funktioniert. Damit ist der offene Punkt „Safari auf echtem iPhone“ erledigt.

## Feststellung unlösbarer Hindernisse je 2.0-Anforderung (Stand 12.12.2026)

| 2.0-Anforderung | Stand | Hindernis / Beleg |
|---|---|---|
| Machbarkeit vor App-Bau | erfüllt | Commit `65af286` „Machbarkeitsprüfung Datenquellen“ (10:59 UTC) vor dem ersten App-Commit `ea348cf` (11:09 UTC) |
| Reale E2E-Tests aller Orte und Strecken | erfüllt | 22 Fälle gegen GitHub Pages bestanden (Tabelle oben) |
| Rechercheworkflow real getestet | erfüllt | Abschnitt 4 |
| Zahlungsart je Säule eindeutig | **unlösbar mit zulässigen Quellen** | AFIR-DE, NDW und OCM melden keine Zahlungsart je Säule, Kilowatt Index nur für Supercharger (Tesla-Konto). Die App zeigt den belegten Zahlungsweg (Tesla-Konto, Recherche-Eintrag) als BESTÄTIGT, sonst als HINWEIS |
| Öffnungszeiten | **unlösbar mit zulässigen Quellen** | AFIR-DE/OCM melden sie meist nicht. Die App zeigt „nicht gemeldet“ und nimmt nie 24/7 an |
| Maut ohne Doppelzählung | erfüllt soweit möglich; automatische Berechnung **unlösbar** | Für DE/AT/IT gibt es keine offene, kostenlose Maut-API. Die Eingabe in Originalwährung ist getrennt von den Ladekosten getestet (live: 31,30 € + 42,40 € = 73,70 €) |
| Fremdwährung | erfüllt | EZB-Kurse über die tägliche GitHub Action. Ohne Kurs: UNBEKANNT, nie 0 |
| Mobile Darstellung | erfüllt in iPhone-13-Emulation; Gerätetest **nur durch den Nutzer möglich** | Keine physischen Geräte in der Cloud-Umgebung. Der Nutzer hat Safari für 2.0 bestätigt |
| Nicht-Tesla-Preise AT/IT | **unlösbar ohne Nutzerschritt bzw. ohne Quelle** | E-Control: Registrierung durch den Nutzer nötig. PUN Italien: keine offene API |
