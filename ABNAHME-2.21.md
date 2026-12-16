# Abnahme 2.21.0 – graue Stationen nach Betreiber (16.12.2026)

Emulation (Playwright/Chromium), keine echte Geräteprüfung. Vorher 2.20.2 (`main`) und nachher 2.21 am selben Tag gegen dieselben Live-Daten; 19 deutsche Referenzorte, Modus ALL, 10 km, 50 kWh, Kernprofil (`tests/artifacts/coverage-europe-2.20.2-vorher.json`, `…-2.21-nachher.json`).

## Vorgehen
1. Graue Stationen der Messung 2.19 nach Betreiber gruppiert (`topUnpriced`, 19 Orte). Größte Gruppen: eze.network 528 (nur App-Profil), unbekannter Betreiber 206, Innogy 153, Stadtwerke Leipzig 182, TotalEnergies 75, Stromnetz Hamburg 64, be emobil 58, EnBW (D) 44, ladenetz.de 41, Vattenfall 41, Hamburger Energiewerke 41, RheinEnergie 40, REWAG 60.
2. Stationsunabhängige Tarife (SWL, HEnW, REWAG, RheinEnergie, TotalEnergies) je einmal gezielt gesucht: keine belastbare offizielle Ad-hoc-Preisliste → in `NEXT.md` (`zurueckgestellt_2_21`) dokumentiert, keine weiteren Versuche. Stationsabhängige Tarife (reev, ChargePoint, Shell Recharge) nicht einzeln geprüft.
3. Einzelauswertung nur der OCM/OSM-Grauen in 9 Großstädten (9.074 Stationen): historische Namen und Kartenanbieter liegen häufig 40–80 m neben derselben, bereits bepreisten Registerstation (z. B. Stromnetz Hamburg → Hamburger Energiewerke, be emobil → Berliner Stadtwerke, ladenetz.de → SWM, RheinEnergie → TankE).

## Gefundener Fehler und Korrektur
Die 2.19-Regel „Kartenanbieter-Name ≤ 80 m = Dublette“ (`ocmDuplicate`) galt nur in Ländern ohne amtliches Register. In DE/NL/CH/FR prüft `nearWide` (≤ 40 m jeder Betreiber, ≤ 150 m gleicher/unbekannter Betreiber) – Kartenanbieter- und historische Namen fielen dort durch. Neu (`aliasDuplicate`, für beide Prüfungen): Kartenanbieter-, historischer Name (Innogy/RWE, Vattenfall InCharge, Stromnetz Hamburg, be emobil, NewMotion) oder Betreiberfamilie (RheinEnergie/TankE) ≤ 80 m, gleiche Straße, keine Autobahn, gemeinsame Stromart. EnBW (D) → Stadtwerke Stuttgart bewusst nicht (Nachfolge nicht belegt).

## Ergebnis (entdoppelt, `tests/coverage-totals.mjs`)
| | 2.20.2 | 2.21 |
|---|---|---|
| Stationen DE (19 Orte) | 11.310 | 11.220 (−90 Dubletten) |
| bestätigt | 7.847 | 7.847 |
| Anteil bestätigt | 69,4 % | 69,9 % |
| ohne Preis | 3.072 | 2.997 |
| veraltet | 226 | 211 |

`tests/coverage-compare.mjs`: 0 besser (Schwelle), 19 gleich, **0 Regression**. Größte Bereinigung: Berlin −27, Hamburg −27, München −16. Franken: je −1 (Nürnberg, Fürth, Erlangen, Bamberg, Schweinfurt).

## Tests
`node --test tests/*.test.mjs` 156 bestanden (neu `q221`: reale Paare, Schutzfälle); Pipeline-Tests, Tesla-Seite synchron; Browser siehe Bericht.
