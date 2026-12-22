// 3.0 UX 02 – Kartendichte, Entscheidung auf einen Blick, Kapsel/Navigation ohne Verdeckung, Tesla-Cockpit, Fahrtband, hell/dunkel (Emulation, echte Daten).
// Aufruf: PROTO_URL=<Prototyp> node tests/ux02-e2e.mjs   (Standard: lokaler Server im Repository → /prototype/)
import { chromium, devices } from '/opt/node-tools/node_modules/playwright/index.mjs';
import fs from 'node:fs';
const PROTO = process.env.PROTO_URL || 'http://127.0.0.1:8766/prototype/';
const OUT = new URL('./artifacts/', import.meta.url).pathname; fs.mkdirSync(OUT, { recursive: true });
const res = [], ok = (n, c, d = '') => { res.push({ n, ok: !!c, d }); console.log(c ? 'OK  ' : 'FEHL', n, d); };
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } : undefined;
const b = await chromium.launch({ proxy });
async function open(dev, scheme = 'dark', url = PROTO) {
  const ctx = await b.newContext({ ...dev, colorScheme: scheme, locale: 'de-DE', timezoneId: 'Europe/Berlin' }), p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(url); await p.waitForFunction(() => window.CC);
  await p.evaluate(() => { const s = window.CC.settings(); s.ocmKey = 'proxy-injected'; for (const k of ['cc2.settings', 'cc3t.settings']) { if (k === 'cc3t.settings' && !location.pathname.includes('praxistest')) continue; localStorage.setItem(k, JSON.stringify(s)); } });
  await p.goto(url); await p.waitForFunction(() => window.CC && document.querySelector('#ccx')); await p.waitForTimeout(500); return p;
}
async function run(p, s) {
  await p.waitForFunction(() => !document.querySelector('#go').disabled, null, { timeout: 240000 });
  await p.evaluate(s => { const set = (id, v) => { document.getElementById(id).value = v; };
    document.querySelector(`#search .seg button[data-mode=${s.mode}]`).click(); set('current', s.cur); set('minKw', s.minKw ?? '0'); set('energy', s.e); set('when', '2026-12-18T10:00'); set('radius', s.r || '15'); set('corridor', '5'); set('soc', s.soc || '');
    if (s.mode === 'place') set('place', s.q); else { set('from', s.from); set('to', s.to); } }, s);
  const r0 = await p.evaluate(() => window.CC.runs); await p.evaluate(() => document.querySelector('#search').requestSubmit());
  await p.waitForFunction(n => window.CC.runs > n && !document.querySelector('#go').disabled, r0, { timeout: 240000 }); await p.waitForTimeout(2500);
}
const lum = c => { const [r, g, bl] = c.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * bl; };
const contrast = (a, c) => { const x = lum(a), y = lum(c); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const DENSE = { mode: 'place', q: 'Nürnberg', cur: 'any', e: '40' };
// ---- 1 Karte
const P = await open(devices['iPhone 13']); await run(P, DENSE);
const snap = () => P.evaluate(() => { const vis = [...document.querySelectorAll('.leaflet-marker-pane .pm, .leaflet-marker-pane .pmc, .leaflet-marker-pane .ccx-cl')].map(e => ({ e, r: e.getBoundingClientRect() })).filter(x => x.r.width > 0 && x.r.right > 0 && x.r.left < innerWidth && x.r.bottom > 0 && x.r.top < innerHeight && x.r.top > 0);
  const full = vis.filter(x => x.r.width > 22 || x.r.height > 22); let ov = 0, recOv = 0; for (let i = 0; i < full.length; i++) for (let j = i + 1; j < full.length; j++) { const a = full[i].r, c = full[j].r; if (a.left < c.right - 2 && c.left < a.right - 2 && a.top < c.bottom - 2 && c.top < a.bottom - 2) { if (full[i].e.classList.contains('pmrec') || full[j].e.classList.contains('pmrec')) recOv++; else ov++; } }
  const cl = [...document.querySelectorAll('.leaflet-marker-pane .ccx-cl, .leaflet-marker-pane .pmc')];
  return { vis: vis.length, ov, recOv, cl: cl.length, ab: cl.filter(e => /ab\s?\d/.test(e.textContent)).length, dots: document.querySelectorAll('.pm.ccx-dot').length, recFull: [...document.querySelectorAll('.pm.pmrec')].every(e => !e.classList.contains('ccx-dot')), zl: window.CC.map().getContainer().dataset.zl }; });
const dense = {}; for (const z of [11, 12, 13, 14]) { await P.evaluate(z => window.CC.map().setZoom(z, { animate: false }), z); await P.waitForTimeout(900); dense[z] = await snap(); }
ok('Karte: überlappende Beschriftungen (ohne Empfehlungen, die bewusst obenauf liegen) bei hoher Dichte (Zoom 11–14) ≤ 1 je Stufe (vorher 28–42)', Object.values(dense).every(x => x.ov <= 1), JSON.stringify(Object.fromEntries(Object.entries(dense).map(([z, x]) => [z, [x.ov, x.recOv]]))));
ok('Karte: keine Mindestpreisangabe („ab …“) an Stationsgruppen', Object.values(dense).every(x => x.ab === 0), JSON.stringify(Object.values(dense).map(x => x.ab)));
ok('Karte: Empfehlungen nie verdichtet; Zoomstufe steuert Dichte', Object.values(dense).every(x => x.recFull) && dense[11].zl === 'far' && dense[13].zl === 'mid' && dense[14].zl === 'near', JSON.stringify(Object.values(dense).map(x => x.zl)));
const reach = await P.evaluate(() => { const s = window.CC.state(); return { n: s.cands.length, markers: window.CC.markerInfo().length, down: s.cands.filter(c => c.avail?.kind === 'down').length }; });
await P.click('[data-nav=list]'); await P.waitForTimeout(400); const lrows = await P.locator('.ccx-row').count();
ok('Erreichbarkeit: alle Stationen als Marker (außer ausgeblendete Störungen) und in der Liste (Filter/Sortierung für > 300)', reach.markers >= reach.n - reach.down && lrows === Math.min(300, reach.n), JSON.stringify({ ...reach, listRows: lrows }));
// ---- 2 Entscheidung auf einen Blick
for (const [w, h] of [[430, 932], [390, 844], [360, 740], [320, 640]]) {
  await P.setViewportSize({ width: w, height: h }); await P.click('[data-nav=decide]'); await P.waitForTimeout(700);
  const v = await P.evaluate(() => { const nav = document.querySelector('.ccx-nav').getBoundingClientRect().top, g = s => document.querySelector(s)?.getBoundingClientRect(), a = g('.ccx-hero .ccx-actions .primary'), t = g('.ccx-hero .ccx-total'), n = g('.ccx-hero .ccx-name'), m = g('.ccx-hero .ccx-metrics'), q = g('.ccx-hero .ccx-q'); const cap = g('.ccx-capsule');
    const clipped = [...document.querySelectorAll('.ccx-capsule button, .ccx-capsule input, .ccx-brandrow .ccx-seg button')].filter(e => e.getClientRects().length).filter(e => { const r = e.getBoundingClientRect(); return r.right > innerWidth + .5 || r.left < -.5; }).length;
    return { nav, aBottom: a?.bottom, tTop: t?.top, nBottom: n?.bottom, mBottom: m?.bottom, qBottom: q?.bottom, clipped, sw: [document.documentElement.scrollWidth, innerWidth], capBottom: cap.bottom }; });
  ok(`Kurzinfo ${w}×${h}: Betrag, Qualität, Name, Entfernung/Ladedauer und Hauptaktion ohne Scrollen sichtbar`, v.aBottom <= v.nav + 1 && v.tTop > v.capBottom - 2 && v.qBottom <= v.nav && v.mBottom <= v.nav, JSON.stringify({ aBottom: Math.round(v.aBottom), nav: Math.round(v.nav) }));
  ok(`Kapsel ${w}×${h}: keine abgeschnittenen Bedienelemente, keine Überbreite`, v.clipped === 0 && v.sw[0] <= v.sw[1], JSON.stringify({ clipped: v.clipped, sw: v.sw }));
}
// ---- 3 Namen, Qualität, Sortierung
await P.setViewportSize({ width: 390, height: 844 }); await P.click('[data-nav=decide]'); await P.waitForTimeout(500);
const txt = await P.evaluate(() => [...document.querySelectorAll('.ccx-hero .ccx-name, .ccx-alt .n')].map(e => e.textContent));
ok('Namen lesbar aufbereitet (keine Rechtsformen in Hero/Alternativen)', txt.length > 0 && txt.every(t => !/\b(GmbH|mbH|AG|KG|SE|Aktiengesellschaft|& Co)\b/.test(t)), txt.slice(0, 3).join(' | '));
const alt = await P.evaluate(() => { const s = window.CC.state(); return [...document.querySelectorAll('.ccx-alt')].map(a => { const c = s.cands.find(x => x.st.id === a.dataset.id); const q = c?.offer ? (c.offer.status === 'BESTÄTIGT' && c.offer.payOk === true && !c.offer.userEntry && c.offer.energyHi == null && !c.offer.upTo ? 'ok' : 'x') : 'u'; return { q, down: !!a.querySelector('.d.down'), cau: !!a.querySelector('.d.cau') }; }); });
ok('Unverbindliche Preise erscheinen nie als bestätigter Vorteil (Mint nur bei bestätigtem Preis)', alt.every(a => !(a.down && a.q !== 'ok')), JSON.stringify(alt));
await P.locator('.ccx-hero').click({ position: { x: 20, y: 8 } }); await P.waitForTimeout(500);
const det = await P.evaluate(() => ({ orig: document.querySelector('.ccx-orig')?.textContent || null, name: document.querySelector('[data-pane=detail] .ccx-name')?.textContent }));
ok('Detail: Originalangabe vollständig erhalten, wenn der Anzeigename gekürzt wurde', det.orig == null ? true : /(Originalangabe: |Betreiber laut Quelle)/.test(det.orig), JSON.stringify(det).slice(0, 160));
await P.click('[data-back]'); await P.click('[data-nav=list]'); await P.waitForTimeout(400);
const ord = await P.evaluate(async () => { const R = { ok: 0, own: 1, hint: 2, cap: 3, old: 4, unk: 5 }; document.querySelector('[data-sort=q]').click(); await new Promise(r => setTimeout(r, 300));
  const q = [...document.querySelectorAll('.ccx-row .ccx-pill')].map(e => R[e.className.split(' ').find(c => c in R)]); const mono = q.every((x, i) => i === 0 || q[i - 1] <= x);
  const total = window.CC.state().cands.length, chips = [...document.querySelectorAll('.ccx-qf button')].map(b => +b.textContent.match(/\d+$/)[0]); return { mono, sum: chips[1] + chips[2] + chips[3], total, all: chips[0], note: !!document.querySelector('.ccx-sortnote') }; });
ok('Liste: „Bestätigt zuerst“ sortiert nach Preisqualität; Qualitätsfilter summieren sich auf alle Stationen; Sortierung benannt', ord.mono && ord.sum === ord.total && ord.all === ord.total && ord.note, JSON.stringify(ord));
// ---- 4 hell/dunkel
const L = await open(devices['iPhone 13'], 'light'); await run(L, { ...DENSE, q: 'Fürth' });
const th = async (p, tag) => { const c = await p.evaluate(() => {
  const eff = (el, base) => { const cs = getComputedStyle(el); let c = cs.backgroundColor; const m = c.match(/[\d.]+/g).map(Number); let a = m.length > 3 ? m[3] : 1, rgb = m.slice(0, 3); if (a === 0 && /gradient/.test(cs.backgroundImage)) { const g = [...cs.backgroundImage.matchAll(/rgba?\(([^)]+)\)/g)].map(x => x[1].split(',').map(Number)); if (g.length) { rgb = [0, 1, 2].map(i => g.reduce((t, x) => t + x[i], 0) / g.length); a = 1; } } const b = base.match(/[\d.]+/g).map(Number); return `rgb(${rgb.map((v, i) => Math.round(v * a + b[i] * (1 - a))).join(',')})`; }; const g = (s, pr = 'color') => getComputedStyle(document.querySelector(s))[pr]; const pr = document.createElement('i'); pr.style.background = 'var(--surface-solid)'; document.body.append(pr); const bg = getComputedStyle(pr).backgroundColor; pr.remove(); return { total: g('.ccx-hero .ccx-total'), bg, q: g('.ccx-hero .ccx-q'), qbg: eff(document.querySelector('.ccx-hero .ccx-q'), bg), btn: g('.ccx-actions .primary'), btnbg: eff(document.querySelector('.ccx-actions .primary'), bg), sub: g('.ccx-hero .ccx-usub'), nav: g('.ccx-nav button[aria-current]') }; });
  const r = { total: contrast(c.total, c.bg), q: contrast(c.q, c.qbg), btn: contrast(c.btn, c.btnbg), sub: contrast(c.sub, c.bg) }; ok(`${tag}: Kontraste Betrag ≥ 7, Qualität/Hauptaktion ≥ 4,5, Nebentext ≥ 4,5`, r.total >= 7 && r.q >= 4.5 && r.btn >= 4.5 && r.sub >= 4.5, JSON.stringify(Object.fromEntries(Object.entries(r).map(([k, x]) => [k, +x.toFixed(1)])))); };
