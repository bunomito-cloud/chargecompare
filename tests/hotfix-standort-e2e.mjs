// HOTFIX Standort mobil – Regression (Emulation, iPhone-Profil und Tesla-Modus der isolierten Testversion bzw. der lokalen App):
// ausgewählter Ort und GPS-Standort bleiben erhalten (auch bei nachlaufenden iOS-typischen Ereignissen), Suche/Route verwenden den gewählten Ort.
// Aufruf: B=<Basis-URL des Verzeichnisses mit index.html und tesla/index.html> node tests/hotfix-standort-e2e.mjs
import { chromium, devices } from '/opt/node-tools/node_modules/playwright/index.mjs';
import fs from 'node:fs';
const B = process.env.B || 'http://127.0.0.1:8771/techtest-0000000000/';
const OUT = new URL('./artifacts/', import.meta.url).pathname; fs.mkdirSync(OUT, { recursive: true });
const res = [], ok = (n, c, d = '') => { res.push({ n, ok: !!c, d }); console.log(c ? 'OK  ' : 'FEHL', n, d); };
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } : undefined;
const b = await chromium.launch({ proxy }); const errs = [];
const GEO = ({ failFirst = null, denied = false } = {}) => `(() => { window.__geo = []; navigator.geolocation.getCurrentPosition = (ok, err, o) => { window.__geo.push(!!o.enableHighAccuracy); const n = window.__geo.length; if (${denied} && !/standort\\.html/.test(location.pathname)) return err({ code: 1 }); if (${JSON.stringify(failFirst)} && n === 1) return err({ code: ${failFirst || 0} }); ok({ coords: { latitude: 49.4521, longitude: 11.0767, accuracy: 25 }, timestamp: Date.now() }); }; })();`;
async function open(url, dev, geoOpts) {
  const ctx = await b.newContext({ ...dev, locale: 'de-DE', timezoneId: 'Europe/Berlin', permissions: ['geolocation'], geolocation: { latitude: 49.4521, longitude: 11.0767 } }), p = await ctx.newPage(); p.ctx = ctx; p.nom = 0;
  p.on('pageerror', e => errs.push(e.message)); p.on('request', r => { if (/nominatim|photon/.test(r.url())) p.nom++; });
  await p.addInitScript(GEO(geoOpts)); await p.goto(url); await p.waitForFunction(() => window.CC);
  await p.evaluate(() => { const s = window.CC.settings(); s.ocmKey = 'proxy-injected'; for (const k of Object.keys(localStorage).filter(k => /\.settings$/.test(k))) localStorage.setItem(k, JSON.stringify(s)); localStorage.setItem(Object.keys(localStorage).find(k => /\.settings$/.test(k)) || 'cc4t.settings', JSON.stringify(s)); });
  await p.goto(url); await p.waitForFunction(() => !document.querySelector('#go').disabled, null, { timeout: 120000 }); return p;
}
const done = p => p.waitForFunction(() => !document.querySelector('#go').disabled, null, { timeout: 240000 });
const submit = async p => { const r0 = await p.evaluate(() => window.CC.runs); await p.evaluate(() => { const f = document.querySelector('#search'), m = document.querySelector('#miss'); f.requestSubmit(); if (m && !m.hidden) f.requestSubmit(); }); await p.waitForFunction(n => window.CC.runs > n && !document.querySelector('#go').disabled, r0, { timeout: 240000 }); await p.waitForTimeout(400); };
const where = p => p.evaluate(() => { const w = window.CC.state()?.where; return w ? { short: w.short, lat: +w.lat.toFixed(2), gps: !!w.gps } : null; });
async function pick(p, sel, typed, expectStart) {
  await p.tap(sel); await p.fill(sel, ''); await p.keyboard.type(typed, { delay: 70 }); const li = `${sel} + ul.acList li`; await p.waitForFunction(([s, q]) => { const e = document.querySelector(s + ' + ul.acList li'); return e && e.textContent.toLowerCase().startsWith(q.toLowerCase()); }, [sel, typed], { timeout: 30000 }); // erst tippen, wenn die Vorschläge zur Eingabe passen (nicht die der vorigen)
  const text = await p.$eval(li, e => e.textContent); const bb = await (await p.$(li)).boundingBox(); await p.tap(li); return { text, bb };
}
// iPhone: Standortseite öffnet sich, antippen, zurück mit Standort. Tesla: der Browser fragt in derselben Seite wirklich neu.
async function viaPage(p, tap, page) {
  if (!page) { const n = await p.evaluate(() => window.__geo.length); await tap(); await p.waitForTimeout(800); return (await p.evaluate(() => window.__geo.length)) === n + 1; }
  await tap(); await p.waitForURL(/standort\.html/, { timeout: 15000 }); await p.click('#ask'); return p.waitForFunction(() => window.CC?.gps?.() && !/standort\.html/.test(location.pathname), null, { timeout: 30000 }).then(() => true, () => false);
}
for (const [name, base, dev] of [['iPhone', B, devices['iPhone 13']], ['Tesla-Modus', B + 'tesla/', { viewport: { width: 1280, height: 800 }, hasTouch: true }]]) {
  // ---- 1 Auswahl bleibt trotz nachlaufender Ereignisse; Geister-Klick löst keinen Standort aus; Suche nutzt den gewählten Ort
  let p = await open(base, dev); const g0 = await p.evaluate(() => window.__geo.length);
  const { text, bb } = await pick(p, '#place', 'Bamb');
  await p.evaluate(() => { const e = document.querySelector('#place'); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); });   // iOS: Abschluss der Texteingabe ohne Textänderung
  await p.mouse.click(bb.x + 20, bb.y + bb.height / 2).catch(() => { });                                              // Geister-Klick auf das, was unter der Liste liegt
  await p.evaluate(() => { const e = document.querySelector('#place'); e.value = 'Bamb'; e.dispatchEvent(new Event('input', { bubbles: true })); }); // iOS: Autokorrektur schreibt den getippten Text zurück
  const vals = []; for (const ms of [30, 300, 900, 2500]) { await p.waitForTimeout(ms); vals.push(await p.$eval('#place', e => e.value)); }
  ok(`[${name}] Autovervollständigung: gewählter Ort bleibt im Feld (auch nach nachlaufendem Eingabe-/Autokorrektur-Ereignis)`, vals.every(v => v === text) , JSON.stringify(vals));
  ok(`[${name}] Geister-Klick nach der Auswahl löst keine Standortabfrage aus`, (await p.evaluate(() => window.__geo.length)) === g0, `Abfragen: ${await p.evaluate(() => window.__geo.length)}`);
  await submit(p); const w1 = await where(p);
  ok(`[${name}] Suche verwendet den gewählten Ort (Bamberg), ohne erneute Geocodierung`, w1 && /Bamberg/.test(w1.short) && Math.abs(w1.lat - 49.9) < .1 && p.nom === 0, JSON.stringify({ w1, geocodierungen: p.nom }));
  ok(`[${name}] Eigene Eingabe nach der Auswahl wird weiterhin übernommen (kein Festhalten)`, await (async () => { await p.fill('#place', 'Fürth'); await p.waitForTimeout(900); return (await p.$eval('#place', e => e.value)) === 'Fürth' && !(await p.$eval('#place', e => e.dataset.ac)); })());
  // ---- 2 Neuladen (z. B. Rückkehr aus den iPhone-Einstellungen): Auswahl bleibt, kein Rücksprung, keine Geocodierung
  await p.fill('#place', ''); await pick(p, '#place', 'Bamb'); await p.waitForTimeout(600); await p.reload(); await p.waitForFunction(() => !document.querySelector('#go').disabled, null, { timeout: 120000 });
  const afterReload = await p.$eval('#place', e => ({ v: e.value, ac: !!e.dataset.ac })); await submit(p); const w2 = await where(p);
  ok(`[${name}] Nach Neuladen derselben Sitzung bleibt der gewählte Ort erhalten und wird verwendet`, afterReload.v === text && afterReload.ac && w2 && /Bamberg/.test(w2.short) && p.nom === 0, JSON.stringify({ afterReload, w2 }));
  await p.ctx.close();
  // ---- 3 GPS: erste (genaue) Ortung läuft in die Zeitüberschreitung → Nachfassen mit Netzwerkortung; Feld bleibt, Suche verwendet den Standort
  p = await open(base, dev, { failFirst: 3 });
  await p.tap(name === 'iPhone' ? '#gpsBtn' : '#tGps'); await p.waitForFunction(() => window.__geo.length >= 2, null, { timeout: 30000 }); await p.waitForFunction(() => !document.querySelector('#go').disabled, null, { timeout: 240000 }); await p.waitForTimeout(1800);
  const gv = []; for (const ms of [0, 1200, 2500]) { await p.waitForTimeout(ms); gv.push(await p.$eval('#place', e => e.value)); }
  const w3 = await where(p), calls = await p.evaluate(() => window.__geo);
  ok(`[${name}] GPS: Zeitüberschreitung der genauen Ortung → zweiter Versuch (Netzwerkortung) statt Fehlschlag`, JSON.stringify(calls) === '[true,false]', JSON.stringify(calls));
  ok(`[${name}] GPS: Standort bleibt im Feld übernommen und die Suche verwendet ihn`, gv.every(v => v === 'Aktueller Standort') && w3?.gps === true && Math.abs(w3.lat - 49.45) < .05, JSON.stringify({ gv, w3 }));
  await p.reload(); await p.waitForFunction(() => !document.querySelector('#go').disabled, null, { timeout: 120000 });
  ok(`[${name}] GPS: nach Neuladen bleibt „Aktueller Standort“ im Feld (wird beim Suchen neu bestimmt)`, (await p.$eval('#place', e => e.value)) === 'Aktueller Standort');
  await p.ctx.close();
  // ---- 4 GPS verweigert: kein Wiederholen, verständliche Meldung, Feld bleibt unberührt
  p = await open(base, dev, { denied: true }); await p.fill('#place', 'Bamberg'); if (name === 'iPhone') await p.tap('#gpsBtn'); else await p.tap('#tGps'); await p.waitForTimeout(1500);
  ok(`[${name}] GPS verweigert: genau ein Versuch, Meldung sichtbar`, (await p.evaluate(() => window.__geo.length)) === 1 && /Standort/i.test(await p.$eval('#status', e => e.textContent).catch(() => '')), await p.$eval('#status', e => e.textContent).catch(() => ''));
  // 3.7.3: WebKit lehnt danach in derselben Seite ohne Nachfrage ab – erneutes Antippen führt zur Standortseite, dort liefert ein Antippen den Standort zurück
  const again = await viaPage(p, () => p.tap(name === 'iPhone' ? '#gpsBtn' : '#tGps'), name === 'iPhone');
  ok(`[${name}] Nach Ablehnung: erneutes Antippen ${name === 'iPhone' ? 'liefert über die Standortseite den Standort' : 'fragt in derselben Seite neu'}`, again);
  await p.ctx.close();
}
// ---- 4b (3.4.1) Festes Farbschema: html[data-theme] durfte „Mein Standort“, „Teilen“ und den Wiederholen-Knopf nicht mehr schlucken
if (process.env.CK !== '-') for (const [name, u, theme, dev] of [['iPhone, dunkel', 'cockpit/', 'dark', devices['iPhone 13']], ['iPhone, hell', 'cockpit/', 'light', devices['iPhone 13']], ['Tesla', 'cockpit/?ui=tesla', null, { viewport: { width: 1280, height: 800 }, hasTouch: true }]]) {
  const p = await open(B + u, dev, { denied: true }); await p.evaluate(t => { if (t) localStorage.setItem('ccx.theme', t); }, theme); await p.reload(); await p.waitForFunction(() => !document.querySelector('#go').disabled && document.querySelector('[data-hello=gps]'), null, { timeout: 120000 });
  await p.evaluate(() => document.querySelector('[data-hello=gps]').click()); const btn = await p.waitForSelector('[data-geo]', { timeout: 8000, state: 'attached' }).then(() => true, () => false), one = await p.evaluate(() => window.__geo.length);
  const got = btn && await viaPage(p, () => p.evaluate(() => document.querySelector('[data-geo]').click()), name !== 'Tesla');
  ok(`[Cockpit ${name}] „Mein Standort“ fragt ab, nach Ablehnung liefert „Standort erneut abfragen“ den Standort`, btn && one === 1 && got, JSON.stringify({ btn, one, got })); await p.ctx.close();
}
// ---- 4c (3.4.2) Dauerhafte Ablehnung: Safari → neu laden und automatisch abfragen (Eingaben bleiben); Home-Bildschirm-App → Weg nach Safari
if (process.env.CK !== '-') for (const home of [false, true]) {
  const p = await open(B + 'cockpit/', devices['iPhone 13'], {}); await p.addInitScript(h => { if (h) Object.defineProperty(Navigator.prototype, 'standalone', { value: true, configurable: true }); if (!localStorage.getItem('geoOk')) navigator.geolocation.getCurrentPosition = (ok, err) => err({ code: 1 }); }, home); await p.reload(); await p.waitForFunction(() => !document.querySelector('#go').disabled && document.querySelector('.ccx-nav'), null, { timeout: 120000 });
  await p.evaluate(() => { document.querySelector('#search .seg button[data-mode=route]').click(); const e = document.querySelector('#to'); e.value = 'Kassel'; e.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#gpsFrom').click(); }); await p.waitForSelector(home ? '[data-geo-force]' : '[data-geo]', { state: 'attached', timeout: 8000 });
  const there = await p.waitForSelector(home ? '[data-geo-safari]' : '[data-geo]', { state: 'attached', timeout: 8000 }).then(() => true, () => false), msg = await p.$eval('.ccx-msg', e => e.textContent).catch(() => '');
  if (home) ok('[Home-Bildschirm-App] Ablehnung: Meldung nennt die eigene Freigabe des Symbols und die Kartenwahl, Knopf „In Safari öffnen“', there && /unabhängig von Safari/.test(msg) && /auf der Karte wählen/.test(msg) && !/Ortungsdienste/.test(msg), msg.slice(0, 90));
  else { await p.evaluate(() => localStorage.setItem('geoOk', '1')); const got = await viaPage(p, () => p.evaluate(() => document.querySelector('[data-geo]').click()), true); ok('[Safari] Ablehnung: Standortseite liefert den Start, Strecke und Ziel bleiben erhalten', there && got && (await p.$eval('#from', e => e.value)).includes('Standort') && (await p.$eval('#to', e => e.value)) === 'Kassel'); }
  await p.ctx.close();
}
// ---- 5 Strecke: Start/Ziel per Auswahl, nach Neuladen erhalten
{
  const p = await open(B, devices['iPhone 13']); await p.evaluate(() => document.querySelector('#search .seg button[data-mode=route]').click());
  const a = await pick(p, '#from', 'Fürt'), z = await pick(p, '#to', 'Erlan'); await p.waitForTimeout(500); await p.reload(); await p.waitForFunction(() => !document.querySelector('#go').disabled, null, { timeout: 120000 });
  const st = await p.evaluate(() => ({ from: document.querySelector('#from').value, to: document.querySelector('#to').value, ac: [!!document.querySelector('#from').dataset.ac, !!document.querySelector('#to').dataset.ac], route: !document.querySelector('.mode-route').hidden }));
  ok('[iPhone] Strecke: gewählter Start und Ziel bleiben nach Neuladen erhalten (Modus Strecke, Auswahldaten vorhanden)', st.from === a.text && st.to === z.text && st.ac[0] && st.ac[1] && st.route, JSON.stringify(st));
  await submit(p); const rw = await p.evaluate(() => window.CC.state()?.pts?.map(x => x.short)); ok('[iPhone] Strecke berechnet mit den gewählten Orten, ohne Geocodierung', rw?.length >= 2 && /Fürth/.test(rw[0]) && /Erlangen/.test(rw.at(-1)) && p.nom === 0, JSON.stringify({ rw, nom: p.nom }));
  await p.ctx.close();
}
ok('keine Skriptfehler', !errs.length, errs.slice(0, 2).join('|'));
fs.writeFileSync(OUT + 'hotfix-standort-e2e.json', JSON.stringify({ at: new Date().toISOString(), base: B, res }, null, 1));
console.log(res.every(x => x.ok) ? 'ALLE OK' : 'FEHLER: ' + res.filter(x => !x.ok).map(x => x.n).join('; ')); await b.close(); process.exit(res.every(x => x.ok) ? 0 : 1);
