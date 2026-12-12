## Umsetzung 2.3 (dynamische Kartensuche)

- **Auslöser:** Nur echte Gesten auf der Karte (Ziehen, Pinch- oder Scroll-Zoom, Zoomtasten, Doppeltipp). Geladen wird 450 ms nach Ende der Bewegung. Eigene Kartenbewegungen der App lösen nichts aus: das Einpassen nach der Suche, die Auswahl aus der Liste und das Mitführen beim Öffnen eines Popups.
- **Abschaltbar:** Schalter „Karte folgt“ unter der Karte, standardmäßig an. Die Einstellung wird gespeichert.
- **Datenquellen:** dieselben wie bisher. AFIR- und NDW-Kacheln (0,25°) und Tesla-Preise kommen aus dem vorhandenen Zwischenspeicher. Open Charge Map wird per Rechteck abgefragt, mit 30 % Rand als Vorrat. Die Ergebnisse bleiben 10 Minuten gespeichert, und ein Ausschnitt innerhalb eines schon geladenen Rechtecks löst keine Abfrage aus. Straßenentfernungen ab dem Startpunkt kommen per OSRM, eine Anfrage für die 40 günstigsten neuen Stationen. Die Ergebnisse werden gespeichert.
- **Keine parallelen oder überholten Abrufe:** Es läuft immer nur ein Abruf. Bewegt sich die Karte währenddessen, wird anschließend nur der neueste Ausschnitt geladen. Ein Ergebnis, das von einer neuen Suche überholt wurde, wird verworfen.
- **Grenze:** Ausschnitte über 160 km Diagonale werden nicht nachgeladen („bitte hineinzoomen“). Die vorhandenen Marker bleiben gruppiert.
- **Startpunkt:** Entfernung, Mehrweg, Kosten und Empfehlungen gelten immer ab dem gesuchten Ort. Die Kartenmitte wird nie als Fahrzeugstandort verwendet. Der Suchkreis um den Startpunkt bleibt sichtbar.
- **Unverändert:** Streckenplanung (dort wird nichts nachgeladen), Preisfarben, Tesla-Fahrertarife, Filter, Zahlungsprofil, Kennzeichnung unbekannter Preise.

## Umsetzung 2.3 (Betriebsstatus und Belegung)

**Geprüfte Quellen**

| Quelle | Betriebsstatus | Belegung | Nutzung in der App |
|---|---|---|---|
| NDW Open Data (NL), OCPI-Ladepunktdatei | ja, je Ladepunkt (AVAILABLE, CHARGING, OUTOFORDER, INOPERATIVE …) | ja, Momentaufnahme | ja – stündlich per GitHub Action zusammengefasst (frei/belegt/gestört/ohne Meldung je DC/AC), Stand = Veröffentlichungszeit der NDW-Datei |
| Mobilithek/AFIR (DE) via Ladekrone | nein (nur statische Daten und Preise) | nein | Status nur über Mobilithek-Abonnement der dynamischen Datenangebote je Betreiber (Registrierung/Vertrag) – nicht frei zugänglich, daher nicht genutzt |
| Open Charge Map | Community-Status mit Datum (z. B. „Not Operational“) | nein | ja, nur als Community-Meldung: „außer Betrieb“ nur bei Meldung ≤ 180 Tage (vorübergehend ≤ 30 Tage), nie als Live-Belegung |
| Tesla / Kilowatt Index | nein | nein | – (Tesla-Belegung nur in der Tesla-App, keine freie Schnittstelle) |
| Offizielle Betreiberquellen (EnBW, Ionity, Aral …) | nur in eigenen Apps | nur in eigenen Apps | keine offene, zulässige Schnittstelle |

**Regeln in der App**