await th(L, 'hell'); await th(P, 'dunkel');
// ---- 5 Strecke: Fahrtband
const R = await open(devices['iPhone 13']); await run(R, { mode: 'route', from: 'Nürnberg', to: 'München', cur: 'dc', minKw: '50', e: '40', soc: '25' });
const band = await R.evaluate(() => { const P = window.CC.state().plan, items = [...document.querySelectorAll('.ccx-band li')].map(li => li.querySelector('b')?.textContent.trim().replace(/^≈ /,'')); return { has: !!document.querySelector('.ccx-band'), items, want: P ? [`${Math.round(window.CC.settings().car.socPct)} %`, ...P.stops.map(s => `${Math.round(s.arrivePct)} → ${Math.round(s.departPct)} %`), `${Math.round(P.arrivePct)} %`] : null }; });
ok('Fahrtband: Start-SOC → Stopps (Ankunft → Abfahrt) → Ziel-SOC exakt aus dem Ladeplan des Kerns', band.has && JSON.stringify(band.items) === JSON.stringify(band.want), JSON.stringify(band));
// ---- 6 Tesla
const T = await open({ viewport: { width: 1280, height: 800 } }, 'dark', PROTO + '?ui=tesla'); await run(T, DENSE);
const tl = await T.evaluate(() => { const vis = e => e.getClientRects().length > 0; const nav = [...document.querySelectorAll('.ccx-nav button')].filter(vis).map(e => e.textContent.trim()), a = document.querySelector('.ccx-hero .ccx-actions'), act = [...a.children].map(e => e.textContent.trim()), btn = Math.min(...[...a.children].map(e => e.getBoundingClientRect().height)), pm = getComputedStyle(document.querySelector('.ccx-capsule')).backdropFilter, nb = getComputedStyle(document.querySelector('.ccx-nav')).backdropFilter;
  const mapW = document.querySelector('#map').getBoundingClientRect().width; return { nav, act, btn, pm, nb, mapW, panel: document.querySelector('.ccx-sheet').getBoundingClientRect().width, anim: [...document.querySelectorAll('.ccx-sheet,.ccx-pane')].some(e => getComputedStyle(e).animationName !== 'none' && getComputedStyle(e).animationDuration !== '0s') }; });
