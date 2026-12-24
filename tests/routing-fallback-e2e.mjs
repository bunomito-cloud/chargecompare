// Routing-Fehlerdiagnose – Browsertest (Emulation, Cockpit-Prototyp): Rückfall auf zweiten Dienst, Meldung mit Selbsttest, „Erneut versuchen“, kurze und lange Strecke.
// Aufruf: PROTO_URL=http://127.0.0.1:<port>/prototype/ node tests/routing-fallback-e2e.mjs
import { chromium, devices } from '/opt/node-tools/node_modules/playwright/index.mjs';
const U = process.env.PROTO_URL || 'http://127.0.0.1:8770/prototype/';
const res = [], ok = (n, c, d = '') => { res.push({ n, ok: !!c, d }); console.log(c ? 'OK  ' : 'FEHL', n, d); };
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } : undefined;
const b = await chromium.launch({ proxy }); const errs = [];
async function open(mode) { // mode: 'ok' | 'osrmDown' | 'bothDown'
  const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'de-DE', timezoneId: 'Europe/Berlin' }), p = await ctx.newPage(); p.ctx = ctx; p.hits = { osrm: 0, fossgis: 0 }; p.mode = mode;
  p.on('pageerror', e => errs.push(e.message));
  await ctx.route(/router\.project-osrm\.org\/route\//, r => { p.hits.osrm++; p.mode === 'ok' ? r.continue() : r.abort('failed'); });
  await ctx.route(/routing\.openstreetmap\.de\/routed-car\//, async r => { p.hits.fossgis++; if (p.mode === 'bothDown') return r.abort('failed'); const real = await r.fetch({ url: r.request().url().replace('routing.openstreetmap.de/routed-car', 'router.project-osrm.org') }); r.fulfill({ response: real, headers: { ...real.headers(), 'access-control-allow-origin': '*' } }); });
  await p.goto(U); await p.waitForFunction(() => window.CC); await p.evaluate(() => { const s = window.CC.settings(); s.ocmKey = 'proxy-injected'; localStorage.setItem('cc2.settings', JSON.stringify(s)); });
  await p.goto(U); await p.waitForFunction(() => !document.querySelector('#go').disabled, null, { timeout: 120000 }); return p;
}
const go = async (p, from, to) => { await p.evaluate(([f, t]) => { const set = (id, v) => { document.getElementById(id).value = v; }; document.querySelector('#search .seg button[data-mode=route]').click(); set('current', 'dc'); set('minKw', '50'); set('energy', '40'); set('soc', '30'); set('socR', '30'); set('when', '2026-12-18T10:00'); set('from', f); set('to', t); }, [from, to]); const r0 = await p.evaluate(() => window.CC.runs); await p.evaluate(() => document.querySelector('#search').requestSubmit()); return r0; };
const finish = (p, r0, ms = 280000) => p.waitForFunction(n => window.CC.runs > n && !document.querySelector('#go').disabled, r0, { timeout: ms });
// A: erster Dienst nicht erreichbar → zweiter Dienst liefert die Straßenroute
let p = await open('osrmDown'); let r0 = await go(p, 'Nürnberg', 'München'); await finish(p, r0);
const A = await p.evaluate(() => ({ mode: window.CC.state().mode, km: Math.round(window.CC.state().routeKm), coords: window.CC.state().coords?.length, stops: window.CC.result?.items?.length }));
ok('Rückfall: OSRM nicht erreichbar → Straßenroute über zweiten Dienst (Nürnberg → München), Ladeplan/Ergebnis vorhanden', A.mode === 'route' && A.km > 150 && A.km < 200 && A.coords > 100 && p.hits.osrm >= 2 && p.hits.fossgis >= 1, JSON.stringify({ ...A, hits: p.hits }));
await p.ctx.close();
// B: beide Dienste nicht erreichbar → verständliche Meldung, Selbsttest, Wiederholen; nach Behebung funktioniert dieselbe Eingabe
p = await open('bothDown'); r0 = await go(p, 'Nürnberg', 'Fürth'); await p.waitForFunction(() => /nicht erreichbar/.test(document.querySelector('#status')?.textContent || '') && !document.querySelector('#go').disabled, null, { timeout: 200000 }); await p.waitForTimeout(800);
const B = await p.evaluate(() => ({ status: document.querySelector('#status').textContent, cockpit: document.querySelector('.ccx-msg.err')?.textContent || '', retry: !!document.querySelector('[data-pane=decide] [data-go]'), result: window.CC.result?.stale, items: window.CC.result?.items?.length, state: !!window.CC.state()?.recs?.length && window.CC.state()?.mode === 'route' }));
ok('Beide Dienste ausgefallen: Meldung nennt Ursache, Selbsttest und „keine Luftlinie“; Ergebnis ist leer/veraltet (keine Scheinroute)', /Routenberechnung nicht möglich/.test(B.cockpit) && /Netzwerkfehler/.test(B.cockpit) && /Selbsttest: kein Routingdienst erreichbar/.test(B.cockpit) && /keine Luftlinie/.test(B.cockpit) && B.result === true && B.items === 0, JSON.stringify({ msg: B.cockpit.slice(0, 160), stale: B.result }));
ok('Cockpit bietet „Erneut versuchen“ an', B.retry);
p.mode = 'ok'; await p.evaluate(() => document.querySelector('[data-pane=decide] [data-go]').click()); await finish(p, r0 , 240000);
const B2 = await p.evaluate(() => ({ stale: window.CC.result?.stale, km: Math.round(window.CC.state().routeKm), plan: window.CC.state().mode })); ok('Wiederholen nach Behebung berechnet dieselbe Strecke (Nürnberg → Fürth, kurz) mit echter Straßenroute', B2.stale === false && B2.km >= 5 && B2.km <= 20 && B2.plan === 'route', JSON.stringify(B2));
await p.ctx.close();
// C: lange Strecke (Nürnberg → Paris) mit echtem Dienst
p = await open('ok'); r0 = await go(p, 'Nürnberg', 'Paris'); await finish(p, r0, 400000);
const C = await p.evaluate(() => ({ km: Math.round(window.CC.state().routeKm), coords: window.CC.state().coords?.length, stale: window.CC.result?.stale, status: document.querySelector('#status').textContent.slice(0, 120) }));
ok('Lange Strecke Nürnberg → Paris: Straßenroute ≈ 760 km mit Geometrie, kein Fehler', C.km > 700 && C.km < 850 && C.coords > 500 && C.stale === false, JSON.stringify(C));
await p.ctx.close();
ok('keine Skriptfehler', !errs.length, errs.slice(0, 2).join('|'));
console.log(res.every(x => x.ok) ? 'ALLE OK' : 'FEHLER: ' + res.filter(x => !x.ok).map(x => x.n).join('; ')); await b.close(); process.exit(res.every(x => x.ok) ? 0 : 1);
