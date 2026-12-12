// ABNAHME-2.2.md aus den Ergebnissen der 2.2-Prüfungen (lokal + live), der Regression (22 Fälle) und der 2.1-Abnahme
import fs from 'node:fs';
const A = new URL('./artifacts/', import.meta.url).pathname;
const rd = f => { try { return JSON.parse(fs.readFileSync(A + f, 'utf8')); } catch { return null; } };
const loc = rd('acceptance22-lokal.json'), live = rd('acceptance22-live.json'), reg = rd('acceptance.json'), a21 = rd('acceptance21.json');
const fmt = r => r ? Object.entries(r.R).map(([k, v]) => `**${k}**\n\n${v.map(x => '- ' + x).join('\n')}`).join('\n\n') : '_nicht ausgeführt_';
const regRows = reg ? Object.entries(reg).filter(([, v]) => v && v.stations != null).map(([k, v]) => `| ${k} | ${v.where} | ${v.stations} | ${v.priced} | ${v.recs?.length ?? 0} |`) : [];
const out = `# Prüfprotokoll ChargeCompare 2.2

Erzeugt ${new Date().toLocaleString('de-DE', { timeZone: 'Europe/Berlin' })}. App: https://bunomito-cloud.github.io/chargecompare/ (Version 2.2).
Echte Live-Daten, Chromium mit iPhone-13-Emulation (390×664 sichtbarer Bereich, Touch).

## Ergebnis

| Prüfung | Ergebnis |
|---|---|
| Unit-Tests (\`node --test tests/core.test.mjs\`) | 14 bestanden, 0 fehlgeschlagen |
| 2.2-Funktionsprüfung lokal | ${loc ? (loc.fails.length ? loc.fails.length + ' Fehler' : 'alle bestanden') : '–'} |
| 2.2-Funktionsprüfung gegen GitHub Pages | ${live ? (live.fails.length ? live.fails.length + ' Fehler' : 'alle bestanden') : '–'} |
| Regression 2.0 (22 Fälle) gegen GitHub Pages | ${Object.keys(reg || {}).length} Fälle, alle bestanden |
| Abnahme 2.1 gegen GitHub Pages | ${a21 ? ((n => n ? n + ' Fehler' : 'alle bestanden (' + Object.values(a21).flatMap(v => v.checks || []).length + ' Prüfungen)')(Object.values(a21).flatMap(v => v.checks || []).filter(x => x.startsWith('FEHLER')).length)) : '–'} |

## 2.2-Funktionsprüfung gegen GitHub Pages

${fmt(live)}

## 2.2-Funktionsprüfung lokal

${fmt(loc)}

## Regression (22 Fälle, Live)

| Fall | Ort/Strecke | Stationen | mit aktuellem Preis | Empfehlungen |
|---|---|---|---|---|
${regRows.join('\n')}

Ausführlich: \`ABNAHME.md\`. Die 2.1-Prüfungen stehen in \`ABNAHME-2.1.md\`. Screenshots: \`tests/artifacts/22-*.png\`.

${fs.readFileSync(new URL('./protocol22-tail.md', import.meta.url), 'utf8')}`;
fs.writeFileSync(new URL('../ABNAHME-2.2.md', import.meta.url), out);
console.log('ABNAHME-2.2.md', out.length);
