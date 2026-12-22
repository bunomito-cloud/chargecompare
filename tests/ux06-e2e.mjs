// 3.0 UX 06 „Verständlichkeit“ – Kartensymbole, Tesla-Preisherkunft, Rollen statt Rangnummern, Alltagsnamen, Zugangsgrundlage, getrennte Statusangaben, Vorteilszeilen/Rundung.
// Aufruf: PROTO_URL=<Prototyp> node tests/ux06-e2e.mjs
import { chromium, devices } from '/opt/node-tools/node_modules/playwright/index.mjs';
import fs from 'node:fs';
const PROTO = process.env.PROTO_URL || 'http://127.0.0.1:8766/prototype/';
const OUT = new URL('./artifacts/', import.meta.url).pathname; fs.mkdirSync(OUT, { recursive: true });
const res = [], ok = (n, c, d = '') => { res.push({ n, ok: !!c, d }); console.log(c ? 'OK  ' : 'FEHL', n, d); };
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } : undefined;
const b = await chromium.launch({ proxy });
async function open(dev, url = PROTO) {
  const ctx = await b.newContext({ ...dev, locale: 'de-DE', timezoneId: 'Europe/Berlin' }), p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(url); await p.waitForFunction(() => window.CC);
  await p.evaluate(() => { const s = window.CC.settings(); s.ocmKey = 'proxy-injected'; for (const k of ['cc2.settings', 'cc3t.settings']) { if (k === 'cc3t.settings' && !location.pathname.includes('praxistest')) continue; localStorage.setItem(k, JSON.stringify(s)); } });
  await p.goto(url); await p.waitForFunction(() => window.CC && document.querySelector('#ccx')); await p.waitForTimeout(500); return p;
}
async function run(p, s) {
  await p.waitForFunction(() => !document.querySelector('#go').disabled, null, { timeout: 240000 });
  await p.evaluate(s => { const set = (id, v) => { document.getElementById(id).value = v; }; document.querySelector('#search .seg button[data-mode=place]').click(); set('current', s.cur || 'any'); set('minKw', '0'); set('energy', '40'); set('when', '2026-12-18T10:00'); set('radius', s.r || '15'); set('place', s.q); }, s);
  const r0 = await p.evaluate(() => window.CC.runs); await p.evaluate(() => document.querySelector('#search').requestSubmit());
  await p.waitForFunction(n => window.CC.runs > n && !document.querySelector('#go').disabled, r0, { timeout: 240000 }); await p.waitForTimeout(2800);
}
const num = t => parseFloat(String(t).replace(/[^\d,.-]/g, '').replace(',', '.'));
// ---- 1 Karte + Legende + Statusangaben + Rundung/Vorteile (dichte Suche)
const P = await open(devices['iPhone 13']); await run(P, { q: 'Nürnberg' });
const m = await P.evaluate(() => { const unk = [...document.querySelectorAll('.leaflet-marker-pane .pm .sb.unk')], rec = [...document.querySelectorAll('.leaflet-marker-pane .pm.pmrec')], cl = [...document.querySelectorAll('.leaflet-marker-pane .ccx-cl')];
  return { unkVisible: unk.filter(e => getComputedStyle(e).display !== 'none').length, unkN: unk.length, rec: rec.length, recBadge: rec.filter(e => e.querySelector('i.rnum') && !/^\s*\d+\s*·/.test(e.textContent)).length, recHasPrice: rec.filter(e => /\d/.test(e.textContent.replace(/^\d+/, ''))).length, sample: rec.map(e=>e.textContent), clustersWithCount: cl.filter(e => /^\d+$/.test(e.querySelector('b')?.textContent || '')).length, cl: cl.length }; });
