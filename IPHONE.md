# ChargeCompare auf dem iPhone – Kurzanleitung

## Einrichten (einmalig, ca. 3 Minuten)
1. Den App-Link in **Safari** öffnen : **https://bunomito-cloud.github.io/chargecompare/**.
2. Teilen-Symbol → **„Zum Home-Bildschirm“** → Hinzufügen. Ab jetzt startet die App im Vollbild wie eine normale App.
3. **Einstellungen** (oben rechts):
   - *Open-Charge-Map-Schlüssel* eintragen (kostenlos: openchargemap.org → Registrieren → „My Profile“ → „My Apps“ → API-Key). Ohne Schlüssel funktionieren Deutschland und die Niederlanden trotzdem.
   - *Zahlungsprofil* prüfen (Tesla-Konto, Visa, Mastercard, Girocard, Maestro, Apple Pay, Betreiber-Apps).
   - *Sicherheitsreserve* (Standard 20 %) und *Komfortgrenze* (Standard 15 % Aufpreis für die „bequemste“ Option) unter „Filter & Fahrzeug“.
   - Fahrzeugwerte passen für das Model 3 SR LFP (57,5 kWh nutzbar, 170 kW DC, 11 kW AC); bei Bedarf ändern.

### Damit der OCM-Schlüssel erhalten bleibt
- **Immer die Home-Bildschirm-App benutzen.** Sie und Safari-Tabs haben getrennte Speicher: Ein in Safari eingetragener Schlüssel fehlt in der Home-Bildschirm-App und umgekehrt.
- In normalen Safari-Tabs löscht iOS Website-Daten nach **7 Tagen ohne Nutzung**, im **privaten Modus** beim Schließen des Tabs. Die Home-Bildschirm-App ist davon nicht betroffen.
- Unter *Einstellungen → Datenzugang* steht, wo gerade gespeichert wird. Kann nicht gespeichert werden, meldet die App das.
- Auch „Verlauf und Websitedaten löschen“ in den iOS-Einstellungen entfernt den Schlüssel. Updates der App löschen ihn nicht.

## Benutzen
- **Ort/PLZ**: Ort oder Postleitzahl eingeben → „Empfehlung berechnen“. Standard: 15 km, DC ab 50 kW, 40 kWh.
- **Strecke**: Start, Ziel, optional Zwischenziele (z. B. „Brennerpass“ für die Brennerroute).
  Der Preis an jedem Ladestopp gilt zur geschätzten Ankunftszeit. Darin sind die Ladepausen der vorherigen Stopps enthalten (Anzeige „inkl. … min vorheriger Ladepausen“).
  Mit *Akkustand* (unter „Filter & Fahrzeug“) erstellt die App einen Ladeplan oder meldet „kein Ladestopp nötig“.
- **Datum/Uhrzeit** ändern zeigt die Preise zu diesem Zeitpunkt (z. B. günstigere Nachttarife).
- Jede Empfehlung zeigt Preis und Status, Gesamtkosten, Umweg, Zahlungsweg, Zugang, Quelle und Datenstand.
  „Alle Preisangaben & Quellen“ klappt die Details auf. Die Karte und die Liste sind verknüpft: Ein Tipp auf einen Marker springt zur Karte und umgekehrt.
- **Apple Karten / Google Maps** startet die Navigation (Google auf Strecken als Route über den Lader).

## Tesla-Fahrerpreis (automatisch)
- Die App lädt die **Tesla-Fahrertarife** täglich automatisch mit Preisen je Uhrzeit, Quelle: Kilowatt Index. In den Details stehen Datenstand und ein Link zur Quelle.
- Der Preis für Fremdfahrzeuge erscheint nur zum Vergleich und wird nie als Tesla-Preis verwendet. Fehlt für einen Supercharger der Fahrertarif, steht dort **UNBEKANNT** und der Supercharger fließt nicht in den Preisvergleich ein.
- Optional kannst du einen Preis selbst erfassen („Preis erfassen“). Eigene Werte haben Vorrang.

