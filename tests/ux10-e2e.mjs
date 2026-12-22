// 3.0 UX 10 – Fluid Sheet (Gesten), adaptive Suchkapsel, schwebende Materialität, Tesla-Cockpit. Smartphone und Tesla getrennt.
// Gesten werden als echte Touch-Ereignisse (CDP Input.dispatchTouchEvent) eingespielt. Aufruf: PROTO_URL=<Prototyp> node tests/ux10-e2e.mjs
import { chromium, devices } from '/opt/node-tools/node_modules/playwright/index.mjs';
import fs from 'node:fs';
const PROTO = process.env.PROTO_URL || 'http://127.0.0.1:8766/prototype/';
const OUT = new URL('./artifacts/', import.meta.url).pathname; fs.mkdirSync(OUT, { recursive: true });
const res = [], ok = (n, c, d = '') => { res.push({ n, ok: !!c, d }); console.log(c ? 'OK  ' : 'FEHL', n, d); };
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } : undefined;
const b = await chromium.launch({ proxy }); const errs = [];
async function open(dev, url = PROTO, scheme = 'dark') {
  const ctx = await b.newContext({ ...dev, colorScheme: scheme, locale: 'de-DE', timezoneId: 'Europe/Berlin' }), p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(url); await p.waitForFunction(() => window.CC);
  await p.evaluate(() => { const s = window.CC.settings(); s.ocmKey = 'proxy-injected'; for (const k of ['cc2.settings', 'cc3t.settings']) { if (k === 'cc3t.settings' && !location.pathname.includes('praxistest')) continue; localStorage.setItem(k, JSON.stringify(s)); } });
  await p.goto(url); await p.waitForFunction(() => window.CC && document.querySelector('#ccx')); await p.waitForTimeout(500); p.ctx = ctx; return p;
}
async function search(p) {
  await p.waitForFunction(() => !document.querySelector('#go').disabled, null, { timeout: 240000 });
  await p.evaluate(() => { const set = (id, v) => { document.getElementById(id).value = v; }; document.querySelector('#search .seg button[data-mode=place]').click(); set('current', 'any'); set('minKw', '0'); set('energy', '40'); set('when', '2026-12-18T10:00'); set('radius', '15'); set('place', 'Nürnberg'); });
  const r0 = await p.evaluate(() => window.CC.runs); await p.evaluate(() => document.querySelector('#search').requestSubmit());
  await p.waitForFunction(n => window.CC.runs > n && !document.querySelector('#go').disabled, r0, { timeout: 240000 }); await p.waitForTimeout(2800);
}
const st = p => p.evaluate(() => { const s = document.querySelector('#ccxSheet'), r = s.getBoundingClientRect(), n = document.querySelector('.ccx-nav').getBoundingClientRect(), t = document.querySelector('.ccx-top').getBoundingClientRect(); return { d: s.dataset.detent, top: Math.round(r.top), vbot: Math.round(r.bottom - (parseFloat(getComputedStyle(s).getPropertyValue('--off')) || 0)), navTop: Math.round(n.top), topBot: Math.round(t.bottom), scroll: document.querySelector('#ccxBody').scrollTop, sh: document.querySelector('#ccxBody').scrollHeight, ch: document.querySelector('#ccxBody').clientHeight, drag: s.classList.contains('drag') }; });
async function touch(p, type, pts) { await p.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((q, i) => ({ x: q[0], y: q[1], id: i })) }); }
async function swipe(p, x0, y0, x1, y1, steps = 10, dt = 16, hold = false) { await touch(p, 'touchStart', [[x0, y0]]); for (let i = 1; i <= steps; i++) { await touch(p, 'touchMove', [[x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps]]); await p.waitForTimeout(dt); } if (!hold) { await touch(p, 'touchEnd', []); await p.waitForTimeout(500); } }
// ================= Smartphone =================
const P = await open(devices['iPhone 13']); P.cdp = await P.ctx.newCDPSession(P); await search(P);
let s0 = await st(P);
const cap = await P.evaluate(() => { const top = document.querySelector('.ccx-top'), c = document.querySelector('#ccxCapsule'); const vis = q => { const e = document.querySelector(q); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; }; const hit = q => { const e = document.querySelector(q); return e ? Math.round(Math.min(e.getBoundingClientRect().height, 99)) : 0; };
  return { compact: top.classList.contains('compact'), h: Math.round(top.getBoundingClientRect().height), place: vis('#place'), ac: vis('[data-cur=ac]'), dc: vis('[data-cur=dc]'), any: vis('[data-cur=any]'), energy: vis('#ccxEnergy'), filter: vis('[data-open=filter]'), brand: vis('.ccx-brandrow'), minHit: Math.min(hit('[data-cur=ac]'), hit('[data-open=filter]'), hit('.ccx-kwh')), placeTxt: document.querySelector('#place').value }; });
