// 2.13.2 Regressionstest Karte: Tesla-T an jedem eindeutig identifizierten Supercharger – unabhängig von Preis/Empfehlung/Status,
// nach Zoomen/Verschieben (dynamisches Nachladen) und in gruppierten Markierungen; nie bei Fremdanbietern/Destination Chargern.
// Aufruf: CC_URL=<App> node tests/teslaT-e2e.mjs "Fürth,Nürnberg,Innsbruck,Bozen,Verona"
import { launch, open, searchPlace, OUT } from './e2e-lib.mjs';
const PLACES = (process.argv[2] || 'Fürth,Nürnberg,Innsbruck,Bozen,Verona').split(',');
const { ctx, page, log } = await launch('/tmp/claude-0/s/469257935097/scratchpad/prof-teslaT-' + Date.now());
let fail = 0; const check = (n, ok, info = '') => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${n}${info ? ' – ' + info : ''}`); if (!ok) fail++; };
await open(page);
await page.evaluate(() => { const S = window.CC.settings(); S.ocmKey = 'proxy-injected'; S.car.current = 'any'; S.car.minKw = 0; localStorage.setItem('cc2.settings', JSON.stringify(S)); });
await open(page);
const audit = () => page.evaluate(() => {
  const s = window.CC.state(), mi = new Map(window.CC.markerInfo().map(m => [m.id, m]));
  const out = { sc: 0, scT: 0, scNoPrice: 0, scRec: 0, other: 0, otherT: 0, teslaDest: 0, bad: [] };
  const recIds = new Set(s.recs.map(r => r.c.st.id));
  for (const c of s.cands) { const m = mi.get(c.st.id); if (!m) continue; const hasT = /class="tt"/.test(m.html);
    if (window.CC.isSC(c.st)) { out.sc++; if (hasT && m.sc) out.scT++; else out.bad.push('ohne T: ' + c.st.addr); if (!c.offer) out.scNoPrice++; if (recIds.has(c.st.id)) out.scRec++; }
    else { out.other++; if (c.st.isTesla) out.teslaDest++; if (hasT) { out.otherT++; out.bad.push('T falsch: ' + c.st.op + ' ' + c.st.addr); } } }
  return out; });
for (const q of PLACES) {
  await searchPlace(page, q);
  let a = await audit();
  check(`${q}: Tesla-T an allen Superchargern`, a.sc > 0 && a.scT === a.sc, `${a.scT}/${a.sc} (davon ohne Preis ${a.scNoPrice}, Empfehlung ${a.scRec})`);
  check(`${q}: kein T bei Fremdanbietern/Destination Chargern`, a.otherT === 0, `${a.other} andere, davon Tesla Destination ${a.teslaDest}${a.bad.length ? ' · ' + a.bad.slice(0, 2).join('; ') : ''}`);
  // gruppierte Markierungen: Zoom heraus → mindestens ein Cluster trägt das T, wenn ein Supercharger darin liegt
  const sc = await page.evaluate(() => { const c = window.CC.state().cands.find(c => window.CC.isSC(c.st)); return c && [c.st.lat, c.st.lon]; });
  await page.evaluate(([la, lo]) => { window.CC.map().setView([la, lo], 10); }, sc); await page.waitForTimeout(900);
  const cl = await page.evaluate(() => ({ clusterT: document.querySelectorAll('#map .pmc .tt').length, markerT: document.querySelectorAll('#map .pm .tt').length }));
  check(`${q}: Cluster/Marker zeigen T bei Zoom 10`, cl.clusterT + cl.markerT > 0, `Cluster mit T ${cl.clusterT}, Einzelmarker mit T ${cl.markerT}`);
  await page.locator('#map').screenshot({ path: `${OUT}teslaT-${q}-z10.png` });
  // Nutzergeste: Hineinzoomen auf den Supercharger → dynamisches Nachladen → T erhalten
  const n = await page.evaluate(() => window.CC.runs);
  await page.evaluate(([la, lo]) => { document.getElementById('map').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); window.CC.map().setView([la, lo], 15); }, sc);
  await page.waitForFunction(n => window.CC.runs > n && !document.querySelector('#go').disabled, n, { timeout: 90000 }).catch(() => {});
  await page.waitForTimeout(600);
  a = await audit();
  const vis = await page.evaluate(() => [...document.querySelectorAll('#map .pm .tt')].filter(e => { const r = e.getBoundingClientRect(); return r.width >= 14 && getComputedStyle(e).visibility === 'visible' && getComputedStyle(e).display !== 'none'; }).length);
  check(`${q}: nach Zoom/Verschieben + Nachladen T erhalten und sichtbar (≥ 14 px)`, a.sc > 0 && a.scT === a.sc && vis > 0, `${a.scT}/${a.sc}, sichtbar ${vis}, Ausschnitt ${await page.evaluate(() => !!window.CC.state().viewport)}`);
  await page.locator('#map').screenshot({ path: `${OUT}teslaT-${q}-z15.png` });
}
// Preis unbekannt/nicht nutzbar: Zahlungsprofil ohne Tesla/Karten → Supercharger ohne bewerteten Preis, T muss bleiben
await page.evaluate(() => { const S = window.CC.settings(); for (const k of Object.keys(S.profile)) if (typeof S.profile[k] === 'boolean') S.profile[k] = false; localStorage.setItem('cc2.settings', JSON.stringify(S)); });
await open(page); await searchPlace(page, PLACES[0]);
{ const a = await audit(); check(`${PLACES[0]} ohne passendes Zahlungsprofil: T auch ohne nutzbaren Preis`, a.sc > 0 && a.scT === a.sc && a.scNoPrice > 0, `${a.scT}/${a.sc}, ohne Preis ${a.scNoPrice}`);
  const sc = await page.evaluate(() => { const c = window.CC.state().cands.find(c => window.CC.isSC(c.st)); return [c.st.lat, c.st.lon]; });
  await page.evaluate(([la, lo]) => window.CC.map().setView([la, lo], 15), sc); await page.waitForTimeout(800); await page.locator('#map').screenshot({ path: `${OUT}teslaT-ohnePreis-z15.png` }); }
console.log('JS-Fehler:', log.filter(l => l.startsWith('[pageerror]')).slice(0, 3).join(' | ') || 'keine');
console.log(fail ? `\n${fail} FEHLER` : '\nALLE OK');
await ctx.close(); process.exit(fail ? 1 : 0);
