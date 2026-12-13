// Abnahme 2.2: „↑ Zur Karte“, Kartenlegende, Versionsanzeige/Cache-Update, Ladepausen in der Ankunftszeit.
// Echte Live-Daten, iPhone-13-Emulation. Service-Worker-Prüfung nur über HTTPS (CC_URL = GitHub Pages).
import { launch, open, searchPlace, searchRoute, OUT, BASE } from './e2e-lib.mjs';
import fs from 'node:fs';

const prof = '/tmp/claude-0/s/469257935097/scratchpad/prof-22';
fs.rmSync(prof, { recursive: true, force: true });
const { ctx, page, log } = await launch(prof);
const R = {}; const fails = [];
const check = (id, ok, msg) => { (R[id] ||= []).push((ok ? 'OK ' : 'FEHLER ') + msg); if (!ok) fails.push(`${id}: ${msg}`); };
const tag = BASE.startsWith('https') ? 'live' : 'lokal';

// Bestandsnutzer: Einstellungen, Schlüssel, eigene Recherche
await open(page);
await page.evaluate(() => {
  const S = window.CC.settings(); S.car.reservePct = 25; S.car.comfortPct = 12; S.ocmKey = 'proxy-injected';
  localStorage.setItem('cc2.settings', JSON.stringify(S));
  localStorage.setItem('cc2.research', JSON.stringify([{ id: 'r-test', operator: 'Testbetreiber', country: 'DE', kind: 'adhoc', energy: 0.5, currency: 'EUR', source: { url: 'https://example.org', date: '2026-12-01' }, pay: ['card'], savedAt: '2026-12-01T10:00:00' }]));
});

// 1) Version + Cache-Update (HTTPS)
{
  const id = 'version-cache';
  if (tag === 'live') {
    // alten App-Cache simulieren, Service Worker neu installieren lassen
    await page.evaluate(async () => { for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); const c = await caches.open('cc2-shell-v2'); await c.put('/alt', new Response('alt')); });
    await open(page);
    await page.waitForFunction(() => navigator.serviceWorker.controller || navigator.serviceWorker.ready, null, { timeout: 30000 });
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForTimeout(2500);
    const keys = await page.evaluate(() => caches.keys());
    check(id, keys.length === 1 && keys[0] === 'cc2-shell-v' + (await page.evaluate(() => window.CC.version)) && !keys.includes('cc2-shell-v2'), `Cache nach Update: ${JSON.stringify(keys)} (alter Cache entfernt)`);
    const reg = await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return r?.updateViaCache; });
    check(id, reg === 'none', `Service Worker wird nie aus dem HTTP-Cache geladen (updateViaCache=${reg})`);
  } else check(id, true, 'Service Worker nur über HTTPS – Prüfung im Live-Lauf');
  await open(page);
  const v = await page.$eval('#ver', e => e.textContent);
  check(id, v === 'v' + (await page.evaluate(() => window.CC.version)) && /^v2\.[2-9]/.test(v), `Versionsanzeige „${v}“`);
  const kept = await page.evaluate(() => { const S = JSON.parse(localStorage.getItem('cc2.settings')); const r = JSON.parse(localStorage.getItem('cc2.research') || '[]'); return { res: S.car.reservePct, comf: S.car.comfortPct, key: !!S.ocmKey, research: r.length }; });
  check(id, kept.res === 25 && kept.comf === 12 && kept.key && kept.research === 1, `Einstellungen/Schlüssel/Recherche erhalten: ${JSON.stringify(kept)}`);
}

