// Preisabdeckung je Referenzort (gleiche Filter und Suchgebiete für Vergleich 2.8 ↔ 2.9): DC ≥ 50 kW, Umkreis 10 km, ohne Ladekarten.
// „mit Preis“ = Station hat ein bewertbares, nutzbares Angebot (aktueller Preis, Zahlungsweg nicht ausgeschlossen).
import { launch, open, OUT, BASE } from './e2e-lib.mjs';
import fs from 'node:fs';
const PLACES = (process.env.PLACES || 'Wien;Innsbruck;Bozen;Udine;Mestre;Amsterdam;Zürich;Basel;Prag;Straßburg;Brüssel;Ljubljana;Zagreb;Nürnberg;Ansbach').split(';');
const label = process.env.LABEL || 'messung';
const { ctx, page } = await launch('/tmp/claude-0/s/469257935097/scratchpad/prof-cov-' + Date.now());
await open(page);
await page.evaluate((mine) => { const S = window.CC.settings(); S.ocmKey = 'proxy-injected'; S.contracts = mine; localStorage.setItem('cc2.settings', JSON.stringify(S)); }, JSON.parse(process.env.MINE || '{}'));
await open(page);
const out = { label, base: BASE, version: await page.evaluate(() => window.CC.version), at: new Date().toISOString(), filter: 'DC ≥ 50 kW, 10 km', rows: [] };
for (const q of PLACES) {
  for (let attempt = 0; attempt < 2; attempt++) {
    await page.waitForTimeout(1500);
    await page.locator('details.opts').evaluate(d => d.open = true);
    await page.selectOption('#current', 'dc'); await page.fill('#minKw', '50'); await page.fill('#radius', '10');
    const r0 = await page.evaluate(() => window.CC.runs);
    await page.click('.seg button[data-mode=place]'); await page.fill('#place', q); await page.click('#go');
    await page.waitForFunction(n => (window.CC.runs > n || document.querySelector('#status').classList.contains('err')) && !document.querySelector('#go').disabled, r0, { timeout: 150000 }).catch(() => {});
    const r = await page.evaluate(n => { if (window.CC.runs <= n) return null; const s = window.CC.state(); const c = s.base || s.cands;
      const priced = c.filter(x => x.offer), by = {};
      for (const x of priced) by[x.offer.source] = (by[x.offer.source] || 0) + 1;
      const noPrice = c.filter(x => !x.offer), why = {};
      for (const x of noPrice) { const k = x.offers.some(o => o.energy != null) ? 'nur veralteter/nicht nutzbarer Preis' : x.st.src === 'ocm' ? 'OCM ohne Preis' : x.st.src === 'osm' ? 'nur OSM' : `${x.st.src} ohne Preis`; why[k] = (why[k] || 0) + 1; }
      const ops = {}; for (const x of noPrice) { const o = (x.st.op || '?') + '|' + (x.st.cc || ''); ops[o] = (ops[o] || 0) + 1; }
      return { topUnpriced: Object.entries(ops).sort((a, b) => b[1] - a[1]).slice(0, 8), where: s.where?.short, stations: c.length, priced: priced.length, pct: c.length ? Math.round(priced.length / c.length * 1000) / 10 : 0, bySource: by, gaps: why }; }, r0);
    if (r) { out.rows.push({ q, ...r }); console.log(`${q}: ${r.priced}/${r.stations} mit Preis (${r.pct} %) ${JSON.stringify(r.bySource)} Lücken ${JSON.stringify(r.gaps)}${process.env.OPS ? ' ' + JSON.stringify(r.topUnpriced) : ''}`); break; }
    if (attempt) { out.rows.push({ q, error: await page.textContent('#status') }); console.log(`${q}: Suche fehlgeschlagen`); }
  }
}
fs.writeFileSync(`${OUT}coverage-${label}.json`, JSON.stringify(out, null, 1));
await ctx.close(); process.exit(0);
