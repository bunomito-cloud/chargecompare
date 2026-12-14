# Plausibilitätsprüfung Langstrecke Nürnberg – Venedig (14.12.2026)

**Gegenstand:** die im 2.12-Bericht ausgewiesenen Ladekosten für Hin- und Rückfahrt.
- Über den Brenner (Route A): 31,10 + 44,61 = **75,71 € ≈ 76 €**.
- Über Udine (Route B): 36,66 + 42,94 = **79,60 € ≈ 80 €**.

**Grundlage**
- Ladeplanung der App (`core.js planStops`/`costOf`) mit den Stopps und Preisen aus dem Live-Lauf.
- Eigene Nachrechnung: `tests/route213w.mjs`, Ergebnis in `tests/artifacts/route213-5c-live.json`.

## Ergebnis in Kürze

1. **Rechnerisch korrekt.** Die Nachrechnung reproduziert die 2.12-Werte auf ±0,30 €. Beispiel A hin: 30,84 € nachgerechnet gegenüber 31,10 € ausgewiesen; die Abweichung entsteht durch Rundung und Umweg.
2. **Als Winterwert bei 5 °C nicht plausibel, weil zu niedrig.** Der 2.12-Lauf rechnete
   - **ohne Temperaturangabe** mit 16,0 statt 17,6 kWh/100 km,
   - **ohne Ladeverluste** (App-Standard 0 %),
   - **ohne Vorkonditionierung** und
   - **ohne Nachladung am Urlaubsort**: Die Rückfahrt startet wieder mit 80 %, obwohl man in Venedig mit etwa 22 % ankommt.
3. **Neuberechnung bei 5 °C** (Live-Lauf, App 2.13.0):

| Ladekosten für Hin- und Rückfahrt | Brenner | Udine |
|---|---|---|
| Bisher ausgewiesen (16 kWh/100 km, kein Verlust) | 75,71 € | 79,60 € |
| 5 °C laut App (17,6 kWh/100 km, Vorkonditionierung 1,5 kWh je Stopp, Verlust 0 %) | 40,00 + 42,92 = **82,92 €** | 44,41 + 50,46 = **94,87 €** |
| zusätzlich 10 % Ladeverlust (Annahme) | 44,44 + 47,45 = **91,89 €** | 49,34 + 56,07 = **105,41 €** |
| zusätzlich Nachladen in Venedig von 22 auf 80 % (37,2 kWh bezahlt, Preis 0,43–0,55 €/kWh = Annahme) | **≈ 108–112 €** | **≈ 121–126 €** |

Nicht enthalten sind die Ladung zu Hause vor der Abfahrt (0 → 80 % bzw. Rückladung nach der Heimkehr, 33,5–37,2 kWh zum eigenen Haushaltstarif), Maut und Vignette.

**Fazit**
- Die 76 € bzw. 80 € sind keine vollständigen Reisekosten. Es sind die Kosten der Ladestopps unterwegs unter Sommer-/Standardannahmen.
- Für eine Winterfahrt bei 5 °C sind unterwegs etwa **83–92 €** (Brenner) bzw. **95–105 €** (Udine) realistisch.
- Mit Nachladung am Urlaubsort sind es etwa **108–112 €** bzw. **121–126 €**.

Die App plant bei 5 °C für A auch andere Stopps:
- A hin: 4 statt 3 Stopps.
- A zurück: Der Neogy-Stopp bei km 244 wäre mit 4 % Ankunft unter der 10-%-Grenze und wird durch frühere Stopps ersetzt.
- Die 2.12-Pläne sind also nicht 1:1 auf den Winter übertragbar.

## Angesetzte Werte und Annahmen

