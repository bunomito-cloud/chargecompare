// 3.4.4 Standort ohne iOS-Freigabe (Chromium-Emulation, kein echtes iPhone): Sperre wird nicht verlängert, Kartenwahl, Symbolstart, Testzugang im eigenen Geltungsbereich.
// Aufruf: BASE=<Testversion mit /> [PRAX=<dauerhafter Testzugang mit />] [SHOT=<präfix>] node tests/standort344-e2e.mjs
import { createRequire } from 'node:module'; const { chromium, devices } = createRequire('/')('playwright');
const BASE = process.env.BASE, PRAX = process.env.PRAX, SHOT = process.env.SHOT, b = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } } : {}); let bad = 0;
const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'OK  ' : 'FEHLER', n, c ? '' : x); };
const ready = p => p.waitForFunction(() => window.CC && !document.querySelector('#go').disabled && document.querySelector('.ccx-nav'), null, { timeout: 40000 });
const open = async (url, { home = false, tesla = false, deny = true } = {}) => {
  const c = await b.newContext({ ...(tesla ? { viewport: { width: 1180, height: 820 }, hasTouch: true } : devices['iPhone 15 Pro']), locale: 'de-DE', timezoneId: 'Europe/Berlin' }), p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.addInitScript(([h, d]) => { if (h) Object.defineProperty(Navigator.prototype, 'standalone', { value: true, configurable: true }); if (!d) return;
    const req = (o, e) => { localStorage.setItem('t.req', +(localStorage.getItem('t.req') || 0) + 1); setTimeout(() => e({ code: 1 }), 5); return 1; }; navigator.geolocation.getCurrentPosition = req; navigator.geolocation.watchPosition = req; }, [home, deny]);
  await p.goto(url); await ready(p); return p;
};
const reqs = p => p.evaluate(() => +(localStorage.getItem('t.req') || 0)), msg = p => p.$eval('.ccx-msg', e => e.textContent).catch(() => '');
await Promise.all([
  (async () => { // Symbol: stille Ablehnung
    const p = await open(BASE + 'cockpit/', { home: true }); await p.evaluate(() => document.querySelector('[data-hello=gps]').click()); await p.waitForSelector('[data-geo-map]:not([data-hello])', { state: 'attached' }); await p.waitForFunction(() => /Diagnose/.test(document.querySelector('.ccx-msg')?.textContent || ''));
    const m = await msg(p); ok('Symbol: Meldung nennt Sperre, Zeitpunkt und den Weg ohne Freigabe', /ohne Nachfrage/.test(m) && /bis \S+, \d\d:\d\d Uhr nicht mehr/.test(m) && /auf der Karte wählen/.test(m), m); if (SHOT) await p.screenshot({ path: SHOT + 'gesperrt.png' });
    for (let i = 0; i < 3; i++) { await p.evaluate(() => document.querySelector('#gpsBtn').click()); await p.waitForTimeout(150); } ok('Symbol: weiteres Antippen löst keine Anfrage aus', await reqs(p) === 1, String(await reqs(p)));
    await p.evaluate(() => { const k = Object.keys(localStorage).find(x => /\.settings$/.test(x)), s = CC.settings(); s.gps = { ...s.gps, onStart: true, follow: true }; localStorage.setItem(k || 'cc4t.settings', JSON.stringify(s)); }); await p.reload(); await ready(p); await p.waitForTimeout(800);
    ok('Symbol: Start mit „beim Öffnen“ und „Mitführen“ fragt nach einer Ablehnung nicht von selbst', await reqs(p) === 1 && await p.evaluate(() => CC.settings().gps.onStart === true), String(await reqs(p)));
    await p.evaluate(() => document.querySelector('#gpsBtn').click()); await p.waitForSelector('[data-geo-force]', { state: 'attached' }); await p.evaluate(() => document.querySelector('[data-geo-force]').click()); await p.waitForTimeout(300); ok('Symbol: nur „Trotzdem abfragen“ fragt iOS erneut', await reqs(p) === 2, String(await reqs(p)));
    await p.evaluate(() => document.querySelector('[data-geo-map]').click()); await p.waitForSelector('#ccxPick'); await p.waitForTimeout(300); const box = await p.locator('#ccxPick .bar').boundingBox(); ok('Kartenwahl: Bestätigung vollständig im Bild, Tasten ≥ 48 px', box.x >= 0 && box.x + box.width <= 393 && box.y + box.height <= 852 && (await p.locator('#ccxPick [data-ok]').boundingBox()).height >= 48, JSON.stringify(box));
    for (let i = 0; i < 4 && await p.$('#ccxPick'); i++) { if (SHOT && i === 1) await p.screenshot({ path: SHOT + 'karte.png' }); await p.locator('#ccxPick [data-ok]').click(); await p.waitForTimeout(600); }
    await p.waitForFunction(() => CC.state()?.where, null, { timeout: 40000 }).catch(() => { }); const w = await p.evaluate(() => [CC.state()?.where, JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => /geo\.pick$/.test(k))) || 'null')]); ok('Kartenwahl: Umkreissuche läuft ab dem gewählten Punkt', w[0] && w[1] && Math.abs(w[0].lat - w[1][0]) < 1e-3 && Math.abs(w[0].lon - w[1][1]) < 1e-3, JSON.stringify(w)); if (SHOT) await p.screenshot({ path: SHOT + 'ergebnis.png' });
    ok('Symbol: keine Skriptfehler', !p.errs.length, p.errs.join(';')); await p.context().close();
  })(),
  (async () => { // Strecke, Tesla
    const p = await open(BASE + 'cockpit/?ui=tesla', { tesla: true }); await p.evaluate(() => { document.querySelector('#search .seg button[data-mode=route]').click(); localStorage.setItem('cc4t.geo.pick', '[49.4521,11.0767]'); document.querySelector('#gpsFrom').click(); }); await p.waitForSelector('[data-geo-map]', { state: 'attached' });
    await p.evaluate(() => document.querySelector('[data-geo-map]').click()); await p.waitForSelector('#ccxPick'); await p.waitForTimeout(400); if (SHOT) await p.screenshot({ path: SHOT + 'tesla.png' }); await p.locator('#ccxPick [data-ok]').click(); await p.waitForTimeout(400);
    const v = await p.inputValue('#from'); ok('Tesla, Strecke: gewählter Punkt wird Start, zuletzt gewählter Ort ist voreingestellt', /^49\.45\d*, 11\.07\d*$/.test(v), v);
    await p.evaluate(() => { document.querySelector('[data-hello],[data-nav=decide]')?.click(); document.querySelector('#gpsFrom').click(); }); await p.waitForTimeout(400); ok('Tesla: keine iOS-Sperre, jede Eingabe fragt den Browser', await p.evaluate(() => !/Sperre/.test(document.querySelector('.ccx-msg')?.textContent || '')) && !p.errs.length, p.errs.join(';')); await p.context().close();
  })(),
  (async () => { // 3.4.5 Safari: sofortige Ablehnung ohne Nachfrage
    const p = await open(BASE + 'cockpit/'); await p.evaluate(() => document.querySelector('[data-hello=gps]').click()); await p.waitForFunction(() => /Diagnose/.test(document.querySelector('.ccx-msg')?.textContent || '')); const m = await msg(p), f = await p.$$eval('#ccxSheet .ccx-actions .ccx-btn', b => b.map(x => x.textContent));
    ok('Safari, ohne Nachfrage abgelehnt: Meldung nennt „Safari-Websites“ statt „noch einmal antippen“, Kartenwahl zuerst', /Safari-Websites/.test(m) && !/noch einmal antippen/.test(m) && /Safari · \d+ ms.*v3\.4\./.test(m) && f[0] === 'Auf Karte wählen' && f.includes('Erneut abfragen'), m + f); if (SHOT) await p.screenshot({ path: SHOT + 'safari.png' });
    for (const [w, h] of [[393, 659], [375, 629], [375, 553]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(700); ok(`Safari ${w}×${h}: Kartenwahl ohne Scrollen sichtbar`, await p.evaluate(() => { const b = document.querySelector('[data-geo-map]').getBoundingClientRect(), n = document.querySelector('.ccx-nav').getBoundingClientRect(), s = document.querySelector('#ccxSheet').getBoundingClientRect(); return b.height > 40 && b.top >= s.top && b.bottom <= n.top; })); }
    await p.reload(); await ready(p); await p.waitForTimeout(500); ok('Safari: nach dem Neuladen keine ungefragte Abfrage', await reqs(p) === 1, String(await reqs(p))); await p.context().close();
  })(),
  (async () => { // vorhandene Symbole starten auf der klassischen Seite
    const p = await open(BASE, { home: true, deny: false }); ok('Vorhandenes Symbol öffnet die aktuelle Oberfläche', new URL(p.url()).pathname.endsWith('/cockpit/'), p.url()); await p.goto(BASE + '?ansicht=klassisch'); await p.waitForFunction(() => window.CC); ok('Klassische Ansicht bleibt auf Wunsch erreichbar', !/cockpit/.test(p.url()), p.url()); await p.context().close();
    const c = await b.newContext(devices['iPhone 15 Pro']), q = await c.newPage(); await q.goto(BASE); await q.waitForFunction(() => window.CC); await q.waitForTimeout(400); ok('Im Browser bleibt die klassische Adresse unverändert', !/cockpit/.test(q.url()), q.url()); await c.close();
  })(),
  (async () => { if (!PRAX) return; const own = new URL(PRAX).pathname;
    const p = await open(PRAX, { home: true, deny: false }), man = await p.evaluate(async () => { const l = document.querySelector('link[rel=manifest]').href, m = await (await fetch(l)).json(); return new URL(m.scope, l).pathname; }); ok('Testzugang bleibt im eigenen Geltungsbereich', new URL(p.url()).pathname === own && man === own, `${p.url()} ${man}`);
    ok('Testzugang nutzt den Speicher der Testversion', await p.evaluate(() => { CC.settings(); return document.documentElement.scrollWidth <= innerWidth + 1; }) && !p.errs.length, p.errs.join(';'));
    await p.evaluate(async () => { for (let i = 0; i < 80 && !(navigator.serviceWorker.controller && (await caches.keys()).some(k => /^cc4t-shell/.test(k))); i++) await new Promise(r => setTimeout(r, 100)); }); await p.waitForTimeout(2500); await p.context().setOffline(true); await p.reload().catch(() => { }); const off = await ready(p).then(() => true, () => false); ok('Testzugang startet auch ohne Netz', off); await p.context().close();
    const t = await open(PRAX + 'tesla/', { tesla: true, deny: false }); ok('Testzugang tesla/ bleibt im Geltungsbereich und zeigt den Tesla-Modus', new URL(t.url()).pathname === own && await t.evaluate(() => document.documentElement.dataset.ui === 'tesla'), t.url()); await t.context().close();
  })(),
].map(x => x.catch(e => ok('Ablauf', false, e.message))));
await b.close(); console.log(bad ? `${bad} FEHLER` : 'ALLE OK'); process.exit(bad ? 1 : 0);
