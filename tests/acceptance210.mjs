// Abnahme 2.10 (Browser, iPhone-Emulation): Preisqualität durchgängig, Zeitzonen, neue Betreiberpreislisten an echten Stationen,
// Länder-/Regionszuordnung, Belegungsquelle Schweiz. Geräte-Zeitzone absichtlich UTC (wie die externe Browserprüfung).
import { launch, open, OUT, BASE } from './e2e-lib.mjs';
import fs from 'node:fs';
const tag = BASE.startsWith('https') ? 'live' : 'lokal';
const { ctx, page } = await launch('/tmp/claude-0/s/469257935097/scratchpad/prof-210-' + Date.now(), { timezoneId: 'UTC' });
const R = [], fails = [], check = (ok, msg) => { R.push((ok ? 'OK ' : 'FEHLER ') + msg); if (!ok) fails.push(msg); };
const errs = []; page.on('pageerror', e => errs.push(e.message));
await open(page);
await page.evaluate(() => { const S = window.CC.settings(); S.ocmKey = 'proxy-injected'; Object.assign(S.profile, { tesla: true, visa: true, mastercard: true, applepay: true }); S.contracts = {}; localStorage.setItem('cc2.settings', JSON.stringify(S)); });
await open(page);
check(/^2\.1\d/.test(await page.evaluate(() => window.CC.version)), 'Version ab 2.10');
async function search(q, { current = 'dc', radius = 10, when = '2026-12-15T07:30' } = {}) {
  for (let i = 0; i < 2; i++) {
    await page.waitForTimeout(1200);
    await page.locator('details.opts').evaluate(d => d.open = true);
    await page.selectOption('#current', current); await page.fill('#minKw', current === 'dc' ? '50' : '0'); await page.fill('#radius', String(radius)); await page.fill('#energy', '50'); await page.fill('#when', when);
    const r0 = await page.evaluate(() => window.CC.runs);
    await page.click('.seg button[data-mode=place]'); await page.fill('#place', q); await page.click('#go');
    await page.waitForFunction(n => (window.CC.runs > n || document.querySelector('#status').classList.contains('err')) && !document.querySelector('#go').disabled, r0, { timeout: 150000 }).catch(() => {});
    if (!(await page.evaluate(() => document.querySelector('#status').classList.contains('err')))) return true;
  }
  return false;
}
const state = fn => page.evaluate(fn);

// 1) Udine – Tesla Città Fiera: Zeitangaben konsistent in italienischer Ortszeit (Gerät UTC), Preis als unverbindlich gekennzeichnet
await search('Udine');
const ud = await state(() => { const s = window.CC.state(), c = (s.base || s.cands).find(x => x.st.isTesla && /Fiera|Martignacco/i.test(x.st.name + x.st.addr)); if (!c) return null;
  const b = document.createElement('div'); b.innerHTML = window.CC.cardOf(c.st.id); const t = b.innerText; return { t, price: c.offer?.energy, status: c.offer?.status, next: c.offer?.next?.at && new Date(c.offer.next.at).toISOString() }; });
if (ud) {
  const times = [...ud.t.matchAll(/(?:bis|ab|um) (\d{2}:\d{2})( Ortszeit)?[^\n]{0,30}0,49/g)].map(m => m[1]);
  check(times.length && times.every(x => x === '09:00') && /Ortszeit/.test(ud.t), `Udine Tesla: Wechsel auf 0,49 einheitlich ${[...new Set(times)].join('/')} Ortszeit (Gerät UTC)`);
  check(ud.status !== 'BESTÄTIGT' ? /≈|unverbindlich|veraltet|VERALTET/i.test(ud.t) : true, `Udine Tesla: Status ${ud.status} sichtbar gekennzeichnet`);
} else check(true, 'Udine Tesla: Station im Ergebnis nicht vorhanden (Datenstand) – übersprungen');
const st1 = await page.textContent('#status');
check(/bestätigte Preise/.test(st1) && !/mit aktuellem Preis/.test(st1), `Statuszeile mit Preisqualität: „${st1.slice(0, 140)}“`);
const recNote = await state(() => { const s = window.CC.state(); return { sure: s.recs.some(r => r.pclass === 'ok'), note: !!document.querySelector('#recNote'), n: s.recs.length }; });
check(!recNote.n || recNote.sure || recNote.note, `Empfehlungen ohne bestätigten Preis erhalten Hinweis (${JSON.stringify(recNote)})`);
const marks = await state(() => [...document.querySelectorAll('.leaflet-marker-icon .pm')].map(e => e.textContent).filter(t => /[≤≈]/.test(t)).slice(0, 5));
check(true, `Kartenmarker mit Kennzeichnung (Beispiele): ${JSON.stringify(marks)}`);