| Größe | Wert | Herkunft |
|---|---|---|
| Nutzbare Akkukapazität | 57,5 kWh | App-Standardprofil (änderbar). **Annahme**: Tesla veröffentlicht keine nutzbare Kapazität. Bitte bei Bedarf eigenen Wert in den Einstellungen eintragen. Eine Minderung der Kapazität bei Kälte ist nicht modelliert. |
| Grundverbrauch | 16,0 kWh/100 km | App-Standardprofil, **Annahme**, kein Messwert des Fahrzeugs. Bei 120–130 km/h kann der reale Wert höher liegen; der eigene Durchschnitt aus dem Fahrtenbuch des Fahrzeugs ist vorzuziehen. |
| Winterverbrauch 5 °C | 16,0 × 1,10 = **17,6 kWh/100 km** | App-Modell: +1 % je Grad unter 15 °C, höchstens +30 %. Vereinfachung, **Annahme** |
| Start / Ziel | 80 % = 46,0 kWh / mindestens 20 % = 11,5 kWh (geplant ≈ 22 % = 12,5 kWh) | Eingaben des Laufs |
| Laden je Stopp | höchstens bis 90 %, Ankunft mindestens 10 %, Mindestmenge 5 kWh | App-Regeln |
| Vorkonditionierung | 1,5 kWh je DC-Stopp unter 10 °C | App-Standard, **Annahme** |
| Ladeverluste | 0 % (App-Standard) bzw. 10 % | **Annahme**; keine Herstellerangabe. Gemessen wird an der Säule, bezahlt wird die gemessene Menge. |
| Höhenprofil (Brenner ≈ 1 370 m) | nicht modelliert | Grobe **Annahme** bei 1,9 t: 100 Höhenmeter ≈ 0,5 kWh. Den Anstieg Innsbruck → Brenner (≈ 4 kWh) gewinnt man bergab großteils zurück. Netto (Nürnberg ≈ 300 m → Venedig ≈ 0 m) etwa ±1,6 kWh je Richtung. |
| Preise | aus den Live-Daten | Stopps bei Tesla in AT/IT sind „unverbindlich“. ¹ = Preis des 4. Stopps aus der Gesamtsumme der App zurückgerechnet. |

## Energiebilanz je Fahrtrichtung bei 5 °C (Stopps laut App-Plan 2.13.0)

### 5 °C, Ladeverlust 0 % (wie App)

**A hin (Brenner) 702 km** – Start 80 % = 46,0 kWh, Ziel ≥ 20 %
| Ladestopp km | Abschnitt km | Verbrauch kWh | Ankunft % | in Akku geladen kWh | Abfahrt % | bezahlt kWh (inkl. 1,5 kWh Vorkond.) | €/kWh | Kosten € |
|---|---|---|---|---|---|---|---|---|
| 152 | 159 | 28.0 | 31 | 33.8 | 90 | 35.3 | 0.264 | 9.32 |
| 292 | 140 | 24.7 | 45 | 26.0 | 90 | 27.5 | 0.360 | 9.89 |
| 441 | 153 | 26.9 | 43 | 26.9 | 90 | 28.4 | 0.550 | 15.62 |
| 661 | 220 | 38.7 | 22 | 7.3 | 34 | 8.8 | 0.586¹ | 5.18 |
| Ziel | 41 | 7.2 | 22 | | | | | |

Bilanz: Fahrenergie inkl. Umwege 127.5 kWh = 46,0 (Start) − 12.5 (Rest am Ziel) + 94.0 (geladen); unterwegs bezahlt **100.0 kWh = 40.00 €**. Nachladen am Zielort/zu Hause auf 80 %: 33.5 kWh in den Akku = 33.5 kWh bezahlt.

**A zurück (Brenner) 703 km** – Start 80 % = 46,0 kWh, Ziel ≥ 20 %
| Ladestopp km | Abschnitt km | Verbrauch kWh | Ankunft % | in Akku geladen kWh | Abfahrt % | bezahlt kWh (inkl. 1,5 kWh Vorkond.) | €/kWh | Kosten € |
|---|---|---|---|---|---|---|---|---|
| 141 | 142 | 25.0 | 36 | 30.8 | 90 | 32.3 | 0.430 | 13.88 |
| 296 | 158 | 27.9 | 41 | 28.1 | 90 | 29.6 | 0.550 | 16.26 |
| 530 | 237 | 41.8 | 16 | 34.1 | 76 | 35.6 | 0.353 | 12.57 |
| Ziel | 173 | 30.4 | 22 | | | | | |

