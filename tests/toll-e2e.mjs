// E2E: Maut-Eingabe (Testbeträge, keine echten Tarife) auf Nürnberg–Venedig, Persistenz nach Neustart
import { launch, open, searchRoute, OUT } from './e2e-lib.mjs';
import { writeFileSync } from 'node:fs';
const prof = '/tmp/claude-0/s/469257935097/scratchpad/prof-toll';
let { ctx, page, log } = await launch(prof);
await open(page);
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('cc2.settings') || '{}'); s.ocmKey = 'proxy-injected'; localStorage.setItem('cc2.settings', JSON.stringify(s)); });
await page.reload(); await open(page);
await searchRoute(page, 'Nürnberg', 'Venedig', ['Brennerpass'], { '#soc': 80, '#toll': '12,80 EUR; 11 EUR; 20 CHF' });
const v1 = await page.textContent('#verdict');
await page.screenshot({ path: OUT + 'toll-route.png' });
await ctx.close();
({ ctx, page, log } = await launch(prof)); await open(page);
await page.locator('details.opts').evaluate(d => d.open = true);
await page.click('.seg button[data-mode=route]');
const kept = await page.inputValue('#toll');
// Kurs für CHF in Einstellungen setzen und erneut rechnen
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('cc2.settings')); s.fx = { CHF: 0.93 }; localStorage.setItem('cc2.settings', JSON.stringify(s)); });
await page.reload(); await open(page);
await searchRoute(page, 'Nürnberg', 'Venedig', ['Brennerpass'], { '#soc': 80 });
const v2 = await page.textContent('#verdict');
await ctx.close();
const out = { withoutRate: v1, keptAfterRestart: kept, withRate: v2, errors: log };
writeFileSync(OUT + 'toll-e2e.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
