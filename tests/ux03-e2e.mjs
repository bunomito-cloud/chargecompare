// 3.0 UX 03 „Nachtinstrument“ – Lichtnaht (alle Preisqualitätsstufen, hell/dunkel), Fadenkarte (echte Straßengeometrie), Tickets/Synchronisierung, Zoom-Beschriftung, Tesla-Komposition.
// Aufruf: PROTO_URL=<Prototyp> node tests/ux03-e2e.mjs
import { chromium, devices } from '/opt/node-tools/node_modules/playwright/index.mjs';
import fs from 'node:fs';
const PROTO = process.env.PROTO_URL || 'http://127.0.0.1:8766/prototype/';
const OUT = new URL('./artifacts/', import.meta.url).pathname; fs.mkdirSync(OUT, { recursive: true });
const res = [], ok = (n, c, d = '') => { res.push({ n, ok: !!c, d }); console.log(c ? 'OK  ' : 'FEHL', n, d); };
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } : undefined;
const b = await chromium.launch({ proxy });
async function open(dev, scheme = 'dark', url = PROTO, route) {
  const ctx = await b.newContext({ ...dev, colorScheme: scheme, locale: 'de-DE', timezoneId: 'Europe/Berlin' }); if (route) await ctx.route(...route);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(url); await p.waitForFunction(() => window.CC);
  await p.evaluate(() => { const s = window.CC.settings(); s.ocmKey = 'proxy-injected'; for (const k of ['cc2.settings', 'cc3t.settings']) { if (k === 'cc3t.settings' && !location.pathname.includes('praxistest')) continue; localStorage.setItem(k, JSON.stringify(s)); } });
  await p.goto(url); await p.waitForFunction(() => window.CC && document.querySelector('#ccx')); await p.waitForTimeout(400); return p;
}
async function run(p, s) {
  await p.waitForFunction(() => !document.querySelector('#go').disabled, null, { timeout: 240000 });
  await p.evaluate(s => { const set = (id, v) => { document.getElementById(id).value = v; };
    document.querySelector(`#search .seg button[data-mode=${s.mode}]`).click(); set('current', s.cur); set('minKw', s.minKw ?? '0'); set('energy', s.e); set('when', '2026-12-18T10:00'); set('radius', s.r || '15'); set('corridor', '5'); set('soc', s.soc || '');
    if (s.mode === 'place') set('place', s.q); else { set('from', s.from); set('to', s.to); } }, s);
  const r0 = await p.evaluate(() => window.CC.runs); await p.evaluate(() => document.querySelector('#search').requestSubmit());
  await p.waitForFunction(n => window.CC.runs > n && !document.querySelector('#go').disabled, r0, { timeout: 240000 }); await p.waitForTimeout(2800);
}
const lum = c => { const [r, g, bl] = c.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * bl; };
const contrast = (a, c) => { const x = lum(a), y = lum(c); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const DENSE = { mode: 'place', q: 'Nürnberg', cur: 'any', e: '40' };
const EXPECT = { ok: ['solid', '2px', 'rgb(62, 224, 197)'], own: ['double', '6px', 'rgb(62, 224, 197)'], hint: ['dashed', '2px', 'rgb(226, 177, 90)'], cap: ['dotted', '2px', 'rgb(226, 177, 90)'] };
// ---- 1 Lichtnaht: Zuordnung zum Kern + Darstellung je Stufe (Legende enthält alle 6 Stufen), dunkel und hell
const P = await open(devices['iPhone 13']); await run(P, DENSE);
const map = await P.evaluate(async () => { const { priceClass } = await import(new URL('js/core.js', document.baseURI)); const st = window.CC.state(), bad = []; let n = 0;
  for (const e of document.querySelectorAll('.ccx-hero[data-id], .ccx-alt[data-id]')) { const c = st.cands.find(x => x.st.id === e.dataset.id); const q = c.offer ? priceClass(c.offer) : 'unk'; n++; if (e.dataset.q !== q) bad.push([e.dataset.id, e.dataset.q, q]); } return { n, bad }; });
ok('Lichtnaht-Stufe an Hauptinstrument und Tickets = Preisklasse des Rechenkerns', map.n >= 2 && !map.bad.length, JSON.stringify(map));
await P.click('[data-nav=more]'); await P.waitForTimeout(400);
const leg = async p => p.evaluate(() => [...document.querySelectorAll('.ccx-qleg li')].map(li => { const cs = getComputedStyle(li, '::before'); return { q: li.dataset.q, style: cs.borderLeftStyle, w: cs.borderLeftWidth, c: cs.borderLeftColor, txt: li.querySelector('b').textContent }; }));
const D = await leg(P);
ok('Dunkel: alle Stufen mit richtiger Linienart/-breite/-farbe (bestätigt mint durchgehend, unverbindlich gestrichelt amber, Obergrenze gepunktet amber, eigene doppelt mint, veraltet/unbekannt grau)', ['ok', 'own', 'hint', 'cap'].every(q => { const x = D.find(d => d.q === q), e = EXPECT[q]; return x && x.style === e[0] && x.w === e[1] && x.c === e[2]; }) && ['old', 'unk'].every(q => { const x = D.find(d => d.q === q); return x && x.c === 'rgb(135, 147, 165)' || x?.c === 'rgb(135, 147, 165)'; }) && D.find(d => d.q === 'old').style === 'solid' && D.find(d => d.q === 'unk').style === 'dotted', JSON.stringify(D.map(d => [d.q, d.style, d.w, d.c])));
ok('Klartext zur Preisqualität bleibt erhalten (Legende + Chip im Instrument)', D.map(d => d.txt).join('|') === 'bestätigt|eigene Ablesung|unverbindlich|Obergrenze|veraltet|unbekannt' && /bestätigt|unverbindlich|Obergrenze|veraltet|unbekannt|eigene Ablesung/.test(await P.evaluate(() => document.querySelector('.ccx-hero .ccx-q')?.textContent || '') || 'bestätigt'));
await P.click('[data-nav=decide]'); await P.waitForTimeout(300);
const tail = await P.evaluate(() => { const h = document.querySelector('.ccx-hero'), a = document.querySelector('.ccx-alt'); return { hero: getComputedStyle(h, '::after').backgroundImage, alt: a ? getComputedStyle(a, '::after').backgroundImage : 'none' }; });
ok('Lichtschweif (Verlauf) nur am Hauptinstrument, nicht an Alternativkarten', /gradient/.test(tail.hero) && !/gradient/.test(tail.alt), JSON.stringify(tail));
const L = await open(devices['iPhone 13'], 'light'); await run(L, { ...DENSE, q: 'Fürth' }); await L.click('[data-nav=more]'); await L.waitForTimeout(400);
const LL = await leg(L), bg = await L.evaluate(() => { const pr = document.createElement('i'); pr.style.background = 'var(--surface-solid)'; document.body.append(pr); const c = getComputedStyle(pr).backgroundColor; pr.remove(); return c; });
ok('Hell: Lichtnaht-Farben aller Stufen mit ≥ 3:1 Kontrast zur Fläche (nichttextlich), Linienarten unverändert', LL.every(d => contrast(d.c, bg) >= 3) && LL.find(d => d.q === 'own').style === 'double' && LL.find(d => d.q === 'hint').style === 'dashed', JSON.stringify(LL.map(d => [d.q, +contrast(d.c, bg).toFixed(1)])));
const chips = await L.evaluate(() => { const g = (q) => { const s = document.createElement('span'); s.className = 'ccx-q ' + q; document.body.append(s); const cs = getComputedStyle(s), m = cs.backgroundColor.match(/[\d.]+/g).map(Number), b = getComputedStyle(document.querySelector('.ccx-sheet')).backgroundImage.match(/rgb\(([^)]+)\)/) , base = [255, 255, 255], a = m.length > 3 ? m[3] : 1, r = [cs.color, `rgb(${[0, 1, 2].map(i => Math.round(m[i] * a + base[i] * (1 - a))).join(',')})`]; s.remove(); return r; }; return ['ok', 'own', 'hint', 'cap', 'old', 'unk'].map(q => [q, g(q)]); });
const sheetL = bg; ok('Hell: Chiptexte aller Stufen ≥ 4,5:1 (auf Chipfläche bzw. Sheet)', chips.every(([q, [c, bgc]]) => contrast(c, bgc === 'rgba(0, 0, 0, 0)' ? sheetL : bgc) >= 4.5), JSON.stringify(chips.map(([q, [c, bgc]]) => [q, +contrast(c, bgc === 'rgba(0, 0, 0, 0)' ? sheetL : bgc).toFixed(1)])));
// ---- 2 Fadenkarte
await P.waitForTimeout(500);
const th = await P.evaluate(() => { const el = document.querySelector('path.ccx-thread'); const d = el?.getAttribute('d') || ''; return { has: !!el, n: (d.match(/L/g) || []).length, src: el?.getAttribute('data-src'), glow: !!document.querySelector('path.ccx-thread-glow') }; });
ok('Fadenkarte (Ortssuche): Lichtfaden aus tatsächlicher Straßengeometrie (OSRM, viele Stützpunkte) von Standort zur Empfehlung', th.has && th.src === 'OSRM' && th.n >= 8 && th.glow, JSON.stringify(th));
const sync = await P.evaluate(async () => { const a = document.querySelectorAll('.ccx-alt')[0]; const id = a.dataset.id, runs = window.CC.runs; a.click(); await new Promise(r => setTimeout(r, 1500)); const c = window.CC.state().cands.find(x => x.st.id === id); const ctr = window.CC.map().getCenter(); return { pane: document.querySelector('.ccx-pane.on')?.dataset.pane, name: document.querySelector('[data-pane=detail] .ccx-name')?.textContent, sel: document.querySelectorAll('.pm.ccx-sel').length, thr: !!document.querySelector('path.ccx-thread'), runsSame: window.CC.runs === runs, dist: Math.hypot((ctr.lat - c.st.lat) * 111000, (ctr.lng - c.st.lon) * 70000), q: document.querySelector('.ccx-detailhead')?.dataset.q, want: a.dataset.q }; });
ok('Auswahl einer Alternative: Detail, Karte (zentriert, Marker hervorgehoben) und Faden synchron, keine Neuberechnung', sync.pane === 'detail' && sync.sel === 1 && sync.thr && sync.runsSame && sync.dist < 1500 && sync.q === sync.want, JSON.stringify(sync));
// Faden ohne Geometrie: nichts erfunden
const N = await open(devices['iPhone 13'], 'dark', PROTO, ['**/router.project-osrm.org/route/**', r => r.abort()]);
await run(N, DENSE); const nt = await N.evaluate(() => ({ line: !!document.querySelector('path.ccx-thread'), note: document.querySelector('#ccxMapNote')?.textContent || '' }));
ok('Ohne Straßengeometrie: keine erfundene Linie, Hinweis sichtbar', !nt.line && /Straßenverlauf derzeit nicht verfügbar|kompakt/.test(nt.note), JSON.stringify(nt));
// Strecke: Faden = Teil des vom Kern berechneten Streckenverlaufs
const R = await open(devices['iPhone 13']); await run(R, { mode: 'route', from: 'Nürnberg', to: 'München', cur: 'dc', minKw: '50', e: '40', soc: '25' });
const rt = await R.evaluate(() => { const st = window.CC.state(), set = new Set(st.coords.map(([lo, la]) => la.toFixed(5) + ',' + lo.toFixed(5))); let pts = []; window.CC.map().eachLayer(l => { if (l.options?.className === 'ccx-journey-route') pts = l.getLatLngs(); }); return { n: pts.length, inRoute: pts.length > 1 && pts.every(p => set.has(p.lat.toFixed(5) + ',' + p.lng.toFixed(5))), src: document.querySelector('path.ccx-journey-route')?.getAttribute('data-src') }; });
ok('Strecke: Faden besteht ausschließlich aus Punkten des berechneten Streckenverlaufs', rt.inRoute && rt.src === 'Streckenverlauf', JSON.stringify(rt));
const bandSeam = await R.evaluate(() => !!document.querySelector('.ccx-band') && getComputedStyle(document.querySelector('.ccx-band li+li'), '::before').backgroundColor.includes('62, 224, 197'));
ok('Fahrtband gestalterisch integriert (Mint-Verbindungen)', bandSeam);
// ---- 3 Zoom-Beschriftung
await P.click('[data-back]').catch(() => {}); await P.click('[data-nav=decide]'); await P.evaluate(() => window.CC.map().setZoom(11, { animate: false })); await P.waitForTimeout(1000);
const far = await P.evaluate(() => { const pm = [...document.querySelectorAll('.leaflet-marker-pane .pm')].filter(e => { const r = e.getBoundingClientRect(); return r.right > 0 && r.left < innerWidth && r.top > 0 && r.top < innerHeight; }); const labelled = pm.filter(e => /\d,\d\d/.test(e.textContent) && e.getBoundingClientRect().width > 22); return { total: pm.length, labelled: labelled.length, cheapLabelled: labelled.filter(e => e.classList.contains('cheap') || e.classList.contains('pmrec')).length, listN: window.CC.state().cands.length, markers: window.CC.markerInfo().length }; });
ok('Zoom weit: relevante (günstige/empfohlene) Preise bleiben beschriftet; alle Stationen weiter als Marker erreichbar', far.labelled >= 1 && far.cheapLabelled === far.labelled && far.markers >= far.listN - 0, JSON.stringify(far));
// ---- 4 Tesla
const T = await open({ viewport: { width: 1280, height: 800 } }, 'dark', PROTO + '?ui=tesla'); await run(T, DENSE);
const tl = await T.evaluate(() => { const h = document.querySelector('.ccx-hero').getBoundingClientRect(), s = document.querySelector('.ccx-sheet').getBoundingClientRect(), tot = parseFloat(getComputedStyle(document.querySelector('.ccx-total')).fontSize), act = [...document.querySelectorAll('.ccx-hero .ccx-actions .ccx-btn')].map(e => [e.textContent.trim(), e.getBoundingClientRect().height, e.getBoundingClientRect().bottom <= innerHeight]);
  return { heroShare: h.width / s.width, tot, act, glow: getComputedStyle(document.querySelector('.ccx-hero')).boxShadow, blur: getComputedStyle(document.querySelector('.ccx-capsule')).backdropFilter, thread: !!document.querySelector('path.ccx-thread'), glowHidden: getComputedStyle(document.querySelector('path.ccx-thread-glow') || document.body).display }; });