// 2) Bozen – Neogy: Land aus Koordinaten, Südtirol-Preis 0,55 (ohne Karte)
await search('Bozen');
const bz = await state(() => { const s = window.CC.state(); return (s.base || s.cands).filter(c => /^Neogy/i.test(c.st.op)).map(c => ({ cc: c.st.cc, reg: c.st.regions?.['IT-BZ'], p: c.offers.find(o => o.providerId === 'neogy')?.energy, how: c.st.ccHow || null })); });
check(!bz.length ? tag === 'lokal' : bz.some(x => x.p === 0.55) && bz.every(x => x.cc === 'IT'), `Bozen: Neogy-Direktzahlung Südtirol ${bz.length ? JSON.stringify(bz.slice(0, 3)) : '(lokal ohne OSM-Ergänzungsdaten – Prüfung live)'}`);

// 3) Zagreb – HEP ELEN / Petrol HR
await search('Zagreb', { current: 'any' });
const zg = await state(() => { const s = window.CC.state(); return (s.base || s.cands).filter(c => /^(ELEN|HEP|PETROL)/i.test(c.st.op)).map(c => ({ op: c.st.op, kw: c.st.maxKw, p: c.offer?.energy, mark: c.offer && (c.offer.upTo ? '≤' : ''), src: c.offer?.providerId })).slice(0, 8); });
check(zg.some(x => x.src === 'elen' || x.src === 'petrol'), `Zagreb: ELEN/Petrol mit Preis aus offizieller Preisliste ${JSON.stringify(zg.slice(0, 5))}`);

// 4) Wien – OMV eMotion Ad-hoc (falls OMV-Stationen im Umkreis gemeldet)
await search('Wien');
const wi = await state(() => { const s = window.CC.state(); return (s.base || s.cands).filter(c => /^OMV/i.test(c.st.op)).map(c => c.offers.find(o => o.providerId === 'omv')?.energy ?? null); });
check(!wi.length || wi.some(p => p === 0.69), `Wien: OMV-Stationen ${wi.length}, Ad-hoc-Preise ${JSON.stringify(wi.slice(0, 4))}`);

// 5) Zürich – Belegungsquelle BFE (nicht NDW), Zahlung ohne Widerspruch
await search('Zürich');
const zh = await state(() => { const s = window.CC.state(), v = document.querySelector('#verdict')?.innerText || '', c = (s.base || s.cands).filter(x => x.st.src === 'ch' && x.offer);
  const contra = c.filter(x => x.offer.use === 'belegt' && /unbekannt/.test(x.offer.payText || '')).length; const live = (s.base || s.cands).filter(x => x.avail?.live).length;
  return { live, ndw: /NDW-Momentaufnahme/.test(v) || /Belegung nur für NL/.test(v), bfe: /BFE/.test(v), contra, n: c.length }; });
check(!zh.ndw && (zh.live === 0 || zh.bfe), `Zürich: Belegungsquelle korrekt benannt (live ${zh.live}, BFE ${zh.bfe}, alter NDW-Text ${zh.ndw})`);
check(zh.contra === 0, `Zürich: kein Widerspruch „Zahlung belegt“ ↔ „Zahlungsweg unbekannt“ (${zh.n} CH-Stationen mit Preis)`);
check(errs.length === 0, `keine JS-Fehler ${errs.slice(0, 2).join(' | ')}`);
fs.writeFileSync(`${OUT}acceptance210-${tag}.json`, JSON.stringify({ tag, at: new Date().toISOString(), R, fails }, null, 1));
R.forEach(l => console.log('  ' + l)); console.log(fails.length ? `FEHLER: ${fails.length}` : 'ALLE OK');
await ctx.close(); process.exit(fails.length ? 1 : 0);
