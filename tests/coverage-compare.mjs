// 2.17 Vergleich zweier Europa-Messungen (coverage-europe-*.json) mit Einordnung von Veränderungen.
// Aufruf: node tests/coverage-compare.mjs <referenz.json> <neu.json> [--md]
// Einordnung je Ort/Modus bei Rückgang der Preisabdeckung (≥ 2 Prozentpunkte oder ≥ 5 bestätigte):
//  quelle-ausfall  – im neuen Lauf meldet eine Datenquelle FEHLER (vorübergehend, erneut messen)
//  quelldaten      – Stationszahl weicht um > 3 % ab (veränderte Quelldaten; einzeln prüfen)
//  tarif-ausgelaufen – mehr „veraltet“ bei gleicher Stationszahl (Tarif/Preisstand abgelaufen)
//  korrektur       – in tests/artifacts/coverage-expected.json als beabsichtigt dokumentiert
//  REGRESSION      – sonst (Software-Regression verdächtig → Exit-Code 1)
import fs from 'node:fs';
const [refP, newP] = process.argv.slice(2).filter(a => !a.startsWith('--')), md = process.argv.includes('--md');
const ref = JSON.parse(fs.readFileSync(refP)), cur = JSON.parse(fs.readFileSync(newP));
let exp = {}; try { exp = JSON.parse(fs.readFileSync(new URL('./artifacts/coverage-expected.json', import.meta.url))); } catch { }
const key = r => `${r.q}|${r.mode}`, R = new Map(ref.rows.filter(r => r.stations != null).map(r => [key(r), r]));
const out = []; let regress = 0;
for (const n of cur.rows.filter(r => r.stations != null)) {
  const o = R.get(key(n)); if (!o) { out.push({ k: key(n), cls: 'neu', n }); continue; }
  const dPct = n.pct - o.pct, dOk = n.bestaetigt - o.bestaetigt, dSt = (n.stations - o.stations) / Math.max(1, o.stations);
  let cls = 'gleich';
  if (dPct >= 2 || dOk >= 5) cls = 'besser';
  else if (dPct <= -2 || dOk <= -5) {
    cls = (n.sources || []).some(s => s.startsWith('FEHLER')) ? 'quelle-ausfall' : exp[key(n)] ? 'korrektur' : Math.abs(dSt) > 0.03 ? 'quelldaten' : n.veraltet > o.veraltet + 2 ? 'tarif-ausgelaufen' : 'REGRESSION';
    if (cls === 'REGRESSION') regress++;
  }
  out.push({ k: key(n), cls, o, n, dPct: Math.round(dPct * 10) / 10, dOk, note: exp[key(n)] || '' });
}
if (md) {
  console.log('| Ort / Modus | Stationen | bestätigt | ≈ | ≤ | veraltet | ohne Preis | Abdeckung | Einordnung |\n|---|---|---|---|---|---|---|---|---|');
  for (const x of out) { const a = x.o, b = x.n, f = k => a ? `${a[k]} → ${b[k]}` : `${b[k]}`; console.log(`| ${x.k.replace('|', ' / ')} | ${f('stations')} | ${f('bestaetigt')} | ${f('hinweis')} | ${f('obergrenze')} | ${f('veraltet')} | ${f('unbekannt')} | ${a ? a.pct + ' → ' + b.pct : b.pct} % | ${x.cls}${x.note ? ' (' + x.note + ')' : ''} |`); }
} else for (const x of out) if (x.cls !== 'gleich') console.log(`${x.cls.padEnd(17)} ${x.k.padEnd(28)} Abdeckung ${x.o?.pct ?? '–'} → ${x.n.pct} %  bestätigt ${x.o?.bestaetigt ?? '–'} → ${x.n.bestaetigt}`);
console.log(`\n${out.filter(x => x.cls === 'besser').length} besser · ${out.filter(x => x.cls === 'gleich').length} gleich · ${regress} REGRESSION · ${out.filter(x => !['besser', 'gleich', 'REGRESSION', 'neu'].includes(x.cls)).length} erklärt`);
process.exit(regress ? 1 : 0);
