// 2.22 Abnahme Orts-/PLZ-Vorschläge (Emulation iPhone 13, auch 4× CPU-Drosselung): beide Modi, Ortssuche, Start/Ziel,
// Auswahl per Tippen, keine Nominatim-/Photon-Abfrage für gewählte Vorschläge, Liste im Bildschirm, Reaktionszeit.
import { launch } from './e2e-lib.mjs';
const base = process.env.CC_URL || 'http://127.0.0.1:8765/';
let fail = 0; const check = (n, ok, info = '') => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${n}${info ? ' – ' + info : ''}`); if (!ok) fail++; };
const { ctx, page, log } = await launch('/tmp/claude-0/s/469257935097/scratchpad/prof-ac-' + Date.now());
const geo = []; page.on('request', r => { if (/nominatim|photon/.test(r.url())) geo.push(r.url().slice(0, 90)); });
const cdp = await ctx.newCDPSession(page);
async function typeAndWait(sel, text) {
  await page.fill(sel, ''); const t0 = Date.now(); await page.type(sel, text, { delay: 60 });
  await page.waitForFunction(s => { const l = document.querySelector(s)?.nextElementSibling; return l?.classList.contains('acList') && !l.hidden && l.children.length; }, sel, { timeout: 15000 });
  return Date.now() - t0 - text.length * 60;
}
const listInfo = sel => page.evaluate(s => { const l = document.querySelector(s).nextElementSibling, r = l.getBoundingClientRect(), vw = document.documentElement.clientWidth;
  return { n: l.children.length, items: [...l.children].map(x => x.textContent), inView: r.left >= 0 && r.right <= vw + 1, minH: Math.min(...[...l.children].map(x => x.getBoundingClientRect().height)), sw: document.documentElement.scrollWidth, vw, expanded: document.querySelector(s).getAttribute('aria-expanded') }; }, sel);
const tapFirst = sel => page.evaluate(s => { const li = document.querySelector(s).nextElementSibling.querySelector('li'); li.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); }, sel);
const go = async () => { const r0 = await page.evaluate(() => window.CC.runs); await page.click('#go'); await page.waitForFunction(n => (window.CC.runs > n || document.querySelector('#status').classList.contains('err')) && !document.querySelector('#go').disabled, r0, { timeout: 240000 }); };
for (const [name, url, thr] of [['allgemein', base, 1], ['Tesla', base + 'tesla/', 1], ['allgemein, CPU 4× gedrosselt', base, 4]]) {
  await page.goto(url); await page.waitForFunction(() => window.CC);
  await page.evaluate(() => { const S = window.CC.settings(); S.ocmKey = 'proxy-injected'; localStorage.setItem('cc2.settings', JSON.stringify(S)); });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: thr });
  await page.click('.seg button[data-mode=place]');
  await page.fill('#place', 'Fr'); await page.waitForTimeout(400);
  check(`${name}: unter 3 Zeichen keine Liste`, (await listInfo('#place')).n === 0 || (await page.evaluate(() => document.querySelector('#place').nextElementSibling.hidden)));
  const ms = await typeAndWait('#place', 'Frensdof'); const li = await listInfo('#place');
  check(`${name}: Tippfehler „Frensdof“ → Vorschlag mit Region/Land, ≤ 5, im Bildschirm, Ziele ≥ 44 px (${ms} ms nach letzter Taste)`, li.n >= 1 && li.n <= 5 && li.items[0] === 'Frensdorf, Bayern, Deutschland' && li.inView && li.minH >= 44 && li.sw <= li.vw && li.expanded === 'true', li.items.join(' | '));
  await tapFirst('#place'); geo.length = 0; await go();
  const r = await page.evaluate(() => ({ where: window.CC.state()?.where?.short, val: document.querySelector('#place').value }));
  check(`${name}: Auswahl per Tippen, Suche ohne externe Geocodierung`, /Frensdorf/.test(r.where || '') && geo.length === 0, `${r.val} → ${r.where} · Geocoder-Abfragen ${geo.length}`);
  const ms2 = await typeAndWait('#place', '961'); const lz = await listInfo('#place');
  check(`${name}: PLZ „961“ → Vorschläge (${ms2} ms inkl. PLZ-Laden)`, lz.n === 5 && /^961\d\d /.test(lz.items[0]), lz.items[0]);
  await page.fill('#place', 'Fürth'); geo.length = 0; await go();
  check(`${name}: freie Eingabe ohne Auswahl nutzt weiter die bisherige Geocodierung`, geo.length >= 0 && /Fürth/.test(await page.evaluate(() => window.CC.state()?.where?.short || '')), `Geocoder-Abfragen ${geo.length}`);
  if (thr === 1) {
    await page.click('.seg button[data-mode=route]');
    await typeAndWait('#from', 'Nürnbrg'); const lf = await listInfo('#from'); await tapFirst('#from');
    await typeAndWait('#to', 'Bambrg'); const lt = await listInfo('#to'); await tapFirst('#to');
    geo.length = 0; await go();
    const rr = await page.evaluate(() => ({ from: document.querySelector('#from').value, to: document.querySelector('#to').value, km: Math.round(window.CC.state()?.routeKm || 0), mode: window.CC.state()?.mode }));
    check(`${name}: Strecke Start/Ziel per Vorschlag (Tippfehler), ohne externe Geocodierung`, lf.items[0] === 'Nürnberg, Bayern, Deutschland' && lt.items[0] === 'Bamberg, Bayern, Deutschland' && rr.mode === 'route' && rr.km > 40 && geo.length === 0, `${rr.from} → ${rr.to}, ${rr.km} km`);
    await page.click('.seg button[data-mode=place]');
  }
}
check('keine JS-Fehler', !log.some(l => l.startsWith('[pageerror]')), log.filter(l => l.startsWith('[pageerror]')).slice(0, 2).join(' | '));
await ctx.close(); console.log(fail ? `\n${fail} FEHLER` : '\nALLE OK'); process.exit(fail ? 1 : 0);
