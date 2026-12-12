# OCM-Schlüssel: Ursachenanalyse und zentraler Zugang

Stand: 12.12.2026 (App 2.3, korrigiert ohne Versionsänderung)

## Ursachen für den verlorenen Schlüssel

| Ursache | Nachweis | Behebung |
|---|---|---|
| **Fehler in der App:** Ein zweites, älteres App-Fenster (weiterer Safari-Tab, Fenster aus dem Seiten-Cache) speicherte bei der nächsten Suche seinen alten Stand ohne Schlüssel und löschte ihn. | nachgestellt: Schlüssel in Fenster B gespeichert, Suche in Fenster A → Schlüssel leer | behoben: Der Schlüssel wird nur noch im Einstellungsdialog geändert, jede andere Speicherung übernimmt den gespeicherten Wert. Andere Fenster übernehmen Änderungen sofort (Ereignis `storage`, Rückkehr aus dem Seiten-Cache). |
| **iOS: getrennte Speicher.** Home-Bildschirm-App und Safari-Tab speichern getrennt. | Verhalten von iOS/WebKit | Hinweis in den Einstellungen und in der Fehlermeldung bei fehlendem Schlüssel; Anleitung in `IPHONE.md`. |
| **Safari: Löschung nach 7 Tagen ohne Nutzung** in normalen Tabs (Intelligent Tracking Prevention). Home-Bildschirm-Apps sind ausgenommen. | Verhalten von WebKit | technisch nicht umgehbar (gilt für alle Speicherarten einer Website); Hinweis und Empfehlung Home-Bildschirm-App; zusätzlich Anfrage nach dauerhaftem Speicher (`navigator.storage.persist`). |
| **Privater Modus:** Daten gelten nur bis zum Schließen des Tabs. | Verhalten von Safari | Schlägt das Speichern fehl, meldet die App „nicht dauerhaft gespeichert“. Ein sicheres Erkennen des privaten Modus ist in aktuellem Safari nicht möglich, daher steht der Hinweis allgemein in den Einstellungen. |
| Service Worker / App-Updates | geprüft: Der Service Worker löscht nur eigene Programm-Caches, nie `localStorage`. Die Tests 2.2 und `tests/storage.mjs` bestätigen den Erhalt bei Updates. | kein Handlungsbedarf |

Alle übrigen Einstellungen (Fahrzeug, Zahlungsprofil, Wechselkurse, Maut, Karte folgt, Recherche-Einträge) liegen im selben Speicher und sind von denselben Regeln betroffen. Die Sicherung (Einstellungen → Sicherung) bleibt ohne Schlüssel.

## Zentraler, geschützter OCM-Zugang (Machbarkeit, noch nicht umgesetzt)

**Empfehlung: Sammeln per GitHub Action.**
- Die Action ruft Open Charge Map mit einem Schlüssel ab, der als GitHub-Secret hinterlegt ist. Erst ein vollständiger Abruf, danach täglich nur die Änderungen (`modifiedsince`), also wenige Abfragen pro Tag.
- Daraus entstehen Kacheln für Europa wie heute für die Niederlande. Die App braucht dann keinen eigenen Schlüssel mehr, auch für Dritte.
- Der Schlüssel wird nie ausgeliefert.
- Es entstehen keine Kosten, und die App-Adresse bleibt gleich.
- Ein eigener Schlüssel in der App bleibt optional als Live-Abfrage.

**Bedingungen:**
- Lizenzen je Datenquelle beachten: OCM-eigene Daten stehen unter CC BY-SA 4.0 (Namensnennung, Weitergabe unter gleicher Lizenz). Einträge anderer Datenanbieter nur mit offener Lizenz übernehmen (Feld *License* der Datenanbieter).
- Die Nutzungsbedingungen und API-Limits von openchargemap.org müssen vor der Umsetzung gelesen werden. Die Seite ist aus der Prüfumgebung nicht erreichbar.
- Aktualität: täglich statt live. Die OCM-Daten sind Community-Daten, Preise und Status ändern sich dort selten.

**Verworfen:**
- *Proxy-Dienst* (z. B. Cloudflare Worker): verlangt ein weiteres Konto beim Nutzer. Er wäre öffentlich aufrufbar, sodass Fremde das Kontingent des Schlüssels verbrauchen könnten.
- *Offizieller OCM-Export* (github.com/openchargemap/ocm-export): zuletzt im April 2026 aktualisiert, also zu alt.

**Erforderlich nach Freigabe:**
1. Einen zweiten, eigenen OCM-Schlüssel nur für die Action anlegen.
2. Ihn als Secret `OCM_API_KEY` im Repository speichern.
3. Danach Umsetzung und Tests (Wien, Innsbruck, Bozen, Venedig, Zagreb, Madrid).
