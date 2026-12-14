// Abnahme 2.9 – LadeVerbundPlus/N-ERGIE an echten AFIR-Stationen, Tesla-Anzeige, OCM-Schlüssel maskiert, Lesbarkeit (iPhone-Emulation)
import { launch, open, OUT, BASE } from './e2e-lib.mjs';
import fs from 'node:fs';
const prof = '/tmp/claude-0/s/469257935097/scratchpad/prof-29';
fs.rmSync(prof, { recursive: true, force: true });
const { ctx, page } = await launch(prof);
const tag = BASE.startsWith('https') ? 'live' : 'lokal';
const R = [], fails = [];
const check = (ok, msg) => { R.push((ok ? 'OK ' : 'FEHLER ') + msg); if (!ok) fails.push(msg); };
const errs = []; page.on('pageerror', e => errs.push(e.message));
await open(page);
await page.evaluate(() => { const S = window.CC.settings(); S.ocmKey = 'proxy-injected'; localStorage.setItem('cc2.settings', JSON.stringify(S)); });
await open(page);
check(/^2\.(9|10)/.test(await page.evaluate(() => window.CC.version)), 'Version 2.9.x/2.10.x');
async function search(q, current = 'ac', radius = 1) {
  for (let i = 0; i < 2; i++) {
    await page.waitForTimeout(1300);
    await page.locator('details.opts').evaluate(d => d.open = true);
    await page.selectOption('#current', current); await page.fill('#radius', String(radius));
    const r0 = await page.evaluate(() => window.CC.runs);
    await page.click('.seg button[data-mode=place]'); await page.fill('#place', q); await page.click('#go');
    await page.waitForFunction(n => (window.CC.runs > n || document.querySelector('#status').classList.contains('err')) && !document.querySelector('#go').disabled, r0, { timeout: 120000 });
    if (!(await page.evaluate(() => document.querySelector('#status').classList.contains('err')))) return;
  }
}
async function setPlan(prov, plan) {
  await page.click('#btnSettings');
  if (prov) await page.selectOption(`[data-contract=${prov}]`, plan);
  const info = await page.evaluate(p => ({ tesla: document.querySelector('#sContracts .contract')?.innerText || '', sel: p ? document.querySelector(`[data-seltxt=${p}]`)?.innerText || '' : '', ocmType: document.querySelector('#sOcm').type }), prov);
  await page.click('#saveSet'); await page.waitForTimeout(400);
  return info;
}
const at = (re, addr) => page.evaluate(([re, addr]) => { const s = window.CC.state(); const c = (s.base || s.cands).find(c => new RegExp(re, 'i').test(c.st.op) && c.st.addr.includes(addr));
  return c && { price: c.offer?.energy, mine: !!c.offer?.mine, label: c.offer?.label, idle: c.offer?.idle, kw: c.st.maxKw, contract: c.offers.find(o => o.mine && o.kind === 'contract')?.energy, adhoc: Math.min(...c.offers.filter(o => !o.mine && o.energy != null).map(o => o.energy)) }; }, [re, addr]);

// Einstellungen: Tesla verständlich, OCM-Schlüssel maskiert
let s0 = await setPlan('nergie', 'strom');
check(/Tesla-Fahrertarif – automatisch über das Tesla-Zahlungsprofil berücksichtigt/.test(s0.tesla) && !/kein Vertrag/.test(s0.tesla), `Tesla: „${s0.tesla.replace(/\s+/g, ' ').slice(0, 110)}“`);
check(s0.ocmType === 'password', 'OCM-Schlüssel standardmäßig maskiert');
check(/Sondertarif für Energiekund/.test(s0.sel) && s0.sel.length > 40, `Tarifbezeichnung vollständig lesbar: „${s0.sel.slice(0, 120)}“`);
// 2.9.2: Auswahlhilfe LadeVerbundPlus ↔ N-ERGIE und Hinweis bei Doppelauswahl (Dialog ohne Speichern schließen)
await page.click('#btnSettings');
const hint0 = await page.evaluate(() => [...document.querySelectorAll('#sContracts .seltxt.hint')].map(e => e.innerText).join(' | '));
const ov0 = await page.evaluate(() => !document.querySelector('#sContractsOverlap').hidden);
await page.selectOption('[data-contract=ladeverbund]', 'partner');
const ov1 = await page.evaluate(() => { const e = document.querySelector('#sContractsOverlap'); return { vis: !e.hidden && e.offsetHeight > 0, txt: e.innerText }; });
await page.keyboard.press('Escape'); await page.waitForTimeout(300);
check(/Partner-Tarif/.test(hint0) && /Nur für N-ERGIE-Stromkund/.test(hint0), 'Auswahlhilfe LadeVerbundPlus/N-ERGIE sichtbar');
check(!ov0 && ov1.vis && /genügt die Auswahl „N-ERGIE“/.test(ov1.txt), `Hinweis bei Doppelauswahl: „${ov1.txt.slice(0, 90)}…“`);
check(await page.evaluate(() => !window.CC.settings().contracts.ladeverbund), 'Abbrechen übernimmt die Doppelauswahl nicht');

