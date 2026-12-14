# ChargeCompare – privater Zugang (ab 2.13)

ChargeCompare kann als **private App** für einen ausgewählten Personenkreis betrieben werden. Der Schutz ist echt und serverseitig: Ohne gültige persönliche Sitzung liefert der Server keine einzige App-Datei aus. Das Weiterleiten der App-Adresse verschafft deshalb keinen Zugang.

| Baustein | Dienst | Kosten |
|---|---|---|
| App, Anmeldung, Benutzerverwaltung | Cloudflare Workers **Free** (Adresse `chargecompare.<subdomain>.workers.dev`) | 0 € |
| Benutzerliste, Sitzungen, Einladungen | Cloudflare D1 **Free** | 0 € |
| Offene Ladedaten (unverändert, täglich/stündlich aktualisiert) | GitHub Pages | 0 € |
| Bereitstellung | GitHub Actions (`worker.yml`) | 0 € |

Es gibt keine eigene Domain und keine Zahlungsdaten. Kostenpflichtige Tarife werden nicht automatisch aktiviert: Im Free-Tarif endet die Leistung beim Tageslimit, statt Kosten auszulösen.

## Einmalige Einrichtung (etwa 15 Minuten, vollständig am iPhone möglich)

**1. Kostenloses Cloudflare-Konto anlegen.** Registrierung: <https://dash.cloudflare.com/sign-up>
- Mit E-Mail und Passwort registrieren und die E-Mail bestätigen.
- Keinen Tarif und keine Zahlungsart wählen. Workers Free ist automatisch aktiv.
- Angebote wie „Zero Trust“, „Pro“ oder „Workers Paid“ **nicht** auswählen.

**2. workers.dev-Subdomain festlegen.** Im Dashboard links **Workers & Pages** öffnen.
- Die angezeigte bzw. abgefragte Subdomain wird Teil der App-Adresse.
- Am besten einen neutralen Namen ohne Klarnamen wählen.

**3. API-Token erstellen.** Profil-Symbol → **Profil** → **API-Token** → **Token erstellen**.
- Vorlage **„Cloudflare Workers bearbeiten“** („Edit Cloudflare Workers“) wählen.
- Eine Berechtigung ergänzen: **Konto → D1 → Bearbeiten**.
- Unter Kontoressourcen das eigene Konto einschließen.
- **Weiter** → **Token erstellen** → Token kopieren. Er wird nur einmal angezeigt.

**4. Konto-ID kopieren.** Sie steht unter **Workers & Pages** rechts als „Konto-ID“ (Account ID). Sie ist auch die lange Zeichenfolge in der Dashboard-Adresse.

**5. Drei Secrets bei GitHub hinterlegen.** Im Repository **Settings → Secrets and variables → Actions → New repository secret** öffnen. Am iPhone ggf. die Desktop-Ansicht in Safari nutzen.

| Name | Wert |
|---|---|
| `CLOUDFLARE_API_TOKEN` | Token aus Schritt 3 |
| `CLOUDFLARE_ACCOUNT_ID` | Konto-ID aus Schritt 4 |
| `CC_ADMIN_SETUP_CODE` | eigener, langer Einrichtungscode (mind. 20 Zeichen, z. B. ein von iCloud-Schlüsselbund erzeugtes Passwort) – zusätzlich im Passwort-Manager speichern |

**6. Bereitstellen.** **Actions → „Privater Zugang bereitstellen“ → Run workflow**.
- Nach etwa 1–2 Minuten steht in der Zusammenfassung des Laufs die App-Adresse.
- Der Workflow legt die Datenbank selbst an.
- Er erzeugt auch den geheimen Hash-Zusatz `TOKEN_PEPPER` selbst. Dieser verlässt Cloudflare nie.

**7. Als Administrator anmelden.** In Safari `https://chargecompare.<subdomain>.workers.dev/admin/setup` öffnen und den Code aus Schritt 5 eingeben. Jeder Code funktioniert nur einmal.

**8. Home-Bildschirm-App des Administrators einrichten.**
- In der App **Einstellungen → Zugang → „Weiteres Gerät anmelden“** wählen.
- Dann in Safari **Teilen → Zum Home-Bildschirm**.
- Die Home-Bildschirm-App öffnen und den Gerätecode eingeben.
- Grund: Das iPhone trennt den Speicher von Safari und Home-Bildschirm-App.

