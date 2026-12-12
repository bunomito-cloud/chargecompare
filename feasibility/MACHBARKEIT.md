# Machbarkeitsprüfung Daten (Stand 2026-12-12, praktisch abgerufen)

| Land | Standorte | Preise | Quelle / Zugang | Befund |
|---|---|---|---|---|
| DE | ja | ja, Ad-hoc, stündlich | Mobilithek AFIR (19 Angebote, CC0/CC-BY) via offenes Projekt *Ladekrone* (MIT), JSON-Kacheln 0,25°, `uekala.github.io/ladekrone/v1` (CORS *) | 88.945 Stationen, 78.006 mit Preis (meta.json 2026-12-11T16:45Z). Bamberg-Kachel 199_43: 227 Stationen, 225 mit Tarif (EnBW 0,79 €/kWh + 0,24 €/min ab 30 min). |
| DE Tesla | ja | nur Ad-hoc (Fremdfahrzeug/ohne Konto) | Tesla AFIR (CC0) | Fürth Seeackerstr.: 0,65 (08–20), 0,58 (20–24), 0,34 (0–4), 0,40 (4–8). **Tesla-Fahrertarif nicht enthalten** → UNBEKANNT bis Erfassung aus Tesla-App. |
| NL | ja | ja, OCPI, täglich | NDW Open Data `charging_point_*_ocpi.json.gz` (kein CORS → Pipeline) | 89.841 Standorte; 189.799/226.347 Konnektoren mit auflösbarem Tarif. MwSt-Semantik je CPO uneinheitlich (Shell 0,7025 = „€0,70“ inkl.; Fastned 0,6364 unklar) → HINWEIS mit Spanne. |
| AT | ja (OCM) | Freitext OCM, sonst Recherche | E-Control-API liefert Preise, braucht aber kostenlose Registrierung (401 ohne Key) | Wien 17 DC≥50 kW, 11 mit Preistext; Innsbruck 15/13. |
| IT | ja (OCM) | Freitext OCM, sonst Recherche | PUN hat keine offene API (nur interne AWS-Amplify-Anbindung → nicht genutzt) | Bozen 21 DC≥50 kW, 1 mit Preistext. |
| HR | ja (OCM) | Freitext, teils veraltet (HRK) | OCM | Zagreb 18 DC≥50 kW. HRK-Preise ⇒ VERALTET (Euro seit 2023). |
| überall | — | — | Nominatim (Geocoding), OSRM (Route), OSM-Kacheln | funktionieren; Overpass über Sandbox-Proxy nicht erreichbar → nicht verwendet. |

## Entscheidung
Kernfunktion tragfähig: DE automatisch BESTÄTIGT, NL automatisch (teils HINWEIS). AT/IT/HR/ES: Standorte automatisch,
Preise über Betreibertarife mit belegtem Geltungsbereich (KI-Recherche, JSON-Import, 30 Tage gültig) + OCM-Freitext als HINWEIS.
Tesla-Fahrertarif: Erfassung aus Tesla-App pro Standort; bis dahin Ranking mit AFIR-Ad-hoc-Preis als Obergrenze (gekennzeichnet).
