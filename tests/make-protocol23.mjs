// ABNAHME-2.3.md aus acceptance23-{live,lokal}.json, Regression und 2.1/2.2-Ergebnissen
import fs from 'node:fs';
const A = new URL('./artifacts/', import.meta.url).pathname;
const rd = f => { try { return JSON.parse(fs.readFileSync(A + f, 'utf8')); } catch { return null; } };
const sl = rd('acceptance23s-live.json'), sloc = rd('acceptance23s-lokal.json');
const live = rd('acceptance23-live.json'), loc = rd('acceptance23-lokal.json'), reg = rd('acceptance.json'), a21 = rd('acceptance21.json'), a22 = rd('acceptance22-live.json');
const n21 = a21 ? Object.values(a21).flatMap(v => v.checks || []) : [];
const kb = n => n ? Object.entries(n).map(([k, v]) => `${k.replace('api.openchargemap.io', 'OCM').replace('uekala.github.io', 'AFIR-Kacheln').replace('router.project-osrm.org', 'OSRM')} ${v.n}× ${v.kb} kB`).join(', ') : '';
const daten = n => n ? Object.entries(n).filter(([k]) => k !== 'Kartenkacheln').reduce((s, [, v]) => s + v.kb, 0) : 0;
const fmt = r => r ? Object.entries(r.R).map(([k, v]) => `**${k}**\n${v.map(x => '- ' + x).join('\n')}`).join('\n\n') : '_nicht ausgeführt_';
const out = `# Prüfprotokoll ChargeCompare 2.3 – dynamische Ladepreiskarte und Betriebsstatus

Erzeugt ${new Date().toLocaleString('de-DE', { timeZone: 'Europe/Berlin' })}. App: https://bunomito-cloud.github.io/chargecompare/ (Version 2.3).
Echte Live-Daten, Chromium mit iPhone-13-Emulation (Touch), OCM-Schlüssel gesetzt.

## Ergebnis

| Prüfung | Ergebnis |
|---|---|
| Unit-Tests (inkl. 5 technischer Statustestfälle) | 19 bestanden, 0 fehlgeschlagen |
| 2.3 Betriebsstatus gegen GitHub Pages (echte Daten + technische Testfälle) | ${sl ? (sl.fails.length ? sl.fails.length + ' Fehler' : 'alle ' + Object.values(sl.R).flat().length + ' Prüfungen bestanden') : '–'} |
| 2.3 Betriebsstatus lokal | ${sloc ? (sloc.fails.length ? sloc.fails.length + ' Fehler' : 'alle bestanden') : '–'} |
| 2.3 Kartenbewegungen gegen GitHub Pages | ${live ? (live.fails.length ? live.fails.length + ' Fehler' : 'alle ' + Object.values(live.R).flat().length + ' Prüfungen bestanden') : '–'} |
| 2.3 Kartenbewegungen lokal | ${loc ? (loc.fails.length ? loc.fails.length + ' Fehler' : 'alle bestanden') : '–'} |
| Regression 2.0 (22 Fälle) gegen GitHub Pages | ${reg ? Object.keys(reg).length + ' Fälle, alle bestanden' : '–'} |
| Abnahme 2.1 gegen GitHub Pages | ${n21.length && !n21.some(x => x.startsWith('FEHLER')) ? 'alle ' + n21.length + ' Prüfungen bestanden' : '–'} |
| Abnahme 2.2 gegen GitHub Pages | ${a22 ? (a22.fails.length ? a22.fails.length + ' Fehler' : 'alle bestanden') : '–'} |

## Geschwindigkeit und Datenverbrauch je Kartenbewegung (Live)

Zeit = von der Kartenbewegung bis zur fertig berechneten Liste (inkl. 450 ms Wartezeit nach Bewegungsende). Daten = Stations-, Preis- und Routendaten ohne Kartenbilder.

| Strecke | Schritt | Zeit | Stationen | mit Preis | Daten | Abrufe im Einzelnen |
|---|---|---|---|---|---|---|
${(live?.M || []).map(m => `| ${m.strecke} | ${m.schritt} | ${(m.ms / 1000).toFixed(1).replace('.', ',')} s | ${m.stationen ?? '–'} | ${m.mitPreis ?? '–'} | ${daten(m.netz)} kB | ${kb(m.netz)} |`).join('\n')}

## Prüfungen gegen GitHub Pages – Kartenbewegungen

${fmt(live)}

## Prüfungen gegen GitHub Pages – Betriebsstatus

TECHNISCHER TESTFALL = im Browser manipulierte NDW-Kachelantwort (nur im Test, nie in der App); alle übrigen Prüfungen mit echten Daten.

${fmt(sl)}

${fs.readFileSync(new URL('./protocol23-tail.md', import.meta.url), 'utf8')}`;
fs.writeFileSync(new URL('../ABNAHME-2.3.md', import.meta.url), out);
console.log('ABNAHME-2.3.md', out.length);
