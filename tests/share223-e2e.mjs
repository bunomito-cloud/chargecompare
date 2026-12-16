// 2.23 Abnahme Zielübergabe (Emulation iPhone 13): Web Share mit Name, Adresse, Koordinaten (Navigationspunkt) und Kartenlink aus
// Stationskarte und Details der Ladeentscheidung; Fallback ohne Web Share (Zwischenablage + Kartenlinks); beide Modi.
// Hinweis: Ob die Tesla-App im Teilen-Menü erscheint und das Ziel ans Fahrzeug sendet, ist nur auf einem echten iPhone prüfbar.
import { launch } from './e2e-lib.mjs';
const base = process.env.CC_URL || 'http://127.0.0.1:8765/';
let fail = 0; const check = (n, ok, info = '') => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${n}${info ? ' – ' + info : ''}`); if (!ok) fail++; };
const { ctx, page, log } = await launch('/tmp/claude-0/s/469257935097/scratchpad/prof-sh-' + Date.now());
await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
await page.addInitScript(() => { window.__shared = []; if (!sessionStorage.getItem('noShare')) { navigator.share = d => { window.__shared.push(d); return Promise.resolve(); }; navigator.canShare = d => !!(d && (d.text || d.url)); } else { delete Navigator.prototype.share; navigator.share = undefined; } });
const go = async () => { const r0 = await page.evaluate(() => window.CC.runs); await page.click('#go'); await page.waitForFunction(n => window.CC.runs > n && !document.querySelector('#go').disabled, r0, { timeout: 180000 }); };
for (const [name, url] of [['allgemein', base], ['Tesla', base + 'tesla/']]) {
  await page.goto(url); await page.evaluate(() => sessionStorage.removeItem('noShare')); await page.reload(); await page.waitForFunction(() => window.CC);
  await page.evaluate(() => { const S = window.CC.settings(); S.ocmKey = 'proxy-injected'; localStorage.setItem('cc2.settings', JSON.stringify(S)); });
  await page.click('.seg button[data-mode=place]'); await page.fill('#place', 'Fürth'); await go();
  // 1) Details der Ladeentscheidung
  await page.click('#summary .sumPick');
  await page.click('#sumDetail .shareDest');
  const d1 = await page.evaluate(() => { const r = window.CC.state(), sh = window.__shared.at(-1), id = document.querySelector('#sumDetail .shareDest').dataset.share, c = r.cands.find(x => x.st.id === id), np = c.st.nav || c.st;
    return { sh, lat: (+np.lat).toFixed(6), lon: (+np.lon).toFixed(6), addr: c.st.addr, links: [...document.querySelectorAll('#sumDetail a.nav')].map(a => a.href) }; });
  check(`${name}: Details → Teilen mit Name, Adresse, Koordinaten, Kartenlink`, !!d1.sh && d1.sh.text.includes(d1.addr) && d1.sh.text.includes(`${d1.lat}, ${d1.lon}`) && d1.sh.url.includes(`query=${d1.lat},${d1.lon}`) && d1.links.length === 2, `${(d1.sh?.text || '').replace(/\n/g, ' | ')} · ${d1.sh?.url}`);
  // 2) Stationskarte (Empfehlung)
  const n0 = await page.evaluate(() => window.__shared.length);
  await page.locator('#recs .shareDest').first().click();
  const d2 = await page.evaluate(() => window.__shared.at(-1));
  check(`${name}: Stationskarte → Teilen`, (await page.evaluate(() => window.__shared.length)) === n0 + 1 && /Koordinaten: \d+\.\d{6}, \d+\.\d{6}/.test(d2.text), d2.title);
  // 3) Fallback ohne Web Share
  await page.evaluate(() => sessionStorage.setItem('noShare', '1')); await page.reload(); await page.waitForFunction(() => window.CC);
  await page.fill('#place', 'Fürth'); await go(); await page.locator('#recs .shareDest').first().click();
  await page.waitForTimeout(300);
  const fb = await page.evaluate(async () => ({ stat: document.querySelector('#status').textContent, clip: await navigator.clipboard.readText().catch(() => ''), share: typeof navigator.share, links: document.querySelectorAll('#recs a.nav').length }));
  check(`${name}: ohne Web Share → Zwischenablage + Kartenlinks`, fb.share !== 'function' && /kopiert/.test(fb.stat) && /Koordinaten: /.test(fb.clip) && /google\.com\/maps/.test(fb.clip) && fb.links >= 2, fb.stat.slice(0, 90));
  const lay = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth }));
  check(`${name}: keine Breitenänderung`, lay.sw <= lay.vw, JSON.stringify(lay));
}
check('keine JS-Fehler', !log.some(l => l.startsWith('[pageerror]')), log.filter(l => l.startsWith('[pageerror]')).slice(0, 2).join(' | '));
await ctx.close(); console.log(fail ? `\n${fail} FEHLER` : '\nALLE OK'); process.exit(fail ? 1 : 0);
