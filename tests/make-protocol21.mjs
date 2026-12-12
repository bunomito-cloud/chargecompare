// Erzeugt ABNAHME-2.1.md aus tests/artifacts/acceptance21.json (+ Unit-Tests) und tests/protocol21-tail.md
import fs from 'node:fs';
const dir = new URL('./', import.meta.url).pathname;
const R = JSON.parse(fs.readFileSync(dir + 'artifacts/acceptance21.json'));
const tail = fs.existsSync(dir + 'protocol21-tail.md') ? fs.readFileSync(dir + 'protocol21-tail.md', 'utf8') : '';
const eur = v => v == null ? '–' : v.toFixed(2).replace('.', ',');
let md = `# Prüfprotokoll ChargeCompare 2.1\n\nErzeugt ${new Date().toLocaleString('de-DE', { timeZone: 'Europe/Berlin' })} aus \`tests/artifacts/acceptance21.json\`.\n`;
md += `Live-Daten, Chromium mit iPhone-13-Emulation, frisches Profil mit simuliertem Bestandsprofil (Version 2.0).\n\n`;
md += `**Ergebnis: ${R._fails.length ? R._fails.length + ' fehlgeschlagene Prüfungen' : 'alle Prüfungen bestanden'}.**\n\n`;
md += `| Test | Stationen | mit aktuellem Preis | Empfehlungen | Prüfungen |\n|---|---|---|---|---|\n`;
for (const [k, v] of Object.entries(R)) {
  if (k.startsWith('_') || !v.checks) continue;
  const s = v.summary;
  md += `| ${k} | ${s?.stations ?? '–'} | ${s?.priced ?? '–'} | ${s?.recs?.length ?? '–'} | ${v.checks.filter(c => c.startsWith('OK')).length}/${v.checks.length} |\n`;
}
md += `\n## Einzelprüfungen\n`;
for (const [k, v] of Object.entries(R)) {
  if (k.startsWith('_') || !v.checks) continue;
  md += `\n### ${k}\n${v.status ? '`' + v.status.trim() + '`\n\n' : ''}`;
  md += v.checks.map(c => `- ${c}`).join('\n') + '\n';
  if (v.summary?.recs?.length) md += '\nEmpfehlungen:\n' + v.summary.recs.map(r => `- **${r.label}**: ${r.op}, ${r.addr || ''} · ${eur(r.price)} €/kWh (${r.tarif}, ${r.status}, Quelle ${r.source}) · ${eur(r.total)} € für ${r.energyKWh} kWh${r.detourKm != null ? ' · Mehrweg ' + String(r.detourKm).replace('.', ',') + ' km' : ''}${r.kmAlong != null ? ' · km ' + r.kmAlong : ''}`).join('\n') + '\n';
  if (v.summary?.sources) md += '\nQuellen: ' + v.summary.sources.join(' · ') + '\n';
  if (v.map) md += `\nKarte: ${JSON.stringify(v.map)}\n`;
  if (v.tesla?.length) md += '\nSupercharger: ' + v.tesla.map(t => `${t.name}${t.addr ? ' (' + t.addr + ')' : ''}: Fahrertarif ${t.driver.length ? eur(t.driver[0].e) + ' ' + t.driver[0].s : 'UNBEKANNT'}${t.foreign.length ? ', Fremdfahrzeuge ' + eur(t.foreign[0]) : ''}`).join('; ') + '\n';
  if (v.teslaAlong) md += `\nSupercharger entlang der Route: ${JSON.stringify(v.teslaAlong)}\n`;
}
md += `\nKonsole (gefiltert): ${R._console.length ? R._console.join(' | ') : 'keine Fehler'}\n\n` + tail;
fs.writeFileSync(dir + '../ABNAHME-2.1.md', md);
console.log('ABNAHME-2.1.md', md.length);