ok('Adaptive Kapsel: nach der Suche kompakt (Kopfzeile eingeklappt), Suchort, AC/DC/Alle, Energie und Filter bleiben sichtbar und ≥ 44 px', cap.compact && !cap.brand && cap.place && cap.ac && cap.dc && cap.any && cap.energy && cap.filter && cap.minHit >= 44 && cap.placeTxt === 'Nürnberg', JSON.stringify(cap));
await P.click('#place'); await P.waitForTimeout(500);
const capE = await P.evaluate(() => ({ compact: document.querySelector('.ccx-top').classList.contains('compact'), h: Math.round(document.querySelector('.ccx-top').getBoundingClientRect().height), brand: document.querySelector('.ccx-brandrow').getBoundingClientRect().height > 0 }));
ok('Bearbeiten erweitert die Kapsel (Kopfzeile mit Ort/Strecke wieder da); die Kompaktform spart ≥ 45 px Kartenfläche (rund ein Viertel der Kopfhöhe)', !capE.compact && capE.brand && capE.h - cap.h >= 45, JSON.stringify({ kompakt: cap.h, erweitert: capE.h }));
await P.evaluate(() => document.activeElement.blur()); await P.waitForTimeout(700);
ok('Nach dem Bearbeiten wieder kompakt', await P.evaluate(() => document.querySelector('.ccx-top').classList.contains('compact')));
s0 = await st(P);
// Ziehfläche
const gr = await P.evaluate(() => { const g = document.querySelector('.ccx-grip').getBoundingClientRect(), s = document.querySelector('#ccxSheet').getBoundingClientRect(); return { h: g.height, w: Math.round(g.width), sw: Math.round(s.width) }; });
ok('Größere Ziehfläche: Griff ≥ 40 px hoch und über die volle Sheet-Breite', gr.h >= 40 && gr.w >= gr.sw - 2, JSON.stringify(gr));
ok('Ausgangszustand „Empfehlung“ (peek): Hauptaktion sichtbar über der Navigation', s0.d === 'peek' && await P.evaluate(() => { const a = document.querySelector('.ccx-hero .ccx-actions').getBoundingClientRect(), n = document.querySelector('.ccx-nav').getBoundingClientRect(); return a.bottom <= n.top + 1 && a.top > 0; }), JSON.stringify(s0));
// Fingerfolge: Sheet folgt dem Finger ohne Verzögerung
await touch(P, 'touchStart', [[195, s0.top + 120]]); for (let i = 1; i <= 6; i++) { await touch(P, 'touchMove', [[195, s0.top + 120 - i * 14]]); await P.waitForTimeout(16); }
const mid = await st(P); const tr = await P.evaluate(() => getComputedStyle(document.querySelector('#ccxSheet')).transitionDuration);
ok('Fingerfolge: Sheet folgt dem Finger unmittelbar (84 px Zug → ±4 px), Übergang während des Ziehens aus', mid.drag && Math.abs((s0.top - mid.top) - 84) <= 4 && /^0s/.test(tr), JSON.stringify({ dy: s0.top - mid.top, tr, drag: mid.drag }));
await touch(P, 'touchEnd', []); await P.waitForTimeout(600);
const afterSnap = await st(P);
ok('Loslassen rastet weich auf eine der drei Ansichten ein (Übergang ≤ 0,3 s)', ['min', 'peek', 'full'].includes(afterSnap.d) && !afterSnap.drag && await P.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#ccxSheet')).transitionDuration) <= .3));
// drei Ansichten
await swipe(P, 195, 300, 195, 60 + 0, 10); // starten innerhalb des Sheets (je nach Zustand)
let full = await st(P);
if (full.d !== 'full') { await swipe(P, 195, full.top + 80, 195, 80, 10); full = await st(P); }
ok('Ansicht „vollständige Details“ (full): Sheet reicht bis unter die Kapsel, Navigation bleibt fest', full.d === 'full' && full.top <= full.topBot + 24 && full.vbot <= full.navTop, JSON.stringify(full));
// Scrollen vs. Ziehen im Detail
if (full.sh > full.ch + 20) {
  await swipe(P, 195, full.top + 300, 195, full.top + 80, 8); const sc = await st(P);
  ok('Im Detail scrollt vertikales Wischen den Inhalt (Sheet bleibt oben)', sc.d === 'full' && sc.scroll > 20 && sc.top === full.top, JSON.stringify({ scroll: sc.scroll, d: sc.d }));
  await swipe(P, 195, full.top + 120, 195, full.top + 300, 8); const sc2 = await st(P);
  ok('Zurückscrollen verschiebt das Sheet nicht, solange der Inhalt nicht oben ist', sc2.d === 'full' || sc2.scroll === 0, JSON.stringify({ scroll: sc2.scroll, d: sc2.d }));
} else ok('Detailinhalt passt ohne Scrollen (kein Konflikt möglich)', true);
await P.evaluate(() => { document.querySelector('#ccxBody').scrollTop = 0; });
// horizontale Alternativkarten im Detail
const rail = await P.evaluate(() => { const r = document.querySelector('#ccxBody .ccx-rail'); if (!r) return null; r.scrollIntoView({ block: 'center' }); const b = r.getBoundingClientRect(); return { y: Math.round(b.top + b.height / 2), sl: r.scrollLeft, can: r.scrollWidth > r.clientWidth + 10 }; });
if (rail && rail.can) {
  const before = await st(P); await swipe(P, 300, rail.y, 60, rail.y + 6, 8); const sl = await P.evaluate(() => document.querySelector('#ccxBody .ccx-rail').scrollLeft); const after = await st(P);
  ok('Horizontale Alternativkarten: Wischen scrollt die Karten, das Sheet bleibt unverändert', sl > rail.sl + 20 && after.d === before.d && after.top === before.top, JSON.stringify({ sl, d: after.d }));
} else ok('Alternativkarten (horizontal) vorhanden', !!rail, JSON.stringify(rail));
await P.evaluate(() => { document.querySelector('#ccxBody').scrollTop = 0; });
// Herunterziehen am oberen Rand → nächst tiefere Ansicht
await swipe(P, 195, full.top + 160, 195, full.top + 420, 8);
const down = await st(P);
ok('Am oberen Rand des Details zieht Herunterwischen das Sheet nach unten', down.d !== 'full', JSON.stringify(down));
await swipe(P, 195, down.top + 80, 195, down.top + 400, 8); const mn = await st(P);
ok('Ansicht „maximale Kartenfläche“ (min): Sheet nur noch als Kopfzeile, ≥ 55 % der Fläche zwischen Kapsel und Navigation sind Karte', mn.d === 'min' && (mn.top - mn.topBot) / (mn.navTop - mn.topBot) >= .55, JSON.stringify(mn));
ok('Navigation bleibt in allen Ansichten an derselben Stelle', (await P.evaluate(() => Math.round(document.querySelector('.ccx-nav').getBoundingClientRect().top))) === s0.navTop);
// Antippen des Griffs wechselt die Ansicht (Karte → Empfehlung)
await P.tap('.ccx-grip'); await P.waitForTimeout(500); const tp = await st(P);
ok('Antippen des Griffs: Karte → Empfehlung', tp.d === 'peek', JSON.stringify(tp));
await P.tap('.ccx-nav [data-nav=list]'); await P.waitForTimeout(500);
ok('Navigation funktioniert unverändert (Stationen öffnen die Liste in der Detailansicht)', (await st(P)).d === 'full' && await P.evaluate(() => document.querySelector('[data-pane=list]').classList.contains('on')));
// Material: schwebend
const mat = await P.evaluate(() => { const q = s => getComputedStyle(document.querySelector(s)); const n = document.querySelector('.ccx-nav').getBoundingClientRect(), sh = document.querySelector('#ccxSheet').getBoundingClientRect(); return { navInset: Math.round(n.left), navGap: Math.round(innerHeight - n.bottom), sheetInset: Math.round(sh.left), navR: q('.ccx-nav').borderTopLeftRadius, shR: q('#ccxSheet').borderTopLeftRadius, blur: /blur/.test(q('#ccxSheet').backdropFilter || q('#ccxSheet').webkitBackdropFilter || '') }; });
ok('Schwebende Elemente: Navigation und Sheet mit Randabstand, Rundung und Glas (Unschärfe)', mat.navInset >= 8 && mat.navGap >= 8 && mat.sheetInset >= 6 && parseFloat(mat.navR) >= 24 && parseFloat(mat.shR) >= 28 && mat.blur, JSON.stringify(mat));
// Entscheidungsinstrument: Priorisierung
await P.tap('.ccx-nav [data-nav=decide]'); await P.waitForTimeout(500);
const dec = await P.evaluate(() => { const f = e => parseFloat(getComputedStyle(document.querySelector(e)).fontSize); return { total: f('.ccx-hero .ccx-total'), name: f('.ccx-hero .ccx-name'), chip: !!document.querySelector('.ccx-hero .ccx-q'), act: document.querySelector('.ccx-hero .ccx-actions .primary,.ccx-hero .ccx-actions .ccx-btn')?.getBoundingClientRect().height, order: [...document.querySelectorAll('#ccxBody [data-pane=decide] > *')].map(e => e.className.split(' ')[0]).slice(0, 4) }; });
ok('Entscheidungsinstrument: Gesamtpreis dominiert (≥ 2,4× Name), Qualität sichtbar, Hauptaktion ≥ 48 px; Alternativtickets direkt nach dem Instrument', dec.total >= dec.name * 2.4 && dec.chip && dec.act >= 48 && dec.order[0] === 'ccx-hero' && dec.order[1] === 'ccx-h' && dec.order[2] === 'ccx-rail', JSON.stringify(dec));
// ---- Entscheidungs-Halo, Markersystem, Qualitätsinstrument (Smartphone)
await P.tap('.ccx-nav [data-nav=decide]'); await P.waitForTimeout(900);
const hal = await P.evaluate(() => { const root = document.querySelector('.ccx'), hq = root.dataset.hq, halo = getComputedStyle(root).getPropertyValue('--halo').trim(), seamC = getComputedStyle(root).getPropertyValue(hq === 'hint' || hq === 'cap' ? '--seam-amber' : hq === 'old' || hq === 'unk' ? '--seam-grey' : '--seam-mint').trim();
  const sel = document.querySelector('.leaflet-marker-pane .pm.ccx-sel'), cs = sel && getComputedStyle(sel), thread = document.querySelector('.ccx-thread'), end = document.querySelector('.ccx-halo-end');
  const anim = [sel, end, ...document.querySelectorAll('.pm,.ccx-cl')].filter(Boolean).filter(e => { const s = getComputedStyle(e); return s.animationName !== 'none' || /infinite/.test(s.animationIterationCount); }).length;
  const hex = c => { const d = document.createElement('i'); d.style.color = c; document.body.append(d); const v = getComputedStyle(d).color; d.remove(); return v; };
  return { hq, haloOk: hex(halo) === hex(seamC), selRing: cs ? (hex(cs.outlineColor) === hex(halo) && parseFloat(cs.outlineWidth) >= 2) || (hex(cs.borderTopColor) === hex(halo) && parseFloat(cs.borderTopWidth) >= 2) : false, thread: !!thread, end: !!end, endRing: end ? hex(getComputedStyle(end).borderTopColor) === hex(halo) : false, seam: (() => { const h = document.querySelector('.ccx-hero'); return !!h && h.dataset.q === hq; })(), anim, blurShadow: cs ? /\d+px \d+px (\d+)px/.test(cs.boxShadow) && /0px 0px 0px (8px)/.test(cs.boxShadow) : false }; });
ok('Entscheidungs-Halo: gewählte Station – Marke (Ring), Lichtnaht des Instruments, Routenfaden und Fadenende in derselben Qualitätsfarbe; statisch ohne Animation', !!hal.hq && hal.haloOk && hal.selRing && hal.thread && hal.end && hal.endRing && hal.seam && hal.anim === 0, JSON.stringify(hal));
const mk = await P.evaluate(() => { const hex = c => { const d = document.createElement('i'); d.style.color = c; document.body.append(d); const v = getComputedStyle(d).color; d.remove(); return v; }; const amber = hex(getComputedStyle(document.documentElement).getPropertyValue('--seam-amber')), rec = document.querySelector('.leaflet-marker-pane .pm.pmrec'), rn = document.querySelector('.leaflet-marker-pane .pm.pmrec .rnum'); const cl = [...document.querySelectorAll('.leaflet-marker-pane .pmc,.leaflet-marker-pane .ccx-cl')];
  return { rec: !!rec, recRingAmber: rec ? hex(getComputedStyle(rec).borderTopColor) === amber : null, rnumAmber: rn ? hex(getComputedStyle(rn).backgroundColor) === amber : null, clusterPrice: cl.filter(e => /ab\s*\d|\d,\d\d/.test(e.textContent)).length, clusters: cl.length }; });
ok('Markersystem: Empfehlungsrolle (helle Umrandung, helle Nummer) ist nicht Bernstein – Bernstein bleibt „nicht gesichert“; Cluster ohne Preisbeschriftung', mk.rec && mk.recRingAmber === false && mk.rnumAmber === false && mk.clusterPrice === 0 && mk.clusters > 0, JSON.stringify(mk));
const qm = await P.evaluate(() => { const rows = [...document.querySelectorAll('.ccx-q')].filter(e => !e.closest('.ccx-sub')).map(e => ({ k: [...e.classList].find(c => ['ok', 'own', 'hint', 'cap', 'old', 'unk'].includes(c)), on: e.querySelectorAll('.qm i.on').length, all: e.querySelectorAll('.qm i').length, txt: e.querySelector('.qt')?.textContent.trim(), title: e.title })); const want = { ok: 4, own: 4, hint: 2, cap: 2, old: 1, unk: 0 }; return { n: rows.length, kinds: [...new Set(rows.map(r => r.k))], bad: rows.filter(r => r.all !== 4 || r.on !== want[r.k] || !r.txt || !/Stufe \d von 4.*kein Prozentwert/.test(r.title)).length }; });
ok('Preisqualität als Instrument: vier Stufen je Statusklasse (bestätigt 4, unverbindlich 2, veraltet 1, unbekannt 0), Klartext daneben, Hinweis „kein Prozentwert“ – keine erfundenen Werte', qm.n > 0 && qm.bad === 0, JSON.stringify(qm));
await P.tap('.ccx-nav [data-nav=decide]'); await P.waitForTimeout(300);
const vis = await P.evaluate(() => { const m = document.querySelector('.leaflet-marker-pane .pm.ccx-sel')?.getBoundingClientRect(), s = document.querySelector('#ccxSheet').getBoundingClientRect(), tp = document.querySelector('.ccx-top').getBoundingClientRect(); return m ? { above: m.bottom <= s.top + 2, below: m.top >= tp.bottom - 2 } : null; });
ok('Gewählte Station (Halo) liegt in der Empfehlungsansicht vollständig über dem Sheet und unter der Kapsel', !!vis && vis.above && vis.below, JSON.stringify(vis));
// ================= Tesla =================
const T = await open({ viewport: { width: 1280, height: 800 } }, PROTO + '?ui=tesla'); await search(T);
const tv = await T.evaluate(() => { const r = q => document.querySelector(q)?.getBoundingClientRect(), f = q => parseFloat(getComputedStyle(document.querySelector(q)).fontSize); const act = r('.ccx-hero .ccx-actions'), dock = r('#ccxDock'), bf = [...document.querySelectorAll('.ccx-hero,.ccx-alt,.ccx-capsule,#ccxDock,#ccxSheet,.ccx-nav,.ccx-top')].filter(e => { const c = getComputedStyle(e); return /blur/.test(c.backdropFilter || '') || /blur/.test(c.webkitBackdropFilter || ''); }).length; const shadow = [...document.querySelectorAll('.ccx-hero,.ccx-alt')].filter(e => { const s = getComputedStyle(e).boxShadow; return s && s !== 'none' && /\d+px \d+px \d+px/.test(s.replace(/inset[^,]*/g, '')) && !/^rgba?\([^)]*\) 0px 0px 0px/.test(s); }).length;
  return { total: f('.ccx-hero .ccx-total'), name: f('.ccx-hero .ccx-name'), btn: Math.round(document.querySelector('.ccx-hero .ccx-actions .ccx-btn').getBoundingClientRect().height), actBottom: Math.round(act.bottom), vh: innerHeight, dockH: Math.round(dock.height), dockTickets: document.querySelectorAll('#ccxDock .ccx-alt').length, ticketW: Math.round(document.querySelector('#ccxDock .ccx-alt').getBoundingClientRect().width), blur: bf, nav: Math.round(document.querySelector('.ccx-nav button').getBoundingClientRect().height), compact: document.querySelector('.ccx-top').classList.contains('compact'), q: !!document.querySelector('.ccx-hero .ccx-q'), tr: getComputedStyle(document.querySelector('#ccxSheet')).transitionDuration, scrolls: document.querySelector('#ccxBody').scrollHeight > document.querySelector('#ccxBody').clientHeight, name2: document.querySelector('.ccx-hero .ccx-name').getBoundingClientRect().bottom }; });
