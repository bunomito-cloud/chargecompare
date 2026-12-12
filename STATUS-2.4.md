# ChargeCompare 2.4 – Live-Ladeplatzbelegung: Zwischenstand

Stand: 12.12.2026. Die App bleibt unverändert auf Version 2.3. Für 2.4 wurde kein Code geändert.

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