ok('Karte: „?“ (Betriebsstatus unbekannt) nicht mehr permanent sichtbar', m.unkVisible === 0, JSON.stringify({ unk: m.unkN, sichtbar: m.unkVisible }));
ok('Karte: Empfehlungsnummer als eigenes Abzeichen vor dem Preis; Gruppen zeigen nur die Anzahl', m.rec > 0 && m.recBadge === m.rec && m.recHasPrice === m.rec && m.clustersWithCount === m.cl, JSON.stringify(m));
await P.click('[data-nav=more]'); await P.waitForTimeout(300);
const lg = await P.evaluate(() => ({ items: document.querySelectorAll('.ccx-sym li').length, txt: [...document.querySelectorAll('.ccx-sym li')].map(l => l.textContent).join(' ') }));
ok('Legende „Kartensymbole“ erklärt Preismarke, Empfehlung, Gruppe, Tesla, Belegung (inkl. fehlendes Symbol = unbekannt)', lg.items === 5 && /Preismarke/.test(lg.txt) && /Empfehlung/.test(lg.txt) && /Gruppe/.test(lg.txt) && /Tesla/.test(lg.txt) && /unbekannt/.test(lg.txt));
await P.click('[data-nav=decide]'); await P.waitForTimeout(400);
const hero = await P.evaluate(() => ({ chip: !!document.querySelector('.ccx-hero .ccx-q'), tags: [...document.querySelectorAll('.ccx-hero .ccx-tag.lab b')].map(e => e.textContent), num: document.querySelector('.ccx-hero .role .rnum')?.textContent }));
ok('Preisqualität (Chip), Zugang, Belegung und Zahlung getrennt beschriftet; Empfehlungsnummer am Instrument', hero.chip && ['Zugang', 'Belegung', 'Zahlung'].every(k => hero.tags.includes(k)) && hero.num === '1', JSON.stringify(hero));
const adv = await P.evaluate(() => { const tot = t => parseFloat(t.replace(/[^\d,.-]/g, '').replace(',', '.')), heroT = tot(document.querySelector('.ccx-hero .ccx-total').textContent); const rows = [...document.querySelectorAll('.ccx-alt')].map(a => { const t = tot(a.querySelector('.t').textContent), dtxt = (a.querySelector('.d')?.textContent || ''), adv = a.querySelector('.adv')?.textContent || ''; return { t, d: dtxt, adv, diff: Math.round((Math.round(t * 100) - Math.round(heroT * 100))) / 100 }; }); return { heroT, rows }; });
const consistent = adv.rows.every(r => { const m1 = r.adv.match(/für ([\d,]+) € mehr/), m2 = r.adv.match(/([\d,]+) € günstiger/); if (m1) return Math.abs(parseFloat(m1[1].replace(',', '.')) - r.diff) < 0.005; if (m2) return Math.abs(parseFloat(m2[1].replace(',', '.')) + r.diff) < 0.005; return true; });
ok('Tickets: konkreter Vorteil („x min kürzere Ladezeit für y € mehr“ …) und sichtbar konsistente Rundung (Differenz = angezeigte Beträge)', adv.rows.some(r => /min kürzere Ladezeit|km näher|günstiger/.test(r.adv)) && consistent, JSON.stringify(adv.rows.map(r => [r.t, r.adv, r.diff])).slice(0, 400));
// ---- 2 Liste: Rolle statt Rangnummer
await P.click('[data-nav=list]'); await P.waitForTimeout(500);
const ls = await P.evaluate(() => ({ rn: document.querySelectorAll('.ccx-row .rn').length, rtag: [...document.querySelectorAll('.ccx-row .rtag')].map(e => e.textContent), recs: window.CC.state().recs.length }));
ok('Stationsliste: Empfehlungsrolle statt eingekreister Rangnummer', ls.rn === 0 && ls.rtag.length > 0 && ls.rtag.length <= ls.recs && ls.rtag.every(t => t.length > 3), JSON.stringify(ls));
// ---- 3 Tesla unverbindlich: Herkunft und Gültigkeit
const tdet = await P.evaluate(async () => { const st = window.CC.state(), c = st.cands.find(x => x.st.isTesla && x.offer && x.offer.status !== 'BESTÄTIGT' && x.cost); if (!c) return null; document.querySelector('[data-nav=list]').click(); await new Promise(r => setTimeout(r, 200)); const row = document.querySelector(`.ccx-row[data-id="${CSS.escape(c.st.id)}"]`); if (!row) return { missing: true }; row.click(); await new Promise(r => setTimeout(r, 1200));
  const q = document.querySelector('.ccx-detailhead'); const o = document.querySelector('.ccx-orig')?.textContent || ''; return { q: q?.dataset.q, chip: document.querySelector('.ccx-detailhead .ccx-q')?.textContent.trim(), orig: o }; });
