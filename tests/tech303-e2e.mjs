// TECH 03 – Ladeempfehlung je Stopp: Browsertest (Emulation) an Nürnberg → Paris mit echtem Routing, Standard-UI und Cockpit.
// Aufruf: BASE=http://127.0.0.1:<port>/ node tests/tech303-e2e.mjs
import { chromium, devices } from '/opt/node-tools/node_modules/playwright/index.mjs';
const BASE = process.env.BASE || 'http://127.0.0.1:8771/';
const res = [], ok = (n, c, d = '') => { res.push({ n, ok: !!c, d }); console.log(c ? 'OK  ' : 'FEHL', n, d); };
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } : undefined;
const b = await chromium.launch({ proxy }), errs = [];
for (const [name, url, sel] of [['Standard-UI (app/)', BASE + 'app/', '#recs'], ['Cockpit (prototype/)', BASE + 'prototype/', '.ccx-journey']]) {
  const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'de-DE', timezoneId: 'Europe/Berlin' }), p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(url); await p.waitForFunction(() => window.CC); await p.evaluate(() => { const s = window.CC.settings(); s.ocmKey = 'proxy-injected'; localStorage.setItem('cc2.settings', JSON.stringify(s)); }); await p.goto(url);
  await p.waitForFunction(() => !document.querySelector('#go').disabled, null, { timeout: 120000 });
  const r0 = await p.evaluate(() => { const set = (i, v) => { document.getElementById(i).value = v; }; document.querySelector('#search .seg button[data-mode=route]').click(); set('current', 'dc'); set('minKw', '50'); set('energy', '40'); set('soc', '80'); set('socR', '80'); set('from', '49.4521, 11.0767'); set('to', '48.8566, 2.3522'); /* Nürnberg → Paris; Koordinaten: unabhängig vom Adressdienst */ const n = window.CC.runs; document.querySelector('#search').requestSubmit(); return n; });
  await p.waitForFunction(n => window.CC.runs > n && !document.querySelector('#go').disabled, r0, { timeout: 420000 });
  const R = await p.evaluate(() => { const r = window.CC.result; return { mode: window.CC.state().mode, plan: r.items.filter(i => /^plan/.test(i.role)).map(i => ({ a: !!i.advice, reasons: i.advice?.reasons?.length, alt: !!i.advice?.alternative, unc: i.advice?.uncertainties?.length })), stale: r.stale, text: document.body.textContent, altEls: Math.max(document.querySelectorAll('.ccx-jalt').length, document.querySelectorAll('details.advice > p:not(.warn)').length) }; });
  ok(`${name}: Langstrecke mit Ladeplan, kanonisches Ergebnis enthält je Stopp Empfehlungsdetails`, R.mode === 'route' && R.plan.length >= 1 && R.plan.every(x => x.a && x.reasons >= 3 && x.unc >= 1) && !R.stale, JSON.stringify(R.plan));
  ok(`${name}: Anzeige nennt Begründung, Folge-SoC und Unsicherheit je Stopp`, /Begründung/.test(R.text) && /danach|Danach/i.test(R.text) && /Unsicher/.test(R.text) && /nicht mehr als nötig/.test(R.text), '');
  ok(`${name}: höchstens eine Alternative je Stopp (Anzeige)`, R.altEls <= R.plan.length, String(R.altEls));
  const AL = await p.evaluate(() => ({ has: !!window.CC.state().altRoute, shown: /Alternative Straßenroute: \d+ km/.test(document.body.textContent) }));
  ok(`${name}: alternative Straßenroute (falls vom Dienst geliefert) wird mit Differenz angezeigt, sonst keine Scheinroute`, AL.has === AL.shown, JSON.stringify(AL));
  await p.screenshot({ path: process.env.SHOT ? `${process.env.SHOT}-${name.slice(0, 3)}.png` : '/dev/null' }).catch(() => {});
  await ctx.close();
}
ok('keine Skriptfehler', !errs.length, errs.slice(0, 2).join('|'));
console.log(res.every(x => x.ok) ? 'ALLE OK' : 'FEHLER: ' + res.filter(x => !x.ok).map(x => x.n).join('; ')); await b.close(); process.exit(res.every(x => x.ok) ? 0 : 1);
