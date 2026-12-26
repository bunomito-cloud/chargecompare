// 3.8.0: Bewegung der unteren Fläche und der Dialoge (nachgebildetes iPhone, kein echtes Gerät). BASE = Verzeichnis der App
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire('/')('playwright'), BASE = process.env.BASE || 'http://127.0.0.1:8774/chargecompare/';
let bad = 0; const ok = (n, c, x = '') => { console.log(`${c ? 'OK  ' : 'FEHL'} ${n}${c ? '' : ' ' + x}`); if (!c) bad++; };
const b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1' } : undefined });
async function open(extra = {}) {
  const c = await b.newContext({ ...devices['iPhone 15 Pro'], locale: 'de-DE', timezoneId: 'Europe/Berlin', serviceWorkers: 'block', ...extra }), p = await c.newPage(); p.err = []; p.on('pageerror', e => p.err.push(e.message)); p.cdp = await c.newCDPSession(p);
  await p.addInitScript(() => { for (const K of ['cc2.settings', 'cc4t.settings']) if (!localStorage.getItem(K)) localStorage.setItem(K, JSON.stringify({ v: 4, ocmKey: 'proxy-injected', car: { energyKWh: 40, capacityKWh: 60, socPct: 40, current: 'dc', minKw: 0, optMode: 'balanced', optChosen: true } })); });
  await p.goto(BASE); await p.waitForFunction(() => window.CC && !document.querySelector('#go').disabled);
  await p.evaluate(() => { const e = document.querySelector('#place'); e.value = '49.4521, 11.0767'; e.dispatchEvent(new Event('change', { bubbles: true })); document.querySelector('#search').requestSubmit(); });
  await p.waitForFunction(() => CC.state()?.recs?.length && !document.querySelector('#go').disabled, null, { timeout: 90000 }); await p.waitForTimeout(4000); return p;
}
const st = p => p.evaluate(() => { const s = document.querySelector('#ccxSheet'), r = s.getBoundingClientRect(); return { top: Math.round(r.top), d: s.dataset.detent, drag: s.classList.contains('drag'), scroll: Math.round(document.querySelector('#ccxBody').scrollTop) }; });
const T = (p, type, pts) => p.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y]) => ({ x, y })) });
// Verlauf eines Antippens des Griffs: Lage je Bild; dazu, ob unten über der Navigation immer die Fläche zu sehen ist
const run = p => p.evaluate(async () => { const s = document.querySelector('#ccxSheet'), dock = document.querySelector('.ccx-nav').getBoundingClientRect().top, y = [s.getBoundingClientRect().top], hole = []; document.querySelector('.ccx-grip').click(); const t0 = performance.now(); let end = 0; await new Promise(r => { const k = () => { const v = s.getBoundingClientRect().top; if (Math.abs(v - y.at(-1)) > .5) end = performance.now() - t0; y.push(v); hole.push(!s.contains(document.elementFromPoint(innerWidth / 2, dock - 30))); performance.now() - t0 < 700 ? requestAnimationFrame(k) : r(); }; requestAnimationFrame(k); }); return { y: y.map(Math.round), end: Math.round(end), hole: hole.some(Boolean), d: s.dataset.detent }; });
const soft = r => { const a = r.y[0], z = r.y.at(-1), D = Math.abs(z - a), step = Math.max(...r.y.slice(1).map((v, i) => Math.abs(v - r.y[i]))), dir = Math.sign(z - a); return D > 60 && step < D * .45 && r.y.slice(1).every((v, i) => (v - r.y[i]) * dir >= -1); };
const [P, R] = await Promise.all([open(), open({ reducedMotion: 'reduce' })]);
const up = await run(P), down = await run(P);
ok('Öffnen gleitet ohne Sprung und ohne Zurückfedern bis unter die Kopfzeile', up.d === 'full' && soft(up), JSON.stringify(up));
ok('Senken gleitet ohne Sprung, obwohl der Suchkopf zurückkommt', down.d === 'peek' && soft(down), JSON.stringify(down));
ok('Beide Wege sind in höchstens 0,45 s fertig', up.end <= 450 && down.end <= 450, JSON.stringify([up.end, down.end]));
ok('Während der Bewegung bleibt die Fläche bis zur Navigation geschlossen (keine Lücke, kein Abschneiden)', !up.hole && !down.hole);
// Abfangen
await P.evaluate(() => document.querySelector('.ccx-grip').click()); await P.waitForTimeout(50); await T(P, 'touchStart', [[190, 480]]); const h1 = await st(P); await P.waitForTimeout(180); const h2 = await st(P);
ok('Eine laufende Bewegung lässt sich mit dem Finger anhalten', Math.abs(h1.top - h2.top) <= 1, JSON.stringify([h1, h2])); await T(P, 'touchEnd', []); await P.waitForTimeout(500);
const h3 = await st(P); ok('Nach dem Loslassen läuft sie zu Ende', h3.d === 'full' && h3.top === up.y.at(-1), JSON.stringify(h3));
// Gescrollte Details
await P.evaluate(() => { document.querySelector('#ccxBody').scrollTop = 160; document.querySelector('.ccx-grip').click(); }); await P.waitForTimeout(500);
let s = await st(P); ok('Aus gescrollten Details gesenkt: oben stehen wieder Betrag und Name', s.d === 'peek' && s.scroll === 0, JSON.stringify(s));
// Nach oben folgt die Fläche bis über den Suchkopf
await T(P, 'touchStart', [[190, s.top + 20]]); for (let i = 1; i <= 15; i++) { await T(P, 'touchMove', [[190, s.top + 20 - i * 12]]); await P.waitForTimeout(12); } await P.waitForTimeout(40);
const f = await st(P); ok('Fingerfolge 1:1 auch über den Suchkopf hinweg (180 px Zug)', f.drag && Math.abs(s.top - f.top - 180) <= 4, JSON.stringify({ zug: s.top - f.top })); await T(P, 'touchEnd', []); await P.waitForTimeout(500); s = await st(P); ok('… und rastet oben ein', s.d === 'full' && !s.drag, JSON.stringify(s));
await P.evaluate(() => document.querySelector('.ccx-grip').click()); await P.waitForTimeout(500); s = await st(P);
// Neu gezeichneter Inhalt unter dem Finger
await T(P, 'touchStart', [[120, s.top + 90]]); await T(P, 'touchMove', [[120, s.top + 110]]); await P.evaluate(() => { const q = document.querySelector('.ccx-pane[data-pane=decide]'); q.innerHTML = q.innerHTML; }); await T(P, 'touchMove', [[120, s.top + 150]]); await P.waitForTimeout(40); const n = await st(P); await T(P, 'touchEnd', []); await P.waitForTimeout(500); const e = await st(P);
ok('Wird der Inhalt während des Ziehens neu gezeichnet, folgt die Fläche weiter und bleibt nicht hängen', Math.abs(n.top - s.top - 60) <= 4 && !e.drag && ['peek', 'min'].includes(e.d), JSON.stringify([s, n, e]));
// Dialog
const dl = await P.evaluate(async () => { const d = document.querySelector('#dlgSettings'), w = ms => new Promise(r => setTimeout(r, ms)), y = () => Math.round(d.getBoundingClientRect().top), v = () => getComputedStyle(d).display !== 'none'; d.showModal(); await w(60); const a = y(); await w(400); const o = y(), bot = Math.round(d.getBoundingClientRect().bottom); d.close(); await w(80); const c = [y(), v()]; await w(400); return { a, o, bot, H: innerHeight, c, z: v() }; });
ok('Einstellungen fahren von unten ein, schließen unten bündig ab und sinken beim Schließen weich', dl.a > dl.o && dl.bot === dl.H && dl.c[1] && dl.c[0] > dl.o && !dl.z, JSON.stringify(dl));
const rr = await run(R); ok('„Bewegung reduzieren“: Wechsel ohne Bewegung', rr.d === 'full' && new Set(rr.y.slice(1)).size === 1, JSON.stringify(rr));
// Kleines iPhone: Fortschritt und „Abbrechen“ während der Reiseberechnung
const k = await b.newContext({ ...devices['iPhone SE'], viewport: { width: 375, height: 553 }, locale: 'de-DE', timezoneId: 'Europe/Berlin', serviceWorkers: 'block' }), K = await k.newPage();
await K.goto(BASE); await K.waitForFunction(() => window.CC && !document.querySelector('#go').disabled);
await K.evaluate(() => { document.querySelector('#search .seg button[data-mode=route]').click(); for (const [i, v] of [['from', '49.4521, 11.0767'], ['to', '53.5511, 9.9937'], ['soc', '80'], ['socR', '80']]) { const e = document.getElementById(i); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); } const f = document.querySelector('#search'); f.requestSubmit(); if (document.querySelector('#miss') && !document.querySelector('#miss').hidden) f.requestSubmit(); });
const bz = await K.waitForFunction(() => { const x = [...document.querySelectorAll('.ccx-busy button')].find(e => /Abbrechen/.test(e.textContent)); if (!x) return null; const r = x.getBoundingClientRect(), n = document.querySelector('.ccx-nav').getBoundingClientRect().top; return r.bottom <= n && r.top > 0 && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === x ? [Math.round(r.top), Math.round(r.bottom), Math.round(n)] : null; }, null, { timeout: 6000, polling: 50 }).then(h => h.jsonValue(), () => null);
ok('Kleines iPhone (375 × 553): „Abbrechen“ ist während der Reiseberechnung ganz zu sehen und antippbar', !!bz, JSON.stringify(bz)); await k.close();
ok('Keine JavaScript-Fehler', !P.err.length && !R.err.length, JSON.stringify([P.err, R.err]));
await b.close(); console.log(bad ? `${bad} Fehler` : 'Fläche und Dialoge: ok'); process.exit(bad ? 1 : 0);