Bilanz: Fahrenergie inkl. Umwege 126.4 kWh = 46,0 (Start) − 12.5 (Rest am Ziel) + 92.9 (geladen); unterwegs bezahlt **97.4 kWh = 42.71 €**. Nachladen am Zielort/zu Hause auf 80 %: 33.5 kWh in den Akku = 33.5 kWh bezahlt.

**B hin (Udine) 755 km** – Start 80 % = 46,0 kWh, Ziel ≥ 20 %
| Ladestopp km | Abschnitt km | Verbrauch kWh | Ankunft % | in Akku geladen kWh | Abfahrt % | bezahlt kWh (inkl. 1,5 kWh Vorkond.) | €/kWh | Kosten € |
|---|---|---|---|---|---|---|---|---|
| 152 | 159 | 28.0 | 31 | 33.8 | 90 | 35.3 | 0.264 | 9.32 |
| 310 | 163 | 28.7 | 38 | 30.0 | 90 | 31.5 | 0.520 | 16.38 |
| 462 | 155 | 27.3 | 41 | 28.2 | 90 | 29.7 | 0.390 | 11.59 |
| 711 | 249 | 43.8 | 13 | 12.9 | 35 | 14.4 | 0.495¹ | 7.11 |
| Ziel | 44 | 7.7 | 22 | | | | | |

Bilanz: Fahrenergie inkl. Umwege 138.4 kWh = 46,0 (Start) − 12.5 (Rest am Ziel) + 104.9 (geladen); unterwegs bezahlt **110.9 kWh = 44.41 €**. Nachladen am Zielort/zu Hause auf 80 %: 33.5 kWh in den Akku = 33.5 kWh bezahlt.

**B zurück (Udine) 753 km** – Start 80 % = 46,0 kWh, Ziel ≥ 20 %
| Ladestopp km | Abschnitt km | Verbrauch kWh | Ankunft % | in Akku geladen kWh | Abfahrt % | bezahlt kWh (inkl. 1,5 kWh Vorkond.) | €/kWh | Kosten € |
|---|---|---|---|---|---|---|---|---|
| 137 | 141 | 24.9 | 37 | 30.6 | 90 | 32.1 | 0.490 | 15.74 |
| 291 | 167 | 29.3 | 38 | 30.1 | 90 | 31.6 | 0.390 | 12.32 |
| 442 | 158 | 27.8 | 38 | 30.0 | 90 | 31.5 | 0.520 | 16.38 |
| 600 | 158 | 27.8 | 40 | 16.7 | 69 | 18.2 | 0.331¹ | 6.03 |
| Ziel | 153 | 26.9 | 22 | | | | | |

Bilanz: Fahrenergie inkl. Umwege 140.9 kWh = 46,0 (Start) − 12.5 (Rest am Ziel) + 107.4 (geladen); unterwegs bezahlt **113.4 kWh = 50.46 €**. Nachladen am Zielort/zu Hause auf 80 %: 33.5 kWh in den Akku = 33.5 kWh bezahlt.

### 5 °C, Ladeverlust 10 % (Annahme)

**A hin (Brenner) 702 km** – Start 80 % = 46,0 kWh, Ziel ≥ 20 %
| Ladestopp km | Abschnitt km | Verbrauch kWh | Ankunft % | in Akku geladen kWh | Abfahrt % | bezahlt kWh (inkl. 1,5 kWh Vorkond., Verlust) | €/kWh | Kosten € |
|---|---|---|---|---|---|---|---|---|
| 152 | 159 | 28.0 | 31 | 33.8 | 90 | 39.2 | 0.264 | 10.36 |
| 292 | 140 | 24.7 | 45 | 26.0 | 90 | 30.5 | 0.360 | 10.98 |
| 441 | 153 | 26.9 | 43 | 26.9 | 90 | 31.5 | 0.550 | 17.35 |
| 661 | 220 | 38.7 | 22 | 7.3 | 34 | 9.8 | 0.586¹ | 5.75 |
| Ziel | 41 | 7.2 | 22 | | | | | |

