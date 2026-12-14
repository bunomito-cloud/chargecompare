# Abnahme 2.13 – Zugangsschutz und private Benutzerverwaltung (14.12.2026)

**Testumgebung:** lokaler Worker (`wrangler dev` 4.173.1, workerd, lokale D1) mit automatisierter iPhone-13-Emulation (Playwright/Chromium). Die offenen Daten kamen live von GitHub Pages.
**Keine echte Geräteprüfung:** Ein reales iPhone und der echte Cloudflare-Betrieb wurden nicht geprüft. Der echte Betrieb setzt das Cloudflare-Konto voraus (siehe ZUGANG.md).
**Testskript:** `tests/access213.mjs` (Hauptlauf, 42 Prüfpunkte, Ausfallphasen).

## Hauptlauf
```
OK   1 Ohne Anmeldung: App-Adresse führt zur Anmeldeseite
OK   1 Ohne Anmeldung gesperrt: /js/app.js – HTTP 401
OK   1 Ohne Anmeldung gesperrt: /js/core.js – HTTP 401
OK   1 Ohne Anmeldung gesperrt: /index.html – HTTP 401
OK   1 Ohne Anmeldung gesperrt: /sw.js – HTTP 401
OK   1 Ohne Anmeldung gesperrt: /styles.css – HTTP 401
OK   1 Ohne Anmeldung gesperrt: /api/me – HTTP 401
OK   1 Ohne Anmeldung gesperrt: /api/admin/users – HTTP 401
OK   9 Admin-Bereich ohne Anmeldung gesperrt – HTTP 401
OK   Offene Daten → GitHub Pages (öffentlich, unverändert)
OK   9 Admin-Einrichtung mit falschem Code abgelehnt
OK   9 POST ohne Schutzkopf (CSRF) abgelehnt
OK   9 Admin-Einrichtung mit Einrichtungscode
OK   9 Einrichtungscode nur einmal verwendbar – Dieser Einrichtungscode wurde bereits verwendet – zur Wiederherstellung in Cloudflare einen neuen Wert für ADMIN_SETUP_CODE setzen
OK   Admin: Benutzer angelegt, Einladungslinks erzeugt
OK   Admin: Übersicht zeigt Benutzer mit Status/Ablauf – 3 Zeilen
OK   3 Erfundene Einladung abgelehnt – Code ungültig
OK   3 Falscher Gerätecode abgelehnt
OK   Einladungslink: Aufruf allein (z. B. Linkvorschau) verbraucht nichts
OK   2 Einladung eingelöst, App startet – {"u":"[id]","d":"https://bunomito-cloud.github.io/chargecompare","role":"user"}
OK   2 Sitzungs-Cookie HttpOnly/Secure/SameSite, ca. 30 Tage
OK   11 Automatisch aktualisierte Daten werden von GitHub Pages geladen – 4 Datenabrufe
OK   4 Weitergabe des normalen App-Links: kein Zugang
OK   5 Wiederverwendung der eingelösten Einladung abgelehnt
OK   2 Zweites Gerät per Gerätecode angemeldet
OK   5 Gerätecode nur einmal verwendbar
OK   8 Profile getrennt: unterschiedliche Benutzer-IDs, Speicher je Benutzer – A:1 B:1 Schlüssel
OK   Abmelden beendet Sitzung serverseitig
OK   9 Normaler Benutzer: /admin gesperrt – HTTP 403
OK   9 Normaler Benutzer: Admin-API gesperrt
OK   9 Normaler Benutzer: Benutzerliste nicht abrufbar
OK   Offline-Cache der App-Hülle angelegt (Service Worker) – 20 Einträge
OK   Offline (vor Entzug): App öffnet aus dem Gerätespeicher
OK   6 Gesperrt: laufende Sitzung sofort ungültig (API)
OK   6 Gesperrt: App führt zur Anmeldeseite
OK   12 Offline-Cache nach Entzug gelöscht – 0 Einträge
OK   12 Nach Entzug: App offline nicht mehr zu öffnen
OK   6 Gesperrter Benutzer: alte Einladung ungültig
OK   7 Wiederfreischaltung: neue Einladung, gleiche Benutzerkennung, lokale Daten erhalten – 1 lokale Einträge
OK   Dauerhaft entzogen: Sitzung ungültig
OK   13 Einstellungen nach Neuladen/Update erhalten
OK   Anmeldeversuche begrenzt (10 je 15 min und Anschluss)

ALLE OK
```

## Ausfall und Tageslimit (Worker gestoppt bzw. Ersatzserver mit HTTP 503 / 429 „error code: 1027“)
```
OK   Vorbereitung Ausfall: angemeldet, Cache vorhanden
OK   Server nicht erreichbar/Fehler (refused): App öffnet aus dem Gerätespeicher
OK   Offene Daten weiter von GitHub Pages abrufbar
OK   Vorbereitung Ausfall: angemeldet, Cache vorhanden
OK   Server nicht erreichbar/Fehler (http503): App öffnet aus dem Gerätespeicher
OK   Offene Daten weiter von GitHub Pages abrufbar
OK   Vorbereitung Ausfall: angemeldet, Cache vorhanden
OK   Server nicht erreichbar/Fehler (http429): App öffnet aus dem Gerätespeicher
OK   Offene Daten weiter von GitHub Pages abrufbar
```

## Befristeter Zugang (direkt über die D1-Datenbank)
- Sitzung vor dem Ablaufdatum: HTTP 200.
- Nach dem Ablaufdatum: `/api/me` liefert 401. Die App leitet mit 302 auf `/login` um.

## Regression
- Unit-Tests: 95/95 bestanden.
- Öffentliche Fassung (ohne `cc-user`) lokal: Bamberg mit 45 Stationen und 24 bestätigten Preisen, wie live.
- Geschützte Fassung über den Worker mit Live-Daten von GitHub Pages. Die Ergebnisse sind identisch mit der Live-App 2.12.2:

| Ort | Stationen | bestätigte Preise | Quellen |
|---|---|---|---|
| Bamberg | 45 | 24 | afir 30, ocm 1, osm 14 |
| Utrecht | 584 | 24 | ndw 98, ocm 6, osm 480 |
| Bozen | 48 | 7 | ocm 21, osm 27 |
| Zürich | 95 | 10 | ch 87, ocm 7, kwi 1 |

## Gefundene und behobene Fehler
1. **Navigation nach Entzug.** Der Service Worker gab eine umgeleitete Antwort an die Navigation zurück, die Chromium und Safari ablehnen. Er antwortet jetzt mit einer eigenen 302 auf `/login`.
2. **Einbettung von Parametern.** Die Parameter `next` (Anmeldeseite) und Einladungstoken wurden ohne Maskierung von `<` in das Seitenskript eingebettet. Jetzt werden sie maskiert, und Token werden per Formatprüfung validiert. Die Seiten-CSP mit Nonce hätte das Ausführen zusätzlich verhindert.
3. **Offene Umleitung.** `next=//fremde-seite` ist jetzt ausgeschlossen.

Danach wurde nur der betroffene Hauptlauf wiederholt: 42/42 bestanden.