- Fünf Zustände: frei · teilweise belegt · vollständig belegt · außer Betrieb · unbekannt. Gezählt werden nur kompatible Ladepunkte (DC bei DC-Filter, AC bei AC-Filter), z. B. „2 von 4 funktionsfähigen Ladepunkten frei“, „1 von 4 außer Betrieb“ (teilweise gestörter Park bleibt empfehlbar).
- Preis, Betriebsstatus und Belegung werden getrennt angezeigt, jeweils mit Quelle und eigenem Datenstand.
- Belegung gilt nur, wenn die Momentaufnahme ≤ 90 min alt ist, Störungsmeldungen nur ≤ 24 h; sonst „unbekannt“. Ist die Statusquelle nicht erreichbar, steht „unbekannt“ – nie „defekt“.
- Empfehlungen und Ladeplan schließen nur nachweislich gestörte Stationen aus (alle kompatiblen Ladepunkte außer Betrieb bzw. aktuelle Community-Meldung). Die wirtschaftliche Rangfolge und die Tesla-Fahrertarife bleiben unverändert.
- Ist eine Empfehlung laut Momentaufnahme vollständig belegt, nennt die Begründung eine Alternative im Umkreis von 5 km.
- Bei Zielen > 10 km bzw. Ankunft in > 20 min: Hinweis „Kein Ausblick: bis zur Ankunft kann sich die Belegung deutlich ändern; keine Reservierung“.
- Karte: Preisfarben unverändert, Statussymbol in der Ecke (✓ frei, halbvoll = teilweise, ● voll, ✕ außer Betrieb, ? unbekannt). Gestörte Stationen nur mit Schalter „gestörte Stationen zeigen“ (Legende). Popup: Preis, Leistung, Zahlung, Betrieb, Belegung, Preis- und Statusquelle mit Datenstand.
- Aktualisierung: Preise wie bisher; NL-Status stündlich (GitHub Action, Minute 47); im Browser kein Hintergrund-Polling – neue Daten bei der nächsten Suche oder Kartenbewegung (Metadaten höchstens 15 min zwischengespeichert).

## Verbleibende Einschränkungen

1. **Nachladen nur nach einer Ortssuche:** Die Karte folgt erst, wenn ein Startpunkt gesucht wurde, und nicht bei Strecken (so gefordert).
2. **Große Ausschnitte:** Über ca. 160 km Diagonale wird nicht nachgeladen, um Datenmenge und API-Last zu begrenzen. Auf dem iPhone entspricht das ungefähr Zoomstufe 8.
3. **Preise in Österreich und Italien:** Beim Verschieben über den Brenner haben meist nur Supercharger einen Fahrertarif. Die übrigen Stationen zeigen ehrlich „kein aktueller Preis“. Das ist eine Grenze der Datenquellen, nicht der Kartensuche.
4. **Straßenentfernungen:** Echte Straßenentfernungen gibt es je Ausschnitt nur für die 40 günstigsten Stationen. Für die übrigen schätzt die App den Mehrweg aus der Luftlinie (× 1,3) und kennzeichnet sie als Schätzung.
5. **Netzabhängigkeit:** Der OSRM-Demoserver und Open Charge Map sind kostenlose Dienste ohne Zusage. Fallen sie aus, gelten Luftlinie bzw. die übrigen Quellen.
6. **Gerätetest:** 2.3 ist in Chromium mit iPhone-13-Emulation geprüft, lokal und live, auch mit einer echten Ziehgeste. Ein Praxistest auf dem iPhone steht aus.
7. **Belegung nur für die Niederlande:** Für Deutschland, Österreich, Italien und Tesla-Supercharger gibt es keine frei zugängliche Live-Belegung. Dort steht „Status unbekannt“ (bei OCM ggf. eine datierte Community-Meldung). Deutsche Statusdaten lägen über Mobilithek-Abonnements vor; das erfordert Registrierung und Vertragsannahme je Datenangebot und wurde nicht ohne Freigabe eingerichtet.
8. **Aktualität NL:** Status höchstens etwa 1–2 h alt (stündlicher Lauf + Veröffentlichungstakt NDW + Pages-Cache); ältere als 90 min werden als unbekannt angezeigt, nicht als live. GitHub kann geplante Läufe bei Last verzögern.
9. Die Einschränkungen aus `ABNAHME-2.2.md` bleiben bestehen.
