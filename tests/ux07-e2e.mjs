// 3.0 UX 07 „Datensicherheit“ – Einstellungen überstehen Update/Neuladen/erneutes Öffnen, bestätigte Übernahme aus der Produktion, Produktionsspeicher geschützt, Suchradius Luftlinie/Straße.
// Aufruf: PROTO_URL=<Testadresse (cc3t-Variante)> node tests/ux07-e2e.mjs
import { chromium, devices } from '/opt/node-tools/node_modules/playwright/index.mjs';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const URLT = process.env.PROTO_URL || 'http://127.0.0.1:8767/praxistest-lokal0000/';
const OUT = new URL('./artifacts/', import.meta.url).pathname; fs.mkdirSync(OUT, { recursive: true });
const res = [], ok = (n, c, d = '') => { res.push({ n, ok: !!c, d }); console.log(c ? 'OK  ' : 'FEHL', n, d); };
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } : undefined;
const J = JSON.stringify;
const PROD = { v: 3, ocmKey: 'proxy-injected', car: { name: 'Model 3 SR', capacityKWh: 57, radiusKm: 12, energyKWh: 33 }, profile: { visa: true, tesla: true, paypal: true }, contracts: { mine: { 'n-ergie': 'strom' } }, filt: { sc: false, term: false, grey: true }, hist: [{ label: 'Eigener Wert', energy: 0.39 }], zukunft: { a: 1 } };
const RES = [{ id: 'user-a', origin: 'user', operator: 'X', energy: 0.3 }], JOUR = [{ id: 'j1', type: 'note', station: { name: 'Teststation' }, note: 'Notiz', at: '2026-12-01T10:00:00+01:00' }];
const dev = devices['iPhone 13'];
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ux07-'));
async function boot(ctx, url = URLT) { const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message + ' @ ' + String(e.stack).split('\n').slice(1, 3).join(' | '))); await p.goto(url); await p.waitForFunction(() => window.CC && document.querySelector('#ccx')); await p.waitForTimeout(400); return p; }
const ls = (p, k) => p.evaluate(k => localStorage.getItem(k), k);
const more = async p => { await p.click('[data-nav=more]'); await p.waitForTimeout(300); };
// ---- 1 leerer Speicher, Hinweis statt Übernahme
let b = await chromium.launchPersistentContext(tmp, { ...dev, proxy, locale: 'de-DE' });
let p = await boot(b); await more(p);
ok('Mehr: „Meine Daten im Prototyp“ erklärt den eigenen Speicher', await p.evaluate(() => /eigenen Speicher/.test(document.querySelector('#ccxDataBody')?.textContent || '') && /Noch keine eigenen Einstellungen/.test(document.querySelector('#ccxDataBody').textContent)));
await p.click('#ccxDataBody [data-act=import]'); await p.waitForTimeout(300);
ok('Ohne Produktionsdaten: verständlicher Hinweis (Safari/Home-Bildschirm getrennt, Sicherung), keine Übernahme möglich', await p.evaluate(() => /nicht sichtbar/.test(document.querySelector('#ccxImp').textContent) && !document.querySelector('#ccxImpGo')));
await p.click('#ccxImp button[value=x]'); await p.waitForTimeout(200);
// ---- 2 Produktionsdaten vorhanden → Vorschau, Bestätigung, Übernahme
// Produktionsdaten legt – wie die Produktivversion – eine andere Seite desselben Ursprungs an (der Prototyp selbst darf cc2.* nicht schreiben)
const q = await b.newPage(); await q.goto(new URL('manifest.webmanifest', URLT).href); await q.evaluate(([a, b, c]) => { localStorage.setItem('cc2.settings', a); localStorage.setItem('cc2.research', b); localStorage.setItem('cc2.journal', c); }, [J(PROD), J(RES), J(JOUR)]); await q.close();
await p.reload(); await p.waitForFunction(() => window.CC && document.querySelector('#ccx')); await p.waitForTimeout(400); await more(p);
const before = await p.evaluate(() => ['settings', 'research', 'journal'].map(k => localStorage.getItem('cc2.' + k)));
await p.click('#ccxDataBody [data-act=import]'); await p.waitForTimeout(300);
const dlg = await p.evaluate(() => { const d = document.querySelector('#ccxImp'), r = d.getBoundingClientRect(); return { txt: d.textContent, inView: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, btn: Math.min(...[...d.querySelectorAll('button')].map(x => x.getBoundingClientRect().height)) }; });
ok('Vorschau nennt Fahrzeug, Karten, Vertrag, eigene Preise, Filter, Protokoll; „nur gelesen“; Dialog im Sichtbereich, Tasten ≥ 44 px', /Model 3 SR/.test(dlg.txt) && /Energievertrag/.test(dlg.txt) && /eigene Preise/.test(dlg.txt) && /Filter gesetzt/.test(dlg.txt) && /Ladeprotokoll/.test(dlg.txt) && /nur \S*gelesen/.test(dlg.txt) && dlg.inView && dlg.btn >= 44, J({ inView: dlg.inView, btn: dlg.btn }));
ok('Nichts geschieht ohne Bestätigung (Prototypspeicher bleibt Standardprofil)', !/Model 3 SR/.test((await ls(p, 'cc3t.settings')) || ''));
await p.click('#ccxImpGo'); await p.waitForFunction(() => window.CC && document.querySelector('#ccx')); await p.waitForTimeout(800);
const s1 = JSON.parse(await ls(p, 'cc3t.settings') || 'null');
ok('Übernahme: Fahrzeug, Zahlungsprofil, Vertrag, Filter, eigene Preise, Schlüssel, unbekanntes Feld im Prototypspeicher', s1 && s1.car.name === 'Model 3 SR' && s1.profile.paypal === true && s1.contracts.mine['n-ergie'] === 'strom' && s1.filt.grey === true && s1.hist[0].energy === 0.39 && s1.ocmKey === 'proxy-injected' && s1.zukunft.a === 1 && s1.p30?.from === 'cc2', J(s1).slice(0, 200));
ok('Produktionsspeicher byte-identisch (nur gelesen)', J(await p.evaluate(() => ['settings', 'research', 'journal'].map(k => localStorage.getItem('cc2.' + k)))) === J(before));
ok('Eigene Preise und Ladeprotokoll übernommen; Zustand „Übernahme am …“ sichtbar', (JSON.parse(await ls(p, 'cc3t.research')) || []).some(r => r.id === 'user-a') && (JSON.parse(await ls(p, 'cc3t.journal')) || []).length === 1 && (await (async () => { await more(p); return p.evaluate(() => /Übernahme aus der Produktion am/.test(document.querySelector('#ccxDataBody').textContent)); })()));
// ---- 3 Schreibschutz der Produktion
await p.evaluate(() => { localStorage.setItem('cc2.settings', 'ÜBERSCHRIEBEN'); localStorage.removeItem('cc2.research'); });
ok('Prototyp kann Produktionsspeicher weder überschreiben noch löschen (Schutzhülle)', J(await p.evaluate(() => ['settings', 'research', 'journal'].map(k => localStorage.getItem('cc2.' + k)))) === J(before));
// ---- 4 Update-Simulation: Service Worker/Caches verwerfen, harte Neuladung, Speichern über die App
const snapBefore = await ls(p, 'cc3t.settings');
await p.evaluate(async () => { for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); for (const k of await caches.keys()) await caches.delete(k); });
await p.reload({ waitUntil: 'load' }); await p.waitForFunction(() => window.CC && document.querySelector('#ccx')); await p.waitForTimeout(600);
ok('Update (Service Worker und Caches verworfen, Neuladen): Einstellungen unverändert', (await ls(p, 'cc3t.settings')) === snapBefore);
await p.evaluate(() => { document.getElementById('radius').value = '9'; document.querySelector('#search').requestSubmit(); }); await p.waitForTimeout(2500);
const s2 = JSON.parse(await ls(p, 'cc3t.settings'));
ok('Speichern durch die App behält unbekannte Felder und alle übernommenen Daten (vorher: unbekannte Felder gingen verloren)', s2.zukunft?.a === 1 && s2.contracts.mine['n-ergie'] === 'strom' && s2.car.name === 'Model 3 SR' && s2.car.radiusKm === 9 && s2.profile.paypal === true && s2.hist.length === 1);
// ---- 5 erneutes Öffnen (Browser schließen, wieder starten, gleiches Profil)
const snap2 = await ls(p, 'cc3t.settings'); await b.close();
b = await chromium.launchPersistentContext(tmp, { ...dev, proxy, locale: 'de-DE' }); p = await boot(b);
ok('Erneutes Öffnen nach Schließen des Browsers: Einstellungen vorhanden und unverändert', (await ls(p, 'cc3t.settings')) === snap2 && (await p.evaluate(() => window.CC.settings().car.name)) === 'Model 3 SR');
// ---- 6 Rückfall-Sicherung
await more(p); const sn = await p.evaluate(() => document.querySelectorAll('[data-restore]').length);
ok('Rückfall-Sicherungen werden angeboten', sn >= 1, String(sn));
await p.evaluate(() => localStorage.setItem('cc3t.settings', JSON.stringify({ v: 3, car: { name: 'KAPUTT' } })));
await p.reload(); await p.waitForFunction(() => window.CC && document.querySelector('#ccx')); await more(p);
p.on('dialog', d => d.accept()); const labels = await p.evaluate(() => [...document.querySelectorAll('.ccx-snap')].map(x => x.textContent));
const idx = await p.evaluate(() => [...document.querySelectorAll('.ccx-snap')].findIndex(x => /Model 3 SR/.test(x.textContent)));
await p.evaluate(i => document.querySelectorAll('[data-restore]')[i].click(), idx); await p.waitForFunction(() => window.CC && document.querySelector('#ccx')); await p.waitForTimeout(500);
ok('Wiederherstellen stellt den früheren Stand wieder her', (await p.evaluate(() => window.CC.settings().car.name)) === 'Model 3 SR', J(labels).slice(0, 160));
// ---- 7 Suchradius
await p.click('[data-nav=filter]').catch(() => {}); await p.waitForTimeout(200);
const rad = await p.evaluate(() => ({ lab: document.querySelector('#radius').closest('label').textContent, hint: !!document.querySelector('#radius').closest('label').querySelector('.ccx-hint') }));
ok('Suchradius ist als Luftlinie beschriftet und erklärt die Straßenentfernung', /Suchradius \(km, Luftlinie\)/.test(rad.lab) && /Straße/.test(rad.lab) && rad.hint, rad.lab.slice(0, 120));
await p.evaluate(() => { const set = (id, v) => { document.getElementById(id).value = v; }; document.querySelector('#search .seg button[data-mode=place]').click(); set('current', 'any'); set('minKw', '0'); set('radius', '8'); set('place', 'Nürnberg'); });
const r0 = await p.evaluate(() => window.CC.runs); await p.evaluate(() => document.querySelector('#search').requestSubmit());
await p.waitForFunction(n => window.CC.runs > n && !document.querySelector('#go').disabled, r0, { timeout: 240000 }); await p.waitForTimeout(2500);
await p.click('[data-nav=list]'); await p.waitForTimeout(500);
const dist = await p.evaluate(() => [...document.querySelectorAll('.ccx-row .m')].map(e => e.textContent).filter(t => /\d km/.test(t)));
const bare = dist.filter(t => !/km (Straße|Luftlinie)/.test(t));
ok('Entfernungen in der Liste nennen immer die Art (Straße oder Luftlinie)', dist.length > 3 && bare.length === 0, J({ n: dist.length, bare: bare.slice(0, 2), s: dist.slice(0, 2) }));
const kinds = await p.evaluate(() => { const s = window.CC.state(); return { road: s.cands.filter(c => c.roadKm != null).length, air: s.cands.filter(c => c.roadKm == null).length }; });
ok('Entfernungsart entspricht dem Rechenstand (Straße nur mit berechneter Straßenentfernung)', await p.evaluate(() => [...document.querySelectorAll('.ccx-row')].every(r => { const c = window.CC.state().cands.find(x => x.st.id === r.dataset.id); const t = r.querySelector('.m')?.textContent || ''; return !c || !/km (Straße|Luftlinie)/.test(t) || (c.roadKm != null) === /km Straße/.test(t); })), J(kinds));
ok('keine Skriptfehler', !p.errs.length, p.errs.slice(0, 2).join('|'));
fs.writeFileSync(OUT + 'ux07-e2e.json', J({ at: new Date().toISOString(), proto: URLT, res }, null, 1));
await b.close(); fs.rmSync(tmp, { recursive: true, force: true });
console.log(res.every(x => x.ok) ? 'ALLE OK' : 'FEHLER: ' + res.filter(x => !x.ok).map(x => x.n).join('; ')); process.exit(res.every(x => x.ok) ? 0 : 1);