Bilanz: Fahrenergie inkl. Umwege 127.5 kWh = 46,0 (Start) − 12.5 (Rest am Ziel) + 94.0 (geladen); unterwegs bezahlt **111.1 kWh = 44.44 €**. Nachladen am Zielort/zu Hause auf 80 %: 33.5 kWh in den Akku = 37.2 kWh bezahlt.

**A zurück (Brenner) 703 km** – Start 80 % = 46,0 kWh, Ziel ≥ 20 %
| Ladestopp km | Abschnitt km | Verbrauch kWh | Ankunft % | in Akku geladen kWh | Abfahrt % | bezahlt kWh (inkl. 1,5 kWh Vorkond., Verlust) | €/kWh | Kosten € |
|---|---|---|---|---|---|---|---|---|
| 141 | 142 | 25.0 | 36 | 30.8 | 90 | 35.9 | 0.430 | 15.42 |
| 296 | 158 | 27.9 | 41 | 28.1 | 90 | 32.8 | 0.550 | 18.07 |
| 530 | 237 | 41.8 | 16 | 34.1 | 76 | 39.6 | 0.353 | 13.96 |
| Ziel | 173 | 30.4 | 22 | | | | | |

Bilanz: Fahrenergie inkl. Umwege 126.4 kWh = 46,0 (Start) − 12.5 (Rest am Ziel) + 92.9 (geladen); unterwegs bezahlt **108.3 kWh = 47.45 €**. Nachladen am Zielort/zu Hause auf 80 %: 33.5 kWh in den Akku = 37.2 kWh bezahlt.

**B hin (Udine) 755 km** – Start 80 % = 46,0 kWh, Ziel ≥ 20 %
| Ladestopp km | Abschnitt km | Verbrauch kWh | Ankunft % | in Akku geladen kWh | Abfahrt % | bezahlt kWh (inkl. 1,5 kWh Vorkond., Verlust) | €/kWh | Kosten € |
|---|---|---|---|---|---|---|---|---|
| 152 | 159 | 28.0 | 31 | 33.8 | 90 | 39.2 | 0.264 | 10.36 |
| 310 | 163 | 28.7 | 38 | 30.0 | 90 | 35.0 | 0.520 | 18.20 |
| 462 | 155 | 27.3 | 41 | 28.2 | 90 | 33.0 | 0.390 | 12.88 |
| 711 | 249 | 43.8 | 13 | 12.9 | 35 | 16.0 | 0.495¹ | 7.90 |
| Ziel | 44 | 7.7 | 22 | | | | | |

Bilanz: Fahrenergie inkl. Umwege 138.4 kWh = 46,0 (Start) − 12.5 (Rest am Ziel) + 104.9 (geladen); unterwegs bezahlt **123.2 kWh = 49.34 €**. Nachladen am Zielort/zu Hause auf 80 %: 33.5 kWh in den Akku = 37.2 kWh bezahlt.

**B zurück (Udine) 753 km** – Start 80 % = 46,0 kWh, Ziel ≥ 20 %
| Ladestopp km | Abschnitt km | Verbrauch kWh | Ankunft % | in Akku geladen kWh | Abfahrt % | bezahlt kWh (inkl. 1,5 kWh Vorkond., Verlust) | €/kWh | Kosten € |
|---|---|---|---|---|---|---|---|---|
| 137 | 141 | 24.9 | 37 | 30.6 | 90 | 35.7 | 0.490 | 17.49 |
| 291 | 167 | 29.3 | 38 | 30.1 | 90 | 35.1 | 0.390 | 13.68 |
| 442 | 158 | 27.8 | 38 | 30.0 | 90 | 35.0 | 0.520 | 18.20 |
| 600 | 158 | 27.8 | 40 | 16.7 | 69 | 20.2 | 0.331¹ | 6.70 |
| Ziel | 153 | 26.9 | 22 | | | | | |

Bilanz: Fahrenergie inkl. Umwege 140.9 kWh = 46,0 (Start) − 12.5 (Rest am Ziel) + 107.4 (geladen); unterwegs bezahlt **126.0 kWh = 56.07 €**. Nachladen am Zielort/zu Hause auf 80 %: 33.5 kWh in den Akku = 37.2 kWh bezahlt.
