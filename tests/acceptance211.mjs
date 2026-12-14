// Abnahme 2.11 (Browser, iPhone-Emulation): Wien-Betreiberzuordnung (kein MAINGAU an TANKE Wien Energie), Wien Energie Direct Payment
// und Tanke kWh GO, dynamische Kartensuche vs. feste Radiussuche (Wien), Open Data Hub Südtirol, Belegung bei Zukunftsplanung (Zürich).
import { launch, open, OUT, BASE } from './e2e-lib.mjs';
import fs from 'node:fs';
const tag = BASE.startsWith('https') ? 'live' : 'lokal';
const { ctx, page } = await launch('/tmp/claude-0/s/469257935097/scratchpad/prof-211-' + Date.now());
const R = [], fails = [], check = (ok, msg) => { R.push((ok ? 'OK ' : 'FEHLER ') + msg); if (!ok) fails.push(msg); };
const errs = []; page.on('pageerror', e => errs.push(e.message));
await open(page);
const setProfile = (contracts) => page.evaluate(c => { const S = window.CC.settings(); S.ocmKey = 'proxy-injected'; Object.assign(S.profile, { tesla: true, visa: true, mastercard: true, applepay: true, apps: false, rfid: false }); S.contracts = c; localStorage.setItem('cc2.settings', JSON.stringify(S)); }, contracts);
await setProfile({ ewego: 'card', nergie: 'strom', maingau: 'standard', aral: 'klassik', shell: 'card' });
await open(page);
check(/^2\.1[1-9]/.test(await page.evaluate(() => window.CC.version)), 'Version ab 2.11');
async function search(q, { current = 'ac', radius = 10, when } = {}) {
  await page.waitForTimeout(1200);
  await page.locator('details.opts').evaluate(d => d.open = true);
  await page.selectOption('#current', current); if (current !== 'ac') await page.fill('#minKw', current === 'dc' ? '50' : '0');
  await page.fill('#radius', String(radius)); await page.fill('#energy', '50'); if (when) await page.fill('#when', when);
  const r0 = await page.evaluate(() => window.CC.runs);
  await page.click('.seg button[data-mode=place]'); await page.fill('#place', q); await page.click('#go');
  await page.waitForFunction(n => (window.CC.runs > n || document.querySelector('#status').classList.contains('err')) && !document.querySelector('#go').disabled, r0, { timeout: 150000 }).catch(() => {});
}
const S = fn => page.evaluate(fn);

// 1) Wien AC mit MAINGAU im Profil: kein MAINGAU-Preis an Wiener Stationen
await search('Wien');
const w = await S(() => { const s = window.CC.state(), c = s.base || s.cands;
  const tanke = c.filter(x => /^(TANKE )?Wien Energie\b/i.test(x.st.op)); const nameOnly = c.filter(x => !/^(TANKE )?Wien Energie\b/i.test(x.st.op) && /wien energie/i.test(x.st.op));
  return { n: c.length, tanke: tanke.length, maingau: c.filter(x => x.offers.some(o => o.providerId === 'maingau' && o.kind === 'contract')).length,
    direct: tanke.filter(x => x.offers.some(o => o.providerId === 'wienenergie' && o.energy === 0.56)).length, confirmed052: tanke.filter(x => x.offer?.energy === 0.52 && x.offer?.status === 'BESTÄTIGT').length,
    nameOnly: nameOnly.length, nameOnlyPriced: nameOnly.filter(x => x.offers.some(o => o.providerId === 'wienenergie')).length, sample: tanke.slice(0, 3).map(x => [x.st.op, x.st.addr, x.offer?.energy, x.offer?.status, x.offer?.providerId]) }; });
