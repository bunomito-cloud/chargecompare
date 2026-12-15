# Preisabdeckung – dauerhafte Prüfung (ab 2.17)

**Skript:** `tests/coverage-europe.mjs` misst 43 Orte (DE 19, Nachbarländer 18, weitere 6), wahlweise AC, DC oder kombiniert. Die Bedingungen sind immer gleich:
- Kernprofil: Tesla, EWE Go, N-ERGIE, Bankkarten.
- 10 km Umkreis, 50 kWh, 15.12.2026 14:00.

**Je Ort und Modus erfasst:**
- Stationen und Preisqualität: bestätigt, unverbindlich, Obergrenze, veraltet, ohne Preis.
- Abdeckung in Prozent.
- Zugang: öffentlich, widersprüchlich, eingeschränkt, privat, unbekannt.
- Stationen mit Live-Belegung.
- Ursachen fehlender Preise und die häufigsten preislosen Betreiber.
- Status der Datenquellen.

```
CC_URL=<App-URL> SET=all MODES='ALL;DC' LABEL=<version> node tests/coverage-europe.mjs   # ca. 60–80 min
node tests/coverage-compare.mjs tests/artifacts/coverage-europe-<ref>.json tests/artifacts/coverage-europe-<neu>.json [--md]
```

**Referenz:**
- Ausgangsstand: `tests/artifacts/coverage-europe-2.16-ref.json` (2.16.0 plus Testschnittstelle).
- Ab 2.17: `coverage-europe-2.17.json`.
- Beabsichtigte Verschlechterungen, z. B. Preise, die korrekt als veraltet markiert sind, stehen in `tests/artifacts/coverage-expected.json`.

## Einordnung durch `coverage-compare.mjs`
| Einordnung | Kriterium | Bedeutung |
|---|---|---|
| besser | Abdeckung +2 Prozentpunkte oder +5 bestätigte Preise | Verbesserung |
| quelle-ausfall | eine Datenquelle meldet im neuen Lauf FEHLER | vorübergehender Ausfall, erneut messen |
| quelldaten | Stationszahl weicht um mehr als 3 % ab | veränderte Quelldaten, einzeln prüfen |
| tarif-ausgelaufen | mehr „veraltet“ bei gleicher Stationszahl | Tarif oder Preisstand abgelaufen |
| korrektur | in `coverage-expected.json` dokumentiert | fachlich beabsichtigt |
| **REGRESSION** | sonst | Software-Regression verdächtig; Exit-Code 1 |

**Läufe:** Nur bei Versionsabnahmen manuell starten. Keine dauerhaften CI-Läufe, um die öffentlichen Dienste zu schonen.
