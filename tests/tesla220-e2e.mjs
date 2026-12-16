// 2.20 Abnahme Tesla-Modus (Emulation, kein Fahrzeug): Querformat-Bildschirme, dunkles Design, Bedienung ohne Karte,
// Textzusammenfassung + Prüfzahl, gleiche Ergebnisse wie Hauptansicht, GPS erteilt/verweigert, Fehler ohne alte Ergebnisse,
// persönliche Tesla-Preise, Fürth-Ronhof gegen LadeVerbundPlus/N-ERGIE. Aufruf: CC_URL=… node tests/tesla220-e2e.mjs
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs';
import fs from 'node:fs';
import { BASE, OUT } from './e2e-lib.mjs';
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } : undefined;
const browser = await chromium.launch({ proxy });
let fail = 0; const out = { at: new Date().toISOString(), checks: [] };
const check = (n, ok, info = '') => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${n}${info ? ' – ' + info : ''}`); out.checks.push({ n, ok, info }); if (!ok) fail++; };
async function ctxFor({ w = 1600, h = 900, geo = null, perm = true } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, locale: 'de-DE', timezoneId: 'Europe/Berlin', colorScheme: 'light', ...(geo ? { geolocation: geo } : {}), permissions: perm && geo ? ['geolocation'] : [] });
  const page = await ctx.newPage(), log = []; page.on('pageerror', e => log.push(e.message));
  await page.addInitScript(() => { const k = Object.keys(localStorage).find(x => /settings/.test(x)); if (!k) localStorage.setItem('cc2.settings', JSON.stringify({ ocmKey: 'proxy-injected' })); });
  return { ctx, page, log };
}
const run = async (page, fn) => { const r0 = await page.evaluate(() => window.CC.runs); await fn(); await page.waitForFunction(n => (window.CC.runs > n || document.querySelector('#status').classList.contains('err')) && !document.querySelector('#go').disabled, r0, { timeout: 180000 }); };
const prep = async (page, url) => { await page.goto(url, { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.CC); await page.evaluate(() => { const S = window.CC.settings(); S.ocmKey = 'proxy-injected'; Object.assign(S.profile, { tesla: true, visa: true, mastercard: true, girocard: true }); S.contracts = { ewego: 'card', nergie: 'strom' }; S.car.acMaxKw = 11; localStorage.setItem('cc2.settings', JSON.stringify(S)); }); await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.CC); };
const form = async (page, { place = 'Fürth', cur = 'any', kwh = 50 } = {}) => { await page.locator('details.opts').evaluate(d => d.open = true); await page.selectOption('#current', cur); if (await page.isEnabled('#minKw')) await page.fill('#minKw', '0'); await page.fill('#radius', '10'); await page.fill('#energy', String(kwh)); await page.fill('#when', '2026-12-18T14:00'); await page.fill('#place', place); };
const top = page => page.evaluate(() => [...document.querySelectorAll('#summary .sumTop tbody tr')].map(r => r.querySelector('th').textContent.trim() + ' | ' + r.cells[1].textContent.trim()));

// 1. Tesla-Ansicht (Querformat 1600×900 und 1280×720)
for (const [w, h] of [[1600, 900], [1280, 720]]) {
  const { ctx, page, log } = await ctxFor({ w, h });
  await prep(page, BASE + 'tesla/?pruef=1');
  const ui = await page.evaluate(() => ({ ui: document.documentElement.dataset.ui, bg: getComputedStyle(document.body).backgroundColor, map: getComputedStyle(document.querySelector('#map')).display, minBtn: Math.min(...[...document.querySelectorAll('#tquick button, #go')].map(b => b.getBoundingClientRect().height)), title: document.title }));
  check(`Tesla ${w}×${h}: Modus, dunkel trotz hellem System, Karte aus, Schaltflächen ≥ 48 px`, ui.ui === 'tesla' && /rgb\(13, 20, 22\)/.test(ui.bg) && ui.map === 'none' && ui.minBtn >= 48, JSON.stringify(ui));
  await form(page); const url0 = page.url();
  const t0 = Date.now(); await run(page, () => page.click('#go'));
  const s1 = await page.evaluate(() => ({ code: document.querySelector('#sumCheck strong')?.textContent, head: document.querySelector('#sumHead')?.textContent, q: [...document.querySelectorAll('#summary .sumQ p')].map(p => p.textContent), busy: document.querySelector('#summary').getAttribute('aria-busy') }));
  check(`Tesla ${w}×${h}: Zusammenfassung als Text mit Prüfzahl (${((Date.now() - t0) / 1000).toFixed(1)} s)`, /^\d{4}$/.test(s1.code || '') && /Fürth/.test(s1.head) && s1.q.length >= 5 && s1.busy === 'false', `${s1.code} · ${s1.head}`);
  if (w === 1600) {
    out.fuerth50 = { ...s1, top: await top(page) };
    await run(page, () => page.click('#tE30'));
    const s2 = await page.evaluate(() => ({ code: document.querySelector('#sumCheck strong')?.textContent, head: document.querySelector('#sumHead')?.textContent }));
    out.fuerth30 = { ...s2, top: await top(page) };
    check('30 kWh per Schaltfläche: neue Prüfzahl, neue Werte, URL unverändert', s2.code !== s1.code && /30 kWh/.test(s2.head) && page.url() === url0 && out.fuerth30.top[0] !== out.fuerth50.top[0], `${s1.code}→${s2.code}`);
    await run(page, () => page.click('#tDc'));
    const s3 = await page.evaluate(() => ({ head: document.querySelector('#sumHead')?.textContent, pressed: document.querySelector('#tDc').getAttribute('aria-pressed'), code: document.querySelector('#sumCheck strong')?.textContent }));
    check('Schnellladefilter per Schaltfläche (DC)', /DC/.test(s3.head) && s3.pressed === 'true' && s3.code !== s1.code, s3.head);
    // Details per Schaltfläche (ohne Karte)
    await page.click('#summary .sumPick');
    const det = await page.evaluate(() => ({ t: document.querySelector('#sumDetail h3')?.textContent, n: document.querySelectorAll('#sumDetail dt').length, txt: document.querySelector('#sumDetail .sumSentence')?.textContent }));
    check('Stationsdetails ohne Karte (Entfernung, Mehrweg, Zeiten, Energie, Kosten, Ersparnis, Tarif, Zahlung, Zugang, Qualität, Datenstand, Öffnungszeiten)', det.n >= 15 && !!det.t, `${det.t} · ${det.n} Felder · ${det.txt}`);
    await page.click('#tMap'); const mapOn = await page.evaluate(() => getComputedStyle(document.querySelector('#map')).display);
    check('Karte optional zuschaltbar', mapOn === 'block');
    await page.screenshot({ path: OUT + '220-tesla-1600.png' });
    // Fehler: keine alten Ergebnisse
    await page.fill('#place', 'Xqzwyk-Nichtort-123'); await run(page, () => page.click('#go'));
    const se = await page.evaluate(() => ({ head: document.querySelector('#sumHead')?.textContent, code: document.querySelector('#sumCheck'), rows: document.querySelectorAll('#summary .sumTop tr').length }));
    check('Fehlersuche: Zusammenfassung zeigt keine alten Ergebnisse', /Keine aktuellen Ergebnisse/.test(se.head) && !se.code && se.rows === 0, se.head);
  }
  check(`Tesla ${w}×${h}: keine JS-Fehler`, log.length === 0, log.slice(0, 2).join(' | '));
  await ctx.close();
}

// 2. Gleiche Ergebnisse in Hauptansicht (Desktop) und Tesla-Ansicht
{
  const { ctx, page } = await ctxFor(); await prep(page, BASE); await form(page); await run(page, () => page.click('#go'));
  const main = await top(page); out.mainTop = main;
  check('Hauptansicht = Tesla-Ansicht (gleiche Eingaben, gleiche fünf Stationen und Kosten)', JSON.stringify(main) === JSON.stringify(out.fuerth50.top), main.slice(0, 2).join(' / '));
  // Fürth-Ronhof gegen LadeVerbundPlus/N-ERGIE
  const v = await page.evaluate(() => { const r = window.CC.state(); const c = r.cands; const sc = c.filter(x => x.st.isTesla && /ronhof|kronacher|fürth/i.test(`${x.st.siteName} ${x.st.addr} ${x.st.name}`) && x.cur === 'dc').sort((a, b) => (a.cost?.total ?? 1e9) - (b.cost?.total ?? 1e9))[0];
    const ne = c.filter(x => /n-ergie/i.test(x.st.op || '') && x.offer).sort((a, b) => a.cost.total - b.cost.total)[0];
    const pick = x => x && { name: x.st.siteName || x.st.name, addr: x.st.addr, total: x.cost?.total, cls: x.offer?.status, kind: x.offer?.kind, label: x.offer?.label, detour: x.detourKm };
    return { sc: pick(sc), ne: pick(ne), sentence: document.querySelector('#summary .sumQ p')?.textContent }; });
  out.ronhof = v;
  check('Fürth-Ronhof Supercharger gegen N-ERGIE/LadeVerbundPlus vergleichbar', !!v.sc && !!v.ne, `SC ${v.sc?.addr} ${v.sc?.total?.toFixed(2)} € (${v.sc?.cls}) · N-ERGIE ${v.ne?.addr} ${v.ne?.total?.toFixed(2)} € (${v.ne?.label})`);
  // persönliche Tesla-Preise
  const own = await page.evaluate(async () => { const r = window.CC.state(); const sc = r.cands.find(x => x.st.isTesla && x.cur === 'dc'); if (!sc) return null; const m = await import('./js/store.js'); const x = m.addUserPrice(sc.st, { energy: 0.29, kind: 'tesla', payment: ['tesla'], current: 'dc' }); return { ok: x.ok !== false, id: sc.st.id }; });
  await run(page, () => page.click('#go'));
  const ownTxt = await page.evaluate(id => { window.CC && document.querySelector(`#summary .sumPick[data-id="${CSS.escape(id)}"]`)?.click(); return { stat: document.querySelector('#status').textContent, det: document.querySelector('#sumDetail')?.textContent || '', any: document.querySelector('#summary').textContent.includes('eigenen Ablesung') }; }, own?.id || '');
  check('Persönlicher Tesla-Preis: als eigene Ablesung gekennzeichnet, nicht „bestätigt“', !!own && (ownTxt.any || /eigene Ablesung/.test(ownTxt.det)), ownTxt.det.slice(0, 160));
  await ctx.close();
}
// 3. Standortfreigabe erteilt / verweigert
for (const perm of [true, false]) {
  const { ctx, page } = await ctxFor({ geo: { latitude: 49.4772, longitude: 10.9886 }, perm });
  await prep(page, BASE + 'tesla/'); await form(page, { place: '' }); await run(page, () => page.click('#tGps'));
  const g = await page.evaluate(() => ({ head: document.querySelector('#sumHead')?.textContent, stat: document.querySelector('#status').textContent, place: document.querySelector('#place').value }));
  check(perm ? 'GPS erteilt: Ergebnis für aktuellen Standort, Startpunkt sichtbar' : 'GPS verweigert: verständlicher Hinweis, keine alten Ergebnisse', perm ? /Ergebnis für/.test(g.head) && !!g.place : /Keine aktuellen Ergebnisse/.test(g.head), `${g.place} · ${g.head}`);
  await ctx.close();
}
await browser.close();
fs.writeFileSync(OUT + 'tesla220.json', JSON.stringify(out, null, 1));
console.log(fail ? `\n${fail} FEHLER` : '\nALLE OK'); process.exit(fail ? 1 : 0);