## Ersten Freund freischalten

1. `…workers.dev/admin` öffnen, Namen eintragen (E-Mail optional), Laufzeit wählen und **„Hinzufügen und Einladung erzeugen“** tippen.
2. **Teilen** tippen und den Link per Nachricht nur an diese Person schicken.
3. Der Freund öffnet den Link in Safari und tippt auf **„Zugang auf diesem Gerät aktivieren“**. Danach ist er 30 Tage angemeldet.
4. Für die Home-Bildschirm-App: Er wählt **Einstellungen → Zugang → Gerätecode**, dann **Zum Home-Bildschirm**, öffnet die App und gibt den Code ein.

Einladungslinks gelten 7 Tage und nur einmal. Gerätecodes gelten 15 Minuten und nur einmal. Abgelaufen? Unter **„Einladung“** einfach eine neue erzeugen.

## Verwaltung

| Aktion | Wirkung |
|---|---|
| **Sperren** | Sofort: Alle Sitzungen enden und offene Einladungen verfallen. Beim nächsten Online-Kontakt wird der App-Cache auf dem Gerät gelöscht. |
| **Freischalten** | Der Benutzer ist wieder aktiv und braucht eine neue **Einladung**. Seine lokalen Daten auf dem Gerät bleiben erhalten. |
| **Abmelden** | Beendet alle Sitzungen des Benutzers, ohne ihn zu sperren. |
| **Entziehen** | Dauerhaft. „Wieder aufnehmen“ ist nur bewusst möglich. |
| Laufzeit | Der Zugang endet automatisch zum gewählten Datum. |

**Admin-Wiederherstellung** (z. B. neues iPhone): `CC_ADMIN_SETUP_CODE` bei GitHub auf einen **neuen** Wert setzen, den Workflow erneut ausführen und `/admin/setup` mit dem neuen Code öffnen. Alle alten Administrator-Sitzungen enden dabei.

## Umzug persönlicher Daten aus der bisherigen öffentlichen App

Die neue Adresse ist ein anderer Ursprung. Der Browser trennt die gespeicherten Daten deshalb.
1. In der **bisherigen** App: **Einstellungen → Sicherung → „Daten exportieren“**. Der Text wird kopiert.
2. In der **neuen** App, am besten in der Home-Bildschirm-App: **Einstellungen → Sicherung** öffnen, den Text einfügen und **„Sicherung einspielen“** tippen.
3. Den Open-Charge-Map-Schlüssel neu eintragen. Er wird bewusst nie exportiert.

## Öffentliche App abschalten (erst nach Freigabe)

In `.github/workflows/pages.yml` `PUBLIC_APP: 'off'` setzen. Dann bleiben auf GitHub Pages nur noch die offenen Daten und ein Hinweis. Installierte öffentliche Fassungen räumen ihren App-Cache und melden ihren Service Worker ab. Vorher müssen alle Nutzer ihre Daten umgezogen haben.

## Grenzen

- Der **Quelltext** und die **offenen Ladedaten** sind im öffentlichen Repository bzw. auf GitHub Pages weiterhin einsehbar. Geschützt sind die gehostete App und die Konten, nicht der Code. Ein technisch versierter Dritter könnte die App aus dem öffentlichen Code selbst bauen. Seine Anmeldung bei *diesem* Server bekäme er trotzdem nicht. Abhilfe wäre ein privates Repository; das ändert die Sichtbarkeit und erfordert deshalb eine eigene Freigabe.
- Bereits heruntergeladene Inhalte bleiben offline nutzbar, bis das Gerät wieder Kontakt zum Server hat. Danach werden sie gelöscht.
- Wer Einladung oder Gerätecode freiwillig weitergibt, gibt Zugang weiter. Gegenmittel: Codes sind einmalig, kurzlebig und in der Übersicht sichtbar („Geräte: n“) und lassen sich sofort sperren.
- Free-Tarif: 100 000 Anfragen pro Tag (Reset 01:00 MEZ). Bei 20 Personen entspricht das grob 150 App-Starts pro Person und Tag. Bei Überschreitung öffnet die installierte App aus dem Gerätespeicher. Anmeldung und Verwaltung sind bis zum Reset nicht möglich.
