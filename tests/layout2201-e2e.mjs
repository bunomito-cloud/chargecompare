// 2.20.1/2.20.2 Regression: iPhone-Ansicht bleibt nach Orts-/Streckenwechseln bildschirmbreit (kein horizontaler Überlauf, keine
// Verkleinerung, keine überlappenden Felder) – allgemeiner Modus und Tesla-Modus. Emulation (iPhone 13). Aufruf: CC_URL=… node tests/layout2201-e2e.mjs
import { launch } from './e2e-lib.mjs';
const base = process.env.CC_URL || 'http://127.0.0.1:8765/';
let fail = 0; const check = (n, ok, info = '') => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${n}${info ? ' – ' + info : ''}`); if (!ok) fail++; };
const { ctx, page, log } = await launch('/tmp/claude-0/s/469257935097/scratchpad/prof-l2201-' + Date.now());
const meas = () => page.evaluate(() => {
  const vw = document.documentElement.clientWidth, sw = document.documentElement.scrollWidth;
  // sichtbare Inhalte außerhalb des Bildschirms (Karteninhalt ist abgeschnitten und zählt nicht)
  const over = [...document.querySelectorAll('main *')].filter(e => !e.closest('#map') && e.getClientRects().length && getComputedStyle(e).position !== 'fixed').filter(e => e.getBoundingClientRect().right > vw + 1).slice(0, 3).map(e => `${e.tagName.toLowerCase()}.${[...e.classList].join('.')} r=${Math.round(e.getBoundingClientRect().right)}`);
  const a = document.querySelector('#when').getBoundingClientRect(), b = document.querySelector('#energy').getBoundingClientRect();
  // 2.20.2: Textbreite – Überschriften/Tabellenköpfe dürfen nicht buchstabenweise umbrechen (mehr Zeilen als Wörter oder schmaler als ein Wort)
  const narrow = [...document.querySelectorAll('main caption, main th, main h2, main h3, main summary')].filter(e => e.getClientRects().length && !e.closest('#map') && (e.textContent || '').trim().length > 3).map(e => {
    const cs = getComputedStyle(e), r = e.getBoundingClientRect(), lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.25, t = e.textContent.trim();
    const words = t.split(/\s+/).length, lines = Math.round(r.height / lh), longest = Math.max(...t.split(/\s+/).map(w => w.length));
    return { t: t.slice(0, 40), w: Math.round(r.width), lines, words, bad: lines > words + 1 || r.width < longest * parseFloat(cs.fontSize) * 0.45 };
  }).filter(x => x.bad).slice(0, 3);
  const cap = document.querySelector('#summary caption'), capW = cap ? Math.round(cap.getBoundingClientRect().width) : null, cardW = cap ? Math.round(cap.closest('#summary').getBoundingClientRect().width) : null;
  return { vw, sw, iw: innerWidth, over, gap: Math.round(b.left - a.right), whenIn: a.left >= 0 && a.right <= vw, energyIn: b.right <= vw, narrow, capW, cardW };
});
const ok = m => m.sw <= m.vw && m.iw === m.vw && m.over.length === 0 && m.gap >= 0 && m.whenIn && m.energyIn && m.narrow.length === 0 && (m.capW == null || m.capW >= m.cardW * 0.8); // Tabellenüberschrift über (fast) volle Kartenbreite
const go = async () => { const r0 = await page.evaluate(() => window.CC.runs); await page.click('#go'); await page.waitForFunction(n => (window.CC.runs > n || document.querySelector('#status').classList.contains('err')) && !document.querySelector('#go').disabled, r0, { timeout: 240000 }); };
for (const [name, url] of [['allgemein', base], ['Tesla', base + 'tesla/']]) {
  await page.goto(url); await page.waitForFunction(() => window.CC);
  await page.evaluate(() => { const S = window.CC.settings(); S.ocmKey = 'proxy-injected'; localStorage.setItem('cc2.settings', JSON.stringify(S)); });
  const m0 = await meas(); check(`${name}: Start bildschirmbreit`, ok(m0), JSON.stringify(m0));
  for (const q of ['Fürth', 'Bamberg', 'Nürnberg Hauptbahnhof', 'Erlangen']) {
    await page.click('.seg button[data-mode=place]'); await page.fill('#place', q); await go();
    const m = await meas(); check(`${name}: nach Ortswechsel ${q}`, ok(m), JSON.stringify(m));
  }
  for (const [f, t] of [['Nürnberg', 'Bamberg'], ['Fürth', 'Würzburg']]) {
    await page.click('.seg button[data-mode=route]'); await page.fill('#from', f); await page.fill('#to', t); await go();
    const m = await meas(); check(`${name}: nach Strecke ${f}–${t}`, ok(m), JSON.stringify(m));
  }
  await page.click('.seg button[data-mode=place]');
}
check('keine JS-Fehler', !log.some(l => l.startsWith('[pageerror]')), log.filter(l => l.startsWith('[pageerror]')).slice(0, 2).join(' | '));
await ctx.close(); console.log(fail ? `\n${fail} FEHLER` : '\nALLE OK'); process.exit(fail ? 1 : 0);