## Karte
- Preisfarben: **grün** günstig, **orange** mittel, **rot** teuer (bezogen auf das aktuelle Suchergebnis). Grau heißt Preis unbekannt. Die nummerierten schwarzen Marker sind die Empfehlungen.
- Eng beieinander liegende Stationen werden zusammengefasst. Die Zahl zeigt die Anzahl, darunter steht der günstigste Preis. Ein Tipp darauf vergrößert den Ausschnitt.
- „Veraltete Preise zeigen“ blendet alte Preisangaben grau und kursiv ein. Sie zählen nie im Vergleich.
- Wechselst du einen Filter (AC/DC, Mindestleistung, Radius, Reserve, Komfortgrenze), rechnet die App das Ergebnis sofort neu.
- Die **Legende** unter der Karte zeigt die Farben in einer Zeile. Ein Tipp auf „Legende“ klappt alle Markerarten mit Erklärung und den aktuellen Preisgrenzen auf.
- **Karte folgt** (Schalter unter der Karte, standardmäßig an): Verschiebst oder zoomst du die Karte nach einer Ortssuche, lädt die App Stationen und Preise des sichtbaren Ausschnitts nach, sobald die Bewegung endet. Liste und Empfehlungen zeigen dann den Ausschnitt. Entfernung, Mehrweg und Kosten gelten weiter ab dem gesuchten Ort, nicht ab der Kartenmitte. Ist der Ausschnitt zu groß (über ca. 160 km Diagonale), erscheint „bitte hineinzoomen“. Bei Strecken lädt die App nichts nach.
- Scrollst du unter die Karte, erscheint unten rechts **„↑ Zur Karte“**. Ein Tipp springt zurück, ohne neu zu rechnen. Ausschnitt, Zoom und ausgewählte Station bleiben erhalten.

## Betriebsstatus und Belegung

- Ecke des Preisschilds: ✓ frei · halb gefüllt = teilweise belegt · ● vollständig belegt · ? Status unbekannt. Die Farbe des Schilds bleibt der Preis.
- Live-Belegung gibt es nur in den Niederlanden (NDW, stündlich). In Deutschland, Österreich, Italien und bei Tesla steht „Status unbekannt“ – das heißt nicht defekt.
- Gestörte Stationen werden nie empfohlen und sind ausgeblendet; einblenden über Legende → „gestörte Stationen zeigen“.
- Belegung ist eine Momentaufnahme; bei weiter entfernten Zielen weist die Karte darauf hin, dass sie sich bis zur Ankunft ändern kann.

## Infrastruktur am Ladeort (ab 2.4)

Nichts einschalten nötig – die Infrastruktur erscheint automatisch:

- **Stationsliste:** Symbole 🚻 Toilette · ☕ Café/Bäckerei · 🍽 Restaurant/Imbiss · 🛒 Einkauf · 🌳 Grünfläche · ☂ Wetterschutz/überdacht (im Umkreis, Standard 500 m). „–“ = in OpenStreetMap nichts eingetragen.
- **Empfehlungen:** Zeile „Infrastruktur ≤ 500 m“ und darunter „Infrastruktur im Umkreis“ mit allen Einrichtungen einzeln: Name, Art, Entfernung (Luftlinie und geschätzter Fußweg), Öffnungszustand zur Ankunftszeit, bei Toiletten Zugang und Gebühr. Fehlende Angaben stehen ausdrücklich als „unbekannt“ da.
- **Station antippen (Karte):** Popup mit den nächsten Einrichtungen; auf der Karte erscheinen sie als einzelne Punkte mit Umkreis.
- **Komfortstopp:** zusätzliche Empfehlung mit Toilette und (geöffneter) Verpflegung bzw. Einkauf, mit den Mehrkosten gegenüber der günstigsten Option.
- **Einstellen:** „Filter & Fahrzeug“ → „Umkreis Infrastruktur“ (100/250/500/1000 m) und „Nur Stationen mit: Toilette / Gastronomie / Einkauf“. Wird gespeichert.
- Daten: OpenStreetMap (Deutschland, Österreich, Italien, Niederlande), wöchentlich aktualisiert, im Gerät zwischengespeichert. Außerhalb dieser Länder: „keine Daten für dieses Gebiet“.

## Tarif, Zahlung und Infrastruktur (ab 2.6)

