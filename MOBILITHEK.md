# Mobilithek – AFIR-Ladedaten selbst beziehen (Anleitung für den Projektinhaber)

Stand 14.12.2026. Die technische Anbindung ist in ChargeCompare 2.12 vorbereitet (`pipeline/build_mobilithek.py`, Schritt „Mobilithek AFIR“ im Veröffentlichungs-Workflow). Sie bleibt inaktiv, bis die folgenden Schritte erledigt sind. Es entstehen keine Kosten (Mobilithek, Abonnements und Zertifikat sind laut Mobilithek-FAQ kostenfrei).

## Was die Mobilithek liefert (geprüft im öffentlichen Katalog)
- **Kein bundesweites Gesamtpaket**: AFIR-Daten werden je Betreiber angeboten – 47 Angebote „AFIR-recharging-stat-…“ (Standorte, Ladepunkte, Ad-hoc-Preise) und 42 „AFIR-recharging-dyn-…“ (Belegung/Status, Preisänderungen), Format DATEX II v3 (JSON), alle „gebrokert“ (Abruf nur mit Abonnement).
- **Lizenzen** je Angebot: 59 frei nutzbar (CC0/CC BY 4.0), 14 „eingeschränkt, kostenfrei“, 16 ohne Lizenzangabe. Für die öffentliche App nur die frei nutzbaren abonnieren (Liste: `pipeline/mobilithek_offers.json`, Feld `recommended`).
- **Freigabe**: bei fast allen Angeboten keine Freigabe durch den Anbieter nötig; bei 7 Angeboten muss der Anbieter das Abonnement bestätigen.
- **Mehrwert gegenüber heute**: Die Preise der wichtigsten deutschen Betreiber bezieht ChargeCompare bereits über das Projekt Ladekrone (selbst aus der Mobilithek). Eigene Abos bringen (1) **aktuelle Belegung** für Deutschland (dynamische Angebote), (2) weitere Betreiber, (3) Unabhängigkeit von Ladekrone.

## Schritte (ca. 20–30 Minuten)
1. Anmelden: https://mobilithek.info/ → „Anmelden“ (Organisation ist laut Mobilithek bereits freigegeben).
2. Rolle prüfen: „Meine Organisation“ → Mitglieder → das eigene Konto braucht die Rollen **„Bestellmanagement“** (zum Abonnieren) und **„Organisationsadministration“** (für das Maschinenkonto).
3. Angebote abonnieren – je Zeile das Angebot öffnen und „Abonnieren“ wählen, Anlieferung **PULL**:

| Datenangebot (exakte Bezeichnung) | Anbieter | Inhalt | Lizenz | Link |
|---|---|---|---|---|
| AFIR-recharging-stat-Tesla | Tesla Germany GmbH | statisch (Standorte, Ladepunkte, Ad-hoc-Preise) | cc-zero | [Angebot öffnen](https://mobilithek.info/offers/953828817873125376) |
| AFIR-recharging-dyn-Tesla | Tesla Germany GmbH | dynamisch (Belegung, Preisänderungen) | cc-zero | [Angebot öffnen](https://mobilithek.info/offers/953843379766972416) |
| AFIR-recharging-stat-EnBWmobility+ | EnBW AG | statisch (Standorte, Ladepunkte, Ad-hoc-Preise) | 4.0 | [Angebot öffnen](https://mobilithek.info/offers/907574882292453376) |
| AFIR-recharging-dyn-EnBWmobility+ | EnBW AG | dynamisch (Belegung, Preisänderungen) | 4.0 | [Angebot öffnen](https://mobilithek.info/offers/907575401287241728) |
| AFIR-recharging-stat-Eco-Movement-v3 (JSON) | Eco-Movement | statisch (Standorte, Ladepunkte, Ad-hoc-Preise) | 4.0 | [Angebot öffnen](https://mobilithek.info/offers/954064102947180544) |
| AFIR-recharging-dyn-Eco-Movement-v2 (JSON) | Eco-Movement | dynamisch (Belegung, Preisänderungen) | 4.0 | [Angebot öffnen](https://mobilithek.info/offers/955166494396665856) |
| AFIR-recharging-stat-VolkswagenGroupCharging | Volkswagen Group Charging | statisch (Standorte, Ladepunkte, Ad-hoc-Preise) | cc-zero | [Angebot öffnen](https://mobilithek.info/offers/983008874583728128) |
| AFIR-recharging-dyn-VolkswagenGroupCharging | Volkswagen Group Charging | dynamisch (Belegung, Preisänderungen) | cc-zero | [Angebot öffnen](https://mobilithek.info/offers/983006934617260032) |
| AFIR-recharging-stat-Qwello-Deutschland-GmbH | Qwello Deutschland GmbH | statisch (Standorte, Ladepunkte, Ad-hoc-Preise) | cc-zero | [Angebot öffnen](https://mobilithek.info/offers/972963216296222720) |
| AFIR-recharging-dyn-Qwello-Deutschland-GmbH | Qwello Deutschland GmbH | dynamisch (Belegung, Preisänderungen) | cc-zero | [Angebot öffnen](https://mobilithek.info/offers/972966368902897664) |
| AFIR-recharging-stat-SMATRICS | SMATRICS GmbH & Co KG | statisch (Standorte, Ladepunkte, Ad-hoc-Preise) | cc-zero | [Angebot öffnen](https://mobilithek.info/offers/980809280034390016) |
| AFIR-recharging-dyn-SMATRICS | SMATRICS GmbH & Co KG | dynamisch (Belegung, Preisänderungen) | cc-zero | [Angebot öffnen](https://mobilithek.info/offers/961319990963605504) |
| AFIR-recharging-stat-LichtBlick eMobility | LichtBlick eMobility GmbH | statisch (Standorte, Ladepunkte, Ad-hoc-Preise) | cc-zero | [Angebot öffnen](https://mobilithek.info/offers/962721207430316032) |
| AFIR-recharging-dyn-LichtBlick eMobility | LichtBlick eMobility GmbH | dynamisch (Belegung, Preisänderungen) | cc-zero | [Angebot öffnen](https://mobilithek.info/offers/962731482363617280) |
| AFIR-recharging-stat-EDRI | Ampeco Ltd. | statisch (Standorte, Ladepunkte, Ad-hoc-Preise) | cc-zero | [Angebot öffnen](https://mobilithek.info/offers/972837891969273856) |
| AFIR-recharging-dyn-EDRI | Ampeco Ltd. | dynamisch (Belegung, Preisänderungen) | LICENSE_FREE_USE_OPEN_DATA | [Angebot öffnen](https://mobilithek.info/offers/972842599324557312) |
| AFIR-recharging-stat-EV Price | EW Pricing GmbH | statisch (Standorte, Ladepunkte, Ad-hoc-Preise) | cc-zero | [Angebot öffnen](https://mobilithek.info/offers/989311807176560640) |
| AFIR-recharging-dyn-EV Price | EW Pricing GmbH | dynamisch (Belegung, Preisänderungen) | cc-zero | [Angebot öffnen](https://mobilithek.info/offers/989311073915731968) |
| AFIR-recharging-stat-chargecloud-json | chargecloud GmbH | statisch (Standorte, Ladepunkte, Ad-hoc-Preise) | cc-zero | [Angebot öffnen](https://mobilithek.info/offers/978597062404620288) |
| AFIR-recharging-dyn-chargecloud-json | chargecloud GmbH | dynamisch (Belegung, Preisänderungen) | cc-zero | [Angebot öffnen](https://mobilithek.info/offers/980862594474274816) |
| AFIR-recharging-stat-MONTA | Monta ApS | statisch (Standorte, Ladepunkte, Ad-hoc-Preise) | LICENSE_FREE_USE_OPEN_DATA | [Angebot öffnen](https://mobilithek.info/offers/963836072152719360) |
| AFIR-recharging-dyn-MONTA | Monta ApS | dynamisch (Belegung, Preisänderungen) | cc-zero | [Angebot öffnen](https://mobilithek.info/offers/963870983660167168) |
| AFIR-recharging-stat-Wirelane | Wirelane GmbH | statisch (Standorte, Ladepunkte, Ad-hoc-Preise) | cc-zero | [Angebot öffnen](https://mobilithek.info/offers/869246425829892096) |
| AFIR-recharging-dyn-Wirelane | Wirelane GmbH | dynamisch (Belegung, Preisänderungen) | cc-zero | [Angebot öffnen](https://mobilithek.info/offers/876587237907525632) |

   (Vollständige Liste aller 89 Angebote mit Lizenz: `pipeline/mobilithek_offers.json`; Vorschlag: alle mit `"recommended": true`.)
4. Maschinenkonto anlegen: „Meine Organisation“ → Tab **„Maschinenkonten“** → „Maschinenkonto hinzufügen“ → Name z. B. `chargecompare-pipeline` → Abschnitt „Zertifikat“ → **„Zertifikat beantragen“** (Mobilnummer angeben). Das Zertifikat kommt per E-Mail, das Passwort per SMS.
5. Zertifikat in PEM umwandeln (auf dem eigenen Rechner, nicht im Chat teilen):
   `openssl pkcs12 -in zertifikat.p12 -clcerts -nokeys -out cert.pem` und `openssl pkcs12 -in zertifikat.p12 -nocerts -nodes -out key.pem`
6. In GitHub hinterlegen: Repository **bunomito-cloud/chargecompare** → Settings → Secrets and variables → Actions → „New repository secret“:
   - `MOBILITHEK_CERT` = Inhalt von cert.pem
   - `MOBILITHEK_KEY` = Inhalt von key.pem
   - `MOBILITHEK_SUBSCRIPTIONS` = JSON mit Angebots- und Abo-Nummer, z. B. `{"953828817873125376":"<Abo-ID>", "953843379766972416":"<Abo-ID>"}` (Abo-ID steht unter „Meine Abonnements“).
7. Fertig – beim nächsten stündlichen Lauf holt die Pipeline die Daten (`https://m2m.mobilithek.info/…/subscription?subscriptionID=…`, Client-Zertifikat). Zugangsdaten werden nie ins Repository oder Protokoll geschrieben; die App zeigt dann „Mobilithek AFIR (eigenes Abonnement)“ als Quelle und für diese Betreiber die Belegung.

Hinweis: Vertragsbedingungen der einzelnen Datenangebote werden beim Abonnieren angezeigt – bitte selbst prüfen (insbesondere bei „eingeschränkt“/„ohne Lizenz“ nicht abonnieren, wenn die Weiterveröffentlichung in der App nicht ausdrücklich erlaubt ist).
