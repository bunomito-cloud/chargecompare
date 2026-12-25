// Praxisbefund 25.12.2026 (unabhängiger Tester): Firmen-/Wohnanlagenlader als „günstigste bestätigte Option“, Discounter fehlen teilweise.
// Prüft im Browser (iPhone- und Tesla-Größe, echte Datenquellen): Raum Schweinfurt (Techem, SKF) und Nürnberg Sigmundstraße, AC/DC-Filter, Ladeprofil vor Ort. Koordinaten sind öffentliche Ortsmitten.
import { chromium, devices } from '/opt/node-tools/node_modules/playwright/index.mjs';
const B = process.env.BASE || 'http://127.0.0.1:8772/chargecompare/techtest-0000000000/cockpit/', NS = process.env.NS || 'cc4t', SHOT = process.env.SHOT || '';
const b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } : undefined }); let n = 0, good = 0;
const run = async (name, opt, q) => {
  const ok = (t, v, x) => { n++; if (v) good++; console.log(`${v ? 'OK' : 'FEHLER'} ${name}: ${t}${v ? '' : ' · ' + JSON.stringify(x)}`); };
  const c = await b.newContext({ ...opt, locale: 'de-DE', timezoneId: 'Europe/Berlin' }), p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  const open = async () => { await p.goto(B + q); await p.waitForFunction(() => window.CC && !document.querySelector('#go').disabled, null, { timeout: 30000 }); };
  await open(); await p.evaluate(ns => { const s = CC.settings(); s.ocmKey = 'proxy-injected'; localStorage.setItem(ns + '.settings', JSON.stringify(s)); }, NS); await open();
  const search = async (pos, cur, prof = 'auto') => {
    await p.evaluate(([pos, cur, prof]) => { const set = (i, v) => { const e = document.getElementById(i); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
      window.__r0 = CC.result?.runId ?? null; document.querySelector('#search .seg button[data-mode=place]').click(); set('place', pos); set('radius', 15); set('current', cur); set('optMode', prof); if (!document.querySelector('#go').disabled) document.querySelector('#search').requestSubmit(); }, [pos, cur, prof]);
    await p.waitForTimeout(400); await p.waitForFunction(() => !document.querySelector('#go').disabled && CC.result && !CC.result.stale && CC.result.runId !== window.__r0, null, { timeout: 40000 }); await p.waitForTimeout(500);
    return p.evaluate(() => { const s = CC.state(); return { rows: s.cands.map(c => ({ op: c.st.op, addr: c.st.addr, cur: c.cur, kw: c.st.maxKw, cls: c.access?.cls, lvl: c.access?.level, price: c.offer?.energy ?? null, cc: c.st.cc })), recs: s.recs.map(r => ({ k: r.key, l: r.label, op: r.c.st.op, eur: r.c.cost?.total, min: r.c.cost?.minutes, cls: r.c.access?.cls, cur: r.c.cur })), prof: s.profile, unk: s.filteredUnk }; });
  };
  const SW = '50.0459, 10.2305', firm = r => /techem|^skf|firmenladen|data ?4/i.test(r.op);
  const all = await search(SW, 'any');
  ok('Schweinfurt: Techem- und SKF-Lader weder in Liste, Karte noch Empfehlung', all.rows.length > 20 && !all.rows.some(firm) && !all.recs.some(firm), all.rows.filter(firm));
  ok('… und als „ohne belegten öffentlichen Zugang“ gezählt', all.unk > 0, all.unk);
  const hl = await p.evaluate(() => { const d = document.querySelector('.hidList'); if (!d) return null; for (let e = d.parentElement; e; e = e.parentElement) if (e.tagName === 'DETAILS') e.open = true; d.open = true; const li = [...d.querySelectorAll('li')], r = li[0].getBoundingClientRect(); return { n: li.length, sum: d.querySelector('summary').textContent, techem: li.some(x => /techem|skf/i.test(x.textContent)), grund: li.every(x => /nicht belegt|widersprüchlich|nur für Kunden|eingeschränkt|Genehmigung/.test(x.textContent)), preis: /€/.test(d.textContent), btn: d.querySelectorAll('button,a').length, w: r.width, h: r.height, over: d.scrollWidth > d.clientWidth + 1 }; });
  ok('Ausgeblendete Standorte aufklappbar: Name und Grund, ohne Preis, Rang und Navigation', !!hl && hl.n > 5 && hl.techem && hl.grund && !hl.preis && !hl.btn && hl.w > 150 && hl.h > 15 && !hl.over, hl);
  if (SHOT) { await p.evaluate(() => document.querySelector('.hidList').scrollIntoView({ block: 'start' })); await p.screenshot({ path: `${SHOT}zugang-${name}-ausgeblendet.png` }); }
  ok('Autobahn-Rastanlagen und Regionalversorger im Raum sichtbar', all.rows.some(r => /Maibacher Höhe/.test(r.addr)) && all.rows.some(r => /Hofhaltung 2|Pendlerparkplatz A70/.test(r.addr)), all.rows.filter(r => /Poppenhausen|Werneck/.test(r.addr)).slice(0, 5));
  ok('jede angezeigte Station hat einen belegten öffentlichen Zugang', all.rows.every(r => r.cls === 'public'), all.rows.filter(r => r.cls !== 'public').slice(0, 3));
  ok('ALDI, Lidl/Kaufland im Raum vorhanden, mit Preis', ['aldi', 'kaufland'].every(k => all.rows.some(r => new RegExp(k, 'i').test(r.op) && r.price != null)), all.rows.filter(r => /aldi|lidl|kaufland/i.test(r.op)));
  if (SHOT) await p.screenshot({ path: `${SHOT}zugang-${name}-ort.png` });
  const dc = await search(SW, 'dc'), ac = await search(SW, 'ac');
  ok('DC-Filter: nur Schnelllader; Kaufland und ALDI mit DC bleiben', dc.rows.length > 3 && dc.rows.every(r => r.cur === 'dc') && dc.rows.some(r => /kaufland/i.test(r.op)) && dc.rows.some(r => /aldi/i.test(r.op)), dc.rows.filter(r => r.cur !== 'dc').slice(0, 3));
  ok('AC-Filter: nur AC, ohne DC-Mindestleistung; ALDI Schweinfurt dabei', ac.rows.length > 10 && ac.rows.every(r => r.cur === 'ac') && ac.rows.some(r => /aldi/i.test(r.op) && /Heckenweg/.test(r.addr)), ac.rows.filter(r => /aldi/i.test(r.op)));
  ok('Hauptempfehlung hat belegten Zugang (AC, DC, alle)', [all, dc, ac].every(x => x.recs[0]?.cls === 'public'), [all, dc, ac].map(x => x.recs[0]));
  const NB = '49.4490, 11.0110', nb = await search(NB, 'dc'), sp = await search(NB, 'dc', 'price');
  ok('Sigmundstraße: Firmenlader (FIRMENLADEN, Data4) erscheinen nicht', !nb.rows.some(firm) && !(await search(NB, 'any')).rows.some(firm), nb.rows.filter(firm));
  const cheap = sp.recs.find(r => r.k === 'cheap'), m = nb.recs[0];
  ok('Ladeprofil wirkt vor Ort: Sparsam = günstigste, Ausgewogen höchstens 15 % teurer und nie langsamer', sp.recs[0].k === 'cheap' && nb.prof === 'balanced' && (m.k === 'cheap' || (m.k === 'best' && m.eur <= cheap.eur * 1.151 && m.min < cheap.min)), [sp.recs[0], m]);
  await search(NB, 'dc'); await p.evaluate(() => document.querySelector('[data-prof=price]').click()); await p.waitForTimeout(700);
  const sw = await p.evaluate(() => ({ k: CC.state().recs[0].key, vis: (() => { const r = document.querySelector('#ccxProfile').getBoundingClientRect(); return r.width > 100 && r.height > 30 && r.top >= 0 && r.bottom <= innerHeight; })(), on: document.querySelector('[data-prof=price]').getAttribute('aria-pressed') }));
  ok('Profile auch in der Ortssuche sichtbar, Umschalten ordnet sofort neu', sw.k === 'cheap' && sw.vis && sw.on === 'true', sw);
  await p.evaluate(() => document.querySelector('[data-prof=balanced]').click()); await p.waitForTimeout(500);
  if (SHOT) await p.screenshot({ path: `${SHOT}zugang-${name}-profil.png` });
  ok('keine Skriptfehler', !errs.length, errs); await c.close();
};
await Promise.all([run('iPhone', devices['iPhone 15 Pro'], ''), run('Tesla', { viewport: { width: 1180, height: 919 } }, '?ui=tesla')]);
console.log(`${good}/${n} Prüfpunkte bestanden`); await b.close(); process.exit(good === n ? 0 : 1);
