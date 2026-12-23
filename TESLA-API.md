# Tesla-Fahrzeugschnittstelle – Entscheidungsvorlage (Stand 23.12.2026)
**Ergebnis:** Automatisches Auslesen von Akkustand und Position ist über Teslas Fleet API möglich, aber nicht mit einer reinen GitHub-Pages-Webseite. Nötig wären ein eigener Server, eine registrierte Tesla-Entwickleranwendung und die Zustimmung des Fahrzeughalters. Nichts davon wurde eingerichtet. Die Planung funktioniert vollständig mit eingegebenem Akkustand und gespeichertem Fahrzeugprofil.

## Voraussetzungen
| Punkt | Befund | Beleg |
|---|---|---|
| Anmeldung | OAuth; der Token-Austausch für Partneranwendungen verlangt `client_secret`. Das darf nie im Browser oder im öffentlichen Repository stehen → Server nötig. | [Third-Party Tokens](https://developer.tesla.com/docs/fleet-api/authentication/third-party-tokens) |
| Variante ohne Geheimnis | „Open Source Apps“ (PKCE) sind auf die Discovery-Stufe begrenzt; Eignung für Fahrzeugdaten **nicht geklärt**. | [Open Source Tokens](https://developer.tesla.com/docs/fleet-api/authentication/open-source-tokens) |
| Rechte | nur Lesen: `vehicle_device_data` (Akkustand), optional `vehicle_location`. Keine Befehlsrechte. | [Authentication](https://developer.tesla.com/docs/fleet-api/authentication/overview) |
| Direktzugriff aus dem Browser | laut Entwicklerbericht durch CORS gesperrt; keine offizielle Aussage gefunden | [tesla-cmd-api](https://github.com/eiannone/tesla-cmd-api) |
| Schlafendes Fahrzeug | Abfrage weckt es laut Nutzerberichten nicht, sondern meldet Fehler 408. Wecken wäre ein eigener, teurerer Aufruf und verbraucht Strom → **nicht vorsehen**. | [vehicle-command #551](https://github.com/teslamotors/vehicle-command/issues/551) |
| Fleet Telemetry | eigener dauerhaft erreichbarer Server und gekoppelter virtueller Schlüssel; für eine Reiseplanung überdimensioniert. Model 3 mit HW3: nicht ausdrücklich bestätigt gefunden. | [fleet-telemetry](https://github.com/teslamotors/fleet-telemetry) |
| Kosten | Abrechnung je Aufruf. Berichtete Preise von 2025: Fahrzeugdaten 0,002 $, Wecken 0,02 $; Monatsrabatt 10 $ je Konto. **Für 2026 nicht bestätigt**, vor einer Entscheidung auf der offiziellen Seite prüfen. | [Billing](https://developer.tesla.com/docs/fleet-api/billing-and-limits), [Teslemetry](https://teslemetry.com/blog/tesla-fleet-api-pay-per-use) |

## Falls gewünscht: kleinste sichere Architektur
Browser → eigener kleiner Server (hält Geheimnis und Token, nur Lese-Rechte) → Fleet API. Der Server gibt nur `{ socPct, at }` zurück, speichert keine Positionen, weckt das Fahrzeug nie und begrenzt Abrufe. In der App ist `app/js/vehicle.js` die einzige Anschlussstelle. Bei Ausfall bleibt die Eingabe von Hand.

## Vorbereitet, ohne Kosten und ohne Fahrzeugzugriff
Der Akkustand kann per Link übergeben werden: `…/#soc=63`, optional mit Zeitpunkt `&at=2026-06-10T08:00:00Z` (älter als 3 Stunden wird verworfen). Der Teil hinter `#` wird nicht an Server übertragen. Kein Zugriff auf das Fahrzeug, der Wert gilt als Angabe des Nutzers.

## Zu entscheiden
Nur falls automatisches Auslesen gewünscht ist: (1) Serverbetrieb samt Kosten, (2) Tesla-Entwicklerkonto mit Nutzungsbedingungen und Zahlungsangaben, (3) Zustimmung zu den Leserechten. **Empfehlung: vorerst nicht.** Der Nutzen ist eine gesparte Zahleneingabe, der Preis sind dauerhafter Betrieb und ein hinterlegter Fahrzeugzugang.
