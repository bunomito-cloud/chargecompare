# OLYMP ChargeCompare 3.0 – Designprototyp „Cockpit“

Stand: Prototyp auf Basis der unveränderten Version **2.27.0** (Branch `design-3.0`). Nicht veröffentlicht; die Produktivversion (GitHub Pages, `app/`) bleibt unberührt.

## Grundidee
ChargeCompare 3.0 ist kein Verzeichnis, sondern ein **Cockpit**: Die Karte ist die Bühne, darüber liegt **eine** schwebende Bedienkapsel. Unten (Smartphone) bzw. links (Tesla) steht die **Entscheidungsfläche**, die zuerst die Antwort zeigt und erst auf Wunsch den Hintergrund.

- **Antwort zuerst.** Ganz oben steht der Gesamtbetrag in großer Schrift, z. B. „19,59 €“, darunter €/kWh, Preisqualität, Entfernung, Mehrweg, Ladezeit und Leistung. Diese Kennzahlen sind sofort lesbar. Die Rolle stammt aus 2.27, z. B. „Günstigste bestätigte Option“.
- **Vergleich statt Liste.** Alternativen laufen als wischbare Karten und zeigen ihre Differenz zur Empfehlung („+1,45 € zur Empfehlung“). Unverbindliche oder ungeklärte Rollen sind in Bernstein abgesetzt.
- **Transparenz auf Abruf.** „Woraus sich 13,74 € zusammensetzen“ zeigt die Kostenanatomie aus den 2.27-Werten: Strom für die nutzbare Energie, Mehrweg, Ladeverluste, Vorkonditionierung, Zeit- und Startgebühr. „Warum diese Station?“ zeigt die 2.27-Begründung, „Alle Angaben“ die vollständigen 2.27-Fakten und die Stationskarte.
- **Eine visuelle Sprache für Preisqualität**, gleich in Karte, Liste, Detail und Empfehlung:
  - ● bestätigt (Mint gefüllt)
  - ≈ unverbindlich (gestrichelt)
  - ≤ Obergrenze (gepunktet)
  - ✎ eigene Ablesung (doppelter Rand)
  - veraltet (Bernstein)
  - unbekannt (Schiefer)
- **Dauerhafte Navigation.** Die Leiste hat die Einträge Empfehlung, Stationen, Karte und Mehr. Ein Ansichtswechsel berechnet nichts neu. Suche, Filter, Ergebnisse und Kartenausschnitt bleiben erhalten. Die Seite selbst scrollt nie, es gibt also keine Scrollsprünge.
- **Bottom Sheet mit Rastpunkten** (Smartphone): „Kurzinfo“, „halb“ und „voll“, per Ziehen oder Antippen. Kartenmarke antippen öffnet das Detail, die Karte rückt die Station in den freien Bereich.
- **Strecke**: Ein Ladeplan als Zeitleiste zeigt Streckenkilometer, Akkustand von–bis, Preis, Kosten und Ladezeit. Nach der Berechnung faltet sich die Eingabe zu „Nürnberg → München · bearbeiten“.
- **Tesla**: ein eigenständiges Breitbild-Cockpit, keine skalierte Handy-Ansicht.
  - Navigationsleiste links, Entscheidungspanel, Karte rechts.
  - Bedienziele ≥ 52–60 px, große Kennzahlen.
  - Standardmäßig dunkel, ohne Bottom Sheet.
- **AC | DC | Alle** stehen als gleichwertige Segmente direkt in der Kapsel. Sie steuern dasselbe 2.27-Feld.

## Designsystem
`prototype/tokens.css` enthält die OLYMP-Design-Tokens 1.0. Es ist auch für FinanceCompare gedacht und umfasst:
- Markenfarben: Midnight, Slate Blue, Electric Mint, Ice White, Amber.
- Semantische Farben für Hell und Dunkel (automatisch nach Systemeinstellung, umschaltbar unter „Mehr“).
- Typoskala, Abstände, Radien, Tiefe, Bewegung.
- Farben für Preisqualität und Preisstufen.

Schrift ist die Systemschrift (SF Pro bzw. Inter oder Roboto als Ersatz). Damit kommen keine externen Schriften dazu, und die Seite bleibt CSP- und offline-tauglich. Bei reduzierter Bewegung stehen alle Bewegungszeiten auf 0 ms.

## Fachliche Gleichwertigkeit (nicht verhandelbar) – so gesichert
- **Architektur:** Der Prototyp lädt den **unveränderten 2.27-Kern**, also dieselben Module, dasselbe Formular, dieselbe Karte und dieselben Dialoge. Er legt nur eine neue Gestaltungs- und Bedienebene darüber.
  - `prototype/index.html` wird aus `app/index.html` erzeugt (`prototype/build.py`).
  - `cockpit.js` enthält **keine** eigene Preis-, Kosten-, Zugangs- oder Rangfolgelogik. Es liest `window.CC.state()` und nutzt die 2.27-Funktionen `stationFacts`, `stationName`, `comparable`, `priceClass`, `effPerKWh` und `factsHtml`.
