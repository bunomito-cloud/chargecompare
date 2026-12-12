# ChargeCompare auf dem iPhone – Kurzanleitung

## Einrichten (einmalig, ca. 3 Minuten)
1. Den App-Link in **Safari** öffnen (nach der Veröffentlichung, z. B. `https://<name>.github.io/chargecompare/`).
2. Teilen-Symbol → **„Zum Home-Bildschirm“** → Hinzufügen. Ab jetzt startet die App im Vollbild wie eine normale App.
3. **Einstellungen** (oben rechts):
   - *Open-Charge-Map-Schlüssel* eintragen (kostenlos: openchargemap.org → Registrieren → „My Profile“ → „My Apps“ → API-Key). Ohne Schlüssel funktionieren Deutschland und die Niederlanden trotzdem.
   - *Zahlungsprofil* prüfen (Tesla-Konto, Visa, Mastercard, Girocard, Maestro, Apple Pay, Betreiber-Apps).
   - Fahrzeugwerte passen für das Model 3 SR LFP (57,5 kWh nutzbar, 170 kW DC, 11 kW AC); bei Bedarf ändern.

## Benutzen
- **Ort/PLZ**: Ort oder Postleitzahl eingeben → „Empfehlung berechnen“. Standard: 15 km, DC ab 50 kW, 40 kWh.
- **Strecke**: Start, Ziel, optional Zwischenziele (z. B. „Brennerpass“ für die Brennerroute).
  Mit *Akkustand* (unter „Filter & Fahrzeug“) erstellt die App einen Ladeplan oder meldet „kein Ladestopp nötig“.
- **Datum/Uhrzeit** ändern zeigt die Preise zu diesem Zeitpunkt (z. B. günstigere Nachttarife).
- Jede Empfehlung zeigt Preis und Status, Gesamtkosten, Umweg, Zahlungsweg, Zugang, Quelle und Datenstand.
  „Alle Preisangaben & Quellen“ klappt die Details auf. Die Karte und die Liste sind verknüpft: Ein Tipp auf einen Marker springt zur Karte und umgekehrt.
- **Apple Karten / Google Maps** startet die Navigation (Google auf Strecken als Route über den Lader).

## Tesla-Fahrerpreis und Preise vor Ort
- Tesla veröffentlicht den Preis für Tesla-Fahrer nicht. Lies ihn in der Tesla-App bzw. im Auto ab und tippe am Supercharger auf **„Preis erfassen“** (Art „Tesla-Fahrertarif“, optional mit Uhrzeitfenster). Der Wert gilt 30 Tage als BESTÄTIGT.
- An fremden Säulen lässt sich der angezeigte Preis genauso erfassen. Gilt er laut Säule oder App für das ganze Netz, setze den Haken **„für alle Stationen dieses Betreibers im Land“**. Dann wird er überall wiederverwendet.

## Preise recherchieren (Österreich, Italien …)
1. Suche ausführen → unten **„Preise recherchieren & übernehmen“** → „Prompt erzeugen“ → „Prompt kopieren“.
2. In Claude (mit Websuche) einfügen und die Antwort komplett kopieren.
3. In das Feld „KI-Antwort“ einfügen → **Übernehmen**. Einträge ohne Quelle oder ohne Geltungsbereich werden abgelehnt.
   Die übernommenen Tarife gelten für alle Orte mit demselben Betreiber und werden nach 30 Tagen automatisch VERALTET.

## Sichern
Einstellungen → „Daten exportieren“ kopiert alle Einstellungen und Preise. Über „Sicherung einspielen“ lassen sie sich wiederherstellen, z. B. auf einem neuen iPhone.
Hinweis: iOS kann den Speicher von Web-Apps löschen, die lange (Wochen) nicht geöffnet wurden. Exportiere die Daten deshalb gelegentlich.

## Kurzer Geräte-Check nach der Installation
Bamberg suchen → Karte mit Preisen, Empfehlungen sichtbar? „Apple Karten“ öffnet die Navigation? App schließen, neu öffnen → letzter Ort und Einstellungen noch da?