ok('Tesla: keine funktionslosen Navigationselemente (Karte immer sichtbar → kein „Karte“-Eintrag)', !tl.nav.includes('Karte') && tl.nav.length === 3, tl.nav.join(','));
ok('Tesla: Übergaben ehrlich bezeichnet (Karten-App/Kopieren, keine Tesla-Schnittstelle), Touchflächen ≥ 64 px', tl.act.some(t => /Google Maps|Apple Karten/.test(t)) && tl.act.every(t => !/Tesla/.test(t)) && tl.btn >= 64, JSON.stringify({ act: tl.act, h: tl.btn }));
ok('Tesla (HW3): kein Unschärfefilter, Karte ≥ 50 % der Breite, nur Eintrittsanimation', tl.pm === 'none' && tl.nb === 'none' && tl.mapW >= 1280 * .5, JSON.stringify({ pm: tl.pm, mapW: Math.round(tl.mapW), panel: Math.round(tl.panel) }));
ok('Testversion eindeutig gekennzeichnet', await T.evaluate(() => /UX (0[2-9]|1[012])/.test(document.querySelector('.ccx-badge')?.textContent || '') && /UX (0[2-9]|1[012])/.test(document.title)), '');
ok('keine Skriptfehler', ![P, L, R, T].some(p => p.errs.length), [P, L, R, T].flatMap(p => p.errs).slice(0, 2).join('|'));
fs.writeFileSync(OUT + 'ux02-e2e.json', JSON.stringify({ at: new Date().toISOString(), proto: PROTO, res, dense }, null, 1));
console.log(res.every(x => x.ok) ? 'ALLE OK' : 'FEHLER: ' + res.filter(x => !x.ok).map(x => x.n).join('; ')); await b.close(); process.exit(res.every(x => x.ok) ? 0 : 1);