- **Nachweis:** `tests/proto30-e2e.mjs` rechnet identische Eingaben gegen die **Live-Referenz 2.27.0** und den Prototyp. Verglichen werden Datum/Uhrzeit, Stromart, Mindestleistung, Energie, Radius, Korridor und Akkustand.

  | Szenario | Stationen | Ergebnis |
  |---|---|---|
  | Nürnberg DC ≥ 50 kW | 93 | identisch |
  | Nürnberg AC | 476 | identisch |
  | Fürth Alle | 398 | identisch |
  | Strecke Nürnberg → Regensburg | 122 | identisch |
  | Strecke Nürnberg → München mit Ladeplan, Akku 25 % | 311 | identisch |

  „Identisch“ heißt: gleiche Kandidaten, Preise, Preisstatus, Gesamtkosten (auf 10⁻⁶ €), Zugangsklassen, Stromart und Plausibilitätsbefunde, außerdem gleiche Empfehlungsrollen, Stationen und Kosten.

  Zusätzlich geprüft:
  - Der Prototyp zeigt die Kernwerte unverändert an (Hauptbetrag, Zahl der Alternativen, Ladeplan).
  - Die Firewall greift: nur öffentliche Ladepunkte.
  - Keine Skriptfehler.
  - Liste vollständig und sortierbar.
  - Detail mit allen 2.27-Angaben.
  - Kein Seitenscrollen und keine Neuberechnung durch Ansichtswechsel.
  - Bedienziele ≥ 44 px (Tesla ≥ 52 px).
  - 320/430 px ohne Überbreite.
  - Reduzierte Bewegung wird beachtet.
- **Datenqualitäts-Firewall, Preisplausibilität, AC/DC-Trennung:** Sie sind unverändert, weil sie im 2.27-Kern liegen.

## Wo die 2.27-Funktionen im Cockpit liegen
| 2.27 | 3.0 |
|---|---|
| Ort/PLZ, Ortsvorschläge, Standort, Strecke, Zwischenziele | Kapsel (gleiche Felder) |
| Stromart, Energie | Kapsel: AC/DC/Alle-Segmente, kWh-Auswahl |
| Datum/Uhrzeit, Radius, Korridor, Mindestleistung, Akkustand, Reserve, Komfortgrenze, Verbrauch, Temperatur, Optimierungsmodus, Rückfahrt, Infrastruktur-Filter, Tarif-/Supercharger-/Terminal-/Kundenparkplatz-Filter, Standortoptionen | „Filter“ (alle 2.27-Felder, ruhig gesetzt) |
| Empfehlungen mit Rollen und Begründung | Entscheidungsfläche + Alternativen |
| Stationsliste | „Stationen“ (Gesamtkosten / Entfernung) |
| Stationskarte, Popup, Zahlungsmatrix, Preis erfassen, Ladeprotokoll-Schnappschuss | Detail → „Alle Angaben“ (2.27-Inhalt, Aktionen funktionieren) |
| Zusammenfassung/Leitfragen, Prüfzahl (Tesla) | „Antworten auf die Leitfragen“; Prüfzahl-Schalter unter „Mehr“ |
| Abdeckung, Quellen, Streckenbilanz | „Datenlage und Abdeckung“ / „Streckenbilanz“; Quellen unter „Mehr“ |
| Kartenlegende, „Karte folgt“, veraltete/gestörte Stationen | „Filter → Karte“ |
| Einstellungen (Fahrzeug, Zahlungsprofil, Ladekarten, eigene Preise, Ladeprotokoll, Sicherung, Datenzugang) | „Mehr“ → 2.27-Dialog im neuen Kleid |
| Zur Suche / Zur Karte | entfällt als Sprungmarke: Suche und Karte sind dauerhaft sichtbar |

## Offen / zur Entscheidung
1. **Ausprobieren:** Der Prototyp läuft derzeit nur lokal (`python3 -m http.server 8766` im Repository, dann `/prototype/` bzw. `/prototype/?ui=tesla`). Für eine Prüfung auf echtem iPhone und im Tesla braucht es eine erreichbare Testadresse, z. B. einen separaten, nicht verlinkten Pfad, ausdrücklich ohne Ablösung der Produktivversion. Das bitte freigeben.
2. **Echte Geräte:** Alle Prüfungen sind Emulation (Playwright, iPhone 13, 1280×800). Im Fahrzeug und auf dem iPhone ist noch nichts nachgewiesen.
3. **Noch im 2.27-Stil (nur umgefärbt):**
   - die Inhalte des Einstellungsdialogs,
   - die Stationskarte unter „Alle Angaben“,
   - die Kartenlegende.

   Eine native Neugestaltung folgt nach der Designfreigabe.
4. **Produktive Integration** erst nach Freigabe: Die Gestaltungsebene ist so gebaut, dass sie ohne Eingriff in die Rechenmodule in `app/` übernommen werden kann.
5. **Fachliche Befunde:** Im Rahmen der Designarbeit ist keine fachliche Abweichung aufgefallen. Beobachtung, keine Korrektur: Einige Betreibernamen aus den Quellen enthalten Ortsnamen, z. B. „ALDI SE & Co. KG Adelsdorf“ für Nürnberger Standorte. Die Daten stammen so aus dem Register und werden unverändert angezeigt.