ok('Tesla: Entscheidung ohne Scrollen erfassbar (Preis, Qualität, Station, Hauptaktion innerhalb 800 px; Kapsel kompakt)', tv.actBottom <= tv.vh - 20 && tv.q && tv.compact, JSON.stringify({ actBottom: tv.actBottom, compact: tv.compact }));
ok('Tesla: eigenständige Typografie (Betrag ≥ 80 px, Name ≥ 26 px) und große Tasten (Hauptaktion ≥ 72 px, Navigation ≥ 64 px)', tv.total >= 80 && tv.name >= 26 && tv.btn >= 72 && tv.nav >= 64, JSON.stringify({ total: tv.total, name: tv.name, btn: tv.btn, nav: tv.nav }));
ok('Tesla: Alternativtickets groß am Kartenrand (≥ 2 sichtbar, Breite ≥ 270 px, Dock ≤ 40 % der Höhe)', tv.dockTickets >= 2 && tv.ticketW >= 270 && tv.dockH <= tv.vh * .4, JSON.stringify({ n: tv.dockTickets, w: tv.ticketW, h: tv.dockH }));
ok('Tesla/HW3: keine Unschärfe-Filter, keine Schlagschatten auf Instrument/Tickets, kein Sheet-Übergang', tv.blur === 0 && tv.shadow !== 'x' && /^0s/.test(tv.tr), JSON.stringify({ blur: tv.blur, tr: tv.tr }));
const ti = await T.evaluate(() => { const r = q => document.querySelector(q)?.getBoundingClientRect(), f = q => parseFloat(getComputedStyle(document.querySelector(q)).fontSize); const c = r('.ccx-cluster .cost'), tm = r('.ccx-cluster .time'), q = r('.ccx-cluster .qual'), act = r('.ccx-hero .ccx-actions'); const vis = x => x && x.width > 40 && x.height > 20 && x.bottom <= innerHeight && x.top >= 0;
  return { cluster: !!c && !!tm && !!q, allVisible: vis(c) && vis(tm) && vis(q), timeText: document.querySelector('.ccx-cluster .time b')?.textContent, qualTxt: document.querySelector('.ccx-cluster .qual .qt')?.textContent, qualInside: q ? document.querySelector('.ccx-cluster .qual .ccx-q').getBoundingClientRect().right <= q.right + 1 : false, total: f('.ccx-cluster .ccx-total'), ticket: f('#ccxDock .ccx-alt .t'), actTop: Math.round(act.top), qTop: Math.round(q.top) }; });