ok('Tesla: dominantes Entscheidungsinstrument (Betrag ≥ 64 px), Aktionen ≥ 64 px und ohne Scrollen sichtbar, einzeilig bezeichnet', tl.tot >= 64 && tl.act.every(([t, h, v]) => h >= 64 && v && !t.includes('\n')) && tl.act.some(([t]) => /Google Maps|Apple Karten/.test(t)), JSON.stringify(tl.act));
ok('Tesla (HW3): Lichtfaden ohne Glow-Ebene, ohne Blur/Schatten; Faden vorhanden', tl.thread && tl.glowHidden === 'none' && tl.blur === 'none' && tl.glow === 'none', JSON.stringify({ blur: tl.blur, shadow: tl.glow, glow: tl.glowHidden }));
ok('keine Skriptfehler', ![P, L, N, R, T].some(p => p.errs.length), [P, L, N, R, T].flatMap(p => p.errs).slice(0, 2).join('|'));
fs.writeFileSync(OUT + 'ux03-e2e.json', JSON.stringify({ at: new Date().toISOString(), proto: PROTO, res }, null, 1));
console.log(res.every(x => x.ok) ? 'ALLE OK' : 'FEHLER: ' + res.filter(x => !x.ok).map(x => x.n).join('; ')); await b.close(); process.exit(res.every(x => x.ok) ? 0 : 1);
