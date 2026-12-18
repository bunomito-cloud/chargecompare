// 3.0 UX-Optimierung 01 – Stationsliste ohne Überlappung (320–430 px, Tesla-Breitbild), Karte „Nächstgelegene nutzbare Option“, Rechenkern unverändert.
// Aufruf: PROTO_URL=<Prototyp> node tests/ux01-e2e.mjs   (Standard: lokaler Server python3 -m http.server 8766 im Repository → /prototype/)
import { chromium, devices } from '/opt/node-tools/node_modules/playwright/index.mjs';
import fs from 'node:fs';
const PROTO = process.env.PROTO_URL || 'http://127.0.0.1:8766/prototype/';
const OUT = new URL('./artifacts/', import.meta.url).pathname; fs.mkdirSync(OUT, { recursive: true });
const res = [], ok = (n, c, d = '') => { res.push({ n, ok: !!c, d }); console.log(c ? 'OK  ' : 'FEHL', n, d); };
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } : undefined;
const b = await chromium.launch({ proxy });
async function open(dev) {
  const ctx = await b.newContext({ ...dev, locale: 'de-DE', timezoneId: 'Europe/Berlin' }), p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  const url = dev.url || PROTO;
  await p.goto(url); await p.waitForFunction(() => window.CC);
  await p.evaluate(() => { const s = window.CC.settings(); s.ocmKey = 'proxy-injected'; for (const k of ['cc2.settings', 'cc3t.settings']) { if (k === 'cc3t.settings' && !location.pathname.includes('praxistest')) continue; localStorage.setItem(k, JSON.stringify(s)); } });
  await p.goto(url); await p.waitForFunction(() => window.CC && document.querySelector('#ccx')); await p.waitForTimeout(500); return p;
}
async function run(p, s) {
  await p.waitForFunction(() => !document.querySelector('#go').disabled, null, { timeout: 240000 });
  await p.evaluate(s => { const set = (id, v) => { document.getElementById(id).value = v; };
    document.querySelector(`#search .seg button[data-mode=${s.mode}]`).click(); set('current', s.cur); set('minKw', '0'); set('energy', s.e); set('when', '2026-12-18T10:00'); set('radius', '10'); set('corridor', '5'); set('soc', s.soc || '');
    if (s.mode === 'place') set('place', s.q); else { set('from', s.from); set('to', s.to); } }, s);
  const r0 = await p.evaluate(() => window.CC.runs); await p.evaluate(() => document.querySelector('#search').requestSubmit());
  await p.waitForFunction(n => window.CC.runs > n && !document.querySelector('#go').disabled, r0, { timeout: 240000 }); await p.waitForTimeout(1500);
}
const SC = [{ n: 'Nürnberg Alle', mode: 'place', q: 'Nürnberg', cur: 'any', e: '40' }, { n: 'Fürth AC', mode: 'place', q: 'Fürth', cur: 'ac', e: '30' }, { n: 'Strecke Nürnberg → München', mode: 'route', from: 'Nürnberg', to: 'München', cur: 'dc', e: '40', soc: '25' }];
// ---- Karte „Nächstgelegene nutzbare Option“
const P = await open(devices['iPhone 13']);
for (const s of SC) {
  await run(P, s);
  const r = await P.evaluate(() => { const st = window.CC.state(), R = st.recs, route = st.mode === 'route';
    const pool = st.cands.filter(c => c.offer && c.cost && ['BESTÄTIGT', 'HINWEIS'].includes(c.offer.status) && c.payOk !== false && !c.restricted && !c.tooFar && c.reachable !== false && c.useOk !== false && !c.unsure && window.CC.usable?.(c) !== false);
    const key = c => route ? (c.detourKm ?? 1e9) : (c.roadKm ?? c.dist ?? 1e9);
    const cards = [...document.querySelectorAll('.ccx-alt')], near = cards.find(c => c.querySelector('.role')?.textContent.startsWith('Nächstgelegene'));
    const ids = [...document.querySelectorAll('.ccx-alt, .ccx-hero')].map(e => e.dataset.id);
    const cheap = R.find(r => r.key === 'cheap') || R[0], ref = cheap ? (cheap.cost || cheap.c.cost).total : null;
    const minKey = pool.length ? Math.min(...pool.map(key)) : null, nid = near?.dataset.id, nc = nid && st.cands.find(c => c.st.id === nid);
    const roleAlso = [...document.querySelectorAll('.ccx-alt .role, .ccx-hero .role')].some(e => /zugleich nächstgelegen/.test(e.textContent));
    return { hasCard: !!near, nid, nkey: nc ? key(nc) : null, minKey, dupIds: ids.length - new Set(ids).size, alsoTag: roleAlso, inRecs: nid ? R.some(r => r.c.st.id === nid) : null,
      txt: near?.textContent.replace(/\s+/g, ' ').slice(0, 200) || '', delta: nc && ref != null ? (Math.round(nc.cost.total * 100) - Math.round(ref * 100)) / 100 : null, shownDelta: near?.querySelector('.d')?.textContent || null, hasQ: !!near?.querySelector('.ccx-q'), hasTime: /\d+ min|\d+ h/.test(near?.textContent || ''), refConfirmed: cheap && cheap.c.offer.status === 'BESTÄTIGT', nearestIsRec: R.some(r => r.c.st.id === (pool.sort((a, b) => key(a) - key(b) || a.cost.total - b.cost.total)[0]?.st.id)) }; });
  const nearestIsRec = r.nearestIsRec;
  ok(`${s.n}: kleinste Entfernung/Mehrweg unter den nutzbaren Optionen – Karte oder Kennzeichnung vorhanden`, r.hasCard ? Math.abs(r.nkey - r.minKey) < 1e-9 : (nearestIsRec ? r.alsoTag : r.minKey == null), JSON.stringify({ card: r.hasCard, nkey: r.nkey, minKey: r.minKey, nearestIsRec, also: r.alsoTag }));
  ok(`${s.n}: keine Doppelanzeige identischer Alternativen`, r.dupIds === 0 && (!r.hasCard || !r.inRecs), `Duplikate ${r.dupIds}`);
  if (r.hasCard) {
    ok(`${s.n}: Karte zeigt Gesamtkosten, Entfernung, Ladezeit, Mehrkosten, Preisqualität`, /\d+,\d\d €/.test(r.txt) && /(km)/.test(r.txt) && r.hasTime && r.hasQ && /als die günstigste/.test(r.shownDelta || ''), r.txt);
    const want = Math.abs(r.delta).toFixed(2).replace('.', ',');
    ok(`${s.n}: Mehrkosten = Gesamtkosten − günstigste (bestätigte) Option des Kerns`, (r.shownDelta || '').includes(want) && (r.refConfirmed ? /bestätigte/.test(r.shownDelta) : !/bestätigte/.test(r.shownDelta)), `${r.shownDelta} (Kern ${r.delta?.toFixed(4)})`);
  }
}
// ---- Liste ohne Überlappung
const geo = () => document.querySelectorAll('.ccx-row').length && [...document.querySelectorAll('.ccx-row')].map(row => { const g = sel => row.querySelector(sel)?.getBoundingClientRect(); const pill = g('.ccx-pill'), c = g('.c'), r = g('.r'), rr = row.getBoundingClientRect();
  const clip = [...row.querySelectorAll('.ccx-pill,.r')].some(e => e.scrollWidth > e.clientWidth + 1);
  return { overlap: pill.right > c.left + 0.5 || c.right > r.left + 0.5, out: r.right > rr.right + 0.5 || pill.left < rr.left - 0.5, clip, txt: row.querySelector('.n').textContent.slice(0, 50) }; });
