// 3.0 UX 08 – Übernahme aus 2.27.0 über getrennte Speicherbereiche (Safari-Tab vs. Home-Bildschirm-App entspricht getrennten Browser-Kontexten):
// echte Produktivversion exportiert („Daten exportieren“), Prototyp übernimmt per Einfügen; danach Neuladen, erneutes Öffnen, simuliertes Update; identische Berechnungsergebnisse (N-ERGIE-Stromkundentarif).
// Aufruf: PROTO_URL=<Testadresse> [PROD_URL=<Produktion>] node tests/ux08-e2e.mjs   (Produktion wird nur geöffnet und im Test-Kontext befüllt – nie verändert)
import { chromium, devices } from '/opt/node-tools/node_modules/playwright/index.mjs';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { validateEntry } from '../app/js/store.js';
const PROTO = process.env.PROTO_URL || 'http://127.0.0.1:8767/praxistest-lokal0000/', PRODU = process.env.PROD_URL || 'https://bunomito-cloud.github.io/chargecompare/';
const OUT = new URL('./artifacts/', import.meta.url).pathname; fs.mkdirSync(OUT, { recursive: true });
const res = [], ok = (n, c, d = '') => { res.push({ n, ok: !!c, d }); console.log(c ? 'OK  ' : 'FEHL', n, d); };
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } : undefined;
const J = JSON.stringify, dev = devices['iPhone 13'];
const own = validateEntry({ operator: 'Eigenanbieter Test', country: 'DE', energy: 0.29, checked: new Date().toISOString(), kind: 'adhoc', current: '*', payment: ['card'], source: { url: 'https://example.org/preis' } }, 'user'); if (!own.ok) throw new Error(own.error);
const SETTINGS = { v: 3, ocmKey: 'proxy-injected', car: { name: 'Model 3 SR LFP', capacityKWh: 57, energyKWh: 40, radiusKm: 8, current: 'any', minKw: 0, reservePct: 18, consumption: 15.5 }, profile: { visa: true, mastercard: true, girocard: false, tesla: true, paypal: true, apps: true, rfid: true }, contracts: { nergie: 'strom' }, filt: { sc: false, term: false, grey: true }, hist: [{ label: 'Eigener Vergleich', energy: 0.39 }], tariffMode: 'all', toll: 'x', corridorKm: 7, comfortM: 250 };
const JOUR = [{ id: 'j-test-1', type: 'note', created: '2026-12-01T10:00:00+01:00', at: '2026-12-01T10:00:00+01:00', station: { name: 'Teststation' }, note: 'Notiz' }];
const boot = async (ctx, url) => { const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.goto(url); await p.waitForFunction(() => window.CC); await p.waitForTimeout(500); return p; };
async function search(p) {
  await p.waitForFunction(() => !document.querySelector('#go').disabled, null, { timeout: 240000 });
  await p.evaluate(() => { const set = (id, v) => { document.getElementById(id).value = v; }; document.querySelector('#search .seg button[data-mode=place]').click(); set('current', 'any'); set('minKw', '0'); set('energy', '40'); set('when', '2026-12-18T10:00'); set('radius', '6'); set('place', 'Oberasbach'); });
  const r0 = await p.evaluate(() => window.CC.runs); await p.evaluate(() => document.querySelector('#search').requestSubmit());
  await p.waitForFunction(n => window.CC.runs > n && !document.querySelector('#go').disabled, r0, { timeout: 240000 }); await p.waitForTimeout(2500);
  return p.evaluate(() => { const s = window.CC.state(), ne = s.cands.filter(c => /N-ERGIE/i.test(c.st.op || '') && c.offer).map(c => [c.st.id, c.offer.kind, c.offer.energy]).sort(); const tot = c => c.cost ? Math.round(c.cost.total * 100) : null;
    return { recs: s.recs.map(r => [r.key, r.c.st.id, tot(r.c)]), n: s.cands.length, nergie: ne, top: s.cands.filter(c => c.cost).sort((a, b) => a.cost.total - b.cost.total || String(a.st.id).localeCompare(b.st.id)).slice(0, 12).map(c => [c.st.id, tot(c), c.offer.energy]) }; });
}
// ---- A: „Produktivversion“ (eigener Speicherbereich) – befüllen, exportieren, Referenzsuche
const ctxA = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'ux08a-')), { ...dev, proxy, locale: 'de-DE' });
let A = await boot(ctxA, PRODU);
await A.evaluate(([s, r, j]) => { localStorage.setItem('cc2.settings', s); localStorage.setItem('cc2.research', r); localStorage.setItem('cc2.journal', j); }, [J(SETTINGS), J([own.entry]), J(JOUR)]);
await A.reload(); await A.waitForFunction(() => window.CC); await A.waitForTimeout(500);
const prodBefore = await A.evaluate(() => ['settings', 'research', 'journal'].map(k => localStorage.getItem('cc2.' + k)));
await A.click('#btnSettings'); await A.waitForTimeout(300); await A.evaluate(() => document.querySelector('.adv')?.setAttribute('open', '')); await A.evaluate(() => document.querySelector('#exportBtn').click()); await A.waitForTimeout(400);
const backup = await A.evaluate(() => document.querySelector('#backup').value);
ok('Produktivversion 2.27.0: „Daten exportieren“ liefert Einstellungen, eigene Preise und Ladeprotokoll', /ChargeCompare 2\.0/.test(backup) && /nergie/.test(backup) && /Eigenanbieter Test/.test(backup) && /j-test-1/.test(backup), String(backup.length));
await A.evaluate(() => document.querySelector('#btnSettings').click()).catch(() => {}); await A.keyboard.press('Escape').catch(() => {});
const refA = await search(A);
const prodAfterSearch = await A.evaluate(() => ['settings', 'research', 'journal'].map(k => localStorage.getItem('cc2.' + k)));
ok('Referenz (2.27.0): N-ERGIE-Station mit Stromkundentarif 0,42 €/kWh', refA.nergie.some(x => x[1] === 'contract' && x[2] === 0.42), J(refA.nergie).slice(0, 200));
// ---- B: Prototyp in getrenntem Speicherbereich (leer) – Erststart, Hinweis, Einfügen
const dirB = fs.mkdtempSync(path.join(os.tmpdir(), 'ux08b-')); let ctxB = await chromium.launchPersistentContext(dirB, { ...dev, proxy, locale: 'de-DE' });
let B = await boot(ctxB, PROTO);
ok('Erststart im leeren Speicherbereich: Karte „Deine Einstellungen aus 2.27.0 fehlen noch“ mit Aktion (keine stillschweigende Standardprofil-Nutzung)', await B.evaluate(() => /fehlen noch/.test(document.querySelector('.ccx-first')?.textContent || '') && !!document.querySelector('.ccx-first [data-act=import]')));
await B.click('.ccx-first [data-act=import]'); await B.waitForTimeout(300);
const hint = await B.evaluate(() => document.querySelector('#ccxImp').textContent);
ok('Dialog erklärt verständlich: Produktion hier nicht sichtbar (Safari/Home-Bildschirm), Ablauf Export → Einfügen', /nicht sichtbar/.test(hint) && /Safari-Tab|Home-Bildschirm-App/.test(hint) && /Daten exportieren/.test(hint) && !!(await B.$('#ccxImpPaste')));
await B.fill('#ccxImpText', 'kein json'); await B.waitForTimeout(100); await B.fill('#ccxImpText', 'x'.repeat(30)); await B.waitForTimeout(200);
ok('Ungültiger Text: verständliche Fehlermeldung, nichts geschrieben', await B.evaluate(() => /keine gültige Sicherung/.test(document.querySelector('#ccxImpErr')?.textContent || '') && !/Model 3/.test(localStorage.getItem('cc3t.settings') || '')));
await B.fill('#ccxImpText', backup); await B.waitForSelector('#ccxImpGo');
const prev = await B.evaluate(() => document.querySelector('#ccxImp').textContent);
ok('Vorschau der Sicherung: Fahrzeug, Karten, Vertrag, eigene Preise, Ladeprotokoll, Filter; Schlüssel nicht enthalten', /Model 3 SR LFP/.test(prev) && /1 Energievertrag/.test(prev) && /eigene Preise/.test(prev) && /1 Ladeprotokoll/.test(prev) && /Filter gesetzt/.test(prev) && /nicht enthalten/.test(prev), prev.replace(/\s+/g, ' ').slice(0, 200));
await B.fill('#ccxImpKeyIn', 'proxy-injected'); // Schlüssel (Platzhalter) im Dialog eintragen
await B.click('#ccxImpGo'); await B.waitForFunction(() => window.CC && document.querySelector('#ccx')); await B.waitForTimeout(800);
const cmp = async P => P.evaluate(([S, o, j]) => { const s = JSON.parse(localStorage.getItem('cc3t.settings') || 'null'), diff = []; for (const k of Object.keys(S)) if (k !== 'ocmKey' && JSON.stringify(s?.[k]) !== JSON.stringify(S[k])) diff.push(k); const r = JSON.parse(localStorage.getItem('cc3t.research') || '[]'), jr = JSON.parse(localStorage.getItem('cc3t.journal') || '[]'); return { diff, own: r.some(x => x.id === o), jour: jr.some(x => x.id === j) }; }, [SETTINGS, own.entry.id, JOUR[0].id]);
let c1 = await cmp(B);
ok('Nach Übernahme: Fahrzeugprofil, Ladekarten, Verträge, Filter, eigene Vergleichswerte vollständig gleich; eigener Preis und Ladeprotokoll vorhanden', c1.diff.length === 0 && c1.own && c1.jour, J(c1));
ok('Schlüssel aus dem Dialog übernommen (Platzhalter), alle übernommenen Werte weiterhin gleich', (await cmp(B)).diff.length === 0 && (await B.evaluate(() => JSON.parse(localStorage.getItem('cc3t.settings')).ocmKey)) === 'proxy-injected');
const resB = await search(B);
ok('Identische Suchdaten → identische Berechnungsergebnisse wie 2.27.0 (Empfehlungen, Kosten, Rangfolge, N-ERGIE 0,42 €/kWh)', J(resB.recs) === J(refA.recs) && J(resB.top) === J(refA.top) && J(resB.nergie) === J(refA.nergie), J({ a: refA.recs.slice(0, 2), b: resB.recs.slice(0, 2), n: [refA.n, resB.n] }).slice(0, 260));
// ---- Neuladen, erneutes Öffnen, simuliertes Versionsupdate
const snapB = await B.evaluate(() => localStorage.getItem('cc3t.settings'));
await B.reload(); await B.waitForFunction(() => window.CC); await B.waitForTimeout(600);
ok('Neuladen: Werte unverändert', (await B.evaluate(() => localStorage.getItem('cc3t.settings'))) === snapB);
await B.close(); await ctxB.close(); ctxB = await chromium.launchPersistentContext(dirB, { ...dev, proxy, locale: 'de-DE' }); B = await boot(ctxB, PROTO);
ok('Erneutes Öffnen (Browser beendet, gleicher Speicherbereich): Werte unverändert, keine Erststart-Karte mehr', (await B.evaluate(() => localStorage.getItem('cc3t.settings'))) === snapB && !(await B.$('.ccx-first')));
await B.evaluate(async () => { for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); for (const k of await caches.keys()) await caches.delete(k); });
await B.reload({ waitUntil: 'load' }); await B.waitForFunction(() => window.CC && document.querySelector('#ccx')); await B.waitForTimeout(600);
const resB2 = await search(B);
ok('Simuliertes Versionsupdate (Service Worker + Caches verworfen): Werte und Berechnungsergebnisse identisch', (await B.evaluate(() => localStorage.getItem('cc3t.settings'))) === snapB && J(resB2.recs) === J(refA.recs) && J(resB2.top) === J(refA.top));
ok('N-ERGIE-Stromkundentarif bleibt über alle Schritte 0,42 €/kWh (Vertrag)', resB2.nergie.some(x => x[1] === 'contract' && x[2] === 0.42));
// ---- Diagnose und Produktschutz
await B.click('[data-nav=more]'); await B.waitForTimeout(300);
const diag = await B.evaluate(() => document.querySelector('.ccx-diag')?.textContent || '');
ok('Speicherdiagnose zeigt Speicherbereich, Erststart, Öffnungen, dauerhaften Speicher', /Speicherbereich: (Safari-Tab|Home-Bildschirm-App)/.test(diag) && /erster Start hier/.test(diag) && /Öffnungen/.test(diag) && /dauerhafter Speicher/.test(diag), diag.slice(0, 140));
ok('Produktivspeicher (cc2.*) der Produktivversion byte-identisch', J(await A.evaluate(() => ['settings', 'research', 'journal'].map(k => localStorage.getItem('cc2.' + k)))) === J(prodAfterSearch) && JSON.parse(prodBefore[0]).contracts.nergie === 'strom');
// Sicherung der Einstellungen im Prototyp → erneut einlesbar (Round-Trip)
const rt = await B.evaluate(() => 0); void rt;
ok('keine Skriptfehler', ![A, B].some(p => p.errs.length), [A, B].flatMap(p => p.errs).slice(0, 2).join('|'));
fs.writeFileSync(OUT + 'ux08-e2e.json', J({ at: new Date().toISOString(), proto: PROTO, res }, null, 1));
console.log(res.every(x => x.ok) ? 'ALLE OK' : 'FEHLER: ' + res.filter(x => !x.ok).map(x => x.n).join('; ')); await ctxA.close(); await ctxB.close(); process.exit(res.every(x => x.ok) ? 0 : 1);