// 2) „↑ Zur Karte“ + Legende (Ort)
{
  const id = 'zur-karte-legende';
  await searchPlace(page, 'Fürth');
  await page.waitForTimeout(800);
  await page.locator('.rec').first().click(); // Station auswählen
  await page.waitForTimeout(800);
  const before = await page.evaluate(() => { const m = window.CC.map(); const c = m.getCenter(); return { lat: +c.lat.toFixed(5), lng: +c.lng.toFixed(5), z: m.getZoom(), runs: window.CC.runs, sel: !!document.querySelector('.pm.sel, .rec.sel, .rec.on') }; });
  check(id, !(await page.isVisible('#toMap')), 'Button verborgen, solange die Karte sichtbar ist');
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight)); await page.waitForTimeout(500);
  const vis = await page.isVisible('#toMap');
  const box = await page.locator('#toMap').boundingBox();
  const vp = page.viewportSize();
  check(id, vis && box && box.x + box.width <= vp.width && box.y + box.height <= vp.height && box.x > vp.width / 2, `Button unten rechts sichtbar (${box && Math.round(box.x)},${box && Math.round(box.y)} ${box && Math.round(box.width)}×${box && Math.round(box.height)} bei ${vp.width}×${vp.height})`);
  // verdeckt nichts: am Seitenende liegt kein bedienbares Element unter dem Button
  const covered = await page.evaluate(() => { const b = document.querySelector('#toMap').getBoundingClientRect(); return [...document.querySelectorAll('main button, main a, main summary, main input, main select, main textarea')].filter(e => { const d = e.closest('details:not([open])'); if (d && !(e.closest('summary') && e.closest('summary').parentElement === d)) return false; /* in geschlossenem Aufklappbereich unsichtbar */ const r = e.getBoundingClientRect(); return r.width && r.height && r.right > b.left && r.left < b.right && r.bottom > b.top && r.top < b.bottom; }).map(e => e.textContent.trim().slice(0, 30) || e.id); });
  check(id, covered.length === 0, `am Seitenende kein Bedienelement verdeckt ${JSON.stringify(covered)}`);
  await page.screenshot({ path: OUT + `22-${tag}-button.png` });
  await page.click('#toMap'); await page.waitForTimeout(1200);
  const after = await page.evaluate(() => { const m = window.CC.map(); const c = m.getCenter(); return { lat: +c.lat.toFixed(5), lng: +c.lng.toFixed(5), z: m.getZoom(), runs: window.CC.runs, sel: !!document.querySelector('.pm.sel, .rec.sel, .rec.on'), top: Math.round(document.querySelector('#map').getBoundingClientRect().top) }; });
  check(id, after.top >= 0 && after.top < 120, `Karte nach Tippen oben im Bild (top ${after.top} px)`);
  check(id, after.runs === before.runs, `keine Neuberechnung (Läufe ${before.runs} → ${after.runs})`);
  check(id, after.lat === before.lat && after.lng === before.lng && after.z === before.z, `Ausschnitt/Zoom unverändert (${before.lat},${before.lng} z${before.z})`);
  check(id, after.sel === before.sel, `Auswahl erhalten (${after.sel})`);
  check(id, !(await page.isVisible('#toMap')), 'Button wieder verborgen');
  // Legende deckt alle tatsächlich verwendeten Markerarten ab
  const closedOk = await page.$eval('#legend summary', e => /günstig/.test(e.innerText) && /unbekannt/.test(e.innerText) && e.getBoundingClientRect().height < 60);
  check(id, closedOk, 'kompakte Legendenzeile (günstig/mittel/teuer/unbekannt/Tipp) ohne Aufklappen sichtbar');
  await page.locator('#legend').evaluate(d => d.open = true);
  await page.check('#showOld'); await page.waitForTimeout(600);
  const used = await page.evaluate(() => { const s = new Set(); document.querySelectorAll('#map .pm, #map .pmc, #map .pmdot').forEach(e => e.classList.forEach(c => s.add(c))); return [...s]; });
  const legend = await page.evaluate(() => { const s = new Set(); document.querySelectorAll('#legend .pm, #legend .pmc, #legend .pmdot').forEach(e => e.classList.forEach(c => s.add(c))); return [...s]; });
  const missing = used.filter(c => !legend.includes(c) && c !== 'sel');
  check(id, missing.length === 0, `Legende erklärt alle Markerarten auf der Karte: ${JSON.stringify(used)}`);
  const lg = await page.$eval('#legend', e => e.innerText);
  check(id, /UNBEKANNT/.test(lg) && /veraltet/i.test(lg) && /HINWEIS/.test(lg) && /günstig ≤/.test(lg), 'Legende unterscheidet unbekannt / veraltet / Hinweis und nennt die Preisgrenzen');
  await page.uncheck('#showOld');
  await page.locator('#legend').screenshot({ path: OUT + `22-${tag}-legende.png` });
  await page.locator('#map').scrollIntoViewIfNeeded();
  await page.screenshot({ path: OUT + `22-${tag}-karte.png` });
  if (tag === 'live') {
    // Update trifft ein, während ein Ergebnis angezeigt wird → kein Neuladen mitten in der Nutzung, nur Hinweis
    const r0 = await page.evaluate(() => { navigator.serviceWorker.dispatchEvent(new Event('controllerchange')); return window.CC.runs; });
    await page.waitForTimeout(1500);
    const u = await page.evaluate(() => ({ runs: window.CC.runs, state: !!window.CC.state(), ver: document.querySelector('#ver').textContent }));
    check('version-cache', u.runs === r0 && u.state && /Update bereit/.test(u.ver), `Update während der Nutzung: kein Neuladen, Hinweis „${u.ver}“`);
  }
}

// 3) Ladepausen in der Ankunftszeit (Nürnberg–Venedig über Brenner, 08:00)
{
  const id = 'ladepausen';
  await searchRoute(page, 'Nürnberg', 'Venedig', ['Brennerpass'], { '#soc': 60, '#when': '2026-12-14T08:00' });
  const p = await page.evaluate(() => { const r = window.CC.state(); return { min: r.routeMin, km: r.routeKm, when: +r.when, stops: (r.plan?.stops || []).map(s => ({ km: Math.round(s.c.kmAlong), delay: Math.round(s.delayMin || 0), eta: +s.c.eta, charge: Math.round(s.cost.minutes), price: s.c.offer.energy, kind: s.c.offer.kind })) }; });
  const ok = p.stops.length >= 2 && p.stops[0].delay === 0 && p.stops.slice(1).every((s, i) => s.delay >= p.stops[i].charge && s.eta > p.when + p.min * 60000 * s.km / p.km + (s.delay - 1) * 60000);
  check(id, ok, `Stopps ${JSON.stringify(p.stops.map(s => ({ km: s.km, verz: s.delay, laden: s.charge, an: new Date(s.eta).toLocaleTimeString('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' }), preis: s.price })))}`);
  const txt = await page.$$eval('.rec', l => l.map(e => e.innerText).join('\n'));
  check(id, /vorheriger Ladepausen/.test(txt), 'Karte zeigt „inkl. … min vorheriger Ladepausen (Preis zu dieser Zeit)“');
  R[id].push('Stopps: ' + JSON.stringify(p.stops));
}

check('konsole', !log.some(l => /pageerror/.test(l)), `keine Skriptfehler (${log.filter(l => /pageerror/.test(l)).join(' | ')})`);
await ctx.close();
fs.writeFileSync(OUT + `acceptance22-${tag}.json`, JSON.stringify({ when: new Date().toISOString(), base: BASE, R, fails }, null, 1));
for (const [k, v] of Object.entries(R)) { console.log(k); v.forEach(x => console.log('  ' + x)); }
console.log('FEHLER:', fails.length, fails);
process.exit(fails.length ? 1 : 0);
