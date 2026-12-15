// 2.14 gezielte Oberflächenprüfung: graue Stationen ausblendbar (Abdeckung zählt weiter alle), Preisabdeckung in %, Energiebilanz-Anzeige
import { launch, open, searchPlace, OUT } from './e2e-lib.mjs';
const { ctx, page, log } = await launch('/tmp/claude-0/s/469257935097/scratchpad/prof-ui214-' + Date.now());
let fail = 0; const check = (n, ok, info = '') => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${n}${info ? ' – ' + info : ''}`); if (!ok) fail++; };
await open(page);
await page.evaluate(() => { const S = window.CC.settings(); S.ocmKey = 'proxy-injected'; S.car.current = 'any'; S.car.minKw = 0; localStorage.setItem('cc2.settings', JSON.stringify(S)); });
await open(page); await searchPlace(page, 'Frensdorf');
const a = await page.evaluate(() => ({ n: window.CC.state().cands.length, grey: window.CC.state().cands.filter(c => !c.offer).length, cov: (document.querySelector('#verdict').textContent.match(/Preisabdeckung[^·]*(·[^·]*){3}· \d+ % ohne Preis/) || [''])[0] }));
check('Standard: graue Stationen sichtbar', a.grey > 0, `${a.grey}/${a.n} ohne Preis`);
check('Preisabdeckung in % angezeigt', /\d+ % bestätigt · \d+ % unverbindlich · \d+ % Obergrenze · \d+ % veraltet · \d+ % ohne Preis/.test(a.cov), a.cov);
await page.locator('details.opts').evaluate(d => d.open = true); await page.check('#fGrey'); await page.waitForTimeout(800);
const b = await page.evaluate(() => ({ n: window.CC.state().cands.length, grey: window.CC.state().cands.filter(c => !c.offer).length, cov: (document.querySelector('#verdict').textContent.match(/Preisabdeckung[^·]*(·[^·]*){3}· \d+ % ohne Preis/) || [''])[0], txt: document.querySelector('#verdict').innerText }));
check('Ausblenden: keine grauen Stationen in Karte/Liste', b.grey === 0 && b.n === a.n - a.grey, `${b.n} angezeigt`);
check('Abdeckung zählt weiter alle Stationen (keine künstliche Verbesserung)', b.cov === a.cov && /derzeit ausgeblendet/.test(b.txt), b.cov);
await page.uncheck('#fGrey'); await page.waitForTimeout(500);
console.log('JS-Fehler:', log.filter(l => l.startsWith('[pageerror]')).slice(0, 3).join(' | ') || 'keine');
console.log(fail ? `\n${fail} FEHLER` : '\nALLE OK'); await ctx.close(); process.exit(fail ? 1 : 0);
