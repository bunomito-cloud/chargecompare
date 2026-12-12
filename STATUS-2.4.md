# ChargeCompare 2.4 – Live-Ladeplatzbelegung: Zwischenstand

Stand: 12.12.2026. Die Mobilithek-Anbindung ist weiterhin zurückgestellt; dafür wurde kein Code geändert. Hinweis: Die App-Version 2.4 enthält stattdessen die Infrastruktur-Erweiterung (siehe `ABNAHME-2.4.md`); die Belegung folgt in einer späteren Version.

## Ergebnis der Machbarkeitsprüfung

| Angebot | Inhalt | Lizenz / Freigabe | Zugang |
|---|---|---|---|
| Tesla dynamisch – Mobilithek 953843379766972416 | Belegung je Ladepunkt in Deutschland, DATEX II v3, Lieferung bei Änderung | CC0, ohne Freigabe durch Tesla | Mobilithek-Abo, Abruf mit Maschinenzertifikat (mTLS, Port 8443) |
| Tesla statisch – Mobilithek 953828817873125376 | Standorte und Ladepunkte zur Zuordnung | CC0 | wie oben |
| EnBW dynamisch (data.gov.de: afir-recharging-dyn-enbwmobility) | Belegung | noch zu prüfen | voraussichtlich derselbe Mobilithek-Weg |
| Ladekrone | nutzt Teslas dynamische Daten nur für Preise | – | veröffentlicht keine Belegung |

Architektur: Den Abruf übernimmt nur die GitHub Action, mit dem Zertifikat als Secret. Sie veröffentlicht eine Statusdatei für die App. Keine Zugangsdaten im Repository, keine Kosten. Die Aktualität ist begrenzt (geplanter Lauf etwa alle 15–30 Minuten, nicht live).

## Zwischenstand Nutzer

- [x] Registrierung bei der Mobilithek
- [ ] Freigabe der beantragten Organisation durch die Mobilithek (ausstehend)
- [ ] Maschinenkonto und Zertifikat (.p12) anlegen
- [ ] Abos: Tesla dynamisch, Tesla statisch, optional EnBW dynamisch; Subscription-IDs notieren
- [ ] GitHub-Secrets: `MOBILITHEK_CERT_P12_BASE64`, `MOBILITHEK_CERT_PASSWORD`, `MOBILITHEK_SUBSCRIPTIONS`

## Fortsetzung

Erst nach ausdrücklicher Freigabe durch den Nutzer:

1. Echter Testabruf für Tesla Fürth und einen weiteren deutschen Ladepark.
2. Bei Erfolg die Integration gemäß Auftrag 2.4.
3. Regression und Veröffentlichung.

## Vorbereitete Architektur (noch nicht umgesetzt, keine simulierten Daten)

1. **Secrets** (nur in GitHub, nie im Code):
   - `MOBILITHEK_CERT_P12_BASE64`, `MOBILITHEK_CERT_PASSWORD`, `MOBILITHEK_SUBSCRIPTIONS` (JSON, z. B. `{"tesla_dyn":"<ID>","tesla_stat":"<ID>","enbw_dyn":"<ID>"}`)
   - Bei der Variante „privates Entwicklungsrepository“ (siehe `SICHERHEIT.md`) liegen sie dort.
2. **Abruf in der Action** (`pipeline/build_de_status.py`, neu):
   - `.p12` nur im Arbeitsspeicher bzw. im temporären Verzeichnis des Runners entpacken.
   - Pull über `https://mobilithek.info:8443/mobilithek/api/v1.0/subscription?subscriptionID=…` mit `Accept-Encoding: gzip` und `If-Modified-Since`.
   - Deltas der Reihe nach anwenden (DATEX II v3, AFIR-Recharging-Dynamic).
   - Ohne Secrets wird der Schritt übersprungen und die App zeigt „Status unbekannt“ wie heute.
3. **Zählung:**
   - je physischem Ladepunkt (`refillPoint`/EVSE), nie je Stecker: mehrere Stecker an einem Ladepunkt zählen einmal;
   - je Station `[frei, belegt, außer Betrieb, unbekannt]` getrennt nach DC/AC, dazu die jüngste Meldezeit;
   - gleiches Format wie die NL-Statusdaten (`st`), damit die vorhandene App-Logik (`stationStatus`) unverändert greift.
4. **Zuordnung:**
   - Tesla-Stationen über die Standort-IDs der statischen Daten, die auch die Ladekrone-Kacheln verwenden (`tesla:<uuid>`);
   - nur bei eindeutiger ID, sonst „unbekannt“.
5. **Ausgabe und Aktualität:**
   - `app/data/de-status/<kachel>.json` mit Zeitstempel der Mobilithek-Lieferung;
   - Lauf etwa alle 15–30 Minuten, ohne Pages-Neubau der übrigen Daten;
   - in der App gilt eine Belegung nur bis 90 Minuten Alter als aktuell.
6. **Abnahme:**
   - zuerst ein echter Abruf für Tesla Fürth und einen weiteren deutschen Ladepark, protokolliert mit Zeitstempel;
   - erst danach die App-Anzeige („0,29 €/kWh | 6/12 frei“), der Aktualisieren-Button und die Regression.
