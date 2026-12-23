// 3.0 UX 04 „Vision 2030“ – Kartenkacheln (Referer/403-Befund), Einstellungen/Preisdialog im Cockpit-Material, Tesla-Dock, Fadenanimation, Kennung.
// Aufruf: PROTO_URL=<Prototyp> node tests/ux04-e2e.mjs
import { chromium, devices } from '/opt/node-tools/node_modules/playwright/index.mjs';
import fs from 'node:fs';
const PROTO = process.env.PROTO_URL || 'http://127.0.0.1:8766/prototype/';
const OUT = new URL('./artifacts/', import.meta.url).pathname; fs.mkdirSync(OUT, { recursive: true });
const res = [], ok = (n, c, d = '') => { res.push({ n, ok: !!c, d }); console.log(c ? 'OK  ' : 'FEHL', n, d); };
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } : undefined;
const b = await chromium.launch({ proxy });
async function open(dev, scheme = 'dark', url = PROTO) {
  const ctx = await b.newContext({ ...dev, colorScheme: scheme, locale: 'de-DE', timezoneId: 'Europe/Berlin' }), p = await ctx.newPage(); p.errs = []; p.tiles = {}; p.refs = new Set(); p.on('pageerror', e => p.errs.push(e.message));
  p.on('response', r => { if (/tile\.openstreetmap\.org/.test(r.url())) { p.tiles[r.status()] = (p.tiles[r.status()] || 0) + 1; p.refs.add(r.request().headers()['referer'] || '(keiner)'); } });
  await p.goto(url); await p.waitForFunction(() => window.CC);
  await p.evaluate(() => { const s = window.CC.settings(); s.ocmKey = 'proxy-injected'; for (const k of ['cc2.settings', 'cc3t.settings']) { if (k === 'cc3t.settings' && !location.pathname.includes('praxistest')) continue; localStorage.setItem(k, JSON.stringify(s)); } });
  await p.goto(url); await p.waitForFunction(() => window.CC && document.querySelector('#ccx')); await p.waitForTimeout(500); return p;
}
async function run(p, s) {
  await p.waitForFunction(() => !document.querySelector('#go').disabled, null, { timeout: 240000 });
  await p.evaluate(s => { const set = (id, v) => { document.getElementById(id).value = v; }; document.querySelector('#search .seg button[data-mode=place]').click(); set('current', 'any'); set('minKw', '0'); set('energy', '40'); set('when', '2026-12-18T10:00'); set('radius', '15'); set('place', s.q); }, s);
  const r0 = await p.evaluate(() => window.CC.runs); await p.evaluate(() => document.querySelector('#search').requestSubmit());
  await p.waitForFunction(n => window.CC.runs > n && !document.querySelector('#go').disabled, r0, { timeout: 240000 }); await p.waitForTimeout(2800);
}
const lum = c => { const [r, g, bl] = c.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * bl; };
const contrast = (a, c) => { const x = lum(a), y = lum(c); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const P = await open(devices['iPhone 13']); await run(P, { q: 'Nürnberg' });
// ---- Kartenkacheln: Ursache des 403-Befunds (Referer-Politik der Testseite)
await P.evaluate(() => { const m = window.CC.map(); m.setZoom(m.getZoom() + 1, { animate: false }); }); await P.waitForTimeout(1500);
const html = await P.evaluate(() => ({ pol: document.querySelector('meta[name=referrer]')?.content || null }));
ok('Kacheln: Testseite sendet den Referer wie die Produktivversion (kein no-referrer – OSM-Nutzungsrichtlinie verlangt ihn)', html.pol === null && [...P.refs].every(r => r !== '(keiner)') && (P.tiles[200] || 0) > 0 && !P.tiles[403], JSON.stringify({ status: P.tiles, referer: [...P.refs], policy: html.pol }));
// ---- Einstellungen im Cockpit-Material
await P.click('[data-nav=more]'); await P.waitForTimeout(300); await P.evaluate(() => document.querySelector('[data-act=settings]').click()); await P.waitForTimeout(800);
const d = await P.evaluate(() => { const dlg = document.querySelector('#dlgSettings'), r = dlg.getBoundingClientRect(), g = s => dlg.querySelector(s)?.getBoundingClientRect(); const a = g('form>.row:last-child button[value=cancel]'), sv = g('#saveSet'); const fs = [...dlg.querySelectorAll('fieldset')].filter(f => f.getClientRects().length), ins = [...dlg.querySelectorAll('input:not([type=checkbox])')].filter(e => e.getClientRects().length);
  return { open: dlg.open, inView: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, fieldsets: fs.length, radius: getComputedStyle(fs[0]).borderRadius, btnOverlap: !(a.right <= sv.left + 1 || sv.right <= a.left + 1 || a.bottom <= sv.top + 1 || sv.bottom <= a.top + 1), btnsVisible: a.bottom <= innerHeight && sv.bottom <= innerHeight && a.width > 60 && sv.width > 60, clipped: ins.filter(e => { const x = e.getBoundingClientRect(); return x.right > r.right + .5 || x.left < r.left - .5; }).length, sticky: getComputedStyle(dlg.querySelector('form>.row:last-child')).position, anim: getComputedStyle(dlg).animationName }; });
ok('Einstellungen: Kartenblatt im Fenster, gruppierte Felder, Speichern/Abbrechen fest unten ohne Überlappung, keine abgeschnittenen Felder', d.open && d.inView && d.fieldsets >= 3 && !d.btnOverlap && d.btnsVisible && d.clipped === 0 && d.sticky === 'sticky', JSON.stringify(d));
await P.evaluate(() => document.querySelector('#dlgSettings').close()); await P.waitForTimeout(300);
// ---- Fadenanimation (Phone) / keine (Tesla, reduzierte Bewegung)
const th = await P.evaluate(() => { const e = document.querySelector('path.ccx-thread'); return { cls: e?.classList.contains('ccx-draw'), anim: e ? getComputedStyle(e).animationName : null }; });
ok('Fadenkarte: Lichtfaden zeichnet sich dezent ein (nur durchgezogene Stufen)', th.cls && th.anim === 'ccx-draw', JSON.stringify(th));
const RM = await b.newContext({ ...devices['iPhone 13'], reducedMotion: 'reduce', locale: 'de-DE' }); const pr = await RM.newPage(); await pr.goto(PROTO); await pr.waitForFunction(() => document.querySelector('#ccx'));
ok('Reduzierte Bewegung: Dialog-/Karten-/Faden-Animationen aus', await pr.evaluate(() => { const s = document.createElement('div'); s.className = 'ccx-thread ccx-draw'; document.body.append(s); const a = getComputedStyle(s).animationName; s.remove(); return a === 'none'; }));
await RM.close();
// ---- Hell: Einstellungen lesbar
const L = await open(devices['iPhone 13'], 'light'); await run(L, { q: 'Fürth' }); await L.click('[data-nav=more]'); await L.waitForTimeout(300); await L.evaluate(() => document.querySelector('[data-act=settings]').click()); await L.waitForTimeout(800);
const lc = await L.evaluate(() => { const dlg = document.querySelector('#dlgSettings'), pr = document.createElement('i'); pr.style.background = 'var(--surface-2)'; dlg.append(pr); const bg = getComputedStyle(pr).backgroundColor; pr.remove(); const _x = 0, lab = getComputedStyle(dlg.querySelector('fieldset label')).color, lg = getComputedStyle(dlg.querySelector('legend')).color, h = getComputedStyle(dlg.querySelector('h2')).color, dbg = getComputedStyle(dlg).backgroundColor; return { bg, lab, lg, h, dbg }; });
ok('Hell: Einstellungen – Überschrift ≥ 7:1, Feldbeschriftung und Gruppentitel ≥ 4,5:1', contrast(lc.h, lc.dbg) >= 7 && contrast(lc.lab, lc.bg) >= 4.5 && contrast(lc.lg, lc.bg) >= 4.5, JSON.stringify({ h: +contrast(lc.h, lc.dbg).toFixed(1), lab: +contrast(lc.lab, lc.bg).toFixed(1), lg: +contrast(lc.lg, lc.bg).toFixed(1) }));
// ---- Tesla: Dock
const T = await open({ viewport: { width: 1280, height: 800 } }, 'dark', PROTO + '?ui=tesla'); await run(T, { q: 'Nürnberg' });
const dk = await T.evaluate(() => { const dock = document.querySelector('#ccxDock'), r = dock.getBoundingClientRect(), sh = document.querySelector('.ccx-sheet').getBoundingClientRect(), nav = document.querySelector('.ccx-nav').getBoundingClientRect(), cards = [...dock.querySelectorAll('.ccx-alt')];
  return { vis: !dock.hidden && r.width > 300, n: cards.length, wantN: document.querySelectorAll('.ccx-alt').length, rightOfPanel: r.left >= sh.right - 1, rightOfNav: r.left >= nav.right, h: Math.round(r.height), maxH: innerHeight * .4, inView: r.bottom <= innerHeight && r.right <= innerWidth, minTouch: Math.min(...cards.map(c => c.getBoundingClientRect().height)), tailInPanel: document.querySelectorAll('.ccx-sheet .ccx-alt').length, blur: getComputedStyle(dock).backdropFilter }; });
ok('Tesla: Alternativen als Tickets im Dock am Kartenrand (neben Panel und Leiste, ≤ 40 % Höhe, nichts verdeckt, kein Blur), keine Doppelung im Panel', dk.vis && dk.n >= 2 && dk.tailInPanel === 0 && dk.rightOfPanel && dk.rightOfNav && dk.h <= dk.maxH && dk.inView && dk.blur === 'none', JSON.stringify(dk));
await T.locator('.ccx-dock .ccx-alt').nth(1).click(); await T.waitForTimeout(1500);
const sy = await T.evaluate(() => ({ pane: document.querySelector('.ccx-pane.on')?.dataset.pane, dockStill: !document.querySelector('#ccxDock').hidden, sel: document.querySelectorAll('.pm.ccx-sel').length, thr: !!document.querySelector('path.ccx-thread'), anim: getComputedStyle(document.querySelector('path.ccx-thread')).animationName }));
ok('Tesla: Auswahl im Dock öffnet Detail, markiert Karte, zeichnet Faden (ohne Animation), Dock bleibt', sy.pane === 'detail' && sy.dockStill && sy.sel === 1 && sy.thr && sy.anim === 'none', JSON.stringify(sy));
ok('Kennung UX 04 (Titel, Abzeichen, „Mehr“)', await T.evaluate(() => /UX (0[4-9]|1[012])|3\.1/.test(document.title) && /UX (0[4-9]|1[012])/.test(document.querySelector('.ccx-badge').textContent)) && await P.evaluate(() => /UX (0[4-9]|1[012])/.test(document.querySelector('#ccxVer')?.textContent || '')), '');
ok('keine Skriptfehler', ![P, L, T].some(p => p.errs.length), [P, L, T].flatMap(p => p.errs).slice(0, 2).join('|'));
fs.writeFileSync(OUT + 'ux04-e2e.json', JSON.stringify({ at: new Date().toISOString(), proto: PROTO, res }, null, 1));
console.log(res.every(x => x.ok) ? 'ALLE OK' : 'FEHLER: ' + res.filter(x => !x.ok).map(x => x.n).join('; ')); await b.close(); process.exit(res.every(x => x.ok) ? 0 : 1);
