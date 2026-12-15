# Abnahme 2.17.0 – Europe Edition (15.12.2026)

Alle Prüfungen liefen im Browser-Emulator (Playwright/Chromium, iPhone-Viewport). Eine echte Geräteprüfung auf dem iPhone fand nicht statt.

## Automatisierte Tests
- `node --test tests/*.test.mjs`: alle grün. Die Zahl steht in Abschnitt Veröffentlichung.
- Neu:
  - `catalog217`: A22-Klassen, IKB eigenes und Partnernetz, Kundenrabatt, kein automatisches Profil.
  - `tesla217`: Zeitfenster, Wochentage, Gültigkeit, keine Übertragung.
  - `access217`: Zugangsklassen, Ausschluss aus Empfehlung und Route.
  - `region217`: Ländercode-Korrektur.
- Browser:
  - `teslaT-e2e`: Fürth und Bozen ALLE OK.
  - `t2131`: Popup, Kontrast, ferner Start, Zahlung und Bedienung ALLE OK.
  - `routes-europe`: alle OK, Energiebilanzfehler 0,000 kWh.

## Preisabdeckung 2.16 → 2.17 (gleiche Bedingungen)
Methode: `tests/coverage-europe.mjs` mit 43 Orten × AC/DC/ALL. Vergleich über `tests/coverage-compare.mjs`.

**Ergebnis im Kernprofil:**
- 84 Zeilen unverändert.
- 2 besser: Utrecht ALL 230 → 238 bestätigt, Utrecht DC 17 → 25.
- **0 Regressionen.**

**Mit den neuen Zusatzverträgen** (wählbar, nie automatisch aktiv):

| Ort | ohne | mit Zusatzverträgen |
|---|---|---|
| Innsbruck | 2,1 % | 55,2 % |
| Salzburg | 13,6 % | 57,6 % |
| Wien | 81,0 % | 88,9 % |

Länderübersicht: siehe `LAENDER.md`. Details: siehe `COVERAGE.md`.

**513 gegen 418 (Bericht 2.16):**
- 513 war die Gesamtzahl der Stationen an 8 Orten in AT, IT, SI und HR.
- 418 davon hatten keinen bewerteten Preis, 95 hatten einen.
- 2.17 misst dagegen je Ort und Stromart, mit Ursachenklassen, an 43 Orten.

## Gefundene und behobene Fehler
1. IKB-Partnerregeln griffen nicht, weil Vertragstarife nur belegte Zugehörigkeit bepreisen. Die veröffentlichte Partnerliste gilt jetzt als Beleg.
2. Eigene Tesla-Ablesung: Ein spezifisches Zeitfenster bzw. ein Wochentag verlor gegen einen allgemeinen günstigeren Eintrag. Die Gültigkeit wurde gegen „heute“ statt gegen das Ladedatum geprüft. Beides ist behoben.
3. Stationen aus dem FR-Register IRVE in Luxemburg liefen als FR. Die Länderkorrektur gilt jetzt für alle Quellen. Amtliche Register haben 8 km Grenztoleranz, damit Grenzach (DE) nicht in die CH rutscht.
4. Ein öffentlicher Supercharger (OCM „Public“, OSM `access=customers`) wurde ausgeschlossen. Neue Klasse „widersprüchlich“: Er bleibt empfehlbar mit dem Hinweis „vor Ort prüfen“.
5. Dominanzregel im Modus „Ausgewogen“:
   - Ein gleich schneller, aber günstigerer Plan wurde nicht erkannt (Zürich).
   - Jetzt gilt: Ist ein anderer Plan günstiger und nicht langsamer, wird er übernommen.
   - Ausnahme: Ausgewogen nutzt mindestens 10 Prozentpunkte mehr bestätigte Preise. Dann zeigt die App einen Hinweis.

## Fernrouten (Kernprofil, `tests/artifacts/routes-europe.json`)
| Ab Nürnberg | Preis | Ausgewogen | Zeit |
|---|---|---|---|
| Hamburg | 30,45 € | 40,06 € | 34,51 € |
| Prag | 6,28 € | 8,35 € | 12,38 € |
| Zürich | 15,28 € | 22,72 € | – |
| Amsterdam | 34,34 € | 43,12 € | 40,67 € |
| Straßburg | 5,95 € | 10,75 € | 8,94 € |

- Prüfregeln:
  - Der Preismodus ist der günstigste.
  - Der Zeitmodus ist der schnellste.
  - Kein Halt an eingeschränkten Stationen.
- Wo „Ausgewogen“ teurer bleibt, nutzt der Plan ≥ 10 Prozentpunkte mehr bestätigte Preise (Hamburg +55, Zürich +100).

## Referenzreise Nürnberg–Venedig (`tests/artifacts/route217.json`)
**Annahmen:**
- Hinfahrt 27.12.2026 05:30, 100 % → ≥ 50 %.
- Rückfahrt 30.12.2026 08:00, 80 % → ≥ 20 %.
- Reserve 20 %.
- Werte für Hin- und Rückfahrt zusammen.

| Route / Temperatur | Preis | Ausgewogen | Zeit | nur bestätigt |
|---|---|---|---|---|
| A Brenner 5 °C | 85,07 € / 21:49 h | 114,12 € / 21:19 h | 98,86 € / 20:39 h | kein Plan |
| A Brenner 0 °C | 90,11 € | 108,67 € | 103,57 € | kein Plan |
| A + A22-App 5 °C | 81,91 € | 114,51 € | 98,86 € | kein Plan |
| A + A22-App 0 °C | 86,60 € | 108,67 € | 100,11 € | kein Plan |
| B Tauern 5 °C | 95,37 € | 109,12 € | 119,93 € | kein Plan |
| B Tauern 0 °C | 100,44 € | 114,56 € | 124,25 € | kein Plan |

- Nachladen am Ziel: 16,2–16,3 kWh (18,1 kWh bezahlt).
- Nachladen zu Hause: 45 kWh (50 kWh bezahlt).
- Strompreise am Ziel und zu Hause sind nicht bekannt und werden nicht angenommen.
- Das A22-Profil nutzt „A22 AdS Garda Ovest“ zu 0,43 €/kWh. Dieser Preis ist ein Hinweis, bis der CI-Lauf ihn bestätigt.
- Route B hat keine A22-Stationen.
- „Ausgewogen“ auf A ist langsamer und teurer als „Zeit“. Die App weist darauf hin: Der Plan nutzt +41 Prozentpunkte bestätigte Preise.
- Kompromiss-Hinweis, Beispiel A 5 °C: Preismodus 13,79 € günstiger für 70 min mehr (11,75 €/h).

## Offene Punkte
- GNE-Zonen sind nur als Obergrenze hinterlegt. Die Standortlisten sind gesichtet, eine Zuordnung je Säule ist nicht eindeutig.
- da emobil: Die Seite zeigt auch im Browser nur die Cookie-Einwilligung. Nicht integriert.
- Rechercheaufträge und Nutzerentscheidungen (E-Control, Mobilithek, Kilowatt Index): siehe `NEXT.md`.
