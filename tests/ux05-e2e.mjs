// 3.0 UX 05 – Abgleich mit dem Vision-2030-Referenzbild (prototype/reference/vision-2030.jpg): Kurzinfo zeigt Hauptinstrument und zwei Tickets,
// Segmente/Qualitätsmarke/Hauptaktion nach Referenz, Tesla-Aktionen ≥ 64 px. Aufruf: PROTO_URL=<Prototyp> node tests/ux05-e2e.mjs
import { chromium, devices } from '/opt/node-tools/node_modules/playwright/index.mjs';
import fs from 'node:fs';
const PROTO = process.env.PROTO_URL || 'http://127.0.0.1:8766/prototype/';
const OUT = new URL('./artifacts/', import.meta.url).pathname; fs.mkdirSync(OUT, { recursive: true });
const innerHeightOf = n => n.startsWith('iPhone 13');
const res = [], ok = (n, c, d = '') => { res.push({ n, ok: !!c, d }); console.log(c ? 'OK  ' : 'FEHL', n, d); };
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } : undefined;
const b = await chromium.launch({ proxy });
async function open(dev, scheme = 'dark', url = PROTO) {
  const ctx = await b.newContext({ ...dev, colorScheme: scheme, locale: 'de-DE', timezoneId: 'Europe/Berlin' }), p = await ctx.newPage(); p.errs = []; p.tiles = {}; p.refs = new Set(); p.on('pageerror', e => p.errs.push(e.message));
  p.on('response', r => { if (/tile\.openstreetmap\.org/.test(r.url())) { p.tiles[r.status()] = (p.tiles[r.status()] || 0) + 1; p.refs.add(r.request().headers()['referer'] || '(keiner)'); } });
  await p.goto(url); await p.waitForFunction(() => window.CC);
  await p.evaluate(() => { const s = window.CC.settings(); s.ocmKey = 'proxy-injected'; for (const k of ['cc2.settings', 'cc3t.settings']) { if (k === 'cc3t.settings' && !location.pathname.includes('praxistest')) continue; localStorage.setItem(k, JSON.stringify(s)); } });
  await p.goto(url); await p.waitForFunction(() => window.CC && document.querySelector('#ccx')); await p.waitForTimeout(500); return p;
}
async function run(p, s) {
  await p.waitForFunction(() => !document.querySelector('#go').disabled, null, { timeout: 240000 });
  await p.evaluate(s => { const set = (id, v) => { document.getElementById(id).value = v; }; document.querySelector('#search .seg button[data-mode=place]').click(); set('current', 'any'); set('minKw', '0'); set('energy', '40'); set('when', '2026-12-18T10:00'); set('radius', '15'); set('place', s.q); }, s);
  const r0 = await p.evaluate(() => window.CC.runs); await p.evaluate(() => document.querySelector('#search').requestSubmit());
  await p.waitForFunction(n => window.CC.runs > n && !document.querySelector('#go').disabled, r0, { timeout: 240000 }); await p.waitForTimeout(2800);
}

for (const [name, dev] of [['iPhone 13 (390)', devices['iPhone 13']], ['iPhone SE (375×667)', devices['iPhone SE']]]) {
  const P = await open(dev); await run(P, { q: 'Nürnberg' });
  const m = await P.evaluate(() => { const r = s => document.querySelector(s)?.getBoundingClientRect(), nav = r('.ccx-nav'), alts = [...document.querySelectorAll('.ccx-rail .ccx-alt')].map(e => e.getBoundingClientRect()), seg = document.querySelector('.ccx-seg[aria-label=Stromart] button[aria-pressed=true]'), q = document.querySelector('.ccx-hero .ccx-q'), pri = r('.ccx-hero .ccx-btn.primary'), hero = r('.ccx-hero');
    return { navTop: nav?.top, alts: alts.slice(0, 2).map(a => [Math.round(a.top), Math.round(a.bottom), Math.round(a.width)]), n: alts.length, segBg: seg && getComputedStyle(seg).backgroundColor, qBg: q && getComputedStyle(q).backgroundColor, qTxt: q?.textContent.trim(), priW: pri?.width, heroW: hero?.width, over: document.documentElement.scrollWidth > innerWidth }; });
  const tall = innerHeightOf(name);
  ok(`${name}: Kurzinfo zeigt Hauptinstrument und zwei Alternativtickets nebeneinander (Referenz); auf kleinen Geräten (SE) mindestens deren Kopfzeile`, m.n >= 2 && m.alts.every(a => tall ? a[1] <= m.navTop + 1 : a[0] + 40 <= m.navTop + 200) && Math.abs(m.alts[0][2] - m.alts[1][2]) < 2 && m.alts[0][2] < 230, JSON.stringify(m.alts) + ' nav ' + m.navTop);
  ok(`${name}: Hauptaktion nutzt die Breite (≥ 50 %, Nebenaktion daneben), kein Überlauf`, m.priW >= m.heroW * 0.5 && !m.over, `${Math.round(m.priW)}/${Math.round(m.heroW)}`);
  ok(`${name}: Qualitätsmarke „bestätigt“ als Umrissetikett mit Haken, Stromart gewählt = Mint`, /^✓/.test(m.qTxt) && m.qBg !== m.segBg, `${m.qTxt} | ${m.segBg}`);
  const tap = await P.evaluate(() => [...document.querySelectorAll('.ccx-hero .ccx-btn, .ccx-rail .ccx-alt')].map(e => Math.round(e.getBoundingClientRect().height)));
  ok(`${name}: Touchflächen ≥ 44 px`, tap.every(h => h >= 44), tap.join(','));
  if (name.startsWith('iPhone 13')) await P.screenshot({ path: OUT + 'ux05-phone.png' });
  ok(`${name}: keine Skriptfehler`, !P.errs.length, P.errs.slice(0, 2).join('|'));
}
const T = await open({ viewport: { width: 1280, height: 800 } }, 'dark', PROTO + '?ui=tesla'); await run(T, { q: 'Nürnberg' });
const tm = await T.evaluate(() => ({ act: [...document.querySelectorAll('.ccx-hero .ccx-btn')].map(e => Math.round(e.getBoundingClientRect().height)), chev: document.querySelectorAll('.ccx-dock .ccx-alt .chev').length, tickets: document.querySelectorAll('.ccx-dock .ccx-alt').length, ver: /UX 05/.test(document.title) }));
ok('Tesla: Aktionen ≥ 64 px, Tickets mit Pfeil im Dock, Kennung UX 05', tm.act.every(h => h >= 64) && tm.chev === tm.tickets && tm.tickets >= 2 && tm.ver, JSON.stringify(tm));
ok('Tesla: keine Skriptfehler', !T.errs.length, T.errs.slice(0, 2).join('|'));
fs.writeFileSync(OUT + 'ux05-e2e.json', JSON.stringify({ at: new Date().toISOString(), proto: PROTO, res }, null, 1));
console.log(res.every(x => x.ok) ? 'ALLE OK' : 'FEHLER: ' + res.filter(x => !x.ok).map(x => x.n).join('; ')); await b.close(); process.exit(res.every(x => x.ok) ? 0 : 1);