await search('Mainstraße 20, 90451 Nürnberg', 'ac', 1);
let a = await at('^N-ERGIE', 'Mainstr. 20');
check(a && a.price === 0.42 && a.mine, `N-ERGIE-eigene AC-Station Mainstr. 20: ${a?.price} €/kWh (${a?.label})`);
check(a?.idle?.from === 240 && /20:00 und 08:00/.test(a?.idle?.note || ''), 'Blockiergebühr Normalladen ab 240 min, nachts an AC ausgenommen');
await search('Sacker Hauptstraße 42, 90765 Fürth', 'ac', 1);
a = await at('^infra f', 'Sacker Hauptstra');
check(a && a.price === 0.44 && a.mine, `Andere LadeVerbundPlus-Station (infra fürth): ${a?.price} €/kWh`);
await search('Norikerstraße, 90402 Nürnberg', 'dc', 1);
a = await at('^N-ERGIE', 'Norikerstr');
check(a && a.price === 0.52 && a.mine && a.idle?.from === 60, `Schnellladen im Verbund (N-ERGIE DC ${a?.kw} kW): ${a?.price} €/kWh, Blockiergebühr ab 60 min`);
// LadeVerbundPlus-Standardtarif
await setPlan('nergie', ''); await setPlan('ladeverbund', 'standard');
await search('Norikerstraße, 90402 Nürnberg', 'dc', 1);
a = await at('^N-ERGIE', 'Norikerstr');
check(a && a.contract === 0.68 && a.price === Math.min(0.68, a.adhoc), `LadeVerbundPlus-Standardtarif DC 0,68 €/kWh erkannt; bewertet wird der günstigere nutzbare Tarif: ${a?.price} €/kWh (Ad-hoc ${a?.adhoc})`);
const k = await page.evaluate(() => { const s = window.CC.state(); const c = (s.base || s.cands).find(c => /^N-ERGIE/.test(c.st.op) && c.offer?.mine); if (!c) return null; const b = document.createElement('div'); b.innerHTML = window.CC.cardOf(c.st.id); document.body.append(b); const el = b.querySelector('.facts .save'); const cs = el && getComputedStyle(el); const out = el ? { txt: el.innerText, fg: cs.color, bg: cs.backgroundColor } : null; b.remove(); return out; });
check(!k || (k.fg !== k.bg), `„Mit deinem Tarif“: ${k ? `Schrift ${k.fg} auf ${k.bg}` : 'keine Ersparniszeile (Tarif nicht günstiger)'}`);
// Datenerhalt
await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.CC);
check(await page.evaluate(() => window.CC.settings().contracts.ladeverbund === 'standard' && !window.CC.settings().contracts.nergie && window.CC.settings().ocmKey === 'proxy-injected'), 'Nach Neustart: Ladekartenprofil und OCM-Schlüssel erhalten');
const ex = await page.evaluate(() => import('./js/store.js').then(m => m.exportAll()));
check(!/proxy-injected/.test(ex) && !/0,29|Supercharger Fürth/.test(await (await fetch(BASE + 'js/store.js')).text()), 'Export ohne Schlüssel; keine persönlichen Vergleichswerte im öffentlichen Code');
// 2.9.2: Petrol Ad-hoc (SI) ohne Ladekarte, Enel On Your Way (IT) mit Auswahl
await search('Ljubljana', 'dc', 10);
const lj = await page.evaluate(() => { const s = window.CC.state(); return (s.base || s.cands).filter(c => /^PETROL/i.test(c.st.op)).map(c => ({ p: c.offer?.energy, src: c.offer?.providerId, min: c.offer?.minute })); });
check(lj.length && lj.every(x => x.src === 'petrol' && [0.51, 0.73].includes(x.p) && x.min?.v > 0), `Ljubljana: Petrol-Stationen mit Ad-hoc-Preis ${JSON.stringify(lj.slice(0, 3))}`);
await setPlan('enelx', 'ppu');
await search('Mestre', 'dc', 10);
const me = await page.evaluate(() => { const s = window.CC.state(); return (s.base || s.cands).filter(c => /^(Enel|Ewiva)/i.test(c.st.op)).map(c => ({ p: c.offers.find(o => o.providerId === 'enelx')?.energy, up: c.offers.find(o => o.providerId === 'enelx')?.upTo })); });
check(me.length && me.every(x => [0.79, 0.82, 0.63, 0.61].includes(x.p)), `Mestre: Enel/Ewiva mit Enel-App-Preis (2.10: Tag/Nacht laut Preisliste) ${JSON.stringify(me.slice(0, 3))}`);
await setPlan('enelx', '');
check(errs.length === 0, `keine JS-Fehler ${errs.slice(0, 2).join(' | ')}`);
fs.writeFileSync(`${OUT}acceptance29-${tag}.json`, JSON.stringify({ tag, at: new Date().toISOString(), R, fails }, null, 1));
R.forEach(l => console.log('  ' + l)); console.log(fails.length ? `FEHLER: ${fails.length}` : 'ALLE OK');
await ctx.close(); process.exit(fails.length ? 1 : 0);
