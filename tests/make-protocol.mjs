// Erzeugt ABNAHME.md ausschließlich aus den gemessenen E2E-Ergebnissen (tests/artifacts/*.json)
import fs from 'node:fs';
import { execSync } from 'node:child_process';
const A = new URL('./artifacts/', import.meta.url).pathname;
const r = JSON.parse(fs.readFileSync(A + 'acceptance.json'));
const b = JSON.parse(fs.readFileSync(A + 'research-b.json'));
const unit = execSync('node --test tests/core.test.mjs 2>&1', { cwd: new URL('..', import.meta.url).pathname }).toString();
const pass = (unit.match(/# pass (\d+)/) || [])[1], fail = (unit.match(/# fail (\d+)/) || [])[1];
const e = v => String(v ?? '').replace(/\|/g, '/');
const eur = v => v == null ? '–' : Number(v).toFixed(2).replace('.', ',');
const cnt = s => Object.entries(s || {}).map(([k, v]) => `${k} ${v}`).join(', ');

let md = `# Gesamtabnahme ChargeCompare 2.0 – Prüfprotokoll

Erzeugt automatisch aus den Messdaten am ${new Date().toLocaleString('de-DE', { timeZone: 'Europe/Berlin' })} (Europe/Berlin).
Umgebung: Chromium (Playwright) mit iPhone-13-Profil (390×844, Touch, DPR 3), Sprache de-DE, Zeitzone Europe/Berlin, **echte Live-Daten** (Nominatim, OSRM, OSM-Karte, Mobilithek-AFIR via Ladekrone, NDW, Open Charge Map). Keine Beispieldaten.
Unit-Tests der Logik: **${pass} bestanden, ${fail} fehlgeschlagen** (\`node --test tests/core.test.mjs\`).

## 1. Ortssuchen (15 km, DC ≥ 50 kW, 40 kWh)

| Fall | Ort (geocodiert) | Stationen | mit aktuellem Preis | Status | Empfehlungen | Quellen OK | Dauer |
|---|---|---|---|---|---|---|---|
`;
for (const [k, x] of Object.entries(r).filter(([k]) => k.startsWith('ort-') || k.startsWith('ac-') || k.startsWith('nacht-'))) {
  md += `| ${e(k)} | ${e(x.where)} | ${x.stations} | ${x.priced} | ${e(cnt(x.statusCount))} | ${x.recs?.length ?? 0} | ${x.sources?.filter(s => s.startsWith('OK')).length}/${x.sources?.length} | ${x.seconds}s |\n`;
}
md += `\n### Empfehlungen je Ort (Auszug: Platz 1–3)\n\n`;
for (const [k, x] of Object.entries(r).filter(([k]) => k.startsWith('ort-') || k.startsWith('ac-') || k.startsWith('nacht-'))) {
  md += `**${e(k)}** – ${e(x.where)}\n\n`;
  if (!x.recs?.length) md += `- Keine Empfehlung: kein Lader mit aktuellem, belastbarem Preis (Stationen werden mit Status angezeigt; Rechercheworkflow siehe Abschnitt 4).\n`;
  for (const c of (x.recs || []).slice(0, 3)) md += `- ${e(c.label)}: ${e(c.op)}, ${e(c.addr)} – **${eur(c.price)} €/kWh** ${c.status} · ${e(c.tarif)} · ≈ ${eur(c.total)} € für ${c.energyKWh} kWh · Mehrweg ${eur(c.detourKm)} km · ${c.kw} kW · Quelle: ${e(c.source)}${c.updated ? ", Tarifmeldung " + String(c.updated).slice(0, 10) : ""} — _${e(c.why)}_\n`;
  md += '\n';
}
md += `## 2. Streckensuchen (gesamte Route, Korridor 5 km)

| Fall | Route | km | Stationen im Korridor | km-Abdeckung | mit Preis | Preislücken > 80 km | Szenario |
|---|---|---|---|---|---|---|---|
`;
for (const [k, x] of Object.entries(r).filter(([k]) => k.startsWith('strecke-'))) {
  md += `| ${e(k)} | ${e(x.where)} | ${x.routeKm} | ${x.stations} | ${x.kmCoverage?.join('–')} | ${x.priced} (km ${x.pricedKm?.first}–${x.pricedKm?.last}) | ${e(JSON.stringify(x.pricedKm?.gapsOver80km || []))} | ${x.trip ? (x.trip.noStop ? 'kein Stopp nötig, Ankunft ' + x.trip.arrivePct + ' %' : 'Stopp nötig (ohne Laden ' + x.trip.arrivePct + ' %)') : 'ohne SOC: nur Szenario'} |\n`;
}
for (const [k, x] of Object.entries(r).filter(([k]) => k.startsWith('strecke-'))) {
  md += `\n**${e(k)}** – ${e(x.verdict?.slice(0, 400))}\n\n`;
  for (const c of x.recs || []) md += `- ${e(c.label)}: ${e(c.op)} (${e(c.cc)}), ${e(c.addr)} – km ${c.kmAlong} – **${eur(c.price)} €/kWh** ${c.status} · ${e(c.tarif)} · ≈ ${eur(c.total)} € für ${c.energyKWh} kWh · Umweg ${eur(c.detourKm)} km · Zahlung: ${e(c.pay)}\n`;
}
const z = r['zahlung-nur-Tesla-Konto'];
md += `\n## 3. Zahlungsprofil

Profil nur „Tesla-Konto“ (alle Karten/Apple Pay/Apps aus), Nürnberg: Empfehlungen = ${z?.recs.map(c => `${e(c.op)} (${e(c.tarif)})`).join('; ')}.
→ Ad-hoc-Angebote (Karte/QR) werden bei fehlendem Zahlungsmittel nicht empfohlen. Tesla-Fahrertarif und Ad-hoc-/Fremdfahrzeugpreis werden getrennt geführt (Unit-Test 9).

## 4. Rechercheworkflow (tatsächlich durchgeführt)

1. App-Suche Bozen/Innsbruck/Wien → „Prompt erzeugen“ (Dateien \`tests/artifacts/prompt-*.txt\`). Vorher: Bozen ${r['ort-Bozen']?.priced}/${r['ort-Bozen']?.stations}, Innsbruck ${r['ort-Innsbruck']?.priced}/${r['ort-Innsbruck']?.stations}, Wien ${r['ort-Wien']?.priced}/${r['ort-Wien']?.stations} Stationen mit aktuellem Preis.
2. Recherche real per Websuche durch die KI; Antwort (\`tests/research-answer.json\`) mit Quellen-URLs, Geltungsbereich, Zahlungsweg; ein Eintrag absichtlich ohne Quelle.
3. In die App eingefügt → Ergebnis: „${e(b.importMsg)}“ (Eintrag ohne Quelle korrekt abgelehnt).
4. Wirkung ohne Codeänderung: Innsbruck „${e(b['nachRecherche-Innsbruck']?.status)}“, Wien „${e(b['nachRecherche-Wien']?.status)}“, Bozen „${e(b['nachRecherche-Bozen']?.status)}“.
5. Wiederverwendung an bisher nicht gesuchtem Ort **Salzburg**: „${e(b['wiederverwendung-Salzburg']?.status)}“.
6. Tesla-Fahrerpreis per Dialog erfasst (**Testwert** 0,31 €/kWh, Tesla-Konto): bestes Angebot danach ${e(JSON.stringify(b.teslaAfter?.best))}; Ad-hoc-Preis für Fremdfahrzeuge bleibt getrennt (${e(JSON.stringify(b.teslaAfter?.adhoc))}).
7. Betreibertarif vor Ort erfasst (**Testwert**, Alperia/Bozen, „für alle Stationen des Betreibers im Land“) → Meran: ${e(JSON.stringify(b.operatorScopeMeran))}.

## 5. Datenerhalt nach Neustart

Browser vollständig geschlossen und mit demselben Profil neu gestartet: Einstellungen identisch = **${b.restart?.same}**, Recherche-/Preiseinträge vorher ${b.restart?.before?.research} / nachher ${b.restart?.after?.research}, Akkustand-Feld ${b.restart?.after?.soc} %, Verbrauch ${b.restart?.after?.cons}, letzte Suche wiederhergestellt („${e(b.restoredPlace)}“). Tesla-Fahrerpreis nach Neustart: ${e(JSON.stringify(b.teslaAfterRestart))}.

## 6. Datenaktualisierung

- AFIR-Feed (Ladekrone/Mobilithek): Stand bei Machbarkeitsprüfung 2026-12-11T16:45Z → bei Abnahme ${e(r['ort-Nürnberg']?.sources?.[0])}. App lädt Metadaten max. 15 min aus dem Speicher, neuer Datenstand verwirft Kachel-Cache.
- NL (NDW): Pipeline erneut ausgeführt, neuer Stand ${e(r['ort-Amsterdam']?.sources?.find(s => s.includes('NDW')))}. In Produktion täglich per GitHub Action (\`.github/workflows/pages.yml\`).
- OCM: Live-Abfrage bei jeder Suche (Zeitstempel in „Quellen & Datenstand“).

## 7. Screenshots (iPhone 13)

\`tests/artifacts/<fall>-map.png\`, \`-verdict.png\`, \`-rec1.png\`, \`research-*.png\`, \`tesla-price-dialog.png\`, \`operator-price-dialog.png\`.

## 8. Konsolenfehler

${Object.entries(r).map(([k, x]) => (x.errors || []).length ? `- ${k}: ${x.errors.slice(0, 3).join(' · ')}` : '').filter(Boolean).join('\n') || 'Keine Seiten- oder Konsolenfehler in allen Fällen.'}
${(b.errors || []).length ? '\nRecherche-Lauf: ' + b.errors.slice(0, 5).join(' · ') : ''}
`;
fs.writeFileSync(new URL('../ABNAHME.md', import.meta.url), md + fs.readFileSync(new URL('./protocol-tail.md', import.meta.url), 'utf8'));
console.log('ABNAHME.md geschrieben', md.length);