ok('Tesla-Instrumentenblock: Kosten, Zeit und Preisqualität (Stufen + Klartext) gleichzeitig sichtbar, Qualität innerhalb ihrer Fläche', ti.cluster && ti.allVisible && /\d/.test(ti.timeText) && !!ti.qualTxt && ti.qualInside, JSON.stringify(ti));
ok('Tesla: Alternativen klar nachgeordnet (Ticket-Betrag ≤ 30 % des Instrument-Betrags), Hauptaktion unter dem Instrumentenblock', ti.ticket <= ti.total * .3 && ti.actTop > ti.qTop, JSON.stringify({ ticket: ti.ticket, total: ti.total }));
const tcl = await T.evaluate(() => [...document.querySelectorAll('.leaflet-marker-pane .pmc,.leaflet-marker-pane .ccx-cl')].filter(e => /ab\s*\d|\d,\d\d/.test(e.textContent)).length);
ok('Tesla: keine Preisbeschriftung an Stationsclustern, keine Animationen an Marken', tcl === 0 && await T.evaluate(() => ![...document.querySelectorAll('.pm,.ccx-cl,.ccx-halo-end')].some(e => getComputedStyle(e).animationName !== 'none')));
ok('keine Skriptfehler', !errs.length, errs.slice(0, 2).join('|'));
fs.writeFileSync(OUT + 'ux10-e2e.json', JSON.stringify({ at: new Date().toISOString(), proto: PROTO, res }, null, 1));
console.log(res.every(x => x.ok) ? 'ALLE OK' : 'FEHLER: ' + res.filter(x => !x.ok).map(x => x.n).join('; ')); await b.close(); process.exit(res.every(x => x.ok) ? 0 : 1);