- **Jede Empfehlung zeigt kompakt:** Preis · Tarifart · Zeitfenster („Keine Zeitfenster ausgewiesen“, wenn die Quelle keine nennt) · Zahlung und Voraussetzungen mit Stufe · Leistung/Ladezeit · Betrieb/Belegung · Infrastruktur.
- **Stufen:** *Zahlung belegt* (Quelle nennt einen Zahlungsweg, der zu deinem Profil passt) · *Ad-hoc gesetzlich* (Kartenzahlung ohne Registrierung ist nach EU-Recht vorgeschrieben; ob am Terminal oder per QR-Code/Browser, meldet die Quelle nicht) · *Nutzbarkeit ungeklärt* (wird angezeigt, aber nicht als sicher empfohlen) · *nicht im Profil*.
- **„Tarif, Zahlungswege & Voraussetzungen“ aufklappen:** Zeitfenster der nächsten 24 h und nächster Preiswechsel, MwSt-Ausweis, Tabelle der Zahlungswege (✓ belegt · ✕ ausgeschlossen · ? nicht belegt, jeweils mit Quelle), Konto/App, Gebühren, Kartenreservierung, Link zur Betreiber-/Zahlungsseite, falls bekannt.
- **Zahlungsprofil:** Einstellungen → Zahlungsmittel; neu: Google Pay und PayPal (standardmäßig aus).
- **Preis erfassen:** Zahlungsweg genau wählen (z. B. „Kreditkarte online“, „girocard am Terminal“) – „Karte (Form unklar)“, wenn du die Art nicht gesehen hast.
- **Infrastruktur:** getrennt nach „Direkt am Ladestandort“ (≤ 75 m oder gleiche Adresse) und „In der Umgebung“, je Art die nächstgelegene und die nächstgelegene geöffnete Einrichtung. Öffnungszustand zur Ankunftszeit laut veröffentlichten Öffnungszeiten (inkl. Feiertage), nicht live bestätigt. Fußweg als Route, wenn erreichbar, sonst als „geschätzt“ gekennzeichnet.

## Neu in 2.7

- **📍 Aktueller Standort**: unter „Ort oder PLZ“ bzw. „Start = aktueller Standort“ bei Strecken. Safari bzw. die Home-Bildschirm-App fragt einmal nach der Freigabe. Abgelehnt? Die manuelle Suche funktioniert unverändert. Unter „Filter & Fahrzeug“ optional: beim Start bestimmen, bei geöffneter App mitführen (die Karte springt dabei nicht).
- **Karte zentrieren**: blauen Standortpunkt antippen oder die Schaltfläche ◎ oben links auf der Karte – Zoom und Filter bleiben, Stationen im neuen Ausschnitt werden nachgeladen. Beim Verschieben springt die Karte nicht zurück.
- **Weitere Stationen**: Ladestationen, die nur in OpenStreetMap stehen (z. B. Shell Recharge Sigmundstraße 104, Nürnberg), erscheinen grau gestrichelt mit Ladesymbol ⚡ – Preis und Zahlung unbekannt. Allgemein: graues ⚡ = Preis unbekannt; jeder Marker öffnet per Antippen die Details. Die Übersicht erklärt, wie viele Stationen der Filter ausblendet und wie viele ohne Preis sind.
- **Tesla Supercharger** tragen ein kleines „T“ zusätzlich zur Preisfarbe. Schnellfilter „Nur Tesla Supercharger“ und „Physisches Kartenterminal bestätigt“ unter „Filter & Fahrzeug“.
- **Gebühren**: Die Karte nennt Kosten aus Energie, Start- und Zeitgebühr. Mögliche Blockier-/Überlastungsgebühren stehen als Hinweis daneben (bei Tesla ab 80 % geplantem Ladeende als Warnung) und sind nicht eingerechnet. Maßgeblich bleibt die Anzeige in Tesla-App bzw. Fahrzeug.
- **Ladeprotokoll** (freiwillig): bei einer Empfehlung „Prognose speichern“, nach dem Laden unter „Ladeprotokoll“ kWh und Betrag laut Abrechnung eintragen. Die App zeigt die Abweichung. Daten bleiben auf dem iPhone; Export unter Einstellungen › Sicherung (abwählbar).
- **Tesla-Preise**: Der automatische Abruf ist ausgesetzt (Nutzungsbedingungen des Anbieters). Die zuletzt geladenen Preise bleiben sichtbar und werden mit zunehmendem Alter als HINWEIS bzw. VERALTET gekennzeichnet – vor dem Laden in der Tesla-App prüfen.

