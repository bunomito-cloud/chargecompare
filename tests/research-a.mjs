import { rmSync } from 'node:fs'; rmSync('/tmp/claude-0/s/469257935097/scratchpad/prof-accept', { recursive: true, force: true }); // sauberes Profil, keine Testwerte aus Vorläufen
// Rechercheworkflow Teil A: Prompt aus der App erzeugen (echte Suche)
import { launch, open, searchPlace, OUT } from './e2e-lib.mjs';
import fs from 'node:fs';
const { ctx, page } = await launch('/tmp/claude-0/s/469257935097/scratchpad/prof-accept');
await open(page);
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('cc2.settings') || '{}'); if (!s.ocmKey) { s.ocmKey = 'proxy-injected'; localStorage.setItem('cc2.settings', JSON.stringify(s)); } });
await open(page);
for (const q of process.argv.slice(2)) {
  await searchPlace(page, q);
  await page.locator('#research').evaluate(d => d.open = true);
  await page.click('#mkPrompt');
  const p = await page.inputValue('#prompt');
  fs.writeFileSync(`${OUT}prompt-${q}.txt`, p);
  console.log(`=== ${q}: ${await page.textContent('#status')}\n${p.split('Regeln:')[0]}`);
}
await page.locator('#research').screenshot({ path: OUT + 'research-prompt.png' });
await ctx.close();