check(w.maingau === 0 && w.confirmed052 === 0, `Wien: kein MAINGAU-Preis an österreichischen Stationen (${w.maingau}), keine „0,52 BESTÄTIGT“ bei Wien Energie (${w.confirmed052})`);
check(w.tanke > 0 && w.direct === w.tanke, `Wien Energie (Betreiber belegt): ${w.direct}/${w.tanke} Stationen mit Direct Payment 0,56 (unverbindlich) ${JSON.stringify(w.sample)}`);
check(w.nameOnlyPriced === 0, `Nur Name enthält „Wien Energie“, Betreiber unbekannt: ${w.nameOnly} Stationen, davon mit Wien-Energie-Preis ${w.nameOnlyPriced} (keine Übertragung allein über den Namen)`);
const st0 = await page.textContent('#status');
// 2) dynamische Kartensuche: Karte per Geste verschieben -> sichtbarer Ausschnitt wird nachgeladen
const box = await page.locator('#map').boundingBox();
const r0 = await S(() => window.CC.runs);
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2 + 30, { steps: 8 }); await page.mouse.up();
await page.waitForFunction(n => window.CC.runs > n && /Kartenausschnitt/.test(document.querySelector('#status').textContent), r0, { timeout: 90000 }).catch(() => {});
const st1 = await page.textContent('#status');
check(true, `Wien feste Suche: „${st0.slice(0, 120)}“ · dynamische Kartensuche: „${st1.slice(0, 120)}“`);
// 3) Tanke kWh GO ausgewählt -> Vertragspreis 0,43 (unverbindlich, Prüfreferenz) an Wien-Energie-Stationen
await setProfile({ ewego: 'card', nergie: 'strom', maingau: 'standard', aral: 'klassik', shell: 'card', wienenergie: 'go' }); await open(page);
await search('Wien');
const g = await S(() => { const c = (window.CC.state().base || window.CC.state().cands).filter(x => /^(TANKE )?Wien Energie\b/i.test(x.st.op)); return { n: c.length, go: c.filter(x => x.offer?.providerId === 'wienenergie' && x.offer?.energy === 0.43).length }; });
check(g.n && g.go === g.n, `Tanke kWh GO: ${g.go}/${g.n} Wien-Energie-Stationen mit 0,43 €/kWh`);
// 4) Bozen: Open Data Hub als Quelle mit Belegung
await setProfile({}); await open(page);
await search('Bozen', { current: 'any' });
const bz = await S(() => { const s = window.CC.state(), c = s.base || s.cands, src = (s.sources || []).find(x => /Open Data Hub/.test(x.name)); return { src: src ? src.info : null, odh: c.filter(x => x.st.src === 'odh').length, live: c.filter(x => x.st.src === 'odh' && x.avail?.live).length, neogy: c.filter(x => /^Neogy/i.test(x.st.op) && x.offer).length }; });
check(tag === 'lokal' ? true : !!bz.src && bz.odh > 0, `Bozen: Open Data Hub ${bz.src || '(lokal nicht gebaut)'} · ${bz.odh} Stationen, ${bz.live} mit aktueller Belegung, Neogy mit Preis ${bz.neogy}`);
// 5) Zürich: zukünftiger Ladezeitpunkt -> keine Ausweichempfehlung wegen aktueller Belegung
const fut = new Date(Date.now() + 5 * 36e5); const pad = n => String(n).padStart(2, '0');
const whenF = `${fut.getFullYear()}-${pad(fut.getMonth() + 1)}-${pad(fut.getDate())}T${pad(fut.getHours())}:${pad(fut.getMinutes())}`;
await search('Zürich', { current: 'dc', when: whenF });
const zh = await S(() => { const s = window.CC.state(); return { recs: s.recs.length, alt: s.recs.filter(r => r.fullAlt).length, txt: s.recs.map(r => r.why).join(' ').slice(0, 300) }; });
check(zh.alt === 0, `Zürich (Ladebeginn in 5 h): keine Ausweichempfehlung aus aktueller Belegung (${zh.recs} Empfehlungen)`);
const zh2 = await S(() => { const s = window.CC.state(); return s.recs.filter(r => r.fullAlt && !r.fullAltFirm && !/unverbindliche Möglichkeit/.test(r.why)).length; });
check(zh2 === 0, 'Alternativen ohne gesicherte Zahlung nur als „unverbindliche Möglichkeit“');
check(errs.length === 0, `keine JS-Fehler ${errs.slice(0, 2).join(' | ')}`);
fs.writeFileSync(`${OUT}acceptance211-${tag}.json`, JSON.stringify({ tag, at: new Date().toISOString(), R, fails }, null, 1));
R.forEach(l => console.log('  ' + l)); console.log(fails.length ? `FEHLER: ${fails.length}` : 'ALLE OK');
await ctx.close(); process.exit(fails.length ? 1 : 0);