## Meine Ladekarten & Tarife (ab 2.8)

- Einstellungen › „Meine Ladekarten & Tarife“: je Anbieter den vorhandenen Vertrag wählen (keine Kartennummern nötig, nur auf dem iPhone gespeichert).
- An Stationen aus dem eigenen Netz des Anbieters (z. B. EWE Go, EnBW, IONITY, Aral pulse) rechnet die App mit deinem Tarif, wenn er günstiger ist; die Karte zeigt „Dein Tarif“ und die Ersparnis gegenüber dem Ad-hoc-Preis.
- Partner-/Roamingpreise (z. B. EWE-Go-Partnerstationen, MAINGAU, Shell Recharge, Plugsurfing) werden je Ladepunkt nicht veröffentlicht – dort steht „Preis an dieser Station nicht belegt“, bitte in der Anbieter-App prüfen.
- Filter unter „Filter & Fahrzeug“ › Tarife: alle Tarife, nur Stationen mit meinen Ladekarten, nur Ad-hoc-Angebote.

## Neu in 2.12

- **Hauptempfehlung = günstigste bestätigte Option.** Ist ein unverbindlicher Preis günstiger, erscheint er zusätzlich als „Potenziell günstiger“ – er verdrängt die bestätigte Option nicht mehr.
- Je Preis nur noch **eine** Kennzeichnung (BESTÄTIGT, UNVERBINDLICH, OBERGRENZE, VERALTET, UNBEKANNT); der Zahlungsweg steht getrennt daneben.
- **Wien Energie:** Tanke kWh GO/SMART/PRO laut offiziellem Preisblatt; Direct Payment an allen öffentlich zugänglichen Säulen (laut Wien Energie); Partnernetz 0,70 €/kWh als Hinweis.
- **EnBW:** Preise laut EnBW-Ladereport (S 0,56 · M 0,46 · L 0,39 €/kWh an EnBW-Stationen); ab 15.12.2026 rechnerisch −2 ct (als „abgeleitet“ gekennzeichnet).

## Neu in 2.11

- **Wien:** Wien-Energie-Ladestationen zeigen den Direct-Payment-Preis 0,56 €/kWh (≈, weil Direct Payment nur an Säulen mit QR-Code möglich ist). Tanke kWh GO, SMART und PRO sind unter „Meine Ladekarten & Tarife“ wählbar. Deutsche Tarife (z. B. MAINGAU) werden nicht mehr an österreichischen Stationen angezeigt.
- **EnBW:** eigenes Netz Tarif S 0,54 €/kWh ab 15.12.2026; an Ladepunkten anderer Betreiber nur als Preisspanne (nicht im Vergleich).
- **Südtirol/Trentino:** zusätzliche Stationen mit Leistung und aktueller Belegung aus dem Open Data Hub.
- **„Warum kein Preis?“** steht im Stationsfenster, wenn ein Preis fehlt.
- Bei späterem Ladebeginn wird die aktuelle Belegung nur noch angezeigt, aber nicht mehr für Ausweichempfehlungen genutzt.

## Neu in 2.10

- **Preisqualität auf einen Blick:** Zahl ohne Zeichen = bestätigter, mit deinem Zahlungsprofil nutzbarer Preis · **≈** = unverbindlicher Hinweis · **≤** = Preisobergrenze · „alt“ = veraltet · ⚡ grau = kein Preis. Gilt für Karte, Liste, Empfehlungen, Gesamtkosten und Ladeprotokoll. Gibt es nur unverbindliche Preise, steht über den Empfehlungen ein Hinweis.
- **Zeiten in Ortszeit der Station** (Tarifwechsel, Ankunft, Öffnungszeiten); weicht die Uhr deines Geräts ab, steht „Ortszeit“ dabei.
- **Neue offizielle Preislisten:** HEP ELEN und Petrol (Kroatien), OMV eMotion (Österreich), Free To X und Neogy (Italien, Neogy mit eigenem Südtirol-Preis), Fastned (Länderpreise), Enel mit Tag-/Nachtpreisen.
- Länder- und Südtirol-Zuordnung aus den Koordinaten, wenn eine Quelle kein oder ein falsches Land meldet.

