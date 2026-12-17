// 2.25 E2E (echte Daten, iPhone-Emulation): AC | DC | Alle in Standard- und Tesla-Ansicht, Zugang, Nürnberger Nahbereich.
// Aufruf: CC_URL=<App> node tests/ac225-e2e.mjs   (OCM-Platzhalter 'proxy-injected')
import { launch, open, OUT } from './e2e-lib.mjs';
import fs from 'node:fs';
const res = [], ok = (n, c, d = '') => { res.push({ n, ok: !!c, d }); console.log(c ? 'OK  ' : 'FEHL', n, d); };
const { page } = await launch('/tmp/claude-0/s/469257935097/scratchpad/prof-225-' + Date.now());
async function setup(url) {
  await page.goto(url, { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.CC);
  await page.evaluate(() => { const s = window.CC.settings(); s.ocmKey = 'proxy-injected'; localStorage.setItem('cc2.settings', JSON.stringify(s)); });
  await page.goto(url, { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.CC);
}
async function run(sel, place = 'Nürnberg Hauptmarkt', minKw = '50') {
  await page.locator('details.opts').evaluate(d => d.open = true);
  await page.fill('#radius', '5'); await page.fill('#minKw', minKw).catch(() => { });
  const r0 = await page.evaluate(() => window.CC.runs);
  await sel();
  await page.click('.seg button[data-mode=place]'); await page.fill('#place', place); await page.click('#go');
  await page.waitForFunction(n => window.CC.runs > n && !document.querySelector('#go').disabled, r0, { timeout: 150000 });
  return page.evaluate(() => { const s = window.CC.state(); const b = s.base || s.cands; return { cur: window.CC.settings().car.current,
    n: b.length, priv: b.filter(c => c.access?.cls === 'private' || (c.access?.cls === 'restricted' && c.access.kind === 'permit')).length,
    unkRec: (s.recs || []).filter(r => r.c.access?.cls === 'unknown' || r.c.restricted).length, unk: b.filter(c => c.access?.cls === 'unknown').length,
    unkNotRestricted: b.filter(c => c.access?.cls === 'unknown' && !c.restricted).length,
    badCur: b.filter(c => { const cur = window.CC.settings().car.current; return cur !== 'any' && c.groups.some(g => g.cur !== cur && g.cur !== 'unk'); }).length,
    ac: b.filter(c => c.groups.some(g => g.cur === 'ac')).length, dc: b.filter(c => c.groups.some(g => g.cur === 'dc')).length,
    recsCur: (s.recs || []).map(r => r.c.cur), filteredPrivate: s.filteredPrivate, filteredUnk: s.filteredUnk,
    markersBad: window.CC.markerInfo().filter(m => !b.some(c => c.st.id === m.id)).length, sanityRec: (s.recs || []).filter(r => r.c.offer.sanity).length }; });
}
const out = {};
for (const [name, url] of [['standard', process.env.CC_URL || 'http://127.0.0.1:8765/'], ['tesla', (process.env.CC_URL || 'http://127.0.0.1:8765/') + 'tesla/']]) {
  await setup(url);
  const quick = name === 'tesla';
  const pick = v => async () => { if (quick) { await page.click({ ac: '#tAc', dc: '#tDc', any: '#tAll' }[v]); await page.waitForTimeout(300); } else await page.selectOption('#current', v); };
  for (const v of ['ac', 'dc', 'any']) {
    const r = await run(pick(v)); out[`${name}-${v}`] = r;
    ok(`${name} ${v}: Auswahl übernommen`, r.cur === v, JSON.stringify({ n: r.n, ac: r.ac, dc: r.dc }));
    ok(`${name} ${v}: keine privaten/Genehmigungs-Ladepunkte`, r.priv === 0);
    ok(`${name} ${v}: ungeklärter/widersprüchlicher Zugang nirgends sichtbar`, r.unkRec === 0 && r.unk === 0, `ausgeschlossen: ${r.filteredUnk ?? 0}, privat: ${r.filteredPrivate ?? 0}`);
    ok(`${name} ${v}: Karte zeigt nur Listen-Stationen, keine auffälligen Preise empfohlen`, r.markersBad === 0 && r.sanityRec === 0, `Marker außerhalb: ${r.markersBad}`);
    if (v === 'ac') ok(`${name} ac: nur AC bewertet, keine DC-Empfehlung`, r.badCur === 0 && r.recsCur.every(c => c === 'ac'), r.recsCur.join(','));
    if (v === 'dc') ok(`${name} dc: nur DC bewertet`, r.badCur === 0 && r.recsCur.every(c => c === 'dc'), r.recsCur.join(','));
  }
  ok(`${name}: Alle enthält AC trotz Mindestleistung 50 kW`, out[`${name}-any`].ac > 0, `AC-Stationen: ${out[`${name}-any`].ac}`);
  ok(`${name}: Alle ⊇ AC (Nahbereich)`, out[`${name}-any`].n >= out[`${name}-ac`].n - 2, `${out[`${name}-any`].n} vs ${out[`${name}-ac`].n}`);
}
ok('Standard und Tesla liefern identische Stationszahlen je Ladeart', ['ac', 'dc', 'any'].every(v => Math.abs(out['standard-' + v].n - out['tesla-' + v].n) <= 1));
fs.writeFileSync(OUT + 'ac225-e2e.json', JSON.stringify({ at: new Date().toISOString(), res, out }, null, 1));
console.log(res.every(x => x.ok) ? 'ALLE OK' : 'FEHLER: ' + res.filter(x => !x.ok).map(x => x.n).join('; '));
process.exit(res.every(x => x.ok) ? 0 : 1);
