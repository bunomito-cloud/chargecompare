// Abnahme 2.8 – persönliche Ladekarten & Vertragstarife (echte Daten, iPhone-Emulation). Referenz EWE Go Ansbach.
import { launch, open, OUT, BASE } from './e2e-lib.mjs';
import fs from 'node:fs';
const prof = '/tmp/claude-0/s/469257935097/scratchpad/prof-28';
fs.rmSync(prof, { recursive: true, force: true });
const { ctx, page } = await launch(prof);
const tag = BASE.startsWith('https') ? 'live' : 'lokal';
const R = [], fails = [];
const check = (ok, msg) => { R.push((ok ? 'OK ' : 'FEHLER ') + msg); if (!ok) fails.push(msg); };
const errs = []; page.on('pageerror', e => errs.push(e.message));
await open(page);
await page.evaluate(() => { const S = window.CC.settings(); S.ocmKey = 'proxy-injected'; localStorage.setItem('cc2.settings', JSON.stringify(S)); });
await open(page);
check(/^2\.(8|9|1\d)/.test(await page.evaluate(() => window.CC.version)), 'Version ab 2.8');
async function search(q, o = {}) {
  await page.waitForTimeout(1200);
  await page.locator('details.opts').evaluate(d => d.open = true);
  await page.selectOption('#current', o.current || 'dc'); await page.fill('#radius', String(o.radius || 2));
  if (o.tarif) await page.selectOption('#fTarif', o.tarif);
  const r0 = await page.evaluate(() => window.CC.runs);
  await page.click('.seg button[data-mode=place]'); await page.fill('#place', q); await page.click('#go');
  await page.waitForFunction(n => (window.CC.runs > n || document.querySelector('#status').classList.contains('err')) && !document.querySelector('#go').disabled, r0, { timeout: 120000 });
  await page.waitForTimeout(500);
}
const ewe = () => page.evaluate(() => { const s = window.CC.state(); const c = (s.base || s.cands).find(c => /EWE Go/i.test(c.st.op) && /Nürnberger Stra(ß|ss)e 42a/.test(c.st.addr));
  if (!c) return null; let txt = ''; if (c.offer && c.cost) { const b = document.createElement('div'); b.innerHTML = window.CC.cardOf(c.st.id); document.body.append(b); txt = b.innerText; b.remove(); }
  return { id: c.st.id, price: c.offer?.energy, kind: c.offer?.kind, mine: !!c.offer?.mine, total: c.cost && Math.round(c.cost.total * 100) / 100, shown: s.cands.includes(c), txt, offers: c.offers.map(o => `${o.kind}:${o.energy}`) }; });

await search('Nürnberger Straße 42a, 91522 Ansbach');
let a = await ewe();
check(a && a.price === 0.85 && a.kind === 'adhoc', `Ohne Ladekarte: EWE Go Ansbach ${a?.price} €/kWh (${a?.kind}, AFIR)`);
// Einstellungen: EWE Go Ladekarte wählen
await page.click('#btnSettings');
const prov = await page.evaluate(() => [...document.querySelectorAll('[data-contract]')].map(s => s.dataset.contract));
const teslaRow = await page.evaluate(() => document.querySelector('#sContracts .contract')?.innerText || '');
check(['ewego', 'enbw', 'ionity', 'aral', 'maingau', 'ladeverbund', 'shell', 'electroverse', 'plugsurfing', 'chargemap', 'chargepoint'].every(p => prov.includes(p)) && /Tesla-Fahrertarif – automatisch/.test(teslaRow), `„Meine Ladekarten & Tarife“: ${prov.length} Anbieter wählbar, Tesla automatisch über Zahlungsprofil`);
await page.selectOption('[data-contract=ewego]', 'card'); await page.click('#saveSet');
await page.waitForFunction(() => !document.querySelector('#go').disabled && window.CC.settings().contracts?.ewego === 'card', null, { timeout: 120000 });
await search('Nürnberger Straße 42a, 91522 Ansbach');
a = await ewe();
check(a && a.price === 0.52 && a.mine && a.kind === 'contract', `Mit EWE-Go-Ladekarte: ${a?.price} €/kWh (persönlicher Tarif), Gesamtkosten ${a?.total} €`);
check(/Dein Tarif: EWE Go/.test(a?.txt || '') && /Ersparnis/.test(a?.txt || ''), `Karte: ${((a?.txt || '').match(/Mit deinem Tarif[^\n]*/) || [''])[0]}`);
const mk = await page.evaluate(id => window.CC.markerInfo().find(m => m.id === id)?.price, a?.id);
check(mk === 0.52, `Kartenmarker zeigt persönlichen Preis (${mk})`);
await search('Nürnberger Straße 42a, 91522 Ansbach', { tarif: 'adhoc' });
a = await ewe(); check(a && a.price === 0.85, `Filter „Nur Ad-hoc-Angebote“: ${a?.price} €/kWh`);
await search('Ansbach', { tarif: 'mine', radius: 10 });
const mineOnly = await page.evaluate(() => { const s = window.CC.state(); return { n: s.cands.length, all: s.cands.every(c => c.offers.some(o => o.mine && o.kind === 'contract')) }; });
check(mineOnly.n > 0 && mineOnly.all, `Filter „Nur Stationen mit meinen Ladekarten“: ${mineOnly.n} Stationen, alle mit belegtem EWE-Go-Tarif`);
await search('Nürnberger Straße 42a, 91522 Ansbach', { tarif: 'all' });
// Export/Import und Neustart
const ex = await page.evaluate(() => import('./js/store.js').then(m => m.exportAll()));
check(/"contracts":\s*\{\s*"ewego":\s*"card"/.test(ex) && !/proxy-injected/.test(ex), 'Export enthält Ladekartenprofil, ohne API-Schlüssel');
await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.CC);
check(await page.evaluate(() => window.CC.settings().contracts?.ewego === 'card' && window.CC.settings().ocmKey === 'proxy-injected'), 'Nach Neustart: Ladekartenprofil und OCM-Schlüssel erhalten');
check(errs.length === 0, `keine JS-Fehler ${errs.slice(0, 2).join(' | ')}`);
fs.writeFileSync(`${OUT}acceptance28-${tag}.json`, JSON.stringify({ tag, at: new Date().toISOString(), R, fails }, null, 1));
R.forEach(l => console.log('  ' + l)); console.log(fails.length ? `FEHLER: ${fails.length}` : 'ALLE OK');
await ctx.close(); process.exit(fails.length ? 1 : 0);
