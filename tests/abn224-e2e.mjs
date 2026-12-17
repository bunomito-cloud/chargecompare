// 2.24 Abnahme (Emulation, iPhone 13 und Breiten 320/430/1280): Kartenhinweis beim Start, „Zur Suche“, Strecke mit Ladeplan-Summe
// getrennt vom Einzelvergleich, Electra Germersheim. Aufruf: CC_URL=… node tests/abn224-e2e.mjs
import { launch } from './e2e-lib.mjs';
const base = process.env.CC_URL || 'http://127.0.0.1:8765/';
let fail = 0; const check = (n, ok, info = '') => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${n}${info ? ' – ' + info : ''}`); if (!ok) fail++; };
const { ctx, page, log } = await launch('/tmp/claude-0/s/469257935097/scratchpad/prof-224-' + Date.now());
const dataReq = []; page.on('request', r => { if (/uekala|ladekrone|\/data\/(fr|nl|ch|ocm|qwello)\//.test(r.url())) dataReq.push(r.url()); });
const hint = () => page.evaluate(() => { const h = document.querySelector('#ccMapHint'); return h ? { hidden: h.hidden || !h.getClientRects().length, text: h.querySelector('span')?.textContent || '', btns: [...h.querySelectorAll('button')].filter(b => !b.hidden).map(b => b.textContent) } : null; });
const waitRun = async r0 => page.waitForFunction(n => (window.CC.runs > n || document.querySelector('#status').classList.contains('err')) && !document.querySelector('#go').disabled, r0, { timeout: 240000 });
const lay = () => page.evaluate(() => ({ sw: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth }));
const prep = async (url, extra = {}) => { await page.goto(url); await page.waitForFunction(() => window.CC); await page.evaluate(x => { const S = window.CC.settings(); S.ocmKey = 'proxy-injected'; Object.assign(S, x); localStorage.setItem('cc2.settings', JSON.stringify(S)); localStorage.removeItem('cc2.last'); }, extra); await page.reload(); await page.waitForFunction(() => window.CC); };
// 1. Start ohne Ergebnis (allgemein): Hinweis, kein Datenabruf; Tesla: Hinweis nur bei eingeblendeter Karte
await prep(base); dataReq.length = 0; await page.waitForTimeout(800);
let h = await hint();
check('Start: Kartenhinweis mit Aktion, kein automatischer Datenabruf', h && !h.hidden && /Ort oder PLZ/.test(h.text) && h.btns.includes('Stationen anzeigen') && dataReq.length === 0, `${h?.text} [${h?.btns}] · Abrufe ${dataReq.length}`);
await page.locator('details.opts').evaluate(d => d.open = true); await page.selectOption('#current', 'dc'); await page.fill('#minKw', '50'); await page.fill('#radius', '10'); await page.fill('#place', 'Fürth');
let r0 = await page.evaluate(() => window.CC.runs); await page.click('#ccMapHint button:has-text("Stationen anzeigen")'); await waitRun(r0);
const mk = await page.evaluate(() => ({ n: window.CC.markerInfo().length, sc: window.CC.markerInfo().filter(m => m.sc).length, cl: document.querySelectorAll('.marker-cluster, .pm').length }));
h = await hint();
check('Fürth 10 km DC ≥ 50: Marker sichtbar inkl. Supercharger, Hinweis ausgeblendet', mk.n > 0 && mk.sc > 0 && mk.cl > 0 && h.hidden, JSON.stringify(mk));
// Zur Suche aus Stationsliste: keine neue Suche, kein Datenverlust
const before = await page.evaluate(() => ({ runs: window.CC.runs, place: document.querySelector('#place').value, n: window.CC.markerInfo().length, center: window.CC.map().getCenter() }));
await page.evaluate(() => document.querySelector('#recs').scrollIntoView()); await page.waitForTimeout(500);
const j = await page.evaluate(() => { const b = document.querySelector('#ccSearchJump'); const r = b.getBoundingClientRect(), t = document.querySelector('#toMap'); const tr = t && !t.hidden ? t.getBoundingClientRect() : null; return { vis: !b.hidden && r.height > 0, overlap: tr ? !(r.bottom <= tr.top || r.top >= tr.bottom || r.right <= tr.left || r.left >= tr.right) : false }; });
await page.click('#ccSearchJump'); await page.waitForTimeout(1800);
const after = await page.evaluate(() => ({ runs: window.CC.runs, place: document.querySelector('#place').value, n: window.CC.markerInfo().length, center: window.CC.map().getCenter(), y: scrollY, placeVis: (r => r.top >= 0 && r.bottom <= innerHeight)(document.querySelector('#place').getBoundingClientRect()) }));
check('„Zur Suche“ aus der Stationsliste: sichtbar, nicht verdeckt, keine neue Suche, Werte/Marker/Kartenposition erhalten', j.vis && !j.overlap && after.runs === before.runs && after.place === before.place && after.n === before.n && after.center.lat === before.center.lat && after.placeVis, `y=${after.y}, Ortsfeld sichtbar ${after.placeVis}, runs ${before.runs}→${after.runs}`);
for (const w of [320, 390, 430]) { await page.setViewportSize({ width: w, height: 800 }); await page.waitForTimeout(300); const l = await lay(); check(`Breite ${w} px: keine Überbreite`, l.sw <= l.vw, JSON.stringify(l)); }
await page.setViewportSize({ width: 390, height: 844 });
// Kartenausschnitt verschoben
await page.evaluate(() => window.CC.map().setView([53.55, 9.99], 12)); await page.waitForTimeout(800);
h = await hint(); check('verschobener Ausschnitt ohne geladene Stationen: verständlicher Hinweis', !h.hidden && /Ausschnitt|vorherige Suche|Keine/.test(h.text), h.text);
// zu enge Filter
await page.fill('#place', '49.6200, 10.6500'); await page.fill('#radius', '1'); r0 = await page.evaluate(() => window.CC.runs); await page.click('#go'); await waitRun(r0); await page.waitForTimeout(500);
h = await hint(); check('keine Treffer (Ort ohne Stationen, 1 km): Hinweis auf Leistung/Filter/Suchbereich', !h.hidden && /Keine passenden|Filter/.test(h.text), h.text);
// Neuladen mit gespeichertem Ort: Ort bleibt, kein Autoabruf, Hinweis
await page.fill('#place', 'Fürth'); await page.fill('#radius', '10'); r0 = await page.evaluate(() => window.CC.runs); await page.click('#go'); await waitRun(r0);
dataReq.length = 0; await page.reload(); await page.waitForFunction(() => window.CC); await page.waitForTimeout(1200);
h = await hint(); const pl = await page.evaluate(() => document.querySelector('#place').value);
check('Neuladen: Ort bleibt, kein automatischer Abruf, Hinweis mit Aktion', /Fürth/.test(pl) && !h.hidden && h.btns.includes('Stationen anzeigen') && dataReq.length === 0, `${pl} · ${h.text} · Abrufe ${dataReq.length}`);
// GPS verweigert
await ctx.clearPermissions(); r0 = await page.evaluate(() => window.CC.runs); await page.click('#ccMapHint button:has-text("Standort verwenden")'); await page.waitForTimeout(3000);
h = await hint(); check('GPS verweigert: verständlich, Suche bleibt bedienbar', /verweigert|Standort/.test(h.text + await page.textContent('#status')) && !(await page.isDisabled('#go')), h.text.slice(0, 100));
// Tesla-Modus: Hinweis nur bei eingeblendeter Karte
await prep(base + 'tesla/'); h = await hint(); const hiddenNoMap = h.hidden;
await page.click('#tMap'); await page.waitForTimeout(400); h = await hint();
check('Tesla-Modus: Kartenhinweis nur bei eingeblendeter Karte', hiddenNoMap && !h.hidden, h.text);
// 3. Nürnberg–Wien aus Vorschlagsliste
await prep(base);
await page.click('.seg button[data-mode=route]');
for (const [sel, t] of [['#from', 'Nürnberg'], ['#to', 'Wien']]) { await page.fill(sel, ''); await page.type(sel, t, { delay: 40 }); await page.waitForFunction(s => !document.querySelector(s).nextElementSibling.hidden, sel); await page.evaluate(s => document.querySelector(s).nextElementSibling.querySelector('li').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })), sel); }
await page.locator('details.opts').evaluate(d => d.open = true); await page.fill('#soc', '80'); r0 = await page.evaluate(() => window.CC.runs); await page.click('#go'); await waitRun(r0);
const rt = await page.evaluate(() => { const s = window.CC.state(), p = s.plan, fmt = v => v.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const head = document.querySelector('#sumHead').textContent, title = document.querySelector('#sumTitle').textContent, sub = document.querySelector('#sumHead').nextElementSibling?.textContent || '';
  const body = document.body.innerText; const tot = p && !p.infeasible ? fmt(p.total) : null;
  return { from: document.querySelector('#from').value, to: document.querySelector('#to').value, title, head, sub, tot, stops: p?.stops?.length, inBody: tot ? body.split(tot + ' €').length - 1 : 0, bad: /Ergebnis für :/.test(body), failed: s.sources.filter(x => !x.ok).map(x => x.name) }; });
check('Nürnberg–Wien: Titel, Hinfahrt-Summe/Stopps aus demselben Plan oben und unten, Einzelvergleich getrennt, kein „Ergebnis für :“',
  rt.title === 'Nürnberg → Wien' && rt.tot && rt.head.includes(rt.tot) && rt.head.includes(`${rt.stops} Ladestopp`) && rt.inBody >= 2 && /Einzelvergleich je Station/.test(rt.sub) && !rt.bad, `${rt.from} → ${rt.to} · ${rt.head} · Summe ${rt.inBody}× sichtbar · fehlende Quellen: ${rt.failed.join(', ') || 'keine'}`);
// 4. Electra Germersheim
await prep(base, { contracts: { ewego: 'card', nergie: 'strom' } }); await page.click('.seg button[data-mode=place]');
await page.locator('details.opts').evaluate(d => d.open = true); await page.selectOption('#current', 'dc'); await page.fill('#minKw', '50'); await page.fill('#radius', '10');
const elec = async contracts => { await page.evaluate(c => { const S = window.CC.settings(); S.contracts = c; localStorage.setItem('cc2.settings', JSON.stringify(S)); }, contracts); await page.reload(); await page.waitForFunction(() => window.CC);
  await page.locator('details.opts').evaluate(d => d.open = true); await page.selectOption('#current', 'dc'); await page.fill('#minKw', '50'); await page.fill('#radius', '10'); await page.fill('#place', 'Germersheim');
  const r = await page.evaluate(() => window.CC.runs); await page.click('#go'); await waitRun(r);
  return page.evaluate(() => { const c = window.CC.state().cands.filter(x => /electra/i.test(x.st.op || '') && /Münchner/i.test(x.st.addr || '')); const f = window.CC.state().cands.filter(x => !/electra/i.test(x.st.op || ''));
    return { n: c.length, ops: [...new Set(c.map(x => x.st.op))], adhoc: c.flatMap(x => x.offers.filter(o => o.kind === 'adhoc' && o.energy != null).map(o => o.energy)), el: c.flatMap(x => x.offers.filter(o => o.providerId === 'electra').map(o => [o.energy, o.monthly, o.status])), foreign: f.filter(x => x.offers.some(o => o.providerId === 'electra')).length }; }); };
const e0 = await elec({ ewego: 'card', nergie: 'strom' });
check('Germersheim ohne Electra-Profil: Ad-hoc-Angebot erhalten, kein Electra-Vertragspreis', e0.n > 0 && e0.el.length === 0, `${e0.ops} · Ad hoc ${[...new Set(e0.adhoc)].join('/')} €/kWh`);
for (const [plan, e, m] of [['app', 0.54, 0], ['essential', 0.44, 1.99], ['smart', 0.34, 4.99]]) {
  const r = await elec({ ewego: 'card', nergie: 'strom', electra: plan });
  check(`Germersheim Electra ${plan}: ${e} €/kWh, Grundgebühr ${m} € separat, keine Fremdbetreiber, Ad hoc bleibt`, r.el.length > 0 && r.el.every(x => x[0] === e && (x[1] || 0) === m && x[2] === 'HINWEIS') && r.foreign === 0 && r.adhoc.length > 0, JSON.stringify(r.el[0]));
}
check('keine JS-Fehler', !log.some(l => l.startsWith('[pageerror]')), log.filter(l => l.startsWith('[pageerror]')).slice(0, 2).join(' | '));
await ctx.close(); console.log(fail ? `\n${fail} FEHLER` : '\nALLE OK'); process.exit(fail ? 1 : 0);