## Neu in 2.9.2

- **LadeVerbundPlus oder N-ERGIE?** In „Meine Ladekarten & Tarife“ steht jetzt direkt unter beiden Auswahlfeldern, welcher Tarif passt: ohne Stromvertrag → LadeVerbundPlus-Tarif; Stromkund*in eines anderen teilnehmenden Stadtwerks → Partner-Tarif; N-ERGIE-Stromkund*in → „N-ERGIE“ (enthält die Partner-Preise bereits). Sind beide gewählt, erscheint ein Hinweis, dass „N-ERGIE“ allein genügt.
- **Slowenien:** Petrol-Ladestationen mit offiziellem Ad-hoc-Preis ohne Ladekarte (0,41 / 0,51 / 0,73 €/kWh je Leistung) inklusive Zeitpreis nach 180/60/40 Minuten; mit Petrol-Registrierung 0,37 / 0,47 / 0,66 €/kWh.
- **Italien:** wählbar „Enel X Way / Enel On Your Way“ (Pay per Use in der App, ohne Abo) mit den Preisen der offiziellen Enel-Preisliste vom 01.12.2026 – an Enel/Ewiva als Obergrenze, an rund 28 weiteren Betreibern (z. B. Be Charge/Plenitude, Atlante, Hera, Ionity, Neogy, Free To X) zum Tabellenpreis.

## Neu in 2.9

- **Schweiz und Frankreich** mit Preisen aus den amtlichen Verzeichnissen; Schweizer Preise in CHF werden mit dem EZB-Referenzkurs umgerechnet (Original und Kurs stehen beim Preis; die Kartenabrechnung kann abweichen).
- **Meine Ladekarten & Tarife:** neu LadeVerbundPlus (Standard- und Partner-Tarif), N-ERGIE-Stromkundentarif, MAINGAU-Preisstufen nach Betreiber, ČEZ (Tschechien). Je Tarif steht dabei, ob es eine kostenlose Registrierung, ein Abo oder ein Sondertarif für Energiekund*innen ist. Tesla wird automatisch über das Tesla-Zahlungsprofil berücksichtigt.
- **OCM-Schlüssel** ist in den Einstellungen verdeckt; „Anzeigen“ und „Kopieren“ nur auf Antippen.
- **Eigene historische Vergleichswerte** gibt es nur noch auf dem Gerät (Einstellungen › Vergleichswerte) – bei Bedarf dort neu eintragen.

## Version und Updates
- Neben dem Titel steht die geladene Version (z. B. **v2.2**).
- Die App sucht bei jedem Öffnen nach Updates. Ist ein Update bereit, steht neben dem Titel „Update bereit – tippen“. Ein Tipp lädt die neue Version. Einstellungen, Schlüssel und gespeicherte Preise bleiben erhalten.

## Zusätzliche Preise recherchieren (optional, z. B. Österreich, Italien)
1. Suche ausführen → unten **„Preise recherchieren & übernehmen“** → „Prompt erzeugen“ → „Prompt kopieren“.
2. In Claude (mit Websuche) einfügen und die Antwort komplett kopieren.
3. In das Feld „KI-Antwort“ einfügen → **Übernehmen**. Einträge ohne Quelle oder ohne Geltungsbereich werden abgelehnt.
   Die übernommenen Tarife gelten für alle Orte mit demselben Betreiber und werden nach 30 Tagen automatisch VERALTET.

## Sichern
Einstellungen → „Daten exportieren“ kopiert alle Einstellungen und Preise, aber **ohne** den Open-Charge-Map-Schlüssel. Beim Einspielen bleibt ein vorhandener Schlüssel erhalten. Über „Sicherung einspielen“ lassen sie sich wiederherstellen, z. B. auf einem neuen iPhone.
Hinweis: iOS kann den Speicher von Web-Apps löschen, die lange (Wochen) nicht geöffnet wurden. Exportiere die Daten deshalb gelegentlich.

## Kurzer Geräte-Check nach der Installation
Bamberg suchen → Karte mit Preisen, Empfehlungen sichtbar? „Apple Karten“ öffnet die Navigation? App schließen, neu öffnen → letzter Ort und Einstellungen noch da?
