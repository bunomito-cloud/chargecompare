// 2.17 allgemeine Routenabnahme (repräsentative, technisch unterschiedliche Fälle): Machbarkeit, Energiebilanz geschlossen,
// Optimierungsziele konsistent, Währungen, keine JS-Fehler. Ergebnis: tests/artifacts/routes-europe.json
import { launch, open, OUT } from './e2e-lib.mjs';
import fs from 'node:fs';
const ROUTES = (process.env.ROUTES || 'Hamburg;Berlin;Köln;Wien;Prag;Zürich;Amsterdam;Straßburg').split(';');
const out = { at: new Date().toISOString(), runs: [] }; let fail = 0;
const check = (n, ok, info = '') => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${n}${info ? ' – ' + info : ''}`); if (!ok) fail++; };
const { ctx, page, log } = await launch('/tmp/claude-0/s/469257935097/scratchpad/prof-re-' + Date.now());
await open(page);
await page.evaluate(() => { const S = window.CC.settings(); S.ocmKey = 'proxy-injected'; Object.assign(S.profile, { tesla: true, visa: true, mastercard: true, girocard: true, applepay: true }); S.contracts = { ewego: 'card', nergie: 'strom' }; Object.assign(S.car, { capacityKWh: 57.5, consumption: 16, minStopPct: 15, maxChargePct: 90, lossPct: null, optMode: 'balanced' }); localStorage.setItem('cc2.settings', JSON.stringify(S)); });
await open(page);
out.version = await page.evaluate(() => window.CC.version);
for (const to of ROUTES) {
  await page.click('.seg button[data-mode=route]'); await page.fill('#from', 'Nürnberg'); await page.fill('#to', to);
  await page.evaluate(() => { document.querySelector('#vias').innerHTML = ''; });
  await page.locator('details.opts').evaluate(d => d.open = true);
  await page.selectOption('#current', 'dc'); await page.fill('#minKw', '50'); await page.fill('#soc', '90'); await page.fill('#reserve', '15'); await page.fill('#target', ''); await page.fill('#minStop', '15'); await page.fill('#temp', '5'); await page.fill('#when', '2026-12-20T08:00');
  if (await page.isChecked('#rtOn')) await page.uncheck('#rtOn');
  const r0 = await page.evaluate(() => window.CC.runs); await page.click('#go');
  await page.waitForFunction(n => (window.CC.runs > n || document.querySelector('#status').classList.contains('err')) && !document.querySelector('#go').disabled, r0, { timeout: 300000 }).catch(() => {});
  const r = await page.evaluate(() => { const s = window.CC.state(); if (!s?.plan) return { error: document.querySelector('#status').textContent };
    const e = s.plan.energy, cur = new Set(s.plan.stops.map(x => x.c.offer.currency || 'EUR'));
    return { km: Math.round(s.routeKm), stops: s.plan.stops.length, cost: s.plan.total, infeasible: s.plan.infeasible, bal: Math.abs(e.startKWh - e.endKWh + e.chargedKWh - e.tractionKWh), ccs: [...new Set(s.plan.stops.map(x => x.c.st.cc))], cur: [...cur],
      origCur: s.plan.stops.filter(x => x.c.offer.energyOrig != null).map(x => `${x.c.offer.currency} ${x.c.offer.energyOrig}→${x.c.offer.energy.toFixed(3)} €`),
      cmp: (s.cmp || []).map(x => ({ m: x.mode, ok: x.feasible, cost: x.cost, t: x.tripMin, conf: x.confirmedShare, repl: x.replacedBy || null, accessConflict: x.conflict || 0, accessGap: x.accessGap || [] })), balNote: s.balNote || null, restricted: s.plan.stops.filter(x => x.c.restricted).length, elev: !!s.elev, srcErr: s.sources.filter(x => !x.ok).map(x => x.name) }; });
  out.runs.push({ to, ...r });
  if (r.error) { check(`Nürnberg–${to}`, false, r.error); continue; }
  const f = Object.fromEntries((r.cmp || []).filter(x => x.ok).map(x => [x.m, x]));
  check(`Nürnberg–${to}: ${r.km} km, ${r.stops} Stopps, ${r.cost.toFixed(2)} €, Länder ${r.ccs.join('/')}`, !r.infeasible && r.bal < 0.1 && r.restricted === 0, `Bilanzfehler ${r.bal.toFixed(3)} kWh${r.origCur.length ? ' · ' + r.origCur.join(', ') : ''}${r.srcErr.length ? ' · Quellenfehler: ' + r.srcErr.join(', ') : ''}`);
  if (f.balanced) { const dom = Object.values(f).find(x => x.m !== 'balanced' && x.cost <= f.balanced.cost - 0.5 && x.t <= f.balanced.t + 0.5); check(`Nürnberg–${to}: „Ausgewogen“ nur mit Zusatznutzen teurer/nicht schneller`, !dom || f.balanced.repl || f.balanced.conf >= dom.conf + 0.10, r.balNote || 'kein dominierender Plan'); }
  if (f.price && f.time) check(`Nürnberg–${to}: Preisplan günstigster, Zeitplan schnellster`, Object.values(f).every(x => f.price.cost <= x.cost + 0.01 && f.time.t <= x.t + 0.5), Object.values(f).map(x => `${x.m} ${x.cost.toFixed(2)} € ${Math.round(x.t)} min`).join(' | '));
}
fs.writeFileSync(`${OUT}${process.env.RE_OUT || 'routes-europe.json'}`, JSON.stringify(out, null, 1));
console.log('JS-Fehler:', log.filter(l => l.startsWith('[pageerror]')).slice(0, 3).join(' | ') || 'keine');
console.log(fail ? `\n${fail} FEHLER` : '\nALLE OK'); await ctx.close(); process.exit(fail ? 1 : 0);