ok('Tesla (unverbindlich): nicht aufgewertet (amber/unverbindlich) und mit Quelle, Datenstand, Preisänderung, Gültigkeit sowie Hinweis zur ausgesetzten Aktualisierung', tdet && !tdet.missing && ['hint', 'cap', 'old', 'unk'].includes(tdet.q) && /Quelle:/.test(tdet.orig) && /Datenstand/.test(tdet.orig) && /(gültig bis|Gültigkeitsende nicht angegeben)/.test(tdet.orig) && /ausgesetzt/.test(tdet.orig), JSON.stringify(tdet).slice(0, 360));
// ---- 4 Alltagsnamen / Bereichsnamen (Oberasbach)
const O = await open(devices['iPhone 13']); await run(O, { q: 'Oberasbach', r: '5' });
await O.click('[data-nav=list]'); await O.waitForTimeout(500);
const nm = await O.evaluate(() => { const names = [...document.querySelectorAll('.ccx-row .n')].map(e => e.textContent.replace(/\s+/g, ' ').trim()); return { names, aldi: names.filter(n => /ALDI/.test(n)), gew: names.filter(n => /Gewerbegebiet/.test(n.split("·")[0])), adel: names.filter(n => /Adelsdorf/.test(n)) }; });
ok('Name „ALDI Oberasbach“ statt „ALDI Adelsdorf“ (Verwaltungsort der Gesellschaft entfernt, Ort aus der Adresse)', nm.aldi.some(n => /ALDI Oberasbach · Kurt/.test(n)) && nm.adel.length === 0, JSON.stringify(nm.aldi));
ok('Bereichsname „Gewerbegebiet …“ nie als Stationsname (Betreiber + Straße/Hausnummer)', nm.gew.length === 0 && nm.names.some(n => /Kaufland · Rothenburger Straße 70/.test(n)), JSON.stringify(nm.names.filter(n => /Rothenburger|Kaufland|ENBW/i.test(n))));
const kd = await O.evaluate(async () => { const row = [...document.querySelectorAll('.ccx-row')].find(r => /Kaufland · Rothenburger Straße 70/.test(r.textContent)); if (!row) return null; row.click(); await new Promise(r => setTimeout(r, 1200)); return document.querySelector('.ccx-orig')?.textContent || ''; });
ok('Detail erhält alle Originalangaben (Betreiber laut Quelle, Bereich, Adresse) und nennt die Zugangsgrundlage', kd && /Betreiber laut Quelle/.test(kd) && /Gewerbegebiet Rothenburger Straße/.test(kd) && /Zugang – Grundlage/.test(kd), String(kd).slice(0, 300));
await O.click('[data-back]').catch(() => {}); await O.click('[data-nav=list]'); await O.waitForTimeout(300);
const ad = await O.evaluate(async () => { const row = [...document.querySelectorAll('.ccx-row')].find(r => /^.{0,40}ALDI Oberasbach/.test(r.querySelector('.n').textContent)); if (!row) return null; row.click(); await new Promise(r => setTimeout(r, 1200)); return document.querySelector('.ccx-orig')?.textContent || ''; });
ok('ALDI: Originalbetreiber „ALDI SE & Co. KG Adelsdorf“ bleibt im Detail erhalten', ad && /ALDI SE & Co\. KG Adelsdorf/.test(ad), String(ad).slice(0, 200));
// ---- 5 Comfortcharge Hansastraße 1: Zugangsgrundlage
const H = await open(devices['iPhone 13']); await run(H, { q: 'Hansastraße 1, Nürnberg', r: '1', cur: 'dc' });
await H.click('[data-nav=list]'); await H.waitForTimeout(500);
const hc = await H.evaluate(async () => { const row = [...document.querySelectorAll('.ccx-row')].find(r => /Comfortcharge/.test(r.textContent) && /Hansastr/.test(r.textContent)); if (!row) return null; row.click(); await new Promise(r => setTimeout(r, 1200)); return { orig: document.querySelector('.ccx-orig')?.textContent || '', zugang: [...document.querySelectorAll('.ccx-detailhead .ccx-tag.lab')].map(e => e.textContent).join('|') }; });
ok('Comfortcharge Hansastr. 1: öffentlicher Zugang nur laut AFIR-Register – Grundlage und fehlende Gegenprobe werden benannt', hc && /AFIR-Register: als öffentlich gemeldet/.test(hc.orig) && /keine unabhängige Gegenprobe/.test(hc.orig) && /Zugang/.test(hc.zugang), JSON.stringify(hc).slice(0, 360));
// ---- 6 Tesla-Breitbild
const T = await open({ viewport: { width: 1280, height: 800 } }, PROTO + '?ui=tesla'); await run(T, { q: 'Nürnberg' });
const tl = await T.evaluate(() => ({ dock: !document.querySelector('#ccxDock').hidden, adv: [...document.querySelectorAll('#ccxDock .adv')].length, dockH: document.querySelector('#ccxDock').getBoundingClientRect().height, rn: document.querySelectorAll('.ccx-hero .role .rnum').length, over: (() => { const a = document.querySelector('.ccx-hero .ccx-actions').getBoundingClientRect(); return a.bottom <= innerHeight; })() }));
ok('Tesla: Dock mit Vorteilszeilen (≤ 45 % Höhe), Empfehlungsnummer, Hauptaktion sichtbar', tl.dock && tl.adv >= 1 && tl.dockH <= 800 * .45 && tl.rn === 1 && tl.over, JSON.stringify(tl));
ok('Kennung UX 06', await T.evaluate(() => /UX (0[6-9]|1[012])/.test(document.title) && /UX (0[6-9]|1[012])/.test(document.querySelector('.ccx-badge').textContent)));
ok('keine Skriptfehler', ![P, O, H, T].some(p => p.errs.length), [P, O, H, T].flatMap(p => p.errs).slice(0, 2).join('|'));
fs.writeFileSync(OUT + 'ux06-e2e.json', JSON.stringify({ at: new Date().toISOString(), proto: PROTO, res }, null, 1));
console.log(res.every(x => x.ok) ? 'ALLE OK' : 'FEHLER: ' + res.filter(x => !x.ok).map(x => x.n).join('; ')); await b.close(); process.exit(res.every(x => x.ok) ? 0 : 1);
