// 2.19: Landessummen ohne Doppelzählung. Einfache Zeilensumme (überlappende Suchkreise, je Modus AC/DC/ALL) gegen
// entdoppelte Summe je Station (nur Modus ALL, Station einmal je Land). Aufruf: node tests/coverage-totals.mjs <coverage.json> [--md]
import fs from 'node:fs';
const f = process.argv[2], md = process.argv.includes('--md');
const d = JSON.parse(fs.readFileSync(f, 'utf8'));
const K = { b: 'bestaetigt', e: 'eigene', h: 'hinweis', o: 'obergrenze', v: 'veraltet', u: 'unbekannt' };
const naive = {}, uniq = {}, seen = {};
for (const r of d.rows.filter(r => r.mode === 'ALL' && !r.error)) {
  naive[r.cc] ??= { stations: 0, bestaetigt: 0, eigene: 0, hinweis: 0, obergrenze: 0, veraltet: 0, unbekannt: 0 };
  for (const k of Object.keys(naive[r.cc])) naive[r.cc][k] += r[k] || 0;
  for (const [id, code] of Object.entries(r.ids || {})) { const cc = code.slice(1) || r.cc; if (seen[id]) continue; seen[id] = 1; uniq[cc] ??= { stations: 0, bestaetigt: 0, eigene: 0, hinweis: 0, obergrenze: 0, veraltet: 0, unbekannt: 0 }; uniq[cc].stations++; uniq[cc][K[code[0]]]++; }
}
const ccs = [...new Set([...Object.keys(naive), ...Object.keys(uniq)])].sort();
if (md) { console.log('| Land | Zeilensumme (Stationen / bestätigt) | entdoppelt (Stationen / bestätigt / eigene / ≈ / ≤ / veraltet / ohne Preis) | Anteil bestätigt |'); console.log('|---|---|---|---|'); }
for (const cc of ccs) {
  const n = naive[cc] || {}, u = uniq[cc];
  const line = u ? `${u.stations} / ${u.bestaetigt} / ${u.eigene} / ${u.hinweis} / ${u.obergrenze} / ${u.veraltet} / ${u.unbekannt}` : '(ohne Stations-IDs)';
  const pct = u ? (u.bestaetigt / u.stations * 100).toFixed(1) + ' %' : '–';
  console.log(md ? `| ${cc} | ${n.stations ?? 0} / ${n.bestaetigt ?? 0} | ${line} | ${pct} |` : `${cc}: Zeilensumme ${n.stations}/${n.bestaetigt} · entdoppelt ${line} · ${pct}`);
}
