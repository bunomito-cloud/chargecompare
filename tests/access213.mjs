// 2.13 Abnahme Zugangsschutz: gegen den lokal laufenden Worker (wrangler dev, lokale D1) mit iPhone-Emulation.
// Aufruf: CC_ACCESS=http://127.0.0.1:8787 SETUP=<ADMIN_SETUP_CODE> node tests/access213.mjs [phase]
import { chromium, devices } from '/opt/node-tools/node_modules/playwright/index.mjs';
const BASE = (process.env.CC_ACCESS || 'http://127.0.0.1:8787').replace(/\/$/, '');
const SETUP = process.env.SETUP;
const PHASE = process.argv[2] || 'main';
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } : undefined;
const browser = await chromium.launch({ proxy });
const results = []; let fail = 0;
const check = (name, ok, info = '') => { results.push(`${ok ? 'OK  ' : 'FEHL'} ${name}${info ? ' – ' + info : ''}`); if (!ok) fail++; console.log(results.at(-1)); };
const ctxNew = () => browser.newContext({ ...devices['iPhone 13'], locale: 'de-DE', timezoneId: 'Europe/Berlin' });
const post = (page, u, body = {}, hdr = { 'X-CC': '1' }) => page.evaluate(async ([u, b, h]) => { const r = await fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json', ...h }, body: JSON.stringify(b) }); let j = {}; try { j = await r.json(); } catch { } return { status: r.status, j }; }, [u, body, hdr]);
const appReady = page => page.waitForFunction(() => window.CC, null, { timeout: 30000 }).then(() => true, () => false);
const st = {};
const fs = await import('node:fs');
const STATE = '/tmp/claude-0/s/469257935097/scratchpad/access213-state.json';

if (PHASE === 'main') {
  // 1 Zugriff ohne Anmeldung
  const anon = await ctxNew(), ap = await anon.newPage();
  await ap.goto(BASE + '/'); check('1 Ohne Anmeldung: App-Adresse führt zur Anmeldeseite', new URL(ap.url()).pathname === '/login' && await ap.locator('#c').count() === 1);
  for (const p of ['/js/app.js', '/js/core.js', '/index.html', '/sw.js', '/styles.css', '/api/me', '/api/admin/users']) {
    const r = await anon.request.get(BASE + p, { maxRedirects: 0 }); check(`1 Ohne Anmeldung gesperrt: ${p}`, r.status() === 401 || (r.status() === 302 && /\/login/.test(r.headers().location)), `HTTP ${r.status()}`);
  }
  const adm0 = await anon.request.get(BASE + '/admin', { maxRedirects: 0 }); check('9 Admin-Bereich ohne Anmeldung gesperrt', adm0.status() === 401 || (adm0.status() === 302 && /\/login/.test(adm0.headers().location)), `HTTP ${adm0.status()}`);
  const dat = await anon.request.get(BASE + '/data/contracts/catalog.json', { maxRedirects: 0 }); check('Offene Daten → GitHub Pages (öffentlich, unverändert)', dat.status() === 302 && dat.headers().location.startsWith('https://bunomito-cloud.github.io/chargecompare/data/'));
  // Admin-Einrichtung: falscher Code, richtiger Code, Wiederverwendung
  await ap.goto(BASE + '/admin/setup');
  const bad = await post(ap, '/api/admin/setup', { code: 'falsch-falsch-falsch-123' }); check('9 Admin-Einrichtung mit falschem Code abgelehnt', bad.status === 400);
  const csrf = await post(ap, '/api/admin/setup', { code: SETUP }, {}); check('9 POST ohne Schutzkopf (CSRF) abgelehnt', csrf.status === 403);
  const admin = await ctxNew(), adp = await admin.newPage(); await adp.goto(BASE + '/admin/setup');
  await adp.fill('#c', SETUP); await adp.click('#go'); await adp.waitForURL(BASE + '/admin');
  check('9 Admin-Einrichtung mit Einrichtungscode', await adp.locator('#add').count() === 1);
  const reuse = await post(ap, '/api/admin/setup', { code: SETUP }); check('9 Einrichtungscode nur einmal verwendbar', reuse.status === 400 && /bereits verwendet/.test(reuse.j.error), reuse.j.error);
  // Benutzer anlegen (über die Oberfläche)
  const mk = async (name, days = '') => { await adp.fill('#n', name); await adp.selectOption('#d', days); const prev = await adp.locator('#m code').textContent({ timeout: 500 }).catch(() => null); await adp.click('#add'); await adp.waitForFunction(p => document.querySelector('#m code') && document.querySelector('#m code').textContent !== p, prev); return adp.locator('#m code').textContent(); };
  const linkA = await mk('Anna'), linkB = await mk('Bernd', '30');
  check('Admin: Benutzer angelegt, Einladungslinks erzeugt', /\/i\/[A-Za-z0-9_-]{30,}$/.test(linkA) && /\/i\/[A-Za-z0-9_-]{30,}$/.test(linkB));
  await adp.waitForFunction(() => document.querySelectorAll('#list tr').length >= 3);
  const rows = await adp.locator('#list tr').allTextContents(); check('Admin: Übersicht zeigt Benutzer mit Status/Ablauf', rows.some(r => /Anna.*aktiv/.test(r)) && rows.some(r => /Bernd.*aktiv bis/.test(r)) && rows.some(r => /Einladung offen/.test(r)), rows.length + ' Zeilen');
  // 3 Unberechtigt: erfundene Einladung / falscher Code
  const fake = await post(ap, '/api/redeem', { token: 'A'.repeat(32) }); check('3 Erfundene Einladung abgelehnt', fake.status === 400, fake.j.error);
  await ap.goto(BASE + '/login'); await ap.fill('#c', 'ABCD2345'); await ap.click('#go'); await ap.waitForSelector('#m:not([hidden])');
  check('3 Falscher Gerätecode abgelehnt', /ungültig/.test(await ap.locator('#m').textContent()) && new URL(ap.url()).pathname === '/login');
  // 2 Berechtigter Benutzer: Einladung einlösen (Vorschau-Aufruf verbraucht nichts)
  const pre = await anon.request.get(linkA); check('Einladungslink: Aufruf allein (z. B. Linkvorschau) verbraucht nichts', pre.status() === 200 && /aktivieren/.test(await pre.text()));
  const a = await ctxNew(), apg = await a.newPage(); await apg.goto(linkA); await apg.click('#go');
  await apg.waitForURL(u => u.pathname === '/'); const ok = await appReady(apg);
  const meta = await apg.evaluate(() => ({ u: document.querySelector('meta[name=cc-user]')?.content, d: document.querySelector('meta[name=cc-data]')?.content, role: document.querySelector('meta[name=cc-role]')?.content }));
  check('2 Einladung eingelöst, App startet', ok && !!meta.u && meta.role === 'user', JSON.stringify({ ...meta, u: meta.u ? '[id]' : null }));
  const ck = (await a.cookies()).find(c => c.name === '__Host-cc_sess');
  check('2 Sitzungs-Cookie HttpOnly/Secure/SameSite, ca. 30 Tage', ck && ck.httpOnly && ck.secure && ck.sameSite === 'Lax' && Math.abs(ck.expires * 1000 - Date.now() - 30 * 864e5) < 3600e3);
  await apg.waitForTimeout(2500);
  const fetched = await apg.evaluate(() => performance.getEntriesByType('resource').map(e => e.name).filter(n => n.includes('bunomito-cloud.github.io')));
  check('11 Automatisch aktualisierte Daten werden von GitHub Pages geladen', fetched.some(n => n.endsWith('/data/contracts/catalog.json')) && fetched.some(n => n.includes('/data/research/tariffs.json')), fetched.length + ' Datenabrufe');
  const cat = await apg.evaluate(() => window.CC.catalog?.()?.providers?.length ?? null).catch(() => null);
  // 5 Weitergabe: normaler Link und bereits eingelöste Einladung
  const fw = await ctxNew(), fwp = await fw.newPage();
  await fwp.goto(BASE + '/'); check('4 Weitergabe des normalen App-Links: kein Zugang', new URL(fwp.url()).pathname === '/login');
  await fwp.goto(linkA); await fwp.click('#go'); await fwp.waitForSelector('#m:not([hidden])');
  check('5 Wiederverwendung der eingelösten Einladung abgelehnt', /bereits verwendet/.test(await fwp.locator('#m').textContent()));
  // Gerätecode (Home-Bildschirm-App: eigener Cookie-Speicher)
  await apg.evaluate(() => document.getElementById('dlgSettings').showModal());
  await apg.click('#devCodeBtn'); await apg.waitForSelector('#devCode:not([hidden])');
  const code = (await apg.locator('#devCode').textContent()).match(/Gerätecode: ([A-Z0-9-]+)/)[1];
  const a2 = await ctxNew(), a2p = await a2.newPage(); await a2p.goto(BASE + '/login'); await a2p.fill('#c', code.toLowerCase()); await a2p.click('#go');
  await a2p.waitForURL(u => u.pathname === '/'); check('2 Zweites Gerät per Gerätecode angemeldet', await appReady(a2p) && await a2p.evaluate(() => document.querySelector('meta[name=cc-user]').content) === meta.u);
  const r2 = await post(fwp, '/api/login', { code: code.replace('-', '') }); check('5 Gerätecode nur einmal verwendbar', r2.status === 400 && /bereits verwendet/.test(r2.j.error));
  // 8 Trennung der Profile: Bernd auf eigenem Gerät, Anna-Einstellung nicht sichtbar; Speicher je Benutzer getrennt
  await apg.evaluate(() => { localStorage.setItem(`cc2.u.${document.querySelector('meta[name=cc-user]').content}.settings`, JSON.stringify({ ...JSON.parse(localStorage.getItem(`cc2.u.${document.querySelector('meta[name=cc-user]').content}.settings`) || '{}'), testMarker: 'anna' })); });
  const b = await ctxNew(), bp = await b.newPage(); await bp.goto(linkB); await bp.click('#go'); await bp.waitForTimeout(1500); if (new URL(bp.url()).pathname !== '/') console.log('B:', await bp.locator('#m').textContent()); await bp.waitForURL(u => u.pathname === '/'); await appReady(bp);
  const bMeta = await bp.evaluate(() => document.querySelector('meta[name=cc-user]').content);
  const keysA = await apg.evaluate(() => Object.keys(localStorage)), keysB = await bp.evaluate(() => Object.keys(localStorage));
  check('8 Profile getrennt: unterschiedliche Benutzer-IDs, Speicher je Benutzer', bMeta !== meta.u && keysA.every(k => k.startsWith(`cc2.u.${meta.u}.`) || !k.startsWith('cc2.')) && keysB.every(k => k.startsWith(`cc2.u.${bMeta}.`) || !k.startsWith('cc2.')), `A:${keysA.length} B:${keysB.length} Schlüssel`);
  // gleiches Gerät, Benutzerwechsel: Bernd meldet sich im Kontext von Anna an (nach Abmelden)
  await apg.evaluate(async () => { await fetch('/api/logout', { method: 'POST', headers: { 'X-CC': '1' } }); });
  const r3 = await apg.evaluate(async () => (await fetch('/api/me')).status); check('Abmelden beendet Sitzung serverseitig', r3 === 401);
  // Admin-Schutz gegenüber normalem Benutzer
  const bAdm = await bp.evaluate(async () => (await fetch('/admin', { headers: { Accept: 'text/html' } })).status); check('9 Normaler Benutzer: /admin gesperrt', bAdm === 403, 'HTTP ' + bAdm);
  const bApi = await post(bp, '/api/admin/users', { name: 'Eindringling' }); check('9 Normaler Benutzer: Admin-API gesperrt', bApi.status === 403);
  const bList = await bp.evaluate(async () => (await fetch('/api/admin/users', { headers: { 'X-CC': '1' } })).status); check('9 Normaler Benutzer: Benutzerliste nicht abrufbar', bList === 403);
  // Service Worker für Offline-Test: Bernds App einmal neu laden, damit der SW steuert und die Hülle im Cache liegt
  await bp.reload(); await appReady(bp); await bp.waitForFunction(async () => (await caches.keys()).length > 0 && navigator.serviceWorker.controller, null, { timeout: 20000 }).catch(() => { });
  const cachedB = await bp.evaluate(async () => { let n = 0; for (const k of await caches.keys()) n += (await (await caches.open(k)).keys()).length; return n; });
  check('Offline-Cache der App-Hülle angelegt (Service Worker)', cachedB >= 10, cachedB + ' Einträge');
  await b.setOffline(true); await bp.reload().catch(() => { }); check('Offline (vor Entzug): App öffnet aus dem Gerätespeicher', await appReady(bp)); await b.setOffline(false);
  // 6 Sperrung eines angemeldeten Benutzers (Bernd)
  await adp.reload(); await adp.waitForSelector('#list tr');
  adp.once('dialog', d => d.accept());
  await adp.locator('#list tr', { hasText: 'Bernd' }).getByRole('button', { name: 'Sperren' }).click(); await adp.waitForFunction(() => [...document.querySelectorAll('#list tr')].some(t => /Bernd.*gesperrt/.test(t.textContent)));
  const me = await bp.evaluate(async () => (await fetch('/api/me')).status); check('6 Gesperrt: laufende Sitzung sofort ungültig (API)', me === 401);
  await bp.reload(); check('6 Gesperrt: App führt zur Anmeldeseite', new URL(bp.url()).pathname === '/login');
  const left = await bp.evaluate(async () => { let n = 0; for (const k of await caches.keys()) n += (await (await caches.open(k)).keys()).length; return n; });
  check('12 Offline-Cache nach Entzug gelöscht', left === 0, left + ' Einträge');
  await b.setOffline(true); await bp.goto(BASE + '/').catch(() => { }); const offOpen = await bp.waitForFunction(() => window.CC, null, { timeout: 4000 }).then(() => true, () => false);
  check('12 Nach Entzug: App offline nicht mehr zu öffnen', !offOpen); await b.setOffline(false);
  const bInv = await post(fwp, '/api/redeem', { token: linkB.split('/i/')[1] }); check('6 Gesperrter Benutzer: alte Einladung ungültig', bInv.status === 400);
  // 7 Wiederfreischaltung: neue Einladung nötig (Sitzungen wurden beendet)
  await adp.locator('#list tr', { hasText: 'Bernd' }).getByRole('button', { name: 'Freischalten' }).click(); await adp.waitForFunction(() => [...document.querySelectorAll('#list tr')].some(t => /Bernd.*aktiv/.test(t.textContent)));
  const prevB = await adp.locator('#m code').textContent({ timeout: 500 }).catch(() => null); await adp.locator('#list tr', { hasText: 'Bernd' }).getByRole('button', { name: 'Einladung' }).click(); await adp.waitForFunction(p => document.querySelector('#m code')?.textContent !== p, prevB);
  const linkB2 = await adp.locator('#m code').textContent();
  await bp.goto(linkB2); await bp.click('#go'); await bp.waitForURL(u => u.pathname === '/');
  const back = await appReady(bp) && await bp.evaluate(() => document.querySelector('meta[name=cc-user]').content) === bMeta;
  const kept = await bp.evaluate(id => Object.keys(localStorage).filter(k => k.startsWith(`cc2.u.${id}.`)).length, bMeta);
  check('7 Wiederfreischaltung: neue Einladung, gleiche Benutzerkennung, lokale Daten erhalten', back && kept > 0, kept + ' lokale Einträge');
  // dauerhaft entziehen
  adp.once('dialog', d => d.accept());
  await adp.locator('#list tr', { hasText: 'Bernd' }).getByRole('button', { name: 'Entziehen' }).click(); await adp.waitForFunction(() => [...document.querySelectorAll('#list tr')].some(t => /Bernd.*entzogen/.test(t.textContent)));
  check('Dauerhaft entzogen: Sitzung ungültig', await bp.evaluate(async () => (await fetch('/api/me')).status) === 401);
  // 13 Einstellungen bleiben bei Update erhalten (Neuladen/SW-Wechsel ändert localStorage nicht)
  const a3 = a2p; await a3.evaluate(id => localStorage.setItem(`cc2.u.${id}.settings`, JSON.stringify({ ...JSON.parse(localStorage.getItem(`cc2.u.${id}.settings`) || '{}'), testMarker: 'bleibt' })), meta.u);
  await a3.reload(); await appReady(a3);
  check('13 Einstellungen nach Neuladen/Update erhalten', await a3.evaluate(id => JSON.parse(localStorage.getItem(`cc2.u.${id}.settings`)).testMarker, meta.u) === 'bleibt');
  // Anmeldeversuche begrenzt
  let last = 0; for (let i = 0; i < 12; i++) last = (await post(fwp, '/api/login', { code: 'ZZZZ' + i.toString().padStart(4, '2') })).status;
  check('Anmeldeversuche begrenzt (10 je 15 min und Anschluss)', last === 429);
  // Zustand für Ausfall-Phase sichern (Anna, angemeldet, mit Cache)
  await a3.waitForFunction(async () => (await caches.keys()).length > 0, null, { timeout: 15000 }).catch(() => { });
  await a2.storageState({ path: STATE });
  // 14 Gültigkeitsende: befristeter Benutzer (Ablauf in der Vergangenheit simuliert über Admin-API nicht möglich → Kurzbefristung geprüft im Unit-Test)
  await browser.close();
} else {
  // Ausfall-Phase: Worker gestoppt (Verbindungsfehler) bzw. Ersatzserver mit 503/429 (Tageslimit) – App aus dem Gerätespeicher?
  const ctx = await browser.newContext({ ...devices['iPhone 13'], locale: 'de-DE', storageState: STATE });
  const p = await ctx.newPage();
  // storageState enthält keine Caches/SW – deshalb in derselben Phase zuerst online laden, dann Ausfall erzeugen lassen
  await p.goto(BASE + '/'); const ok1 = await appReady(p);
  await p.reload(); await appReady(p);
  await p.waitForFunction(async () => (await caches.keys()).length > 0 && navigator.serviceWorker.controller, null, { timeout: 20000 }).catch(() => { });
  check('Vorbereitung Ausfall: angemeldet, Cache vorhanden', ok1);
  console.log('READY'); // Testtreiber stoppt jetzt den Worker
  await new Promise(r => process.stdin.once('data', r));
  await p.reload().catch(() => { }); const ok2 = await appReady(p);
  check(`Server nicht erreichbar/Fehler (${process.argv[3] || ''}): App öffnet aus dem Gerätespeicher`, ok2);
  const dataOk = await p.evaluate(async () => (await fetch(document.querySelector('meta[name=cc-data]')?.content + '/data/contracts/catalog.json', { cache: 'no-store' })).ok).catch(() => false);
  check('Offene Daten weiter von GitHub Pages abrufbar', dataOk);
  await browser.close();
}
console.log(fail ? `\n${fail} FEHLER` : '\nALLE OK');
process.exit(fail ? 1 : 0);
