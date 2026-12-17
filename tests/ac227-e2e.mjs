// 2.27 E2E (echte Daten, iPhone-Emulation): FIRMENLADEN ausgeschlossen, Gesamtpreis-Plausibilität, Sprungmarken in Standard-/Tesla-Ansicht und Dialogen.
import { launch, open, OUT } from './e2e-lib.mjs';
import fs from 'node:fs';
const res = [], ok = (n, c, d = '') => { res.push({ n, ok: !!c, d }); console.log(c ? 'OK  ' : 'FEHL', n, d); };
const BASE = process.env.CC_URL || 'http://127.0.0.1:8765/';
const { page } = await launch('/tmp/claude-0/s/469257935097/scratchpad/prof-227-' + Date.now());
for (const [name, url] of [['standard', BASE], ['tesla', BASE + 'tesla/']]) {
  await page.goto(url, { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.CC);
  await page.evaluate(() => { const s = window.CC.settings(); s.ocmKey = 'proxy-injected'; localStorage.setItem('cc2.settings', JSON.stringify(s)); });
  await page.goto(url, { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.CC);
  await page.locator('details.opts').evaluate(d => d.open = true);
  await page.selectOption('#current', 'any'); await page.fill('#radius', '5'); await page.fill('#minKw', '0');
  await page.click('.seg button[data-mode=place]'); await page.fill('#place', 'Nürnberg Hauptmarkt');
  const r0 = await page.evaluate(() => window.CC.runs); await page.click('#go');
  await page.waitForFunction(n => window.CC.runs > n && !document.querySelector('#go').disabled, r0, { timeout: 150000 });
  const r = await page.evaluate(() => { const s = window.CC.state(), b = s.base || s.cands; const eff = c => c.cost && c.cost.bought > 0 ? (c.cost.energyCost + (c.cost.session || 0) + (c.cost.timeFee || 0)) / c.cost.bought : null;
    return { n: b.length, firm: b.filter(c => /firmenladen|firmen/i.test(`${c.st.op} ${c.st.name}`)).length, sig: b.filter(c => /Sigmundstr\.? ?175/.test(c.st.addr || '')).length,
      high: b.filter(c => c.offer && ['BESTÄTIGT', 'HINWEIS'].includes(c.offer.status) && eff(c) > 1.6).length, flagged: b.filter(c => c.offer?.sanity).length,
      recHigh: (s.recs || []).filter(x => x.c.offer.sanity || eff(x.c) > 1.6).length, nonPublic: b.filter(c => !['public', 'restricted'].includes(c.access?.cls)).length }; });
  ok(`${name}: FIRMENLADEN Sigmundstr. 175/177 nicht in Karte/Liste`, r.firm === 0 && r.sig === 0, `Stationen ${r.n}`);
  ok(`${name}: kein bestätigter Preis mit Gesamtpreis > 1,60 €/kWh, keine Empfehlung mit auffälligem Preis`, r.high === 0 && r.recHigh === 0, `als nicht bestätigt markiert: ${r.flagged}`);
  ok(`${name}: ungeklärter/widersprüchlicher Zugang nirgends`, r.nonPublic === 0);
  // Sprungmarken
  await page.evaluate(() => document.querySelector('#recs').scrollIntoView()); await page.waitForTimeout(400);
  const nav = await page.evaluate(() => [...document.querySelectorAll('.jumpnav')].map(n => { const r = n.getBoundingClientRect(); return { vis: n.getClientRects().length > 0, h: Math.round(Math.min(...[...n.children].map(b => b.getBoundingClientRect().height))), inW: r.right <= innerWidth + 1 }; }));
  ok(`${name}: Sprungmarken vorhanden und ≥ 44 px`, nav.length >= 2 && nav.filter(x => x.vis).every(x => x.h >= 44 && x.inW), JSON.stringify(nav));
  await page.click('#verdict ~ *, .jumpnav:visible [data-jump=search]').catch(() => { });
  await page.evaluate(() => window.scrollTo(0, 99999)); await page.waitForTimeout(300);
  await page.locator('.jumpnav:visible [data-jump=search]').last().click(); await page.waitForTimeout(1200);
  ok(`${name}: „Zur Suche“ springt nach oben ohne Neuberechnung`, (await page.evaluate(() => scrollY)) < 5 && (await page.evaluate(() => window.CC.runs)) === r0 + 1);
  await page.evaluate(() => document.querySelector('#recs').scrollIntoView()); await page.waitForTimeout(300);
  await page.locator('.jumpnav:visible [data-jump=map]').last().click(); await page.waitForTimeout(1500);
  const m = await page.evaluate(() => { const b = document.querySelector('#map').getBoundingClientRect(); return { shown: document.querySelector('#map').getClientRects().length > 0, top: Math.round(b.top), h: Math.round(b.height) }; });
  ok(`${name}: „Zur Karte“ blendet Karte ein/scrollt zur Karte`, m.shown && m.h > 100 && m.top < 200, JSON.stringify(m));
  await page.click('#btnSettings'); await page.waitForTimeout(400);
  ok(`${name}: Einstellungsdialog hat Sprungmarken`, await page.evaluate(() => !!document.querySelector('#dlgSettings[open] [data-jump=map]')));
  await page.locator('#dlgSettings [data-jump=search]').click(); await page.waitForTimeout(800);
  ok(`${name}: Sprung aus dem Dialog schließt ihn`, await page.evaluate(() => !document.querySelector('dialog[open]')));
}
fs.writeFileSync(OUT + 'ac227-e2e.json', JSON.stringify({ at: new Date().toISOString(), res }, null, 1));
console.log(res.every(x => x.ok) ? 'ALLE OK' : 'FEHLER: ' + res.filter(x => !x.ok).map(x => x.n).join('; '));
process.exit(res.every(x => x.ok) ? 0 : 1);
