# Abnahme 2.13.2 – Tesla-Supercharger-Kennzeichnung (15.12.2026)

**Ursache:**
- Die Erkennung und das T am Einzelmarker waren seit 2.7 unverändert vorhanden.
- In **gruppierten Markierungen (Clustern)**, also bei üblichem Zoom, war der Supercharger nicht erkennbar.
- Das T war mit 12 px und weißem Grund auf dem iPhone kaum zu sehen.

Die grauen ⚡-Nachbarn an den Standorten Fürth und Erlangen sind Fremdanbieter (Eviny, Spirii, TotalEnergies) und erhalten korrekt kein T.

**Korrektur:**
- **T größer und kontrastreich:** 15 px, Tesla-Rot mit weißem T und weißem Rand.
- **T im Cluster:** sobald darin ein Supercharger liegt.
- **Erkennung zentral:** in `core.js` (`isSC`), unabhängig von Preis, Preisqualität, Belegung, Zahlungsprofil und Empfehlung.
- **Nie** bei Destination Chargern (Tesla, nur AC) oder Fremdanbietern.

**Dauerhafte Regressionstests:**
- `tests/tesla213.test.mjs`: Erkennungsregeln, läuft in der CI bei jeder Veröffentlichung.
- `tests/teslaT-e2e.mjs`: Karte. Prüft das T an allen Superchargern, kein T bei anderen, T im Cluster, T nach Zoom und Nachladen, Mindestgröße und T ohne nutzbaren Preis.

## Ergebnis (iPhone-13-Emulation, Live-Daten)
```
OK   Fürth: Tesla-T an allen Superchargern – 2/2 (davon ohne Preis 0, Empfehlung 0)
OK   Fürth: kein T bei Fremdanbietern/Destination Chargern – 745 andere, davon Tesla Destination 5
OK   Fürth: Cluster/Marker zeigen T bei Zoom 10 – Cluster mit T 3, Einzelmarker mit T 2
OK   Fürth: nach Zoom/Verschieben + Nachladen T erhalten und sichtbar (≥ 14 px) – 1/1, sichtbar 3, Ausschnitt true
OK   Nürnberg: Tesla-T an allen Superchargern – 4/4 (davon ohne Preis 0, Empfehlung 0)
OK   Nürnberg: kein T bei Fremdanbietern/Destination Chargern – 711 andere, davon Tesla Destination 4
OK   Nürnberg: Cluster/Marker zeigen T bei Zoom 10 – Cluster mit T 4, Einzelmarker mit T 2
OK   Nürnberg: nach Zoom/Verschieben + Nachladen T erhalten und sichtbar (≥ 14 px) – 1/1, sichtbar 3, Ausschnitt true
OK   Innsbruck: Tesla-T an allen Superchargern – 2/2 (davon ohne Preis 0, Empfehlung 2)
OK   Innsbruck: kein T bei Fremdanbietern/Destination Chargern – 109 andere, davon Tesla Destination 4
OK   Innsbruck: Cluster/Marker zeigen T bei Zoom 10 – Cluster mit T 0, Einzelmarker mit T 4
OK   Innsbruck: nach Zoom/Verschieben + Nachladen T erhalten und sichtbar (≥ 14 px) – 1/1, sichtbar 3, Ausschnitt true
OK   Bozen: Tesla-T an allen Superchargern – 1/1 (davon ohne Preis 0, Empfehlung 1)
OK   Bozen: kein T bei Fremdanbietern/Destination Chargern – 173 andere, davon Tesla Destination 13
OK   Bozen: Cluster/Marker zeigen T bei Zoom 10 – Cluster mit T 0, Einzelmarker mit T 3
OK   Bozen: nach Zoom/Verschieben + Nachladen T erhalten und sichtbar (≥ 14 px) – 1/1, sichtbar 3, Ausschnitt true
OK   Verona: Tesla-T an allen Superchargern – 2/2 (davon ohne Preis 0, Empfehlung 2)
OK   Verona: kein T bei Fremdanbietern/Destination Chargern – 107 andere, davon Tesla Destination 7
OK   Verona: Cluster/Marker zeigen T bei Zoom 10 – Cluster mit T 0, Einzelmarker mit T 4
OK   Verona: nach Zoom/Verschieben + Nachladen T erhalten und sichtbar (≥ 14 px) – 1/1, sichtbar 3, Ausschnitt true
OK   Fürth ohne passendes Zahlungsprofil: T auch ohne nutzbaren Preis – 2/2, ohne Preis 2
```

**Nicht automatisiert geprüft:** GPS-Zentrierung. Sie nutzt denselben Zeichen- und Nachladeweg wie Zoomen und Verschieben.
**Übrige Kartensymbole:** Seit 2.13.0 gab es nur die gewollten Kontrastanpassungen aus 2.13.1 (dunklere Grautöne für „veraltet“ und „unbekannt“). Preisfarben, Empfehlungs- und Statusmarken sowie Infrastruktursymbole sind unverändert.