await run(P, SC[0]); await P.click('[data-nav=list]'); await P.waitForTimeout(500);
const widths = [320, 360, 390, 430]; const bad = [];
for (const w of widths) { await P.setViewportSize({ width: w, height: 800 }); await P.waitForTimeout(350); const rows = await P.evaluate(geo); const sw = await P.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  const o = rows.filter(r => r.overlap || r.out || r.clip); if (o.length || sw[0] > sw[1]) bad.push(`${w}px: ${o.length} Zeilen, Seitenbreite ${sw.join('/')}`); ok(`Liste ${w} px: ${rows.length} Zeilen ohne Überlappung/Abschneiden von Preis und Qualität`, !o.length && sw[0] <= sw[1], o[0]?.txt || ''); }
// künstlich extreme Namen (lang, ohne Leerzeichen) – gleiche Darstellung, keine Datenänderung
await P.setViewportSize({ width: 320, height: 800 });
const ext = await P.evaluate(() => { const r = document.querySelector('.ccx-row'); r.querySelector('.n').textContent = 'Stadtwerke-Musterstadt-Ladeinfrastruktur-Betriebsgesellschaft mit beschränkter Haftung & Co. Kommanditgesellschaft, Hauptverwaltungsstraße 1234567890'; r.querySelector('.m').textContent = '12,3 km · 22 kW AC · Status unbekannt · zusätzlicher sehr langer Hinweis zur Verfügbarkeit'; const g = s => r.querySelector(s).getBoundingClientRect(); return { ov: g('.ccx-pill').right > g('.c').left + .5 || g('.c').right > g('.r').left + .5, price: g('.r').width > 0 && g('.r').right <= r.getBoundingClientRect().right + .5 }; });
ok('Extremfall (sehr langer Name/Adresse, 320 px): Preis und Qualität bleiben frei und sichtbar', !ext.ov && ext.price, JSON.stringify(ext));
// Tesla-Breitbild
const T = await open({ viewport: { width: 1280, height: 800 }, url: PROTO + '?ui=tesla' }); await run(T, SC[0]); await T.click('[data-nav=list]'); await T.waitForTimeout(500);
const tr = await T.evaluate(geo); const to = tr.filter(r => r.overlap || r.out || r.clip); ok(`Liste Tesla-Breitbild: ${tr.length} Zeilen ohne Überlappung`, !to.length, to[0]?.txt || '');
await T.click('[data-nav=decide]'); await T.waitForTimeout(400); ok('Tesla: Alternativenleiste vorhanden', await T.evaluate(() => document.querySelectorAll('.ccx-alt').length > 0));
ok('keine Skriptfehler', !P.errs.length && !T.errs.length, [...P.errs, ...T.errs].slice(0, 2).join('|'));
fs.writeFileSync(OUT + 'ux01-e2e.json', JSON.stringify({ at: new Date().toISOString(), proto: PROTO, res }, null, 1));
console.log(res.every(x => x.ok) ? 'ALLE OK' : 'FEHLER: ' + res.filter(x => !x.ok).map(x => x.n).join('; ')); await b.close(); process.exit(res.every(x => x.ok) ? 0 : 1);
