// Rechercheworkflow Teil B + Datenerhalt: KI-Antwort übernehmen, Tesla-Preis erfassen, Neustart, Prüfung
import { launch, open, searchPlace, summary, OUT } from './e2e-lib.mjs';
import fs from 'node:fs';
const PROFILE = '/tmp/claude-0/s/469257935097/scratchpad/prof-accept';
const out = {};
let { ctx, page, log } = await launch(PROFILE);
await open(page);
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('cc2.settings') || '{}'); if (!s.ocmKey) { s.ocmKey = 'proxy-injected'; localStorage.setItem('cc2.settings', JSON.stringify(s)); } });
await open(page);

// 1) Antwort einfügen und übernehmen
await page.locator('#research').evaluate(d => d.open = true);
await page.fill('#answer', fs.readFileSync(new URL('./research-answer.json', import.meta.url), 'utf8'));
await page.click('#importBtn');
out.importMsg = await page.textContent('#importMsg');
console.log('Import:', out.importMsg);
await page.locator('#research').screenshot({ path: OUT + 'research-imported.png' });

// 2) Wirkung: Innsbruck, Wien, Bozen erneut (keine Codeänderung, nur gespeicherte Recherche)
for (const q of ['Innsbruck', 'Wien', 'Bozen']) {
  await searchPlace(page, q);
  const s = await summary(page);
  out['nachRecherche-' + q] = { status: await page.textContent('#status'), statusCount: s.statusCount, recs: s.recs };
  console.log(q, '→', out['nachRecherche-' + q].status, JSON.stringify(s.statusCount));
  const f = page.locator('.rec').first(); if (await f.count()) await f.screenshot({ path: `${OUT}nachRecherche-${q}-rec1.png` });
}
// Wiederverwendung an einem bisher nicht gesuchten Ort mit demselben Betreiber (Salzburg: SMATRICS/Lidl)
await searchPlace(page, 'Salzburg');
let s = await summary(page);
out['wiederverwendung-Salzburg'] = { status: await page.textContent('#status'), statusCount: s.statusCount, recs: s.recs.map(r => `${r.op} ${r.price} ${r.status} ${r.tarif} | ${r.source}`) };
console.log('Salzburg →', out['wiederverwendung-Salzburg'].status);

// 3) Tesla-Fahrerpreis in Fürth erfassen (Dialog wie am iPhone)
await searchPlace(page, 'Fürth');
const teslaId = await page.evaluate(() => window.CC.state().cands.find(c => c.st.isTesla && /Seeacker/.test(c.st.addr))?.st.id);
out.teslaId = teslaId;
await page.evaluate(id => { document.querySelector('#allWrap').open = true; }, teslaId);
await page.evaluate(id => { const b = document.createElement('button'); b.dataset.price = id; b.id = 'tmpPrice'; document.body.append(b); }, teslaId);
await page.click('#tmpPrice'); // öffnet denselben Dialog wie der Button „Preis erfassen“
await page.selectOption('#pKind', 'tesla'); await page.fill('#pVal', '0.31'); await page.selectOption('#pPay', 'tesla'); await page.fill('#pNote', 'E2E-Test: Wert aus Tesla-App (Testeintrag)');
await page.locator('#dlgPrice').screenshot({ path: OUT + 'tesla-price-dialog.png' });
await page.click('#priceForm button[value=save]');
await page.waitForTimeout(800);
s = await summary(page);
out.teslaAfter = await page.evaluate(id => { const c = window.CC.state().cands.find(x => x.st.id === id); return { best: c.offer && { label: c.offer.label, energy: c.offer.energy, status: c.offer.status, fetched: c.offer.fetched, pay: c.offer.payText }, adhoc: c.offers.filter(o => o.kind === 'tesla-adhoc').map(o => o.energy) }; }, teslaId);
console.log('Tesla Fürth nach Erfassung:', JSON.stringify(out.teslaAfter));

// 3b) Betreibertarif vor Ort erfassen (Bozen, Alperia) und Wiederverwendung in Meran prüfen (TESTEINTRAG, kein echter Preis)
await searchPlace(page, 'Bozen');
const alpId = await page.evaluate(() => window.CC.state().cands.find(c => /alperia/i.test(c.st.op))?.st.id);
await page.evaluate(id => { const b = document.createElement('button'); b.dataset.price = id; b.id = 'tmpPrice2'; document.body.append(b); }, alpId);
await page.click('#tmpPrice2');
await page.selectOption('#pKind', 'adhoc'); await page.fill('#pVal', '0.55'); await page.selectOption('#pPay', 'qr'); await page.check('#pScope'); await page.fill('#pNote', 'E2E-Test (kein echter Preis)');
await page.locator('#dlgPrice').screenshot({ path: OUT + 'operator-price-dialog.png' });
await page.click('#priceForm button[value=save]'); await page.waitForTimeout(800);
await searchPlace(page, 'Meran');
out.operatorScopeMeran = await page.evaluate(() => { const r = window.CC.state(); const a = r.cands.filter(c => /alperia/i.test(c.st.op)); return { alperia: a.length, withUserPrice: a.filter(c => c.offer?.source?.startsWith('Selbst abgelesen')).length, status: document.querySelector('#status').textContent }; });
console.log('Betreibertarif → Meran:', JSON.stringify(out.operatorScopeMeran));

// 4) Einstellungen ändern (Akkustand, Verbrauch), dann Neustart
await page.locator('details.opts').evaluate(d => d.open = true);
await page.fill('#soc', '55'); await page.fill('#cons', '17.5');
await page.click('#go'); await page.waitForTimeout(3000);
const before = await page.evaluate(() => ({ settings: localStorage.getItem('cc2.settings'), research: JSON.parse(localStorage.getItem('cc2.research')).length, last: localStorage.getItem('cc2.last') }));
await ctx.close();

({ ctx, page, log } = await launch(PROFILE)); // echter Neustart des Browsers mit demselben Profil
await open(page);
await page.waitForTimeout(800);
const after = await page.evaluate(() => ({ settings: localStorage.getItem('cc2.settings'), research: JSON.parse(localStorage.getItem('cc2.research') || '[]').length, last: localStorage.getItem('cc2.last'), soc: document.querySelector('#soc').value, cons: document.querySelector('#cons').value, place: document.querySelector('#place').value, list: document.querySelectorAll('#researchList li').length }));
out.restart = { same: before.settings === after.settings && before.research === after.research, before: { research: before.research }, after };
console.log('Neustart:', JSON.stringify(out.restart));
out.restoredPlace = after.place; await searchPlace(page, 'Fürth');
out.teslaAfterRestart = await page.evaluate(id => { const c = window.CC.state().cands.find(x => x.st.id === id); return c?.offer && { label: c.offer.label, energy: c.offer.energy, status: c.offer.status }; }, teslaId);
console.log('Tesla Fürth nach Neustart:', JSON.stringify(out.teslaAfterRestart));
await page.locator('#research').evaluate(d => d.open = true);
await page.locator('#researchList').screenshot({ path: OUT + 'research-list-after-restart.png' });
out.errors = log;
fs.writeFileSync(OUT + 'research-b.json', JSON.stringify(out, null, 1));
await ctx.close();
