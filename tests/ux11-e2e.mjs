// 3.0 UX 11 „Premium iOS Cockpit“ – Abnahme Smartphone 320–430 px (Hell/Dunkel), Orts- und Streckenansicht, Kartenfläche, Lesbarkeit/Überlagerung,
// Kontrast (Pixelmessung), Reduced Motion, Preisqualität (unverbindlich nie aufgewertet), Gestenleistung; Tesla-Schutz per Stil-Fingerabdruck.
// Aufruf: PROTO_URL=<Prototyp> node tests/ux11-e2e.mjs   (Tesla-Baseline: tests/artifacts/tesla-baseline-ux10.json, aufgenommen von UX 10)
import { chromium, devices } from '/opt/node-tools/node_modules/playwright/index.mjs';
import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
import { fingerprint, diffFp } from './lib-fingerprint.mjs';
const PROTO = process.env.PROTO_URL || 'http://127.0.0.1:8766/prototype/';
const OUT = new URL('./artifacts/', import.meta.url).pathname; fs.mkdirSync(OUT, { recursive: true });
const res = [], ok = (n, c, d = '') => { res.push({ n, ok: !!c, d }); console.log(c ? 'OK  ' : 'FEHL', n, d); };
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } : undefined;
const b = await chromium.launch({ proxy }); const errs = [];
async function open(w, h, scheme = 'dark', extra = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, userAgent: devices['iPhone 13'].userAgent, colorScheme: scheme, locale: 'de-DE', timezoneId: 'Europe/Berlin', ...extra });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.ctx = ctx;
  await p.goto(PROTO); await p.waitForFunction(() => window.CC);
  await p.evaluate(() => { const s = window.CC.settings(); s.ocmKey = 'proxy-injected'; for (const k of ['cc2.settings', 'cc3t.settings']) { if (k === 'cc3t.settings' && !location.pathname.includes('praxistest')) continue; localStorage.setItem(k, JSON.stringify(s)); } });
  await p.goto(PROTO); await p.waitForFunction(() => window.CC && document.querySelector('#ccx')); await p.waitForTimeout(500); return p;
}
async function search(p, route = false) {
  await p.waitForFunction(() => !document.querySelector('#go').disabled, null, { timeout: 240000 });
  await p.evaluate(r => { const set = (id, v) => { document.getElementById(id).value = v; }; document.querySelector(`#search .seg button[data-mode=${r ? 'route' : 'place'}]`).click(); set('current', r ? 'dc' : 'any'); set('minKw', r ? '50' : '0'); set('energy', '40'); set('when', '2026-12-18T10:00'); set('radius', '15'); set('corridor', '5'); set('soc', r ? '25' : ''); if (r) { set('from', 'Nürnberg'); set('to', 'München'); } else set('place', 'Nürnberg'); }, route);
  const r0 = await p.evaluate(() => window.CC.runs); await p.evaluate(() => document.querySelector('#search').requestSubmit());
  await p.waitForFunction(n => window.CC.runs > n && !document.querySelector('#go').disabled, r0, { timeout: 240000 }); await p.waitForTimeout(3000);
}
// ---- Messungen in der Seite
const geo = p => p.evaluate(() => {
  const R = s => document.querySelector(s)?.getBoundingClientRect(), sh = document.querySelector('#ccxSheet'), sr = sh.getBoundingClientRect(), off = parseFloat(getComputedStyle(sh).getPropertyValue('--off')) || 0, vb = sr.bottom - off, nav = R('.ccx-nav'), cap = R('.ccx-capsule');
  const inside = s => { const r = R(s); return !!r && r.width > 0 && r.top >= sr.top - 1 && r.bottom <= vb + 1 && r.left >= sr.left - 1 && r.right <= sr.right + 1; };
  const cut = [...document.querySelectorAll('.ccx-hero .ccx-total,.ccx-hero .ccx-name,.ccx-hero .ccx-q,.ccx-hero .ccx-q .qt,.ccx-hero .ccx-metric b,.ccx-hero .ccx-actions .ccx-btn,.ccx-hero .ccx-unit')].filter(e => e.scrollWidth > e.clientWidth + 1 || (e.matches('.ccx-name') && e.scrollHeight > e.clientHeight + 1)).map(e => e.className.split(' ')[0]);
  const chips = ['[data-cur=ac]', '[data-cur=dc]', '[data-cur=any]', '.ccx-kwh', '[data-open=filter]'].map(s => R(s)), rowOk = chips.every(r => r && Math.abs(r.top - chips[0].top) < 6 && r.right <= cap.right + 1 && r.left >= cap.left - 1);
  const pm = [...document.querySelectorAll('.leaflet-marker-pane .pm')].filter(e => !e.classList.contains('ccx-dot')).map(e => e.getBoundingClientRect()).filter(r => r.width > 0 && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight);
  let over = 0; for (let i = 0; i < pm.length; i++) for (let j = i + 1; j < pm.length; j++) { const a = pm[i], c = pm[j]; if (a.left < c.right - 2 && c.left < a.right - 2 && a.top < c.bottom - 2 && c.top < a.bottom - 2) over++; }
  return { d: sh.dataset.detent, sheetTop: Math.round(sr.top), vb: Math.round(vb), navTop: Math.round(nav.top), capBottom: Math.round(cap.bottom), vh: innerHeight, vw: innerWidth, hScroll: document.documentElement.scrollWidth > innerWidth, total: inside('.ccx-hero .ccx-total'), name: inside('.ccx-hero .ccx-name'), chip: inside('.ccx-hero .ccx-q'), act: inside('.ccx-hero .ccx-actions .ccx-btn.primary'), actBelowNav: (R('.ccx-hero .ccx-actions')?.bottom ?? 0) <= nav.top, cut, rowOk, capH: Math.round(cap.height), over, nPm: pm.length, heroOverflow: [...document.querySelectorAll('.ccx-hero *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.right > sr.right + 1; }).length };
});
const MIN_FRAC = { 568: .44, 640: .50 };
const lum = c => { const [r, g, bl] = c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * bl; };
const contrast = (a, c) => { const x = lum(a), y = lum(c); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
async function bgOf(p, sel, inner = false) { // Hintergrund an der echten Bildstelle (Pixelmessung): außen = Rand um den Text, innen = häufigste Farbe der eigenen Fläche (Tasten, Chips)
  const box = await p.evaluate(s => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView?.({ block: 'nearest' }); const r = e.getBoundingClientRect(), c = getComputedStyle(e).color; return { x: r.left, y: r.top, w: r.width, h: r.height, c, vis: getComputedStyle(e).display !== 'none' }; }, sel);
  if (!box || !box.vis || box.w < 4 || box.h < 4) return null;
  const clip = inner ? { x: box.x + 2, y: box.y + 2, width: Math.max(2, box.w - 4), height: Math.max(2, box.h - 4) } : { x: Math.max(0, box.x - 3), y: Math.max(0, box.y - 3), width: box.w + 6, height: box.h + 6 };
  const buf = await p.screenshot({ clip });
  const py = "import sys,io,collections\nfrom PIL import Image\nim=Image.open(io.BytesIO(sys.stdin.buffer.read())).convert('RGB');w,h=im.size;px=im.load();c=collections.defaultdict(list)\ninner=sys.argv[1]=='1'\npts=[(x,y) for x in range(0,w,2) for y in range(0,h,2)] if inner else [(x,y) for x in range(w) for y in (0,1,h-2,h-1)]+[(x,y) for y in range(h) for x in (0,1,w-2,w-1)]\nfor x,y in pts:\n  p=px[x,y];c[(p[0]>>4,p[1]>>4,p[2]>>4)].append(p)\nk=max(c,key=lambda q:len(c[q]));v=c[k];print(*[sum(q[i] for q in v)//len(v) for i in range(3)])";
  const rgb = execFileSync('python3', ['-I', '-c', py, inner ? '1' : '0'], { input: buf }).toString().trim().split(' ').map(Number); const tc = box.c.match(/[\d.]+/g).slice(0, 3).map(Number); return { ratio: contrast(tc, rgb), tc, rgb };
}
// =============== 1 Matrix Breite × Höhe × Modus ===============
const MATRIX = [[320, 568, 'dark'], [360, 640, 'dark'], [375, 667, 'dark'], [390, 664, 'dark'], [393, 852, 'dark'], [430, 932, 'dark'], [320, 568, 'light'], [390, 664, 'light'], [430, 932, 'light']];
let ref390;
for (const [w, h, sc] of MATRIX) {
  const p = await open(w, h, sc); await search(p); const g = await geo(p); const tag = `${w}×${h} ${sc === 'dark' ? 'dunkel' : 'hell'}`;
  ok(`[${tag}] Empfehlung (peek): Gesamtkosten, Station, Preisqualität und Hauptaktion ohne Scrollen sichtbar, Aktion über der Navigation`, g.d === 'peek' && g.total && g.name && g.chip && g.act && g.actBelowNav, JSON.stringify({ total: g.total, name: g.name, chip: g.chip, act: g.act }));
  ok(`[${tag}] nichts abgeschnitten/überlaufend (Betrag, Name, Chip, Kennzahlen, Tasten), kein horizontales Scrollen`, !g.hScroll && g.cut.length === 0 && g.heroOverflow === 0, JSON.stringify({ cut: g.cut, hs: g.hScroll, ov: g.heroOverflow }));
  ok(`[${tag}] kompakte Kapsel einzeilig (Suchort, AC/DC/Alle, Energie, Filter in einer Reihe, im Rahmen)`, g.rowOk, `Höhe ${g.capH}`);
  ok(`[${tag}] keine überlappenden Preismarken`, g.over === 0, JSON.stringify({ over: g.over, n: g.nPm }));
  await p.evaluate(() => document.querySelector('[data-nav=map]').click()); await p.waitForTimeout(700); const m = await geo(p);
  const frac = (m.sheetTop - m.capBottom) / m.vh, need = h >= 640 ? MIN_FRAC[640] : MIN_FRAC[568];
  ok(`[${tag}] Kartenposition: ungestörte Kartenfläche ≥ ${Math.round(need * 100)} % der App-Höhe`, m.d === 'min' && frac >= need, `${(frac * 100).toFixed(1)} %`);
  if (w === 390 && sc === 'dark') ref390 = p; else await p.ctx.close();
}
// =============== 2 Kontrast (Pixelmessung) Hell/Dunkel ===============
const INNER = new Set(['.ccx-hero .ccx-btn.primary', '.ccx-hero .ccx-btn:not(.primary)', '.ccx-hero .ccx-q .qt', '.ccx-chips .ccx-seg button:not([aria-pressed=true])']);
for (const [sc, w, h] of [['dark', 390, 664], ['light', 390, 664]]) {
  const p = sc === 'dark' ? ref390 : await open(w, h, sc); if (sc === 'light') await search(p);
  await p.evaluate(() => document.querySelector('[data-nav=decide]').click()); await p.waitForTimeout(700);
  const rows = []; for (const [n, s, min] of [['Gesamtkosten', '.ccx-hero .ccx-total', 4.5], ['Station', '.ccx-hero .ccx-name', 4.5], ['Rolle', '.ccx-hero .ccx-eyebrow .role', 4.5], ['€/kWh', '.ccx-hero .ccx-unit', 4.5], ['Kennzahl-Etikett', '.ccx-hero .ccx-metric span', 4.5], ['Qualität Klartext', '.ccx-hero .ccx-q .qt', 4.5], ['Hauptaktion', '.ccx-hero .ccx-btn.primary', 4.5], ['Nebenaktion', '.ccx-hero .ccx-btn:not(.primary)', 4.5], ['Navigation', '.ccx-nav button:not([aria-current=page]) span', 4.5], ['Navigation aktiv', '.ccx-nav button[aria-current=page] span', 4.5], ['Suchtext', '#place', 4.5], ['Segment', '.ccx-chips .ccx-seg button:not([aria-pressed=true])', 4.5]]) { const r = await bgOf(p, s, INNER.has(s)); rows.push([n, r ? +r.ratio.toFixed(2) : null, min, r ? r.tc.join(',') + '|' + r.rgb.join(',') : '']); }
  const bad = rows.filter(r => r[1] == null || r[1] < r[2]);
  ok(`Kontrast ${sc === 'dark' ? 'dunkel' : 'hell'} (Pixelmessung, WCAG AA 4,5:1): Instrument, Station, Etiketten, Tasten, Navigation, Kapsel`, bad.length === 0, JSON.stringify(bad.length ? bad : rows.map(r => r[1])));
  if (sc === 'light') await p.ctx.close();
}
// =============== 3 Unverbindlich nie aufgewertet (Detail eines unverbindlichen Preises) ===============
{
  const p = ref390; await p.evaluate(() => document.querySelector('[data-nav=list]').click()); await p.waitForTimeout(500);
  const hint = await p.evaluate(async () => { const st = window.CC.state(), c = st.cands.find(x => x.offer && x.cost && x.offer.status !== 'BESTÄTIGT' && !x.offer.userEntry); if (!c) return null; const row = document.querySelector(`.ccx-row[data-id="${CSS.escape(c.st.id)}"]`); if (!row) return { missing: true }; row.click(); await new Promise(r => setTimeout(r, 1300));
    const amber = getComputedStyle(document.querySelector('.ccx')).getPropertyValue('--seam-amber').trim(), mint = getComputedStyle(document.querySelector('.ccx')).getPropertyValue('--seam-mint').trim(); const hex = c => { const d = document.createElement('i'); d.style.color = c; document.body.append(d); const v = getComputedStyle(d).color; d.remove(); return v; };
    const q = document.querySelector('[data-pane=detail] .ccx-q'), small = document.querySelector('[data-pane=detail] .ccx-total small'), head = document.querySelector('[data-pane=detail] .seam');
    return { q: q && [...q.classList].find(k => ['hint', 'cap', 'old', 'unk', 'ok', 'own'].includes(k)), qColor: q && getComputedStyle(q).color, eurColor: small && getComputedStyle(small).color, amber: hex(amber), mint: hex(mint), seam: head?.dataset.q, label: q?.querySelector('.qt')?.textContent, steps: q?.querySelectorAll('.qm i.on').length }; });
  ok('Unverbindliche Preise werden nie aufgewertet: €-Zeichen nicht Mint, Qualitäts-Chip nicht Mint, Stufen ≤ 2, Klartext vorhanden', !!hint && !hint.missing && hint.q !== 'ok' && hint.eurColor !== hint.mint && hint.qColor !== hint.mint && hint.steps <= 2 && !!hint.label, JSON.stringify(hint));
  await p.evaluate(() => document.querySelector('[data-nav=decide]').click()); await p.waitForTimeout(500);
}
// =============== 4 Streckenansicht ===============
{
  const p = await open(390, 664, 'dark'); await search(p, true); const g = await geo(p);
  const top = await p.evaluate(() => ({ compact: document.querySelector('.ccx-top').classList.contains('compact'), brand: document.querySelector('.ccx-brandrow').getBoundingClientRect().height, band: !!document.querySelector('.ccx-band, .ccx-plan'), plan: document.querySelectorAll('.ccx-plan li').length }));
  ok('Strecke: Eingabe nach der Berechnung verdichtet (Kopfzeile eingeklappt), Ladeplan im Sheet, kein horizontales Scrollen, nichts überlappt', top.compact && top.brand === 0 && !g.hScroll && g.over === 0 && g.heroOverflow === 0, JSON.stringify({ top, over: g.over, hs: g.hScroll }));
  await p.evaluate(() => document.querySelector('[data-nav=map]').click()); await p.waitForTimeout(700); const m = await geo(p);
  ok('Strecke, Kartenposition: ungestörte Kartenfläche ≥ 50 %', (m.sheetTop - m.capBottom) / m.vh >= .5, `${(((m.sheetTop - m.capBottom) / m.vh) * 100).toFixed(1)} %`);
  await p.ctx.close();
}
// =============== 5 Reduced Motion ===============
{
  const p = await open(390, 664, 'dark', { reducedMotion: 'reduce' }); await search(p);
  const rm = await p.evaluate(() => ({ tr: getComputedStyle(document.querySelector('#ccxSheet')).transitionDuration, run: document.getAnimations().filter(a => a.playState === 'running' && !(a.effect?.target?.closest?.('.leaflet-container') && a.transitionProperty)).length, thread: getComputedStyle(document.querySelector('.ccx-thread') || document.body).animationName }));
  ok('Reduced Motion: kein Sheet-Übergang, keine laufenden Animationen, kein Fadenzeichnen', /^0s/.test(rm.tr) && rm.run === 0 && rm.thread === 'none', JSON.stringify(rm));
  await p.ctx.close();
}
// =============== 6 Gestenleistung (Vergleich UX 10: p50 16,7 / p95 33,3 ms bei 4× CPU) ===============
{
  const p = ref390; const cdp = await p.ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await p.evaluate(() => { window.__f = []; let l = performance.now(); const t = n => { window.__f.push(n - l); l = n; requestAnimationFrame(t); }; requestAnimationFrame(t); });
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((q, i) => ({ x: q[0], y: q[1], id: i })) });
  for (let k = 0; k < 4; k++) { const y0 = k % 2 ? 220 : 500, y1 = k % 2 ? 500 : 220; await touch('touchStart', [[195, y0]]); for (let i = 1; i <= 24; i++) { await touch('touchMove', [[195, y0 + (y1 - y0) * i / 24]]); await p.waitForTimeout(16); } await touch('touchEnd', []); await p.waitForTimeout(500); }
  const f = await p.evaluate(() => window.__f.slice(5)); f.sort((a, c) => a - c); const p50 = f[Math.floor(f.length * .5)], p95 = f[Math.floor(f.length * .95)];
  ok('Gestenleistung unter 4× CPU-Drosselung nicht schlechter als UX 10 (p50 ≤ 20 ms, p95 ≤ 40 ms)', p50 <= 20 && p95 <= 40, JSON.stringify({ frames: f.length, p50: +p50.toFixed(1), p95: +p95.toFixed(1) }));
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
}
// =============== 7 Dynamische Safari-Höhe (Symbolleiste ein-/ausgeblendet) ===============
{
  const p = ref390; await p.evaluate(() => document.querySelector('[data-nav=decide]').click()); await p.waitForTimeout(600); await p.setViewportSize({ width: 390, height: 750 }); await p.waitForTimeout(700); const a = await geo(p); await p.setViewportSize({ width: 390, height: 664 }); await p.waitForTimeout(700); await p.evaluate(() => document.querySelector('[data-nav=decide]').click()); await p.waitForTimeout(600); const c = await geo(p);
  ok('Dynamische Browserhöhe: Layout passt sich an (Navigation am unteren Rand, Aktion sichtbar) in beiden Höhen', a.navTop > 600 && a.actBelowNav && a.vb <= a.navTop && c.actBelowNav && c.vb <= c.navTop, JSON.stringify({ a: [a.navTop, a.vb, a.actBelowNav, a.d], c: [c.navTop, c.vb, c.actBelowNav, c.d] }));
}
if (ref390) await ref390.ctx.close();
// =============== 8 Tesla unverändert ===============
{
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, locale: 'de-DE', timezoneId: 'Europe/Berlin', colorScheme: 'dark' }), p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(PROTO + '?ui=tesla'); await p.waitForFunction(() => window.CC); await p.evaluate(() => { const s = window.CC.settings(); s.ocmKey = 'proxy-injected'; for (const k of ['cc2.settings', 'cc3t.settings']) { if (k === 'cc3t.settings' && !location.pathname.includes('praxistest')) continue; localStorage.setItem(k, JSON.stringify(s)); } });
  await p.goto(PROTO + '?ui=tesla'); await p.waitForFunction(() => document.querySelector('#ccx')); await search(p);
  const base = JSON.parse(fs.readFileSync(new URL('./artifacts/tesla-baseline-ux10.json', import.meta.url), 'utf8')); const d = diffFp(base, await fingerprint(p));
  ok('Tesla-Ansicht unverändert gegenüber UX 10 (Stil-Fingerabdruck von 29 Kernelementen: Schrift, Farben, Verläufe, Radien, Schatten, Maße, Filter, Übergänge)', d.length === 0, d.slice(0, 4).join(' | '));
  await ctx.close();
}
ok('keine Skriptfehler', !errs.length, errs.slice(0, 2).join('|'));
fs.writeFileSync(OUT + 'ux11-e2e.json', JSON.stringify({ at: new Date().toISOString(), proto: PROTO, res }, null, 1));
console.log(res.every(x => x.ok) ? 'ALLE OK' : 'FEHLER: ' + res.filter(x => !x.ok).map(x => x.n).join('; ')); await b.close(); process.exit(res.every(x => x.ok) ? 0 : 1);
