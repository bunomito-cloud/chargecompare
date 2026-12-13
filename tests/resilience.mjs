// Netzwerk- und Quellenausfälle: Die App muss weiterarbeiten oder verständlich melden – nie abstürzen, nie Daten erfinden.
// Live zusätzlich: Offline-Neustart aus dem Service-Worker-Cache.
import { launch, open, OUT, BASE } from './e2e-lib.mjs';
import fs from 'node:fs';

const prof = '/tmp/claude-0/s/469257935097/scratchpad/prof-res';
fs.rmSync(prof, { recursive: true, force: true });
const tag = BASE.startsWith('https') ? 'live' : 'lokal';
const R = []; const fails = [];
const check = (ok, msg) => { R.push((ok ? 'OK ' : 'FEHLER ') + msg); if (!ok) fails.push(msg); };
const { ctx, page, log } = await launch(prof);
await open(page);
await page.evaluate(() => { const S = window.CC.settings(); S.ocmKey = 'proxy-injected'; localStorage.setItem('cc2.settings', JSON.stringify(S)); });
await open(page);

async function search(q, block) {
  if (block) await page.route(block, r => r.abort());
  const r0 = await page.evaluate(() => window.CC.runs);
  await page.click('.seg button[data-mode=place]'); await page.fill('#place', q); await page.click('#go');
  await page.waitForFunction(n => window.CC.runs > n || (!document.querySelector('#go').disabled && /Fehler|nicht gefunden|nicht erreichbar|antwortet nicht|fehlgeschlagen|HTTP|Netz|Internet/i.test(document.querySelector('#status').textContent)), r0, { timeout: 120000 });
  await page.waitForTimeout(500);
  const s = await page.evaluate(n => { const r = window.CC.state(); return { ran: window.CC.runs > n, status: document.querySelector('#status').textContent, n: r?.cands.length || 0, exact: r ? r.cands.filter(c => c.detourExact).length : 0, recs: r?.recs.length || 0, sources: r ? r.sources.map(x => (x.ok ? 'OK ' : 'FEHLER ') + x.name) : [] }; }, r0);
  if (block) await page.unroute(block);
  return s;
}

let s = await search('90402 Nürnberg', '**/router.project-osrm.org/**');
check(s.ran && s.n > 0 && s.exact === 0 && s.recs > 0, `OSRM nicht erreichbar: ${s.n} Stationen, Mehrwege als Schätzung (0 exakt), ${s.recs} Empfehlungen [${s.sources.join("; ")}] ${s.status.slice(0, 80)}`);
// 2.7: Nominatim allein gestört -> Rückfall Photon; beide gestört -> verständliche Meldung
s = await search('80331 München', '**/nominatim.openstreetmap.org/**');
check(s.ran && s.n > 0, `Nominatim nicht erreichbar: Rückfall auf Photon, Suche ausgeführt (${s.n} Stationen)`);
s = await search('86150 Augsburg', /nominatim\.openstreetmap\.org|photon\.komoot\.io/);
check(!s.ran && /nicht erreichbar|antwortet nicht/.test(s.status), `Ortssuche (Nominatim und Photon) nicht erreichbar: verständliche Meldung „${s.status.slice(0, 100)}“`);
s = await search('97070 Würzburg', '**/uekala.github.io/**');
check(s.ran && s.sources.some(x => /FEHLER .*AFIR/.test(x)), `AFIR-Quelle (DE) ausgefallen: als Fehler gekennzeichnet (${s.sources.join('; ')}), ${s.n} Stationen aus übrigen Quellen`);
s = await search('1010 Wien', '**/api.openchargemap.io/**');
check(s.ran ? s.sources.some(x => /FEHLER .*Open Charge Map/.test(x)) || s.n === 0 : /Fehler|nicht/i.test(s.status), `OCM ausgefallen (Wien): Ausfall gemeldet, keine erfundenen Stationen (${s.n}; ${s.sources.join('; ') || s.status.slice(0, 80)})`);
s = await search('1010 Wien');
check(s.ran && s.n > 0, `Wien wieder normal: ${s.n} Stationen, ${s.recs} Empfehlungen`);
s = await search('28013 Madrid');
check(s.ran && s.n > 0, `internationale Suche Madrid: ${s.n} Stationen`);

if (BASE.startsWith('https')) {
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(2500); // Service Worker aktiv
  await ctx.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => { });
  const ok = await page.waitForFunction(() => window.CC && document.querySelector('#go'), null, { timeout: 15000 }).then(() => true).catch(() => false);
  const st = ok ? await page.evaluate(() => window.CC.settings().ocmKey) : null;
  check(ok && st === 'proxy-injected', 'offline: App startet aus dem Cache, Einstellungen vorhanden');
  if (ok) {
    s = await search('90402 Nürnberg').catch(e => ({ ran: false, status: String(e) }));
    check(!s.ran, `offline: Suche meldet Fehler statt alter Daten („${(s.status || '').slice(0, 90)}“)`);
  }
  await ctx.setOffline(false);
}
const errs = log.filter(l => /pageerror|TypeError|ReferenceError|Content Security/.test(l));
check(!errs.length, `keine Skript- oder CSP-Fehler (${errs.length}) ${errs.slice(0, 2).join(' | ')}`);
fs.writeFileSync(`${OUT}resilience-${tag}.json`, JSON.stringify({ R, fails }, null, 1));
R.forEach(x => console.log(x)); console.log(fails.length ? `FEHLER: ${fails.length}` : 'ALLE OK');
await ctx.close();
