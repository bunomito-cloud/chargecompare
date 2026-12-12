// Gesamtabnahme Teil 1: Orte, Strecken, Filter, Zeitfenster, Zahlungsprofil – echte Daten, iPhone 13
import { launch, open, searchPlace, searchRoute, summary, OUT } from './e2e-lib.mjs';
import fs from 'node:fs';

const PROFILE = '/tmp/claude-0/s/469257935097/scratchpad/prof-final';
const only = process.argv[2];
const { ctx, page, log } = await launch(PROFILE);
await open(page);
// OCM-Schlüssel: in der Testumgebung injiziert der Netzwerk-Proxy den echten Schlüssel in den Header
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('cc2.settings') || '{}'); s.ocmKey = 'proxy-injected'; localStorage.setItem('cc2.settings', JSON.stringify(s)); });
await open(page);

const resFile = OUT + 'acceptance.json';
const results = fs.existsSync(resFile) ? JSON.parse(fs.readFileSync(resFile)) : {};
const nowLocal = () => new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Berlin' }).replace(' ', 'T').slice(0, 16);

async function shot(name) {
  await page.waitForFunction(() => window.CC.tilesReady, null, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(600);
  await page.locator('#map').screenshot({ path: `${OUT}${name}-map.png` });
  const first = page.locator('.rec').first();
  if (await first.count()) { await first.scrollIntoViewIfNeeded(); await first.screenshot({ path: `${OUT}${name}-rec1.png` }); }
  await page.locator('#verdict').screenshot({ path: `${OUT}${name}-verdict.png` }).catch(() => {});
}

async function setOpts(o) {
  await page.locator('details.opts').evaluate(d => d.open = true);
  for (const [k, v] of Object.entries(o)) {
    const el = page.locator(k);
    if (await el.isDisabled()) continue; // 2.1: Mindestleistung ist bei AC gesperrt
    if (await el.evaluate(e => e.tagName) === 'SELECT') await el.selectOption(String(v)); else await el.fill(String(v));
  }
}
const DEF = { '#radius': 15, '#current': 'dc', '#minKw': 50, '#soc': '', '#temp': '', '#reserve': 15, '#cons': 16, '#corridor': 5, '#energy': 40 };

const cases = [
  ...['Nürnberg', 'Fürth', 'Bamberg', 'Schweinfurt', 'München', 'Karlsruhe', 'Husum', '37073', 'Wien', 'Innsbruck', 'Bozen', 'Amsterdam', 'Zagreb', 'Madrid']
    .map(q => ({ id: 'ort-' + q, kind: 'place', q })),
  { id: 'ac-Fürth', kind: 'place', q: 'Fürth', opts: { '#current': 'ac', '#minKw': 0, '#radius': 5 } },
  { id: 'nacht-Fürth-0200', kind: 'place', q: 'Fürth', when: '2026-12-13T02:00' },
  { id: 'strecke-Nürnberg-München-90', kind: 'route', from: 'Nürnberg', to: 'München', opts: { '#soc': 90 } },
  { id: 'strecke-Nürnberg-München-40', kind: 'route', from: 'Nürnberg', to: 'München', opts: { '#soc': 40 } },
  { id: 'strecke-Nürnberg-Innsbruck', kind: 'route', from: 'Nürnberg', to: 'Innsbruck', opts: { '#soc': 80 } },
  { id: 'strecke-Nürnberg-Venedig-Brenner', kind: 'route', from: 'Nürnberg', to: 'Venedig', vias: ['Brennerpass'], opts: { '#soc': 80, '#temp': 2 } },
  { id: 'strecke-Nürnberg-Venedig-ohneSOC', kind: 'route', from: 'Nürnberg', to: 'Venedig', vias: ['Brennerpass'], opts: {} },
];

for (const c of cases) {
  if (only && !c.id.includes(only)) continue;
  const t0 = Date.now();
  try {
    await setOpts({ ...DEF, ...(c.opts || {}) });
    await page.fill('#when', c.when || nowLocal());
    if (c.kind === 'place') await searchPlace(page, c.q); else await searchRoute(page, c.from, c.to, c.vias || []);
    const s = await summary(page);
    s.status = await page.textContent('#status');
    s.verdict = (await page.textContent('#verdict'))?.trim();
    s.seconds = Math.round((Date.now() - t0) / 1000);
    s.at = new Date().toISOString();
    s.errors = log.splice(0).filter(l => !/favicon/.test(l));
    if (s.pricedKm) s.pricedKm = { n: s.pricedKm.length, first: s.pricedKm[0], last: s.pricedKm[s.pricedKm.length - 1], gapsOver80km: s.pricedKm.reduce((g, k, i, a) => (i && k - a[i - 1] > 80 ? [...g, [a[i - 1], k]] : g), []) };
    results[c.id] = s;
    await shot(c.id);
    console.log(`✓ ${c.id}: ${s.status} (${s.seconds}s)`);
  } catch (e) {
    results[c.id] = { error: String(e.message || e), status: await page.textContent('#status').catch(() => ''), errors: log.splice(0) };
    console.log(`✗ ${c.id}: ${e.message}`);
  }
  fs.writeFileSync(resFile, JSON.stringify(results, null, 1));
}

// Zahlungsprofil: ohne Karten/Apple Pay dürfen Ad-hoc-Angebote nicht empfohlen werden
if (!only || 'zahlung'.includes(only)) {
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('cc2.settings')); s.profile = { tesla: true, visa: false, mastercard: false, girocard: false, maestro: false, applepay: false, apps: false, rfid: false }; localStorage.setItem('cc2.settings', JSON.stringify(s)); });
  await open(page); await setOpts(DEF); await page.fill('#when', nowLocal());
  await searchPlace(page, 'Nürnberg');
  const s = await summary(page); s.status = await page.textContent('#status');
  results['zahlung-nur-Tesla-Konto'] = s; console.log('✓ zahlung-nur-Tesla-Konto', s.recs.map(r => r.op + ' ' + r.tarif).join(' | '));
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('cc2.settings')); delete s.profile; localStorage.setItem('cc2.settings', JSON.stringify(s)); });
  fs.writeFileSync(resFile, JSON.stringify(results, null, 1));
}
await ctx.close();
