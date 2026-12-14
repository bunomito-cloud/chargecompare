// 2.12: Langstrecken-Praxisprüfung (iPhone-Emulation, live): zwei Alpenrouten je Hin- und Rückrichtung.
// Profil Tesla + EWE Go + N-ERGIE-Stromkundentarif; Model 3 SR LFP (57,5 kWh), Start 80 %, DC ≥ 50 kW, Abfahrt 16.12.2026 08:00.
import { launch, open, OUT, BASE } from './e2e-lib.mjs';
import fs from 'node:fs';
const ROUTES = [
  ['A hin', 'Nürnberg', 'Venedig', ['München', 'Innsbruck', 'Brennerpass', 'Bozen']],
  ['A zurück', 'Venedig', 'Nürnberg', ['Bozen', 'Brennerpass', 'Innsbruck', 'München']],
  ['B hin', 'Nürnberg', 'Venedig', ['Salzburg', 'Villach', 'Udine']],
  ['B zurück', 'Venedig', 'Nürnberg', ['Udine', 'Villach', 'Salzburg']],
];
const { ctx, page } = await launch('/tmp/claude-0/s/469257935097/scratchpad/prof-route212-' + Date.now());
const errs = []; page.on('pageerror', e => errs.push(e.message));
await open(page);
await page.evaluate(() => { const S = window.CC.settings(); S.ocmKey = 'proxy-injected'; Object.assign(S.profile, { tesla: true, visa: true, mastercard: true, girocard: true, applepay: true, apps: false, rfid: false }); S.contracts = { ewego: 'card', nergie: 'strom' }; localStorage.setItem('cc2.settings', JSON.stringify(S)); });
await open(page);
const out = { base: BASE, version: await page.evaluate(() => window.CC.version), at: new Date().toISOString(), routes: [] };
for (const [id, from, to, vias] of ROUTES) {
  await page.waitForTimeout(1200);
  await page.click('.seg button[data-mode=route]');
  await page.fill('#from', from); await page.fill('#to', to);
  await page.evaluate(() => { document.querySelector('#vias').innerHTML = ''; });
  for (const v of vias) { await page.click('#addVia'); await page.locator('.viaIn').last().fill(v); }
  await page.locator('details.opts').evaluate(d => d.open = true);
  await page.selectOption('#current', 'dc'); await page.fill('#minKw', '50'); await page.fill('#soc', '80'); await page.fill('#energy', '40'); await page.fill('#when', '2026-12-16T08:00'); await page.fill('#temp', '5');
  const r0 = await page.evaluate(() => window.CC.runs);
  await page.click('#go');
  await page.waitForFunction(n => (window.CC.runs > n || document.querySelector('#status').classList.contains('err')) && !document.querySelector('#go').disabled, r0, { timeout: 240000 }).catch(() => {});
  const r = await page.evaluate(() => {
    const s = window.CC.state(); if (!s) return null;
    const c = s.base || s.cands, cls = { ok: 0, hint: 0, cap: 0, old: 0, unk: 0 }, byCc = {};
    const pc = o => !o ? null : (o.upTo || o.energyHi != null) ? 'cap' : (o.status === 'BESTÄTIGT' && o.payOk === true) ? 'ok' : o.status === 'VERALTET' ? 'old' : 'hint';
    for (const x of c) { const k = x.offer ? pc(x.offer) : x.offers.some(o => o.energy != null && o.status === 'VERALTET') ? 'old' : 'unk'; cls[k]++; const cc = x.st.cc || '?'; (byCc[cc] ||= { n: 0, ok: 0 }); byCc[cc].n++; if (k === 'ok') byCc[cc].ok++; }
    const plan = s.plan || null;
    return { routeKm: Math.round(s.routeKm || 0), stations: c.length, cls, byCc, status: document.querySelector('#status').textContent.slice(0, 200),
      verdict: (document.querySelector('#verdict')?.innerText || '').slice(0, 600),
      recs: s.recs.map(x => ({ key: x.key, label: x.label, op: x.c.st.op, cc: x.c.st.cc, km: Math.round(x.c.kmAlong), detour: +(x.c.detourKm || 0).toFixed(1), exact: !!x.c.detourExact, price: x.c.offer?.energyHi ?? x.c.offer?.energy, cls: x.pclass, soc: x.c.socArrive != null ? Math.round(x.c.socArrive) : null, fullAlt: !!x.fullAlt, eta: x.c.eta ? new Date(x.c.eta).toISOString() : null })),
      fullAltUsed: s.recs.filter(x => x.fullAlt).length };
  });
  out.routes.push({ id, from, to, vias, ...r });
  console.log(`\n== ${id}: ${from} → ${vias.join(' → ')} → ${to}: ${r?.routeKm} km, ${r?.stations} Stationen entlang, Preisqualität ${JSON.stringify(r?.cls)}`);
  console.log('   Länder (Stationen/bestätigt):', JSON.stringify(r?.byCc));
  for (const x of r?.recs || []) console.log(`   ${x.label}: ${x.op} (${x.cc}) km ${x.km}, Umweg ${x.detour} km${x.exact ? '' : ' (Luftlinie)'}, ${x.price?.toFixed?.(2)} €/kWh [${x.cls}]${x.soc != null ? ', Ankunft ' + x.soc + ' %' : ''}`);
  console.log('   Plan:', (r?.verdict || '').replace(/\s+/g, ' ').slice(0, 420));
}
fs.writeFileSync(`${OUT}route213-5c-${BASE.startsWith('https') ? 'live' : 'lokal'}.json`, JSON.stringify(out, null, 1));
console.log('\nJS-Fehler:', errs.length ? errs.slice(0, 3) : 'keine');
await ctx.close(); process.exit(0);
