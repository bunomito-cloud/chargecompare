// 2.14 verbindliche Routenabnahme Nürnberg–Venedig (A Brenner, B Udine), hin 08.11.2026 05:30 (100 % → Ziel 50 %),
// zurück 11.11.2026 08:00 (80 % → Reserve 20 %), Mindest-Akku 20 %, +5 °C und 0 °C (0 °C ohne neue Netzabrufe per CC.replan),
// Profile: Kern (Tesla, EWE Go, N-ERGIE) und ohne Ladekarten. Ergebnis: tests/artifacts/route214.json
import { launch, open, OUT, BASE } from './e2e-lib.mjs';
import fs from 'node:fs';
const ROUTES = [['A', ['München', 'Innsbruck', 'Brennerpass', 'Bozen']], ['B', ['Salzburg', 'Villach', 'Udine']]];
const PROFILES = process.env.PROFILES217 ? [['Kern', { ewego: 'card', nergie: 'strom' }], ['Kern + A22 rEVcharge', { ewego: 'card', nergie: 'strom', a22: 'app' }]] : [['Kern', { ewego: 'card', nergie: 'strom' }], ['ohne Karten', {}]];
const only = process.argv[2]; // z. B. "A:Kern"
const out = { base: BASE, at: new Date().toISOString(), runs: [] };
const { ctx, page, log } = await launch('/tmp/claude-0/s/469257935097/scratchpad/prof-route214-' + Date.now());
await open(page);
for (const [rid, vias] of ROUTES) for (const [pid, contracts] of PROFILES) {
  if (only && only !== `${rid}:${pid}`) continue;
  await page.evaluate(c => { const S = window.CC.settings(); S.ocmKey = 'proxy-injected'; Object.assign(S.profile, { tesla: true, visa: true, mastercard: true, girocard: true, applepay: true, apps: false, rfid: false }); S.contracts = c;
    Object.assign(S.car, { capacityKWh: 57.5, consumption: 16, minStopPct: 20, maxChargePct: 90, lossPct: null, lossDcPct: 6, lossAcPct: 10, homePrice: null, destPrice: null, massKg: 1900, regenPct: 60 }); localStorage.setItem('cc2.settings', JSON.stringify(S)); }, contracts);
  await open(page);
  await page.click('.seg button[data-mode=route]'); await page.fill('#from', 'Nürnberg'); await page.fill('#to', 'Venedig');
  await page.evaluate(() => { document.querySelector('#vias').innerHTML = ''; });
  for (const v of vias) { await page.click('#addVia'); await page.locator('.viaIn').last().fill(v); }
  await page.locator('details.opts').evaluate(d => d.open = true);
  await page.selectOption('#current', 'dc'); await page.fill('#minKw', '50'); await page.fill('#soc', '100'); await page.fill('#reserve', '20'); await page.fill('#target', '50'); await page.fill('#minStop', '20');
  await page.fill('#temp', '5'); await page.fill('#when', '2026-11-08T05:30');
  await page.check('#rtOn'); await page.fill('#rtWhen', '2026-11-11T08:00'); await page.fill('#rtSoc', '80'); await page.fill('#destKm', '0');
  const r0 = await page.evaluate(() => window.CC.runs);
  await page.click('#go');
  await page.waitForFunction(n => (window.CC.runs > n || document.querySelector('#status').classList.contains('err')) && !document.querySelector('#go').disabled, r0, { timeout: 300000 }).catch(() => {});
  for (const [temp, mode] of (process.env.MODES215 ? [[5, 'balanced'], [5, 'price'], [5, 'time'], [5, 'confirmed'], [0, 'balanced'], [0, 'price']] : [[5, 'balanced'], [0, 'balanced']])) {
    await page.evaluate(([t, m]) => { const c = window.CC.settings().car; if (c.tempC !== t || (c.optMode || 'balanced') !== m) { c.tempC = t; c.optMode = m; window.CC.replan(); } }, [temp, mode]);
    const r = await page.evaluate(() => {
      const s = window.CC.state(); if (!s?.plan) return { error: document.querySelector('#status').textContent };
      const pc = o => (o.upTo || o.energyHi != null) ? 'Obergrenze' : o.status === 'BESTÄTIGT' && o.payOk === true ? 'bestätigt' : o.status === 'VERALTET' ? 'veraltet' : 'unverbindlich';
      const pl = p => p && { infeasible: !!p.infeasible, total: p.total, minutes: p.minutes, arrivePct: p.arrivePct, alt: p.alt, energy: p.energy,
        stops: p.stops.map(x => ({ km: Math.round(x.c.kmAlong), detour: +(x.c.detourKm || 0).toFixed(1), op: x.c.st.op, name: x.c.st.siteName || '', addr: x.c.st.addr, cc: x.c.st.cc, kw: x.c.st.maxKw, sc: window.CC.isSC(x.c.st), arr: x.arrivePct, dep: x.departPct, E: x.E, paid: x.cost.bought, min: x.cost.minutes, cost: x.cost.total, dirChecked: !!x.c.detourDir, wrongSide: !!x.c.wrongSide, price: x.c.offer.energyHi ?? x.c.offer.energy, eta: x.c.eta ? new Date(x.c.eta).toISOString() : null, pay: (x.c.offer.payText || '').slice(0, 60), access: x.c.access?.text || null, pclass: pc(x.c.offer), tarif: x.c.offer.label, mine: !!x.c.offer.mine })) };
      return { routeKm: s.routeKm, routeMin: s.routeMin, tempC: window.CC.settings().car.tempC, elev: s.elev ? { up: s.elev.up, down: s.elev.down, net: s.elev.net, back: s.elevBack?.net } : null, out: pl(s.plan), pot: pl(s.planPot), back: pl(s.backPlan), rt: s.rtSum, cmp: (s.cmp || []).map(({ plans, ...x }) => x), balNote: s.balNote || null, tradeoff: s.tradeoff || null,
        alts: s.recs.filter(x => !x.key.startsWith('plan')).map(x => ({ key: x.key, label: x.label, op: x.c.st.op, km: Math.round(x.c.kmAlong), detour: +(x.c.detourKm || 0).toFixed(1), price: x.c.offer?.energyHi ?? x.c.offer?.energy })) };
    });
    out.runs.push({ route: rid, vias, profile: pid, mode, ...r });
    const f = (p, n) => p ? `${p.stops.length} Stopps ${p.total?.toFixed(2)} € ${Math.round(p.minutes)} min Ankunft ${Math.round(p.arrivePct ?? -1)} %${p.infeasible ? ' UNVOLLSTÄNDIG' : ''}${p.alt ? ' (' + p.alt + ')' : ''}` : '–';
    console.log(`${rid} ${pid} ${temp} °C ${mode}: ${Math.round(r.routeKm || 0)} km | hin ${f(r.out)} | pot ${r.pot ? r.pot.total.toFixed(2) : '–'} | zurück ${f(r.back)} | Ziel ${r.rt ? r.rt.dest.kWh.toFixed(1) + ' kWh' : '–'} | Höhe ${r.elev ? '+' + Math.round(r.elev.up) + '/-' + Math.round(r.elev.down) + ' m ' + r.elev.net.toFixed(1) + '/' + (r.elev.back ?? 0).toFixed(1) + ' kWh' : 'n/a'}${r.error ? ' FEHLER ' + r.error : ''}`);
  }
}
fs.writeFileSync(`${OUT}route${process.env.MODES215 ? '215' : '214'}${only ? '-' + only.replace(/\W+/g, '_') : ''}.json`, JSON.stringify(out, null, 1));
console.log('JS-Fehler:', log.filter(l => l.startsWith('[pageerror]')).slice(0, 3).join(' | ') || 'keine');
await ctx.close(); process.exit(0);
